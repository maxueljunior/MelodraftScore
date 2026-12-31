// The account: who is signed in, passkeys, the other ways in, and erasing everything.
import { digest, fromBase64Url, random, same, sha256, sign, toBase64Url } from './crypto';
import { DAY, now, type Env } from './env';
import { cookie, cookies, OAUTH, Refusal, SESSION } from './http';
import { connection, human, limit } from './limits';
import { sendCode } from './mail';

const SESSION_DAYS = 180;

export interface Account {
  id: string;
}

export async function current(env: Env, request: Request): Promise<Account | null> {
  const token = cookies(request).get(SESSION);
  if (!token) return null;
  return env.DB.prepare(
    `SELECT accounts.id FROM sessions JOIN accounts ON accounts.id = sessions.account_id
     WHERE sessions.id = ? AND sessions.expires > ? AND accounts.banned = 0`,
  )
    .bind(await digest(token), now())
    .first<Account>();
}

async function open(env: Env, account: string): Promise<string> {
  const token = random();
  await env.DB.prepare('INSERT INTO sessions (id, account_id, expires) VALUES (?, ?, ?)')
    .bind(await digest(token), account, now() + SESSION_DAYS * DAY)
    .run();
  return cookie(SESSION, token, SESSION_DAYS * DAY);
}

export async function signOut(env: Env, request: Request): Promise<string> {
  const token = cookies(request).get(SESSION);
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(await digest(token)).run();
  return cookie(SESSION, '', 0);
}

/** Everything the account has goes at once: the profile, its photo and stars, the stars it gave, the ways in. */
export async function erase(env: Env, account: string): Promise<void> {
  const profile = await env.DB.prepare('SELECT id FROM profiles WHERE account_id = ?').bind(account).first<{ id: string }>();
  const id = profile?.id ?? '';
  const given = `a:${account}`;
  const on = (sql: string, value: string) => env.DB.prepare(sql).bind(value);
  await env.DB.batch([
    on('UPDATE profiles SET stars = stars - 1 WHERE id IN (SELECT profile_id FROM stars WHERE voter = ?)', given),
    on('DELETE FROM stars WHERE voter = ?', given),
    on('DELETE FROM stars WHERE profile_id = ?', id),
    on('DELETE FROM reports WHERE profile_id = ?', id),
    on('DELETE FROM photos WHERE profile_id = ?', id),
    on('DELETE FROM profiles WHERE account_id = ?', account),
    on('DELETE FROM passkeys WHERE account_id = ?', account),
    on('DELETE FROM identities WHERE account_id = ?', account),
    on('DELETE FROM sessions WHERE account_id = ?', account),
    on('DELETE FROM accounts WHERE id = ?', account),
  ]);
}

export async function closed(env: Env): Promise<boolean> {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'signups'").first<{ value: string }>();
  return row?.value === 'closed';
}

async function refuseBanned(env: Env, account: string): Promise<void> {
  const row = await env.DB.prepare('SELECT banned FROM accounts WHERE id = ?').bind(account).first<{ banned: number }>();
  if (!row || row.banned) throw new Refusal(403, 'banned');
}

// Challenges: each is used once.

async function remember(env: Env, kind: string, data: unknown, seconds: number, id = random()): Promise<string> {
  await env.DB.prepare('INSERT INTO challenges (id, kind, data, expires) VALUES (?, ?, ?, ?)')
    .bind(id, kind, JSON.stringify(data), now() + seconds)
    .run();
  return id;
}

async function take<T>(env: Env, kind: string, id: unknown): Promise<T | null> {
  if (typeof id !== 'string' || !id) return null;
  const row = await env.DB.prepare('DELETE FROM challenges WHERE id = ? AND kind = ? RETURNING data, expires')
    .bind(id, kind)
    .first<{ data: string; expires: number }>();
  return row && row.expires > now() ? (JSON.parse(row.data) as T) : null;
}

// Passkeys (WebAuthn): the account that needs no other company and no e-mail.

const ES256 = -7;
const RS256 = -257;

export async function passkeyStart(env: Env, request: Request, adding: Account | null, creating: boolean): Promise<unknown> {
  await limit(env, `passkey:${await connection(env, request)}`, 60, 3600);
  const rpId = new URL(env.ORIGIN).hostname;
  if (!creating) {
    const challenge = await remember(env, 'passkey-in', {}, 300);
    return { challenge, rpId, userVerification: 'preferred', timeout: 120000 };
  }
  if (!adding && (await closed(env))) throw new Refusal(403, 'closed');
  const account = adding?.id ?? random(16);
  const challenge = await remember(env, 'passkey-new', { account, adding: !!adding }, 300);
  const known = adding
    ? (await env.DB.prepare('SELECT id FROM passkeys WHERE account_id = ?').bind(account).all<{ id: string }>()).results
    : [];
  const name = `Vitrine ${new Date().toISOString().slice(0, 10)}`;
  return {
    challenge,
    rp: { id: rpId, name: 'Vitrine Melodraft' },
    user: { id: account, name, displayName: name },
    pubKeyCredParams: [ES256, RS256].map((alg) => ({ type: 'public-key', alg })),
    authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'preferred' },
    excludeCredentials: known.map(({ id }) => ({ type: 'public-key', id })),
    attestation: 'none',
    timeout: 120000,
  };
}

interface ClientData {
  type: string;
  challenge: string;
  origin: string;
  crossOrigin?: boolean;
}

const bytesOf = (body: Record<string, unknown>, key: string): Uint8Array<ArrayBuffer> => {
  const value = body[key];
  const bytes = typeof value === 'string' && value.length < 8192 ? fromBase64Url(value) : null;
  if (!bytes) throw new Refusal(400, 'passkey');
  return bytes;
};

function clientData(env: Env, bytes: Uint8Array, type: string): ClientData {
  let data: ClientData;
  try {
    data = JSON.parse(new TextDecoder().decode(bytes)) as ClientData;
  } catch {
    throw new Refusal(400, 'passkey');
  }
  if (data.type !== type || data.origin !== env.ORIGIN || data.crossOrigin === true) throw new Refusal(400, 'passkey');
  return data;
}

async function checkAuthenticator(env: Env, data: Uint8Array<ArrayBuffer>): Promise<number> {
  const rp = await sha256(new URL(env.ORIGIN).hostname);
  const flags = data[32] ?? 0;
  // Bit 0: the person was there.
  if (data.length < 37 || !same(data.slice(0, 32), rp) || !(flags & 1)) throw new Refusal(400, 'passkey');
  return flags;
}

const importKey = (spki: Uint8Array<ArrayBuffer>, alg: number): Promise<CryptoKey> =>
  crypto.subtle.importKey(
    'spki',
    spki,
    alg === ES256 ? { name: 'ECDSA', namedCurve: 'P-256' } : { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    true,
    ['verify'],
  );

export async function passkeyCreate(env: Env, request: Request, body: Record<string, unknown>, signedIn: Account | null): Promise<string> {
  const client = clientData(env, bytesOf(body, 'clientDataJSON'), 'webauthn.create');
  const pending = await take<{ account: string; adding: boolean }>(env, 'passkey-new', client.challenge);
  if (!pending || (pending.adding && pending.account !== signedIn?.id)) throw new Refusal(400, 'passkey');
  const authenticator = bytesOf(body, 'authenticatorData');
  const flags = await checkAuthenticator(env, authenticator);
  // Bit 6: the credential is in there, after the counter (4) and the maker's id (16), with its length in 2 bytes.
  const length = ((authenticator[53] ?? 0) << 8) | (authenticator[54] ?? 0);
  if (!(flags & 64) || !length || authenticator.length < 55 + length) throw new Refusal(400, 'passkey');
  const id = toBase64Url(authenticator.slice(55, 55 + length));
  const alg = Number(body.alg);
  if (id !== body.id || (alg !== ES256 && alg !== RS256)) throw new Refusal(400, 'passkey');
  const spki = bytesOf(body, 'publicKey');
  try {
    await importKey(spki, alg);
  } catch {
    throw new Refusal(400, 'passkey');
  }
  const time = now();
  const key = env.DB.prepare('INSERT INTO passkeys (id, account_id, public_key, alg, created) VALUES (?, ?, ?, ?, ?)').bind(
    id,
    pending.account,
    toBase64Url(spki),
    alg,
    time,
  );
  if (pending.adding) {
    await key.run();
    return '';
  }
  if (await closed(env)) throw new Refusal(403, 'closed');
  if (!(await human(env, request, body.turnstile))) throw new Refusal(403, 'human');
  await limit(env, `account:${await connection(env, request)}`, 5, DAY);
  await env.DB.batch([env.DB.prepare('INSERT INTO accounts (id, created) VALUES (?, ?)').bind(pending.account, time), key]);
  return open(env, pending.account);
}

/** The platform signs in DER; Web Crypto wants the two numbers side by side, 32 bytes each. */
export function rawSignature(der: Uint8Array): Uint8Array<ArrayBuffer> | null {
  if (der[0] !== 0x30 || der.length > 72) return null;
  const out = new Uint8Array(64);
  let at = 2;
  for (const end of [32, 64]) {
    if (der[at] !== 0x02) return null;
    const size = der[at + 1] ?? 0;
    let number = der.slice(at + 2, at + 2 + size);
    while (number.length > 32 && number[0] === 0) number = number.slice(1);
    if (!size || number.length > 32) return null;
    out.set(number, end - number.length);
    at += 2 + size;
  }
  return out;
}

export async function passkeyEnter(env: Env, body: Record<string, unknown>): Promise<string> {
  const rawClient = bytesOf(body, 'clientDataJSON');
  const client = clientData(env, rawClient, 'webauthn.get');
  if (!(await take(env, 'passkey-in', client.challenge))) throw new Refusal(400, 'passkey');
  const key = await env.DB.prepare('SELECT account_id, public_key, alg FROM passkeys WHERE id = ?')
    .bind(typeof body.id === 'string' ? body.id : '')
    .first<{ account_id: string; public_key: string; alg: number }>();
  if (!key) throw new Refusal(404, 'unknown_passkey');
  const authenticator = bytesOf(body, 'authenticatorData');
  await checkAuthenticator(env, authenticator);
  const given = bytesOf(body, 'signature');
  const signature = key.alg === ES256 ? rawSignature(given) : given;
  const hash = await sha256(rawClient);
  const signed = new Uint8Array(authenticator.length + hash.length);
  signed.set(authenticator);
  signed.set(hash, authenticator.length);
  const good =
    signature &&
    (await crypto.subtle.verify(
      key.alg === ES256 ? { name: 'ECDSA', hash: 'SHA-256' } : 'RSASSA-PKCS1-v1_5',
      await importKey(fromBase64Url(key.public_key)!, key.alg),
      signature,
      signed,
    ));
  if (!good) throw new Refusal(400, 'passkey');
  await refuseBanned(env, key.account_id);
  return open(env, key.account_id);
}

// Google, Microsoft, Discord. Each button exists only when its two values are in the Worker.

interface Provider {
  authorize: string;
  token: string;
  scope: string;
  id?: string;
  secret?: string;
}

export const PROVIDERS = ['google', 'microsoft', 'discord'] as const;
export type ProviderName = (typeof PROVIDERS)[number];

function provider(env: Env, name: string): Provider | null {
  const all: Record<ProviderName, Provider> = {
    google: {
      authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
      token: 'https://oauth2.googleapis.com/token',
      scope: 'openid',
      id: env.GOOGLE_ID,
      secret: env.GOOGLE_SECRET,
    },
    microsoft: {
      authorize: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
      token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
      scope: 'openid profile',
      id: env.MICROSOFT_ID,
      secret: env.MICROSOFT_SECRET,
    },
    discord: {
      authorize: 'https://discord.com/oauth2/authorize',
      token: 'https://discord.com/api/oauth2/token',
      scope: 'identify',
      id: env.DISCORD_ID,
      secret: env.DISCORD_SECRET,
    },
  };
  const found = Object.hasOwn(all, name) ? all[name as ProviderName] : null;
  return found?.id && found.secret ? found : null;
}

export const providers = (env: Env): ProviderName[] => PROVIDERS.filter((name) => provider(env, name));

const callback = (env: Env, name: string) => `${env.ORIGIN}/auth/${name}/callback`;

export async function oauthStart(env: Env, request: Request, name: string, back: string): Promise<Response> {
  const chosen = provider(env, name);
  if (!chosen) throw new Refusal(404, 'not_found');
  await limit(env, `oauth:${await connection(env, request)}`, 30, 3600);
  const verifier = random();
  const nonce = random(16);
  const state = await remember(env, 'oauth', { name, verifier, nonce, back }, 600);
  const to = new URL(chosen.authorize);
  to.search = new URLSearchParams({
    client_id: chosen.id!,
    redirect_uri: callback(env, name),
    response_type: 'code',
    scope: chosen.scope,
    state,
    nonce,
    code_challenge: await digest(verifier),
    code_challenge_method: 'S256',
    ...(name === 'discord' ? {} : { prompt: 'select_account' }),
  }).toString();
  return new Response(null, {
    status: 302,
    // The same browser that left has to be the one that comes back.
    headers: { Location: to.href, 'Cache-Control': 'no-store', 'Set-Cookie': cookie(OAUTH, await digest(state), 600) },
  });
}

/** The id token comes straight from the provider over TLS, so its claims are checked and not its signature (OIDC 3.1.3.7). */
function claims(token: unknown): Record<string, unknown> {
  const part = typeof token === 'string' ? fromBase64Url(token.split('.')[1] ?? '') : null;
  try {
    return part ? (JSON.parse(new TextDecoder().decode(part)) as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

async function subject(name: string, chosen: Provider, nonce: string, answer: Record<string, unknown>): Promise<string | null> {
  if (name === 'discord') {
    const me = await fetch('https://discord.com/api/users/@me', { headers: { Authorization: `Bearer ${String(answer.access_token)}` } });
    const id = me.ok ? ((await me.json()) as { id?: unknown }).id : null;
    return typeof id === 'string' && /^\d{5,25}$/.test(id) ? id : null;
  }
  const said = claims(answer.id_token);
  if (said.aud !== chosen.id || said.nonce !== nonce || typeof said.exp !== 'number' || said.exp < now() - 60) return null;
  if (name === 'google') {
    const right = said.iss === 'https://accounts.google.com' || said.iss === 'accounts.google.com';
    return right && typeof said.sub === 'string' && said.sub ? said.sub : null;
  }
  // Microsoft: the person is the tenant and the object in it; the e-mail it gives proves nothing and is not used.
  const { tid, oid } = said;
  if (typeof tid !== 'string' || typeof oid !== 'string' || !/^[0-9a-f-]{36}$/.test(tid) || !oid) return null;
  return said.iss === `https://login.microsoftonline.com/${tid}/v2.0` ? `${tid}:${oid}` : null;
}

export async function oauthBack(env: Env, request: Request, name: string, query: URLSearchParams): Promise<{ to: string; cookie: string }> {
  const chosen = provider(env, name);
  const state = query.get('state') ?? '';
  const pending = await take<{ name: string; verifier: string; nonce: string; back: string }>(env, 'oauth', state);
  const mine = cookies(request).get(OAUTH) ?? '';
  if (!chosen || !pending || pending.name !== name || !same(mine, await digest(state))) throw new Refusal(400, 'sign_in');
  const code = query.get('code');
  // "Cancel" at the provider: back to the choice, with nothing wrong to say.
  if (!code) throw new Refusal(400, 'sign_in');
  const answer = await fetch(chosen.token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: callback(env, name),
      client_id: chosen.id!,
      client_secret: chosen.secret!,
      code_verifier: pending.verifier,
    }),
  });
  if (!answer.ok) throw new Refusal(400, 'sign_in');
  const who = await subject(name, chosen, pending.nonce, (await answer.json()) as Record<string, unknown>);
  if (!who) throw new Refusal(400, 'sign_in');
  return { to: pending.back, cookie: await enterAs(env, request, name, who) };
}

/** The account of a provider's person, made on the first time. Never joined to another by the e-mail. */
async function enterAs(env: Env, request: Request, name: string, who: string): Promise<string> {
  const known = await env.DB.prepare('SELECT account_id FROM identities WHERE provider = ? AND subject = ?')
    .bind(name, who)
    .first<{ account_id: string }>();
  if (known) {
    await refuseBanned(env, known.account_id);
    return open(env, known.account_id);
  }
  if (await closed(env)) throw new Refusal(403, 'closed');
  await limit(env, `account:${await connection(env, request)}`, 5, DAY);
  const account = random(16);
  const time = now();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO accounts (id, created) VALUES (?, ?)').bind(account, time),
    env.DB.prepare('INSERT INTO identities (provider, subject, account_id, created) VALUES (?, ?, ?, ?)').bind(name, who, account, time),
  ]);
  return open(env, account);
}

// A code of six numbers by e-mail.

export const byEmail = (env: Env): boolean => !!env.RESEND_KEY;

export async function emailStart(env: Env, request: Request, body: Record<string, unknown>, subjectLine: string, words: string): Promise<string> {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!byEmail(env)) throw new Refusal(404, 'not_found');
  if (email.length > 254 || !/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/.test(email)) throw new Refusal(400, 'email');
  if (!(await human(env, request, body.turnstile))) throw new Refusal(403, 'human');
  // Kept as a code: the address is needed only to send this one message.
  const who = await sign(env.SECRET, `email:${email}`);
  await limit(env, `mail:${await connection(env, request)}`, 6, 3600);
  await limit(env, `mail:${who}`, 3, 3600);
  await limit(env, 'mail:all', 95, DAY);
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1000000).padStart(6, '0');
  const id = random();
  await remember(env, 'email', { who, code: await sign(env.SECRET, `${id}:${code}`), tries: 0 }, 600, id);
  await sendCode(env, email, subjectLine, words.replace('{code}', code));
  return id;
}

export async function emailEnter(env: Env, request: Request, body: Record<string, unknown>): Promise<string> {
  const pending = await take<{ who: string; code: string; tries: number }>(env, 'email', body.id);
  if (!pending) throw new Refusal(400, 'code_old');
  const given = typeof body.code === 'string' ? body.code.replace(/\D/g, '') : '';
  if (!same(pending.code, await sign(env.SECRET, `${String(body.id)}:${given}`))) {
    if (pending.tries >= 4) throw new Refusal(400, 'code_old');
    await remember(env, 'email', { ...pending, tries: pending.tries + 1 }, 600, String(body.id));
    throw new Refusal(400, 'code_wrong');
  }
  return enterAs(env, request, 'email', pending.who);
}
