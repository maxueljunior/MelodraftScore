// The text fonts cut to the Latin, Greek and Cyrillic scripts (item L2f of docs/LEVE.md). FreeSerif.ttf is 3.3 MB
// (1.42 MB with Brotli) because it covers many scripts; a score in those scripts uses a small part of it. So are the
// other fonts of GNU FreeFont that MuseScore brings (FreeSerif's bold and italic, FreeSans).
//   node tools/leve/text-subsets.mjs [--sizes]
// For each font in FONTS this writes, next to the font in .cache/leve/res, a copy in a "cut" folder
// (fonts/FreeSerif.ttf → fonts/cut/FreeSerif.ttf) where only the glyphs that the characters of COVERAGE can reach
// keep their outlines, and then checks it with the engine (leve_text_subset_check): every character of the coverage,
// alone and in pairs, measures the same in the copy as in the whole font, at every size and hinting the engine
// measures it with. When anything differs the copy is removed (the engine then opens the whole font, as before) and
// this fails. `--sizes` only prints what each copy weighs. tools/leve/setup.sh runs it after each build.
//
// Why the copy measures the same as the whole font, for any text of its characters (the engine reads the whole
// font, and from then on measures with it, before it measures a character outside them: levefontprovider.cpp):
// - Every table but `glyf`, `loca`, `kern` and `post` is the font's own, byte for byte: the character map (cmap),
//   the layout (GSUB, GPOS, GDEF), the advances (hmtx), the hinting (fpgm, prep, cvt, gasp, maxp), the vertical
//   metrics (head, hhea, OS/2). Every glyph keeps its number. So FreeType and HarfBuzz read the same numbers for the
//   same glyph, and HarfBuzz makes the same choices (its normalizer asks the character map, which is the same).
// - The glyphs that keep their outlines are those of the characters a text of the coverage can make HarfBuzz look up
//   (its own, the compositions and decompositions of them, the space and hyphen it falls back to), then every glyph
//   a substitution of GSUB can turn those into, and the parts of composite glyphs, until nothing more is added. The
//   substitutions are taken loosely, more than HarfBuzz could apply: any lookup whose coverage has a kept glyph.
// - `kern` keeps the pairs of those glyphs, and `post` their names, after its header: no other glyph is ever in a
//   text of the coverage, and FreeType reads only the header of `post`.
// - The characters the font has not got are in the coverage when they are shaped as Latin and what they decompose to
//   is covered: they measure as the .notdef glyph (or their decomposition) in both.
// - FreeType's autohinter, which measures each script on glyphs of that script, does not hint the text fonts: they
//   are hinted fully, with the font's own program. A face it would hint reads the whole font (Face::autohinted).
// The coverage goes into the copy, in a table of its own ("LEVE": a version, the number of ranges, and each range's
// first and last character, all big-endian), which FreeType, HarfBuzz and the browsers' font checkers ignore. And, for
// the copies that measure the same, next to them in coverage.txt (a line per copy: its file name, then each range in
// hexadecimal as how far it starts after the one before and how many more characters it has, "0+52f d5 2dc" for 0-52f,
// 605 and 8e2), which the engine's guess reads (leve_wanted_files, item L2t): a
// score with a text the copy does not cover asks for the whole font, and not for the copy too, before the copy is read.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';
import { cacheDir, startEngine } from './engine.mjs';

/** The fonts cut, by their path in res/. GNU FreeFont (GPL-3 with the font exception) reserves no name, so a
 *  changed copy may keep it; the fonts under the SIL OFL with a reserved name (Bravura, Leland, Liberation…) may not. */
export const FONTS = ['fonts/FreeSerif.ttf', 'fonts/FreeSerifBold.ttf', 'fonts/FreeSerifItalic.ttf', 'fonts/FreeSerifBoldItalic.ttf', 'fonts/FreeSans.ttf'];

/** Item L10m3: the icons' font (MuseScore's own, GPL-3, as the rest of its source), which the layout opens for the
 *  icons the canvas shows (the layout breaks, a system's lock, the staff visibility indicator, a sound flag) and the
 *  note input ruler's cursor: 81 KB with Brotli whole, for those eight icons. Cut to them (fonts/musescoreicon/cut/),
 *  the engine reads the whole font for any other icon (the palettes' cells), as for a text above. Without a line in a
 *  coverage.txt: the guess (leve_wanted_files) asks for the copy only for those icons, and a coverage.txt in the
 *  folder would be one more download before every score. */
export const ICON_FONTS = {
  'fonts/musescoreicon/MusescoreIcon.ttf': [
    [0xef4e, 0xef4e], // SoundFlag::iconCode
    [0xf483, 0xf486], // LayoutBreak::iconCode: line, page, section, keep measures on the same system
    [0xf487, 0xf487], // SystemLockIndicator::iconCode
    [0xf492, 0xf492], // the note input ruler's cursor (leveedit.cpp, NoteInputRuler's DURATION_CURSOR)
    [0xf4ae, 0xf4ae], // StaffVisibilityIndicator::iconCode
  ],
};

/** Where the cut copy of `font` is: fonts/FreeSerif.ttf → fonts/cut/FreeSerif.ttf (the engine's convention too). */
export const subsetPath = (font) => join(dirname(font), 'cut', font.split('/').pop()).split('\\').join('/');

/** The characters a copy covers, by Unicode block: the European scripts HarfBuzz shapes as Latin (Latin, Greek and
 *  Cyrillic), and the punctuation and symbols their texts have. */
export const COVERAGE = [
  [0x0000, 0x024f], // Basic Latin, Latin-1 Supplement, Latin Extended-A and -B
  [0x0250, 0x02ff], // IPA Extensions, Spacing Modifier Letters
  [0x0300, 0x036f], // Combining Diacritical Marks
  [0x0370, 0x03ff], // Greek and Coptic (also the Δ and ο of the legacy chord symbols)
  [0x0400, 0x052f], // Cyrillic, Cyrillic Supplement
  [0x1e00, 0x1eff], // Latin Extended Additional
  [0x1f00, 0x1fff], // Greek Extended
  [0x2000, 0x206f], // General Punctuation
  [0x2070, 0x209f], // Superscripts and Subscripts
  [0x20a0, 0x20cf], // Currency Symbols
  [0x2100, 0x214f], // Letterlike Symbols
  [0x2150, 0x218f], // Number Forms
  [0x2669, 0x266f], // the music signs of Miscellaneous Symbols: ♩ ♪ ♫ ♬ ♭ ♮ ♯ (chord symbols, instrument names)
  [0xfb00, 0xfb06], // the Latin ligatures of Alphabetic Presentation Forms
  [0xfff0, 0xffff], // Specials (the replacement character)
  [0x1d100, 0x1d1ff], // Musical Symbols (𝄪 and 𝄫 of the chord symbols)
];

const TAG = 'LEVE';

/** A TrueType font's tables, glyphs and character map, as far as cutting it needs. */
function readFont(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tables = new Map();
  for (let i = 0; i < v.getUint16(4); i += 1) {
    const r = 12 + 16 * i;
    const tag = String.fromCharCode(bytes[r], bytes[r + 1], bytes[r + 2], bytes[r + 3]);
    tables.set(tag, { checksum: v.getUint32(r + 4), offset: v.getUint32(r + 8), length: v.getUint32(r + 12) });
  }
  for (const tag of ['head', 'maxp', 'loca', 'glyf', 'cmap']) if (!tables.has(tag)) throw new Error(`no ${tag} table`);
  if (v.getUint32(0) !== 0x00010000) throw new Error('not a TrueType font');
  const longLoca = v.getInt16(tables.get('head').offset + 50) === 1;
  const glyphCount = v.getUint16(tables.get('maxp').offset + 4);
  const loca = [];
  const at = tables.get('loca').offset;
  for (let g = 0; g <= glyphCount; g += 1) loca.push(longLoca ? v.getUint32(at + 4 * g) : 2 * v.getUint16(at + 2 * g));
  return { bytes, v, tables, longLoca, glyphCount, loca, cmap: readCmap(v, tables.get('cmap').offset) };
}

/** Every character → glyph of every Unicode subtable of the character map (formats 4 and 12). The subtables of this
 *  font agree; taking them all keeps whatever a reader picks. */
function readCmap(v, c) {
  const map = new Map();
  const add = (u, g) => {
    if (!g) return;
    const all = map.get(u);
    if (!all) map.set(u, new Set([g]));
    else all.add(g);
  };
  for (let i = 0; i < v.getUint16(c + 2); i += 1) {
    const platform = v.getUint16(c + 4 + 8 * i);
    const encoding = v.getUint16(c + 6 + 8 * i);
    if (!(platform === 0 || (platform === 3 && (encoding === 1 || encoding === 10)))) continue;
    const t = c + v.getUint32(c + 8 + 8 * i);
    const format = v.getUint16(t);
    if (format === 4) {
      const segments = v.getUint16(t + 6) / 2;
      for (let s = 0; s < segments; s += 1) {
        const end = v.getUint16(t + 14 + 2 * s);
        const start = v.getUint16(t + 16 + 2 * segments + 2 * s);
        const delta = v.getInt16(t + 16 + 4 * segments + 2 * s);
        const rangeAt = t + 16 + 6 * segments + 2 * s;
        const rangeOffset = v.getUint16(rangeAt);
        for (let u = start; u <= end && u !== 0xffff; u += 1) {
          if (rangeOffset === 0) add(u, (u + delta) & 0xffff);
          else {
            const g = v.getUint16(rangeAt + rangeOffset + 2 * (u - start));
            add(u, g ? (g + delta) & 0xffff : 0);
          }
        }
      }
    } else if (format === 12) {
      for (let s = 0; s < v.getUint32(t + 12); s += 1) {
        const first = v.getUint32(t + 16 + 12 * s);
        const last = v.getUint32(t + 20 + 12 * s);
        const glyph = v.getUint32(t + 24 + 12 * s);
        for (let u = first; u <= last; u += 1) add(u, glyph + u - first);
      }
    } else {
      throw new Error(`cmap format ${format} not read`);
    }
  }
  return map;
}

/** The glyphs a composite glyph is made of. */
function components(font, g) {
  const { v, loca } = font;
  const start = loca[g];
  if (loca[g + 1] <= start) return [];
  const p = font.tables.get('glyf').offset + start;
  if (v.getInt16(p) >= 0) return [];
  const out = [];
  for (let q = p + 10; ; ) {
    const flags = v.getUint16(q);
    out.push(v.getUint16(q + 2));
    q += 4 + (flags & 1 ? 4 : 2);
    if (flags & 8) q += 2;
    else if (flags & 0x40) q += 4;
    else if (flags & 0x80) q += 8;
    if (!(flags & 0x20)) return out;
  }
}

/** A coverage table's glyphs, in order (their index is their coverage index). */
function coverage(v, at) {
  const format = v.getUint16(at);
  const glyphs = [];
  if (format === 1) {
    for (let i = 0; i < v.getUint16(at + 2); i += 1) glyphs.push(v.getUint16(at + 4 + 2 * i));
  } else if (format === 2) {
    for (let i = 0; i < v.getUint16(at + 2); i += 1) {
      const r = at + 4 + 6 * i;
      for (let g = v.getUint16(r); g <= v.getUint16(r + 2); g += 1) glyphs.push(g);
    }
  } else {
    throw new Error(`coverage format ${format}`);
  }
  return glyphs;
}

/** Every substitution subtable of GSUB, as [lookup type, offset], extensions resolved. */
function gsubSubtables(font) {
  const table = font.tables.get('GSUB');
  if (!table) return [];
  const { v } = font;
  const gsub = table.offset;
  const list = gsub + v.getUint16(gsub + 8);
  const out = [];
  for (let i = 0; i < v.getUint16(list); i += 1) {
    const lookup = list + v.getUint16(list + 2 + 2 * i);
    const type = v.getUint16(lookup);
    for (let j = 0; j < v.getUint16(lookup + 4); j += 1) {
      const sub = lookup + v.getUint16(lookup + 6 + 2 * j);
      if (type === 7) out.push([v.getUint16(sub + 2), sub + v.getUint32(sub + 4)]);
      else out.push([type, sub]);
    }
  }
  return out;
}

/** Adds to `kept` every glyph a substitution can make from kept glyphs, and the parts of composite glyphs, until
 *  nothing more is added. Loose on purpose: a single, multiple or alternate substitution adds all it makes of a kept
 *  glyph; a ligature, when all its parts are kept; a reverse chaining substitution, what it makes of a kept glyph.
 *  Contextual lookups make nothing themselves: they apply other lookups, which are all in the list. */
function close(font, kept) {
  const { v } = font;
  const subtables = gsubSubtables(font);
  const counts = new Map();
  let grew = true;
  const add = (g) => {
    if (g >= font.glyphCount || kept.has(g)) return;
    kept.add(g);
    grew = true;
  };
  while (grew) {
    grew = false;
    for (const g of [...kept]) for (const part of components(font, g)) add(part);
    for (const [type, at] of subtables) {
      counts.set(type, (counts.get(type) ?? 0) + 1);
      const format = v.getUint16(at);
      if (type === 1) {
        const glyphs = coverage(v, at + v.getUint16(at + 2));
        glyphs.forEach((g, i) => {
          if (!kept.has(g)) return;
          if (format === 1) add((g + v.getInt16(at + 4)) & 0xffff);
          else if (format === 2) add(v.getUint16(at + 6 + 2 * i));
          else throw new Error(`single substitution format ${format}`);
        });
      } else if (type === 2 || type === 3) {
        if (format !== 1) throw new Error(`lookup type ${type} format ${format}`);
        const glyphs = coverage(v, at + v.getUint16(at + 2));
        glyphs.forEach((g, i) => {
          if (!kept.has(g)) return;
          const sequence = at + v.getUint16(at + 6 + 2 * i);
          for (let k = 0; k < v.getUint16(sequence); k += 1) add(v.getUint16(sequence + 2 + 2 * k));
        });
      } else if (type === 4) {
        if (format !== 1) throw new Error(`ligature substitution format ${format}`);
        const glyphs = coverage(v, at + v.getUint16(at + 2));
        glyphs.forEach((g, i) => {
          if (!kept.has(g)) return;
          const set = at + v.getUint16(at + 6 + 2 * i);
          for (let k = 0; k < v.getUint16(set); k += 1) {
            const ligature = set + v.getUint16(set + 2 + 2 * k);
            let all = true;
            for (let m = 0; m < v.getUint16(ligature + 2) - 1; m += 1) all &&= kept.has(v.getUint16(ligature + 4 + 2 * m));
            if (all) add(v.getUint16(ligature));
          }
        });
      } else if (type === 8) {
        if (format !== 1) throw new Error(`reverse chaining format ${format}`);
        const glyphs = coverage(v, at + v.getUint16(at + 2));
        const backtrack = v.getUint16(at + 4);
        const lookahead = at + 6 + 2 * backtrack;
        const substitutes = lookahead + 2 + 2 * v.getUint16(lookahead);
        glyphs.forEach((g, i) => {
          if (kept.has(g)) add(v.getUint16(substitutes + 2 + 2 * i));
        });
      } else if (type !== 5 && type !== 6) {
        throw new Error(`lookup type ${type}`);
      }
    }
  }
  return kept;
}

const MAX_CODE = 0x10ffff;
const charsOf = (u) => [...String.fromCodePoint(u).normalize('NFD')].map((ch) => ch.codePointAt(0));
const isScalar = (u) => u < 0xd800 || u > 0xdfff;
/** A character HarfBuzz shapes with its default shaper, as Latin text, and that this Node's Unicode knows: the
 *  complex shapers (Arabic, Hebrew, Indic, Thai, Hangul…) look up other characters for theirs (presentation forms,
 *  the dotted circle). A private use character is "Unknown", as in HarfBuzz. */
const SIMPLE = /^[\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}\p{Script=Unknown}]$/u;
const UNASSIGNED = /^\p{General_Category=Unassigned}$/u;
const isSimple = (u) => {
  const ch = String.fromCodePoint(u);
  return SIMPLE.test(ch) && !UNASSIGNED.test(ch);
};

/**
 * What a copy covers and keeps.
 * @returns {{ covered: number[][], kept: Set<number>, characters: number }} the covered characters as ranges, the glyphs
 * that keep their outlines.
 */
export function plan(font, coverage = COVERAGE) {
  const inFont = (u) => font.cmap.has(u);
  // The characters chosen, and what they decompose to.
  const chosen = new Set();
  for (const [first, last] of coverage) for (let u = first; u <= last; u += 1) if (isScalar(u)) chosen.add(u);
  const decomposed = new Set();
  for (const u of chosen) for (const d of charsOf(u)) decomposed.add(d);
  // The characters the font has not got, of the scripts shaped as Latin, when what they decompose to is chosen or is
  // not in the font either (triumph's U+E178, a private use character, measures as .notdef in both).
  const covered = new Set(chosen);
  for (let u = 0; u <= MAX_CODE; u += 1) {
    if (!isScalar(u) || inFont(u) || covered.has(u) || !isSimple(u)) continue;
    if (charsOf(u).every((d) => decomposed.has(d) || !inFont(d))) covered.add(u);
  }
  // HarfBuzz looks up these characters of the font for the covered ones: each covered character, what it decomposes
  // to (step by step, every step made of characters of its decomposition), the compositions of those, the space for
  // the spaces and default ignorables it has not got, the hyphen for the non-breaking one, digits and the full stop
  // for the width of the spaces it makes (hb-ot-shape-normalize.cc, hb-ot-shape-fallback.cc).
  const parts = new Set();
  for (const u of covered) for (const d of charsOf(u)) parts.add(d);
  const looked = new Set([0x20, 0x2010, 0x2e, 0x2c, ...Array.from({ length: 10 }, (_, i) => 0x30 + i)]);
  for (const u of font.cmap.keys()) if (charsOf(u).every((d) => parts.has(d))) looked.add(u);
  const kept = new Set([0]);
  for (const u of looked) for (const g of font.cmap.get(u) ?? []) kept.add(g);
  close(font, kept);

  const ranges = [];
  for (const u of [...covered].sort((a, b) => a - b)) {
    const last = ranges.at(-1);
    if (last && last[1] === u - 1) last[1] = u;
    else ranges.push([u, u]);
  }
  return { covered: ranges, kept, characters: looked.size };
}

const pad4 = (n) => (n + 3) & ~3;
function checksum(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let sum = 0;
  for (let i = 0; i < bytes.length; i += 4) {
    let word = 0;
    for (let k = 0; k < 4; k += 1) word = (word << 8) | (i + k < bytes.length ? v.getUint8(i + k) : 0);
    sum = (sum + (word >>> 0)) >>> 0;
  }
  return sum;
}

/** The kerning table (kern, the Microsoft version, subtables of format 0) with only the pairs whose two glyphs keep
 *  their outlines: a pair with another glyph is never looked up, since such a glyph is never in a text of the
 *  coverage; every other pair, value and subtable stays as it is. Null when the table is of another kind (kept). */
function pruneKern(font, kept) {
  const table = font.tables.get('kern');
  if (!table) return null;
  const { v } = font;
  const k = table.offset;
  if (v.getUint16(k) !== 0) return null;
  const subtables = [];
  let at = k + 4;
  for (let i = 0; i < v.getUint16(k + 2); i += 1) {
    if (v.getUint16(at + 4) >> 8 !== 0) return null;
    const pairs = [];
    const count = v.getUint16(at + 6);
    for (let p = 0; p < count; p += 1) {
      const r = at + 14 + 6 * p;
      if (kept.has(v.getUint16(r)) && kept.has(v.getUint16(r + 2))) pairs.push(r);
    }
    subtables.push({ version: v.getUint16(at), coverage: v.getUint16(at + 4), pairs });
    at += 14 + 6 * count; // the length field overflows past 64 KB; the pairs say how long the subtable is
  }
  if (at !== k + table.length) return null;
  const out = new Uint8Array(4 + subtables.reduce((n, s) => n + 14 + 6 * s.pairs.length, 0));
  const ov = new DataView(out.buffer);
  ov.setUint16(2, subtables.length);
  let w = 4;
  for (const { version, coverage, pairs } of subtables) {
    const n = pairs.length;
    const power = n ? 2 ** Math.floor(Math.log2(n)) : 0;
    ov.setUint16(w, version);
    ov.setUint16(w + 2, (14 + 6 * n) & 0xffff);
    ov.setUint16(w + 4, coverage);
    ov.setUint16(w + 6, n);
    ov.setUint16(w + 8, 6 * power);
    ov.setUint16(w + 10, n ? Math.log2(power) : 0);
    ov.setUint16(w + 12, 6 * (n - power));
    pairs.forEach((r, p) => out.set(font.bytes.subarray(r, r + 6), w + 14 + 6 * p));
    w += 14 + 6 * n;
  }
  return out;
}

/** The glyph names (post, version 2.0) of the glyphs that keep their outlines; the others are named .notdef. The
 *  header (italic angle, underline, fixed pitch), which FreeType reads, stays as it is. Null for another version. */
function prunePost(font, kept) {
  const table = font.tables.get('post');
  if (!table) return null;
  const { v, bytes } = font;
  const p = table.offset;
  if (v.getUint32(p) !== 0x00020000 || v.getUint16(p + 32) !== font.glyphCount) return null;
  const names = [];
  for (let at = p + 34 + 2 * font.glyphCount; at < p + table.length; at += 1 + bytes[at]) names.push(bytes.subarray(at, at + 1 + bytes[at]));
  const renamed = new Map();
  const index = [];
  for (let g = 0; g < font.glyphCount; g += 1) {
    const old = v.getUint16(p + 34 + 2 * g);
    if (!kept.has(g)) index.push(0);
    else if (old < 258) index.push(old);
    else {
      if (old - 258 >= names.length) return null;
      if (!renamed.has(old)) renamed.set(old, 258 + renamed.size);
      index.push(renamed.get(old));
    }
  }
  const strings = [...renamed.keys()].map((old) => names[old - 258]);
  const out = new Uint8Array(34 + 2 * font.glyphCount + strings.reduce((n, s) => n + s.length, 0));
  out.set(bytes.subarray(p, p + 34));
  const ov = new DataView(out.buffer);
  index.forEach((i, g) => ov.setUint16(34 + 2 * g, i));
  let w = 34 + 2 * font.glyphCount;
  for (const s of strings) {
    out.set(s, w);
    w += s.length;
  }
  return out;
}

/** The font with only the kept glyphs' outlines (each glyph keeps its number, its bytes and its place in the
 *  advances), the kerning pairs and glyph names of those, every other table as it is, and the coverage table. */
export function cut(font, { covered, kept }) {
  const { bytes, tables, loca, longLoca, glyphCount } = font;
  const glyfAt = tables.get('glyf').offset;
  const pieces = [];
  const newLoca = [0];
  let size = 0;
  for (let g = 0; g < glyphCount; g += 1) {
    if (kept.has(g)) {
      pieces.push(bytes.subarray(glyfAt + loca[g], glyfAt + loca[g + 1]));
      size += loca[g + 1] - loca[g];
    }
    newLoca.push(size);
  }
  const glyf = new Uint8Array(size);
  let at = 0;
  for (const piece of pieces) {
    glyf.set(piece, at);
    at += piece.length;
  }
  const locaBytes = new Uint8Array((glyphCount + 1) * (longLoca ? 4 : 2));
  const lv = new DataView(locaBytes.buffer);
  newLoca.forEach((offset, g) => (longLoca ? lv.setUint32(4 * g, offset) : lv.setUint16(2 * g, offset / 2)));
  const coverageBytes = new Uint8Array(8 + 8 * covered.length);
  const cv = new DataView(coverageBytes.buffer);
  cv.setUint16(0, 1);
  cv.setUint32(4, covered.length);
  covered.forEach(([first, last], i) => {
    cv.setUint32(8 + 8 * i, first);
    cv.setUint32(12 + 8 * i, last);
  });

  // The tables in the order the font has them, the coverage last; the directory sorted by tag.
  const order = [...tables.entries()].sort((a, b) => a[1].offset - b[1].offset).map(([tag]) => tag);
  const data = new Map(order.map((tag) => [tag, bytes.subarray(tables.get(tag).offset, tables.get(tag).offset + tables.get(tag).length)]));
  const changed = new Set(['glyf', 'loca', TAG]);
  data.set('glyf', glyf);
  data.set('loca', locaBytes);
  for (const [tag, pruned] of [['kern', pruneKern(font, kept)], ['post', prunePost(font, kept)]]) {
    if (!pruned) continue;
    data.set(tag, pruned);
    changed.add(tag);
  }
  data.set(TAG, coverageBytes);
  order.push(TAG);
  const tags = [...order].sort();
  const count = tags.length;
  let offset = 12 + 16 * count;
  const placed = new Map();
  for (const tag of order) {
    placed.set(tag, offset);
    offset += pad4(data.get(tag).length);
  }
  const out = new Uint8Array(offset);
  const ov = new DataView(out.buffer);
  ov.setUint32(0, 0x00010000);
  ov.setUint16(4, count);
  const power = 2 ** Math.floor(Math.log2(count));
  ov.setUint16(6, power * 16);
  ov.setUint16(8, Math.log2(power));
  ov.setUint16(10, count * 16 - power * 16);
  let headAt = -1;
  tags.forEach((tag, i) => {
    const r = 12 + 16 * i;
    for (let k = 0; k < 4; k += 1) out[r + k] = tag.charCodeAt(k);
    const body = data.get(tag);
    // A table kept as it is keeps its checksum in the directory; the head's does not count its checkSumAdjustment.
    const same = !changed.has(tag);
    ov.setUint32(r + 4, same ? tables.get(tag).checksum : checksum(body));
    ov.setUint32(r + 8, placed.get(tag));
    ov.setUint32(r + 12, body.length);
    out.set(body, placed.get(tag));
    if (tag === 'head') headAt = placed.get(tag);
  });
  ov.setUint32(headAt + 8, 0);
  ov.setUint32(headAt + 8, (0xb1b0afba - checksum(out)) >>> 0);
  return out;
}

const brotli = (bytes) =>
  brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 24, [constants.BROTLI_PARAM_SIZE_HINT]: bytes.length } }).length;
const kb = (n) => `${(n / 1024).toFixed(0)} KB`;

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop());
if (isMain) {
  const sizesOnly = process.argv.includes('--sizes');
  const resDir = join(cacheDir, 'res');
  const written = [];
  for (const file of [...FONTS, ...Object.keys(ICON_FONTS)]) {
    const whole = readFileSync(join(resDir, file));
    const font = readFont(whole);
    const planned = plan(font, ICON_FONTS[file] ?? COVERAGE);
    const copy = cut(font, planned);
    console.log(
      `${file}: ${planned.kept.size} of ${font.glyphCount} glyphs (for ${planned.characters} characters of the font), ` +
        `${planned.covered.length} ranges covered; ${kb(whole.length)} → ${kb(copy.length)}, with Brotli ${kb(brotli(whole))} → ${kb(brotli(copy))}`,
    );
    if (sizesOnly) continue;
    const to = join(resDir, subsetPath(file));
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, copy);
    written.push([file, to, planned.covered]);
  }
  if (!sizesOnly && written.length) {
    // The engine measures every covered character with both files (leve_text_subset_check).
    const started = Date.now();
    // What each copy covers, by the folder of the copies, for the engine's guess (item L2t): none until checked.
    const lists = new Map(written.filter(([file]) => !ICON_FONTS[file]).map(([, to]) => [join(dirname(to), 'coverage.txt'), []]));
    for (const list of lists.keys()) rmSync(list, { force: true });
    const leve = await startEngine({ quiet: true });
    let failed = false;
    for (const [file, to, covered] of written) {
      const pointer = leve.call('leve_text_subset_check', 'number', ['string', 'string'], [`/res/${subsetPath(file)}`, `/res/${file}`]);
      const result = JSON.parse(leve.engine.UTF8ToString(pointer));
      leve.call('leve_free', null, ['number'], [pointer]);
      if (!result.cut || result.differing !== 0 || !result.characters) {
        rmSync(to, { force: true });
        console.error(`${to} does not measure as ${file}: ${JSON.stringify(result)}; removed`);
        failed = true;
      } else {
        console.log(`${to}: the same as the whole font for ${result.characters} characters and ${result.pairs} pairs, ${result.measures} measures`);
        // Each range as how far it starts after the one before, and how many more characters it has (0-52f, 605, 8e2:
        // "0+52f d5 2dc"), which compresses better than the characters themselves (0.9 KB with Brotli, not 1.3).
        let after = 0;
        const ranges = covered.map(([first, last]) => {
          const range = `${(first - after).toString(16)}${last > first ? `+${(last - first).toString(16)}` : ''}`;
          after = last + 1;
          return range;
        });
        lists.get(join(dirname(to), 'coverage.txt'))?.push(`${file.split('/').pop()} ${ranges.join(' ')}\n`);
      }
    }
    for (const [list, lines] of lists) if (lines.length) writeFileSync(list, lines.join(''));
    console.log(`checked in ${((Date.now() - started) / 1000).toFixed(0)} s`);
    if (failed) process.exit(1);
  }
}
export { readFont, existsSync };
