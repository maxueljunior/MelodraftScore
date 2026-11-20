// The Overture character sets of Preferences > Import against the real app (item L4m of docs/LEVE.md): an Overture
// file whose copyright text is made of test bytes (every byte, every two-byte pair, ...; the copyright becomes the
// score's "copyright", <rights> in MusicXML, as the importer reads it: importove.cpp), imported with each character
// set by the engine and by MuseScore Studio 4.7.6 (tools/leve/import-real.ps1 -Charset), both as MusicXML, compared
// line by line (compare-musicxml.mjs); where they differ, the first character of <rights> that differs.
//   node tools/leve/check-ove-charsets.mjs --make <dir>    # writes <dir>/<text>.ove and <dir>/real.ps1, which runs the app
//   node tools/leve/check-ove-charsets.mjs <dir> [charset ...]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { compareMusicXml } from './compare-musicxml.mjs';
import { startEngine } from './engine.mjs';

const root = resolve(import.meta.dirname, '../..');
const base = join(root, 'tests/fixtures/import-options/cond-bar-number.ove');
const range = (from, to, step = 1) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

/** The test texts, without 0 (the importer stops a text at its first 0: getByteArray in ove.cpp). */
const TEXTS = {
  // every byte
  bytes: [0x5b, ...range(1, 0xff), 0x5d],
  // the same, after a byte order mark of UTF-16 (little-endian, then big-endian)
  bomle: [0xff, 0xfe, ...range(1, 0xff)],
  bombe: [0xfe, 0xff, ...range(1, 0xff)],
  // every pair of a first byte 0x81-0xFE and a second byte 0x40-0xFE, then a first byte cut off at the end
  pairs: [0x5b, ...range(0x81, 0xfe).flatMap((a) => range(0x40, 0xfe).flatMap((b) => [a, b])), 0x5d, 0x81],
  // GB18030's four bytes: a sample of each part
  gb4: [0x81, 0x82, 0x84, 0x85, 0x90, 0x95, 0xe3, 0xfe].flatMap((a) =>
    range(0x30, 0x39).flatMap((b) => range(0x81, 0xfe, 7).flatMap((c) => range(0x30, 0x39).flatMap((d) => [a, b, c, d])))),
  // EUC-JP's JIS X 0212 (SS3, three bytes) and JIS X 0201 kana (SS2)
  eucjp3: [
    ...range(0xa1, 0xfe).flatMap((a) => range(0xa1, 0xfe).flatMap((b) => [0x8f, a, b])),
    ...range(0xa0, 0xe0).flatMap((k) => [0x8e, k]),
    0x8f, 0x41, 0x8e,
  ],
  // ISO-2022-JP: each character set by its escape sequence, shifts, a sequence it does not know
  jis: [
    0x5b, 0x5c, 0x7e, 0xa5, 0xe0,
    0x1b, 0x24, 0x42, ...range(0x21, 0x7e).flatMap((a) => range(0x21, 0x7e).flatMap((b) => [a, b])),
    0x1b, 0x24, 0x28, 0x44, ...range(0x21, 0x7e).flatMap((a) => range(0x21, 0x7e).flatMap((b) => [a, b])),
    0x1b, 0x28, 0x49, ...range(0x20, 0x60), 0x1b, 0x28, 0x4a, ...range(0x20, 0x7e), 0xa1, 0xe0,
    0x1b, 0x24, 0x40, 0x30, 0x21, 0x0e, 0x31, 0x32, 0x0f, 0x41, 0x0e, 0x33, 0x0f, 0x41,
    0x1b, 0x28, 0x42, 0x41, 0x1b, 0x78, 0x41, 0x1b, 0x24, 0x2b, 0x41, 0x41, 0x1b, 0x28, 0x42, 0x5d, 0x1b, 0x24, 0x42, 0x30,
  ],
};

const SIMPLE = [
  'KOI8-R', 'KOI8-U', 'ISO-8859-2', 'ISO-8859-3', 'ISO-8859-4', 'ISO-8859-5', 'ISO-8859-6', 'ISO-8859-7', 'ISO-8859-8',
  'ISO-8859-9', 'ISO-8859-10', 'ISO-8859-13', 'ISO-8859-14', 'ISO-8859-16', 'IBM850', 'IBM874', 'IBM866',
  ...range(1250, 1258).map((n) => `windows-${n}`), 'macintosh', 'WINSAMI2', 'TIS-620', 'hp-roman8',
];
const ISCII = ['dev', 'bng', 'pnj', 'gjr', 'ori', 'tml', 'tlg', 'knd', 'mlm'].map((s) => `iscii-${s}`);
/** Each character set and the texts it is checked with. */
const CASES = {
  TSCII: ['bytes'],
  ...Object.fromEntries([...ISCII, ...SIMPLE].map((name) => [name, ['bytes']])),
  GB18030: ['pairs', 'gb4'],
  GBK: ['pairs'],
  GB2312: ['pairs'],
  'EUC-JP': ['pairs', 'eucjp3'],
  'ISO-2022-JP': ['jis'],
  Shift_JIS: ['bytes', 'pairs'],
  'EUC-KR': ['pairs'],
  'windows-949': ['pairs'],
  Big5: ['pairs'],
  'Big5-HKSCS': ['pairs'],
  System: ['bytes'],
  'UTF-16': ['bytes', 'bomle', 'bombe'],
  'UTF-16BE': ['bytes', 'bombe'],
  'UTF-16LE': ['bytes', 'bomle'],
  'UTF-32': ['bytes'],
  'UTF-32BE': ['bytes'],
  'UTF-32LE': ['bytes'],
  'ISO-8859-15': ['bytes'],
  'ISO-8859-1': ['bytes'],
  'UTF-8': ['bytes'],
};

/** cond-bar-number.ove with its copyright (the TITL chunk of type 0x00030001) made of `bytes`, then a 0. */
function withCopyright(bytes) {
  const file = readFileSync(base);
  for (let at = file.indexOf('TITL'); at >= 0; at = file.indexOf('TITL', at + 4)) {
    if (file.readUInt32BE(at + 8) !== 0x00030001) continue;
    const size = file.readUInt32BE(at + 4);
    const count = file.readUInt16BE(at + 16);
    const text = Buffer.from([...bytes, 0]);
    if (text.length > 0xffff) throw new Error(`a text of ${text.length} bytes`);
    // type and offset, the first item's length and text, then the rest of the chunk as it was
    const head = Buffer.from(file.subarray(at, at + 18));
    head.writeUInt32BE(size - count + text.length, 4);
    head.writeUInt16BE(text.length, 16);
    return Buffer.concat([file.subarray(0, at), head, text, file.subarray(at + 18 + count)]);
  }
  throw new Error('no copyright in cond-bar-number.ove');
}

const rights = (xml) => (xml.match(/<rights>([\s\S]*?)<\/rights>/) ?? [])[1] ?? '';

const [first, ...rest] = process.argv.slice(2);
if (first === '--make') {
  const dir = resolve(rest[0]);
  mkdirSync(dir, { recursive: true });
  for (const [name, bytes] of Object.entries(TEXTS)) writeFileSync(join(dir, `${name}.ove`), withCopyright(bytes));
  const runner = join(root, 'tools/leve/import-real.ps1');
  const lines = Object.entries(CASES).map(
    ([charset, texts]) =>
      `& powershell -NoProfile -File '${runner}' -Charset '${charset}' '${join(dir, 'real', charset)}' ${texts.map((t) => `'${join(dir, `${t}.ove`)}'`).join(' ')}`,
  );
  writeFileSync(join(dir, 'real.ps1'), `${lines.join('\n')}\n'all done'\n`);
  console.log(`${Object.keys(TEXTS).length} files and real.ps1 (${lines.length} runs of the app) in ${dir}`);
  process.exit(0);
}
if (!first) {
  console.error('usage: node tools/leve/check-ove-charsets.mjs --make <dir> | <dir> [charset ...]');
  process.exit(2);
}

const dir = resolve(first);
const leve = await startEngine({ quiet: true, letter: true });
let failed = 0;
let compared = 0;
let equal = 0;
for (const [charset, texts] of Object.entries(CASES)) {
  if (rest.length && !rest.includes(charset)) continue;
  for (const text of texts) {
    const real = join(dir, 'real', charset, `${text}.ove.musicxml`);
    if (!existsSync(real)) {
      console.log(`${charset} ${text}: no ${real}`);
      failed += 1;
      continue;
    }
    leve.setImportOption('import/overture/charset', charset);
    leve.open(join(dir, `${text}.ove`));
    const mine = leve.musicXml();
    const theirs = readFileSync(real, 'utf8');
    const r = compareMusicXml(mine, theirs);
    compared += 1;
    if (!r.differing) {
      equal += 1;
      console.log(`${charset} ${text}: equal (${[...rights(mine)].length} characters)`);
      continue;
    }
    failed += 1;
    const [a, b] = [[...rights(mine)], [...rights(theirs)]];
    let i = 0;
    while (i < a.length && a[i] === b[i]) i += 1;
    const show = (s) => s.slice(Math.max(0, i - 3), i + 4).map((c) => c.codePointAt(0).toString(16)).join(' ');
    console.log(`${charset} ${text}: ${r.differing} of ${r.lines} lines differ; <rights> from character ${i}: engine ${show(a)}, app ${show(b)}`);
  }
}
console.log(`${equal} of ${compared} equal`);
leve.setImportOption('import/overture/charset', 'GBK');
process.exit(failed ? 1 : 0);
