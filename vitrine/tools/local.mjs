// The Vitrine on this computer, with a database that is born empty: for the tests and to look at it.
//   node vitrine/tools/local.mjs [port] [how many example profiles]
import { convertV4MiniflareOptions, Miniflare, Response } from 'miniflare';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { bundle } from '../build.mjs';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

export async function start({ port = 0, bindings = {}, outbound } = {}) {
  const code = await bundle();
  // The address has to be known before the start: it is the one a passkey belongs to.
  const chosen = port || 20000 + Math.floor(Math.random() * 20000);
  const origin = bindings.ORIGIN ?? `http://localhost:${chosen}`;
  const font = readFileSync(here('../../leve/src/fonts/archivo-latin-wdth-normal.woff2'));
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: [{ type: 'ESModule', path: 'worker.js', contents: code }],
    compatibilityDate: '2026-12-01',
    port: chosen,
    host: '127.0.0.1',
    d1Databases: { DB: 'vitrine' },
    bindings: { SECRET: 'a secret of the tests', FONT_URLS: 'https://font.test/archivo.woff2', ...bindings, ORIGIN: origin },
    outboundService: async (request) => {
      if (request.url === 'https://font.test/archivo.woff2') return new Response(font, { headers: { 'Content-Type': 'font/woff2' } });
      return (await outbound?.(request)) ?? new Response('no network in the tests', { status: 502 });
    },
  }));
  await mf.ready;
  const db = await mf.getD1Database('DB');
  for (const file of readdirSync(here('../migrations')).sort())
    for (const sql of readFileSync(here(`../migrations/${file}`), 'utf8').replace(/^--.*$/gm, '').split(';'))
      if (sql.trim()) await db.prepare(sql).run();
  return { mf, db, origin };
}

/** Example people, only for looking at the page here. They never leave this computer. */
export async function examples(db, many) {
  const people = [
    ['Ana Exemplo', 'musician', 'Recife', 'Violinista. Toco em casamentos e gravações, e adoro um forró bem tocado.', 'wine', 'pt-br'],
    ['Quarteto Modelo', 'band', 'Porto Alegre', 'Quarteto de cordas para festas, igrejas e trilhas.', 'mustard', 'pt-br'],
    ['Jo', 'teacher', 'Lisboa', 'Piano para quem acha que já é tarde para começar.', 'cream', 'pt-br'],
    ['Escola de Música Exemplo da Vila', 'school', 'Belo Horizonte', 'Aulas de sopro, cordas e canto para todas as idades.', 'green', 'pt-br'],
    ['Donaudampfschifffahrts Kapelle', 'band', 'Passau', 'Blasmusik auf dem Wasser und an Land.', 'cobalt', 'de'],
    ['見本 太郎', 'composer', '京都', '映像とゲームのための作曲と編曲をしています。', 'ink', 'ja'],
    ['示例琴行', 'shop', '上海', '小提琴、琴弓和维修。', 'wine', 'zh-cn'],
    ['Lutherie Exemple', 'luthier', 'Mirecourt', 'Violons, altos et archets faits à la main.', 'mustard', 'fr'],
    ['Bartholomew Featherstonehaugh-Example III', 'musician', 'Llanfairpwllgwyngyll', 'Church organ, harmonium and anything with pipes.', 'green', 'en'],
    ['Estudio Ejemplo', 'studio', 'Medellín', 'Grabamos voces, coros y bandas en vivo.', 'cobalt', 'es'],
    ['Sample Strings', 'shop', 'Leeds', 'Strings, bows and honest advice.', 'ink', 'en'],
    ['Profa. Modelo', 'teacher', '', 'Teoria e harmonia, do zero ao vestibular.', 'mustard', 'pt-br'],
  ];
  const time = Math.floor(Date.now() / 1000);
  const inks = ['cobalt', 'wine', 'mustard', 'green', 'sky', 'cream', 'ink'];
  for (let i = 0; i < many; i++) {
    const [name, kind, city, phrase, sleeve, lang] = people[i % people.length];
    const shown = i < people.length ? name : `${name} ${i}`;
    const at = time - i * 7200;
    const links = i % 5 === 2 ? [] : ['https://www.instagram.com/exemplo', 'https://www.youtube.com/@exemplo', 'https://exemplo.com.br/', 'https://wa.me/5500000000000'].slice(0, 1 + (i % 4));
    await db.batch([
      db.prepare('INSERT INTO accounts (id, created) VALUES (?, ?)').bind(`x${i}`, at),
      db
        .prepare(
          `INSERT INTO profiles (id, account_id, slug, name, kind, city, online, phrase, lang, sleeve, links, photo, state, search, published, updated, stars, hot, art)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'public', ?, ?, ?, ?, ?, ?)`,
        )
        .bind(`p${i}`, `x${i}`, `exemplo-${i}`, shown, kind, city, i % 3 === 0 || !city ? 1 : 0, phrase, lang, i < people.length ? sleeve : inks[(i * 3) % 7], JSON.stringify(links), `${shown} ${city} ${phrase}`.toLowerCase(), at, at, (i * 7) % 23, at / 604800, ['violin', 'drum', 'piano', '', 'trumpet', 'mic', '', 'flute', 'voices', '', 'guitar', 'pandeiro'][i % 12]),
    ]);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { db, origin } = await start({ port: Number(process.argv[2] ?? 8799) });
  await examples(db, Number(process.argv[3] ?? 12));
  console.log(origin);
}
