// Segoe UI's kerning for the app leve's Selawik (item L4t7 of docs/LEVE.md). Selawik (SIL OFL, the engine's font for
// Segoe UI since L2k) has Segoe UI's advances and line metrics but no kerning; the desktop app measures a text with
// no font-family in Segoe UI (item L4t5), whose HarfBuzz shaping kerns pairs such as "AV" and "To". This reads the
// Segoe UI files of this Windows (regular, bold and light), only here, and writes leve/src/segoeKerning.ts with only
// numbers: for each pair of the characters Selawik gives Segoe UI's advance (U+0020 to U+024F), how much HarfBuzz
// moves the second one (the total advance of the pair less the two alone, in units of 2048). No outline, no font
// file and nothing else of Segoe UI goes to the app (decision of 2026-11-20). Each table is checked on random strings:
// Selawik's advances plus the table put every character where HarfBuzz puts it in Segoe UI, a soft hyphen skipped
// between a pair as HarfBuzz skips it.
//   node tools/leve/segoe-kerning.mjs [--check]     (needs .cache/leve/hb from tools/leve/setup.sh, and Windows)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cacheDir } from './engine.mjs';
import { HarfBuzz, fontTable } from '../../leve/src/hb.ts';

const check = process.argv.includes('--check');
const out = 'leve/src/segoeKerning.ts';
const windows = join(process.env.SystemRoot ?? 'C:/Windows', 'Fonts');
const { default: createHb } = await import(pathToFileURL(join(cacheDir, 'hb/leve_hb.mjs')).href);
const hb = await HarfBuzz.load(createHb);
const WEIGHTS = [
  ['regular', 'segoeui.ttf', 'selawk.ttf'],
  ['bold', 'segoeuib.ttf', 'selawkb.ttf'],
  ['light', 'segoeuil.ttf', 'selawkl.ttf'],
];
const total = (font, text) => font.shape(text).reduce((sum, g) => sum + g.advance, 0);
const SOFT_HYPHEN = '\u00ad';

const tables = {};
const versions = [];
for (const [weight, segoeFile, selawikFile] of WEIGHTS) {
  const segoeBytes = readFileSync(join(windows, segoeFile));
  const head = fontTable(segoeBytes, 'head');
  versions.push(`${segoeFile} ${(new DataView(head.buffer, head.byteOffset).getInt32(4) / 65536).toFixed(2)}`);
  const segoe = hb.open(segoeBytes);
  const selawik = hb.open(readFileSync(join(cacheDir, 'res/fonts/selawik', selawikFile)));
  if (segoe.info.upem !== 2048 || selawik.info.upem !== 2048) throw new Error(`${weight}: not 2048 units`);
  // The characters both have (as glyphs, a decomposed one too) with the same advance.
  const chars = [];
  for (let c = 0x20; c <= 0x24f; c += 1) {
    const t = String.fromCodePoint(c);
    const a = segoe.shape(t);
    const b = selawik.shape(t);
    if (a.length && b.length && a.every((g) => g.id) && b.every((g) => g.id) && total(segoe, t) === total(selawik, t)) chars.push(t);
  }
  const alone = new Map(chars.map((c) => [c, total(segoe, c)]));
  const kern = new Map();
  for (const x of chars) {
    for (const y of chars) {
      if (total(selawik, x + y) !== alone.get(x) + alone.get(y)) throw new Error(`${weight}: Selawik kerns ${x}${y}`);
      const k = total(segoe, x + y) - alone.get(x) - alone.get(y);
      if (k) kern.set(x + y, k);
    }
  }
  // Each character's pen position: Segoe UI's, and Selawik's plus the table.
  const pens = (font, text, table) => {
    const at = [];
    let pen = 0;
    for (const g of font.shape(text)) {
      at[g.cluster] ??= pen;
      pen += g.advance;
    }
    let add = 0;
    const result = [];
    for (let i = 0; i < text.length; i += 1) {
      result.push((at[i] ?? 0) + add);
      if (!table || text[i] === SOFT_HYPHEN) continue;
      let j = i + 1;
      while (text[j] === SOFT_HYPHEN) j += 1;
      if (j < text.length) add += table.get(text[i] + text[j]) ?? 0;
    }
    return [...result, pen + add].join(',');
  };
  for (let i = 0; i < 20000; i += 1) {
    const t = Array.from({ length: 2 + (i % 7) }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    if (pens(segoe, t) !== pens(selawik, t, kern)) throw new Error(`${weight}: ${JSON.stringify(t)} is not where Segoe UI puts it`);
  }
  // Classes: the right characters with the same column, the left ones with the same row; each row as the right
  // classes it kerns, by number (base 36), and the value.
  const lefts = [...new Set([...kern.keys()].map((p) => p[0]))];
  const rights = [...new Set([...kern.keys()].map((p) => p[1]))];
  const group = (items, key) => {
    const groups = new Map();
    for (const item of items) {
      const k = key(item);
      groups.set(k, (groups.get(k) ?? '') + item);
    }
    return [...groups.values()];
  };
  const rightClasses = group(rights, (b) => lefts.map((a) => kern.get(a + b) ?? 0).join(','));
  const leftClasses = group(lefts, (a) => rightClasses.map((r) => kern.get(a + r[0]) ?? 0).join(','));
  const rows = leftClasses.map((l) =>
    rightClasses
      .map((r, j) => [j, kern.get(l[0] + r[0]) ?? 0])
      .filter(([, v]) => v)
      .map(([j, v]) => `${j.toString(36)}:${v}`)
      .join(','),
  );
  tables[weight] = { lefts: leftClasses, rights: rightClasses, rows: rows.join(';') };
  const ascii = [...kern.keys()].filter((p) => p.charCodeAt(0) < 128 && p.charCodeAt(1) < 128).length;
  console.log(`${weight}: ${chars.length} characters, ${kern.size} pairs (${ascii} ASCII), ${leftClasses.length} by ${rightClasses.length} classes`);
  segoe.close();
  selawik.close();
}

const ts = `// Generated by tools/leve/segoe-kerning.mjs (item L4t7 of docs/LEVE.md) from Segoe UI of Windows 11
// (${versions.join(', ')}): only numbers, how much HarfBuzz moves the second character of
// each kerned pair, in units of 2048, for the characters Selawik gives Segoe UI's advance. No outline or other part of
// the font. Downloaded only for an SVG image's text measured or drawn in Segoe UI. Do not edit.

/** For each weight: the left and the right classes (their characters), and each left class's row (apart by ';'):
 *  the right classes it kerns, by number in base 36, and the value ('j:v', apart by ','). */
export const SEGOE_KERNING: Record<'regular' | 'bold' | 'light', { lefts: string[]; rights: string[]; rows: string }> = ${JSON.stringify(tables, null, 0)};
`;
if (check) {
  if (!existsSync(out) || readFileSync(out, 'utf8').split(String.fromCharCode(13)).join('') !== ts) {
    console.error(`${out} is not up to date`);
    process.exit(1);
  }
  console.log(`${out} is up to date`);
} else {
  writeFileSync(out, ts);
  console.log(`${out}: ${ts.length} bytes`);
}
