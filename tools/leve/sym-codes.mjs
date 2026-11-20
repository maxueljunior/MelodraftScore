// The fallback music font's symbol codes (item L2m): the table the engine reads instead of opening Bravura (382 KB
// with Brotli) for the code of a <sym> in a text, the MusicXML import's text2syms and the MEI import's symbols.
// And the symbols each other music font has not got (item L2o), which it measures and draws with Bravura: the table
// leve_wanted_files reads to guess, before a score opens, that its layout will open Bravura.
//   node tools/leve/sym-codes.mjs
// tools/leve/setup.sh runs it after each build. The engine writes the tables from the fonts themselves, as it loads
// them (leve_sym_codes_write and leve_fallback_syms_write, tools/leve/engine/leveengravingfonts.cpp), into
// .cache/leve/res/fonts/bravura/symcodes.txt and .cache/leve/res/fonts/fallbacksyms.txt; then a new engine, which
// reads them, checks them against the fonts: for the first, every symbol (its code and its text) and every Unicode
// code (its symbol) (leve_sym_codes_check); for the second, every symbol of every font (leve_fallback_syms_check).
// When anything differs the table is removed, so the engine asks the font (or guesses without it), and this fails.
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cacheDir, startEngine } from './engine.mjs';

const table = join(cacheDir, 'res/fonts/bravura/symcodes.txt');
const fallbackTable = join(cacheDir, 'res/fonts/fallbacksyms.txt');

const writer = await startEngine({ quiet: true });
if (writer.call('leve_sym_codes_write', 'number', ['string'], ['/work/symcodes.txt']) !== 1) {
  console.error('the engine could not write the table');
  process.exit(1);
}
writeFileSync(table, writer.engine.FS.readFile('/work/symcodes.txt'));
if (writer.call('leve_fallback_syms_write', 'number', ['string'], ['/work/fallbacksyms.txt']) !== 1) {
  console.error('the engine could not write the table of the symbols each font has not got');
  process.exit(1);
}
writeFileSync(fallbackTable, writer.engine.FS.readFile('/work/fallbacksyms.txt'));

const started = Date.now();
const checker = await startEngine({ quiet: true });
const check = (name) => {
  const pointer = checker.call(name, 'number');
  const result = JSON.parse(checker.engine.UTF8ToString(pointer));
  checker.call('leve_free', null, ['number'], [pointer]);
  return result;
};
const result = check('leve_sym_codes_check');
const fallback = check('leve_fallback_syms_check');
const seconds = ((Date.now() - started) / 1000).toFixed(0);
if (!result.table || result.symbolsDiffering !== 0 || result.codesDiffering !== 0) {
  rmSync(table, { force: true });
  console.error(`the table does not answer as the font: ${JSON.stringify(result)}; removed`);
  process.exit(1);
}
if (!fallback.table || fallback.differing !== 0 || fallback.fontsMissing !== 0 || fallback.fontsInTable !== fallback.fonts) {
  rmSync(fallbackTable, { force: true });
  console.error(`the table of the symbols each font has not got does not answer as the fonts: ${JSON.stringify(fallback)}; removed`);
  process.exit(1);
}
console.log(
  `${table}: ${result.lines} symbols apart from glyphnames.json; the same as the font for ${result.symbols} symbols and ${result.codes} codes`,
);
console.log(
  `${fallbackTable}: ${fallback.lacking} symbols not got in ${fallback.fonts} fonts; the same as the fonts for ${fallback.symbols} symbols each (${seconds} s)`,
);
