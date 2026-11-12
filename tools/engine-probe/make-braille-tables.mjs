// Item 2e3e of docs/PARIDADE.md: the braille tables the desktop installs, for the web site.
//
// The desktop installs 421 tables next to the app (C:\Program Files\MuseScore 4\tables, 12 MB): the files listed by
// install(FILES …) in src/braille/tables/CMakeLists.txt and src/braille/thirdparty/liblouis/tables/CMakeLists.txt.
// The web build embeds only the 22 the default settings need (src/app/exported_functions.cmake); the others are
// copied here into <out>/braille-tables, and the page downloads a table when the app needs it
// (distr/brailletables.js): the table chosen in Preferences > Braille > "Braille table for lyrics", with the tables it
// includes. liblouis opens an included table itself (the "include" opcode, compileTranslationTable.c), so the page must
// know them first: tables.json gives each file's own includes, and the page follows them.
//
// liblouis reads a table as bytes, or as UTF-16 when it starts with a byte order mark (_lou_getALine). A line's first
// word is its opcode; "#" and "<" start a comment line; the operand of "include" is a file name, resolved against the
// including table's folder (all tables are in one folder).
//
// Usage: node make-braille-tables.mjs <MuseScore source folder> <out folder>
// Writes <out>/braille-tables/<file> for every installed table and <out>/braille-tables/tables.json:
//   { "files": [every table, sorted], "includes": { "<file>": ["<included file>", …] } }
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function installedNames(cmakeText) {
  const block = /install\s*\(\s*FILES([\s\S]*?)DESTINATION/.exec(cmakeText);
  if (!block) return [];
  return block[1].split(/\r?\n/)
    .map((line) => line.replace(/#.*$/, '').trim())
    .filter(Boolean)
    .flatMap((line) => line.split(/\s+/));
}

export function decodeTable(bytes) {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  return new TextDecoder('utf-8').decode(bytes);
}

// The files a table includes, in its order: the operand of each "include" line
export function includesOf(text) {
  const out = [];
  // A backslash at the end of a line joins the next one (_lou_getALine)
  for (const line of text.replace(/\\\r?\n/g, '').split(/\r?\n/)) {
    const words = line.trim().split(/\s+/);
    if (words[0] !== 'include' || !words[1]) continue;
    if (!out.includes(words[1])) out.push(words[1]);
  }
  return out;
}

if (process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) {
  const [src, out] = process.argv.slice(2);
  if (!src || !out) {
    console.error('Usage: node make-braille-tables.mjs <MuseScore source folder> <out folder>');
    process.exit(2);
  }
  const dirs = [join(src, 'src/braille/tables'), join(src, 'src/braille/thirdparty/liblouis/tables')];
  const target = join(out, 'braille-tables');
  mkdirSync(target, { recursive: true });
  const sources = new Map();
  // src/braille/tables first, as the desktop's install order puts the liblouis copy of a file over it: both lists
  // are installed to one folder, the second last
  for (const dir of dirs) {
    for (const name of installedNames(readFileSync(join(dir, 'CMakeLists.txt'), 'utf8'))) sources.set(name, join(dir, name));
  }
  const includes = {};
  let bytes = 0;
  for (const [name, path] of sources) {
    const data = readFileSync(path);
    bytes += data.length;
    copyFileSync(path, join(target, name));
    const inc = includesOf(decodeTable(data));
    if (inc.length) includes[name] = inc;
  }
  const files = [...sources.keys()].sort();
  const missing = Object.entries(includes).flatMap(([f, list]) => list.filter((i) => !sources.has(i)).map((i) => `${f} -> ${i}`));
  writeFileSync(join(target, 'tables.json'), JSON.stringify({ files, includes }));
  console.log(`braille tables: ${files.length} files, ${(bytes / 1048576).toFixed(1)} MB, ${Object.keys(includes).length} with includes`);
  if (missing.length) console.log(`braille tables: includes not installed: ${missing.join(', ')}`);
}
