// The date and time data of Qt's locales, for the dates of a user's plugin (leve/src/qmlLocale.ts, item L10q16 of
// docs/LEVE.md): the formats, the names of the months and days, AM and PM, the digits and the minus sign of every
// QLocale of Qt 6.10.2 (the prototype's Qt, CLDR 48), from qtbase's src/corelib/text/qlocale_data_p.h and
// src/corelib/time/qromancalendar_data_p.h. Writes two files:
//   leve/src/qmlLocale.data.ts   C and the app's languages (in the worker and the window's code)
//   leve/src/qmlLocales.data.ts  every locale, and the names that stand for one (downloaded only by a plugin that
//                                names a locale: Qt.locale("it"))
//   node tools/leve/qt-locales.mjs <qtbase-6.10.2/src/corelib> [--check]
// The sources: https://download.qt.io (qtbase-everywhere-src-6.10.2.tar.xz). Qt's files are Unicode-3.0 data.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [corelib, flag] = process.argv.slice(2);
if (!corelib) {
  console.error('usage: node tools/leve/qt-locales.mjs <qtbase src/corelib> [--check]');
  process.exit(2);
}
const OUT = join(dirname(fileURLToPath(import.meta.url)), '../../leve/src');
const main = readFileSync(join(corelib, 'text/qlocale_data_p.h'), 'utf8');
const roman = readFileSync(join(corelib, 'time/qromancalendar_data_p.h'), 'utf8');

/** The body of `name[...] = { ... };` */
function body(source, name) {
  const at = source.search(new RegExp(`\\b${name}\\s*\\[[^\\]]*\\]\\s*=\\s*\\{`));
  if (at < 0) throw new Error(`no array ${name}`);
  const open = source.indexOf('{', at);
  return source.slice(open + 1, source.indexOf('\n};', open));
}
const numbersOf = (text) => (text.replace(/\/\/.*$/gm, '').match(/0x[0-9a-f]+|\d+/gi) ?? []).map(Number);
const text16 = (source, name) => numbersOf(body(source, name)).map((n) => String.fromCharCode(n)).join('');
const single = text16(main, 'single_character_data');
const dateFormats = text16(main, 'date_format_data');
const timeFormats = text16(main, 'time_format_data');
const days = text16(main, 'days_data');
const ams = text16(main, 'am_data');
const pms = text16(main, 'pm_data');
const months = text16(roman, 'months_data');

const rowsOf = (source) =>
  body(source, 'locale_data')
    .split('\n')
    .filter((line) => /^\s*\{/.test(line))
    .map((line) => numbersOf(line));
// qlocale_data_p.h's columns: language, script, territory, then the starts of 37 ranges and their 37 sizes
const COLUMNS = 'lStrt lpMid lpEnd lPair lDelm dec group prcnt zero minus plus exp qtOpn qtEnd altQO altQE lDFmt sDFmt lTFmt sTFmt slDay lDays ssDys sDays snDay nDays am pm byte siQnt iecQn crSym crDsp crFmt crFNg ntLng ntTer'.split(' ');
if (COLUMNS.length !== 37 || !main.includes('lang  script   terr lStrt')) throw new Error('the columns of qlocale_data_p.h changed');
const codes = (name) => [...main.slice(main.indexOf(name)).split('\n};')[0].split(';\n')[0].matchAll(/^"([^"\\]+)(?:\\0)?"/gm)].map((m) => m[1]);
const scripts = codes('script_code_list[]');
const territories = codes('territory_code_list[]');
/** Qt's English names (languageToString and the others): one a line, "Central Kurdish" as "Central" */
const titles = (name) => [...main.slice(main.indexOf(`${name}[]`)).split(';\n')[0].matchAll(/^"([^"\\]*)\\0"/gm)].map((m) => m[1]);
const [languageTitles, scriptTitles, territoryTitles] = ['language_name_list', 'script_name_list', 'territory_name_list'].map(titles);
const languages = [...main.matchAll(/LanguageCodeEntry \{(.*?)\}, *\/\/|LanguageCodeEntry \{(.*?)\}\}? *,? *\/\//g)].map((m) =>
  [...(m[1] ?? m[2]).matchAll(/\{([^{}]*)\}?/g)].map((p) => p[1].replace(/[^a-z]/g, '')),
);
const codeOf = (language) => (language === 1 ? 'C' : languages[language].find(Boolean));

const calendar = rowsOf(roman);
const locales = rowsOf(main)
  .filter((row) => row[0])
  .map((n) => {
    const range = (column, text) => {
      const at = COLUMNS.indexOf(column);
      return text.substr(n[3 + at], n[3 + 37 + at]);
    };
    const c = calendar.find((m) => m[0] === n[0] && m[1] === n[1] && m[2] === n[2]);
    // (its columns: standalone long, long, standalone short, short, standalone narrow, narrow)
    const month = (i) => months.substr(c[3 + i], c[9 + i]);
    const or = (own, other) => (own === other ? '' : own);
    return {
      id: n.slice(0, 3),
      data: [
        n[0] === 1 ? 'C' : `${codeOf(n[0])}_${territories[n[2]]}`,
        `${languageTitles[n[0]]}, ${scriptTitles[n[1]]}, ${territoryTitles[n[2]]}`,
        range('lDFmt', dateFormats), range('sDFmt', dateFormats), range('lTFmt', timeFormats), range('sTFmt', timeFormats),
        range('am', ams), range('pm', pms), range('zero', single), range('minus', single),
        month(1), month(3), month(5), range('lDays', days), range('sDays', days), range('nDays', days),
        // (the standalone names, empty where they are the others)
        or(month(0), month(1)), or(month(2), month(3)), or(month(4), month(5)),
        or(range('slDay', days), range('lDays', days)), or(range('ssDys', days), range('sDays', days)), or(range('snDay', days), range('nDays', days)),
      ],
    };
  });
for (const { data } of locales) if (data.some((s) => /[\n\t]/.test(s))) throw new Error(`a line end in ${data[0]}`);

// --- QLocaleData::findLocaleIndex and QLocaleId::withLikelySubtagsAdded (qlocale.cpp)
const likely = [];
{
  const n = numbersOf(body(main, 'likely_subtags'));
  for (let i = 0; i < n.length; i += 6) likely.push([n.slice(i, i + 3), n.slice(i + 3, i + 6)]);
}
function withLikely([l, s, t]) {
  if (l) {
    for (const [k, v] of likely) {
      if (k[0] !== l || (k[2] && k[2] !== t) || (k[1] && k[1] !== s)) continue;
      return [v[0], s && !k[1] ? s : v[1], t && !k[2] ? t : v[2]];
    }
  }
  return [l, s, t];
}
const indexes = numbersOf(body(main, 'locale_index'));
function byId([l, s, t]) {
  if (!indexes[l]) return 0;
  for (let i = indexes[l]; i < locales.length && locales[i].id[0] === l; i++) {
    if ((!t || locales[i].id[2] === t) && (!s || locales[i].id[1] === s)) return i;
  }
  return -1;
}
function find([l, s, t]) {
  const tries = [withLikely([l, s, t]), [l, s, t]];
  if (t) tries.push(withLikely([l, s, 0]), [l, s, 0]);
  if (s) tries.push(withLikely([l, 0, t]), [l, 0, t]);
  for (const id of tries) {
    const at = byId(id);
    if (at >= 0) return at;
  }
  return indexes[withLikely([l, s, t])[0]];
}

// --- Every name that stands for a locale: "pt", "pt_PT", "zh_Hant", "zh_Hant_HK"; qmlLocale.ts takes the longest one
// that matches (with the script and the territory, the script, the territory, the language)
const names = new Map();
const LEGACY = { no: 'nb', tl: 'fil', sh: 'sr', mo: 'ro', iw: 'he', in: 'id', ji: 'yi' };
const withData = languages.map((_, l) => l).filter((l) => l > 1 && indexes[l]);
for (const l of withData) {
  const own = codeOf(l);
  const mine = locales.filter((x) => x.id[0] === l);
  names.set(own, find([l, 0, 0]));
  for (const { id } of mine) {
    names.set(`${own}_${territories[id[2]]}`, find([l, 0, id[2]]));
    names.set(`${own}_${scripts[id[1]]}`, find([l, id[1], 0]));
  }
  for (const { id } of mine) {
    const full = `${scripts[id[1]]}_${territories[id[2]]}`;
    if (names.get(`${own}_${territories[id[2]]}`) !== find(id)) names.set(`${own}_${full}`, find(id));
  }
}
const alias = { ...LEGACY };
for (const l of withData) for (const code of languages[l]) if (code && code !== codeOf(l)) alias[code] = codeOf(l);
// (the names without a need of their own left out: the same locale as the language alone)
const look = (l, s, t) => {
  for (const key of [s && t && `${l}_${s}_${t}`, s && `${l}_${s}`, t && `${l}_${t}`, l]) if (key && names.has(key)) return names.get(key);
  return -1;
};
/** What qmlLocale.ts finds: a script with a territory that has the language in that script wins; else the script */
const runtime = (l, s, t) => {
  if (s && t && !names.has(`${l}_${s}_${t}`)) {
    const at = names.get(`${l}_${t}`);
    if (at !== undefined && scripts[locales[at].id[1]] === s) return at;
  }
  return look(l, s, t);
};
let differ = 0;
for (const l of withData) {
  for (let t = 0; t < territories.length; t++) {
    for (const s of new Set([0, ...locales.filter((x) => x.id[0] === l).map((x) => x.id[1])])) {
      const want = find([l, s, t]);
      if (runtime(codeOf(l), s && scripts[s], t && territories[t]) !== want) {
        if (differ++ < 10) console.error(`${codeOf(l)} ${s && scripts[s]} ${t && territories[t]}: ${locales[want].data[0]}`);
      }
    }
  }
}
if (differ) throw new Error(`${differ} names find another locale than Qt's`);

// --- The files
const js = (s) => `'${s.replace(/[\\']/g, '\\$&')}'`;
const HEAD = `// Written by tools/leve/qt-locales.mjs from Qt 6.10.2's locale data (Unicode CLDR 48, Unicode-3.0): do not edit.\n`;
const APP = { en_US: 'en', pt_BR: 'pt', es: 'es', fr: 'fr', de: 'de', ja: 'ja', zh_CN: 'zh' };
const base =
  `${HEAD}/** C and the app's languages, by MuseScore's code: the name, Qt's enum names, the long and short date and time\n` +
  ` *  formats, AM, PM, the zero, the minus, the months (long, short, narrow), the days (the same), and the standalone\n` +
  ` *  ones where they are others */\nexport const BASE_LOCALES: Record<string, string[]> = {\n` +
  [['C', 0], ...Object.entries(APP).map(([code, l]) => [code, names.get(l)])].map(([code, i]) => `  ${code}: [${locales[i].data.map(js).join(', ')}],\n`).join('') +
  `};\n`;
const strings = [...new Set(locales.flatMap((l) => l.data))];
const at = new Map(strings.map((s, i) => [s, i]));
const all =
  `${HEAD}/** The different texts of every locale, one a line */\nconst TEXTS = ${js(strings.join('\n')).replace(/\n/g, '\\n')}.split('\\n');\n` +
  `/** Each locale's texts (qmlLocale.data.ts's order), as numbers of TEXTS in base 36 */\nconst ROWS = ${js(locales.map((l) => l.data.map((s) => at.get(s).toString(36)).join(' ')).join('\n')).replace(/\n/g, '\\n')}.split('\\n');\n` +
  `/** The names that stand for a locale (the row's number in base 36), and other codes of a language */\n` +
  `const NAMES = ${js([...names].map(([k, i]) => `${k}=${i.toString(36)}`).join(' '))};\nconst CODES = ${js(Object.entries(alias).map(([k, v]) => `${k}=${v}`).join(' '))};\n` +
  `const mapOf = (text: string): Map<string, string> => new Map(text.split(' ').map((pair) => pair.split('=') as [string, string]));\n` +
  `export const LOCALE_NAMES = mapOf(NAMES);\nexport const LANGUAGE_CODES = mapOf(CODES);\n` +
  `export const localeRow = (row: string): string[] => ROWS[parseInt(row, 36)].split(' ').map((t) => TEXTS[parseInt(t, 36)]);\n`;
let stale = false;
for (const [file, text] of [['qmlLocale.data.ts', base], ['qmlLocales.data.ts', all]]) {
  const path = join(OUT, file);
  if (flag === '--check') {
    if (readFileSync(path, 'utf8').replace(/\r\n/g, '\n') !== text) stale = true;
  } else writeFileSync(path, text);
  console.log(`${file}: ${text.length} characters`);
}
console.log(`${locales.length} locales, ${names.size} names`);
if (stale) {
  console.error('the files are not up to date');
  process.exit(1);
}
