// The Vitrine: a page where people who make music publish themselves (docs/VITRINE.md).
import CSS from 'page:style';
import JS from 'page:script';
import * as account from './account';
import { digest, fromBase64Url } from './crypto';
import { DAY, KINDS, type Context, type Env, type Kind } from './env';
import { BROWSER, cookie, cookies, json, LANGUAGE, OAUTH, page, redirect, Refusal, secure, SESSION } from './http';
import { isLocale, LOCALES, path, preferred, words, type Locale } from './i18n';
import { FAVICON } from './icons';
import { decisionAllowed } from './mail';
import * as profiles from './profiles';
import { draw } from './art';
import * as views from './views';

let assets: { css: string; js: string } | null = null;
async function names(): Promise<{ css: string; js: string }> {
  assets ??= { css: `/s/${(await digest(CSS)).slice(0, 12)}.css`, js: `/s/${(await digest(JS)).slice(0, 12)}.js` };
  return assets;
}

const forever = 'public, max-age=31536000, immutable';

async function font(env: Env): Promise<Response> {
  for (const address of (env.FONT_URLS ?? '').split(' ').filter(Boolean)) {
    const found = await fetch(address, { cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 30 * DAY, '400-599': 60 } } } as RequestInit);
    // A page in the place of the font (the app answers any address) is not it.
    if (found.ok && /font|octet-stream/.test(found.headers.get('Content-Type') ?? ''))
      return new Response(found.body, { headers: { 'Content-Type': 'font/woff2', 'Cache-Control': forever } });
  }
  return new Response(null, { status: 404, headers: { 'Cache-Control': 'public, max-age=300' } });
}

/** Where a form goes back to: only an address of ours. */
const inside = (value: unknown): string => (typeof value === 'string' && /^\/(?![/\\])[^\s\\]*$/.test(value) && value.length < 400 ? value : '/');

async function photo(env: Env, request: Request, id: string, version: string, size: string): Promise<Response> {
  const profile = await profiles.byId(env, id);
  if (!profile?.photo || profile.photo !== version || (size && size !== 'small')) throw new Refusal(404, 'not_found');
  const open = profile.state === 'public';
  if (!open && (await account.current(env, request))?.id !== profile.account_id) throw new Refusal(404, 'not_found');
  const file = await profiles.photoOf(env, id, size === 'small');
  const bytes = file && fromBase64Url(file.bytes);
  if (!bytes) throw new Refusal(404, 'not_found');
  return new Response(bytes, {
    headers: {
      'Content-Type': file.type,
      // An hour: a photo that has to leave the air leaves it soon.
      'Cache-Control': open ? 'public, max-age=3600' : 'private, no-store',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'cross-origin',
    },
  });
}

async function sitemap(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare("SELECT slug, lang, updated FROM profiles WHERE state = 'public' ORDER BY published DESC LIMIT 5000").all<{
    slug: string;
    lang: Locale;
    updated: number;
  }>();
  const rows = [
    ...LOCALES.map((locale) => `<url><loc>${env.ORIGIN}${path(locale)}</loc></url>`),
    ...results.map(
      (row) => `<url><loc>${env.ORIGIN}${path(row.lang, `p/${row.slug}`)}</loc><lastmod>${new Date(row.updated * 1000).toISOString().slice(0, 10)}</lastmod></url>`,
    ),
  ];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${rows.join('')}</urlset>`, {
    headers: { 'Content-Type': 'application/xml', 'Cache-Control': 'public, max-age=3600' },
  });
}

async function api(env: Env, request: Request, name: string, context: Context): Promise<Response> {
  // Every change comes from a page of ours: another site cannot send one in the person's name.
  if (request.headers.get('Origin') !== env.ORIGIN) throw new Refusal(403, 'origin');
  if (Number(request.headers.get('Content-Length') ?? 0) > 700_000) throw new Refusal(413, 'fields', { photo: 'photo' });
  const type = request.headers.get('Content-Type') ?? '';
  const form = type.includes('form') ? await request.formData() : null;
  const body = form ? null : ((await request.json().catch(() => null)) as Record<string, unknown> | null);
  if (!form && (!body || typeof body !== 'object')) throw new Refusal(400, 'general');
  const get = (key: string): unknown => (form ? form.get(key) : body![key]);
  const wantsJson = (request.headers.get('Accept') ?? '').includes('application/json');
  const later = (work: Promise<unknown>) => context.waitUntil(work);
  const me = await account.current(env, request);
  const signedIn = (): account.Account => {
    if (!me) throw new Refusal(401, 'signed_out');
    return me;
  };
  const done = (result: unknown, set?: string | null): Response => {
    const answer = wantsJson ? json(result) : redirect(inside(get('back')));
    if (set) answer.headers.append('Set-Cookie', set);
    return answer;
  };
  switch (name) {
    case 'star': {
      const on = String(get('on')) === '1' || get('on') === true;
      const { cookie: set, ...result } = await profiles.star(env, request, me, String(get('id') ?? ''), on, get('turnstile'));
      return done(result, set);
    }
    case 'visit':
      // Whatever happens here, the person's visit goes on.
      later(profiles.visit(env, request, me, String(get('id') ?? ''), get('click') === true).catch((error) => console.error('visit', error)));
      return json({ ok: true });
    case 'report': {
      const set = await profiles.report(env, request, me, { id: String(get('id') ?? ''), reason: get('reason'), detail: get('detail') }, later);
      return done({ ok: true }, set);
    }
    case 'profile': {
      if (!form) throw new Refusal(400, 'general');
      const saved = await profiles.save(env, signedIn(), form, later);
      return done({ slug: saved.slug, state: saved.state });
    }
    case 'show':
      await profiles.show(env, signedIn(), String(get('on')) === '1');
      return done({ ok: true });
    case 'leave': {
      const browser = me && (await profiles.tie(env, request, me));
      const answer = done({ ok: true }, await account.signOut(env, request));
      if (browser) answer.headers.append('Set-Cookie', browser);
      return answer;
    }
    case 'erase':
      await account.erase(env, signedIn().id);
      return done({ ok: true }, cookie(SESSION, '', 0));
    case 'passkey-start':
      return json(await account.passkeyStart(env, request, me, get('create') === true));
    case 'passkey-create':
      return done({ ok: true }, await account.passkeyCreate(env, request, body ?? {}, me));
    case 'passkey-enter':
      return done({ ok: true }, await account.passkeyEnter(env, body ?? {}));
    case 'email-start': {
      const t = words(isLocale(String(get('locale'))) ? (get('locale') as Locale) : 'en').enter;
      return json({ id: await account.emailStart(env, request, body ?? {}, t.mailSubject, t.mailText) });
    }
    case 'email-enter':
      return done({ ok: true }, await account.emailEnter(env, request, body ?? {}));
  }
  throw new Refusal(404, 'not_found');
}

async function decide(env: Env, request: Request, url: URL, view: views.View): Promise<Response> {
  const posting = request.method === 'POST';
  if (posting && request.headers.get('Origin') !== env.ORIGIN) throw new Refusal(403, 'origin');
  const given = posting ? await request.formData() : url.searchParams;
  const id = await decisionAllowed(env, given);
  const profile = await profiles.byId(env, id);
  if (!profile) return page(views.messagePage(view, 'Este perfil não existe mais', 'A própria pessoa apagou a conta.'), 404);
  if (posting) {
    const verdict = String(given.get('verdict'));
    if (verdict === 'open' || verdict === 'close')
      await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('signups', ?1) ON CONFLICT (key) DO UPDATE SET value = ?1")
        .bind(verdict === 'close' ? 'closed' : 'open')
        .run();
    else await profiles.decide(env, profile, verdict);
    const back = new URLSearchParams({ p: id, e: String(given.get('e')), s: String(given.get('s')) });
    return redirect(`/decidir?${back}`);
  }
  const file = profile.photo ? await profiles.photoOf(env, id, true) : null;
  const image = file && `data:${file.type};base64,${file.bytes.replaceAll('-', '+').replaceAll('_', '/')}`;
  const link = { p: id, e: String(given.get('e')), s: String(given.get('s')) };
  return page(views.decidePage(view, profile, await profiles.openReports(env, id), image, link, await account.closed(env)));
}

/** The way back from Google, Microsoft or Discord: the only form taken from another site. What proves it is the state, which only
 *  the browser that left here can bring, and the company's signature. */
async function signedInAt(env: Env, request: Request, url: URL, name: string): Promise<Response> {
  let given = url.searchParams;
  if (request.method === 'POST') {
    const type = request.headers.get('Content-Type') ?? '';
    const text = type.startsWith('application/x-www-form-urlencoded') && Number(request.headers.get('Content-Length') ?? 0) <= 65536 ? await request.text() : '';
    given = new URLSearchParams(text.length <= 65536 ? text : '');
  }
  const { to, cookie: set } = await account.oauthBack(env, request, name, given).catch((error: unknown) => {
    if (error instanceof Refusal) return { to: `${path(preferred(request.headers.get('Accept-Language')), 'enter')}?problem=${error.code}`, cookie: '' };
    throw error;
  });
  const answer = redirect(inside(to));
  answer.headers.append('Set-Cookie', cookie(OAUTH, '', 0));
  if (set) answer.headers.append('Set-Cookie', set);
  return answer;
}

async function route(env: Env, request: Request, context: Context): Promise<Response> {
  const url = new URL(request.url);
  const parts = url.pathname.split('/').filter(Boolean);
  const [first = '', second = '', third = '', fourth = ''] = parts;
  const { css, js } = await names();

  if (first === 'api') {
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    return api(env, request, second, context);
  }
  if (first === 'decidir' && (request.method === 'GET' || request.method === 'POST'))
    return decide(env, request, url, { env, locale: 'pt-br', signedIn: false, at: '', assets: { css, js } });
  if (first === 'auth' && third === 'callback' && (request.method === 'GET' || request.method === 'POST')) return signedInAt(env, request, url, second);
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });

  if (url.pathname === css) return new Response(CSS, { headers: { 'Content-Type': 'text/css; charset=utf-8', 'Cache-Control': forever } });
  if (url.pathname === js) return new Response(JS, { headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': forever } });
  if (first === 'archivo.woff2') return font(env);
  if (first === 'favicon.svg' || first === 'favicon.ico')
    return new Response(FAVICON, { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400' } });
  if (first === 'robots.txt')
    return new Response(env.INDEX === '1' ? `User-agent: *\nDisallow: /api/\nDisallow: /auth/\nSitemap: ${env.ORIGIN}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n');
  if (first === 'sitemap.xml') return sitemap(env);
  if (first === 'art') {
    const picture = draw(second);
    if (!picture) throw new Refusal(404, 'not_found');
    return new Response(picture, { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=604800' } });
  }
  if (first === 'photo') return photo(env, request, second, third, fourth);

  if (first === 'lang' && isLocale(second)) {
    // Someone who chooses a language keeps it: the first page then no longer guesses by the browser.
    const to = (url.searchParams.get('to') ?? '').replace(/^\/+/, '');
    const answer = redirect(inside(path(second, to)), 302);
    answer.headers.append('Set-Cookie', cookie(LANGUAGE, second, 365 * DAY));
    return answer;
  }
  if (first === 'auth') {
    const from = url.searchParams.get('from') ?? '';
    return account.oauthStart(env, request, second, path(isLocale(from) ? from : 'en', 'me'));
  }

  const jar = cookies(request);
  const locale: Locale = isLocale(first) && first !== 'en' ? first : 'en';
  const rest = locale === 'en' ? parts : parts.slice(1);
  if (!parts.length && !url.search) {
    const kept = jar.get(LANGUAGE) ?? '';
    const wanted = isLocale(kept) ? kept : preferred(request.headers.get('Accept-Language'));
    if (wanted !== 'en') {
      const answer = redirect(path(wanted), 302);
      answer.headers.set('Vary', 'Accept-Language, Cookie');
      return answer;
    }
  }
  const t = words(locale);
  // Whoever has none of our cookies sees the same page as everyone, so it can be kept for a moment.
  const stranger = !jar.has(SESSION) && !jar.has(BROWSER);
  const me = stranger ? null : await account.current(env, request);
  const at = rest.join('/') + url.search;
  const view: views.View = { env, locale, signedIn: !!me, at, assets: { css, js } };
  const shared = stranger ? { 'Cache-Control': 'public, max-age=0, s-maxage=30' } : undefined;

  if (!rest.length) {
    const asked = url.searchParams;
    const kind = asked.get('kind') as Kind;
    const lang = asked.get('lang') ?? '';
    const query: profiles.Query = {
      kind: KINDS.includes(kind) ? kind : null,
      lang: isLocale(lang) ? lang : null,
      q: (asked.get('q') ?? '').trim().slice(0, 60),
      page: Math.min(200, Math.max(1, Math.floor(Number(asked.get('page')) || 1))),
    };
    const found = await profiles.list(env, query);
    // Nobody at all is another page than nobody with this search.
    const empty = !found.profiles.length && !(await env.DB.prepare("SELECT 1 FROM profiles WHERE state = 'public' LIMIT 1").first());
    const given = await profiles.starred(
      env,
      await profiles.voters(env, request, me),
      found.profiles.map(({ id }) => id),
    );
    return page(views.home(view, query, found.profiles, found.more, given, empty), 200, shared);
  }
  if (rest[0] === 'p' && rest.length === 2) {
    const profile = await profiles.bySlug(env, rest[1]!);
    const own = !!profile && profile.account_id === me?.id;
    if (!profile || (profile.state !== 'public' && !own)) throw new Refusal(404, 'not_found');
    const given = await profiles.starred(env, await profiles.voters(env, request, me), [profile.id]);
    return page(views.profilePage(view, profile, own, given.has(profile.id)), 200, shared);
  }
  if (rest.length === 1) {
    if (rest[0] === 'enter') return me ? redirect(path(locale, 'me')) : page(views.enterPage(view, url.searchParams.get('problem') ?? ''));
    if (rest[0] === 'me') {
      if (!me) return redirect(path(locale, 'enter'));
      const keys = await env.DB.prepare('SELECT 1 FROM passkeys WHERE account_id = ? LIMIT 1').bind(me.id).first();
      const mine = await profiles.mine(env, me);
      const answer = page(views.mePage(view, mine, !!keys, mine?.state === 'public' ? await profiles.seen(env, mine.id) : null));
      // Every way in ends here: from now on this browser is the account's, for the stars, also after signing out.
      const browser = await profiles.tie(env, request, me);
      if (browser) answer.headers.append('Set-Cookie', browser);
      return answer;
    }
    if (rest[0] === 'rules') return page(views.textPage(view, t.rules), 200, shared);
    if (rest[0] === 'privacy') return page(views.textPage(view, t.privacy), 200, shared);
  }
  throw new Refusal(404, 'not_found');
}

async function refused(env: Env, request: Request, error: unknown): Promise<Response> {
  const known = error instanceof Refusal ? error : new Refusal(500, 'general');
  if (!(error instanceof Refusal)) console.error(error instanceof Error ? (error.stack ?? error.message) : 'unknown');
  if ((request.headers.get('Accept') ?? '').includes('application/json')) return json({ error: known.code, fields: known.fields }, known.status);
  const first = new URL(request.url).pathname.split('/')[1] ?? '';
  const decision = first === 'decidir';
  const locale: Locale = decision ? 'pt-br' : isLocale(first) ? first : preferred(request.headers.get('Accept-Language'));
  const t = words(locale);
  const view: views.View = { env, locale, signedIn: false, at: '', assets: await names() };
  const [title, lead] = decision
    ? ['Este link não vale mais', 'Os links de decisão valem por 60 dias. Abra o do e-mail mais recente.']
    : known.status === 404
      ? [t.missing.title, t.missing.lead]
      : [t.errors.general!, (t.errors[known.code === 'fields' ? Object.values(known.fields ?? {})[0]! : known.code] ?? '') as string];
  return page(views.messagePage(view, title, lead), known.status);
}

interface EdgeCache {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}

export default {
  async fetch(request: Request, env: Env, context: Context): Promise<Response> {
    // The cookies of the whole domain (the answer about Analytics, and Google's own) change nothing in a page: only ours do.
    const store = env.EDGE_CACHE === '1' && request.method === 'GET' && !(request.headers.get('Cookie') ?? '').includes('__Host-') ? (caches as unknown as { default: EdgeCache }).default : null;
    // The first page depends on the browser's language, so it is never kept.
    const keep = store && new URL(request.url).pathname !== '/' ? store : null;
    try {
      const place = new Request(request.url);
      const kept = await keep?.match(place);
      if (kept) return kept;
      const answer = secure(await route(env, request, context), env);
      if (keep && answer.status === 200 && !answer.headers.has('Set-Cookie') && (answer.headers.get('Cache-Control') ?? '').startsWith('public'))
        context.waitUntil(keep.put(place, answer.clone()));
      return answer;
    } catch (error) {
      return secure(await refused(env, request, error), env);
    }
  },
  async scheduled(_event: unknown, env: Env): Promise<void> {
    await profiles.sweep(env);
  },
};
