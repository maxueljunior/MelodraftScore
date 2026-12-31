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
    on('DELETE FROM visits WHERE profile_id = ?', id),
    on('DELETE FROM photos WHERE profile_id = ?', id),
    on('DELETE FROM profiles WHERE account_id = ?', account),
    on('DELETE FROM passkeys WHERE account_id = ?', account),
    on('DELETE FROM identities WHERE account_id = ?', account),
    on('DELETE FROM sessions WHERE account_id = ?', account),
    on('DELETE FROM devices WHERE account_id = ?', account),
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

// Google, Microsoft, Discord. Each button exists only when its values are in the Worker.
//
// Google and Microsoft answer with a signed id token, which the browser brings here in a form (OpenID Connect, response_type
// id_token and response_mode form_post): only the public id is needed, and no key of ours can leak or run out. Because it comes
// through the browser, its signature is checked against the company's public keys. Discord has no such token: a code and a key.

interface Provider {
  authorize: string;
  scope: string;
  id?: string;
  /** Where the public keys of a signed answer are. */
  keys?: string;
  /** Where a code is changed for an answer, with our key. */
  token?: string;
  secret?: string;
}

export const PROVIDERS = ['google', 'microsoft', 'discord'] as const;
export type ProviderName = (typeof PROVIDERS)[number];

function provider(env: Env, name: string): Provider | null {
  const all: Record<ProviderName, Provider> = {
    google: {
      authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
      keys: 'https://www.googleapis.com/oauth2/v3/certs',
      scope: 'openid',
      id: env.GOOGLE_ID,
    },
    microsoft: {
      authorize: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
      keys: 'https://login.microsoftonline.com/common/discovery/v2.0/keys',
      // ("profile" is what brings the tenant and the person's number in it)
      scope: 'openid profile',
      id: env.MICROSOFT_ID,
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
  return found?.id && (found.keys || found.secret) ? found : null;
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
    scope: chosen.scope,
    state,
    ...(chosen.keys
      ? { response_type: 'id_token', response_mode: 'form_post', nonce, prompt: 'select_account' }
      : { response_type: 'code', code_challenge: await digest(verifier), code_challenge_method: 'S256' }),
  }).toString();
  return new Response(null, {
    status: 302,
    // The same browser that left has to be the one that comes back. A form sent from the company's page brings only a cookie
    // that may come from other sites: this one lasts ten minutes and says nothing by itself.
    headers: { Location: to.href, 'Cache-Control': 'no-store', 'Set-Cookie': cookie(OAUTH, await digest(state), 600, chosen.keys ? 'None' : 'Lax') },
  });
}

interface PublicKey extends JsonWebKey {
  kid?: string;
  /** Microsoft says of each key whose tokens it signs. */
  issuer?: string;
}
const KEYS_FOR = 3600;
const keptKeys = new Map<string, { keys: PublicKey[]; at: number }>();

/** The company's public key with this name. They change now and then: one not known yet is asked for again, at most once a minute. */
async function publicKey(address: string, kid: string): Promise<PublicKey | null> {
  const find = (keys: PublicKey[]) => keys.find((key) => key.kid === kid && key.kty === 'RSA') ?? null;
  const kept = keptKeys.get(address);
  const age = kept ? now() - kept.at : Infinity;
  const known = kept && age < KEYS_FOR ? find(kept.keys) : null;
  if (known || age < 60) return known;
  const answer = await fetch(address, { headers: { Accept: 'application/json' } });
  if (!answer.ok) return null;
  const { keys } = (await answer.json()) as { keys?: unknown };
  if (!Array.isArray(keys)) return null;
  keptKeys.set(address, { keys: keys as PublicKey[], at: now() });
  return find(keys as PublicKey[]);
}

const part = (text: string | undefined): Record<string, unknown> | null => {
  const bytes = text ? fromBase64Url(text) : null;
  try {
    const value: unknown = bytes && JSON.parse(new TextDecoder().decode(bytes));
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

/** What the token says, only when the company signed it, for us, for this very sign-in, and it still counts. */
async function signedClaims(chosen: Provider, nonce: string, token: unknown): Promise<Record<string, unknown> | null> {
  const pieces = typeof token === 'string' ? token.split('.') : [];
  const [head, said, signature] = [part(pieces[0]), part(pieces[1]), fromBase64Url(pieces[2] ?? '')];
  if (pieces.length !== 3 || !head || !said || !signature || head.alg !== 'RS256' || typeof head.kid !== 'string') return null;
  if (said.aud !== chosen.id || said.nonce !== nonce || typeof said.exp !== 'number' || said.exp < now() - 60) return null;
  const key = await publicKey(chosen.keys!, head.kid);
  if (!key || (key.issuer && key.issuer.replace('{tenantid}', String(said.tid)) !== said.iss)) return null;
  const rsa = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const good = await crypto.subtle
    .importKey('jwk', { kty: 'RSA', n: key.n, e: key.e }, rsa, false, ['verify'])
    .then((ready) => crypto.subtle.verify(rsa.name, ready, signature, new TextEncoder().encode(`${pieces[0]}.${pieces[1]}`)))
    .catch(() => false);
  return good ? said : null;
}

/** The person's number at the company, which is all that is kept. */
async function signedPerson(name: string, chosen: Provider, nonce: string, token: unknown): Promise<string | null> {
  const said = await signedClaims(chosen, nonce, token);
  if (!said) return null;
  if (name === 'google') {
    const right = said.iss === 'https://accounts.google.com' || said.iss === 'accounts.google.com';
    return right && typeof said.sub === 'string' && said.sub ? said.sub : null;
  }
  // Microsoft: the person is the tenant and the object in it; the e-mail it gives proves nothing and is not used.
  const { tid, oid } = said;
  if (typeof tid !== 'string' || typeof oid !== 'string' || !/^[0-9a-f-]{36}$/.test(tid) || !oid) return null;
  return said.iss === `https://login.microsoftonline.com/${tid}/v2.0` ? `${tid}:${oid}` : null;
}

async function discordPerson(env: Env, chosen: Provider, code: string, verifier: string): Promise<string | null> {
  const answer = await fetch(chosen.token!, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: callback(env, 'discord'),
      client_id: chosen.id!,
      client_secret: chosen.secret!,
      code_verifier: verifier,
    }),
  });
  if (!answer.ok) return null;
  const { access_token: token } = (await answer.json()) as { access_token?: unknown };
  const me = await fetch('https://discord.com/api/users/@me', { headers: { Authorization: `Bearer ${String(token)}` } });
  const id = me.ok ? ((await me.json()) as { id?: unknown }).id : null;
  return typeof id === 'string' && /^\d{5,25}$/.test(id) ? id : null;
}

/** Back from the company. `given` is the form it sent (Google, Microsoft) or the address (Discord). */
export async function oauthBack(env: Env, request: Request, name: string, given: URLSearchParams): Promise<{ to: string; cookie: string }> {
  const chosen = provider(env, name);
  if (!chosen || (request.method === 'POST') !== !!chosen.keys) throw new Refusal(400, 'sign_in');
  const state = given.get('state') ?? '';
  // Another browser is refused before the state is used up: it cannot spoil the sign-in of the one that left.
  if (!same(cookies(request).get(OAUTH) ?? '', await digest(state))) throw new Refusal(400, 'sign_in');
  const pending = await take<{ name: string; verifier: string; nonce: string; back: string }>(env, 'oauth', state);
  if (!pending || pending.name !== name) throw new Refusal(400, 'sign_in');
  // From here on the language is known: whatever happens, the person goes back to the page they left.
  const enter = pending.back.replace(/me$/, 'enter');
  // "Cancel" at the company: back to the choice, with nothing wrong to say.
  if (given.get('error') === 'access_denied') return { to: enter, cookie: '' };
  try {
    const who = chosen.keys
      ? await signedPerson(name, chosen, pending.nonce, given.get('id_token'))
      : await discordPerson(env, chosen, given.get('code') ?? '', pending.verifier);
    if (!who) throw new Refusal(400, 'sign_in');
    return { to: pending.back, cookie: await enterAs(env, request, name, who) };
  } catch (error) {
    if (error instanceof Refusal) return { to: `${enter}?problem=${error.code}`, cookie: '' };
    throw error;
  }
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
