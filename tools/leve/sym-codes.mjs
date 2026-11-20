// The fallback music font's symbol codes (item L2m): the table the engine reads instead of opening Bravura (382 KB
// with Brotli) for the code of a <sym> in a text, the MusicXML import's text2syms and the MEI import's symbols.
//   node tools/leve/sym-codes.mjs
// tools/leve/setup.sh runs it after each build. The engine writes the table from Bravura itself, as it loads the font
// (leve_sym_codes_write, tools/leve/engine/leveengravingfonts.cpp), into .cache/leve/res/fonts/bravura/symcodes.txt;
// then a new engine, which reads that table, checks it against the font, for every symbol (its code and its text)
// and every Unicode code (its symbol) (leve_sym_codes_check). When anything differs the table is removed, so the
// engine asks the font, as before, and this fails.
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cacheDir, startEngine } from './engine.mjs';

const table = join(cacheDir, 'res/fonts/bravura/symcodes.txt');

const writer = await startEngine({ quiet: true });
if (writer.call('leve_sym_codes_write', 'number', ['string'], ['/work/symcodes.txt']) !== 1) {
  console.error('the engine could not write the table');
  process.exit(1);
}
writeFileSync(table, writer.engine.FS.readFile('/work/symcodes.txt'));

const started = Date.now();
const checker = await startEngine({ quiet: true });
const pointer = checker.call('leve_sym_codes_check', 'number');
const result = JSON.parse(checker.engine.UTF8ToString(pointer));
checker.call('leve_free', null, ['number'], [pointer]);
const seconds = ((Date.now() - started) / 1000).toFixed(0);
if (!result.table || result.symbolsDiffering !== 0 || result.codesDiffering !== 0) {
  rmSync(table, { force: true });
  console.error(`the table does not answer as the font: ${JSON.stringify(result)}; removed`);
  process.exit(1);
}
console.log(
  `${table}: ${result.lines} symbols apart from glyphnames.json; the same as the font for ${result.symbols} symbols and ${result.codes} codes (${seconds} s)`,
);
