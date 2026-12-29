// Mede a busca "O que você quer fazer?" (item L48) nas frases de prova: node tools/leve/busca/mede.mjs [es|fr|de|ja|zh] [erros] [so-dicionario] [modelo=<outro .bin>]
// Usa o código e o modelo do app (leve/src/ask/, leve/src/models/ask-small.bin; com uma delas, o modelo e as provas dessa língua). provas.json: [frase, funções aceitas
// ("-" é assunto de fora), prova, língua]; tambem.json: outras respostas que também servem.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';

const root = resolve(import.meta.dirname, '../../..');
const here = (name) => JSON.parse(readFileSync(join(import.meta.dirname, name), 'utf8'));
const vite = await createServer({ configFile: false, root: join(root, 'leve'), server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const get = (path) => vite.ssrLoadModule(`/src/${path}`);
const [{ MENUS }, { buildCatalog }, { AskWords }, { mix }, { AskModel }] = await Promise.all(['menuData.ts', 'ask/askCatalog.ts', 'ask/askWords.ts', 'ask/askMix.ts', 'ask/askModel.ts'].map(get));
const own = ['es', 'fr', 'de', 'ja', 'zh'].find((l) => process.argv.includes(l));
const other = own ? (await get(`ask/askData.${own}.ts`)).default : undefined;
const titles = own ? (await get(`locales/${own}.data.ts`)).DATA.menus : [];
/** Os títulos dos menus, na ordem deles (i18n.ts, localizeMenus) */
const titleOf = new Map();
const walk = (list) => {
  for (const entry of list) {
    if (!entry) continue;
    titleOf.set(entry, titles[titleOf.size]);
    if (Array.isArray(entry.sub)) walk(entry.sub);
  }
};
walk(MENUS);
const words = new AskWords(buildCatalog(MENUS, undefined, other, other && ((entry) => titleOf.get(entry))), other?.words);
const file = process.argv.find((a) => a.startsWith('modelo='))?.slice(7) ?? join(root, `leve/src/models/ask-small${own ? `-${own}` : ''}.bin`);
const model = process.argv.includes('so-dicionario') ? null : await AskModel.from(new Blob([readFileSync(file)]));
const also = own ? {} : here('tambem.json');
const groups = {};
const wrong = [];
for (const [text, kinds, group] of here(own ? `provas.${own}.json` : 'provas.json')) {
  const g = (groups[group] ??= { n: 0, seen: 0, first: 0, sure: 0, sureRight: 0, off: 0, refused: 0 });
  const answer = mix(text, words, words.search(text), model && model.guess(text));
  const ids = answer.found.map((entry) => entry.id);
  if (kinds === '-') {
    g.off += 1;
    if (answer.kind === 'none') g.refused += 1;
    else wrong.push(`de fora [${group}] ${text} -> ${ids}`);
    continue;
  }
  const good = `${kinds} ${also[text] ?? ''}`.trim().split(' ');
  g.n += 1;
  const first = good.includes(ids[0]);
  const seen = [...ids, ...(answer.others ?? []).map((entry) => entry.id)].some((id) => good.includes(id));
  if (seen) g.seen += 1;
  if (first) g.first += 1;
  if (answer.kind === 'sure' || answer.kind === 'cannot') {
    g.sure += 1;
    if (first) g.sureRight += 1;
  }
  if (!seen) wrong.push(`não apareceu [${group}] ${text} -> ${answer.kind} ${ids} (era ${kinds})`);
}
const part = (a, b) => (b ? `${a}/${b} (${Math.round((a / b) * 100)}%)` : '-');
for (const [name, g] of Object.entries(groups)) {
  console.log(`${name.padEnd(6)} na tela ${part(g.seen, g.n)} | primeira ${part(g.first, g.n)} | resposta única certa ${part(g.sureRight, g.sure)} | assunto de fora recusado ${part(g.refused, g.off)}`);
}
if (process.argv.includes('erros')) console.log(wrong.join('\n'));
await vite.close();
