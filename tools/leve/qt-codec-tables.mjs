// The decoding tables of Qt's codecs, as data files the light engine reads (tools/leve/engine/levetextcodec.cpp,
// items L4b4 and L4m of docs/LEVE.md): the Overture import decodes its texts with QTextCodec, by the character set
// chosen in Preferences > Import (GBK by default). The tables are Qt 6.10.2's own (qt5compat, src/core5/codecs, the
// Core5Compat the desktop app 4.7.6 ships, built without ICU), copied as they are, little-endian 16-bit numbers:
//   gb18030-2.bin   gb18030_2byte_to_ucs (GBK, GB2312 and the 2-byte part of GB18030)
//   gb18030-4.bin   gb18030_to_ucs_index (154 x: begin, end, u16 table offset, u16 algorithmic offset), then
//                   gb18030_4byte_to_ucs (the 4-byte part of GB18030)
//   big5.bin        the four Big5 maps (b5_8140, b5_8E40, b5_C6A1, b5_FA40): for each, a u16 count, then x, y pairs
//   big5hkscs.bin   big5hkscs_to_ucs (Big5-HKSCS, and Big5 where its maps have nothing)
//   jisx0208.bin    jisx0208_to_unicode (EUC-JP, ISO-2022-JP, Shift_JIS; qjpunicode.cpp), 94 x 94
//   jisx0212.bin    jisx0212_to_unicode (EUC-JP, ISO-2022-JP), 94 x 94. The other tables of qjpunicode.cpp (IBM and
//                   CP932 extensions) are only read with UNICODEMAP_JP set, which the desktop app does not set.
//   ksc5601.bin     ksc5601_symbol_to_unicode (1115), ksc5601_hangul_to_unicode (2350), ksc5601_hanja_to_unicode (4888)
//                   (EUC-KR, windows-949; qeuckrcodec.cpp)
//   cp949.bin       cp949_icode_to_unicode (8822, the rest of windows-949)
//   tscii.bin       TsToUn (TSCII; qtsciicodec.cpp), 128 x 3
//   simple.bin      the 128 upper characters of each of the 30 codecs of qsimplecodec.cpp, in its order
// Qt's files are LicenseRef-Qt-Commercial OR LGPL-3.0-only OR GPL-2.0-only OR GPL-3.0-only; here under GPL-3.0.
//   node tools/leve/qt-codec-tables.mjs <qt5compat-6.10.2/src/core5/codecs> <out dir>
// The source files: https://raw.githubusercontent.com/qt/qt5compat/v6.10.2/src/core5/codecs/qgb18030codec.cpp,
// qbig5codec.cpp, qjpunicode.cpp, qeuckrcodec.cpp, qtsciicodec.cpp and qsimplecodec.cpp. The out dir of the repository
// is tools/leve/engine/codecs (make-res.mjs copies it to res/). Also prints the simple codecs' names and aliases.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [codecs, out] = process.argv.slice(2);
if (!codecs || !out) {
  console.error('usage: node tools/leve/qt-codec-tables.mjs <qt5compat src/core5/codecs> <out dir>');
  process.exit(2);
}

/** The numbers of a C array `name[...] = { ... };` in `source`, comments left out, with the declared count checked. */
function array(source, name) {
  const at = source.search(new RegExp(`\\b${name}\\s*(?:\\[\\d*\\]\\s*)+=\\s*\\{`));
  if (at < 0) throw new Error(`no array ${name}`);
  const declared = Number(source.slice(at).match(/\[(\d*)\]/)[1] || NaN);
  const open = source.indexOf('{', at);
  const close = source.indexOf('};', open);
  const body = source.slice(open + 1, close).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const numbers = body.match(/0[xX][0-9a-fA-F]+|\d+/g).map(Number);
  return { numbers, declared };
}

function u16(values) {
  const buffer = Buffer.alloc(values.length * 2);
  values.forEach((v, i) => {
    if (v < 0 || v > 0xffff) throw new Error(`not 16-bit: ${v}`);
    buffer.writeUInt16LE(v, i * 2);
  });
  return buffer;
}

mkdirSync(out, { recursive: true });
const gb = readFileSync(join(codecs, 'qgb18030codec.cpp'), 'utf8');
const two = array(gb, 'gb18030_2byte_to_ucs');
const index = array(gb, 'gb18030_to_ucs_index');
const four = array(gb, 'gb18030_4byte_to_ucs');
if (two.numbers.length !== two.declared || four.numbers.length !== four.declared || index.numbers.length !== index.declared * 4) {
  throw new Error('a GB18030 table has not the size it declares');
}
writeFileSync(join(out, 'gb18030-2.bin'), u16(two.numbers));
const indexBytes = Buffer.alloc(index.declared * 6);
for (let i = 0; i < index.declared; i += 1) {
  const [begin, end, tblOffset, algOffset] = index.numbers.slice(i * 4, i * 4 + 4);
  indexBytes.writeUInt8(begin, i * 6);
  indexBytes.writeUInt8(end, i * 6 + 1);
  indexBytes.writeUInt16LE(tblOffset, i * 6 + 2);
  indexBytes.writeUInt16LE(algOffset, i * 6 + 4);
}
writeFileSync(join(out, 'gb18030-4.bin'), Buffer.concat([indexBytes, u16(four.numbers)]));

const b5 = readFileSync(join(codecs, 'qbig5codec.cpp'), 'utf8');
const maps = ['b5_8140_to_uc_map', 'b5_8E40_to_uc_map', 'b5_C6A1_to_uc_map', 'b5_FA40_to_uc_map'].map((name) => {
  const { numbers } = array(b5, name);
  if (numbers.length % 2) throw new Error(`${name}: not pairs`);
  return Buffer.concat([u16([numbers.length / 2]), u16(numbers)]);
});
writeFileSync(join(out, 'big5.bin'), Buffer.concat(maps));
const hkscs = array(b5, 'big5hkscs_to_ucs');
// Qt's lookup reads it while the index is below 19782 (qt_Big5hkscsToUnicode)
if (hkscs.numbers.length !== 19782) throw new Error(`big5hkscs_to_ucs has ${hkscs.numbers.length} entries`);
writeFileSync(join(out, 'big5hkscs.bin'), u16(hkscs.numbers));

/** A table of exactly `count` numbers. */
function sized(source, name, count) {
  const { numbers } = array(source, name);
  if (numbers.length !== count) throw new Error(`${name} has ${numbers.length} entries, not ${count}`);
  return numbers;
}

const jp = readFileSync(join(codecs, 'qjpunicode.cpp'), 'utf8');
writeFileSync(join(out, 'jisx0208.bin'), u16(sized(jp, 'jisx0208_to_unicode', 94 * 94)));
writeFileSync(join(out, 'jisx0212.bin'), u16(sized(jp, 'jisx0212_to_unicode', 94 * 94)));

const kr = readFileSync(join(codecs, 'qeuckrcodec.cpp'), 'utf8');
writeFileSync(
  join(out, 'ksc5601.bin'),
  u16([
    ...sized(kr, 'ksc5601_symbol_to_unicode', 1115),
    ...sized(kr, 'ksc5601_hangul_to_unicode', 2350),
    ...sized(kr, 'ksc5601_hanja_to_unicode', 4888),
  ]),
);
writeFileSync(join(out, 'cp949.bin'), u16(sized(kr, 'cp949_icode_to_unicode', 8822)));

const ts = readFileSync(join(codecs, 'qtsciicodec.cpp'), 'utf8');
writeFileSync(join(out, 'tscii.bin'), u16(sized(ts, 'TsToUn', 128 * 3)));

// qsimplecodec.cpp: { "name", { "alias", ..., nullptr }, mib, { 128 characters } } for each codec
const simple = readFileSync(join(codecs, 'qsimplecodec.cpp'), 'utf8')
  .replace(/\/\/.*$/gm, '')
  .replace(/\/\*[\s\S]*?\*\//g, '');
const entries = [...simple.matchAll(/\{\s*"([^"]*)"\s*,\s*\{([^}]*)\}\s*,\s*(-?\d+)\s*,\s*\{([^}]*)\}\s*\}/g)].map((m) => ({
  name: m[1],
  aliases: [...m[2].matchAll(/"([^"]*)"/g)].map((a) => a[1]),
  values: m[4].match(/0[xX][0-9a-fA-F]+|\d+/g).map(Number),
}));
if (entries.length !== 30 || entries.some((e) => e.values.length !== 128)) throw new Error('qsimplecodec.cpp: not 30 codecs of 128');
writeFileSync(join(out, 'simple.bin'), u16(entries.flatMap((e) => e.values)));
console.log('wrote gb18030-2.bin, gb18030-4.bin, big5.bin, big5hkscs.bin, jisx0208.bin, jisx0212.bin, ksc5601.bin, cp949.bin, tscii.bin, simple.bin');
console.log(JSON.stringify(entries.map((e) => [e.name, ...e.aliases])));
