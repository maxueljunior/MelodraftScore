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
// Item L2k4: the characters Segoe UI has and Selawik has not, which the desktop measures and draws in Segoe UI and
// HarfBuzz composes in Selawik from their canonical decomposition ("ĉ" is Selawik's "c" and its combining circumflex,
// "ố" its "ô" and the acute): for each one, Segoe UI's advance and ink, which the engine gives the character in place
// of the base and its marks, and how far that advance is from Selawik's composition's ("ǎ" 1034 in Segoe UI, Selawik's
// "a" 1042), by which the page moves what comes after it. Such a character also kerns as in Segoe UI.
// Item L2k5: the characters of the Latin blocks up to U+024F and of Latin Extended Additional (U+1E00 to U+1EFF) that
// Segoe UI has and Selawik has not nor composes ("ĸ", "ŉ", "ơ", "ǝ", the Vietnamese "ạ", "ả", "ợ"): for each one,
// Segoe UI's advance and ink, which the engine gives the character as Segoe UI's glyph, and the page draws it in the
// font the engine names for it (another font: the web prototype's), at that advance. In the engine's table only, Segoe
// UI's kerning of these characters too ("ĸe", "ſt" and "ŉ'" in bold and light; segoeKerning.ts stays as it was).
// Item L2k6: the characters both have whose advance in Selawik is not Segoe UI's ("ľ" in the regular, "ö" and "ď" in
// the bold) are "char" lines too: the engine measures each as Segoe UI's glyph, and the page draws Selawik's glyph,
// moved to that advance by the difference, as a composition. Their pairs only in the engine's table.
// Item L2k7: for each of those characters, where the page draws each part of Selawik's drawing of it (its glyphs, and
// a composite's components: the hook of "ľ", the circumflex of "ô" in "ố"), so that each is where Segoe UI's glyph has
// that ink, found by laying them on Segoe UI's outline in a grid (placeParts): "place" lines, which the engine does not
// read (it measures with Segoe UI's numbers already). Glyph numbers and places only: no outline goes to the app.
// Item L2k8: the "other" characters of the rest of the BMP too (Greek, Cyrillic, Armenian, Georgian, IPA, signs, "ﬁ":
// SIMPLE_SCRIPTS, not right to left), with their pairs, also with the character before them.
// Item L2k9: the "other" characters of the Latin blocks that Selawik's glyphs can draw (their base and marks, a mark
// Selawik has not as another of its glyphs: MARKS_AS; the digraphs), drawn so where that has more of Segoe UI's ink than
// DejaVu Sans's glyph: "place" lines too, each part placed on Segoe UI's outline as in item L2k7.
// Item L2k14: and those with a hook above or an inverted breve ("ả", "ở", "ȃ"), which no glyph of Selawik draws, with
// Selawik's base and DejaVu Sans's mark (DEJAVU_MARKS: a part "d<glyph>", of DejaVu Sans).
// Item L2k15: and those without a decomposition that Selawik's glyphs draw as their letter and what tells it apart
// ("ƀ" as "b" and a stroke, "Ƈ" as "C" and a hook, "ȸ" as "d" and "b": PIECES), where that has more of Segoe UI's ink
// and its box is not farther from Segoe UI's than DejaVu Sans's glyph's.
// Item L2k17: and those drawn with a part turned, mirrored or scaled ("ǝ" a turned "e", "Ǝ" a mirrored "E", "ª" a
// smaller "a"), or with Selawik's "/" (a mirrored "\": "Ⱥ", "Ɇ"): a part with its scale after its place.
// Item L2k18: and those no piece of Selawik draws nearer ("Ʒ", "ĸ", "Ỽ"), drawn with one glyph of another free font
// (DejaVu Sans's own, or Noto Sans's or Inter's of the weight: PART_FONTS), moved where Segoe UI has its ink, where
// that is nearer Segoe UI's glyph than the page's drawing of it: a part "n<glyph>" and so on, of a file cut to those
// glyphs (tools/leve/engine/fonts/segoe-parts/, which the page downloads only for a text with such a character).
// Item L2k20: where that is still over 40 units from Segoe UI's box, Fira Sans's glyph too, each glyph also scaled to
// Segoe UI's box or a composite's glyphs each placed on its own, where that is within 40 or 100 and the first is not.
// Item L2k21: and there Selawik's pieces with a part scaled apart in width and height (PIECES_LATER: "ȴ" as the "l"
// stretched along its stem and a flattened "o" for its loop, "Ɉ" as the "J" lowered onto the baseline and a stroke).
// Item L2k19: PIECES_LATER's ways also where item L2k17's pieces are still over 40 units: "Ⱥ" with the "/" made longer
// and less steep ("/@l1.5x1", the stroke as thick and its ends level), "Ɛ" as a wider mirrored "3" ("3@m1.15x1").
// Item L2k23: "Ɋ" as a narrower "O" and the mirrored dotless "j" (its stem and hook tail), and the light "ƴ" with the acute
// as its thin hook.
// Item L2k16: "ỉ" and "Ỉ" as the dotless "ı" or the "I" and Noto Sans's hook above, smaller, where Segoe UI's hook is (a part
// of PIECES_LATER's ways of another free font: "noto:̉").
// Item L2k11: "place" lines outside the Latin blocks too (placedHere): the Latin ligatures ("ﬁ", "ﬀ", "ﬃ") as Selawik's
// letters, each placed on its own where that has more of Segoe UI's ink, "♯", and in bold Greek and Cyrillic, which the
// page drew with DejaVu Sans's regular glyph (as item L2k18's: one glyph of a free font, mostly the bold of Noto Sans,
// Inter or Fira Sans, where Segoe UI Bold has its ink). Some 750 characters more in bold.
// Item L2k24: Greek and Cyrillic in regular and light too, so (some 740 more in each). The placing made faster (placeParts:
// a part's score by its runs of cells over a running sum; rasterCells: each row with the segments near it; each target's
// cells, each drawing and each overlap made once), with the same places: the run takes some 13 minutes (6 before this
// item's characters, against over an hour).
// Item L2k25: DejaVu Sans's glyph of a character the engine draws in another font ("♯" from Bravura and "ﬅ" from Bravura
// Text in a Latin text) as a part "e<glyph>", of DejaVu Sans cut to those glyphs (DEJAVU_CUT), which the page downloads
// with such a character as item L2k18's files: "d" needed the whole of DejaVu Sans, which the page has only where the
// engine draws some character with it.
// Item L2k26: the rest of the "other" characters too (placedHere): Armenian, Georgian, IPA and the signs, as item L2k24's
// Greek and Cyrillic, with Noto Sans Armenian and Noto Sans Georgian of the weight for their scripts; a sign the engine
// may take from a font before DejaVu Sans (Bravura, Bravura Text, Campania: beforeDejaVu) with "e", as item L2k25's.
// Some 1160 characters more in each weight: the run took some 2 hours.
// Item L2k30: the placing faster again with the same places (rasterRuns: a drawing's cells as runs, never listed one by
// one; placeParts: the running sums only across the columns a shift reaches), and Noto Sans, Inter and Fira Sans each
// cut apart by script (SCRIPT_CUTS). The run takes some 7 minutes (some 19 before, on its own).
// Item L2k31: where a character of item L2k26's is still over 100 units from Segoe UI's box, or none is nearer, each
// font's glyph scaled to Segoe UI's box and put on it (its box's middle on that of Segoe UI's), not only where it has
// most of the ink (the copt "Ϥ", "♣", "უ", "ᶕ"); and there, Noto Sans Symbols of the weight and Noto Sans Symbols 2
// (LAST_FONTS: "ↇ ↈ", which no font before had, and "♣ ♠").
// Item L2k32: "ꟷ" as Selawik's en dash longer and thicker, "ꞽ" as the dotless "ı" and Noto Sans's hook above (item
// L2k21's pieces, now also of another free font: "noto:̉"), "Լ" as "L" and a short stem, the light "ᶉ" as "r" and "ȷ",
// and the Coptic "Ϣ", "Ϫ" with Noto Sans Coptic (LAST_FONTS).
// Item L2k33: "Ϧ" as Selawik's "h", "ȷ" and "_"; "₯" and "Զ" as DejaVu Sans's glyph narrower or shorter and Selawik's
// pieces for what it has not (a piece of DejaVu Sans: "dejavu:₯").
// Item L2k27: items L2k29's and L2k31's steps for Greek and Cyrillic too, where still over 100 units ("ꙮ", "Ꚉ", "ѹ"), and
// "υ" and the stigma ("Ϛ", "ϛ") with pieces.
//   node tools/leve/segoe-kerning.mjs [--check]     (needs .cache/leve/hb from tools/leve/setup.sh, and Windows; downloads
//   Noto Sans, Inter, Fira Sans, Noto Sans Armenian, Noto Sans Georgian, Noto Sans Symbols, Noto Sans Symbols 2 and Noto
//   Sans Coptic from the npm registry into .cache/leve/deps/segoe-parts the first time)
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { cacheDir } from './engine.mjs';
import { HarfBuzz, fontTable } from '../../leve/src/hb.ts';

/** What FreeType reads of a TrueType file for an unhinted glyph: the em, the cmap (formats 4 and 12, Windows), each
 *  glyph's points (a simple glyph's, or a composite's components with their offsets) and its horizontal metrics. */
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
  const hhea = table('hhea');
  const hmtx = table('hmtx');
  const longMetrics = hhea.getUint16(34);
  /** hmtx's advance and left side bearing */
  const metrics = (g) =>
    g < longMetrics ? [hmtx.getUint16(g * 4), hmtx.getInt16(g * 4 + 2)] : [hmtx.getUint16((longMetrics - 1) * 4), hmtx.getInt16(longMetrics * 4 + (g - longMetrics) * 2)];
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
   *  transformed, which inkParts and freeTypeBox do not do; `myMetrics`, the one whose metrics FreeType takes, if any),
   *  and its header's xMin. */
  const glyph = (g) => {
    const start = offset(g);
    if (offset(g + 1) <= start) return { x: [], y: [], xMin: 0, empty: true };
    const xMin = glyf.getInt16(start + 2);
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
      return { x, y: coordinates(4, 32), xMin };
    }
    const components = [];
    let transformed = false;
    let myMetrics;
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
      // (item L2k17: the scale, as F2Dot14, its x' = a x + c y and y' = b x + d y in `m` ([a, b, c, d]), and
      // `byPoints` for a component matched by points; the offset is not scaled without SCALED_COMPONENT_OFFSET)
      const scale = flags & 8 ? 1 : flags & 0x40 ? 2 : flags & 0x80 ? 4 : 0;
      const f2 = Array.from({ length: scale }, (_, k) => glyf.getInt16(p + 2 * k) / 16384);
      p += 2 * scale;
      if (scale) component.m = scale === 1 ? [f2[0], 0, 0, f2[0]] : scale === 2 ? [f2[0], 0, 0, f2[1]] : f2;
      if (!(flags & 2)) component.byPoints = true;
      if (flags & 0x800 && !(flags & 0x1000)) component.scaledOffset = true;
      // USE_MY_METRICS (TT_Load_Glyph keeps this component's phantom points)
      if (flags & 0x200) myMetrics ??= component.glyph;
      components.push(component);
      more = !!(flags & 0x20);
    }
    return { components, transformed, myMetrics, xMin };
  };
  const known = new Map();
  const glyphOnce = (g) => {
    if (!known.has(g)) known.set(g, glyph(g));
    return known.get(g);
  };
  // (item L2k8: OS/2's ulUnicodeRange1 to 4, from which Qt finds a font's writing systems: writingSystemsFromOS2Table)
  const os2 = table('OS/2');
  const unicodeRanges = [42, 46, 50, 54].map((at) => os2.getUint32(at));
  return { upem: head.getUint16(18), map, glyph: glyphOnce, metrics, unicodeRanges };
}

/** Item L2k8: the blocks of the scripts written right to left (Hebrew, Arabic, Syriac, Thaana, N'Ko, Samaritan,
 *  Mandaic, and their presentation forms), which the engine's characters drawn in another font are not (left to right
 *  only, as the kerning); and the scripts HarfBuzz shapes with its default shaper whose writing systems Segoe UI has
 *  (Qt takes an item of another script from a font with that writing system) or Qt has none of (Any): not Arabic, which
 *  needs GSUB, nor Mongolian or New Tai Lue (other shapers), nor Thai, Lao, Tibetan, Myanmar, Khmer or the Indic scripts
 *  (Segoe UI has their digits, but not their writing systems), nor Bopomofo (Chinese). */
const RTL_BLOCKS = [
  [0x0590, 0x08ff],
  [0xfb1d, 0xfdff],
  [0xfe70, 0xfeff],
];
const SIMPLE_SCRIPTS = /^[\p{sc=Latin}\p{sc=Greek}\p{sc=Cyrillic}\p{sc=Armenian}\p{sc=Georgian}\p{sc=Coptic}\p{sc=Lisu}\p{sc=Vai}\p{sc=Common}]$/u;

/** Item L2k4: a glyph's advance as FreeType gives it unhinted, in font units: its phantom points' (tt_loader_set_pp:
 *  the header's xMin less hmtx's left side bearing, and that plus hmtx's advance), or a USE_MY_METRICS component's,
 *  each scaled by FT_MulFix (TT_Process_Simple_Glyph, load_truetype_glyph). The engine scales the advance alone: so the
 *  first phantom point has to be 0 (it is in every glyph of Segoe UI 5.72 to U+024F and in U+1E00 to U+1EFF), and the
 *  component's advance the glyph's own. */
function freeTypeAdvance(font, g) {
  const own = font.glyph(g);
  const [advance, lsb] = font.metrics(g);
  for (const h of own.myMetrics === undefined ? [g] : [g, own.myMetrics]) {
    const [a, l] = font.metrics(h);
    const xMin = font.glyph(h).xMin;
    if (a !== advance || (!font.glyph(h).empty && xMin !== l) || (font.glyph(h).empty && l !== 0)) throw new Error(`glyph ${g}: phantom points ${xMin - l} ${a} (advance ${advance}, ${lsb})`);
  }
  return advance;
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

/** Item L2k7: a glyph's outline (HarfBuzz's) as straight segments [x1, y1, x2, y2] in font units, moved by `ox`, `oy`:
 *  each curve in 16. Item L2k17: with `m` ([a, b, c, d]), each point (x, y) first at (a x + c y, b x + d y). */
function outlineSegments(font, id, ox, oy, m) {
  const o = font.outline(id);
  const segments = [];
  let [sx, sy, x, y] = [0, 0, 0, 0];
  const curve = (at) => {
    for (let k = 1; k <= 16; k += 1) {
      const [nx, ny] = at(k / 16);
      segments.push([x, y, nx, ny]);
      [x, y] = [nx, ny];
    }
  };
  for (let i = 0; i < o.length; ) {
    const op = o[i++];
    const p = (k) => {
      const [px, py] = [o[i + 2 * k], o[i + 2 * k + 1]];
      return m ? [m[0] * px + m[2] * py + ox, m[1] * px + m[3] * py + oy] : [px + ox, py + oy];
    };
    if (op === 0) {
      [x, y] = p(0);
      [sx, sy] = [x, y];
      i += 2;
    } else if (op === 1) {
      const [nx, ny] = p(0);
      segments.push([x, y, nx, ny]);
      [x, y] = [nx, ny];
      i += 2;
    } else if (op === 2) {
      const [[cx, cy], [nx, ny], [x0, y0]] = [p(0), p(1), [x, y]];
      curve((t) => [(1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * nx, (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * ny]);
      i += 4;
    } else if (op === 3) {
      const [[ax, ay], [bx, by], [nx, ny], [x0, y0]] = [p(0), p(1), p(2), [x, y]];
      const c = (t, a, b, d, e) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * d + t ** 3 * e;
      curve((t) => [c(t, x0, ax, bx, nx), c(t, y0, ay, by, ny)]);
      i += 6;
    } else {
      if (x !== sx || y !== sy) segments.push([x, y, sx, sy]);
      [x, y] = [sx, sy];
    }
  }
  return segments;
}

/** Item L2k7: the cells of a grid of `r` units from (-2048, -2048), 6144 units a side, whose centres the segments fill
 *  (nonzero, as TrueType), each as its index (row × side + column). Item L2k30: as runs of consecutive indices, each
 *  its first and last, one after another (the cells row by row, each pair of crossings' from left to right, and a new
 *  run where a cell is not the one before plus 1, as placeParts made them from the list of cells): no list of the
 *  cells, which at 2 units has some 100,000 for a letter. */
const GRID = 6144;
function rasterRuns(segments, r) {
  const side = GRID / r;
  const runs = [];
  if (!segments.length) return runs;
  let [low, high] = [Infinity, -Infinity];
  for (const s of segments) [low, high] = [Math.min(low, s[1], s[3]), Math.max(high, s[1], s[3])];
  // (item L2k24: each row looks only at the segments whose height reaches near it, in their order)
  const first = Math.floor((low + 2048) / r);
  const last = Math.ceil((high + 2048) / r);
  const near = Array.from({ length: last - first + 1 }, () => []);
  for (const s of segments) {
    const from = Math.max(first, Math.floor((Math.min(s[1], s[3]) + 2048) / r) - 1);
    const to = Math.min(last, Math.ceil((Math.max(s[1], s[3]) + 2048) / r) + 1);
    for (let row = from; row <= to; row += 1) near[row - first].push(s);
  }
  for (let row = first; row <= last; row += 1) {
    const cy = (row + 0.5) * r - 2048;
    const crossings = [];
    for (const [x1, y1, x2, y2] of near[row - first]) {
      if ((y1 <= cy && y2 > cy) || (y2 <= cy && y1 > cy)) crossings.push([x1 + ((cy - y1) / (y2 - y1)) * (x2 - x1), y2 > y1 ? 1 : -1]);
    }
    crossings.sort((a, b) => a[0] - b[0]);
    let winding = 0;
    for (let k = 0; k + 1 < crossings.length; k += 1) {
      winding += crossings[k][1];
      if (!winding || row < 0 || row >= side) continue;
      // (the columns from the first whose centre is not before the crossing to the last whose centre is before the next
      // one, found with the same sums as a column at a time; those in the grid)
      const [x, next] = [crossings[k][0], crossings[k + 1][0]];
      const start = Math.ceil((x + 2048) / r - 0.5);
      let end = Math.max(start, Math.ceil((next + 2048) / r - 0.5));
      while (end > start && !((end - 1 + 0.5) * r - 2048 < next)) end -= 1;
      while ((end + 0.5) * r - 2048 < next) end += 1;
      const [from, to] = [Math.max(start, 0), Math.min(end - 1, side - 1)];
      if (from > to) continue;
      if (runs.length && runs[runs.length - 1] + 1 === row * side + from) runs[runs.length - 1] = row * side + to;
      else runs.push(row * side + from, row * side + to);
    }
  }
  return runs;
}
/** Item L2k30: how many cells runs have (rasterRuns's) */
const cellsIn = (runs) => {
  let count = 0;
  for (let k = 0; k < runs.length; k += 2) count += runs[k + 1] - runs[k] + 1;
  return count;
};

// (item L2k24: the same search, faster: a target's cells kept by grid (targetRuns), each grid's array kept and filled
// again (freeGrid), and a shift's score summed by the part's runs of cells in a row over a running sum of the grid,
// not cell by cell; the same sums and choices, so the same places)
const targetRunsKept = new WeakMap();
function targetRuns(target, r) {
  let byGrid = targetRunsKept.get(target);
  if (!byGrid) targetRunsKept.set(target, (byGrid = new Map()));
  if (!byGrid.has(r)) byGrid.set(r, rasterRuns(target, r));
  return byGrid.get(r);
}
// (item L2k30: each grid's array kept all -1 between searches, the target's cells put back after each pass, and not
// filled again: at 2 units it has 9.4 million cells)
const freeGrids = new Map();
function freeGrid(r) {
  const side = GRID / r;
  if (!freeGrids.has(r)) freeGrids.set(r, new Int8Array(side * side).fill(-1));
  return freeGrids.get(r);
}
let rowSums = new Int32Array(1 << 16);

/** Item L2k7: where to move each part of Selawik's drawing of a character (its glyphs and their components, as
 *  segments) so it is where Segoe UI's glyph (`target`) has the ink, in font units: the parts one by one, the biggest
 *  first, each to where most of its ink is on ink of the target no part has taken yet and least is off it, searched
 *  across 800 units in 16, then in 4 and 2 around that. `fixed`, the first part's move, not searched (a letter's base,
 *  which stays where Selawik's own letter is). Moves under 8 units are left out. Item L2k9: `wide`, across 3200 units
 *  in 32 first, then in 16, 4 and 2 around that (a mark below drawn by one above, a dot below by the full stop). */
function placeParts(target, parts, fixed, wide = false) {
  const moves = parts.map((_, i) => (i === 0 && fixed ? fixed : [0, 0]));
  const sizes = parts.map((p) => cellsIn(rasterRuns(p, 16)));
  const order = parts.map((_, i) => i).sort((a, b) => (fixed && (a === 0 || b === 0) ? (a === 0 ? -1 : 1) : sizes[b] - sizes[a] || a - b));
  const passes = wide
    ? [
        [32, 50],
        [16, 3],
        [4, 5],
        [2, 3],
      ]
    : [
        [16, 50],
        [4, 5],
        [2, 3],
      ];
  for (const [r, reach] of passes) {
    const side = GRID / r;
    const cellCount = side * side;
    const free = freeGrid(r);
    // (item L2k30: each run of cells set at once)
    const targetHere = targetRuns(target, r);
    for (let k = 0; k < targetHere.length; k += 2) free.fill(1, targetHere[k], targetHere[k + 1] + 1);
    const taken = (runs) => {
      for (let k = 0; k < runs.length; k += 2) free.fill(-1, runs[k], runs[k + 1] + 1);
    };
    for (const i of order) {
      const moved = (dx, dy) => parts[i].map(([x1, y1, x2, y2]) => [x1 + dx, y1 + dy, x2 + dx, y2 + dy]);
      if (i === 0 && fixed) {
        taken(rasterRuns(moved(...fixed), r));
        continue;
      }
      const [bx, by] = [Math.round(moves[i][0] / r), Math.round(moves[i][1] / r)];
      // (the part's cells as runs of consecutive indices: a shift's score is the sum of the grid over the indices it
      // takes each run to, a cell out of the grid as -1)
      const runs = rasterRuns(parts[i], r);
      // (item L2k30: those sums from a running sum of each row the shifts reach, across only the columns they reach, and
      // not of every index between the first and the last, which at 2 units is the grid's whole width for each row; where
      // a shift takes a run out of those columns, or the run goes across a row, summed index by index: the same sums)
      const count = runs.length / 2;
      let [rowLow, rowHigh, colLow, colHigh] = [Infinity, -Infinity, Infinity, -Infinity];
      for (let k = 0; k < runs.length; k += 2) {
        const row = Math.floor(runs[k] / side);
        [rowLow, rowHigh] = [Math.min(rowLow, row), Math.max(rowHigh, row)];
        [colLow, colHigh] = [Math.min(colLow, runs[k] - row * side), Math.max(colHigh, runs[k + 1] - row * side)];
      }
      const firstRow = rowLow + by - reach;
      const firstCol = Math.max(0, colLow + bx - reach);
      const lastCol = Math.min(side - 1, colHigh + bx + reach);
      const stride = Math.max(0, lastCol - firstCol + 1) + 1;
      const rows = rowHigh + by + reach - firstRow + 1;
      // (each run's first and last index in the row sums, for the shift (0, 0): a shift (sx, sy) adds sy rows and sx)
      const starts = new Int32Array(count);
      const ends = new Int32Array(count);
      const fromCols = new Int32Array(count);
      const toCols = new Int32Array(count);
      if (count) {
        if (rowSums.length < rows * stride) rowSums = new Int32Array(rows * stride);
        for (let k = 0; k < rows; k += 1) {
          const row = firstRow + k;
          const base = k * stride;
          rowSums[base] = 0;
          if (row >= 0 && row < side) for (let x = 1; x < stride; x += 1) rowSums[base + x] = rowSums[base + x - 1] + free[row * side + firstCol + x - 1];
          else for (let x = 1; x < stride; x += 1) rowSums[base + x] = -x;
        }
        for (let k = 0; k < count; k += 1) {
          const row = Math.floor(runs[2 * k] / side);
          fromCols[k] = runs[2 * k] - row * side;
          toCols[k] = runs[2 * k + 1] - row * side;
          starts[k] = (row - firstRow) * stride - firstCol + fromCols[k];
          ends[k] = (row - firstRow) * stride - firstCol + toCols[k] + 1;
        }
      }
      // (every shift keeps every run in those columns where they were not cut to the grid's)
      const inside = colLow + bx - reach >= 0 && colHigh + bx + reach <= side - 1;
      const indexBy = (from, to) => {
        let sum = 0;
        for (let x = from; x <= to; x += 1) sum += x >= 0 && x < cellCount ? free[x] : -1;
        return sum;
      };
      let best = -Infinity;
      let at = [bx, by];
      for (let sy = by - reach; sy <= by + reach; sy += 1) {
        for (let sx = bx - reach; sx <= bx + reach; sx += 1) {
          const shift = sy * stride + sx;
          let score = 0;
          if (inside) for (let k = 0; k < count; k += 1) score += rowSums[ends[k] + shift] - rowSums[starts[k] + shift];
          else {
            for (let k = 0; k < count; k += 1) {
              if (fromCols[k] + sx >= firstCol && toCols[k] + sx <= lastCol) score += rowSums[ends[k] + shift] - rowSums[starts[k] + shift];
              else score += indexBy(runs[2 * k] + sy * side + sx, runs[2 * k + 1] + sy * side + sx);
            }
          }
          // the nearest of equal ones
          score -= 1e-6 * (Math.abs(sx) + Math.abs(sy)) * r;
          if (score > best) [best, at] = [score, [sx, sy]];
        }
      }
      moves[i] = [at[0] * r, at[1] * r];
      taken(rasterRuns(moved(...moves[i]), r));
    }
    taken(targetHere);
  }
  return moves.map((m, i) => (i === 0 && fixed ? m : m.map((v) => (Math.abs(v) < 8 ? 0 : v))));
}

/** The box of segments: [xMin, yMin, xMax, yMax]. */
const segmentsBox = (segments) =>
  segments.length
    ? [0, 1, 2, 3].map((k) => (k < 2 ? Math.min : Math.max)(...segments.map((s) => (k < 2 ? Math.min : Math.max)(s[k % 2], s[(k % 2) + 2]))))
    : [0, 0, 0, 0];

/** Item L2k9: how much of two drawings' ink is the same (segments, in font units), from 0 to 1: the cells of a grid of 8
 *  units both fill, over those either fills. */
// (item L2k24: the first drawing's cells kept as a map of the grid, and each pair's result kept)
const overlapKept = new WeakMap();
function overlap(a, b) {
  let kept = overlapKept.get(a);
  if (!kept) {
    const map = new Uint8Array((GRID / 8) ** 2);
    let size = 0;
    const one = rasterRuns(a, 8);
    for (let k = 0; k < one.length; k += 2) for (let c = one[k]; c <= one[k + 1]; c += 1) if (!map[c]) [map[c], size] = [1, size + 1];
    overlapKept.set(a, (kept = { map, size, results: new WeakMap() }));
  }
  if (!kept.results.has(b)) {
    const two = rasterRuns(b, 8);
    let both = 0;
    for (let k = 0; k < two.length; k += 2) for (let c = two[k]; c <= two[k + 1]; c += 1) if (kept.map[c]) both += 1;
    kept.results.set(b, both / (kept.size + cellsIn(two) - both || 1));
  }
  return kept.results.get(b);
}

/** Item L2k9: the marks Selawik has not that its other glyphs draw, moved where Segoe UI has the mark's ink: the dot
 *  below as the full stop, a mark below as the same mark above, the double grave as two graves, the horn as the right
 *  single quotation mark. Not the hook above nor the inverted breve, which no glyph of Selawik draws (another mark
 *  there would be another letter: "ả" as "á"). */
const MARKS_AS = { 0x323: '.', 0x324: '̈', 0x325: '̊', 0x32d: '̂', 0x32e: '̆', 0x330: '̃', 0x331: '̄', 0x30f: '̀̀', 0x31b: '’' };
/** Item L2k14: the marks no glyph of Selawik draws, drawn by DejaVu Sans's glyph of the mark (the font the page drew the
 *  whole character with), moved where Segoe UI has the mark's ink as the others: the hook above and the inverted breve
 *  ("ả", "ở", "ȃ"). Such a part is written with a "d" before its glyph ("d1234"). */
const DEJAVU_MARKS = new Set([0x309, 0x311]);/** Item L2k9: the characters without a canonical decomposition that Selawik's glyphs draw: the digraphs (their
 *  compatibility decomposition, "ǆ" as "dž"), and "ŉ" as the right single quotation mark and "n". */
const DRAWN_AS = { 'ŉ': '’n', 'ﬅ': 'ſt' };
const DIGRAPHS = /^[Ǆ-ǌǱ-ǳ]$/u;
/** Item L2k11: the Latin ligatures of Alphabetic Presentation Forms ("ﬁ", "ﬀ", "ﬃ"), drawn as Selawik's letters (their
 *  compatibility decomposition, as the digraphs; "ﬅ" with the long s: DRAWN_AS). The engine's font for them was Bravura
 *  Text, whose glyphs are no letters. */
const LIGATURES = /^[ﬀ-ﬆ]$/u;
/** The characters a "place" line may draw: those of the Latin blocks (items L2k9 to L2k23); item L2k11: and the
 *  ligatures, "♯" (the engine's font for it, Campania or DejaVu Sans by the text's script, has not its ink where Segoe
 *  UI's is: Campania's GPOS moves it 100 units on) and, in bold, Greek and Cyrillic (the page drew them with DejaVu
 *  Sans's regular glyph, as the web prototype does: its Qt imitates a bold only under 64 pixels, and the texts are laid
 *  out at 1200 dpi). Item L2k24: and Greek and Cyrillic in regular and light too, which the page drew with DejaVu Sans's
 *  glyph at its origin (as one glyph of a free font of the weight, where Segoe UI has its ink). Item L2k26: and the
 *  rest of the "other" characters (SIMPLE_SCRIPTS's), drawn so too: Armenian, Georgian, IPA (the Latin letters outside
 *  the Latin blocks: "ɐ", "ʃ", "ᴀ", "ꜥ") and the signs (Common: "→", "∞", "‖", "№"; and Coptic, Lisu and Vai). */
const placedBefore = (c) =>
  c <= 0x24f ||
  (c >= 0x1e00 && c <= 0x1eff) ||
  LIGATURES.test(String.fromCodePoint(c)) ||
  c === 0x266f ||
  /^[\p{sc=Greek}\p{sc=Cyrillic}]$/u.test(String.fromCodePoint(c));
const placedHere = (c) => placedBefore(c) || SIMPLE_SCRIPTS.test(String.fromCodePoint(c));
/** Item L2k27: a Greek or Cyrillic character */
const GREEK_CYRILLIC = /^[\p{sc=Greek}\p{sc=Cyrillic}]$/u;
/** Item L2k15: the characters of the Latin blocks without a decomposition that Selawik's glyphs draw as their letter and
 *  what tells it apart (a stroke as the hyphen, the en dash, the macron or the combining short or long stroke overlay; a
 *  hook as a quotation mark, the comma or the cedilla; the parts of a digraph or ligature; "ǀ" and "ǃ" as "|" and "!"),
 *  each part placed where Segoe UI has that ink as in item L2k9: the ways to try, apart by " ", each its parts apart by
 *  "," (a part "," is the comma). Not another letter that looks like it ("ĸ" as "k", "ẞ" as "B", "Ⱥ" as "A").
 *  Item L2k17: a part turned ("e@r", by 180° about the middle of its box), mirrored ("E@m", about the middle) or
 *  scaled ("a@s0.6", about the middle of its bottom): "ǝ" as a turned "e", "Ǝ" a mirrored "E", "ª" a smaller "a" (no
 *  bar: Segoe UI's has none); and a stroke as the solidus, Selawik's mirrored "\" ("Ⱥ", "Ȼ", "Ɇ"). */
const PIECES = {
  'ƀ': 'b,- b,̵ b,¯', 'Ɓ': "B,‘ B,'", 'Ƃ': 'b,¯ b,-', 'ƃ': 'b,¯ b,-', 'Ƈ': 'C,‘ C,’', 'ƈ': 'c,‘ c,’', 'Ɖ': 'Đ D,̵ D,-',
  'Ɗ': "D,‘ D,'", 'Ƌ': 'd,¯ d,-', 'ƌ': 'd,¯ d,-', 'Ƒ': 'F,, F,¸', 'Ɠ': 'G,‘ G,’', 'ƕ': 'h,v', 'Ɨ': 'I,- I,̵',
  'Ƙ': 'K,‘ K,’', 'ƙ': 'k,‘ k,’', 'ƚ': 'l,- l,̵', 'Ɲ': 'N,ȷ N,, N,¸', 'ƞ': 'n,ı', 'Ɵ': 'O,̶ O,̵ O,-', 'Ƣ': 'O,ı',
  'ƣ': 'o,ı', 'Ƥ': "P,‘ P,'", 'ƥ': 'p,‘ p,’', 'ƫ': 't,¸ t,̦ t,,', 'Ƭ': "T,‘ T,'", 'ƭ': 't,‘ t,’', 'Ʈ': 'T,, T,̦',
  'Ƴ': 'Y,’ Y,‘', 'ƴ': 'y,’ y,‘', 'Ƶ': 'Z,̵ Z,-', 'ƶ': 'z,̵ z,-', 'ƻ': '2,̵ 2,-', 'ǀ': '|', 'ǁ': '|,|', 'ǂ': '|,=',
  'ǃ': '!', 'Ǥ': 'G,̵ G,- G,–', 'ǥ': 'g,̵ g,- g,–', 'Ƕ': 'H,u', 'ȡ': 'd,,', 'ȴ': 'l,,', 'ȵ': 'n,,', 'ȶ': 't,,',
  'ȸ': 'd,b', 'ȹ': 'q,p', 'Ȥ': 'Z,¸ Z,,', 'ȥ': 'z,¸ z,,', 'Ƚ': 'L,- L,̵', 'ȿ': 's,,', 'ɀ': 'z,,',
  'Ƀ': 'B,̵ B,- B,–', 'Ʉ': 'U,̶ U,– U,̵ U,-', 'Ɉ': 'J,̵ J,-', 'ɉ': 'j,- j,̵', 'Ɋ': 'Q,,', 'ɋ': 'q,,', 'Ɍ': 'R,̵ R,-', 'ɍ': 'r,̵ r,-', 'Ɏ': 'Y,– Y,̵ Y,-',
  'ɏ': 'y,– y,̵ y,-', 'ẚ': "a,' a,’", 'Ỻ': 'L,L', 'ỻ': 'l,l',
  'ǝ': 'e@r', 'Ǝ': 'E@m', 'Ɔ': 'C@m', 'Ʌ': 'V@r', 'Ɯ': 'M@r', 'Ƨ': 'S@m', 'ƨ': 's@m', 'ƛ': 'y@r,- y@r,̵ y@r',
  'Ɛ': '3@m', 'ƹ': '3@m', 'ª': 'a@s0.6 a@s0.65 a@s0.7 a@s0.75', 'º': 'o@s0.6 o@s0.65 o@s0.7 o@s0.75',
  'Ⱥ': 'A,/', 'Ȼ': 'C,/', 'ȼ': 'c,/', 'Ⱦ': 'T,/', 'Ɇ': 'E,/', 'ɇ': 'e,/',
};
/** Item L2k21: ways of PIECES's tried where the choice of items L2k18 and L2k20 is still over 40 units from Segoe UI's
 *  box, with a part scaled apart in width and height ("o@s0.55x0.4"): "ȴ" as the "l" stretched along its stem (its
 *  width, the stroke, as it is) down to where Segoe UI's loop ends, and the "o" flattened for the loop (the two scales
 *  at most 0.15 apart, as item L2k20's); "Ɉ" as the "J" lowered onto the baseline (Segoe UI's "J" has no descender:
 *  Selawik's at 0.76 of its height, its stem as wide or a little wider) and the stroke. Kept as item L2k20's: only
 *  where within 40 and the choice before is not, or within 100 and that is over 100. The scales from a survey of
 *  Segoe UI's three weights (.cache/leve/l2k21/grid.mjs, survey.mjs). */
const PIECES_LATER = {
  'ȴ': 'l@s1x1.3,o@s0.5x0.35 l@s1x1.3,o@s0.5x0.4 l@s1x1.32,o@s0.55x0.4 l@s1x1.32,o@s0.55x0.45 l@s1x1.32,o@s0.8x0.65',
  'Ɉ': 'J@s1x0.76,̵ J@s1x0.76,- J@s1.05x0.76,̵ J@s1.05x0.76,- J@s1.1x0.76,̵ J@s1.1x0.76,-',
  // Item L2k19: Segoe UI's stroke of "Ⱥ", "Ȼ", "ȼ", "Ⱦ" is longer and less steep than Selawik's "/": the "/" made longer
  // ("@l", its ends level and as thick across); its "Ɛ" and "ƹ" wider than the mirrored "3" (at most 0.15 apart, as
  // item L2k20's). Also tried where item L2k17's pieces are the choice (.cache/leve/l2k19/survey.mjs).
  'Ⱥ': 'A,/@l1.4x1 A,/@l1.5x1 A,/@l1.55x1 A,/@l1.55x1.05',
  'Ȼ': 'C,/@l1.35x1 C,/@l1.5x1 C,/@l1.55x1 C,/@l1.55x1.05',
  'ȼ': 'c,/@l1.2x0.85 c,/@l1.25x0.85 c,/@l1.35x0.85',
  'Ⱦ': 'T,/@l1.4x1 T,/@l1.5x1 T,/@l1.55x1 T,/@l1.55x1.05',
  'Ɛ': '3@m1.1x1 3@m1.15x1',
  'ƹ': '3@m1.1x1 3@m1.15x1 3@m1.15x1.05',
  // Item L2k22: the characters of item L2k9 drawn as their letters and marks. Selawik's macron is some 750 units long,
  // Segoe UI's 508: the macron, above or below, at 0.65 or 0.7 of its length (as thick); and a way after "=" places
  // the marks where Segoe UI's marks are (its glyph's components after the first), not on its letter's ink, which took
  // the dot below of "Ḳ" into the "K". "ŉ" with its apostrophe and "n" apart, and "Ǉ", "Ǌ" with the "J" lowered onto
  // the baseline as item L2k21's "Ɉ" (Segoe UI's has no descender); the horn of "ứ" smaller.
  ...Object.fromEntries(
    [...'ḆḇḎḏḴḵḺḻṈṉṞṟṮṯẔẕẖ'].map((c) => {
      const base = c.normalize('NFD')[0];
      return [c, `=${base},̄@s0.65x1 =${base},̄@s0.7x1`];
    }),
  ),
  ...Object.fromEntries([...'ḸḹṜṝ'].map((c) => [c, `=${c.normalize('NFD')[0]},.,̄@s0.65x1 =${c.normalize('NFD')[0]},.,̄@s0.7x1`])),
  'Ḳ': '=K,.',
  'ŉ': '’,n',
  'Ǉ': 'L,J@s1x0.76 L,J@s1.05x0.76 L,J@s1.1x0.76',
  'Ǌ': 'N,J@s1x0.76 N,J@s1.05x0.76 N,J@s1.1x0.76',
  'ứ': 'u,’@s0.8,́ u,’@s0.7,́',
  // Item L2k22: and item L2k15's: its own ways by the nearest box ("Ƒ", "Ƭ", "Ƴ", "Ȥ", "ɏ" in light, which took the
  // one with most ink farther); the letter at most 0.15 apart in width and height ("Ƃ", "Ƌ", Selawik's "b" and "d"
  // taller than the bowl of Segoe UI's capitals; "ȿ", "ɀ", "Ɋ"); the stroke shorter or longer, as thick ("ɉ", "Ɨ",
  // "ỻ"); the retroflex hook as the comma below mirrored ("Ʈ"), and the curl of "ȶ" as the flattened "o" of "ȴ"
  // (.cache/leve/l2k22/grid.mjs, try.mjs).
  'Ƃ': 'b@s0.95x0.8,¯ b@s0.9x0.85,¯ b@s1x0.85,¯ b@s1x0.9,¯ b@s0.9x0.8,- b@s0.9x0.85,-',
  'Ƌ': 'd@s0.9x0.8,¯ d@s0.95x0.8,¯ d@s0.95x0.85,¯ d@s1x0.85,¯ d@s0.85x0.8,¯ d@s0.85x0.85,¯',
  'Ʈ': 'T,̦@m T@s1x0.9,̦@m T@s1.05x0.9,̦@m',
  'ȶ': 't,o@s0.5x0.35 t,o@s0.55x0.4 t,o@s0.6x0.45 t,o@s0.65x0.5 t@s1x0.95,o@s0.5x0.4 t@s1.1x1.15,o@s0.5x0.4',
  'ȿ': 's@s1x1.15,, s@s1.05x1.15,, s@s0.9x1,, s@s0.9x1.05,, s@s1x1.1,,',
  'ɀ': 'z@s1.1x1.1,,',
  'ɉ': 'j,-@s0.8x1 j,-@s0.7x1 j,̵@s0.8x1 j,̵@s0.7x1',
  // Item L2k23: "Ɋ" is a capital small q with a hook tail, and Segoe UI's has no tail of the "Q": a bowl and the stem
  // down to a hook on the right, as Selawik's "O" narrower and its dotless "j" mirrored, smaller ("ȷ@m0.85x0.85"); the
  // thin hook of the light "ƴ" as Selawik's acute, a short stroke up to the right on the arm (a quotation mark there
  // falls on the arm or the tail wherever it goes: .cache/leve/l2k23/top.mjs).
  'Ɋ': 'Q@s1.05x1,, Q@s1.1x1,, Q@s1.1x1.05,, O@s0.9x1,ȷ@m0.85x0.85 O@s0.9x1,ȷ@m0.85x0.9 O@s0.9x1,ȷ@m0.9x0.9 O,ȷ@m0.85x0.85',
  'ƴ': 'y,´ y@s0.9x1,´ y@s0.95x1.05,´ y@s0.9x0.95,´',
  // Item L2k16: Segoe UI's "ỉ" and "Ỉ" are the dotless "ı" (its "i" with no dot) or the "I" and its hook above, some 280
  // units wide (270 to 325 by weight), and DejaVu Sans's hook is 448: Noto Sans's of the weight (PART_OTHER, its own
  // stroke), smaller alike in width and height, where Segoe UI's hook is ("="); Selawik's "ı" is 974 high, Segoe UI's
  // 1024 (.cache/leve/l2k16/try.mjs).
  'ỉ': '=ı@s1x1.05,noto:̉@s0.7 =ı@s1x1.05,noto:̉@s0.75 =ı@s1x1.05,noto:̉@s0.8',
  'Ỉ': '=I,noto:̉@s0.7 =I,noto:̉@s0.75 =I,noto:̉@s0.8',
  'ỻ': 'l,l,-@s1.4x1 l,l,–@s1.2x1 l,l,̵',
  'Ɨ': 'I,-@s0.8x1 I,-@s0.7x1 I,̵@s0.8x1 I,̵@s0.7x1',
  // Item L2k24: Cyrillic and Greek letters no free font's glyph draws near Segoe UI's: "Ј" and "Ϳ" as the "J" lowered onto
  // the baseline (as "Ɉ"; Segoe UI's has no descender), "ѷ" as the "v" with the arm of the "r" (Segoe UI's has a hook on
  // its right arm) and its double grave as two graves (.cache/leve/l2k24/far.png; "ѵ", "ѹ", "ꙇ", "Ꙇ" so were not nearer).
  'Ј': 'J@s1x0.76 J@s1.05x0.76 J@s1.1x0.76',
  'Ϳ': 'J@s1x0.76 J@s1.05x0.76 J@s1.1x0.76',
  'ѷ': 'v,r,̀̀ v@s1.15x1,̀̀ v,r,̀,̀',
  'Ƒ': 'F,¸',
  'Ƭ': "T,'",
  'Ƴ': 'Y,‘',
  'Ȥ': 'Z,¸',
  'ɏ': 'y,̵ y,-',
  // Item L2k32: Segoe UI's "ꟷ" (sideways I) is a plain bar some 1434 units long, 99 to 323 thick by weight, where every
  // free font's has serifs: Selawik's en dash (1024 long, 90 to 220 thick), 1.4 times longer and 1.1 to 1.5 times
  // thicker. Its "ꞽ" (glottal I) is the dotless "ı" with a small hook above: Selawik's "ı" (974 high, Segoe UI's 1024)
  // and Noto Sans's hook above (item L2k16's), narrower and taller than it (Segoe UI's some 200 units wide and 440 high,
  // Noto Sans's 370 and 470); Noto Sans's own "ꞽ" has a wider hook, some 300 units off (.cache/leve/l2k32/linebox.mjs).
  // Its "Լ" has the foot's end going down 200 units below the baseline, which no free font's has: Selawik's "L" and its
  // "ı" a fifth or a quarter as high, for that end. Its light "ᶉ" has the retroflex hook curling left past the stem's
  // left, as the dotless "j": Selawik's "r" and "ȷ", shorter.
  'ꟷ': '–@s1.4x1.1 –@s1.4x1.2 –@s1.4x1.3 –@s1.4x1.4 –@s1.4x1.47 –@s1.4x1.5',
  'ꞽ': ['0.5', '0.55', '0.6', '0.65', '0.7'].flatMap((x) => ['0.8', '0.85', '0.9', '0.95'].map((y) => `ı@s1x1.05,noto:̉@s${x}x${y}`)).join(' '),
  'Լ': 'L,ı@s1x0.2 L,ı@s1x0.25 L@s1.1x1,ı@s1x0.2 L@s1.1x1,ı@s1x0.25 L@s1.13x1,ı@s1x0.22',
  'ᶉ': 'r,ȷ r,ȷ@s1x0.6 r,ȷ@s1x0.5 r,ȷ@s0.9x0.5 r,ȷ@s0.9x0.4',
  // Item L2k33: Segoe UI's Coptic "Ϧ" is an "h" whose right leg goes on below the baseline and curls left to the stem's
  // left (DejaVu Sans's and Noto Sans Coptic's curl stops at the stem): Selawik's "h" a little shorter, its "ȷ" for the
  // leg and its "_" for the curl's end. Its "₯" is DejaVu Sans's form, a looped "D" and "ρ", with the "ρ" higher and a
  // tick above the "D": DejaVu Sans's glyph narrower and shorter, Selawik's acute for the tick and a small "o" for the
  // loop, which goes further left. Its "Զ" has the bar's two ends going down 200 units below the baseline: DejaVu Sans's
  // glyph and two short "ı" (as item L2k32's "Լ"). (.cache/leve/l2k33/explore.mjs)
  'Ϧ': 'h@s1.05x0.96,ȷ@s1x0.85,_ h@s1x0.96,ȷ@s1x0.85,_ h@s1.05x0.93,ȷ,_ h@s1x0.92,ȷ,_ h@s1x0.93,ȷ,_@s1x1.2',
  '₯': 'dejavu:₯@s0.95x0.9,´,o@s0.4 dejavu:₯@s0.9x0.9,´,o@s0.4 dejavu:₯@s0.9x0.92,´,o@s0.35 dejavu:₯@s0.9x0.92,´,o@s0.4',
  'Զ': 'dejavu:Զ,ı@s1x0.25,ı@s1x0.25 dejavu:Զ@s0.95x1,ı@s1x0.25,ı@s1x0.25 dejavu:Զ@s0.9x1,ı@s1x0.3,ı@s1x0.3 dejavu:Զ@s0.95x1,ı@s1x0.3,ı@s1x0.3',
  // Item L2k27: Segoe UI's "υ" has a short flag to the left at the top of its left stem, which no free font's has, and is
  // shorter than DejaVu Sans's: DejaVu Sans's "υ" at 0.9 of its height and Selawik's low line, macron or hyphen, short,
  // for the flag; "ὐ" and "ὔ" with DejaVu Sans's spacing psili ("᾿") or psili and oxia ("῎"). Its stigma ("Ϛ", "ϛ") is a
  // final sigma whose top goes on up to the right: Noto Sans's "ς" shorter and Selawik's acute, narrower, for the top;
  // the capital as Selawik's "C", the acute taller and the cedilla for the tail (Noto Sans's "ς" at 1.2 to 1.3 of its
  // size has a thicker stroke, and less of Segoe UI's ink than DejaVu Sans's glyph). (.cache/leve/l2k27/explore.mjs)
  'υ': 'dejavu:υ@s1x0.9,_@s0.2x1 dejavu:υ@s1x0.9,¯@s0.3x1 dejavu:υ@s1x0.9,-@s0.3x1 noto:υ@s1x0.9,¯@s0.3x1',
  'ὐ': 'dejavu:υ@s1x0.9,_@s0.2x1,dejavu:᾿ dejavu:υ@s1x0.9,_@s0.2x1,’ dejavu:υ@s1x0.9,¯@s0.3x1,dejavu:᾿',
  'ὔ': 'dejavu:υ@s1x0.9,_@s0.2x1,dejavu:῎ dejavu:υ@s1x0.9,¯@s0.3x1,dejavu:῎',
  // (with tonos and with oxia, which Segoe UI draws alike: written escaped, as an editor may turn the second into the first)
  '\u03cd': 'dejavu:υ@s1x0.9,_@s0.2x1,´ dejavu:υ@s1x0.9,¯@s0.3x1,´',
  '\u1f7b': 'dejavu:υ@s1x0.9,_@s0.2x1,´ dejavu:υ@s1x0.9,¯@s0.3x1,´',
  'ϛ': 'noto:ς@s1x0.88,´@s0.7x1.1 noto:ς@s1x0.85,´@s0.7x1.2 noto:ς@s1x0.9,´@s0.8x1 noto:ς@s1x0.9,´@s0.7x1 c,´,¸ c,´@s1x1.4,¸',
  'Ϛ': 'C,´@s1x1.4,¸ C@s1x0.95,´@s1x1.4,¸ C,´@s1x1.2,¸ C,´,¸ C@s1x0.9,´@s1x1.4,¸',
};
/** Item L2k16: a part of PIECES_LATER's ways that is a glyph of another free font of the weight (PART_FONTS's), by the
 *  family before ":" ("noto:̉"), not Selawik's (only in the ways of characters with marks, item L2k22's). Item L2k33: or
 *  DejaVu Sans's ("dejavu:₯"), written "d" (or DEJAVU_CUT's letter, as a whole glyph of it) */
const PART_OTHER = /^(noto|inter|fira|dejavu):/;
/** Item L2k17: a part of PIECES's turned, mirrored or scaled ("e@r", "E@m", "a@s0.6"; item L2k21: "o@s0.55x0.4", its
 *  width and its height apart) from its box ([xMin, yMin, xMax, yMax]) as [[a, b, c, d], [e, f]]: x' = a x + c y + e,
 *  y' = b x + d y + f. Item L2k19: a mirrored part scaled too ("3@m0.95x1", about the middle of its bottom), and a
 *  stroke made longer ("/@l1.55x1"): its box's diagonal (W, H) to (kx W, ky H), its ends still level (b = 0) and the
 *  stroke as thick across (a = |(kx W, ky H)| / (ky |(W, H)|)), about the middle of its box. */
const PIECE_TRANSFORMS = {
  r: (k, [x0, y0, x1, y1]) => [[-1, 0, 0, -1], [x0 + x1, y0 + y1]],
  m: (k, [x0, y0, x1]) => {
    const [kx, ky = kx] = k ? k.split('x').map(Number) : [1];
    return [[-kx, 0, 0, ky], [((x0 + x1) / 2) * (1 + kx), y0 * (1 - ky)]];
  },
  s: (k, [x0, y0, x1]) => {
    const [kx, ky = kx] = k.split('x').map(Number);
    return [[kx, 0, 0, ky], [((x0 + x1) / 2) * (1 - kx), y0 * (1 - ky)]];
  },
  l: (k, [x0, y0, x1, y1]) => {
    const [kx, ky = kx] = k.split('x').map(Number);
    const [w, h, cx, cy] = [x1 - x0, y1 - y0, (x0 + x1) / 2, (y0 + y1) / 2];
    const a = Math.hypot(kx * w, ky * h) / (ky * Math.hypot(w, h));
    const c = ((kx - a) * w) / h;
    return [[a, 0, c, ky], [cx - a * cx - c * cy, cy - ky * cy]];
  },
};
/** Item L2k17: a scale [a, b, c, d] on a point, one after another (`n` first; none is no scale), and none for none. */
const apply = (m, x, y) => [m[0] * x + m[2] * y, m[1] * x + m[3] * y];
const multiply = (m, n) => (!m ? n : !n ? m : [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3]]);
const scaleOf = (m) => (!m || (m[0] === 1 && !m[1] && !m[2] && m[3] === 1) ? undefined : m.map((v) => Math.round(v * 1e4) / 1e4 || 0));
/** Item L2k18: a glyph of a TrueType file (trueType) as its simple glyphs, a composite's components each where it puts
 *  it: [glyph, x, y, scale (none for none)], in the file's units. */
const simpleGlyphs = (tt, id, x = 0, y = 0, m = undefined) => {
  const g = tt.glyph(id);
  if (!g.components) return [[id, x, y, m]];
  return g.components.flatMap((k) => {
    if (k.byPoints) throw new Error(`glyph ${id} has a component matched by points`);
    const offset = k.scaledOffset && k.m ? apply(k.m, k.dx, k.dy) : [k.dx, k.dy];
    const [ox, oy] = m ? apply(m, ...offset) : offset;
    return simpleGlyphs(tt, k.glyph, x + ox, y + oy, scaleOf(multiply(m, k.m)));
  });
};
/** a way of PIECES as its parts: "N,," is "N" and "," */
const piecesOf = (way) => {
  const parts = [];
  for (let i = 0; i < way.length; i += 1) {
    const end = way[i] === ',' ? i + 1 : way.indexOf(',', i) < 0 ? way.length : way.indexOf(',', i);
    parts.push(way.slice(i, end));
    i = end;
  }
  return parts;
};

const check = process.argv.includes('--check');
const out = 'leve/src/segoeKerning.ts';
const engineOut = 'tools/leve/engine/fonts/segoe-kerning.txt';
const windows = join(process.env.SystemRoot ?? 'C:/Windows', 'Fonts');
const { default: createHb } = await import(pathToFileURL(join(cacheDir, 'hb/leve_hb.mjs')).href);
const hb = await HarfBuzz.load(createHb);
// (item L2k9: the font the page drew the "other" characters of the Latin blocks with, in every weight)
const dejaVuBytes = readFileSync(join(cacheDir, 'res/fonts/dejavu/DejaVuSans.ttf'));
const dejaVu = hb.open(dejaVuBytes);
const dejaVuTt = trueType(dejaVuBytes);
if (dejaVu.info.upem !== 2048) throw new Error('DejaVu Sans: not 2048 units');
// (item L2k18: the page's font for "Ỽ ỽ Ỿ ỿ", which DejaVu Sans has not, but in bold)
const freeSerif = hb.open(readFileSync(join(cacheDir, 'res/fonts/FreeSerif.ttf')));

/** Item L2k18: the free fonts (SIL OFL 1.1, no reserved font name) whose glyph of a character may be nearer Segoe UI's:
 *  Noto Sans and Inter, Google Fonts' files from the npm registry (@expo-google-fonts), checked by the registry's hash.
 *  Item L2k20: and Fira Sans (no reserved font name either), only for the step of item L2k20 (`later`).
 *  [package, version, integrity, licence file in it, later] */
/** Item L2k31: a package's `later` for the fonts tried only in item L2k31's step */
const LAST_FONTS = 'last';
const PART_PACKAGES = {
  noto: ['@expo-google-fonts/noto-sans', '0.4.2', 'sha512-zYD8G2ijWLxqmquoQgghNh/x9p0yxWwArD0oxO1oXY1qx5vOd4t0Kbhnu/Cx8RTy08OgA8RtxuULZFaXwVPnPw==', 'OFL-NotoSans.txt'],
  inter: ['@expo-google-fonts/inter', '0.4.2', 'sha512-syfiImMaDmq7cFi0of+waE2M4uSCyd16zgyWxdPOY7fN2VBmSLKEzkfbZgeOjJq61kSqPBNNtXjggiQiSD6gMQ==', 'OFL-Inter.txt'],
  fira: ['@expo-google-fonts/fira-sans', '0.4.1', 'sha512-zQVs67baYyBVEScaCGKG3MBtGe2hPNc7R3Axmj7JmWs310kOem4poL1mB+O52rwfFqiigzxV876BHFZBxoie1Q==', 'OFL-FiraSans.txt', true],
  // (item L2k26: Noto Sans Armenian and Noto Sans Georgian, as Noto Sans, no reserved font name either: Noto Sans, Inter
  // and Fira Sans have no Armenian nor Georgian)
  notoArmenian: ['@expo-google-fonts/noto-sans-armenian', '0.4.2', 'sha512-AHnwnabRI64hwenSeePxp2TICbYK6Wg56o2y5shFTLWLWzwnPXv30r4LGy6NQYk9PliXizDU9Qeyvob6e3tsgQ==', 'OFL-NotoSansArmenian.txt'],
  notoGeorgian: ['@expo-google-fonts/noto-sans-georgian', '0.4.4', 'sha512-/PsBmFiT2z8BC1UWnvwIe5C5fTGXdWUtVy6LN/gLGpR2KqUfSjVt14nN/qQD1+hMtuH9pGA2MhMBsO8ck033jA==', 'OFL-NotoSansGeorgian.txt'],
  // (item L2k31: Noto Sans Symbols and Noto Sans Symbols 2, as Noto Sans, no reserved font name either, only for item
  // L2k31's step, `later` LAST_FONTS: "ↇ ↈ", which none of the fonts above has, and "♣ ♠", nearer Segoe UI's)
  notoSymbols: ['@expo-google-fonts/noto-sans-symbols', '0.4.1', 'sha512-LlXM1nLfz0FO1UA/COHlVau8DcDsvex3uWVA/BqeT8tJt+Hk8ju5XfmoShdjiW8IP4Z3ukKp7VFh4DDmNImYKA==', 'OFL-NotoSansSymbols.txt', LAST_FONTS],
  notoSymbols2: ['@expo-google-fonts/noto-sans-symbols-2', '0.4.1', 'sha512-jFymG5s4OLlXpy9E9FQvSXpSnf43BIYcJiPXEHSw6LFNvbahkjmUWb/cj4vsX/KdUksGLTPbjB9iRuu8L3yJ8A==', 'OFL-NotoSansSymbols2.txt', LAST_FONTS],
  // (item L2k32: Noto Sans Coptic, as Noto Sans, no reserved font name either, only for item L2k31's step: the light "Ϣ"
  // and "Ϫ", whose glyphs of the fonts above stayed over 100 units from Segoe UI's box)
  notoCoptic: ['@expo-google-fonts/noto-sans-coptic', '0.4.1', 'sha512-S2beO4R1GCyNhsEMQ/A8vkl1U0EBTfrr15ihAZbjxF96frrNusKyxCzaVuxEF0+DqIhsW3y29S5o9O0jDP1/ow==', 'OFL-NotoSansCoptic.txt', LAST_FONTS],
};
/** Item L2k18: each file a part can be a glyph of besides Selawik and DejaVu Sans ("d"), by the letter before its glyph
 *  in a "place" line (as draw.ts's SEGOE_PART_FILES): [letter, Segoe UI's weight it is for, package, file in the package,
 *  file in tools/leve/engine/fonts/segoe-parts and res/fonts/segoe-parts]. */
const PART_FONTS = [
  ['n', 'regular', 'noto', '400Regular/NotoSans_400Regular.ttf', 'NotoSans-Regular.ttf'],
  ['b', 'bold', 'noto', '700Bold/NotoSans_700Bold.ttf', 'NotoSans-Bold.ttf'],
  ['l', 'light', 'noto', '300Light/NotoSans_300Light.ttf', 'NotoSans-Light.ttf'],
  ['i', 'regular', 'inter', '400Regular/Inter_400Regular.ttf', 'Inter-Regular.ttf'],
  ['j', 'bold', 'inter', '700Bold/Inter_700Bold.ttf', 'Inter-Bold.ttf'],
  ['k', 'light', 'inter', '300Light/Inter_300Light.ttf', 'Inter-Light.ttf'],
  ['f', 'regular', 'fira', '400Regular/FiraSans_400Regular.ttf', 'FiraSans-Regular.ttf'],
  ['g', 'bold', 'fira', '700Bold/FiraSans_700Bold.ttf', 'FiraSans-Bold.ttf'],
  ['h', 'light', 'fira', '300Light/FiraSans_300Light.ttf', 'FiraSans-Light.ttf'],
  // (item L2k26: only for the characters of their script, so that the others' lines stay as they were)
  ['a', 'regular', 'notoArmenian', '400Regular/NotoSansArmenian_400Regular.ttf', 'NotoSansArmenian-Regular.ttf', /^\p{sc=Armenian}$/u],
  ['c', 'bold', 'notoArmenian', '700Bold/NotoSansArmenian_700Bold.ttf', 'NotoSansArmenian-Bold.ttf', /^\p{sc=Armenian}$/u],
  ['m', 'light', 'notoArmenian', '300Light/NotoSansArmenian_300Light.ttf', 'NotoSansArmenian-Light.ttf', /^\p{sc=Armenian}$/u],
  ['o', 'regular', 'notoGeorgian', '400Regular/NotoSansGeorgian_400Regular.ttf', 'NotoSansGeorgian-Regular.ttf', /^\p{sc=Georgian}$/u],
  ['p', 'bold', 'notoGeorgian', '700Bold/NotoSansGeorgian_700Bold.ttf', 'NotoSansGeorgian-Bold.ttf', /^\p{sc=Georgian}$/u],
  ['q', 'light', 'notoGeorgian', '300Light/NotoSansGeorgian_300Light.ttf', 'NotoSansGeorgian-Light.ttf', /^\p{sc=Georgian}$/u],
  // (item L2k31: in item L2k31's step only; Noto Sans Symbols 2 has a regular only, for the three weights: "all")
  ['A', 'regular', 'notoSymbols', '400Regular/NotoSansSymbols_400Regular.ttf', 'NotoSansSymbols-Regular.ttf'],
  ['C', 'bold', 'notoSymbols', '700Bold/NotoSansSymbols_700Bold.ttf', 'NotoSansSymbols-Bold.ttf'],
  ['D', 'light', 'notoSymbols', '300Light/NotoSansSymbols_300Light.ttf', 'NotoSansSymbols-Light.ttf'],
  ['E', 'all', 'notoSymbols2', '400Regular/NotoSansSymbols2_400Regular.ttf', 'NotoSansSymbols2-Regular.ttf'],
  // (item L2k32: Noto Sans Coptic has a regular only, for the three weights, and only for the Coptic characters)
  ['O', 'all', 'notoCoptic', '400Regular/NotoSansCoptic_400Regular.ttf', 'NotoSansCoptic-Regular.ttf', /^\p{sc=Coptic}$/u],
];
const partsDir = 'tools/leve/engine/fonts/segoe-parts';
/** Item L2k30: each file of PART_FONTS for every script (Noto Sans, Inter and Fira Sans) cut apart by the script of the
 *  characters its glyphs draw, so that a text downloads only the glyphs of its own (a Greek text took the IPA's, 52 to
 *  58 KB of Noto Sans with Brotli): the Latin blocks, the ligatures and "♯" keep the file and its letter; Greek and
 *  Cyrillic, the IPA (the Latin letters outside the Latin blocks) and the rest (the signs, and the Armenian ligatures
 *  "ﬓ-ﬗ") each have a file and letters of their own: [the name in the file's, which characters, the letters in the
 *  order of PART_FONTS's first nine (n b l i j k f g h)]. */
const SCRIPT_CUTS = [
  ['GreekCyrillic', (c) => /^[\p{sc=Greek}\p{sc=Cyrillic}]$/u.test(String.fromCodePoint(c)), 'NBLIJKFGH'],
  ['IPA', (c) => !placedBefore(c) && /^\p{sc=Latin}$/u.test(String.fromCodePoint(c)), 'rstuvwxyz'],
  ['Signs', (c) => !placedBefore(c) && !/^\p{sc=Latin}$/u.test(String.fromCodePoint(c)), 'RSTUVWXYZ'],
];
const CUT_BASES = 'nblijkfgh';
/** Item L2k30: the SVG takes a glyph's points as FreeType hints them (ft.ts), and a TrueType font without instructions
 *  (Noto Sans, Inter) with its autohinter, which measures its blue zones and stems on these characters of the file's
 *  cmap (the Latin, Greek and Cyrillic letters and the sub- and superscripts of FreeType's blue strings and standard
 *  characters): each file cut by script of such a font keeps those the file of all the scripts has, so that every
 *  glyph is hinted as before (without them, 59 glyphs came out up to half a unit of 1200 dpi away in the SVG). */
const AUTOHINT_CHARACTERS =
  'THEZOCQSLUfijkdbhxzroescpqgjyuo₀₃₅₇₈₁₂ᵢⱼₕₖₗₐₑₒₓₙₛₜₘ⁰³⁵⁷ᵀᴴᴱᴼ¹²ᴸᵁᵇᵈᵏʰʲᶠⁱᵉᵒʳˢˣᶜᶻᵖʸᵍΓΒΕΖΘΟΩΔΞβθδζλξαειοπστωγημρφχψБВЕПЗОСЭШхпншезосруф';
/** Item L2k30: the letter a part of PART_FONTS's file `letter` is written with in the "place" line of `c` */
const cutLetter = (letter, c) => {
  const at = letter.length === 1 ? CUT_BASES.indexOf(letter) : -1;
  const cut = at < 0 ? undefined : SCRIPT_CUTS.find(([, test]) => test(c));
  return cut ? cut[2][at] : letter;
};
/** Item L2k25: DejaVu Sans cut to the glyphs of the "place" lines whose character the engine draws in another font
 *  than DejaVu Sans, so not where the page has the whole file (engineDrawsInDejaVu): [letter, file in segoe-parts, its
 *  licence there (DejaVu Sans's, from MuseScore's fonts)]. "d" stays for the others. */
const DEJAVU_CUT = ['e', 'DejaVuSans.ttf', 'LICENSE-DejaVu.txt'];
const dejaVuCutGlyphs = new Set();
/** Item L2k25: the characters of placedHere the engine draws with DejaVu Sans where Selawik has them not (Qt's first
 *  font with them, fonts/fallback.txt): the Latin blocks', Greek and Cyrillic; not "♯" (Bravura, or Campania by the
 *  text's script) nor the ligatures (Bravura Text). */
/** Item L2k26: the characters of the fonts whose families come before DejaVu Sans in Qt's database (by name, case apart:
 *  Bravura, Bravura Text, Campania), from res/fonts/fallback.txt as levefontprovider.cpp reads it: whatever the text's
 *  script, the engine takes such a character from one of them where its writing system is theirs ("♯" and "→"-like
 *  signs in a Latin text), and from DejaVu Sans otherwise (Armenian, Georgian, the IPA and signs they have not). */
const beforeDejaVu = (() => {
  const ranges = [];
  for (const line of readFileSync(join(cacheDir, 'res/fonts/fallback.txt'), 'utf8').split('\n')) {
    const fields = line.replace(/\r$/, '').split('\t');
    if (fields.length !== 7 || fields[1].toLowerCase() >= 'dejavu sans') continue;
    let after = 0;
    for (const token of fields[6].trim().split(/\s+/).filter(Boolean)) {
      const [a, b = '0'] = token.split('+');
      const first = after + parseInt(a, 16);
      ranges.push([first, first + parseInt(b, 16)]);
      after = first + parseInt(b, 16) + 1;
    }
  }
  return (c) => ranges.some(([a, b]) => c >= a && c <= b);
})();
const engineDrawsInDejaVu = (c) =>
  c <= 0x24f || (c >= 0x1e00 && c <= 0x1eff) || /^[\p{sc=Greek}\p{sc=Cyrillic}]$/u.test(String.fromCodePoint(c)) || (!placedBefore(c) && !beforeDejaVu(c));
/** Item L2k18: a package's files (its tarball, downloaded once into .cache/leve/deps/segoe-parts), by their path in it */
async function packageFiles(name, version, integrity) {
  const tgz = join(cacheDir, 'deps/segoe-parts', `${name.split('/').pop()}-${version}.tgz`);
  if (!existsSync(tgz)) {
    const response = await fetch(`https://registry.npmjs.org/${name}/-/${name.split('/').pop()}-${version}.tgz`);
    if (!response.ok) throw new Error(`${name}: ${response.status}`);
    mkdirSync(dirname(tgz), { recursive: true });
    writeFileSync(tgz, new Uint8Array(await response.arrayBuffer()));
  }
  const bytes = readFileSync(tgz);
  if (`sha512-${createHash('sha512').update(bytes).digest('base64')}` !== integrity) throw new Error(`${tgz}: not the registry's file`);
  // the tar: a 512-byte header per file (its name, after "package/", and its size in octal), then its bytes
  const tar = gunzipSync(bytes);
  const files = new Map();
  for (let at = 0; at + 512 <= tar.length; ) {
    const field = (from, length) => tar.subarray(at + from, at + from + length).toString('latin1').replace(/\0.*$/s, '');
    const path = field(0, 100);
    if (!path) break;
    const size = parseInt(field(124, 12).trim() || '0', 8);
    const full = (field(345, 155) ? `${field(345, 155)}/` : '') + path;
    files.set(full.replace(/^package\//, ''), tar.subarray(at + 512, at + 512 + size));
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return files;
}
const partPackages = {};
for (const [key, [name, version, integrity]] of Object.entries(PART_PACKAGES)) partPackages[key] = await packageFiles(name, version, integrity);
/** [letter, weight ("all": item L2k31's, for the three), HarfBuzz's font, file, its glyphs (trueType), only for item
 *  L2k20's step and after (true) or item L2k31's (LAST_FONTS), the characters it is for
 *  (item L2k26; none for all)] */
const partFonts = PART_FONTS.map(([letter, weight, key, path, file, only]) => {
  if (!partPackages[key].has(path)) throw new Error(`${PART_PACKAGES[key][0]}: no ${path}`);
  const bytes = new Uint8Array(partPackages[key].get(path));
  return [letter, weight, hb.open(bytes), file, trueType(bytes), PART_PACKAGES[key][4] ?? false, only];
});
/** Item L2k18: the glyphs of each file of PART_FONTS the "place" lines use, by its letter */
const partGlyphs = new Map([...PART_FONTS.map(([letter]) => letter), ...SCRIPT_CUTS.flatMap(([, , letters]) => [...letters])].map((letter) => [letter, new Set()]));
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
  const segoeTt = trueType(segoeBytes);
  const selawikTt = trueType(selawikBytes);
  // Item L2k4: the characters of Segoe UI's cmap that Selawik's has not, with a canonical decomposition, that HarfBuzz
  // shapes in Selawik as that decomposition (all Selawik's glyphs, in one cluster: the first with Selawik's own advance,
  // the marks with none), and in Segoe UI as its cmap's glyph: [character, Segoe UI's glyph, its advance, the advance
  // less Selawik's]. Not a combining mark, a space (HarfBuzz makes one Selawik has not from its space: U+2000 is U+2002
  // and that an en space) nor a default ignorable (HarfBuzz hides it, and the engine never takes it from another font).
  // Item L2k6: and the characters both cmaps have, which both shape alone as that glyph, with another advance in Selawik
  // ([character, Segoe UI's glyph, its advance, the advance less Selawik's], in `differ` too).
  const composed = [];
  const notComposed = [];
  const differ = new Set();
  for (const [c, segoeGlyph] of [...segoeTt.map].sort((a, b) => a[0] - b[0])) {
    const t = String.fromCodePoint(c);
    if (c < 0x20 || c > 0xffff || /[\p{M}\p{Z}\p{Default_Ignorable_Code_Point}]/u.test(t)) continue;
    if (selawikTt.map.has(c)) {
      const a = segoe.shape(t);
      const b = selawik.shape(t);
      if (a.length !== 1 || a[0].id !== segoeGlyph || b.length !== 1 || b[0].id !== selawikTt.map.get(c) || !b[0].advance || a[0].advance === b[0].advance) continue;
      const advance = freeTypeAdvance(segoeTt, segoeGlyph);
      if (advance !== a[0].advance) throw new Error(`${weight}: U+${c.toString(16)}: HarfBuzz's advance ${a[0].advance}, FreeType's ${advance}`);
      composed.push([t, segoeGlyph, advance, advance - b[0].advance]);
      differ.add(t);
      continue;
    }
    if (t.normalize('NFD') === t) continue;
    const a = segoe.shape(t);
    const b = selawik.shape(t);
    const marks = b.slice(1);
    if (
      a.length !== 1 ||
      a[0].id !== segoeGlyph ||
      !b.length ||
      !b.every((g) => g.id && g.cluster === 0) ||
      b[0].advance !== selawik.advances([b[0].id])[0] ||
      !marks.every((g) => g.advance === 0) ||
      !selawik.advances(marks.map((g) => g.id)).every((w) => w === 0)
    ) {
      if (b.length && b.every((g) => g.id)) notComposed.push(t);
      continue;
    }
    const advance = freeTypeAdvance(segoeTt, segoeGlyph);
    if (advance !== a[0].advance) throw new Error(`${weight}: U+${c.toString(16)}: HarfBuzz's advance ${a[0].advance}, FreeType's ${advance}`);
    composed.push([t, segoeGlyph, advance, advance - b[0].advance]);
  }
  if (notComposed.length) throw new Error(`${weight}: composed otherwise: ${notComposed.map((t) => `U+${t.codePointAt(0).toString(16)}`).join(' ')}`);
  const deltas = new Map(composed.filter(([, , , d]) => d).map(([t, , , d]) => [t, d]));
  // Item L2k5: the characters of U+0020 to U+024F and U+1E00 to U+1EFF in Segoe UI's cmap that Selawik's has not and
  // HarfBuzz does not compose in Selawik (it lacks a glyph of the decomposition, or there is none), which Segoe UI
  // shapes alone as its cmap's glyph: [character, Segoe UI's glyph, its advance]. Not a combining mark, a space nor a
  // default ignorable, as above.
  // Item L2k8: and so the rest of the BMP, in the scripts HarfBuzz shapes with its default shaper and the desktop takes
  // from Segoe UI (latinScript, Greek, Cyrillic, Armenian, Georgian, the signs of Common: SIMPLE_SCRIPTS, whose writing
  // systems Segoe UI's OS/2 has), left to right (not in RTL_BLOCKS). A character there that does not meet what the
  // engine's numbers need (Segoe UI's glyph alone, FreeType's advance, its ink as parts) is left out, and said.
  if (![7, 9, 10, 26].every((b) => segoeTt.unicodeRanges[b >> 5] & (1 << (b & 31)))) throw new Error(`${weight}: Segoe UI's OS/2 has not Greek, Cyrillic, Armenian and Georgian`);
  const others = [];
  const leftOut = new Map();
  for (const [c, segoeGlyph] of [...segoeTt.map].sort((a, b) => a[0] - b[0])) {
    const t = String.fromCodePoint(c);
    const latin = c <= 0x24f || (c >= 0x1e00 && c <= 0x1eff);
    if (c < 0x20 || c > 0xffff || selawikTt.map.has(c) || composed.some(([x]) => x === t)) continue;
    if (/[\p{M}\p{Z}\p{Default_Ignorable_Code_Point}]/u.test(t)) continue;
    if (!latin && (RTL_BLOCKS.some(([a, z]) => c >= a && c <= z) || !SIMPLE_SCRIPTS.test(t))) continue;
    const b = selawik.shape(t);
    if (b.length && b.every((g) => g.id)) throw new Error(`${weight}: U+${c.toString(16)}: Selawik composes it otherwise`);
    const why = (reason) => {
      if (latin) throw new Error(`${weight}: U+${c.toString(16)}: ${reason}`);
      leftOut.set(reason, [...(leftOut.get(reason) ?? []), t]);
    };
    const a = segoe.shape(t);
    if (a.length !== 1 || a[0].id !== segoeGlyph) {
      why(`not Segoe UI's glyph alone`);
      continue;
    }
    let advance;
    try {
      advance = freeTypeAdvance(segoeTt, segoeGlyph);
      inkParts(segoeTt, segoeGlyph);
    } catch (e) {
      why(e.message.replace(/^glyph \d+: /, '').replace(/ \d.*$/, ''));
      continue;
    }
    if (advance !== a[0].advance) {
      why(`HarfBuzz's advance is not FreeType's`);
      continue;
    }
    others.push([t, segoeGlyph, advance]);
  }
  if (leftOut.size) console.log(`${weight}: left out: ${[...leftOut].map(([reason, chars]) => `${reason} (${chars.length}: ${chars.join('')})`).join('; ')}`);
  const otherAdvance = new Map(others.map(([t, , advance]) => [t, advance]));
  // The characters both have (as glyphs, a decomposed one too) with the same advance, and (item L2k4) the ones Selawik
  // composes, its advance moved to Segoe UI's.
  const chars = [];
  for (let c = 0x20; c <= 0x24f; c += 1) {
    const t = String.fromCodePoint(c);
    const a = segoe.shape(t);
    const b = selawik.shape(t);
    if (a.length && b.length && a.every((g) => g.id) && b.every((g) => g.id) && total(segoe, t) === total(selawik, t)) chars.push(t);
  }
  for (const [t] of composed) if (!chars.includes(t)) chars.push(t);
  // (item L2k8: and those of the rest of the BMP, in the same scripts as the "other" characters, for the engine's table:
  // Segoe UI kerns "’ѕ" and "“Α" in bold, the first Selawik's)
  const beyond = new Set();
  for (const c of [...selawikTt.map.keys()].sort((a, b) => a - b)) {
    const t = String.fromCodePoint(c);
    if (c <= 0x24f || c > 0xffff || chars.includes(t) || /[\p{M}\p{Z}\p{Default_Ignorable_Code_Point}]/u.test(t)) continue;
    if (RTL_BLOCKS.some(([a, z]) => c >= a && c <= z) || !SIMPLE_SCRIPTS.test(t) || !segoeTt.map.has(c)) continue;
    const a = segoe.shape(t);
    const b = selawik.shape(t);
    if (a.length === 1 && b.length === 1 && a[0].id && b[0].id && a[0].advance === b[0].advance) {
      chars.push(t);
      beyond.add(t);
    }
  }
  // (item L2k5: and the ones drawn in another font, for the engine's table)
  for (const [t] of others) chars.push(t);
  const alone = new Map(chars.map((c) => [c, total(segoe, c)]));
  const kern = new Map();
  // (item L2k8: with some 3500 characters, each pair shaped in a font opened again now and then, as HbFont keeps every
  // text it shaped; and a pair with a character drawn in another font that Segoe UI shapes in other glyphs than the two
  // alone, as the tone letters "˥˧", leaves that character out: the engine measures it as one glyph)
  const ids = new Map(chars.map((c) => [c, segoe.shape(c).map((g) => g.id).join()]));
  const substituted = new Set();
  let pairFont = hb.open(segoeBytes);
  let shaped = 0;
  for (const x of chars) {
    if (!otherAdvance.has(x) && total(selawik, x) + (deltas.get(x) ?? 0) !== alone.get(x)) throw new Error(`${weight}: ${x} is not Segoe UI's advance`);
    for (const y of chars) {
      if (!otherAdvance.has(x) && !otherAdvance.has(y) && total(selawik, x + y) !== total(selawik, x) + total(selawik, y)) throw new Error(`${weight}: Selawik kerns ${x}${y}`);
      const glyphs = pairFont.shape(x + y);
      const k = glyphs.reduce((sum, g) => sum + g.advance, 0) - alone.get(x) - alone.get(y);
      if (k) kern.set(x + y, k);
      if ((otherAdvance.has(x) || otherAdvance.has(y)) && glyphs.map((g) => g.id).join() !== `${ids.get(x)},${ids.get(y)}`) {
        for (const c of [x, y]) if (otherAdvance.has(c)) substituted.add(c);
      }
      if ((shaped += 1) % 200000 === 0) {
        pairFont.close();
        pairFont = hb.open(segoeBytes);
      }
    }
  }
  pairFont.close();
  for (const c of substituted) {
    const code = c.codePointAt(0);
    if (code <= 0x24f || (code >= 0x1e00 && code <= 0x1eff)) throw new Error(`${weight}: Segoe UI substitutes U+${code.toString(16)} in a pair`);
    others.splice(others.findIndex(([t]) => t === c), 1);
    otherAdvance.delete(c);
    chars.splice(chars.indexOf(c), 1);
  }
  for (const pair of [...kern.keys()]) if (substituted.has(pair[0]) || substituted.has(pair[1])) kern.delete(pair);
  if (substituted.size) console.log(`${weight}: left out: Segoe UI substitutes them in a pair (${substituted.size}: ${[...substituted].join('')})`);
  // (item L2k8: the page kerns a character drawn in another font with the one before it too, the last of the piece
  // before with its piece's first: textPieces's `next`)
  // Each character's pen position: Segoe UI's, and Selawik's plus the table (and the composed characters' advance).
  // Item L2k5: a character drawn in another font is shaped in Selawik as a placeholder it has, and is at Segoe UI's
  // advance, as the engine's glyph of its own (HarfBuzz shapes nothing else with it, and Selawik kerns nothing).
  const PLACEHOLDER = 'x';
  const placeholderAdvance = total(selawik, PLACEHOLDER);
  const pens = (font, text, table) => {
    const at = [];
    let pen = 0;
    const shaped = table ? [...text].map((c) => (otherAdvance.has(c) ? PLACEHOLDER : c)).join('') : text;
    for (const g of font.shape(shaped)) {
      at[g.cluster] ??= pen;
      pen += g.advance;
    }
    let add = 0;
    const result = [];
    for (let i = 0; i < text.length; i += 1) {
      result.push((at[i] ?? 0) + add);
      if (table) add += (deltas.get(text[i]) ?? 0) + (otherAdvance.has(text[i]) ? otherAdvance.get(text[i]) - placeholderAdvance : 0);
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
  const classesOf = (pairs) => {
    const lefts = [...new Set([...pairs.keys()].map((p) => p[0]))];
    const rights = [...new Set([...pairs.keys()].map((p) => p[1]))];
    const group = (items, key) => {
      const groups = new Map();
      for (const item of items) {
        const k = key(item);
        groups.set(k, (groups.get(k) ?? '') + item);
      }
      return [...groups.values()];
    };
    const rightClasses = group(rights, (b) => lefts.map((a) => pairs.get(a + b) ?? 0).join(','));
    const leftClasses = group(lefts, (a) => rightClasses.map((r) => pairs.get(a + r[0]) ?? 0).join(','));
    const rows = leftClasses.map((l) =>
      rightClasses
        .map((r, j) => [j, pairs.get(l[0] + r[0]) ?? 0])
        .filter(([, v]) => v)
        .map(([j, v]) => `${j.toString(36)}:${v}`)
        .join(','),
    );
    return { leftClasses, rightClasses, rows };
  };
  // segoeKerning.ts (the SVG images' texts, drawn in Selawik) without the pairs of the characters drawn in another font
  // (item L2k5), which only the engine's table has.
  // (item L2k6: nor those of the characters Selawik has with another advance, which an SVG image measures in Selawik)
  // (item L2k8: nor those of the characters past U+024F added for the engine's table, `beyond`, as before them)
  const outOfSvg = (t) => otherAdvance.has(t) || differ.has(t) || beyond.has(t);
  const svgKern = new Map([...kern].filter(([pair]) => !outOfSvg(pair[0]) && !outOfSvg(pair[1])));
  const svgClasses = classesOf(svgKern);
  tables[weight] = { lefts: svgClasses.leftClasses, rights: svgClasses.rightClasses, rows: svgClasses.rows.join(';') };
  const { leftClasses, rightClasses, rows } = classesOf(kern);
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
  console.log(
    `${weight}: ${chars.length} characters, ${kern.size} pairs (${ascii} ASCII), ${leftClasses.length} by ${rightClasses.length} classes; ` +
      `${svgKern.size} for the SVG images, ${svgClasses.leftClasses.length} by ${svgClasses.rightClasses.length}`,
  );

  // Item L2k3: Segoe UI's ink for each character of Selawik's cmap (the engine measures the others in another font)
  // that both shape alone as their own glyph with an advance; a line only where Selawik's box is not already Segoe
  // UI's at every size (both simple glyphs with the same box).
  /** A glyph's parts (inkParts), checked in font units against HarfBuzz's outline of it (every point, the components
   *  placed). */
  const checkedParts = (c, segoeGlyph) => {
    const parts = inkParts(segoeTt, segoeGlyph);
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
    return parts;
  };
  const inks = [];
  const bySelawikGlyph = new Map();
  let same = 0;
  for (const [c, selawikGlyph] of [...selawikTt.map].sort((a, b) => a[0] - b[0])) {
    const t = String.fromCodePoint(c);
    const segoeGlyph = segoeTt.map.get(c);
    const a = selawik.shape(t);
    const b = segoe.shape(t);
    // (item L2k6: not a character with another advance, whose "char" line has its ink)
    if (differ.has(t) || segoeGlyph === undefined || a.length !== 1 || a[0].id !== selawikGlyph || !a[0].advance || b.length !== 1 || b[0].id !== segoeGlyph) continue;
    const parts = checkedParts(c, segoeGlyph);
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
  // Item L2k4: the composed characters' ink, Segoe UI's glyph's.
  const glyphs = composed.map(([t, segoeGlyph, advance, delta]) => [t.codePointAt(0), segoeGlyph, checkedParts(t.codePointAt(0), segoeGlyph), advance, delta]);
  // Each box at every size from 1 to 1000 pixels, as the engine scales the table, against FreeType's from Segoe UI's
  // points, in 1/64 pixel; and the characters left out, Selawik's own box against Segoe UI's.
  // (item L2k5: and the characters drawn in another font, Segoe UI's glyph's)
  const otherGlyphs = others.map(([t, segoeGlyph, advance]) => [t.codePointAt(0), segoeGlyph, checkedParts(t.codePointAt(0), segoeGlyph), advance]);
  const kept = new Set(inks.map(([c]) => c));
  for (let px = 1; px <= 1000; px += 1) {
    const scale = divFix(px * 64, segoeTt.upem);
    for (const [c, segoeGlyph, parts] of [...inks, ...glyphs, ...otherGlyphs]) {
      if (tableBox(parts, scale).join() !== freeTypeBox(segoeTt, segoeGlyph, scale).join()) throw new Error(`${weight}: U+${c.toString(16)} at ${px} pixels`);
    }
    for (const [selawikGlyph, c] of bySelawikGlyph) {
      if (!kept.has(c) && freeTypeBox(selawikTt, selawikGlyph, scale).join() !== freeTypeBox(segoeTt, segoeTt.map.get(c), scale).join()) throw new Error(`${weight}: U+${c.toString(16)} left out at ${px} pixels`);
    }
  }
  const partsText = (parts) => parts.map((q) => `${q === parts[0] ? '' : ' ;'} ${q.slice(0, 4).join(' ')}${q[4] || q[5] ? ` ${q[4]} ${q[5]}` : ''}`).join('');
  engineText += inks.map(([c, , parts]) => `box ${c.toString(16)}${partsText(parts)}\n`).join('');
  console.log(`${weight}: Segoe UI's ink for ${inks.length} characters (${inks.filter(([, , p]) => p.length > 1).length} composites; ${same} with Selawik's box)`);
  // Item L2k4: a line per composed character ("char", its code, Segoe UI's advance and that less Selawik's, then after
  // ":" its ink as a "box" line has it).
  engineText += glyphs.map(([c, , parts, advance, delta]) => `char ${c.toString(16)} ${advance} ${delta} :${partsText(parts)}\n`).join('');
  // Item L2k7: where the page draws each part of Selawik's drawing of these characters (each glyph HarfBuzz shapes,
  // a composite one as its components: "ố" is Selawik's "ô", its "o" and circumflex, and the acute), so each is where
  // Segoe UI's glyph has that ink (placeParts): a "place" line per character with a part moved (its code, the glyphs
  // HarfBuzz shapes it in, then after ":" each part's glyph and where it is drawn from the character's start, in units
  // of 2048). A letter's base stays where Selawik's own letter is, moved only by Segoe UI's first component's offset
  // ("ǎ": Segoe UI's "a" 8 to the left).
  const distances = [];
  const placeLines = [];
  for (const [c, segoeGlyph] of glyphs) {
    const t = String.fromCodePoint(c);
    const shaped = selawik.shape(t);
    const parts = [];
    const add = (id, x, y) => {
      const g = selawikTt.glyph(id);
      if (!g.components) return void parts.push([id, x, y]);
      if (g.transformed) throw new Error(`${weight}: U+${c.toString(16)}: Selawik's glyph ${id} has a component transformed`);
      for (const k of g.components) add(k.glyph, x + k.dx, y + k.dy);
    };
    let pen = 0;
    for (const g of shaped) {
      add(g.id, pen + g.dx, g.dy);
      pen += g.advance;
    }
    const drawn = parts.map(([id, x, y]) => outlineSegments(selawik, id, x, y));
    const target = outlineSegments(segoe, segoeGlyph, 0, 0);
    const own = segoeTt.glyph(segoeGlyph);
    const fixed = /\p{L}/u.test(t) ? (own.components ? [own.components[0].dx, own.components[0].dy] : [0, 0]) : null;
    const moves = placeParts(target, drawn, fixed);
    // how far the drawing's box is from Segoe UI's glyph's, before and after
    const box = segmentsBox(target);
    const far = (segments) => Math.round(Math.max(...segmentsBox(segments).map((v, k) => Math.abs(v - box[k]))));
    distances.push([far(drawn.flat()), far(drawn.flatMap((s, i) => s.map(([x1, y1, x2, y2]) => [x1 + moves[i][0], y1 + moves[i][1], x2 + moves[i][0], y2 + moves[i][1]])))]);
    if (moves.every(([dx, dy]) => !dx && !dy)) continue;
    const placed = parts.map(([id, x, y], i) => ` ${id} ${x + moves[i][0]} ${y + moves[i][1]}`).join(' ;');
    placeLines.push(`place ${c.toString(16)} ${shaped.map((g) => g.id).join(' ')} :${placed}\n`);
  }
  engineText += placeLines.join('');
  const within = (k, n) => distances.filter((d) => d[k] <= n).length;
  console.log(
    `${weight}: ${placeLines.length} of them drawn moved; the drawing's box against Segoe UI's (units of 2048) within 10, 40 and 100: ` +
      `${within(0, 10)}, ${within(0, 40)}, ${within(0, 100)} -> ${within(1, 10)}, ${within(1, 40)}, ${within(1, 100)}; ` +
      `the farthest ${Math.max(...distances.map((d) => d[0]))} -> ${Math.max(...distances.map((d) => d[1]))}`,
  );
  console.log(
    `${weight}: ${glyphs.length} characters Selawik composes (${glyphs.filter(([c]) => c <= 0x24f).length} to U+024F), ` +
      `${deltas.size} with another advance: ${[...deltas].map(([t, d]) => `${t} ${d}`).join(', ')}; ` +
      `${differ.size} Selawik has with another advance (${[...differ].join(' ') || 'none'}; ` +
      `${[...kern.keys()].filter((pair) => differ.has(pair[0]) || differ.has(pair[1])).length} pairs with them, in the engine's table only)`,
  );
  // Item L2k5: a line per character drawn in another font ("other", its code and Segoe UI's advance, then after ":" its
  // ink as a "box" line has it).
  engineText += otherGlyphs.map(([c, , parts, advance]) => `other ${c.toString(16)} ${advance} :${partsText(parts)}\n`).join('');
  // Item L2k9: those of U+0020 to U+024F and U+1E00 to U+1EFF that Selawik's glyphs can draw (their base and marks,
  // MARKS_AS, or DRAWN_AS and the digraphs) drawn so, each part placed where Segoe UI's glyph has that ink (placeParts,
  // `wide`; a letter's base fixed as in item L2k7), where that drawing has more of Segoe UI's ink (overlap) than the
  // other font's glyph the page drew it with (DejaVu Sans: Qt's first font with them, fonts/fallback.txt): a "place" line
  // as item L2k7's, with the glyphs HarfBuzz shapes the character in in Selawik (its .notdef), read by the page only.
  const otherPlaces = [];
  const placedOther = new Set();
  const otherDistances = [];
  const withDejaVu = [];
  const otherLater = [];
  for (const [c, segoeGlyph] of otherGlyphs) {
    const t = String.fromCodePoint(c);
    if (!placedHere(c, weight)) continue;
    const decomposed = [...t.normalize('NFD')];
    const letters = decomposed.length > 1 ? decomposed[0] : (DRAWN_AS[t] ?? (DIGRAPHS.test(t) || LIGATURES.test(t) ? t.normalize('NFKD') : null));
    // (not where Selawik has not the base: "Ǯ", "ẛ"; item L2k15: PIECES's)
    const pieces = !letters && PIECES[t];
    if (!pieces && (!letters || ![...letters].every((x) => selawikTt.map.has(x.codePointAt(0))))) continue;
    // (item L2k14: a mark of DEJAVU_MARKS as itself, drawn by DejaVu Sans)
    const marks = decomposed
      .slice(1)
      .map((m) => (selawikTt.map.has(m.codePointAt(0)) ? m : (MARKS_AS[m.codePointAt(0)] ?? (DEJAVU_MARKS.has(m.codePointAt(0)) ? m : undefined))));
    if (!pieces && marks.some((m) => !m)) continue;
    const inDejaVu = (m) => DEJAVU_MARKS.has(m.codePointAt(0));
    const shapedIn = (font, text) => {
      const shaped = font.shape(text);
      if (!shaped.length || !shaped.every((g) => g.id)) throw new Error(`${weight}: U+${c.toString(16)}: ${font === dejaVu ? 'DejaVu Sans' : 'Selawik'} has not ${text}`);
      return shaped;
    };
    /** a text's glyphs in Selawik (item L2k14: or DejaVu Sans) as simple glyphs: [glyph, x, y, font, m] (item L2k17:
     *  `m`, a component's scale as [a, b, c, d], Selawik's "/" a mirrored "\"; none for no scale) */
    const simple = (text, font = selawik, tt = selawikTt) => {
      const parts = [];
      const add = (id, x, y, m) => {
        const g = tt.glyph(id);
        if (!g.components) return void parts.push([id, x, y, font, m]);
        for (const k of g.components) {
          if (k.byPoints) throw new Error(`${weight}: U+${c.toString(16)}: glyph ${id} has a component matched by points`);
          const offset = k.scaledOffset && k.m ? apply(k.m, k.dx, k.dy) : [k.dx, k.dy];
          const [ox, oy] = m ? apply(m, ...offset) : offset;
          add(k.glyph, x + ox, y + oy, scaleOf(multiply(m, k.m)));
        }
      };
      let pen = 0;
      for (const g of shapedIn(font, text)) {
        add(g.id, pen + g.dx, g.dy);
        pen += g.advance;
      }
      return parts;
    };
    const target = outlineSegments(segoe, segoeGlyph, 0, 0);
    const own = segoeTt.glyph(segoeGlyph);
    const dejaVuGlyphs = dejaVu.shape(t);
    // (item L2k26: a new character without Segoe UI's ink, or one DejaVu Sans has not, goes on to the whole loop)
    if (!placedBefore(c) && (!target.length || dejaVuGlyphs.length !== 1 || !dejaVuGlyphs[0].id)) continue;
    if (dejaVuGlyphs.length !== 1 || !dejaVuGlyphs[0].id) throw new Error(`${weight}: U+${c.toString(16)}: DejaVu Sans has it not`);
    const before = outlineSegments(dejaVu, dejaVuGlyphs[0].id, 0, 0);
    const box = segmentsBox(target);
    const far = (segments) => Math.round(Math.max(...segmentsBox(segments).map((v, k) => Math.abs(v - box[k]))));
    /** Item L2k16: a part of another free font of the weight ("noto:̉", PART_OTHER: PART_FONTS's file of the weight) as
     *  its simple glyphs, their places in units of 2048 (a glyph's own scale `m` without the file's em, as the "place"
     *  line has it; segments adds it) */
    const otherSimple = (family, text) => {
      if (family === 'dejavu') return simple(text, dejaVu, dejaVuTt);
      const [, , font, , tt] = partFonts.find((f, i) => f[1] === weight && PART_FONTS[i][2] === family);
      const k = 2048 / font.info.upem;
      let pen = 0;
      return shapedIn(font, text).flatMap((g) => {
        const glyphs = simpleGlyphs(tt, g.id, pen + g.dx, g.dy).map(([id, x, y, m]) => [id, Math.round(x * k), Math.round(y * k), font, m]);
        pen += g.advance;
        return glyphs;
      });
    };
    /** a part's outline in units of 2048 (item L2k16: also of a file with another em) */
    const segments = (font, id, x, y, m) => outlineSegments(font, id, x, y, font.info.upem === 2048 ? m : multiply(m, [2048 / font.info.upem, 0, 0, 2048 / font.info.upem]));
    /** Item L2k17: a part of PIECES's ways as simple glyphs, turned, mirrored or scaled ("e@r": PIECE_TRANSFORMS) */
    const piece = (p) => {
      const other = PART_OTHER.exec(p);
      const glyphsOf = (text) => (other ? otherSimple(other[1], text.slice(other[0].length)) : simple(text));
      const at = p.lastIndexOf('@');
      if (at < 1) return glyphsOf(p);
      const glyphs = glyphsOf(p.slice(0, at));
      const [m, about] = PIECE_TRANSFORMS[p[at + 1]](p.slice(at + 2), segmentsBox(glyphs.flatMap(([id, x, y, font, n]) => segments(font, id, x, y, n))));
      const [e, f] = about.map(Math.round);
      return glyphs.map(([id, x, y, font, n]) => {
        const [px, py] = apply(m, x, y);
        return [id, Math.round(px + e), Math.round(py + f), font, scaleOf(multiply(m, n))];
      });
    };
    /** a drawing's parts (each a group of simple glyphs, moved as one) placed: [the groups, their moves, the segments]
     *  (item L2k22: placed where `against` has the ink, Segoe UI's glyph or some of its components) */
    const place = (groups, fixed, against = target) => {
      const drawn = groups.map((g) => g.flatMap(([id, x, y, font, m]) => segments(font, id, x, y, m)));
      const moves = placeParts(against, drawn, fixed, true);
      return [groups, moves, drawn.flatMap((s, i) => s.map(([x1, y1, x2, y2]) => [x1 + moves[i][0], y1 + moves[i][1], x2 + moves[i][0], y2 + moves[i][1]]))];
    };
    // (item L2k19: where the choice is nearer than DejaVu Sans's glyph and still over 40 units from Segoe UI's box,
    // PIECES_LATER's ways, kept as item L2k21's: the one with most of Segoe UI's ink of the nearest, only if nearer by a
    // step, within 40 or within 100. Item L2k22: a character with marks or drawn as letters too (`fixed`, its base's
    // place as below); a way after "=" has its first part fixed so and the others placed where Segoe UI's glyph's
    // components after the first are, its marks)
    const bucket = (s) => (far(s) <= 40 ? 0 : far(s) <= 100 ? 1 : 2);
    const nearer = (current, fixed) => {
      if (!PIECES_LATER[t] || !current[0] || overlap(target, current[2]) <= overlap(target, before) || bucket(current[2]) === 0) return null;
      const marksOf = () => {
        if (!fixed || !own.components || own.components.length < 2) throw new Error(`${weight}: U+${c.toString(16)}: "=" with no marks in Segoe UI's glyph`);
        return own.components.slice(1).flatMap((k) => outlineSegments(segoe, k.glyph, k.dx, k.dy));
      };
      const later = PIECES_LATER[t]
        .split(' ')
        .map((way) => (way[0] === '=' ? place(piecesOf(way.slice(1)).map(piece), fixed, marksOf()) : place(piecesOf(way).map(piece), fixed)))
        .filter((w) => far(w[2]) <= far(before) && overlap(target, w[2]) > overlap(target, before))
        .reduce((a, w) => (!a || bucket(w[2]) < bucket(a[2]) || (bucket(w[2]) === bucket(a[2]) && overlap(target, w[2]) > overlap(target, a[2])) ? w : a), null);
      if (!later || bucket(later[2]) >= bucket(current[2])) return null;
      otherLater.push(t);
      return later;
    };
    let groups, moves, placed;
    if (pieces) {
      // (item L2k15: of PIECES's ways, each part placed with none fixed, those whose box is not farther from Segoe UI's
      // than DejaVu Sans's glyph's, the one with most of Segoe UI's ink)
      const ways = pieces
        .split(' ')
        .map((way) => place(piecesOf(way).map(piece), null))
        .filter((w) => far(w[2]) <= far(before));
      [groups, moves, placed] = ways.reduce((a, w) => (!a || overlap(target, w[2]) > overlap(target, a[2]) ? w : a), null) ?? [null, null, before];
      // (where it is not the choice, the character goes on as before)
      [groups, moves, placed] = nearer([groups, moves, placed], null) ?? [groups, moves, placed];
    } else {
      // the base (its glyphs moved as one), then each mark's glyphs, each a part
      const base = simple(letters);
      const fixed = decomposed.length > 1 && /\p{L}/u.test(t) ? (own.components ? [own.components[0].dx, own.components[0].dy] : [0, 0]) : null;
      [groups, moves, placed] = place([base, ...marks.flatMap((m) => (inDejaVu(m) ? [simple(m, dejaVu, dejaVuTt)] : [...m].map((x) => simple(x))))], fixed);
      // (item L2k11: a ligature also with its letters each placed on its own, the one with more of Segoe UI's ink: Segoe
      // UI Light's "ﬃ" is 1324 units wide, Selawik's "ffi" 1550, and as one it went 570 units to the left)
      // and the letters at one height, that of one of them, the one with most: the PDF's text starts at the part nearest
      // the baseline (pdf.ts's segoeTextParts), and the light "ﬃ"'s first "f", 40 units up, took it to the second, a
      // space before it in Poppler's pdftotext)
      if (LIGATURES.test(t)) {
        const [apartGroups, apartMoves] = place([...letters].map((x) => simple(x)), null);
        const drawn = apartGroups.map((g) => g.flatMap(([id, x, y, font, m]) => segments(font, id, x, y, m)));
        for (const dy of new Set(apartMoves.map((m) => m[1]))) {
          const level = apartMoves.map(([dx]) => [dx, dy]);
          const segs = drawn.flatMap((s, i) => s.map(([x1, y1, x2, y2]) => [x1 + level[i][0], y1 + dy, x2 + level[i][0], y2 + dy]));
          if (overlap(target, segs) > overlap(target, placed)) [groups, moves, placed] = [apartGroups, level, segs];
        }
      }
      [groups, moves, placed] = nearer([groups, moves, placed], fixed) ?? [groups, moves, placed];
    }
    const better = !!groups && overlap(target, placed) > overlap(target, before);
    otherDistances.push([far(before), better ? far(placed) : far(before)]);
    if (!better) continue;
    // (item L2k17: a part with a scale, its [a, b, c, d] after its place)
    // (item L2k16: a part of PART_FONTS's file with its letter, its glyph kept in the cut file; item L2k30: the letter
    // of the file cut to the character's script)
    const letterOf = (font, id) => {
      if (font === dejaVu) return 'd';
      const f = partFonts.find((q) => q[2] === font);
      if (!f) return '';
      const letter = cutLetter(f[0], c);
      partGlyphs.get(letter).add(id);
      return letter;
    };
    const parts = groups.flatMap((g, i) => g.map(([id, x, y, font, m]) => ` ${letterOf(font, id)}${id} ${x + moves[i][0]} ${y + moves[i][1]}${m ? ` ${m.join(' ')}` : ''}`));
    if (groups.some((g) => g.some((p) => p[3] === dejaVu))) withDejaVu.push(t);
    const alone = selawik.shape(t);
    if (alone.length !== 1 || alone[0].id) throw new Error(`${weight}: U+${c.toString(16)}: Selawik shapes it not as its .notdef`);
    otherPlaces.push(`place ${c.toString(16)} ${alone[0].id} :${parts.join(' ;')}\n`);
    placedOther.add(c);
  }
  engineText += otherPlaces.join('');
  // Item L2k18: those of the same blocks still drawn whole in another font (no piece of Selawik draws them, or not
  // nearer), drawn with one glyph of DejaVu Sans or of PART_FONTS's of the weight, moved where Segoe UI's glyph has its
  // ink (placeParts, `wide`), where that glyph has more of Segoe UI's ink (overlap) than the page's drawing of the
  // character and its box is not farther from Segoe UI's: the one with most. The page's drawing is DejaVu Sans's glyph,
  // else FreeSerif's ("Ỽ ỽ Ỿ ỿ", the engine's next font with them), and in bold Selawik's .notdef (FreeSerif's bold
  // has them not). A part of PART_FONTS's file is written with its letter before its glyph ("n899"), in units of 2048
  // whatever the file's em.
  const wholePlaces = [];
  const wholeDistances = [];
  const wholeBy = new Map();
  const wholeLater = [];
  const wholePieces = [];
  const wholeWider = [];
  const wholeBoxed = [];
  for (const [c, segoeGlyph] of otherGlyphs) {
    if (!placedHere(c, weight) || placedOther.has(c)) continue;
    const t = String.fromCodePoint(c);
    const alone = selawik.shape(t);
    if (alone.length !== 1 || alone[0].id) throw new Error(`${weight}: U+${c.toString(16)}: Selawik shapes it not as its .notdef`);
    const target = outlineSegments(segoe, segoeGlyph, 0, 0);
    // (item L2k26: not a new character without Segoe UI's ink, a space or a mark the engine draws with no ink)
    if (!target.length && !placedBefore(c)) continue;
    const box = segmentsBox(target);
    const far = (segments) => Math.round(Math.max(...segmentsBox(segments).map((v, k) => Math.abs(v - box[k]))));
    const glyphOf = (font) => {
      const shaped = font.shape(t);
      return shaped.length === 1 ? shaped[0].id : 0;
    };
    const segmentsOf = (font, id) => outlineSegments(font, id, 0, 0, font.info.upem === 2048 ? undefined : [2048 / font.info.upem, 0, 0, 2048 / font.info.upem]);
    const pageFont = glyphOf(dejaVu) ? dejaVu : weight !== 'bold' && glyphOf(freeSerif) ? freeSerif : null;
    const before = pageFont ? segmentsOf(pageFont, glyphOf(pageFont)) : outlineSegments(selawik, 0, 0, 0);
    const [farBefore, overlapBefore] = [far(before), overlap(target, before)];
    /** a drawing of the font's glyph (`groups`, each a group of its simple glyphs [glyph, x, y, scale] in the file's
     *  units, moved as one), each point first at (sx x, sy y) (item L2k20's `scale`, [sx, 0, 0, sy]; none for none):
     *  its groups placed where Segoe UI has the ink, and its parts as they are written, in units of 2048 */
    // (item L2k24: each drawing made once: the first loop's are made again in item L2k20's)
    const drawings = new Map();
    // (item L2k31: `boxed`, its one group moved so that its box's middle is that of Segoe UI's box, not by its ink)
    const drawing = (letter, font, groups, scale, boxed = false) => {
      const key = `${letter} ${JSON.stringify(groups)} ${scale} ${boxed}`;
      if (!drawings.has(key)) drawings.set(key, newDrawing(letter, font, groups, scale, boxed));
      return drawings.get(key);
    };
    const newDrawing = (letter, font, groups, scale, boxed) => {
      const k = 2048 / font.info.upem;
      const s = multiply([k, 0, 0, k], scale);
      const drawn = groups.map((group) => group.flatMap(([g, x, y, m]) => outlineSegments(font, g, ...apply(s, x, y), multiply(s, m))));
      const middle = (b) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
      const moves = boxed ? [middle(box).map((v, i) => Math.round(v - middle(segmentsBox(drawn[0]))[i]))] : placeParts(target, drawn, null, true);
      const placed = drawn.flatMap((segments, i) => segments.map(([x1, y1, x2, y2]) => [x1 + moves[i][0], y1 + moves[i][1], x2 + moves[i][0], y2 + moves[i][1]]));
      const parts = groups.flatMap((group, i) =>
        group.map(([g, x, y, m]) => {
          const [px, py] = apply(s, x, y);
          return [g, Math.round(px + moves[i][0]), Math.round(py + moves[i][1]), scaleOf(multiply(scale, m))];
        }),
      );
      return { letter, parts, near: overlap(target, placed), far: far(placed), box: segmentsBox(drawn.flat()) };
    };
    // (item L2k31: LAST_FONTS's only in item L2k31's step, `lastFonts`)
    const lastFonts = [['d', dejaVu, dejaVuTt, false], ...partFonts.filter((f) => (f[1] === weight || f[1] === 'all') && (!f[6] || f[6].test(t))).map((f) => [f[0], f[2], f[4], f[5]])];
    const fonts = lastFonts.filter((f) => f[3] !== LAST_FONTS);
    const good = (d) => d.far <= farBefore && d.near > overlapBefore;
    let best = null;
    for (const [letter, font, tt, later] of fonts) {
      const id = glyphOf(font);
      if (!id || later) continue;
      // (a composite glyph as its simple glyphs, each a part: [glyph, x, y, scale] in the file's units; the page draws
      // simple glyphs only)
      const d = drawing(letter, font, [simpleGlyphs(tt, id)]);
      if (good(d) && (!best || d.near > best.near)) best = d;
    }
    // Item L2k20: where that is still over 40 units from Segoe UI's box (or none is nearer), the glyph of Fira Sans too,
    // and each glyph also scaled to Segoe UI's box (sx and sy from 0.8 to 1.2 in 0.05, apart by 0.15 at most, or the
    // same on both) or, a composite, with its simple glyphs each a part placed on its own ("ẛ": the long s and the dot);
    // one of these is kept only if it is within 40 where the first is not, or within 100 where the first is over 100:
    // the one with most of Segoe UI's ink.
    const bucket = (d) => (d.far <= 40 ? 0 : d.far <= 100 ? 1 : 2);
    if (!best || bucket(best) > 0) {
      const [tx0, ty0, tx1, ty1] = segmentsBox(target);
      const twentieth = (v) => Math.min(1.2, Math.max(0.8, Math.round(v * 20) / 20));
      let later = null;
      for (const [letter, font, tt] of fonts) {
        const id = glyphOf(font);
        if (!id) continue;
        const simples = simpleGlyphs(tt, id);
        const plain = drawing(letter, font, [simples]);
        const [bx0, by0, bx1, by1] = plain.box;
        const [sx, sy] = [twentieth((tx1 - tx0) / (bx1 - bx0 || 1)), twentieth((ty1 - ty0) / (by1 - by0 || 1))];
        const scales = new Map();
        for (const u of [sx, sy, twentieth((sx + sy) / 2)]) scales.set(`${u} ${u}`, [u, 0, 0, u]);
        if (Math.abs(sx - sy) <= 0.15 + 1e-9) scales.set(`${sx} ${sy}`, [sx, 0, 0, sy]);
        scales.delete('1 1');
        const tries = [plain, ...[...scales.values()].map((m) => drawing(letter, font, [simples], m))];
        if (simples.length > 1) tries.push(drawing(letter, font, simples.map((p) => [p])));
        for (const d of tries) if (good(d) && (!later || bucket(d) < bucket(later) || (bucket(d) === bucket(later) && d.near > later.near))) later = d;
      }
      if (later && (!best || bucket(later) < bucket(best))) {
        best = later;
        wholeLater.push(String.fromCodePoint(c));
      }
    }
    // Item L2k21: where that is still over 40, PIECES_LATER's ways, Selawik's pieces placed as item L2k15's (none fixed),
    // kept as item L2k20's: the one with most of Segoe UI's ink of the nearest, only if nearer by a step (40, 100). Its
    // parts are Selawik's glyphs, written with no letter.
    if (PIECES_LATER[t] && (!best || bucket(best) > 0)) {
      // (item L2k32: a part of another free font of the weight, "noto:̉", as item L2k16's: its glyphs' places in units of
      // 2048 and their scale without the file's em, as the "place" line has them, each with its file's letter)
      const pieceDrawing = (way) => {
        const groups = piecesOf(way).map((p) => {
          const other = PART_OTHER.exec(p);
          // (item L2k33: DejaVu Sans's, "d")
          const of = !other ? null : other[1] === 'dejavu' ? ['d', , dejaVu, 'DejaVu Sans', dejaVuTt] : partFonts.find((f, i) => f[1] === weight && PART_FONTS[i][2] === other[1]);
          const [font, tt, letter] = of ? [of[2], of[4], of[0]] : [selawik, selawikTt, undefined];
          const k = 2048 / font.info.upem;
          const segs = (id, x, y, n) => outlineSegments(font, id, x, y, k === 1 ? n : multiply(n, [k, 0, 0, k]));
          const text = other ? p.slice(other[0].length) : p;
          const at = text.lastIndexOf('@');
          let pen = 0;
          const glyphs = font.shape(at < 1 ? text : text.slice(0, at)).flatMap((g) => {
            if (!g.id) throw new Error(`${weight}: U+${c.toString(16)}: ${of ? of[3] : 'Selawik'} has not ${p}`);
            const simple = simpleGlyphs(tt, g.id, pen + g.dx, g.dy).map(([id, x, y, n]) => (k === 1 ? [id, x, y, n] : [id, Math.round(x * k), Math.round(y * k), n]));
            pen += g.advance;
            return simple;
          });
          if (at < 1) return glyphs.map((g) => [...g, segs, letter]);
          const [m, about] = PIECE_TRANSFORMS[text[at + 1]](text.slice(at + 2), segmentsBox(glyphs.flatMap(([id, x, y, n]) => segs(id, x, y, n))));
          const [e, f] = about.map(Math.round);
          return glyphs.map(([id, x, y, n]) => {
            const [px, py] = apply(m, x, y);
            return [id, Math.round(px + e), Math.round(py + f), scaleOf(multiply(m, n)), segs, letter];
          });
        });
        const drawn = groups.map((group) => group.flatMap(([id, x, y, m, segs]) => segs(id, x, y, m)));
        const moves = placeParts(target, drawn, null, true);
        const placed = drawn.flatMap((segments, i) => segments.map(([x1, y1, x2, y2]) => [x1 + moves[i][0], y1 + moves[i][1], x2 + moves[i][0], y2 + moves[i][1]]));
        const parts = groups.flatMap((group, i) => group.map(([id, x, y, m, , letter]) => [id, x + moves[i][0], y + moves[i][1], m, ...(letter ? [letter] : [])]));
        return { letter: '', parts, near: overlap(target, placed), far: far(placed) };
      };
      let later = null;
      // (item L2k22: not a way after "=", whose marks go where Segoe UI's are, from a letter fixed)
      for (const way of PIECES_LATER[t].split(' ').filter((w) => w[0] !== '=')) {
        const d = pieceDrawing(way);
        if (good(d) && (!later || bucket(d) < bucket(later) || (bucket(d) === bucket(later) && d.near > later.near))) later = d;
      }
      if (later && (!best || bucket(later) < bucket(best))) {
        best = later;
        wholePieces.push(t);
      }
    }
    // Item L2k29: where a character of item L2k26's is still over 100 (or none is nearer), each font's glyph scaled
    // further to Segoe UI's box: sx and sy from 0.4 to 2.5 (to the 20th), alike (sx, sy, their mean) or one at most
    // twice the other ("❶" and "●" a size apart, a tone letter "꜈" longer and narrower, "≡"); kept as item L2k20's.
    // Item L2k27: and Greek and Cyrillic, only where still over 100 (or none is nearer and the page's drawing is over 100),
    // or where item L2k27's pieces above took it within 100 but not 40 (the bold "Ϛ": 61 with the pieces, 2 scaled).
    const piecesTaken = wholePieces.at(-1) === t;
    const further = () =>
      (!placedBefore(c) && (!best || bucket(best) > 1)) || (GREEK_CYRILLIC.test(t) && (best ? bucket(best) > (piecesTaken ? 0 : 1) : farBefore > 100));
    if (further()) {
      const [tx0, ty0, tx1, ty1] = segmentsBox(target);
      const twentieth = (v) => Math.min(2.5, Math.max(0.4, Math.round(v * 20) / 20));
      let later = null;
      for (const [letter, font, tt] of fonts) {
        const id = glyphOf(font);
        if (!id) continue;
        const simples = simpleGlyphs(tt, id);
        const [bx0, by0, bx1, by1] = drawing(letter, font, [simples]).box;
        const [sx, sy] = [twentieth((tx1 - tx0) / (bx1 - bx0 || 1)), twentieth((ty1 - ty0) / (by1 - by0 || 1))];
        const scales = new Map();
        for (const u of [sx, sy, twentieth((sx + sy) / 2)]) scales.set(`${u} ${u}`, [u, 0, 0, u]);
        if (Math.abs(sx - sy) <= Math.min(sx, sy) + 1e-9) scales.set(`${sx} ${sy}`, [sx, 0, 0, sy]);
        scales.delete('1 1');
        for (const m of scales.values()) {
          const d = drawing(letter, font, [simples], m);
          if (good(d) && (!later || bucket(d) < bucket(later) || (bucket(d) === bucket(later) && d.near > later.near))) later = d;
        }
      }
      if (later && (!best || bucket(later) < bucket(best))) {
        best = later;
        wholeWider.push(t);
      }
    }
    // Item L2k31: where a character of item L2k26's is still over 100 (or none is nearer), each font's glyph (and
    // LAST_FONTS's) scaled to Segoe UI's box (sx and sy to the 100th, from 0.4 to 2.5, one at most twice the other), placed
    // where it has most of Segoe UI's ink or put on Segoe UI's box (`boxed`); kept as item L2k20's. Segoe UI's "Ϥ", "♣",
    // "უ" are drawn otherwise than any free font's, and where the ink is most in common the box stayed over 100 off.
    // (item L2k27: and Greek and Cyrillic, as above)
    if (further()) {
      const [tx0, ty0, tx1, ty1] = segmentsBox(target);
      const hundredth = (v) => Math.min(2.5, Math.max(0.4, Math.round(v * 100) / 100));
      let later = null;
      for (const [letter, font, tt] of lastFonts) {
        const id = glyphOf(font);
        if (!id) continue;
        const simples = simpleGlyphs(tt, id);
        const [bx0, by0, bx1, by1] = drawing(letter, font, [simples]).box;
        const [sx, sy] = [hundredth((tx1 - tx0) / (bx1 - bx0 || 1)), hundredth((ty1 - ty0) / (by1 - by0 || 1))];
        if (Math.abs(sx - sy) > Math.min(sx, sy) + 1e-9) continue;
        const m = sx === 1 && sy === 1 ? undefined : [sx, 0, 0, sy];
        for (const boxed of [false, true]) {
          const d = drawing(letter, font, [simples], m, boxed);
          if (good(d) && (!later || bucket(d) < bucket(later) || (bucket(d) === bucket(later) && d.near > later.near))) later = d;
        }
      }
      if (later && (!best || bucket(later) < bucket(best))) {
        best = later;
        wholeBoxed.push(t);
      }
    }
    wholeDistances.push([farBefore, best ? best.far : farBefore]);
    if (!best) continue;
    // (item L2k25: DejaVu Sans's glyph of a character the engine draws in another font, of the cut file)
    // (item L2k30: PART_FONTS's, of the file cut to the character's script)
    const letter = best.letter === 'd' && !engineDrawsInDejaVu(c) ? DEJAVU_CUT[0] : cutLetter(best.letter, c);
    if (letter === DEJAVU_CUT[0]) for (const [g] of best.parts) dejaVuCutGlyphs.add(g);
    else if (letter && letter !== 'd') for (const [g] of best.parts) partGlyphs.get(letter).add(g);
    wholeBy.set(letter, (wholeBy.get(letter) ?? '') + t);
    // (item L2k32: a part of item L2k21's pieces with a file of its own, of the file cut to the character's script)
    // (item L2k33: a part of DejaVu Sans as a whole glyph of it, "d" or the cut file's letter)
    const partLetter = (g, own) => {
      if (!own) return letter;
      if (own === 'd') {
        if (engineDrawsInDejaVu(c)) return 'd';
        dejaVuCutGlyphs.add(g);
        return DEJAVU_CUT[0];
      }
      const cut = cutLetter(own, c);
      partGlyphs.get(cut).add(g);
      return cut;
    };
    const written = best.parts.map(([g, x, y, m, own]) => ` ${partLetter(g, own)}${g} ${x} ${y}${m ? ` ${m.join(' ')}` : ''}`);
    wholePlaces.push(`place ${c.toString(16)} ${alone[0].id} :${written.join(' ;')}\n`);
  }
  engineText += wholePlaces.join('');
  const wholeWithin = (k, n) => wholeDistances.filter((d) => d[k] <= n).length;
  console.log(
    `${weight}: ${wholePlaces.length} of the ${wholeDistances.length} still drawn whole in another font drawn with one glyph moved ` +
      `(${[...wholeBy].map(([letter, chars]) => `${letter || 'Selawik'} ${chars}`).join(', ')}); the box against Segoe UI's within 40, 100 and 200: ` +
      `${wholeWithin(0, 40)}, ${wholeWithin(0, 100)}, ${wholeWithin(0, 200)} -> ${wholeWithin(1, 40)}, ${wholeWithin(1, 100)}, ${wholeWithin(1, 200)}; ` +
      `item L2k20's (Fira Sans, scaled or as its glyphs): ${wholeLater.join('') || 'none'}; item L2k21's (Selawik's pieces): ${wholePieces.join('') || 'none'}; ` +
      `item L2k29's (scaled further): ${wholeWider.join('') || 'none'}; item L2k31's (on the box): ${wholeBoxed.join('') || 'none'}`,
  );
  const otherWithin = (k, n) => otherDistances.filter((d) => d[k] <= n).length;
  console.log(
    `${weight}: ${otherPlaces.length} of the characters Selawik has not nor composes drawn with its glyphs; of the ${otherDistances.length} it can draw, ` +
      `the drawing's box against Segoe UI's within 40, 100 and 200: ${otherWithin(0, 40)}, ${otherWithin(0, 100)}, ${otherWithin(0, 200)} -> ` +
      `${otherWithin(1, 40)}, ${otherWithin(1, 100)}, ${otherWithin(1, 200)}; ${withDejaVu.length} with a mark of DejaVu Sans (${withDejaVu.join('')}); ` +
      `items L2k19's and L2k22's (PIECES_LATER): ${otherLater.join('') || 'none'}`,
  );
  const kerned = [...new Set([...kern.keys()].filter((pair) => otherAdvance.has(pair[0])).map((pair) => pair[0]))];
  console.log(
    `${weight}: ${otherGlyphs.length} characters Selawik has not nor composes (${otherGlyphs.filter(([c]) => c <= 0x24f).length} to U+024F), ` +
      `${[...kern.keys()].filter((pair) => otherAdvance.has(pair[0]) || otherAdvance.has(pair[1])).length} pairs with them (${kerned.join(' ') || 'none'})`,
  );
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
  `# Generated by tools/leve/segoe-kerning.mjs (items L4t7, L2k2 to L2k8 of docs/LEVE.md) from Segoe UI of\n` +
  `# Windows 11 (${versions.join(', ')}): only numbers, no outline. For each file of Selawik ("font <file>"), Segoe\n` +
  `# UI's kerning, that of leve/src/segoeKerning.ts and (item L2k5) of the "other" characters, in classes: each right\n` +
  `# class ("right", its characters' codes in hexadecimal), then each left class ("left", its characters' codes, and\n` +
  `# after ":" each right class it kerns, by its number from 0, with how much HarfBuzz moves the second character, in\n` +
  `# units of 2048: "13=-140"), read by the engine (levefontprovider.cpp) and the page (draw.ts's segoePairs) for a\n` +
  `# score's text in Segoe UI. Then Segoe UI's ink (item\n` +
  `# L2k3), read by the engine only: a line per character ("box", its code in hexadecimal) with the box of its glyph's\n` +
  `# points in units of 2048 (xMin yMin xMax yMax), or the box of each component of a composite and its offset when not\n` +
  `# 0 0 (apart by ";"); nothing after the code for a glyph without points. Then (item L2k4) the characters Segoe UI has\n` +
  `# and Selawik composes from their base and marks: a line per character ("char", its code, Segoe UI's advance and that\n` +
  `# less the composition's, and after ":" its ink as a "box" line has it), read by the engine, and the difference by the\n` +
  `# page; and so (item L2k6) the characters Selawik has with another advance than Segoe UI's, against Selawik's glyph's,\n` +
  `# their "box" line left out (the engine measures them by this one), as is any pair with them from segoeKerning.ts\n` +
  `# page. Then (item L2k5) the characters Segoe UI has and Selawik has not nor composes, which the page draws in another\n` +
  `# font: a line per character ("other", its code and Segoe UI's advance, and after ":" its ink as a "box" line has it),\n` +
  `# read by the engine, and the advance by the page. And (item L2k7) where the page draws each part of Selawik's drawing\n` +
  `# of a "char" line's character so it is where Segoe UI's glyph has that ink: a line per character ("place", its code\n` +
  `# and the glyphs HarfBuzz shapes it in, and after ":" each part's glyph of Selawik and where it is drawn from the\n` +
  `# character's start, in units of 2048, apart by ";"), read by the page only; and so (item L2k9), after the "other"\n` +
  `# lines, a "place" line for an "other" line's character the page draws with Selawik's glyphs (its .notdef in Selawik,\n` +
  `# then its base's and its marks' glyphs; item L2k14: a part "d<glyph>" is DejaVu Sans's glyph, not Selawik's; item\n` +
  `# L2k17: a part with four numbers more after its place, "a b c d", has each point x, y of its glyph at a x + c y,\n` +
  `# b x + d y before it is moved there: turned, mirrored or scaled; item L2k18: a part "n<glyph>", "b", "l", "i", "j" or\n` +
  `# "k" is the glyph of Noto Sans regular, bold or light or of Inter regular, bold or light, in fonts/segoe-parts/, its\n` +
  `# place in units of 2048 whatever the file's em; item L2k20: "f", "g" or "h", of Fira Sans regular, bold or light;\n` +
  `# item L2k25: "e", of DejaVu Sans cut to the glyphs of the characters the engine draws in another font, as "♯";\n` +
  `# item L2k26: "a", "c" or "m", of Noto Sans Armenian regular, bold or light, and "o", "p" or "q", of Noto Sans\n` +
  `# Georgian; item L2k30: "N", "B", "L", "I", "J", "K", "F", "G" or "H", the same file cut to Greek and Cyrillic,\n` +
  `# "r", "s", "t", "u", "v", "w", "x", "y" or "z" to the IPA, and "R" to "Z" so to the signs; item L2k31: "A", "C" or\n` +
  `# "D", of Noto Sans Symbols regular, bold or light, and "E", of Noto Sans Symbols 2, for the three; item L2k32: "O",\n` +
  `# of Noto Sans Coptic, for the three).\n` +
  `# Do not edit.\n` +
  engineText;
// Item L2k18: each file of PART_FONTS cut to the glyphs the "place" lines use (HarfBuzz's subset: each glyph keeps its
// number, and its character in the cmap; no layout), with the fonts' licences
const outputs = [
  [out, ts],
  [engineOut, txt],
  // (item L2k30: and each of the first nine cut apart by script, "NotoSans-GreekCyrillic-Regular.ttf"; a font without
  // instructions with the glyphs of AUTOHINT_CHARACTERS the file of all the scripts would have had in its cmap)
  ...PART_FONTS.flatMap(([letter, , key, path, file], i) => {
    const at = CUT_BASES.indexOf(letter);
    const files = [[letter, file], ...(at < 0 ? [] : SCRIPT_CUTS.map(([name, , letters]) => [letters[at], file.replace(/-([A-Za-z]+\.ttf)$/, `-${name}-$1`)]))];
    const font = partFonts[i][2];
    let alike = [];
    if (at >= 0 && !fontTable(partPackages[key].get(path), 'fpgm')) {
      const all = font.subset([...new Set(files.flatMap(([l]) => [...partGlyphs.get(l)]))].sort((a, b) => a - b));
      alike = [...trueType(all).map].filter(([c]) => AUTOHINT_CHARACTERS.includes(String.fromCodePoint(c))).map(([, g]) => g);
    }
    return files.map(([cutLetter, cutFile]) => {
      const cut = font.subset([...new Set([...partGlyphs.get(cutLetter), ...alike])].sort((a, b) => a - b));
      if (!cut) throw new Error(`${cutFile}: HarfBuzz could not cut it`);
      return [join(partsDir, cutFile), cut];
    });
  }),
  ...Object.entries(PART_PACKAGES).map(([key, [, , , licence]]) => [join(partsDir, licence), partPackages[key].get('LICENSE_FONT').toString('utf8')]),
  // (item L2k25: and DejaVu Sans cut so, with its licence)
  (() => {
    const cut = dejaVu.subset([...dejaVuCutGlyphs].sort((a, b) => a - b));
    if (!cut) throw new Error(`${DEJAVU_CUT[1]}: HarfBuzz could not cut it`);
    return [join(partsDir, DEJAVU_CUT[1]), cut];
  })(),
  [join(partsDir, DEJAVU_CUT[2]), readFileSync(join(cacheDir, 'res/fonts/dejavu/DEJAVU-LICENSE'), 'utf8').split(String.fromCharCode(13)).join('')],
];
for (const [file, text] of outputs) {
  const binary = typeof text !== 'string';
  if (check) {
    if (!existsSync(file) || (binary ? !readFileSync(file).equals(text) : readFileSync(file, 'utf8').split(String.fromCharCode(13)).join('') !== text)) {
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
