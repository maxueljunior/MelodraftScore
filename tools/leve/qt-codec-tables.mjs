// The decoding tables of Qt's Chinese codecs, as data files the light engine reads (tools/leve/engine/levetextcodec.cpp,
// item L4b4 of docs/LEVE.md): the Overture import decodes its texts with QTextCodec, by the character set chosen in
// Preferences > Import (GBK by default). The tables are Qt 6.10.2's own (qt5compat, src/core5/codecs, the Core5Compat
// the desktop app 4.7.6 ships, built without ICU), copied as they are, little-endian 16-bit numbers:
//   gb18030-2.bin   gb18030_2byte_to_ucs (GBK, GB2312 and the 2-byte part of GB18030)
//   gb18030-4.bin   gb18030_to_ucs_index (154 x: begin, end, u16 table offset, u16 algorithmic offset), then
//                   gb18030_4byte_to_ucs (the 4-byte part of GB18030)
//   big5.bin        the four Big5 maps (b5_8140, b5_8E40, b5_C6A1, b5_FA40): for each, a u16 count, then x, y pairs
//   big5hkscs.bin   big5hkscs_to_ucs (Big5-HKSCS, and Big5 where its maps have nothing)
// Qt's files are LicenseRef-Qt-Commercial OR LGPL-3.0-only OR GPL-2.0-only OR GPL-3.0-only; here under GPL-3.0.
//   node tools/leve/qt-codec-tables.mjs <qt5compat-6.10.2/src/core5/codecs> <out dir>
// The two source files: https://raw.githubusercontent.com/qt/qt5compat/v6.10.2/src/core5/codecs/qgb18030codec.cpp
// and qbig5codec.cpp. The out dir of the repository is tools/leve/engine/codecs (make-res.mjs copies it to res/).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [codecs, out] = process.argv.slice(2);
if (!codecs || !out) {
  console.error('usage: node tools/leve/qt-codec-tables.mjs <qt5compat src/core5/codecs> <out dir>');
  process.exit(2);
}

/** The numbers of a C array `name[...] = { ... };` in `source`, comments left out, with the declared count checked. */
function array(source, name) {
  const at = source.search(new RegExp(`\\b${name}\\s*\\[(\\d*)\\]\\s*=\\s*\\{`));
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
console.log('wrote gb18030-2.bin, gb18030-4.bin, big5.bin, big5hkscs.bin');
