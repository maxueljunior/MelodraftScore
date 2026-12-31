// Profiles, stars and reports in the database.
import type { Account } from './account';
import { clean, draft, fold, photo, PHOTO_BYTES, slugOf, type Draft } from './check';
import { digest, random, sign, toBase64Url } from './crypto';
import { DAY, now, REASONS, URGENT, type Env, type Kind, type Reason, type Sleeve } from './env';
import { BROWSER, cookie, cookies, Refusal } from './http';
import { words, type Locale } from './i18n';
import { connection, count, human, limit } from './limits';
import { decisionLink, tell } from './mail';

export interface Profile extends Omit<Draft, 'links' | 'online' | 'art'> {
  id: string;
  account_id: string;
  slug: string;
  online: number;
  links: string;
  /** Empty in a profile from before the drawings. */
  art: Draft['art'] | '';
  photo: string | null;
  state: 'public' | 'hidden' | 'blocked';
  published: number;
  updated: number;
  stars: number;
}

export const PAGE = 24;

export interface Query {
  kind: Kind | null;
  lang: Locale | null;
  q: string;
  page: number;
}

export async function list(env: Env, query: Query): Promise<{ profiles: Profile[]; more: boolean }> {
  const where = ["state = 'public'"];
  const values: unknown[] = [];
  if (query.kind) values.push(query.kind), where.push(`kind = ?${values.length}`);
  if (query.lang) values.push(query.lang), where.push(`lang = ?${values.length}`);
  // Every word, in any order: "violino recife".
  for (const word of fold(query.q).split(' ').filter(Boolean).slice(0, 6)) values.push(word), where.push(`instr(search, ?${values.length}) > 0`);
  // The most stars first; with as many, who came last. (The owner's choice: the only order there is.)
  const { results } = await env.DB.prepare(
    `SELECT * FROM profiles WHERE ${where.join(' AND ')} ORDER BY stars DESC, published DESC LIMIT ${PAGE + 1} OFFSET ${(query.page - 1) * PAGE}`,
  )
    .bind(...values)
    .all<Profile>();
  const more = results.length > PAGE;
  const profiles = results.slice(0, PAGE);
  return { profiles, more };
}

export const bySlug = (env: Env, slug: string) => env.DB.prepare('SELECT * FROM profiles WHERE slug = ?').bind(slug).first<Profile>();
export const byId = (env: Env, id: string) => env.DB.prepare('SELECT * FROM profiles WHERE id = ?').bind(id).first<Profile>();
export const mine = (env: Env, account: Account) =>
  env.DB.prepare('SELECT * FROM profiles WHERE account_id = ?').bind(account.id).first<Profile>();

/** The small one, for the wall, when there is one: a photo from before the two sizes is only itself. */
export const photoOf = (env: Env, id: string, small = false) =>
  env.DB.prepare(
    small
      ? "SELECT CASE small WHEN '' THEN type ELSE small_type END AS type, CASE small WHEN '' THEN bytes ELSE small END AS bytes FROM photos WHERE profile_id = ?"
      : 'SELECT type, bytes FROM photos WHERE profile_id = ?',
  )
    .bind(id)
    .first<{ type: string; bytes: string }>();

export async function save(env: Env, account: Account, form: FormData, after: (work: Promise<unknown>) => void): Promise<Profile> {
  await limit(env, `save:${account.id}`, 40, 3600);
  const before = await mine(env, account);
  // Everything that is missing is said at once, the acceptance included.
  const agree: Record<string, string> = before || form.get('agree') === '1' ? {} : { agree: 'agree' };
  let values: Draft;
  try {
    values = draft(form);
  } catch (error) {
    throw error instanceof Refusal && error.fields ? new Refusal(error.status, error.code, { ...error.fields, ...agree }) : error;
  }
  if (agree.agree) throw new Refusal(422, 'fields', agree);
  const sent = async (name: string, size: 'large' | 'small') => {
    const file = form.get(name);
    if (!file || typeof file === 'string' || !file.size) return null;
    if (file.size > PHOTO_BYTES[size]) throw new Refusal(422, 'fields', { photo: 'photo' });
    const bytes = new Uint8Array(await file.arrayBuffer());
    return { type: photo(bytes, size), bytes: toBase64Url(bytes) };
  };
  const picture = await sent('photo', 'large');
  const small = picture && (await sent('photo_small', 'small'));
  const time = now();
  const id = before?.id ?? random(9);
  let slug = before?.slug ?? '';
  if (!slug) {
    const base = slugOf(values.name) || 'm';
    const taken = base === 'm' || (await bySlug(env, base));
    slug = taken ? `${base}-${random(4).toLowerCase().replace(/[^a-z0-9]/g, 'x')}` : base;
  }
  const picked = picture ? random(6) : form.get('photo_remove') === '1' ? null : (before?.photo ?? null);
  const { name, kind, city, phrase, lang, sleeve, art } = values;
  // No accents and no capitals: "Sao Paulo" finds São Paulo. What the person plays is in what they wrote.
  const search = fold(`${name} ${city} ${words(lang).kinds[kind].join(' ')} ${phrase}`);
  // ("hot" was for an order that is gone: the column asks for a number)
  const steps = [
    env.DB.prepare(
      `INSERT INTO profiles (id, account_id, slug, name, kind, city, online, phrase, lang, sleeve, links, photo, state, search, published, updated, hot, art)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, 'public', ?13, ?14, ?14, ?15, ?16)
       ON CONFLICT (account_id) DO UPDATE SET name = ?4, kind = ?5, city = ?6, online = ?7, phrase = ?8, lang = ?9, sleeve = ?10,
         links = ?11, photo = ?12, search = ?13, updated = ?14, art = ?16`,
    ).bind(id, account.id, slug, name, kind, city, values.online ? 1 : 0, phrase, lang, sleeve, JSON.stringify(values.links), picked, search, time, 0, art),
  ];
  if (picture)
    steps.push(
      env.DB.prepare(
        `INSERT INTO photos (profile_id, type, bytes, small, small_type) VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT (profile_id) DO UPDATE SET type = ?2, bytes = ?3, small = ?4, small_type = ?5`,
      ).bind(id, picture.type, picture.bytes, small?.bytes ?? '', small?.type ?? ''),
    );
  else if (!picked) steps.push(env.DB.prepare('DELETE FROM photos WHERE profile_id = ?').bind(id));
  await env.DB.batch(steps);
  const saved = (await mine(env, account))!;
  if (!before)
    after(
      decisionLink(env, id).then((decide) =>
        tell(env, `Vitrine: perfil novo, ${name}`, `${describe(env, saved)}\n\nJá está no ar. Só se precisar ocultar ou banir:\n${decide}`),
      ),
    );
  return saved;
}

export const describe = (env: Env, profile: Profile): string =>
  [profile.name, `${profile.kind} | ${[profile.city, profile.online ? 'online' : ''].filter(Boolean).join(', ')}`, clean(profile.phrase), ...(JSON.parse(profile.links) as string[]), `${env.ORIGIN}/p/${profile.slug}`].join('\n');

export async function show(env: Env, account: Account, visible: boolean): Promise<void> {
  // Only between the two states that are the person's own: what a report or Melodraft hid stays hidden.
  await env.DB.prepare('UPDATE profiles SET state = ? WHERE account_id = ? AND state = ?')
    .bind(visible ? 'public' : 'hidden', account.id, visible ? 'hidden' : 'public')
    .run();
}

// Stars. One for each person, who is an account, a browser and a device at once: signing out makes nobody somebody new.

const browserOf = async (request: Request): Promise<string | null> => {
  const browser = cookies(request).get(BROWSER);
  return browser ? `b:${await digest(browser)}` : null;
};
/** The connection and the browser together. The connection alone would take a whole school, or a house, for one person. */
const deviceOf = async (env: Env, request: Request): Promise<string> =>
  `d:${(await sign(env.SECRET, `device:${await connection(env, request)}:${(request.headers.get('User-Agent') ?? '').slice(0, 400)}`)).slice(0, 22)}`;

/** Everyone the person asking may have been: the account, the browser, and the accounts that were used in this browser. */
export async function voters(env: Env, request: Request, account: Account | null): Promise<string[]> {
  const browser = await browserOf(request);
  const before = browser ? (await env.DB.prepare('SELECT account_id FROM devices WHERE code = ? LIMIT 20').bind(browser).all<{ account_id: string }>()).results : [];
  return [...new Set([account ? `a:${account.id}` : '', browser ?? '', ...before.map((row) => `a:${row.account_id}`)])].filter(Boolean);
}

/**
 * Ties the account to the browser and the device it is used in. The stars this browser gave before are now the account's:
 * one that the account had also given, or that is on its own profile, goes away. Returns the browser's cookie when it is new.
 */
export async function tie(env: Env, request: Request, account: Account): Promise<string | null> {
  let browser = await browserOf(request);
  let fresh: string | null = null;
  if (!browser) {
    const drawn = random(16);
    fresh = cookie(BROWSER, drawn, 400 * DAY);
    browser = `b:${await digest(drawn)}`;
  }
  const twice = `SELECT s.profile_id FROM stars s JOIN profiles p ON p.id = s.profile_id
    WHERE s.voter = ?1 AND (p.account_id = ?2 OR EXISTS (SELECT 1 FROM stars t WHERE t.profile_id = s.profile_id AND t.voter = 'a:' || ?2))`;
  const seen = env.DB.prepare('INSERT INTO devices (code, account_id, seen) VALUES (?1, ?2, ?3) ON CONFLICT (code, account_id) DO UPDATE SET seen = ?3');
  await env.DB.batch([
    seen.bind(browser, account.id, now()),
    seen.bind(await deviceOf(env, request), account.id, now()),
    env.DB.prepare(`UPDATE profiles SET stars = MAX(0, stars - 1) WHERE id IN (${twice})`).bind(browser, account.id),
    env.DB.prepare(`DELETE FROM stars WHERE voter = ?1 AND profile_id IN (${twice})`).bind(browser, account.id),
    env.DB.prepare("UPDATE stars SET voter = 'a:' || ?2 WHERE voter = ?1").bind(browser, account.id),
  ]);
  return fresh;
}

export async function starred(env: Env, voter: string[], ids: string[]): Promise<Set<string>> {
  if (!voter.length || !ids.length) return new Set();
  const marks = (n: number) => Array(n).fill('?').join(', ');
  const { results } = await env.DB.prepare(
    `SELECT profile_id FROM stars WHERE profile_id IN (${marks(ids.length)}) AND voter IN (${marks(voter.length)})`,
  )
    .bind(...ids, ...voter)
    .all<{ profile_id: string }>();
  return new Set(results.map((row) => row.profile_id));
}

export async function star(
  env: Env,
  request: Request,
  account: Account | null,
  id: string,
  on: boolean,
  token: unknown,
): Promise<{ stars: number; on: boolean; cookie: string | null }> {
  const profile = await byId(env, id);
  if (!profile || profile.state !== 'public') throw new Refusal(404, 'not_found');
  let fresh = account && (await tie(env, request, account));
  let who = await voters(env, request, account);
  if (on && who.includes(`a:${profile.account_id}`)) throw new Refusal(403, 'own');
  if (!who.length) {
    const browser = random(16);
    fresh = cookie(BROWSER, browser, 400 * DAY);
    who = [`b:${await digest(browser)}`];
  }
  const already = (await starred(env, who, [id])).has(id);
  if (already === on) return { stars: profile.stars, on, cookie: fresh };
  if (on) {
    const device = await deviceOf(env, request);
    const same = await env.DB.prepare(
      `SELECT voter FROM stars WHERE profile_id = ?1 AND device = ?2
       UNION ALL SELECT 'a:' || account_id FROM devices WHERE code = ?2 AND account_id = ?3`,
    )
      .bind(id, device, profile.account_id)
      .all<{ voter: string }>();
    // A private window, or cookies erased. Two people with the same telephone in one house look the same: each can sign in.
    if (!account && same.results.length) throw new Refusal(409, 'device');
    const nameless = same.results.find(({ voter }) => voter.startsWith('b:'))?.voter;
    if (account && nameless) {
      // The star this device gave with no account becomes the account's, and the count stays.
      await env.DB.prepare('UPDATE stars SET voter = ? WHERE profile_id = ? AND voter = ?').bind(`a:${account.id}`, id, nameless).run();
      return { stars: profile.stars, on, cookie: fresh };
    }
    const from = await connection(env, request);
    // A school or a house shares one connection: from the second star with no account (from the fifth with one) each is asked
    // to show there is a person, which most never notice; a great many are refused.
    const [here, all] = [await count(env, `star:${from}:${id}`, DAY), await count(env, `star:${from}`, DAY)];
    if (here > 40 || all > 300) throw new Refusal(429, 'slow_down');
    if ((here > (account ? 4 : 1) || all > 40) && !(await human(env, request, token))) throw new Refusal(403, 'human');
    // The device is looked at again in the very write: many requests at one instant would all have found nothing before.
    const done = await env.DB.prepare(
      `INSERT OR IGNORE INTO stars (profile_id, voter, created, device) SELECT ?1, ?2, ?3, ?4
       WHERE NOT EXISTS (SELECT 1 FROM stars WHERE profile_id = ?1 AND device = ?4 AND (?5 = 0 OR voter LIKE 'b:%'))`,
    )
      .bind(id, who[0], now(), device, account ? 1 : 0)
      .run();
    if (done.meta.changes)
      await env.DB.prepare('UPDATE profiles SET stars = stars + 1 WHERE id = ?').bind(id).run();
  } else {
    await limit(env, `unstar:${await connection(env, request)}`, 300, DAY);
    const { meta } = await env.DB.prepare(`DELETE FROM stars WHERE profile_id = ? AND voter IN (${who.map(() => '?').join(', ')})`)
      .bind(id, ...who)
      .run();
    await env.DB.prepare('UPDATE profiles SET stars = MAX(0, stars - ?) WHERE id = ?').bind(meta.changes, id).run();
  }
  const { stars } = (await byId(env, id))!;
  return { stars, on, cookie: fresh };
}

// Visits. The owner sees two totals, and nobody sees who came.

const ROBOT = /(?<!cu)bot\b|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|whatsapp\/|curl\/|python|^$/i;
/** A person counts once a day for each profile: the connection and the browser together, as a code that the daily sweep erases. */
export async function visit(env: Env, request: Request, account: Account | null, id: string, click: boolean): Promise<void> {
  const agent = (request.headers.get('User-Agent') ?? '').slice(0, 400);
  if (ROBOT.test(agent)) return;
  const profile = await byId(env, id);
  if (!profile || profile.state !== 'public' || profile.account_id === account?.id) return;
  const from = await connection(env, request);
  const what = click ? 'click' : 'view';
  if ((await count(env, `${what}:${(await sign(env.SECRET, `visit:${from}:${agent}`)).slice(0, 22)}:${id}`, DAY)) > 1) return;
  // The same connection with one browser after another is somebody making the number up. (A school does share one.)
  if ((await count(env, `${what}:${from}:${id}`, DAY)) > 40) return;
  const column = click ? 'clicks' : 'views';
  await env.DB.prepare(`INSERT INTO visits (profile_id, day, ${column}) VALUES (?1, ?2, 1) ON CONFLICT (profile_id, day) DO UPDATE SET ${column} = ${column} + 1`)
    .bind(id, Math.floor(now() / DAY))
    .run();
}

export interface Seen {
  views: number;
  clicks: number;
}
/** The last 30 days, today included. */
export const seen = async (env: Env, id: string): Promise<Seen> =>
  (await env.DB.prepare('SELECT COALESCE(SUM(views), 0) AS views, COALESCE(SUM(clicks), 0) AS clicks FROM visits WHERE profile_id = ? AND day > ?')
    .bind(id, Math.floor(now() / DAY) - 30)
    .first<Seen>())!;

// Reports.

const REASON_PT: Record<Reason, string> = {
  scam: 'golpe',
  sexual: 'conteúdo sexual',
  minor: 'menor de idade',
  hate: 'ódio ou ameaça',
  impersonation: 'finge ser outra pessoa',
  copyright: 'usa algo sem permissão',
  spam: 'propaganda que não é de música',
  other: 'outro',
};

export async function report(
  env: Env,
  request: Request,
  account: Account | null,
  body: { id: string; reason: unknown; detail: unknown },
  after: (work: Promise<unknown>) => void,
): Promise<string | null> {
  const profile = await byId(env, body.id);
  if (!profile || profile.state === 'blocked') throw new Refusal(404, 'not_found');
  const reason = body.reason as Reason;
  if (!REASONS.includes(reason)) throw new Refusal(422, 'reason');
  const from = await connection(env, request);
  await limit(env, `report:${from}`, 15, DAY);
  let who = (await voters(env, request, account))[0];
  let fresh: string | null = null;
  if (!who) {
    const browser = random(16);
    fresh = cookie(BROWSER, browser, 400 * DAY);
    who = `b:${await digest(browser)}`;
  }
  // The same person or the same connection counts once for this profile, and not again after "Keep".
  const again = await env.DB.prepare('SELECT 1 FROM reports WHERE profile_id = ? AND (reporter = ? OR ip = ?)').bind(profile.id, who, from).first();
  if (again) return fresh;
  const detail = [...clean(body.detail)].slice(0, 500).join('');
  await env.DB.prepare('INSERT INTO reports (id, profile_id, reason, detail, reporter, ip, created) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(random(9), profile.id, reason, detail, who, from, now())
    .run();
  const open = (await env.DB.prepare('SELECT COUNT(*) AS n FROM reports WHERE profile_id = ? AND settled IS NULL').bind(profile.id).first<{ n: number }>())!.n;
  // No number of reports hides a profile: a few people could agree to take a rival down. Whoever takes care of the Vitrine
  // decides, by the e-mail. A pile of them on one profile stops sending e-mails: at six, or at thirty for what cannot wait.
  if (open <= (URGENT.includes(reason) ? 30 : 6))
    after(
      decisionLink(env, profile.id).then((decide) =>
        tell(
          env,
          `${URGENT.includes(reason) ? 'URGENTE: ' : ''}denúncia na Vitrine, ${profile.name} (${REASON_PT[reason]})`,
          `Motivo: ${REASON_PT[reason]}\n${detail ? `A pessoa escreveu: ${detail}\n` : ''}Denúncias em aberto: ${open}${profile.state === 'public' ? '\nO perfil continua no ar até você decidir.' : ''}\n\n${describe(env, profile)}\n\nOcultar, manter ou banir:\n${decide}`,
        ),
      ),
    );
  return fresh;
}

export const openReports = async (env: Env, id: string) =>
  (
    await env.DB.prepare('SELECT reason, detail, created FROM reports WHERE profile_id = ? AND settled IS NULL ORDER BY created DESC LIMIT 20')
      .bind(id)
      .all<{ reason: Reason; detail: string; created: number }>()
  ).results.map((row) => ({ ...row, label: REASON_PT[row.reason] }));

export async function decide(env: Env, profile: Profile, verdict: string): Promise<void> {
  const state = { hide: 'blocked', keep: 'public', ban: 'blocked' }[verdict];
  if (!state) throw new Refusal(400, 'verdict');
  // "Keep" gives back only what was taken from sight here, never what the person hid.
  const next = verdict === 'keep' && profile.state === 'hidden' ? 'hidden' : state;
  const steps = [
    env.DB.prepare('UPDATE profiles SET state = ? WHERE id = ?').bind(next, profile.id),
    env.DB.prepare('UPDATE reports SET settled = ? WHERE profile_id = ? AND settled IS NULL').bind(now(), profile.id),
    env.DB.prepare('UPDATE accounts SET banned = ? WHERE id = ?').bind(verdict === 'ban' ? 1 : 0, profile.account_id),
  ];
  if (verdict === 'ban') steps.push(env.DB.prepare('DELETE FROM sessions WHERE account_id = ?').bind(profile.account_id));
  await env.DB.batch(steps);
}

/** Every day: what no longer serves goes, and the code of a connection lasts 30 days. */
export async function sweep(env: Env): Promise<void> {
  const time = now();
  const on = (sql: string, value: number) => env.DB.prepare(sql).bind(value);
  await env.DB.batch([
    on('DELETE FROM sessions WHERE expires < ?', time),
    on('DELETE FROM challenges WHERE expires < ?', time),
    on('DELETE FROM limits WHERE until < ?', time),
    on("DELETE FROM devices WHERE seen < ? AND code LIKE 'd:%'", time - 30 * DAY),
    on('DELETE FROM devices WHERE seen < ?', time - 400 * DAY),
    on('UPDATE stars SET device = NULL WHERE created < ? AND device IS NOT NULL', time - 30 * DAY),
    on('DELETE FROM visits WHERE day < ?', Math.floor(time / DAY) - 400),
    on('UPDATE reports SET ip = NULL WHERE created < ? AND ip IS NOT NULL', time - 30 * DAY),
  ]);
}

export type { Sleeve };
