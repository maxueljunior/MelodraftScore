// The Worker with a real local database: what goes in, what is refused, and what the person's rights leave behind.
// @vitest-environment node
import { bare } from '../src/client/frame';
import { createHmac, createSign, generateKeyPairSync, createHash, type KeyObject } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error a plain script
import { start } from '../tools/local.mjs';
import { byId, report, star, sweep } from '../src/profiles';

const SECRET = 'a secret of the tests';
let mf: any;
let db: any;
let origin: string;
let turnstile = true;
let provider: (request: Request) => Promise<Response> | Response = () => new Response(null, { status: 500 });
const mailed: { to: string[]; subject: string; text: string }[] = [];

beforeAll(async () => {
  ({ mf, db, origin } = await start({
    bindings: {
      GOOGLE_ID: 'g-id', MICROSOFT_ID: 'm-id', DISCORD_ID: 'd-id', DISCORD_SECRET: 'd-secret',
      RESEND_KEY: 'r', MAIL_FROM: 'vitrine@melodraft.com', TURNSTILE_SITE: 'site', TURNSTILE_SECRET: 'turnstile',
    },
    outbound: async (request: Request) => {
      const { Response: Out } = (await import('miniflare')) as any;
      if (request.url.includes('siteverify')) return Out.json({ success: turnstile, hostname: 'localhost' });
      if (request.url.includes('api.resend.com')) {
        mailed.push((await request.json()) as any);
        return Out.json({ id: '1' });
      }
      const answer = await provider(request);
      return new Out(await answer.text(), { status: answer.status, headers: { 'Content-Type': 'application/json' } });
    },
  }));
}, 60000);
afterAll(() => mf?.dispose());

/** A browser: keeps its cookies, and has a connection of its own. */
class Browser {
  jar = new Map<string, string>();
  constructor(readonly ip = `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`, readonly agent = `Browser ${Math.random()}`) {}
  async ask(path: string, init: any = {}): Promise<Response> {
    const headers: Record<string, string> = { 'CF-Connecting-IP': this.ip, 'User-Agent': this.agent, 'Accept-Language': 'en', ...init.headers };
    if (this.jar.size) headers.Cookie = [...this.jar].map(([k, v]) => `${k}=${v}`).join('; ');
    const answer = await mf.dispatchFetch(origin + path, { redirect: 'manual', ...init, headers });
    for (const line of answer.headers.getSetCookie()) {
      const [pair, ...rest] = line.split(';');
      const at = pair.indexOf('=');
      if (rest.some((x: string) => x.trim() === 'Max-Age=0')) this.jar.delete(pair.slice(0, at));
      else this.jar.set(pair.slice(0, at), pair.slice(at + 1));
    }
    // Read to the end here: an answer left open holds the server when the tests finish.
    return new Response(await answer.arrayBuffer(), { status: answer.status, headers: answer.headers });
  }
  async post(name: string, body: any, headers: any = {}): Promise<{ status: number; body: any; answer: Response }> {
    const form = body instanceof FormData ? new Response(body) : null;
    const answer = await this.ask(`/api/${name}`, {
      method: 'POST',
      headers: { Origin: origin, Accept: 'application/json', 'Content-Type': form?.headers.get('Content-Type') ?? 'application/json', ...headers },
      body: form ? await form.arrayBuffer() : JSON.stringify(body),
    });
    return { status: answer.status, body: await answer.json().catch(() => null), answer };
  }
}

// A device with a passkey, made by hand.
const b64 = (x: Buffer) => x.toString('base64url');
class Device {
  key = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  id = Buffer.from(createHash('sha256').update(String(Math.random())).digest());
  auth(flags: number, host = 'localhost') {
    return Buffer.concat([createHash('sha256').update(host).digest(), Buffer.from([flags, 0, 0, 0, 0])]);
  }
  async create(who: Browser, change: any = {}) {
    const { body } = await who.post('passkey-start', { create: true });
    const client = Buffer.from(JSON.stringify({ type: 'webauthn.create', challenge: body.challenge, origin: change.origin ?? origin }));
    const data = Buffer.concat([this.auth(0x45), Buffer.alloc(16), Buffer.from([0, this.id.length]), this.id, Buffer.from([0xa0])]);
    const spki = (this.key.publicKey as KeyObject).export({ type: 'spki', format: 'der' });
    return who.post('passkey-create', { id: b64(this.id), clientDataJSON: b64(client), authenticatorData: b64(data), publicKey: b64(spki), alg: -7, turnstile: 'x', ...change.body });
  }
  async enter(who: Browser, change: any = {}) {
    const { body } = await who.post('passkey-start', { create: false });
    const client = Buffer.from(JSON.stringify({ type: 'webauthn.get', challenge: change.challenge ?? body.challenge, origin }));
    const data = this.auth(5, change.host);
    const signature = createSign('sha256').update(Buffer.concat([data, createHash('sha256').update(client).digest()])).sign((change.key ?? this.key).privateKey);
    const sent = { id: b64(this.id), clientDataJSON: b64(client), authenticatorData: b64(data), signature: b64(signature) };
    return { ...(await who.post('passkey-enter', sent)), sent };
  }
}

async function member(): Promise<{ who: Browser; device: Device }> {
  const who = new Browser();
  const device = new Device();
  expect((await device.create(who)).status).toBe(200);
  return { who, device };
}
function filled(change: Record<string, string> = {}): FormData {
  const form = new FormData();
  const all: Record<string, string> = { name: 'Zé da Viola', kind: 'musician', city: 'São Paulo', phrase: 'Toco viola caipira.', sleeve: 'wine', lang: 'pt-br', link: 'instagram.com/ze', agree: '1', ...change };
  for (const [key, value] of Object.entries(all)) form.set(key, value);
  return form;
}
async function published(change: Record<string, string> = {}) {
  const { who, device } = await member();
  const saved = await who.post('profile', filled(change));
  expect(saved.body).toMatchObject({ state: 'public' });
  const profile = await db.prepare('SELECT * FROM profiles WHERE slug = ?').bind(saved.body.slug).first();
  return { who, device, slug: saved.body.slug as string, id: profile.id as string, profile };
}
const row = (id: string) => db.prepare('SELECT * FROM profiles WHERE id = ?').bind(id).first();

describe('pages', () => {
  it('answers every page in the seven languages, with the headers that protect them', async () => {
    const { slug } = await published();
    for (const locale of ['', 'pt-br/', 'es/', 'fr/', 'de/', 'ja/', 'zh-cn/'])
      for (const page of ['', `p/${slug}`, 'enter', 'rules', 'privacy']) {
        const answer = await new Browser().ask(`/${locale}${page}`);
        expect(answer.status, locale + page).toBe(200);
        const text = await answer.text();
        expect(text).not.toMatch(/undefined|\[object|NaN|>null</);
        expect(answer.headers.get('Content-Security-Policy')).toContain("default-src 'none'");
        expect(answer.headers.get('Content-Security-Policy')).not.toContain('unsafe');
        expect(answer.headers.get('X-Robots-Tag')).toContain('noindex');
      }
  });
  it('opens in the language of the browser, and keeps the one that was chosen', async () => {
    const who = new Browser();
    const first = await who.ask('/', { headers: { 'Accept-Language': 'fr;q=0.4, pt-PT, en;q=0.9' } });
    expect(first.headers.get('Location')).toBe('/pt-br/');
    expect((await who.ask('/lang/ja?to=p/x')).headers.get('Location')).toBe('/ja/p/x');
    expect((await who.ask('/')).headers.get('Location')).toBe('/ja/');
    expect((await who.ask('/lang/ja?to=%2F%2Fevil.com')).headers.get('Location')).toBe('/ja/evil.com');
  });
  it('gives the font, and 404 to what does not exist', async () => {
    expect((await new Browser().ask('/archivo.woff2')).headers.get('Content-Type')).toBe('font/woff2');
    for (const path of ['/nothing', '/pt-br/p/nobody', '/en/x/y/z', '/photo/a/b', '/auth/evil', '/p/%00']) expect((await new Browser().ask(path)).status, path).toBe(404);
  });
});

describe('the account', () => {
  it('is made with a passkey, and opens again on another browser', async () => {
    const { device } = await member();
    const other = new Browser();
    expect((await device.enter(other)).status).toBe(200);
    expect((await other.ask('/me')).status).toBe(200);
    await other.post('leave', {});
    expect((await other.ask('/me')).status).toBe(303);
  });
  it('refuses another site, another key, another host and a challenge used twice', async () => {
    expect((await new Device().create(new Browser(), { origin: 'https://evil.example' })).body.error).toBe('passkey');
    const { device } = await member();
    expect((await device.enter(new Browser(), { key: new Device().key })).body.error).toBe('passkey');
    expect((await device.enter(new Browser(), { host: 'evil.example' })).body.error).toBe('passkey');
    const good = await device.enter(new Browser());
    expect(good.status).toBe(200);
    expect((await new Browser().post('passkey-enter', good.sent)).body.error).toBe('passkey');
  });
  it('asks for a person, and can be closed to newcomers', async () => {
    turnstile = false;
    expect((await new Device().create(new Browser())).body.error).toBe('human');
    turnstile = true;
    await db.prepare("INSERT INTO settings VALUES ('signups', 'closed')").run();
    expect((await new Browser().post('passkey-start', { create: true })).body.error).toBe('closed');
    await db.prepare("DELETE FROM settings").run();
  });
  it('does nothing for a request that another site sent', async () => {
    const { who, id } = await published();
    for (const name of ['erase', 'profile', 'show', 'star', 'leave'])
      expect((await who.post(name, { id, on: 1 }, { Origin: 'https://evil.example' })).body.error).toBe('origin');
    expect(await row(id)).toBeTruthy();
  });

  // The companies, by hand: they sign with a key whose public half is where theirs is.
  const signer = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const part = (value: any) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const jwt = (claims: any, { head = {}, key = signer.privateKey }: { head?: any; key?: KeyObject } = {}) => {
    const text = `${part({ alg: 'RS256', typ: 'JWT', kid: 'k1', ...head })}.${part(claims)}`;
    return `${text}.${createSign('RSA-SHA256').update(text).sign(key).toString('base64url')}`;
  };
  const tid = '9188040d-6c67-4c5b-b112-36a304b66dad';
  const microsoft = (tenant: string) => `https://login.microsoftonline.com/${tenant}/v2.0`;
  let asked: string[] = [];
  const company = (request: Request) => {
    asked.push(request.url);
    if (/certs$|keys$/.test(request.url)) {
      const { n, e } = signer.publicKey.export({ format: 'jwk' });
      const key = { kty: 'RSA', use: 'sig', alg: 'RS256', n, e };
      const issuer = request.url.includes('microsoft');
      return Response.json({ keys: [{ ...key, kid: 'k1', ...(issuer && { issuer: microsoft('{tenantid}') }) }, { ...key, kid: 'k2', ...(issuer && { issuer: microsoft('another') }) }] });
    }
    return Response.json(request.url.includes('users/@me') ? { id: '123456789' } : { access_token: 't' });
  };
  const exp = Math.floor(Date.now() / 1000) + 600;
  const good: Record<string, any> = {
    google: { iss: 'https://accounts.google.com', aud: 'g-id', sub: 'g1', exp },
    microsoft: { iss: microsoft(tid), aud: 'm-id', tid, oid: 'o1', exp },
  };
  const leave = async (name: string, who: Browser) => {
    provider = company;
    const answer = await who.ask(`/auth/${name}?from=pt-br`);
    const to = new URL(answer.headers.get('Location')!);
    return { answer, to, state: to.searchParams.get('state')!, nonce: to.searchParams.get('nonce')! };
  };
  const comeBack = async (name: string, who: Browser, given: Record<string, string>) => {
    const text = new URLSearchParams(given).toString();
    const answer = await (name === 'discord'
      ? who.ask(`/auth/${name}/callback?${text}`)
      : who.ask(`/auth/${name}/callback`, { method: 'POST', body: text, headers: { Origin: 'https://accounts.example', 'Content-Type': 'application/x-www-form-urlencoded' } }));
    return { status: answer.status, at: answer.headers.get('Location'), in: who.jar.has('__Host-s') };
  };
  const token = (name: string, nonce: string, claims: any = {}, how?: any) => jwt({ ...good[name], nonce, ...claims }, how);
  async function through(name: string, claims?: any, how?: any, who = new Browser()) {
    const { state, nonce } = await leave(name, who);
    return comeBack(name, who, name === 'discord' ? { state, code: 'c' } : { state, id_token: token(name, nonce, claims, how) });
  }
  const welcome = { status: 303, at: '/pt-br/me', in: true };
  const no = { status: 303, at: '/pt-br/enter?problem=sign_in', in: false };

  it('opens with Google, Microsoft and Discord, one account each, and the same one the second time', async () => {
    for (const name of ['google', 'microsoft', 'discord']) {
      expect(await through(name), name).toEqual(welcome);
      expect(await through(name), name).toEqual(welcome);
    }
    const { results } = await db.prepare("SELECT provider, COUNT(DISTINCT account_id) AS n FROM identities GROUP BY provider").all();
    expect(results.map((r: any) => r.n)).toEqual([1, 1, 1]);
    // The public keys are asked for once, not at every sign-in.
    expect(asked.filter((url) => url.endsWith('/certs'))).toHaveLength(1);
  });
  it('asks Google and Microsoft for a signed answer in a form, and lets the cookie come back with it', async () => {
    for (const name of ['google', 'microsoft']) {
      const { answer, to } = await leave(name, new Browser());
      expect(Object.fromEntries(to.searchParams)).toMatchObject({ response_type: 'id_token', response_mode: 'form_post', redirect_uri: `${origin}/auth/${name}/callback` });
      expect(answer.headers.get('Set-Cookie')).toMatch(/^__Host-o=.*; Secure; HttpOnly; SameSite=None$/);
    }
    const { answer, to } = await leave('discord', new Browser());
    expect(Object.fromEntries(to.searchParams)).toMatchObject({ response_type: 'code', code_challenge_method: 'S256' });
    expect(answer.headers.get('Set-Cookie')).toMatch(/SameSite=Lax$/);
    // The cookie of who is signed in never travels from another site.
    const who = new Browser();
    const { state, nonce } = await leave('google', who);
    const back = await who.ask('/auth/google/callback', {
      method: 'POST', body: new URLSearchParams({ state, id_token: token('google', nonce) }).toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
    expect(back.headers.getSetCookie().find((line) => line.startsWith('__Host-s='))).toMatch(/SameSite=Lax$/);
    expect(who.jar.has('__Host-o')).toBe(false);
  });
  it('refuses an answer the company did not sign', async () => {
    expect(await through('google', {}, { key: other.privateKey })).toEqual(no);
    expect(await through('google', {}, { head: { kid: 'unknown' } })).toEqual(no);
    expect(await through('google', {}, { head: { kid: undefined } })).toEqual(no);
    expect(await through('google', {}, { head: { alg: 'none' } })).toEqual(no);
    expect(await through('google', {}, { head: { alg: 'HS256' } })).toEqual(no);
    // The words changed after the signature, and pieces that are not a token.
    for (const change of [
      (t: string) => t.split('.').map((x, i) => (i === 1 ? part({ ...JSON.parse(Buffer.from(x, 'base64url').toString()), sub: 'someone else' }) : x)).join('.'),
      (t: string) => t.split('.').slice(0, 2).join('.') + '.',
      (t: string) => `${t}.x`,
      () => 'nonsense',
      () => '',
    ]) {
      const who = new Browser();
      const { state, nonce } = await leave('google', who);
      expect(await comeBack('google', who, { state, id_token: change(token('google', nonce)) })).toEqual(no);
    }
  });
  it('refuses another audience, another sign-in, an old answer, a false tenant and a key of another one', async () => {
    for (const change of [{ aud: 'x' }, { aud: ['g-id', 'x'] }, { nonce: 'x' }, { exp: 1 }, { exp: undefined }, { iss: 'https://evil.example' }, { sub: '' }]) expect(await through('google', change), JSON.stringify(change)).toEqual(no);
    for (const change of [{ iss: microsoft('other') }, { tid: 'other', iss: microsoft('other') }, { oid: undefined }]) expect(await through('microsoft', change), JSON.stringify(change)).toEqual(no);
    expect(await through('microsoft', {}, { head: { kid: 'k2' } })).toEqual(no);
    // A token of one company is worth nothing at the door of the other.
    const who = new Browser();
    const { state, nonce } = await leave('microsoft', who);
    expect(await comeBack('microsoft', who, { state, id_token: token('google', nonce) })).toEqual(no);
  });
  it('refuses a wrong state, another browser, a used one, and the way of another company', async () => {
    const lost = { ...no, at: '/enter?problem=sign_in' };
    const who = new Browser();
    const { state, nonce } = await leave('google', who);
    const right = { state, id_token: token('google', nonce) };
    expect(await comeBack('google', new Browser(), right)).toEqual(lost);
    const wrong = new Browser();
    await leave('google', wrong);
    expect(await comeBack('google', wrong, { ...right, state: 'other' })).toEqual(lost);
    // Who tried with it did not spoil it for the one that left.
    expect(await comeBack('google', who, right)).toEqual(welcome);
    expect(await comeBack('google', who, right)).toMatchObject({ at: '/enter?problem=sign_in' });
    // In the address, where the form should be.
    const third = new Browser();
    const again = await leave('google', third);
    expect((await third.ask(`/auth/google/callback?state=${again.state}&id_token=${token('google', again.nonce)}`)).headers.get('Location')).toBe('/enter?problem=sign_in');
    for (const path of ['/auth/google', '/pt-br/me']) expect((await third.ask(path, { method: 'POST', body: 'x' })).status).toBe(405);
  });
  it('goes back to the choice, in the same language and with nothing wrong to say, when the person cancels', async () => {
    for (const name of ['google', 'microsoft', 'discord']) {
      const who = new Browser();
      const { state } = await leave(name, who);
      expect(await comeBack(name, who, { state, error: 'access_denied' }), name).toEqual({ ...no, at: '/pt-br/enter' });
    }
  });
  it('opens with the code by e-mail; a wrong one five times, or used, is worth nothing', async () => {
    const who = new Browser();
    const send = async () => (await who.post('email-start', { email: ' Ana@Example.com', locale: 'pt-br', turnstile: 'x' })).body.id;
    let id = await send();
    const code = () => /\d{6}/.exec(mailed.at(-1)!.text)![0];
    expect(mailed.at(-1)).toMatchObject({ to: ['ana@example.com'], subject: 'Seu código da Vitrine' });
    const wrong = code() === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) expect((await who.post('email-enter', { id, code: wrong })).body.error).toBe(i < 4 ? 'code_wrong' : 'code_old');
    expect((await who.post('email-enter', { id, code: code() })).body.error).toBe('code_old');
    id = await send();
    expect((await who.post('email-enter', { id, code: code() })).status).toBe(200);
    expect((await who.post('email-enter', { id, code: code() })).body.error).toBe('code_old');
    expect(JSON.stringify((await db.prepare("SELECT * FROM identities WHERE provider = 'email'").all()).results)).not.toContain('example');
    await send();
    expect((await who.post('email-start', { email: 'ana@example.com', turnstile: 'x' })).body.error).toBe('slow_down');
  });
  it('leaves nothing when it is erased', async () => {
    const { who, id, profile } = await published();
    const other = await published();
    await who.post('star', { id: other.id, on: 1 });
    await new Browser().post('star', { id, on: 1 });
    await new Browser().post('report', { id, reason: 'spam' });
    await db.prepare('INSERT INTO visits (profile_id, day, views) VALUES (?, 1, 1)').bind(id).run();
    expect((await row(other.id)).stars).toBe(1);
    expect((await who.post('erase', {})).status).toBe(200);
    for (const [table, column, value] of [['accounts', 'id', profile.account_id], ['passkeys', 'account_id', profile.account_id], ['sessions', 'account_id', profile.account_id], ['profiles', 'id', id], ['stars', 'profile_id', id], ['stars', 'voter', `a:${profile.account_id}`], ['reports', 'profile_id', id], ['visits', 'profile_id', id], ['devices', 'account_id', profile.account_id], ['photos', 'profile_id', id]])
      expect(await db.prepare(`SELECT 1 FROM ${table} WHERE ${column} = ?`).bind(value).first(), table).toBeNull();
    expect((await row(other.id)).stars).toBe(0);
    expect((await who.ask('/me')).status).toBe(303);
  });
});

describe('the profile', () => {
  it('goes up at once, is one for each account, and needs the person to accept', async () => {
    const { who } = await member();
    expect((await who.post('profile', filled({ agree: '' }))).body.fields).toEqual({ agree: 'agree' });
    const first = await who.post('profile', filled());
    const second = await who.post('profile', filled({ name: 'Outro nome', agree: '' }));
    expect(second.body.slug).toBe(first.body.slug);
    expect(await (await new Browser().ask(`/p/${first.body.slug}`)).text()).toContain('Outro nome');
    expect((await new Browser().post('profile', filled())).status).toBe(401);
  });
  it('prints what was written as text, never as a page', async () => {
    const { slug } = await published({ name: '<img src=x onerror=alert(1)>', phrase: '"><script>alert(1)</script> </script>' });
    for (const path of ['/', `/p/${slug}`]) {
      const text = await (await new Browser().ask(path)).text();
      expect(text).not.toContain('<img src=x');
      expect(text).not.toContain('<script>alert');
    }
  });
  it('takes only good links and gives them no weight in the search', async () => {
    const { who } = await member();
    for (const link of ['javascript:alert(1)', 'data:text/html,x', `https://${'someone'}:${'word'}@site.com`, 'https://127.0.0.1/', 'http://localhost', 'https://bit.ly/x', 'https://site.com:8443/', 'ftp://site.com', 'https://onlyfans.com/x', 'x'])
      expect((await who.post('profile', filled({ link }))).body.fields, link).toEqual({ link0: 'link' });
    const saved = await who.post('profile', filled({ link: 'http://example.com/ana?a=1&b="' }));
    const text = await (await new Browser().ask(`/p/${saved.body.slug}`)).text();
    expect(text).toContain('href="https://example.com/ana?a=1&amp;b=%22" rel="ugc nofollow noopener"');
  });
  it('refuses bad words, addresses in the text, too much text and an empty name, and cleans hidden signs', async () => {
    const { who } = await member();
    expect((await who.post('profile', filled({ name: 'Pórnô grátis' }))).body.fields).toEqual({ name: 'words' });
    expect((await who.post('profile', filled({ phrase: 'veja www.site.com' }))).body.fields).toEqual({ phrase: 'link_in_text' });
    expect((await who.post('profile', filled({ phrase: 'a'.repeat(1001), name: ' \u200b ', city: '' }))).body.fields).toEqual({ phrase: 'long', name: 'required', city: 'required' });
    expect((await who.post('profile', filled({ phrase: 'Sou pianista acompanhante', city: '', online: '1' }))).status).toBe(200);
    const { profile } = await published({ name: 'Ana\u202e \n Clara\u0000' });
    expect(profile.name).toBe('Ana Clara');
    // The text keeps its paragraphs, and a thousand letters fit.
    const text = `Toco  viola.\r\n\r\n\r\n\r\nAulas em casa.\n${'é'.repeat(900)}`;
    const { slug } = await published({ phrase: text });
    const page = await (await new Browser().ask(`/p/${slug}`)).text();
    expect(page).toContain('>Toco viola.\n\nAulas em casa.\né');
    expect(/name="description" content="([^"]*)"/.exec(page)![1]).toBe('Toco viola. Aulas em casa.…');
    const lines = (await published({ phrase: 'a\n'.repeat(400) })).profile.phrase as string;
    expect(lines.split('\n').length).toBe(31);
  });
  it('has an address even with a Japanese name, and is found without accents', async () => {
    const { slug } = await published({ name: '見本 太郎' });
    expect(slug).toMatch(/^m-[a-z0-9]+$/);
    await published({ name: 'Conceição Único' });
    const text = await (await new Browser().ask('/?q=conceicao+unico')).text();
    expect(text).toContain('>Conceição Único</a>');
    expect(await (await new Browser().ask('/?q=conceicao&kind=band')).text()).toContain('Nobody here with this search yet.');
  });
  it('is found by what the person plays, by what they are and by the city, in any order', async () => {
    await published({ name: 'Bia Lua', kind: 'teacher', city: 'Belém', phrase: 'Rabeca para crianças e adultos.' });
    const found = async (q: string) => (await (await new Browser().ask(`/?q=${encodeURIComponent(q)}`)).text()).includes('>Bia Lua</a>');
    expect(await found('rabeca')).toBe(true);
    expect(await found('BELEM rabeca')).toBe(true);
    expect(await found('professora belém')).toBe(false);
    expect(await found('professor belém')).toBe(true);
    expect(await found('rabeca recife')).toBe(false);
  });
  it('shows the drawing that was chosen, the first one of its kind when none was, and only drawings that exist', async () => {
    const page = async (slug: string) => (await new Browser().ask(`/p/${slug}`)).text();
    const chosen = await published({ art: 'trumpet', sleeve: 'sky' });
    expect(await page(chosen.slug)).toContain('/art/trumpet-sky.svg');
    const odd = await published({ art: '"><script>', kind: 'school' });
    expect(odd.profile.art).toBe('piano');
    // A profile from before the drawings.
    await db.prepare("UPDATE profiles SET art = '' WHERE id = ?").bind(odd.id).run();
    expect(await page(odd.slug)).toContain('/art/piano-wine.svg');
    const picture = await new Browser().ask('/art/trumpet-sky.svg');
    expect(picture.headers.get('Content-Type')).toBe('image/svg+xml');
    expect(await picture.text()).not.toMatch(/undefined|NaN/);
    for (const bad of ['trumpet-pink.svg', 'tuba-sky.svg', 'trumpet-sky', 'constructor-sky.svg']) expect((await new Browser().ask(`/art/${bad}`)).status, bad).toBe(404);
  });

  const webp = (chunks: [string, Buffer][]) => {
    const body = Buffer.concat(chunks.flatMap(([kind, data]) => [Buffer.from(kind), Buffer.from(new Uint32Array([data.length]).buffer), data, Buffer.alloc(data.length & 1)]));
    return Buffer.concat([Buffer.from('RIFF'), Buffer.from(new Uint32Array([body.length + 4]).buffer), Buffer.from('WEBP'), body]);
  };
  const vp8 = (side: number, size = 200): [string, Buffer] => {
    const data = Buffer.alloc(size);
    data.set([0, 0, 0, 0x9d, 1, 0x2a]);
    data.writeUInt16LE(side, 6);
    data.writeUInt16LE(side, 8);
    return ['VP8 ', data];
  };
  const withPhoto = (bytes: Buffer) => {
    const form = filled();
    form.set('photo', new Blob([new Uint8Array(bytes)]), 'photo');
    return form;
  };
  it('keeps a photo in two sizes, and an old one, with only one, still shows', async () => {
    const { who } = await member();
    const form = withPhoto(webp([vp8(1280, 400_000)]));
    form.set('photo_small', new Blob([new Uint8Array(webp([vp8(640, 90_000)]))]), 'photo');
    const { slug } = (await who.post('profile', form)).body;
    const text = await (await new Browser().ask(`/p/${slug}`)).text();
    const [, small, large] = /srcset="(\S+) 640w, (\S+) 1280w"/.exec(text)!;
    const size = async (src: string) => (await (await new Browser().ask(src)).arrayBuffer()).byteLength;
    expect(await size(large!)).toBe(webp([vp8(1280, 400_000)]).length);
    expect(await size(small!)).toBe(webp([vp8(640, 90_000)]).length);
    expect((await new Browser().ask(`${large}/medium`)).status).toBe(404);
    form.set('photo_small', new Blob([new Uint8Array(webp([vp8(1280)]))]), 'photo');
    expect((await who.post('profile', form)).body.fields).toEqual({ photo: 'photo' });

    form.delete('photo_small');
    await who.post('profile', form);
    const again = /srcset="(\S+) 640w/.exec(await (await new Browser().ask(`/p/${slug}`)).text())![1]!;
    expect(await size(again)).toBe(webp([vp8(1280, 400_000)]).length);
  });
  it('leaves out of a JPEG what some browsers write in it, and nothing else', () => {
    const part = (marker: number, text: string) => Buffer.concat([Buffer.from([0xff, marker, 0, text.length + 2]), Buffer.from(text)]);
    const [start, jfif, exif, color, table, scan] = [Buffer.from([0xff, 0xd8]), part(0xe0, 'JFIF'), part(0xe1, 'Exif the place'), part(0xe2, 'ICC'), part(0xdb, 'table'), Buffer.concat([part(0xda, 'scan'), Buffer.from([1, 2, 0xff, 0, 0xff, 0xe1, 3, 0xff, 0xd9])])];
    const clean = bare(new Uint8Array(Buffer.concat([start, jfif, exif, color, part(0xfe, 'comment'), table, scan])));
    expect(Buffer.from(clean).equals(Buffer.concat([start, jfif, color, table, scan]))).toBe(true);
  });
  it('takes a small photo, and refuses a false one, a large one and one that tells the place', async () => {
    const { who } = await member();
    const saved = await who.post('profile', withPhoto(webp([vp8(640)])));
    expect(saved.status).toBe(200);
    const text = await (await who.ask(`/p/${saved.body.slug}`)).text();
    const src = /src="(\/photo\/[^"]+)"/.exec(text)![1]!;
    const answer = await new Browser().ask(src);
    expect(answer.headers.get('Content-Type')).toBe('image/webp');
    expect(answer.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(Buffer.from(await answer.arrayBuffer()).equals(webp([vp8(640)]))).toBe(true);
    const bad: Record<string, Buffer> = {
      page: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)">'.padEnd(200)),
      wide: webp([vp8(3000)]),
      heavy: webp([vp8(640, 490_000)]),
      gps: webp([vp8(640), ['EXIF', Buffer.alloc(40)]]),
      jpegGps: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, 60]), Buffer.alloc(200)]),
    };
    for (const [name, bytes] of Object.entries(bad)) expect((await who.post('profile', withPhoto(bytes))).body.fields, name).toEqual({ photo: 'photo' });
    await who.post('show', { on: 0 });
    expect((await new Browser().ask(src)).status).toBe(404);
    expect((await new Browser().ask(`/p/${saved.body.slug}`)).status).toBe(404);
    expect((await who.ask(src)).status).toBe(200);
    await who.post('show', { on: 1 });
    expect((await new Browser().ask(src)).status).toBe(200);
  });
});

describe('stars', () => {
  it('count once for each person, with or without an account, and never for oneself', async () => {
    const { who, id } = await published();
    expect((await who.post('star', { id, on: 1 })).body.error).toBe('own');
    const visitor = new Browser();
    expect((await visitor.post('star', { id, on: 1 })).body).toEqual({ stars: 1, on: true });
    expect((await visitor.post('star', { id, on: 1 })).body).toEqual({ stars: 1, on: true });
    const { who: other } = await member();
    expect((await other.post('star', { id, on: 1 })).body.stars).toBe(2);
    expect((await visitor.post('star', { id, on: 0 })).body).toEqual({ stars: 1, on: false });
    expect((await visitor.post('star', { id, on: 0 })).body.stars).toBe(1);
    expect(await (await other.ask('/')).text()).toContain('aria-pressed="true"');
  });
  const give = async (who: Browser, id: string, on = 1) => {
    const { status, body } = await who.post('star', { id, on, turnstile: 'x' });
    return status === 200 ? body.stars : body.error;
  };
  it('are not given again by whoever signs out, nor to oneself', async () => {
    const { who: owner, id } = await published();
    const { who } = await member();
    expect(await give(who, id)).toBe(1);
    await who.post('leave', {});
    expect(await (await who.ask('/')).text()).toContain('aria-pressed="true"');
    expect(await give(who, id)).toBe(1);
    // (and it can still be taken back)
    expect(await give(who, id, 0)).toBe(0);
    expect(await give(who, id)).toBe(1);
    await owner.post('leave', {});
    expect(await give(owner, id)).toBe('own');
    // The session ends by itself, or its cookie is erased alone: the page of the profile had already tied the two.
    const { who: other } = await member();
    await other.ask('/me');
    expect(await give(other, id)).toBe(2);
    other.jar.delete('__Host-s');
    expect(await give(other, id)).toBe(2);
    expect((await row(id)).stars).toBe(2);
  });
  it('that were given before signing in become the account\'s, and the same one twice is one', async () => {
    const [{ id }, { id: second }] = [await published(), await published()];
    // The account gives one at the computer; the telephone, still with no account, gives the same one and another.
    const { who } = await member();
    expect(await give(who, id)).toBe(1);
    const phone = new Browser();
    expect([await give(phone, id), await give(phone, second)]).toEqual([2, 1]);
    phone.jar.set('__Host-s', who.jar.get('__Host-s')!);
    await phone.ask('/me');
    expect([(await row(id)).stars, (await row(second)).stars]).toEqual([1, 1]);
    expect(await give(who, second)).toBe(1);
  });
  it('are one for a device with no account, also in a private window; and another person there can sign in', async () => {
    const { who: owner, id } = await published();
    await owner.ask('/me');
    const first = new Browser();
    expect(await give(first, id)).toBe(1);
    const hidden = new Browser(first.ip, first.agent);
    expect(await give(hidden, id)).toBe('device');
    // In the same school, with another browser; and with the same browser, somewhere else.
    expect(await give(new Browser(first.ip), id)).toBe(2);
    expect(await give(new Browser(undefined, first.agent), id)).toBe(3);
    expect(await give(new Browser(owner.ip, owner.agent), id)).toBe('device');
    // The person signs in: it is still one star. A second person signs in on the same kind of device: two.
    const signIn = async () => {
      const { who } = await member();
      const there = new Browser(first.ip, first.agent);
      there.jar.set('__Host-s', who.jar.get('__Host-s')!);
      return there;
    };
    expect(await give(await signIn(), id)).toBe(3);
    expect(await give(await signIn(), id)).toBe(4);
    const { n } = await db.prepare('SELECT COUNT(*) AS n FROM stars WHERE profile_id = ?').bind(id).first();
    expect((await row(id)).stars).toBe(n);
    // After 30 days the device is forgotten.
    await db.prepare('UPDATE stars SET created = created - 31 * 86400 WHERE profile_id = ?').bind(id).run();
    await sweep({ DB: db } as any);
    expect((await db.prepare('SELECT COUNT(*) AS n FROM stars WHERE profile_id = ? AND device IS NOT NULL').bind(id).first()).n).toBe(0);
  });
  it('ask for a person when many come from one connection', async () => {
    const { id } = await published();
    turnstile = false;
    const results = [];
    for (let i = 0; i < 6; i++) results.push((await new Browser('10.9.9.9').post('star', { id, on: 1 })).status);
    turnstile = true;
    expect(results).toEqual([200, 403, 403, 403, 403, 403]);
    expect((await row(id)).stars).toBe(1);
  });
  it('work without the script, and go back only to a page of ours', async () => {
    const { id } = await published();
    const send = (back: string) => new Browser().ask('/api/star', { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ id, on: '1', back }).toString() });
    expect((await send('/pt-br/?kind=band')).headers.get('Location')).toBe('/pt-br/?kind=band');
    for (const back of ['https://evil.example', '//evil.example', '/\\evil.example', '/\t/evil.example']) expect((await send(back)).headers.get('Location')).toBe('/');
  });
  it('order the wall: the most first, and with as many, who came last; whatever an old address asks', async () => {
    const [first, second, third] = [await published(), await published(), await published()];
    const at = Math.floor(Date.now() / 1000);
    for (const [i, { id }] of [first, second, third].entries()) await db.prepare('UPDATE profiles SET published = ? WHERE id = ?').bind(at + i * 60, id).run();
    const visitor = new Browser();
    const order = async (query = '') => {
      const text = await (await new Browser().ask(`/pt-br/${query}`)).text();
      return [first, second, third].map(({ slug }) => ({ slug, at: text.indexOf(`/p/${slug}"`) })).sort((a, b) => a.at - b.at).map(({ slug }) => slug);
    };
    // (many, so that the three are on the first page)
    await db.prepare('UPDATE profiles SET stars = stars + 50 WHERE id IN (?, ?, ?)').bind(first.id, second.id, third.id).run();
    expect(await order()).toEqual([third.slug, second.slug, first.slug]);
    await visitor.post('star', { id: first.id, on: 1 });
    expect(await order()).toEqual([first.slug, third.slug, second.slug]);
    expect(await order('?order=new')).toEqual([first.slug, third.slug, second.slug]);
    await visitor.post('star', { id: first.id, on: 0 });
    expect(await order()).toEqual([third.slug, second.slug, first.slug]);
  });
});

describe('visits', () => {
  const UA = 'Mozilla/5.0 (Linux; Android 15; CUBOT NOTE) Chrome/140';
  const today = () => Math.floor(Date.now() / 86400000);
  const totals = async (id: string) => (await db.prepare('SELECT SUM(views) AS views, SUM(clicks) AS clicks FROM visits WHERE profile_id = ?').bind(id).first()) as { views: number; clicks: number };
  /** The count is made after the answer. */
  const visit = async (who: Browser, id: string, click = false, agent = UA) => {
    expect((await who.post('visit', { id, click }, { 'User-Agent': agent })).body).toEqual({ ok: true });
    await new Promise((done) => setTimeout(done, 60));
  };

  it('count a person once a day, not a robot, not the owner, not a profile that is not up', async () => {
    const { who, id } = await published();
    const one = new Browser();
    for (let i = 0; i < 3; i++) await visit(one, id);
    expect(await totals(id)).toEqual({ views: 1, clicks: 0 });
    for (let i = 0; i < 2; i++) await visit(one, id, true);
    expect(await totals(id)).toEqual({ views: 1, clicks: 1 });
    await visit(who, id);
    for (const robot of ['Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 'WhatsApp/2.23', 'facebookexternalhit/1.1']) await visit(new Browser(), id, false, robot);
    await visit(new Browser(), 'nobody');
    expect(await totals(id)).toEqual({ views: 1, clicks: 1 });
    // Two people in the same house, each with a browser of their own.
    await visit(new Browser(one.ip), id, false, 'Mozilla/5.0 (iPhone) Safari');
    expect((await totals(id)).views).toBe(2);
    await who.post('show', { on: 0 });
    await visit(new Browser(), id);
    expect((await totals(id)).views).toBe(2);
    expect((await new Browser().ask('/api/visit', { method: 'POST', headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) })).status).toBe(403);
  });
  it('keep no address and no browser, and the code of the day goes with the daily sweep', async () => {
    const { id } = await published();
    const one = new Browser();
    await visit(one, id);
    const { results } = await db.prepare("SELECT key FROM limits WHERE key LIKE 'view:%'").all();
    expect(results.length).toBeGreaterThan(0);
    expect(JSON.stringify(results)).not.toContain(one.ip);
    expect(JSON.stringify(results)).not.toMatch(/CUBOT|Mozilla/);
    await db.prepare("UPDATE limits SET until = 1 WHERE key LIKE 'view:%'").run();
    await db.prepare('INSERT INTO visits (profile_id, day, views) VALUES (?, ?, 5)').bind(id, today() - 500).run();
    await sweep({ DB: db } as any);
    expect((await db.prepare("SELECT key FROM limits WHERE key LIKE 'view:%'").all()).results).toEqual([]);
    expect((await totals(id)).views).toBe(1);
  });
  it('are shown to the owner alone, for 30 days, and only when there are enough to be glad of', async () => {
    const { who, id, slug } = await published();
    const mine = async () => (await who.ask('/me')).text();
    expect(await mine()).toContain('Share the link to get your first visits');
    const put = (day: number, views: number, clicks: number) => db.prepare('INSERT OR REPLACE INTO visits (profile_id, day, views, clicks) VALUES (?, ?, ?, ?)').bind(id, day, views, clicks).run();
    await put(today() - 30, 700, 70);
    await put(today() - 29, 1200, 4);
    await put(today(), 34, 1);
    const page = await mine();
    expect(page).toContain('<dd>1,234</dd>');
    expect(page).toContain('<dd>5</dd>');
    expect(page).not.toContain('first visits');
    for (const at of [`/p/${slug}`, '/']) expect(await (await new Browser().ask(at)).text()).not.toContain('1,234');
    await who.post('show', { on: 0 });
    expect(await mine()).not.toContain('1,234');
  });
});

describe('reports', () => {
  const link = (id: string, expires = Math.floor(Date.now() / 1000) + 999) =>
    ({ p: id, e: String(expires), s: createHmac('sha256', SECRET).update(`decide:${id}:${expires}`).digest('base64url') });
  const decide = (at: any, verdict: string) =>
    new Browser().ask('/decidir', { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ ...at, verdict }).toString() });

  it('never hide a profile, however many: only the decision does, and the same person counts once', async () => {
    const { who, id, slug } = await published();
    const open = async () => (await db.prepare('SELECT COUNT(*) AS n FROM reports WHERE profile_id = ? AND settled IS NULL').bind(id).first()).n;
    const one = new Browser();
    for (let i = 0; i < 4; i++) expect((await one.post('report', { id, reason: 'scam', detail: 'x' })).status).toBe(200);
    // The same connection with its cookies cleared is still the same.
    await new Browser(one.ip).post('report', { id, reason: 'scam' });
    expect(await open()).toBe(1);
    const others = Array.from({ length: 9 }, () => new Browser());
    for (const other of others) await other.post('report', { id, reason: 'minor' });
    expect(await open()).toBe(10);
    expect((await row(id)).state).toBe('public');
    expect((await new Browser().ask(`/p/${slug}`)).status).toBe(200);
    // "Hide" does, and the person cannot undo it.
    expect((await decide(link(id), 'hide')).status).toBe(303);
    expect((await new Browser().ask(`/p/${slug}`)).status).toBe(404);
    await who.post('show', { on: 1 });
    expect((await row(id)).state).toBe('blocked');
    // "Keep": up again, and the same people cannot report it again.
    expect((await decide(link(id), 'keep')).status).toBe(303);
    expect((await row(id)).state).toBe('public');
    for (const again of [one, ...others]) await again.post('report', { id, reason: 'scam' });
    expect(await open()).toBe(0);
  });
  it('go by e-mail with the link to decide; a pile on one profile stops at six, but not what is urgent', async () => {
    const { id } = await published();
    const got: { subject: string; text: string }[] = [];
    const env: any = { DB: db, SECRET, ORIGIN: origin, MAIL_TO: 'a@example.com', MAIL_FROM: 'b@example.com', EMAIL: { send: async (mail: any) => void got.push(mail) } };
    const send = async (i: number, reason: string) => {
      const work: Promise<unknown>[] = [];
      await report(env, new Request(origin, { headers: { 'CF-Connecting-IP': `10.251.0.${i}` } }), null, { id, reason, detail: '' }, (x) => void work.push(x));
      await Promise.all(work);
    };
    for (let i = 0; i < 8; i++) await send(i, 'other');
    expect(got).toHaveLength(6);
    expect(got[2]!.text).toContain('O perfil continua no ar até você decidir.');
    expect(got[2]!.text).toContain(`${origin}/decidir?p=${id}&`);
    await send(8, 'minor');
    expect(got[6]!.subject).toMatch(/^URGENTE: /);
    expect((await byId(env, id))!.state).toBe('public');
  });
  it('are decided on a page that asks first; an old or false link does nothing', async () => {
    const { who, device, id } = await published();
    const at = link(id);
    const page = await new Browser().ask(`/decidir?${new URLSearchParams(at)}`);
    expect(page.status).toBe(200);
    expect((await row(id)).state).toBe('public');
    expect((await decide(link(id, 5), 'ban')).status).toBe(403);
    expect((await decide({ ...at, p: 'other' }, 'ban')).status).toBe(403);
    await decide(at, 'hide');
    expect((await row(id)).state).toBe('blocked');
    await who.post('profile', filled());
    expect((await row(id)).state).toBe('blocked');
    await decide(at, 'ban');
    expect((await who.ask('/me')).status).toBe(303);
    expect((await device.enter(new Browser())).body.error).toBe('banned');
    await decide(at, 'keep');
    expect((await device.enter(new Browser())).status).toBe(200);
    await decide(at, 'close');
    expect((await new Browser().post('passkey-start', { create: true })).body.error).toBe('closed');
    await decide(at, 'open');
    expect((await new Browser().post('passkey-start', { create: true })).status).toBe(200);
  });
});

describe('somebody who means harm', () => {
  it('gets one star from many requests at the same instant', async () => {
    const { id } = await published();
    // A slow look at the database, so that every request asks before any has written.
    const slow = (at: any): any => ({ bind: (...x: unknown[]) => slow(at.bind(...x)), first: () => at.first(), run: () => at.run(), all: async () => at.all().then((x: any) => new Promise((k) => setTimeout(() => k(x), 150))) });
    const env = { DB: { prepare: (sql: string) => slow(db.prepare(sql)), batch: (x: any) => db.batch(x) }, SECRET, ORIGIN: origin } as any;
    const ask = () => star(env, new Request(origin, { headers: { 'CF-Connecting-IP': '10.9.9.7', 'User-Agent': 'One and the same' } }), null, id, true, 'x');
    await Promise.all(Array.from({ length: 5 }, ask));
    expect((await row(id)).stars).toBe(1);
  });
  it('cannot send more than fits, even without saying how much it is, nor something that is not a form', async () => {
    const { who } = await member();
    const send = (path: string, type: string, chunks: number) => {
      let left = chunks;
      const body = new ReadableStream({ pull: (c) => (left-- > 0 ? c.enqueue(new Uint8Array(100_000).fill(97)) : c.close()) });
      return who.ask(path, { method: 'POST', duplex: 'half', body, headers: { Origin: origin, Accept: 'application/json', 'Content-Type': type } }).then((x) => x.status, () => 'closed');
    };
    const [form, text] = ['multipart/form-data; boundary=x', 'application/x-www-form-urlencoded'];
    // (closed: the answer came while there was still more to send)
    for (const [path, type] of [['/api/profile', form], ['/api/star', 'application/json'], ['/decidir', text]]) expect([413, 'closed']).toContain(await send(path!, type!, 40));
    expect(await send('/api/profile', form, 1)).toBe(400);
  });
  it('cannot put up a picture that is small in one part and huge in another', async () => {
    const chunk = (kind: string, data: Buffer) => Buffer.concat([Buffer.from(kind), Buffer.from(new Uint32Array([data.length]).buffer), data]);
    const vp8 = (side: number) => {
      const data = Buffer.alloc(200);
      data.set([0, 0, 0, 0x9d, 1, 0x2a]);
      data.writeUInt16LE(side, 6);
      data.writeUInt16LE(side, 8);
      return chunk('VP8 ', data);
    };
    const canvas = Buffer.from([0, 0, 0, 0, 0xff, 0x3f, 0, 0xff, 0x3f, 0]);
    const { who } = await member();
    for (const parts of [[vp8(16000), vp8(640)], [chunk('VP8X', canvas), vp8(640)]]) {
      const form = filled();
      form.set('photo', new Blob([new Uint8Array(Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBP'), ...parts]))]), 'photo');
      expect((await who.post('profile', form)).body.fields).toEqual({ photo: 'photo' });
    }
  });
  it('cannot fill the mailbox with urgent reports, nor read or change what is not theirs', async () => {
    const { who, id, slug } = await published({ name: 'Perfil Escondido', phrase: 'Zabumba secreta.' });
    const mail: string[] = [];
    const env = { DB: db, SECRET, ORIGIN: origin, MAIL_TO: 'x', MAIL_FROM: 'y', EMAIL: { send: async (m: any) => mail.push(m.subject) } } as any;
    for (let i = 0; i < 34; i++) {
      const later: Promise<unknown>[] = [];
      await report(env, new Request(origin, { headers: { 'CF-Connecting-IP': `10.8.8.${i}` } }), null, { id, reason: 'scam', detail: '' }, (work) => later.push(work));
      await Promise.all(later);
    }
    expect(mail.length).toBe(30);
    await who.post('show', { on: '0' });
    const other = (await member()).who;
    for (const path of [`/p/${slug}`, `/pt-br/p/${slug}`]) expect((await other.ask(path)).status).toBe(404);
    for (const q of ['zabumba', "' OR 1=1 --", "%' OR state='hidden"]) expect(await (await other.ask(`/?q=${encodeURIComponent(q)}`)).text()).not.toContain('Perfil Escondido');
    await other.post('show', { on: '1', id });
    expect((await row(id)).state).toBe('hidden');
    expect(await (await other.ask('/enter?problem=constructor')).status).not.toBe(500);
    expect(await (await new Browser().ask('/enter?problem=constructor')).text()).not.toContain('native code');
  });
});
