// Segoe UI's kerning for the app leve's Selawik (item L4t7 of docs/LEVE.md). Selawik (SIL OFL, the engine's font for
// Segoe UI since L2k) has Segoe UI's advances and line metrics but no kerning; the desktop app measures a text with
// no font-family in Segoe UI (item L4t5), whose HarfBuzz shaping kerns pairs such as "AV" and "To". This reads the
// Segoe UI files of this Windows (regular, bold and light), only here, and writes leve/src/segoeKerning.ts with only
// numbers: for each pair of the characters Selawik gives Segoe UI's advance (U+0020 to U+024F), how much HarfBuzz
// moves the second one (the total advance of the pair less the two alone, in units of 2048). No outline, no font
// file and nothing else of Segoe UI goes to the app (decision of 2026-11-20). Each table is checked on random strings:
// Selawik's advances plus the table put every character where HarfBuzz puts it in Segoe UI, a soft hyphen skipped
// between a pair as HarfBuzz skips it.
// Item L2k2: the same tables for the engine, which measures a score's texts in Segoe UI with Selawik, and for the page
// that draws them: tools/leve/engine/fonts/segoe-kerning.txt, which tools/leve/make-res.mjs puts next to Selawik in
// res/fonts/selawik/ (read by levefontprovider.cpp, and by the page from the engine's files: draw.ts's segoePairs).
// Item L2k3: in the same file, for the engine only, Segoe UI's ink: Qt measures a text's box (QFontMetricsF's
// boundingRect and tightBoundingRect) from each glyph's box as FreeType loads it (QFontEngineFT::loadGlyph: the
// glyph's metrics, the control box of its points, in whole pixels), and above 64 pixels, every text the engine lays
// out at 1200 dpi from 4 points up, FreeType loads it unhinted: each point scaled by FT_MulFix, a composite's
// components each with its offset scaled the same way (TT_Process_Simple_Glyph, TT_Process_Composite_Component). So
// the numbers are each glyph's box in units of the em, one per component with its offset, from which the engine scales
// the box at any size exactly as FreeType would (levefontprovider.cpp's segoeInkBox); checked here against every point
// of Segoe UI's glyphs (and against HarfBuzz's outlines of them) at each size from 1 to 1000 pixels.
//   node tools/leve/segoe-kerning.mjs [--check]     (needs .cache/leve/hb from tools/leve/setup.sh, and Windows)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cacheDir } from './engine.mjs';
import { HarfBuzz, fontTable } from '../../leve/src/hb.ts';

/** What FreeType reads of a TrueType file for an unhinted glyph: the em, the cmap (formats 4 and 12, Windows) and each
 *  glyph's points (a simple glyph's, or a composite's components with their offsets). */
function trueType(bytes) {
  const table = (tag) => {
    const t = fontTable(bytes, tag);
    if (!t) throw new Error(`no ${tag} table`);
    return new DataView(t.buffer, t.byteOffset, t.byteLength);
  };
  const head = table('head');
  const loca = table('loca');
  const glyf = table('glyf');
  const cmap = table('cmap');
  const longLoca = head.getInt16(50) === 1;
  const offset = (g) => (longLoca ? loca.getUint32(g * 4) : loca.getUint16(g * 2) * 2);
  const map = new Map();
  for (let i = 0; i < cmap.getUint16(2); i += 1) {
    const [platform, encoding, at] = [cmap.getUint16(4 + i * 8), cmap.getUint16(6 + i * 8), cmap.getUint32(8 + i * 8)];
    const format = cmap.getUint16(at);
    if (platform === 3 && encoding === 1 && format === 4) {
      const segments = cmap.getUint16(at + 6) / 2;
      const [ends, starts, deltas, ranges] = [0, 1, 2, 3].map((k) => at + 14 + k * segments * 2 + (k ? 2 : 0));
      for (let s = 0; s < segments; s += 1) {
        const [end, start, delta, range] = [cmap.getUint16(ends + s * 2), cmap.getUint16(starts + s * 2), cmap.getInt16(deltas + s * 2), cmap.getUint16(ranges + s * 2)];
        for (let c = start; c <= end && c !== 0xffff; c += 1) {
          let g = range ? cmap.getUint16(ranges + s * 2 + range + (c - start) * 2) : c;
          if (g) g = (g + delta) & 0xffff;
          if (g && !map.has(c)) map.set(c, g);
        }
      }
    } else if (platform === 3 && encoding === 10 && format === 12) {
      for (let k = 0; k < cmap.getUint32(at + 12); k += 1) {
        const [first, last, glyph] = [0, 4, 8].map((d) => cmap.getUint32(at + 16 + k * 12 + d));
        for (let c = first; c <= last; c += 1) map.set(c, glyph + c - first);
      }
    }
  }
  /** A glyph's points ({x, y}), or its components ({glyph, dx, dy}; `transformed` when one is matched by points or
   *  transformed, which inkParts and freeTypeBox do not do). */
  const glyph = (g) => {
    const start = offset(g);
    if (offset(g + 1) <= start) return { x: [], y: [] };
    const contours = glyf.getInt16(start);
    let p = start + 10;
    if (contours >= 0) {
      const count = contours ? glyf.getUint16(p + (contours - 1) * 2) + 1 : 0;
      p += contours * 2;
      p += 2 + glyf.getUint16(p);
      const flags = [];
      while (flags.length < count) {
        const f = glyf.getUint8(p++);
        flags.push(f);
        for (let r = f & 8 ? glyf.getUint8(p++) : 0; r > 0; r -= 1) flags.push(f);
      }
      const coordinates = (short, same) => {
        let v = 0;
        return flags.map((f) => {
          if (f & short) v += f & same ? glyf.getUint8(p++) : -glyf.getUint8(p++);
          else if (!(f & same)) {
            v += glyf.getInt16(p);
            p += 2;
          }
          return v;
        });
      };
      const x = coordinates(2, 16);
      return { x, y: coordinates(4, 32) };
    }
    const components = [];
    let transformed = false;
    for (let more = true; more; ) {
      const flags = glyf.getUint16(p);
      const component = { glyph: glyf.getUint16(p + 2), dx: 0, dy: 0 };
      p += 4;
      const words = flags & 1;
      const read = (k) => (words ? (flags & 2 ? glyf.getInt16(p + 2 * k) : glyf.getUint16(p + 2 * k)) : flags & 2 ? glyf.getInt8(p + k) : glyf.getUint8(p + k));
      [component.dx, component.dy] = [read(0), read(1)];
      p += words ? 4 : 2;
      // ARGS_ARE_XY_VALUES, and no WE_HAVE_A_SCALE, X_AND_Y_SCALE nor TWO_BY_TWO: an offset FreeType scales alone
      if (!(flags & 2) || flags & 0xc8) transformed = true;
      components.push(component);
      more = !!(flags & 0x20);
    }
    return { components, transformed };
  };
  const known = new Map();
  const glyphOnce = (g) => {
    if (!known.has(g)) known.set(g, glyph(g));
    return known.get(g);
  };
  return { upem: head.getUint16(18), map, glyph: glyphOnce };
}

/** FreeType's FT_MulFix and FT_DivFix (ftcalc.c, with 64-bit integers): rounded half away from zero. */
const mulFix = (a, b) => {
  const ab = a * b;
  return Math.floor((ab + 0x8000 - (ab < 0 ? 1 : 0)) / 65536);
};
const divFix = (a, b) => Math.floor((a * 65536 + Math.floor(b / 2)) / b);

/** A glyph's ink as the table keeps it: each simple glyph in it (the glyph itself, or each component) as the box of its
 *  points in font units and its offset: [xMin, yMin, xMax, yMax, dx, dy]. None for a glyph without points. */
function inkParts(font, g) {
  const box = ({ x, y }) => (x.length ? [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] : null);
  const own = font.glyph(g);
  if (own.transformed) throw new Error(`glyph ${g}: a component matched by points or transformed`);
  const parts = own.components
    ? own.components.map((c) => {
        const inner = font.glyph(c.glyph);
        if (inner.components) throw new Error(`glyph ${g}: a composite inside a composite`);
        return box(inner) && [...box(inner), c.dx, c.dy];
      })
    : [box(own) && [...box(own), 0, 0]];
  return parts.filter(Boolean);
}

/** FreeType's unhinted control box of a glyph at `scale` (26.6), from all its points: [xMin, yMin, xMax, yMax]. */
function freeTypeBox(font, g, scale) {
  const points = [];
  const own = font.glyph(g);
  for (const [glyph, dx, dy] of own.components ? own.components.map((c) => [font.glyph(c.glyph), c.dx, c.dy]) : [[own, 0, 0]]) {
    glyph.x.forEach((x, i) => points.push([mulFix(x, scale) + mulFix(dx, scale), mulFix(glyph.y[i], scale) + mulFix(dy, scale)]));
  }
  if (!points.length) return [0, 0, 0, 0];
  return [Math.min(...points.map((p) => p[0])), Math.min(...points.map((p) => p[1])), Math.max(...points.map((p) => p[0])), Math.max(...points.map((p) => p[1]))];
}

/** The box at `scale` from the table's parts, as the engine computes it (levefontprovider.cpp's segoeInkBox). */
function tableBox(parts, scale) {
  if (!parts.length) return [0, 0, 0, 0];
  const at = (k, d) => parts.map((q) => mulFix(q[k], scale) + mulFix(q[d], scale));
  return [Math.min(...at(0, 4)), Math.min(...at(1, 5)), Math.max(...at(2, 4)), Math.max(...at(3, 5))];
}

const check = process.argv.includes('--check');
const out = 'leve/src/segoeKerning.ts';
const engineOut = 'tools/leve/engine/fonts/segoe-kerning.txt';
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
let engineText = '';
for (const [weight, segoeFile, selawikFile] of WEIGHTS) {
  const segoeBytes = readFileSync(join(windows, segoeFile));
  const head = fontTable(segoeBytes, 'head');
  versions.push(`${segoeFile} ${(new DataView(head.buffer, head.byteOffset).getInt32(4) / 65536).toFixed(2)}`);
  const segoe = hb.open(segoeBytes);
  const selawikBytes = readFileSync(join(cacheDir, 'res/fonts/selawik', selawikFile));
  const selawik = hb.open(selawikBytes);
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
  // The engine's text: Selawik's file, then a line per right class and a line per left class with its row, each
  // character as its code in hexadecimal and each value as "<right class>=<value>", all apart by spaces.
  const hex = (chars) => [...chars].map((c) => c.codePointAt(0).toString(16)).join(' ');
  engineText +=
    `font ${selawikFile}\n` +
    rightClasses.map((r) => `right ${hex(r)}\n`).join('') +
    leftClasses
      .map((l, i) => {
        const row = rows[i] ? rows[i].split(',').map((e) => e.split(':')).map(([j, v]) => `${parseInt(j, 36)}=${v}`) : [];
        return `left ${hex(l)}${row.length ? ` : ${row.join(' ')}` : ''}\n`;
      })
      .join('');
  const ascii = [...kern.keys()].filter((p) => p.charCodeAt(0) < 128 && p.charCodeAt(1) < 128).length;
  console.log(`${weight}: ${chars.length} characters, ${kern.size} pairs (${ascii} ASCII), ${leftClasses.length} by ${rightClasses.length} classes`);

  // Item L2k3: Segoe UI's ink for each character of Selawik's cmap (the engine measures the others in another font)
  // that both shape alone as their own glyph with an advance; a line only where Selawik's box is not already Segoe
  // UI's at every size (both simple glyphs with the same box).
  const segoeTt = trueType(segoeBytes);
  const selawikTt = trueType(selawikBytes);
  const inks = [];
  const bySelawikGlyph = new Map();
  let same = 0;
  for (const [c, selawikGlyph] of [...selawikTt.map].sort((a, b) => a[0] - b[0])) {
    const t = String.fromCodePoint(c);
    const segoeGlyph = segoeTt.map.get(c);
    const a = selawik.shape(t);
    const b = segoe.shape(t);
    if (segoeGlyph === undefined || a.length !== 1 || a[0].id !== selawikGlyph || !a[0].advance || b.length !== 1 || b[0].id !== segoeGlyph) continue;
    const parts = inkParts(segoeTt, segoeGlyph);
    // The parts in font units against HarfBuzz's outline of Segoe UI's glyph (every point, the components placed).
    const outline = segoe.outline(segoeGlyph);
    const xs = [];
    const ys = [];
    for (let i = 0; i < outline.length; ) {
      const op = outline[i++];
      for (let k = [1, 1, 2, 3, 0][op]; k > 0; k -= 1) {
        xs.push(outline[i++]);
        ys.push(outline[i++]);
      }
    }
    const union = tableBox(parts, 0x10000).join();
    const drawn = (xs.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : [0, 0, 0, 0]).join();
    if (union !== drawn) throw new Error(`${weight}: U+${c.toString(16)}'s box ${union} is not HarfBuzz's ${drawn}`);
    // Selawik's glyph is used by one character only (the engine looks the box up by glyph).
    if (bySelawikGlyph.has(selawikGlyph)) throw new Error(`${weight}: U+${c.toString(16)} shares Selawik's glyph ${selawikGlyph}`);
    bySelawikGlyph.set(selawikGlyph, c);
    const own = selawikTt.glyph(selawikGlyph);
    if (!own.components && JSON.stringify(inkParts(selawikTt, selawikGlyph)) === JSON.stringify(parts) && parts.every((q) => !q[4] && !q[5])) {
      same += 1;
      continue;
    }
    inks.push([c, segoeGlyph, parts]);
  }
  // Each box at every size from 1 to 1000 pixels, as the engine scales the table, against FreeType's from Segoe UI's
  // points, in 1/64 pixel; and the characters left out, Selawik's own box against Segoe UI's.
  const kept = new Set(inks.map(([c]) => c));
  for (let px = 1; px <= 1000; px += 1) {
    const scale = divFix(px * 64, segoeTt.upem);
    for (const [c, segoeGlyph, parts] of inks) {
      if (tableBox(parts, scale).join() !== freeTypeBox(segoeTt, segoeGlyph, scale).join()) throw new Error(`${weight}: U+${c.toString(16)} at ${px} pixels`);
    }
    for (const [selawikGlyph, c] of bySelawikGlyph) {
      if (!kept.has(c) && freeTypeBox(selawikTt, selawikGlyph, scale).join() !== freeTypeBox(segoeTt, segoeTt.map.get(c), scale).join()) throw new Error(`${weight}: U+${c.toString(16)} left out at ${px} pixels`);
    }
  }
  engineText += inks.map(([c, , parts]) => `box ${c.toString(16)}${parts.map((q) => `${q === parts[0] ? '' : ' ;'} ${q.slice(0, 4).join(' ')}${q[4] || q[5] ? ` ${q[4]} ${q[5]}` : ''}`).join('')}\n`).join('');
  console.log(`${weight}: Segoe UI's ink for ${inks.length} characters (${inks.filter(([, , p]) => p.length > 1).length} composites; ${same} with Selawik's box)`);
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
const txt =
  `# Generated by tools/leve/segoe-kerning.mjs (items L4t7, L2k2 and L2k3 of docs/LEVE.md) from Segoe UI of Windows 11\n` +
  `# (${versions.join(', ')}): only numbers, no outline. For each file of Selawik ("font <file>"), Segoe UI's\n` +
  `# kerning, the same as leve/src/segoeKerning.ts, in classes: each right class ("right", its characters' codes in\n` +
  `# hexadecimal), then each left class ("left", its characters' codes, and after ":" each right class it kerns, by its\n` +
  `# number from 0, with how much HarfBuzz moves the second character, in units of 2048: "13=-140"), read by the engine\n` +
  `# (levefontprovider.cpp) and the page (draw.ts's segoePairs) for a score's text in Segoe UI. Then Segoe UI's ink (item\n` +
  `# L2k3), read by the engine only: a line per character ("box", its code in hexadecimal) with the box of its glyph's\n` +
  `# points in units of 2048 (xMin yMin xMax yMax), or the box of each component of a composite and its offset when not\n` +
  `# 0 0 (apart by ";"); nothing after the code for a glyph without points. Do not edit.\n` +
  engineText;
const outputs = [
  [out, ts],
  [engineOut, txt],
];
for (const [file, text] of outputs) {
  if (check) {
    if (!existsSync(file) || readFileSync(file, 'utf8').split(String.fromCharCode(13)).join('') !== text) {
      console.error(`${file} is not up to date`);
      process.exitCode = 1;
      continue;
    }
    console.log(`${file} is up to date`);
  } else {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
    console.log(`${file}: ${text.length} bytes`);
  }
}
