// Mede a busca com frases de músicos de verdade (item L48c): node tools/leve/busca/reais.mjs [pt|en|es|fr|de|ja|zh] [prova|tudo] [erros] [so-dicionario] [modelo=<outro .bin>] [escrito=<json: frase, frase como foi escrita>]
// Sem dizer nada, só a metade de trabalho. A metade "prova" se lê no fim: não se conserta a busca por ela.
// reais.json: [frase, funções aceitas, metade, língua, de onde veio]. "-" é assunto de fora do app; "!" é o que o app não faz:
// certo é dizer que não há, ou mostrar opções sem certeza; errado é uma resposta única que promete.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';

const root = resolve(import.meta.dirname, '../../..');
const has = (word) => process.argv.includes(word);
const after = (name) => process.argv.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1);
const vite = await createServer({ configFile: false, root: join(root, 'leve'), server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const get = (path) => vite.ssrLoadModule(`/src/${path}`);
const [{ MENUS }, { buildCatalog }, { AskWords }, { mix }, { AskModel }, { asAsked }] = await Promise.all(['menuData.ts', 'ask/askCatalog.ts', 'ask/askWords.ts', 'ask/askMix.ts', 'ask/askModel.ts', 'ask/askFold.ts'].map(get));
const all = JSON.parse(readFileSync(join(import.meta.dirname, 'reais.json'), 'utf8'));
const written = after('escrito') ? JSON.parse(readFileSync(after('escrito'), 'utf8')) : {};
const asked = ['pt', 'en', 'es', 'fr', 'de', 'ja', 'zh'].filter((l) => has(l));
const part = (a, b) => (b ? `${a}/${b} (${Math.round((a / b) * 100)}%)` : '-');

/** Os títulos dos menus na língua, na ordem deles (i18n.ts, localizeMenus) */
const titlesOf = (titles) => {
  const of = new Map();
  const walk = (list) => {
    for (const entry of list) {
      if (!entry) continue;
      of.set(entry, titles[of.size]);
      if (Array.isArray(entry.sub)) walk(entry.sub);
    }
  };
  walk(MENUS);
  return of;
};
const tools = new Map();
/** O dicionário e o modelo de uma língua: o português e o inglês são os mesmos */
async function toolsOf(lang) {
  const own = lang === 'pt' || lang === 'en' ? undefined : lang;
  const key = own ?? 'pt';
  if (!tools.has(key)) {
    const other = own && (await get(`ask/askData.${own}.ts`)).default;
    const titles = own && titlesOf((await get(`locales/${own}.data.ts`)).DATA.menus);
    const file = after('modelo') ?? join(root, `leve/src/models/ask-small${own ? `-${own}` : ''}.bin`);
    const model = has('so-dicionario') || !existsSync(file) ? null : await AskModel.from(new Blob([readFileSync(file)]));
    tools.set(key, [new AskWords(buildCatalog(MENUS, undefined, other, own && ((entry) => titles.get(entry))), other?.words), model]);
  }
  return tools.get(key);
}

const groups = {};
const wrong = [];
for (const [stored, kinds, half, lang] of all) {
  if ((asked.length && !asked.includes(lang)) || (!has('tudo') && half !== (has('prova') ? 'prova' : 'trabalho'))) continue;
  const text = asAsked(written[stored] ?? stored);
  const [words, model] = await toolsOf(lang);
  const g = (groups[lang] ??= { n: 0, seen: 0, first: 0, sure: 0, sureRight: 0, off: 0, offRight: 0, offNone: 0 });
  const answer = mix(text, words, words.search(text), model && model.guess(text));
  const ids = answer.found.map((entry) => entry.id);
  const shown = [...ids, ...(answer.others ?? []).map((entry) => entry.id)];
  const good = kinds.split(' ');
  const none = answer.kind === 'none' || answer.kind === 'cannot';
  const single = answer.kind === 'sure' || answer.kind === 'cannot';
  if (good.every((id) => id === '-' || id === '!')) {
    g.off += 1;
    g.offRight += answer.kind !== 'sure';
    g.offNone += none;
    if (answer.kind === 'sure') wrong.push(`prometeu [${lang}] ${text} -> ${ids}`);
    continue;
  }
  const said = none && good.includes('!');
  const seen = said || shown.some((id) => good.includes(id));
  const first = said || good.includes(ids[0]);
  g.n += 1;
  g.seen += seen;
  g.first += first;
  g.sure += single;
  g.sureRight += single && first;
  if (!seen) wrong.push(`não apareceu [${lang}] ${text} -> ${answer.kind} ${shown} (era ${kinds})`);
  else if (single && !first) wrong.push(`certeza errada [${lang}] ${text} -> ${answer.kind} ${shown} (era ${kinds})`);
}
for (const [name, g] of Object.entries(groups)) {
  console.log(`${name} na tela ${part(g.seen, g.n)} | primeira ${part(g.first, g.n)} | errada com certeza ${part(g.sure - g.sureRight, g.n)} (${g.sure} respostas únicas) | o que não há: sem prometer ${part(g.offRight, g.off)}, dito que não há ${part(g.offNone, g.off)}`);
}
if (has('erros')) console.log(wrong.join('\n'));
await vite.close();
