// The liblouis tables the Braille panel reads (item L3f), copied into the engine's data folder as res/braille/: the
// desktop installs MuseScore's own tables (src/braille/tables) and liblouis's (src/braille/thirdparty/liblouis/tables)
// into one folder, its "tables" (NotationBraille::tablesDefaultDirPath). Only the ones the panel reads, each with the
// tables it includes: the page downloads them when the panel opens.
//   node tools/leve/braille-tables.mjs <MuseScore source> <output dir>    (make-res.mjs runs it)
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The tables louis.cpp and NotationBraille name: the welcome's (unicode.dis with en-us-g2.ctb, initTables), the lyrics'
 *  and texts' with the default of Preferences > Braille (en-ueb-g1.ctb, BrailleConfiguration), and the one that writes
 *  a measure's braille in Unicode (ascii-to-unicode.dis, BrailleEngravingItemList::addEngravingItem). */
export const BRAILLE_TABLES = ['unicode.dis', 'en-us-g2.ctb', 'en-ueb-g1.ctb', 'ascii-to-unicode.dis'];

/** The tables `roots` name and the ones they include, by name, with the file each is read from in `source`. */
export function brailleTableFiles(source, roots = BRAILLE_TABLES) {
  const dirs = [join(source, 'src/braille/tables'), join(source, 'src/braille/thirdparty/liblouis/tables')];
  const files = new Map();
  const add = (name) => {
    if (files.has(name)) return;
    const path = dirs.map((dir) => join(dir, name)).find((p) => existsSync(p));
    if (!path) throw new Error(`no braille table ${name} in ${dirs.join(' or ')}`);
    files.set(name, path);
    for (const [, included] of readFileSync(path, 'latin1').matchAll(/^\s*include\s+(\S+)/gm)) add(included);
  };
  roots.forEach(add);
  return files;
}

/** Copies them into `out`/braille. Returns how many files and bytes. */
export function copyBrailleTables(source, out) {
  const to = join(out, 'braille');
  mkdirSync(to, { recursive: true });
  let bytes = 0;
  const files = brailleTableFiles(source);
  for (const [name, path] of files) {
    copyFileSync(path, join(to, name));
    bytes += readFileSync(path).length;
  }
  return { files: files.size, bytes };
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
