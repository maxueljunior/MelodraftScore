// Profiles, stars and reports in the database.
import type { Account } from './account';
import { clean, draft, fold, photo, slugOf, type Draft } from './check';
import { digest, random, toBase64Url } from './crypto';
import { DAY, now, REASONS, URGENT, type Env, type Kind, type Order, type Reason, type Sleeve } from './env';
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
  state: 'public' | 'hidden' | 'review' | 'blocked';
  published: number;
  updated: number;
  stars: number;
  hot: number;
}

export const PAGE = 24;

// "Featured": each star weighs half as much a week later. Kept as a logarithm, the order stays right as time goes by
// without being counted again; a new profile starts as if someone had just given it a star.
const WEEK = 7 * DAY;
const add = (a: number, b: number): number => Math.max(a, b) + Math.log2(1 + 2 ** -Math.abs(a - b));
const heat = (time: number): number => time / WEEK;

export interface Query {
  order: Order;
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
  const order = { featured: 'hot DESC', stars: 'stars DESC, published DESC', new: 'published DESC' }[query.order];
  const select = (by: string, size: number, skip: number) =>
    env.DB.prepare(`SELECT * FROM profiles WHERE ${where.join(' AND ')} ORDER BY ${by} LIMIT ${size} OFFSET ${skip}`)
      .bind(...values)
      .all<Profile>();
  const { results } = await select(order, PAGE + 1, (query.page - 1) * PAGE);
  const more = results.length > PAGE;
  const profiles = results.slice(0, PAGE);
  // Places kept for who has just arrived, so that the first ones do not hold the top for ever.
  if (query.order === 'featured' && query.page === 1 && more) {
    const shown = new Set(profiles.map(({ id }) => id));
    const fresh = (await select('published DESC', 4, 0)).results.filter(({ id }) => !shown.has(id));
    fresh.forEach((profile, i) => profiles.splice(3 + i * 5, 0, profile));
  }
  return { profiles, more };
}

export const bySlug = (env: Env, slug: string) => env.DB.prepare('SELECT * FROM profiles WHERE slug = ?').bind(slug).first<Profile>();
export const byId = (env: Env, id: string) => env.DB.prepare('SELECT * FROM profiles WHERE id = ?').bind(id).first<Profile>();
export const mine = (env: Env, account: Account) =>
  env.DB.prepare('SELECT * FROM profiles WHERE account_id = ?').bind(account.id).first<Profile>();

export const photoOf = (env: Env, id: string) =>
  env.DB.prepare('SELECT type, bytes FROM photos WHERE profile_id = ?').bind(id).first<{ type: string; bytes: string }>();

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
  const file = form.get('photo');
  let picture: { type: string; bytes: string } | null = null;
  if (file && typeof file !== 'string' && file.size) {
    if (file.size > 200_000) throw new Refusal(422, 'fields', { photo: 'photo' });
    const bytes = new Uint8Array(await file.arrayBuffer());
    picture = { type: photo(bytes), bytes: toBase64Url(bytes) };
  }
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
  const steps = [
    env.DB.prepare(
      `INSERT INTO profiles (id, account_id, slug, name, kind, city, online, phrase, lang, sleeve, links, photo, state, search, published, updated, hot, art)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, 'public', ?13, ?14, ?14, ?15, ?16)
       ON CONFLICT (account_id) DO UPDATE SET name = ?4, kind = ?5, city = ?6, online = ?7, phrase = ?8, lang = ?9, sleeve = ?10,
         links = ?11, photo = ?12, search = ?13, updated = ?14, art = ?16`,
    ).bind(id, account.id, slug, name, kind, city, values.online ? 1 : 0, phrase, lang, sleeve, JSON.stringify(values.links), picked, search, time, heat(time), art),
  ];
  if (picture)
    steps.push(
      env.DB.prepare(
        'INSERT INTO photos (profile_id, type, bytes) VALUES (?1, ?2, ?3) ON CONFLICT (profile_id) DO UPDATE SET type = ?2, bytes = ?3',
      ).bind(id, picture.type, picture.bytes),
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
  [profile.name, `${profile.kind} | ${[profile.city, profile.online ? 'online' : ''].filter(Boolean).join(', ')}`, profile.phrase, ...(JSON.parse(profile.links) as string[]), `${env.ORIGIN}/p/${profile.slug}`].join('\n');

export async function show(env: Env, account: Account, visible: boolean): Promise<void> {
  // Only between the two states that are the person's own: what a report or Melodraft hid stays hidden.
  await env.DB.prepare('UPDATE profiles SET state = ? WHERE account_id = ? AND state = ?')
    .bind(visible ? 'public' : 'hidden', account.id, visible ? 'hidden' : 'public')
    .run();
}

// Stars. One for an account, or one for a browser.

export async function voters(request: Request, account: Account | null): Promise<string[]> {
  const browser = cookies(request).get(BROWSER);
  return [account ? `a:${account.id}` : '', browser ? `b:${await digest(browser)}` : ''].filter(Boolean);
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
  if (account && profile.account_id === account.id) throw new Refusal(403, 'own');
  let who = await voters(request, account);
  let fresh: string | null = null;
  if (!who.length) {
    const browser = random(16);
    fresh = cookie(BROWSER, browser, 400 * DAY);
    who = [`b:${await digest(browser)}`];
  }
  const already = (await starred(env, who, [id])).has(id);
  if (already === on) return { stars: profile.stars, on, cookie: fresh };
  const time = now();
  if (on) {
    const from = await connection(env, request);
    // A school or a house shares one connection, so many stars are first asked to show there is a person, then refused.
    const [here, all] = [await count(env, `star:${from}:${id}`, DAY), await count(env, `star:${from}`, DAY)];
    if (here > 40 || all > 300) throw new Refusal(429, 'slow_down');
    if ((here > 4 || all > 40) && !(await human(env, request, token))) throw new Refusal(403, 'human');
    const done = await env.DB.prepare('INSERT OR IGNORE INTO stars (profile_id, voter, created) VALUES (?, ?, ?)').bind(id, who[0], time).run();
    if (done.meta.changes)
      await env.DB.prepare('UPDATE profiles SET stars = stars + 1, hot = ? WHERE id = ?').bind(add(profile.hot, heat(time)), id).run();
  } else {
    await limit(env, `unstar:${await connection(env, request)}`, 300, DAY);
    const { results } = await env.DB.prepare(
      `DELETE FROM stars WHERE profile_id = ? AND voter IN (${who.map(() => '?').join(', ')}) RETURNING created`,
    )
      .bind(id, ...who)
      .all<{ created: number }>();
    let hot = profile.hot;
    for (const { created } of results) hot += Math.log2(Math.max(1 - 2 ** (heat(created) - hot), 1e-9));
    await env.DB.prepare('UPDATE profiles SET stars = MAX(0, stars - ?), hot = ? WHERE id = ?')
      .bind(results.length, Math.max(hot, heat(profile.published)), id)
      .run();
  }
  const { stars } = (await byId(env, id))!;
  return { stars, on, cookie: fresh };
}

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
  let who = (await voters(request, account))[0];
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
  const hide = open >= 3 && profile.state === 'public';
  if (hide) await env.DB.prepare("UPDATE profiles SET state = 'review' WHERE id = ? AND state = 'public'").bind(profile.id).run();
  if (open <= 6)
    after(
      decisionLink(env, profile.id).then((decide) =>
        tell(
          env,
          `${URGENT.includes(reason) ? 'URGENTE: ' : ''}denúncia na Vitrine, ${profile.name} (${REASON_PT[reason]})`,
          `Motivo: ${REASON_PT[reason]}\n${detail ? `A pessoa escreveu: ${detail}\n` : ''}Denúncias em aberto: ${open}${hide ? '\nO perfil foi ocultado sozinho, até você decidir.' : ''}\n\n${describe(env, profile)}\n\nOcultar, manter ou banir:\n${decide}`,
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
    on('UPDATE reports SET ip = NULL WHERE created < ? AND ip IS NOT NULL', time - 30 * DAY),
  ]);
}

export type { Sleeve };
