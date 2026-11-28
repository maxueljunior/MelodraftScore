// The liblouis tables of the Braille panel (items L3f and L3f3), copied into the engine's data folder as res/braille/:
// the desktop installs MuseScore's own tables (src/braille/tables) and liblouis's (src/braille/thirdparty/liblouis/tables)
// into one folder, its "tables" (NotationBraille::tablesDefaultDirPath). The ones the panel reads, and every table
// Preferences > Braille offers for lyrics (BrailleConfiguration::brailleTableList), each with the tables it includes.
// They are not in res/manifest.json, which the first screen downloads: res/braille.json lists them (brailleIndex), and
// the page downloads it when the panel opens, then only the tables the panel reads and the one chosen, with what they
// include.
//   node tools/leve/braille-tables.mjs <MuseScore source> <output dir>    (make-res.mjs runs it)
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The tables louis.cpp and NotationBraille name: the welcome's (unicode.dis with en-us-g2.ctb, initTables), the lyrics'
 *  and texts' with the default of Preferences > Braille (en-ueb-g1.ctb, BrailleConfiguration), and the one that writes
 *  a measure's braille in Unicode (ascii-to-unicode.dis, BrailleEngravingItemList::addEngravingItem). */
export const BRAILLE_TABLES = ['unicode.dis', 'en-us-g2.ctb', 'en-ueb-g1.ctb', 'ascii-to-unicode.dis'];

/** The tables a line of a table includes: liblouis's `include` opcode (with `noback` or `nofor` before it). */
const INCLUDE = /^[ \t]*(?:(?:noback|nofor)[ \t]+)?include[ \t]+(\S+)/gm;

/** The tables `text` includes, by name. */
export const includesOf = (text) => [...text.matchAll(INCLUDE)].map((m) => m[1]);

/** Preferences > Braille's "Braille table for lyrics" choices, as BrailleConfiguration::brailleTableList gives them
 *  ("Unified English uncontracted braille [en-ueb-g1.ctb]"), in its order. */
export function brailleTableList(source) {
  const code = readFileSync(join(source, 'src/braille/internal/brailleconfiguration.cpp'), 'utf8');
  const at = code.indexOf('BrailleConfiguration::brailleTableList');
  if (at < 0) throw new Error('no brailleTableList in brailleconfiguration.cpp');
  const body = code.slice(at, code.indexOf('};', at));
  const list = [...body.matchAll(/"((?:[^"\\]|\\.)*\[[^\]]+\])"/g)].map((m) => m[1]);
  if (list.length < 100) throw new Error(`brailleconfiguration.cpp: ${list.length} braille tables`);
  return list;
}

/** The file of a choice ("… [en-ueb-g1.ctb]": en-ueb-g1.ctb), as updateTableForLyricsFromPreferences takes it. */
export const tableFile = (choice) => /\[([^\]]+)\]/.exec(choice)?.[1] ?? '';

/** The tables `roots` name and the ones they include, by name, with the file each is read from in `source`. */
export function brailleTableFiles(source, roots = [...BRAILLE_TABLES, ...brailleTableList(source).map(tableFile)]) {
  const dirs = [join(source, 'src/braille/tables'), join(source, 'src/braille/thirdparty/liblouis/tables')];
  const files = new Map();
  const add = (name) => {
    if (files.has(name)) return;
    const path = dirs.map((dir) => join(dir, name)).find((p) => existsSync(p));
    if (!path) throw new Error(`no braille table ${name} in ${dirs.join(' or ')}`);
    files.set(name, path);
    for (const included of includesOf(readFileSync(path, 'latin1'))) add(included);
  };
  roots.forEach(add);
  return files;
}

/** Copies them into `out`/braille (only them: a table no longer needed goes). Returns how many files and bytes. */
export function copyBrailleTables(source, out) {
  const to = join(out, 'braille');
  mkdirSync(to, { recursive: true });
  let bytes = 0;
  const files = brailleTableFiles(source);
  for (const name of readdirSync(to)) if (!files.has(name)) rmSync(join(to, name));
  for (const [name, path] of files) {
    copyFileSync(path, join(to, name));
    bytes += readFileSync(path).length;
  }
  return { files: files.size, bytes };
}

/** res/braille.json, from the tables in `res`/braille: { files: { "braille/<name>": [size, hash] }, includes: {
 *  "<name>": [the tables it includes] } } (`hashOf` gives the hash, as res/manifest.json's). */
export function brailleIndex(res, hashOf) {
  const dir = join(res, 'braille');
  const files = {};
  const includes = {};
  if (!existsSync(dir)) return { files, includes };
  for (const name of readdirSync(dir).sort()) {
    const bytes = readFileSync(join(dir, name));
    files[`braille/${name}`] = [bytes.length, hashOf(bytes)];
    const included = includesOf(bytes.toString('latin1'));
    if (included.length) includes[name] = included;
  }
  return { files, includes };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [source, out] = process.argv.slice(2);
  if (!source || !out) {
    console.error('usage: node braille-tables.mjs <MuseScore source> <output dir>');
    process.exit(1);
  }
  const { files, bytes } = copyBrailleTables(source, out);
  console.log(`${files} braille tables, ${bytes} bytes, in ${join(out, 'braille')}`);
}
