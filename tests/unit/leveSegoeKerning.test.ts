// Segoe UI's kerning in a score's texts (item L2k2 of docs/LEVE.md): the engine reads the table next to Selawik's files
// (tools/leve/engine/fonts/segoe-kerning.txt, res/fonts/selawik/ in the app) and kerns the texts it measures; the page
// draws them with the same file's pairs (draw.ts).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SEGOE_KERNING } from '../../leve/src/segoeKerning';
import {
  kernedAsSegoe,
  qtGlyphPlaces,
  SEGOE_UPEM,
  segoeAdvance,
  segoeComposed,
  segoeDrawnAsParts,
  segoeKerned,
  segoeKerningFileOf,
  segoeOther,
  segoePairs,
  segoeParts,
  segoePartFace,
  segoePartFilesByChar,
  segoePartFilesOfPage,
  scaledOutline,
  textPieces,
  trueTypeOutlines,
  type DrawFont,
  type DrawPage,
} from '../../leve/src/draw';
import { segoeTextParts } from '../../leve/src/pdf';

const table = readFileSync('tools/leve/engine/fonts/segoe-kerning.txt', 'utf8');

/** segoePairs's pairs only (two characters), without item L2k4's composed characters (one), item L2k5's advances (a
 *  character after U+0000) and item L2k7's parts (after U+0001). */
const onlyPairs = (pairs: Map<string, number>) => new Map([...pairs].filter(([key]) => key.length === 2 && key[0] !== '\u0000' && key[0] !== '\u0001'));

/** Item L2k5: the characters Selawik has not nor composes ("other" lines of a file of Selawik). */
const others = (file: string) => {
  const result = new Map<string, { advance: number; parts: number[][] }>();
  let mine = false;
  for (const line of table.split('\n')) {
    if (line.startsWith('font ')) mine = line.slice(5).trim() === file;
    else if (mine && line.startsWith('other ')) {
      const [head, ink] = line.slice(6).split(':');
      const [hex, advance] = head.trim().split(/\s+/);
      const parts = ink.split(';').filter((p) => p.trim()).map((p) => p.trim().split(/\s+/).map(Number));
      result.set(String.fromCodePoint(parseInt(hex, 16)), { advance: Number(advance), parts });
    }
  }
  return result;
};

/** Item L2k4: the characters of a file of Selawik's "char" lines (Segoe UI's glyphs Selawik composes). */
const composedOf = (file: string) => {
  const result = new Set<string>();
  let mine = false;
  for (const line of table.split('\n')) {
    if (line.startsWith('font ')) mine = line.slice(5).trim() === file;
    else if (mine && line.startsWith('char ')) result.add(String.fromCodePoint(parseInt(line.slice(5), 16)));
  }
  return result;
};

/** segoeKerning.ts's pairs of a weight, as svgImage.ts reads them. */
function tsPairs(weight: 'regular' | 'bold' | 'light'): Map<string, number> {
  const { lefts, rights, rows } = SEGOE_KERNING[weight];
  const pairs = new Map<string, number>();
  rows.split(';').forEach((row, i) => {
    for (const entry of row ? row.split(',') : []) {
      const [j, value] = entry.split(':');
      for (const a of lefts[i]) for (const b of rights[parseInt(j, 36)]) pairs.set(a + b, Number(value));
    }
  });
  return pairs;
}

const sorted = (pairs: Map<string, number>) => [...pairs].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

describe("the engine's table of Segoe UI's kerning", () => {
  it('has the pairs of segoeKerning.ts, for each file of Selawik', () => {
    for (const [weight, file, count, more, own] of [
      ['regular', 'selawk.ttf', 3406, 584, 'ľ'],
      ['bold', 'selawkb.ttf', 4828, 3654, 'öď'],
      ['light', 'selawkl.ttf', 3000, 2668, ''],
    ] as const) {
      const all = onlyPairs(segoePairs(table, `fonts/selawik/${file}`));
      // (item L2k5: and the pairs of the characters drawn in another font: only the engine's table has them; item
      // L2k6: and those of the 3 Selawik has with another advance, which an SVG image measures in Selawik; item L2k8:
      // also with such a character second, and those of the characters past U+024F Selawik has: "’ѕ", "A’" in bold)
      const drawnElsewhere = others(file);
      const composed = composedOf(file);
      const past = (c: string) => c.codePointAt(0)! > 0x24f && !composed.has(c);
      const pairs = new Map([...all].filter(([key]) => ![...key].some((c) => drawnElsewhere.has(c) || own.includes(c) || past(c))));
      expect(pairs.size, file).toBe(count);
      expect(all.size - pairs.size, file).toBe(more);
      expect(sorted(pairs), file).toEqual(sorted(tsPairs(weight)));
    }
    const regular = segoePairs(table, 'fonts/selawik/selawk.ttf');
    expect(regular.get('AV')).toBe(-140);
    expect(regular.get('To')).toBe(-200);
    // (item L2k8: "AẀ" in the regular; "’ѕ", "A’", ",“" and "F…" in bold, Selawik's characters past U+024F)
    expect(regular.get('AẀ')).toBe(-140);
    const bold = segoePairs(table, 'fonts/selawik/selawkb.ttf');
    expect([bold.get('’ѕ'), bold.get('A’'), bold.get(',“'), bold.get('F…')]).toEqual([-92, -184, -207, -121]);
    expect(segoePairs(table, 'fonts/FreeSerif.ttf').size).toBe(0);
  });

  // Item L2k3: Segoe UI's ink in the same file, for the engine (levefontprovider.cpp's readSegoeTable and segoeInkBox).
  it("has Segoe UI's ink, the boxes FreeType gives its glyphs unhinted", () => {
    /** Each "box" line of a file of Selawik: its character and its parts ([xMin, yMin, xMax, yMax, dx, dy]). */
    const boxes = (file: string) => {
      const result = new Map<string, number[][]>();
      let mine = false;
      for (const line of table.split('\n')) {
        if (line.startsWith('font ')) mine = line.slice(5).trim() === file;
        else if (mine && line.startsWith('box ')) {
          const [hex, ...first] = line.slice(4).split(';')[0].trim().split(/\s+/);
          const parts = [first.join(' '), ...line.split(';').slice(1)].filter((p) => p.trim()).map((p) => p.trim().split(/\s+/).map(Number));
          result.set(String.fromCodePoint(parseInt(hex, 16)), parts.map((p) => (p.length === 4 ? [...p, 0, 0] : p)));
        }
      }
      return result;
    };
    // FT_MulFix, and the box in whole pixels as QFontEngineFT::loadGlyph has it (left out, right up)
    const mulFix = (a: number, b: number) => Math.floor((a * b + 0x8000 - (a * b < 0 ? 1 : 0)) / 65536);
    const columns = (parts: number[][], px: number) => {
      const scale = px * 2048;
      const left = Math.min(...parts.map((p) => mulFix(p[0], scale) + mulFix(p[4], scale)));
      const right = Math.max(...parts.map((p) => mulFix(p[2], scale) + mulFix(p[4], scale)));
      return [Math.floor(left / 64), Math.ceil(right / 64)];
    };
    const regular = boxes('selawk.ttf');
    // (item L2k6: not "ľ", nor "ö" and "ď" in bold, which have a "char" line)
    expect([regular.size, boxes('selawkb.ttf').size, boxes('selawkl.ttf').size]).toEqual([295, 299, 290]);
    expect(regular.has('ľ')).toBe(false);
    expect(['ö', 'ď'].some((c) => boxes('selawkb.ttf').has(c))).toBe(false);
    expect(['ö', 'ď'].every((c) => regular.has(c))).toBe(true);
    // Segoe UI's at 167 pixels (10 points at 1200 dpi): Selawik's "R" ends at 97, its "o" at 90, its "a" at 81
    expect(columns(regular.get('R')!, 167)).toEqual([15, 100]);
    expect(columns(regular.get('o')!, 167)).toEqual([7, 91]);
    expect(columns(regular.get('a')!, 167)).toEqual([7, 74]);
    // a composite: "À" is the "A" and the grave accent at its offset
    expect(regular.get('À')).toEqual([
      [22, 0, 1298, 1434, 0, 0],
      [82, 1218, 471, 1546, 287, 348],
    ]);
    // where Selawik's glyph has Segoe UI's box at every size, no line ("T", "l", the space)
    expect(['T', 'l', ' '].some((c) => regular.has(c))).toBe(false);
    // the kerning's reader does not see the lines
    expect(onlyPairs(segoePairs(table, 'fonts/selawik/selawk.ttf')).size).toBe(3990);
  });

  // Item L2k4: the characters Segoe UI has and Selawik composes from its base and marks, for the engine (Segoe UI's
  // advance and ink, levefontprovider.cpp's hbSegoeGlyph) and the page (the advance less the composition's).
  it('has the characters Selawik composes, with Segoe UI’s advance and ink', () => {
    /** Each "char" line of a file of Selawik: its character, Segoe UI's advance, the difference and the parts. */
    const chars = (file: string) => {
      const result = new Map<string, { advance: number; difference: number; parts: number[][] }>();
      let mine = false;
      for (const line of table.split('\n')) {
        if (line.startsWith('font ')) mine = line.slice(5).trim() === file;
        else if (mine && line.startsWith('char ')) {
          const [head, ink] = line.slice(5).split(':');
          const [hex, advance, difference] = head.trim().split(/\s+/);
          const parts = ink.split(';').filter((p) => p.trim()).map((p) => p.trim().split(/\s+/).map(Number));
          result.set(String.fromCodePoint(parseInt(hex, 16)), { advance: Number(advance), difference: Number(difference), parts });
        }
      }
      return result;
    };
    const regular = chars('selawk.ttf');
    // (item L2k6: and "ľ", and "ö" and "ď" in bold, which Selawik has with another advance)
    expect([regular.size, chars('selawkb.ttf').size, chars('selawkl.ttf').size]).toEqual([190, 191, 189]);
    // the 79 of U+0020 to U+024F ("ĉ", "ŝ", "ǎ", "ǔ"), and others: Vietnamese "ố", "ễ"
    expect([...regular.keys()].filter((c) => c.codePointAt(0)! <= 0x24f && c !== 'ľ')).toHaveLength(79);
    for (const c of 'ĉŝǎǔốễỹ') expect(regular.has(c), c).toBe(true);
    // not one Selawik has ("é", "ă"), nor one it cannot compose ("ạ", with a dot below it has not)
    for (const c of 'éăạĸ') expect(regular.has(c), c).toBe(false);
    // "ĉ": Selawik's "c" (946) and Segoe UI's ink, the "c" and the circumflex at its offset
    expect(regular.get('ĉ')).toEqual({ advance: 946, difference: 0, parts: [[96, -24, 866, 1048], [92, 1218, 656, 1550, 184, 0]] });
    // "ǎ": Segoe UI's 1034, Selawik's "a" 1042 (in Segoe UI its "a" 8 units to the left)
    expect(regular.get('ǎ')).toMatchObject({ advance: 1034, difference: -8 });
    // the page reads the differences only, each by itself
    const page = segoePairs(table, 'fonts/selawik/selawk.ttf');
    expect(page.get('ǎ')).toBe(-8);
    expect(page.has('ĉ')).toBe(false);
    expect([...page.keys()].filter((key) => key.length === 1)).toHaveLength(11);
    expect([...segoePairs(table, 'fonts/selawik/selawkb.ttf').keys()].filter((key) => key.length === 1)).toHaveLength(25);

    // Item L2k6: the 3 Selawik has with another advance, against its glyph's: "ľ" (Selawik's 785), "ö" and "ď" in bold
    // (1250 and 1417), with Segoe UI's ink; not in the light, nor "ö" and "ď" in the regular, where the advance is the same
    expect(regular.get('ľ')).toEqual({ advance: 629, difference: -156, parts: [[166, 0, 330, 1516], [219, -379, 508, -119, 199, 1629]] });
    const bold = chars('selawkb.ttf');
    expect(bold.get('ö')).toMatchObject({ advance: 1251, difference: 1 });
    expect(bold.get('ď')).toMatchObject({ advance: 1517, difference: 100 });
    expect(['ö', 'ď'].some((c) => regular.has(c)) || ['ľ', 'ö', 'ď'].some((c) => chars('selawkl.ttf').has(c))).toBe(false);
    // Segoe UI kerns them in bold: only the engine's table has the pairs (segoeKerning.ts, for an SVG image, has not)
    const boldPairs = segoePairs(table, 'fonts/selawik/selawkb.ttf');
    expect([boldPairs.get('Tö'), boldPairs.get('öf'), boldPairs.get('Yď'), boldPairs.get('ď')]).toEqual([-184, -31, -143, 100]);
    expect([...tsPairs('bold').keys()].some((key) => /[ľöď]/.test(key))).toBe(false);
  });

  // Item L2k5: the characters Segoe UI has and Selawik has not nor composes, for the engine (Segoe UI's advance and
  // ink, as Segoe UI's glyph) and the page (the advance, which another font's glyph is drawn at).
  it('has the characters Selawik has not nor composes, with Segoe UI’s advance and ink', () => {
    const regular = others('selawk.ttf');
    expect([regular.size, others('selawkb.ttf').size, others('selawkl.ttf').size]).toEqual([2233, 2231, 2234]);
    // the 150 of U+0020 to U+024F ("ĸ", "ŉ", "ơ", "ư", "ǝ"), and Latin Extended Additional: Vietnamese "ạ", "ả", "ợ"
    expect([...regular.keys()].filter((c) => c.codePointAt(0)! <= 0x24f)).toHaveLength(150);
    for (const c of 'ĸŉſơưǝƀªạảợẞỽ') expect(regular.has(c), c).toBe(true);
    // not one Selawik has ("é") or composes ("ĉ", "ố")
    for (const c of 'éĉố') expect(regular.has(c), c).toBe(false);
    // Item L2k8: and the rest of the BMP in Greek, Cyrillic, Armenian, Georgian, IPA and signs ("ɐ", "α", "Ж", "Ա",
    // "ა", "‖", "→", "∞", "ﬁ"); not right to left (Hebrew, Arabic), nor Thai or Devanagari digits (the desktop takes
    // them from another font), nor the tone letters Segoe UI joins ("˥˧"), nor Lisu's mirrored letters
    for (const c of 'ɐαЖԱა‖→∞ﬁΩ₀№■♯') expect(regular.has(c), c).toBe(true);
    for (const c of 'אب٣๓५˥ꓒ') expect(regular.has(c), c).toBe(false);
    expect(regular.get('α')).toEqual({ advance: 1258, parts: [[90, -24, 1221, 1048]] });
    expect(regular.get('‖')).toEqual({ advance: 940, parts: [[172, -482, 320, 1566], [172, -482, 320, 1566, 448, 0]] });
    // "ĸ": Segoe UI's 1018 (Selawik's .notdef is 1322); "ạ": the "a" and the dot below at its offset
    expect(regular.get('ĸ')).toEqual({ advance: 1018, parts: [[166, 0, 1016, 1024]] });
    expect(regular.get('ạ')).toEqual({ advance: 1042, parts: [[90, -24, 899, 1048], [242, -314, 440, -119, 194, 0]] });
    // the page reads the advances, by themselves
    const page = segoePairs(table, 'fonts/selawik/selawk.ttf');
    expect(segoeAdvance(page, 'ĸ')).toBe(1018);
    expect(segoeAdvance(segoePairs(table, 'fonts/selawik/selawkb.ttf'), 'ĸ')).toBe(1145);
    expect(segoeAdvance(page, 'a')).toBeUndefined();
    expect(segoeAdvance(page, 'ĉ')).toBeUndefined();
    // Segoe UI kerns some of them in bold and light (item L2k8: also after another character: "*Α", "«Т")
    const bold = segoePairs(table, 'fonts/selawik/selawkb.ttf');
    expect([bold.get('ĸe'), bold.get('ſt'), bold.get("ŉ'"), bold.get('ĸ,')]).toEqual([-33, 29, -82, 66]);
    expect(segoePairs(table, 'fonts/selawik/selawkl.ttf').get('ĸ,')).toBe(125);
    expect([bold.get('ΤΑ'), bold.get('Го'), bold.get('Г.'), bold.get('*Α')]).toEqual([-121, -168, -98, -133]);
    expect([bold.get('«Т'), bold.get('«Д'), bold.get('Tﬀ')]).toEqual([-41, 66, -77]);
    // and none in the regular
    expect([...page.keys()].filter((k) => k.length === 2 && k[0] >= ' ' && [...k].some((c) => regular.has(c)))).toEqual([]);
  });

  it('is read only with a file of Selawik', () => {
    expect(segoeKerningFileOf('fonts/selawik/selawkb.ttf')).toBe('fonts/selawik/segoe-kerning.txt');
    expect(segoeKerningFileOf('fonts/selawik/LICENSE.txt')).toBeNull();
    expect(segoeKerningFileOf('fonts/liberation/LiberationSans-Regular.ttf')).toBeNull();
  });
});

describe('segoeKerned', () => {
  const pairs = segoePairs(table, 'fonts/selawik/selawk.ttf');
  const glyphs = (text: string) => [...text].map((_, cluster) => ({ cluster, advance: 1000, dx: 0, dy: 0 }));

  it('adds the pair to the first glyph, over a soft hyphen, as HarfBuzz kerns Segoe UI', () => {
    // "AV" -140, "VT" +39
    expect(segoeKerned(pairs, 'AVT', glyphs('AVT')).map((g) => g.advance)).toEqual([860, 1039, 1000]);
    expect(segoeKerned(pairs, 'T­o', glyphs('T­o')).map((g) => g.advance)).toEqual([800, 1000, 1000]);
    // the last glyph of a cluster (a mark after its base)
    const marked = [
      { cluster: 0, advance: 1000 },
      { cluster: 0, advance: 0 },
      { cluster: 2, advance: 1000 },
    ];
    expect(segoeKerned(pairs, 'ÁV', marked).map((g) => g.advance)).toEqual([1000, -140, 1000]);
    // not right to left
    expect(segoeKerned(pairs, 'AV', glyphs('AV').reverse())).toEqual(glyphs('AV').reverse());
    // Item L2k8: the last with the next piece's first, over a soft hyphen too
    expect(segoeKerned(pairs, 'A', glyphs('A'), 'V').map((g) => g.advance)).toEqual([860]);
    expect(segoeKerned(pairs, 'A­', glyphs('A­'), 'V').map((g) => g.advance)).toEqual([860, 1000]);
    expect(segoeKerned(pairs, 'A', glyphs('A'), '').map((g) => g.advance)).toEqual([1000]);
  });

  // Item L2k4: a character Selawik composes, at Segoe UI's advance, its marks where they were on its base
  it("gives a character Selawik composes Segoe UI's advance", () => {
    // "ǎV" as HarfBuzz shapes it in Selawik: its "a" (1042) and the combining caron on it, then the "V"
    const shaped = [
      { cluster: 0, advance: 1042, dx: 0, dy: 0 },
      { cluster: 0, advance: 0, dx: -144, dy: 0 },
      { cluster: 1, advance: 1272, dx: 0, dy: 0 },
    ];
    expect(segoeComposed(pairs, 'ǎV', shaped)).toEqual([
      { cluster: 0, advance: 1034, dx: 0, dy: 0, raw: 1034 },
      { cluster: 0, advance: 0, dx: -136, dy: 0 },
      { cluster: 1, advance: 1272, dx: 0, dy: 0 },
    ]);
    // Item L2k6: "ľ" is Selawik's glyph (785) at Segoe UI's advance (629)
    expect(segoeComposed(pairs, 'ľa', [{ cluster: 0, advance: 785, dx: 0, dy: 0 }, { cluster: 1, advance: 1042, dx: 0, dy: 0 }])).toEqual([
      { cluster: 0, advance: 629, dx: 0, dy: 0, raw: 629 },
      { cluster: 1, advance: 1042, dx: 0, dy: 0 },
    ]);
    // "ĉ" has Selawik's advance: as it was
    const c = [
      { cluster: 0, advance: 946, dx: 0, dy: 0 },
      { cluster: 0, advance: 0, dx: -87, dy: 0 },
    ];
    expect(segoeComposed(pairs, 'ĉ', c)).toBe(c);
    // rounded as FreeType rounds Segoe UI's glyph: 1034 units at 167 pixels are 84.3, and the caron stays on the "a"
    const font: DrawFont = { family: 'Segoe UI', pointSize: 33.333333, weight: 50, italic: false };
    const face = { face: { file: 'fonts/selawik/selawk.ttf', bold: false, italic: false }, kerning: pairs };
    const places = qtGlyphPlaces(font, 2048, kernedAsSegoe(face, font, 'ǎV', shaped), [1042, 0, 1272]);
    expect(places.x).toEqual([0, 73, 84]);
    // not in an italic Selawik imitates
    expect(kernedAsSegoe(face, { ...font, italic: true }, 'ǎV', shaped)).toBe(shaped);
  });

  it('kerns where the face is Selawik, and not an italic it imitates', () => {
    const font: DrawFont = { family: 'Segoe UI', pointSize: 33.333333, weight: 50, italic: false };
    const face = { face: { file: 'fonts/selawik/selawk.ttf', bold: false, italic: false }, kerning: pairs };
    expect(kernedAsSegoe(face, font, 'To', glyphs('To'))[0].advance).toBe(800);
    expect(kernedAsSegoe(face, { ...font, italic: true }, 'To', glyphs('To'))[0].advance).toBe(1000);
    expect(kernedAsSegoe(face, font, 'To', glyphs('To'), 'rtl')[0].advance).toBe(1000);
    expect(kernedAsSegoe({ ...face, kerning: null }, font, 'To', glyphs('To'))[0].advance).toBe(1000);
  });

  it("places the glyphs where the app's PDF has them (.cache/leve/l2k2, segoe-kerning.mscz)", () => {
    // Selawik's advances (hmtx) of the title, subtitle and composer, and the moves of the app's PDF (Segoe UI, 1/1200 inch)
    const cases = [
      ['AVATAR To We', 'regular', 73.333333, 50, [1321, 1272, 1321, 1073, 1321, 1225, 561, 1073, 1200, 561, 1913, 1071], [212, 207, 211, 167, 237, 220, 101, 156, 215, 101, 329]],
      ['LT Ty AV Wo', 'bold', 46.666667, 75, [1047, 1200, 565, 1200, 1102, 565, 1440, 1366, 565, 2058, 1252], [104, 137, 64, 127, 125, 64, 151, 155, 64, 228]],
      // "Te": T's 1073 units at 167 pixels are 87.5 in FreeType's 1/64, so 88, kerned to 72
      ['Yo Va P. Te', 'regular', 33.333333, 50, [1132, 1200, 561, 1272, 1042, 561, 1147, 444, 561, 1073, 1071], [77, 98, 46, 92, 85, 46, 94, 36, 46, 72]],
    ] as const;
    for (const [text, weight, pointSize, w, advances, moves] of cases) {
      const shaped = advances.map((advance, cluster) => ({ cluster, advance, dx: 0, dy: 0 }));
      const file = `fonts/selawik/${weight === 'bold' ? 'selawkb' : 'selawk'}.ttf`;
      const places = qtGlyphPlaces({ family: 'Segoe UI', pointSize, weight: w, italic: false }, 2048, segoeKerned(segoePairs(table, file), text, shaped), [...advances]);
      expect(places.x.slice(1).map((x, i) => x - places.x[i]), text).toEqual(moves);
    }
  });
});

// Item L2k5: a piece of a text in Segoe UI whose characters Selawik has not nor composes ("ĸ", "ơ", "ạ"), measured by
// the engine as Segoe UI's glyphs and drawn by the page in another font (the web prototype's) at those advances.
describe('segoeOther', () => {
  const regular = segoePairs(table, 'fonts/selawik/selawk.ttf');
  const bold = segoePairs(table, 'fonts/selawik/selawkb.ttf');

  it("gives each character Segoe UI's advance, kerned with the next one", () => {
    // "ĸ" in DejaVu Sans (2048 units, its own advance whatever it is), before an "e": Segoe UI Bold's 1145, kerned -33
    expect(segoeOther(bold, 'ĸ', 'e', [{ cluster: 0, advance: 1100, dx: 0, dy: 0 }], 2048)).toEqual([{ cluster: 0, advance: 1112, dx: 0, dy: 0, raw: 1145 }]);
    // "ĸſ" before a comma: "ſ," kerned -102, "ĸſ" not
    expect(segoeOther(bold, 'ĸſ', ',', [{ cluster: 0, advance: 1100, dx: 0, dy: 0 }, { cluster: 1, advance: 600, dx: 0, dy: 0 }], 2048)!.map((g) => [g.advance, g.raw])).toEqual([
      [1145, 1145],
      [511, 613],
    ]);
    // in a font of 1000 units (FreeSerif), Segoe UI's units: "ạ" as its base and its mark, the mark kept on the base
    expect(
      segoeOther(regular, 'ạ', '', [
        { cluster: 0, advance: 500, dx: 0, dy: 0 },
        { cluster: 0, advance: 0, dx: -250, dy: -10 },
      ], 1000),
    ).toEqual([
      { cluster: 0, advance: 1042, dx: 0, dy: 0, raw: 1042 },
      { cluster: 0, advance: 0, dx: -530, dy: -20.48, raw: 0 },
    ]);
    // none for a character the table has not ("a"), nor right to left
    expect(segoeOther(regular, 'a', '', [{ cluster: 0, advance: 1042, dx: 0, dy: 0 }], 2048)).toBeNull();
    expect(segoeOther(regular, 'ĸĸ', '', [{ cluster: 1, advance: 1, dx: 0, dy: 0 }, { cluster: 0, advance: 1, dx: 0, dy: 0 }], 2048)).toBeNull();
  });

  it('places them as Qt places Segoe UI’s glyphs, in whole pixels', () => {
    // at 167 pixels: 1145 units are 93.36, so 93, and the kerning -2.69 rounded with it to 90
    const font: DrawFont = { family: 'fonts/dejavu/DejaVuSans.ttf', pointSize: 33.333333, weight: 75, italic: false };
    const glyphs = segoeOther(bold, 'ĸ', 'e', [{ cluster: 0, advance: 1100, dx: 0, dy: 0 }], 2048)!;
    expect(qtGlyphPlaces(font, SEGOE_UPEM, glyphs, glyphs.map((g) => g.raw)).advance).toBe(90);
  });

  it('is told by the engine’s pieces, with the next character of the same run', () => {
    const segoe: DrawFont = { family: 'Segoe UI', pointSize: 10, weight: 75, italic: false };
    const dejaVu = 'fonts/dejavu/DejaVuSans.ttf';
    // "Aĸe": the "ĸ" in DejaVu Sans at Segoe UI's advance (1), and the "e" of the same run as it (2)
    const pieces = textPieces({ text: 'Aĸe', runs: [[0, 1, ''], [1, 1, dejaVu, 0, 0, 3], [2, 1, '', 0, 0, 2]] }, segoe);
    expect(pieces.map((p) => [p.text, p.font.family, p.segoe ? p.segoe.next : null, Boolean(p.joined)])).toEqual([
      ['A', 'Segoe UI', null, false],
      ['ĸ', dejaVu, 'e', true],
      ['e', 'Segoe UI', null, true],
    ]);
    expect(pieces[1].segoe!.font).toBe(segoe);
    // Item L2k8: the "A" before it, of the same run, kerned with it
    expect(pieces.map((p) => p.next)).toEqual(['ĸ', undefined, undefined]);
    expect(textPieces({ text: 'A­ĸ', runs: [[0, 2, ''], [2, 1, dejaVu, 0, 0, 3]] }, segoe)[0].next).toBe('ĸ');
    expect(textPieces({ text: 'A中', runs: [[0, 1, ''], [1, 1, 'fonts/other.ttf']] }, segoe)[0].next).toBeUndefined();
    // over a soft hyphen, as HarfBuzz kerns; none when the next piece is not of the same run
    expect(textPieces({ text: 'ĸ­e', runs: [[0, 1, dejaVu, 0, 0, 1], [1, 2, '', 0, 0, 2]] }, segoe)[0].segoe!.next).toBe('e');
    expect(textPieces({ text: 'ĸ中', runs: [[0, 1, dejaVu, 0, 0, 1], [1, 1, 'fonts/other.ttf']] }, segoe)[0].segoe!.next).toBe('');
    // a .notdef piece at Segoe UI's advance (no font has the character in bold)
    expect(textPieces({ text: 'ỽ', runs: [[0, 1, '', 1, 0, 1]] }, segoe)[0]).toMatchObject({ notdef: true, segoe: { next: '' } });
  });
});

// Item L2k7: the parts of Selawik's drawing of a character Segoe UI has and Selawik composes (its glyphs, and a
// composite's components), each moved where Segoe UI's glyph has that ink: "place" lines, which the page reads only.
describe('segoeParts', () => {
  const regular = segoePairs(table, 'fonts/selawik/selawk.ttf');
  const bold = segoePairs(table, 'fonts/selawik/selawkb.ttf');

  it('has the parts of the characters whose drawing is moved', () => {
    /** Each "place" line of a file of Selawik, by its character. */
    const places = (file: string) => {
      const result = new Map<string, string>();
      let mine = false;
      for (const line of table.split('\n')) {
        if (line.startsWith('font ')) mine = line.slice(5).trim() === file;
        else if (mine && line.startsWith('place ')) result.set(String.fromCodePoint(parseInt(line.split(' ')[1], 16)), line);
      }
      return result;
    };
    // most of the "char" lines' characters (190, 191 and 189): the others are drawn where Segoe UI has the ink already;
    // and (item L2k9) 138 of the "other" lines' characters in each weight, and (item L2k14) the 36 with a hook above or
    // an inverted breve, with DejaVu Sans's mark (item L2k16: but "ỉ" and "Ỉ", with Noto Sans's); and (item L2k15) 54, 49 and 56 of those without a decomposition, and
    // (item L2k17) 15, 12 and 15 with a part turned, mirrored or scaled; and (item L2k18) 48, 58 and 47 of those still
    // drawn whole in another font, as one glyph of DejaVu Sans, Noto Sans or Inter moved, and (item L2k20) 52, 59 and 50
    // with Fira Sans too, a glyph scaled or a composite's glyphs each placed; and (item L2k11) the 6 ligatures Selawik's
    // letters draw, "♯" and "ﬅ" in each weight, and 740 Greek and Cyrillic letters in bold (item L2k24: 741, and 739 in
    // regular and in light), and (item L2k26) 1163, 1158 and 1168 Armenian, Georgian, IPA and signs (item L2k29: 1166,
    // 1163 and 1170, a glyph scaled further where none was nearer: "Ւ"; item L2k31: 1174, 1172 and 1175, a glyph put on
    // Segoe UI's box or of Noto Sans Symbols: "Կ", "ↇ"; item L2k32: and the bold "Ϫ", of Noto Sans Coptic; item L2k27:
    // 740, 743 and 740 Greek and Cyrillic, a glyph scaled to Segoe UI's box where none was nearer: "ꙓ", the bold "ϗ ѵ")
    expect([places('selawk.ttf').size, places('selawkb.ttf').size, places('selawkl.ttf').size]).toEqual([
      160 + 174 + 54 + 15 + 52 + 8 + 740 + 1174,
      167 + 174 + 49 + 12 + 59 + 8 + 743 + 1173,
      171 + 174 + 56 + 15 + 50 + 8 + 740 + 1175,
    ]);
    // "ố": Selawik's "ô" (its "o" and circumflex) and the acute, which Segoe UI puts on the circumflex's right and not
    // above it; "ǎ": the "a" 8 units to the left, as Segoe UI's first component
    expect(segoeParts(regular, 'ố')).toEqual({
      ids: [182, 320],
      parts: [
        { id: 180, x: 0, y: 0 },
        { id: 324, x: 998, y: -30 },
        { id: 320, x: 1254, y: 124 },
      ],
    });
    expect(segoeParts(regular, 'ǎ')!.parts[0]).toEqual({ id: 116, x: -8, y: 0 });
    // "ď" in bold: Selawik's one glyph as its "d" and its hook, the hook where Segoe UI's is
    expect(segoeParts(bold, 'ď')).toEqual({ ids: [135], parts: [{ id: 133, x: 0, y: 0 }, { id: 337, x: 1620, y: 0 }] });
    // none for a character whose drawing stays ("ľ", "ŝ") or that is not a "char" line's ("a")
    for (const c of 'ľŝa') expect(segoeParts(regular, c), c).toBeUndefined();
    // the reader of the pairs and of the differences does not see them
    expect(onlyPairs(regular).size).toBe(3990);
    expect([...regular.keys()].filter((key) => key.length === 1)).toHaveLength(11);
  });

  it('puts the parts in place of the glyphs HarfBuzz shapes the character in, when it is alone in them', () => {
    // "ốV" as HarfBuzz shapes it in Selawik: its "ô" (1104) and the acute on it, then the "V"
    const shaped = [
      { id: 182, cluster: 0, advance: 1104, dx: 0, dy: 0 },
      { id: 320, cluster: 0, advance: 0, dx: -154, dy: 576 },
      { id: 104, cluster: 1, advance: 1272, dx: 0, dy: 0 },
    ];
    expect(segoeComposed(regular, 'ốV', shaped)).toEqual([
      { id: 180, cluster: 0, advance: 1104, dx: 0, dy: 0, raw: 1104 },
      { id: 324, cluster: 0, advance: 0, dx: 998 - 1104, dy: -30, raw: 0 },
      { id: 320, cluster: 0, advance: 0, dx: 1254 - 1104, dy: 124, raw: 0 },
      { id: 104, cluster: 1, advance: 1272, dx: 0, dy: 0 },
    ]);
    // "ď" in bold at Segoe UI's advance (1517, Selawik's 1417), the hook placed from the start
    expect(segoeComposed(bold, 'ď', [{ id: 135, cluster: 0, advance: 1417, dx: 0, dy: 0 }])).toEqual([
      { id: 133, cluster: 0, advance: 1517, dx: 0, dy: 0, raw: 1517 },
      { id: 337, cluster: 0, advance: 0, dx: 1620 - 1517, dy: 0, raw: 0 },
    ]);
    // not where the cluster has more ("ố" and a combining grave after it), nor other glyphs: as the composition
    const more = [...shaped.slice(0, 2), { id: 329, cluster: 0, advance: 0, dx: 0, dy: 900 }];
    expect(segoeComposed(regular, 'ố̀', more)).toBe(more);
    // kerned after it on the last part, as on the last mark ("ốV" is not kerned in Segoe UI; "ǎV" is not either)
    const font: DrawFont = { family: 'Segoe UI', pointSize: 33.333333, weight: 50, italic: false };
    const face = { face: { file: 'fonts/selawik/selawk.ttf', bold: false, italic: false }, kerning: regular };
    const placed = kernedAsSegoe(face, font, 'ốV', shaped);
    expect(placed.map((g) => g.id)).toEqual([180, 324, 320, 104]);
    // at 167 pixels, each offset from the pen after the advance (Segoe UI's 1104, 90 pixels), rounded as Qt rounds it:
    // the circumflex 106 units before it (-8.6, so 81), the acute 150 after (12.2, so 102); the "V" at 90
    expect(qtGlyphPlaces(font, 2048, placed, [1104, 0, 0, 1272]).x).toEqual([0, 81, 102, 90]);
  });
});

// Item L2k7: the canvas fills the parts with the outlines of Selawik's glyphs, read from its file.
describe('trueTypeOutlines', () => {
  /** A TrueType file of 2 glyphs: none, and a square with two points off the curve at the top. */
  const file = () => {
    const glyph = new DataView(new ArrayBuffer(36));
    [1, 0, 0, 100, 100, 3, 0].forEach((v, i) => glyph.setInt16(i * 2, v));
    [1, 1, 0, 0].forEach((f, i) => glyph.setUint8(14 + i, f));
    [0, 100, 0, -100, 0, 0, 100, 0].forEach((v, i) => glyph.setInt16(18 + i * 2, v));
    const tables: [string, Uint8Array][] = [
      ['glyf', new Uint8Array(glyph.buffer)],
      ['head', (() => { const h = new DataView(new ArrayBuffer(54)); h.setInt16(50, 0); return new Uint8Array(h.buffer); })()],
      ['loca', (() => { const l = new DataView(new ArrayBuffer(6)); [0, 0, 18].forEach((v, i) => l.setUint16(i * 2, v)); return new Uint8Array(l.buffer); })()],
      ['maxp', (() => { const m = new DataView(new ArrayBuffer(6)); m.setUint16(4, 2); return new Uint8Array(m.buffer); })()],
    ];
    const bytes = new Uint8Array(12 + 16 * tables.length + tables.reduce((n, [, t]) => n + t.length, 0));
    const view = new DataView(bytes.buffer);
    view.setUint16(4, tables.length);
    let at = 12 + 16 * tables.length;
    tables.forEach(([tag, t], i) => {
      for (let k = 0; k < 4; k += 1) view.setUint8(12 + 16 * i + k, tag.charCodeAt(k));
      view.setUint32(12 + 16 * i + 8, at);
      view.setUint32(12 + 16 * i + 12, t.length);
      bytes.set(t, at);
      at += t.length;
    });
    return bytes;
  };

  it("reads a simple glyph's outline, the points off the curve as quadratic curves", () => {
    const outlines = trueTypeOutlines(file(), [1, 0, 7]);
    // the line along the bottom, a curve to between the two points off it, a curve back to the start
    expect(outlines.get(1)).toEqual([0, 0, 0, 1, 100, 0, 2, 100, 100, 50, 100, 2, 0, 100, 0, 0, 4]);
    // a glyph without points, none for one the file has not
    expect(outlines.get(0)).toEqual([]);
    expect(outlines.has(7)).toBe(false);
  });
});

// Item L2k9: the characters Selawik has not nor composes that its glyphs can draw ("ạ" as its "a" and the full stop,
// "ǆ" as "dž"), drawn so where Segoe UI's glyph has their ink, in place of DejaVu Sans's glyph: "place" lines too.
describe('the "other" characters drawn as Selawik’s parts', () => {
  const regular = segoePairs(table, 'fonts/selawik/selawk.ttf');
  const segoe: DrawFont = { family: 'Segoe UI', pointSize: 10, weight: 50, italic: false };
  const dejaVu = 'fonts/dejavu/DejaVuSans.ttf';

  it('has their parts, after the .notdef Selawik shapes them in', () => {
    // "ạ": Selawik's "a" where it is, and the full stop where Segoe UI's dot below is
    expect(segoeParts(regular, 'ạ')).toEqual({ ids: [0], parts: [{ id: 116, x: 0, y: 0 }, { id: 259, x: 300, y: -294 }] });
    for (const c of 'ạợǆŉḌ') expect(segoeDrawnAsParts(regular, c), c).toBe(true);
    // not a character of a "char" line (drawn as Selawik's composition, item L2k7); nor "ƭ" in bold, whose DejaVu Sans
    // glyph is nearer than any (item L2k18; "Ʋ" in the regular until item L2k20)
    expect(segoeDrawnAsParts(regular, 'ố')).toBe(false);
    expect(segoeDrawnAsParts(segoePairs(table, 'fonts/selawik/selawkb.ttf'), 'ƭ')).toBe(false);
  });

  // Item L2k14: the hook above and the inverted breve, which no glyph of Selawik draws, as DejaVu Sans's glyph of the
  // mark ("d698"), where Segoe UI has its ink, on Selawik's base
  it('has a mark of DejaVu Sans where Selawik has none', () => {
    expect(segoeParts(regular, 'ả')).toEqual({ ids: [0], parts: [{ id: 116, x: 0, y: 0 }, { id: 698, x: 972, y: -86, file: dejaVu }] });
    expect(segoeParts(regular, 'Ȃ')!.parts[1]).toEqual({ id: 706, x: 1120, y: 168, file: dejaVu });
    for (const c of 'ảởȃẢỷ') expect(segoeDrawnAsParts(regular, c), c).toBe(true);
    // only where the page has that file (`has`); the others whatever it has
    expect(segoeDrawnAsParts(regular, 'ả', (file) => file !== dejaVu)).toBe(false);
    expect(segoeDrawnAsParts(regular, 'ạ', () => false)).toBe(true);
    // "ở": its horn as Selawik's right single quotation mark, its hook DejaVu Sans's
    expect(segoeParts(regular, 'ở')!.parts.map((p) => p.file ?? 'selawik')).toEqual(['selawik', 'selawik', dejaVu]);
    // the part keeps its file in the glyphs the PDF and the SVG draw
    const advance = segoeAdvance(regular, 'ả')!;
    expect(segoeOther(regular, 'ả', '', [{ id: 0, cluster: 0, advance: 1322, dx: 0, dy: 0 }], 2048)).toEqual([
      { id: 116, cluster: 0, advance, dx: 0, dy: 0, raw: advance, parts: 2 },
      { id: 698, cluster: 0, advance: 0, dx: 972 - advance, dy: -86, raw: 0, file: dejaVu },
    ]);
  });

  // Item L2k15: a letter without a decomposition as Selawik's letter and what tells it apart, where Segoe UI has them
  it('has the letters without a decomposition that Selawik’s glyphs draw', () => {
    // "ƀ": Selawik's "b" and the hyphen where Segoe UI's stroke is; "ȸ": its "d" and "b"; "ǀ": its "|"
    expect(segoeParts(regular, 'ƀ')).toEqual({ ids: [0], parts: [{ id: 127, x: 0, y: 10 }, { id: 275, x: -112, y: 748 }] });
    expect(segoeParts(regular, 'ȸ')!.parts.length).toBe(2);
    expect(segoeParts(regular, 'ǀ')).toEqual({ ids: [0], parts: [{ id: 307, x: 0, y: 0 }] });
    for (const c of 'ƀƁƇƉƗƵǀǁǃȸȹỺỻ') expect(segoeDrawnAsParts(regular, c), c).toBe(true);
    // not as another letter that looks like it ("ĸ", "ẞ"; "Ⱥ" not as "A"): one glyph of another font (item L2k18)
    for (const c of 'ĸẞȺ') expect(segoeParts(regular, c)!.parts.every((p) => p.file && !p.file.includes('selawik')), c).toBe(true);
  });

  // Item L2k17: a part turned, mirrored or scaled, with its scale after its place ("a b c d")
  it('has the letters drawn with a part turned, mirrored or scaled', () => {
    // "ǝ": Selawik's "e" turned; "Ǝ": its "E" mirrored; "ª": its "a" smaller; "Ɇ": its "E" and its "/" (a mirrored "\")
    expect(segoeParts(regular, 'ǝ')).toEqual({ ids: [0], parts: [{ id: 137, x: 1071, y: 981, m: [-1, 0, 0, -1] }] });
    expect(segoeParts(regular, 'Ǝ')).toEqual({ ids: [0], parts: [{ id: 23, x: 1038, y: 0, m: [-1, 0, 0, 1] }] });
    expect(segoeParts(regular, 'ª')).toEqual({ ids: [0], parts: [{ id: 116, x: 11, y: 716, m: [0.75, 0, 0, 0.75] }] });
    expect(segoeParts(regular, 'Ɇ')).toEqual({ ids: [0], parts: [{ id: 23, x: 0, y: 0 }, { id: 250, x: 909, y: 72, m: [-1, 0, 0, 1] }] });
    // a part with a scale between two without: the numbers after it read as before
    const pairs = segoePairs('font a.ttf\nplace 41 0 : 1 2 3 ; 4 5 6 -1 0 0 1 ; d7 8 9\n', 'a.ttf');
    expect(segoeParts(pairs, 'A')!.parts).toEqual([
      { id: 1, x: 2, y: 3 },
      { id: 4, x: 5, y: 6, m: [-1, 0, 0, 1] },
      { id: 7, x: 8, y: 9, file: 'fonts/dejavu/DejaVuSans.ttf' },
    ]);
    for (const c of 'ǝƎƆɅƜƧƨƛƐƹªºȻɆɇ') expect(segoeDrawnAsParts(regular, c), c).toBe(true);
    // the part keeps its scale in the glyphs the PDF and the SVG draw
    const advance = segoeAdvance(regular, 'ǝ')!;
    expect(segoeOther(regular, 'ǝ', '', [{ id: 0, cluster: 0, advance: 1322, dx: 0, dy: 0 }], 2048)).toEqual([
      { id: 137, cluster: 0, advance, dx: 1071, dy: 981, raw: advance, parts: 1, m: [-1, 0, 0, -1] },
    ]);
    // the outline scaled: a line, a quadratic and a cubic curve, each point; the close as it is (item L2k19: mirrored,
    // each contour the other way, from its last point)
    expect(Array.from(scaledOutline(Float32Array.from([0, 1, 2, 1, 3, 4, 2, 5, 6, 7, 8, 3, 1, 1, 2, 2, 3, 3, 4]), [-1, 0, 0, 1], (v) => Float32Array.from(v)))).toEqual([
      0, -3, 3, 3, -2, 2, -1, 1, -7, 8, 2, -5, 6, -3, 4, 1, -1, 2, 4,
    ]);
    expect(scaledOutline([0, 1, 2, 1, 3, 4, 2, 5, 6, 7, 8, 3, 1, 1, 2, 2, 3, 3, 4], [1, 0, 0.5, 1], (v) => v)).toEqual([
      0, 2, 2, 1, 5, 4, 2, 8, 6, 11, 8, 3, 1.5, 1, 3, 2, 4.5, 3, 4,
    ]);
    expect(scaledOutline([0, 10, 20, 4], [0.5, 0, 0, -1], (v) => v)).toEqual([0, 5, -20, 4]);
  });

  it('puts the parts in place of Selawik’s .notdef, at Segoe UI’s advance, the kerning on the last', () => {
    const advance = segoeAdvance(regular, 'ạ')!;
    const glyphs = segoeOther(regular, 'ạ', '', [{ id: 0, cluster: 0, advance: 1322, dx: 0, dy: 0 }], 2048);
    expect(glyphs).toEqual([
      { id: 116, cluster: 0, advance, dx: 0, dy: 0, raw: advance, parts: 2 },
      { id: 259, cluster: 0, advance: 0, dx: 300 - advance, dy: -294, raw: 0 },
    ]);
    // a glyph that is not the .notdef (another font) stays as item L2k5 has it
    expect(segoeOther(regular, 'ạ', '', [{ id: 5, cluster: 0, advance: 1100, dx: 0, dy: 0 }], 2048)).toEqual([
      { id: 5, cluster: 0, advance, dx: 0, dy: 0, raw: advance },
    ]);
  });

  it('cuts the engine’s piece where its characters are drawn as parts, in the text’s own font', () => {
    const partsOf = (f: DrawFont, ch: string) => segoeDrawnAsParts(regular, ch) && f === segoe;
    // "Aạ₷e": "ạ₷" measured as Segoe UI's glyphs, drawn in DejaVu Sans by the engine's piece (item L2k31: "₷", as
    // "Ա", "Ւ" and "Կ" were, has no line)
    const pieces = textPieces({ text: 'Aạ₷e', runs: [[0, 1, ''], [1, 2, dejaVu, 0, 0, 3], [3, 1, '', 0, 0, 2]] }, segoe, partsOf);
    expect(pieces.map((p) => [p.text, p.font.family, p.segoe ? p.segoe.next : null, Boolean(p.joined), Boolean(p.parts)])).toEqual([
      ['A', 'Segoe UI', null, false, false],
      ['ạ', 'Segoe UI', '₷', true, true],
      ['₷', dejaVu, 'e', true, false],
      ['e', 'Segoe UI', null, true, false],
    ]);
    expect(pieces[0].next).toBe('ạ');
    // as before without partsOf, or with no character drawn so
    expect(textPieces({ text: 'ạ', runs: [[0, 1, dejaVu, 0, 0, 1]] }, segoe).map((p) => p.font.family)).toEqual([dejaVu]);
    expect(textPieces({ text: '₷', runs: [[0, 1, dejaVu, 0, 0, 1]] }, segoe, partsOf).map((p) => p.font.family)).toEqual([dejaVu]);
  });
});

// Item L2k18: a character no piece of Selawik draws nearer ("Ʒ", "ĸ", "Ỽ") as one glyph of DejaVu Sans, Noto Sans or
// Inter, moved where Segoe UI's glyph has its ink; Noto Sans and Inter cut to those glyphs, downloaded only for a text
// with such a character.
describe('the "other" characters drawn as one glyph of another free font', () => {
  const regular = segoePairs(table, 'fonts/selawik/selawk.ttf');
  const bold = segoePairs(table, 'fonts/selawik/selawkb.ttf');
  const inter = 'fonts/segoe-parts/Inter-Regular.ttf';
  const segoe: DrawFont = { family: 'Segoe UI', pointSize: 10, weight: 50, italic: false };

  it('has the glyph and where it is, of its file', () => {
    // "Ʒ": Inter's, 152 units to the left and 56 down; "Ǯ": Inter's "Ʒ" and caron (a composite, as its glyphs)
    expect(segoeParts(regular, 'Ʒ')).toEqual({ ids: [0], parts: [{ id: 2334, x: -152, y: -56, file: inter }] });
    expect(segoeParts(regular, 'Ǯ')!.parts).toEqual([
      { id: 2334, x: -160, y: -56, file: inter },
      { id: 2702, x: 117, y: 316, file: inter },
    ]);
    for (const c of 'ĸſẞƷǮỼỽ') expect(segoeDrawnAsParts(regular, c), c).toBe(true);
    // each weight its own file: in bold, Noto Sans's and Inter's bold (item L2k20: "ĸ" Fira Sans's, "Ỽ" Inter's scaled)
    expect(segoeParts(bold, 'ƕ')!.parts.map((p) => p.file)).toEqual(['fonts/segoe-parts/NotoSans-Bold.ttf']);
    expect(segoeParts(bold, 'Ỽ')!.parts.map((p) => p.file)).toEqual(['fonts/segoe-parts/Inter-Bold.ttf']);
    expect(segoeParts(bold, 'ĸ')!.parts.map((p) => p.file)).toEqual(['fonts/segoe-parts/FiraSans-Bold.ttf']);
    // only where the page has that file
    expect(segoeDrawnAsParts(regular, 'Ʒ', (file) => file !== inter)).toBe(false);
  });

  it('names the files the engine knows not, as their own', () => {
    expect(segoePartFace(inter)).toEqual({ file: inter, bold: false, italic: false });
    expect(segoePartFace('fonts/segoe-parts/NotoSans-Bold.ttf')).toEqual({ file: 'fonts/segoe-parts/NotoSans-Bold.ttf', bold: true, italic: false });
    // DejaVu Sans is the engine's; any other file is not one of them
    expect(segoePartFace('fonts/dejavu/DejaVuSans.ttf')).toBeNull();
    expect(segoePartFace('fonts/segoe-parts/Other.ttf')).toBeNull();
    // the cut files have the glyphs the table names, in their em (Noto Sans's 1000, Inter's 2048)
    for (const [file, pairs] of [
      ['NotoSans-Regular.ttf', regular],
      ['Inter-Regular.ttf', regular],
      ['NotoSans-Bold.ttf', bold],
      ['Inter-Bold.ttf', bold],
    ] as const) {
      const ids = [...segoePartFilesByChar(pairs).keys()].flatMap((ch) => segoeParts(pairs, ch)!.parts.filter((p) => p.file?.endsWith(file)).map((p) => p.id));
      expect(ids.length, file).toBeGreaterThan(5);
      const outlines = trueTypeOutlines(readFileSync(`tools/leve/engine/fonts/segoe-parts/${file}`), ids);
      for (const id of ids) expect(outlines.get(id)?.length, `${file} ${id}`).toBeGreaterThan(0);
    }
  });

  it('downloads a file only for a page with a text that draws with it', () => {
    const byChar = segoePartFilesByChar(regular);
    expect(byChar.get('Ʒ')).toEqual([inter]);
    // not a character drawn with Selawik's or DejaVu Sans's glyphs alone
    for (const c of 'ạảƀǝƅa') expect(byChar.has(c), c).toBe(false);
    const page = (text: string): DrawPage =>
      ({ states: { 0: { font: segoe } }, item: { datas: [{ state: 0, texts: [{ text }] }], children: [] } }) as unknown as DrawPage;
    const of = (font: DrawFont) => (font.family === 'Segoe UI' ? byChar : null);
    // (item L2k20: "ẞ" Fira Sans's, "ĸ" DejaVu Sans's scaled)
    expect(segoePartFilesOfPage(page('Ʒ ĸ ẞ'), of)).toEqual([inter, 'fonts/segoe-parts/FiraSans-Regular.ttf']);
    expect(segoePartFilesOfPage(page('ạ ả ǝ ƅ Abc'), of)).toEqual([]);
    expect(segoePartFilesOfPage(page('Ʒ'), () => null)).toEqual([]);
  });

  it('cuts a .notdef piece too where its characters are drawn so ("Ỽ" in bold, which no font of the engine has)', () => {
    const font: DrawFont = { ...segoe, weight: 75 };
    const partsOf = (f: DrawFont, ch: string) => segoeDrawnAsParts(bold, ch) && f === font;
    const pieces = textPieces({ text: 'AỼ\u{10FFFD}', runs: [[0, 1, ''], [1, 3, '', 1, 0, 3]] }, font, partsOf);
    expect(pieces.map((p) => [p.text, p.notdef, Boolean(p.parts)])).toEqual([
      ['A', false, false],
      ['Ỽ', false, true],
      ['\u{10FFFD}', true, false],
    ]);
  });
});

// Item L2k20: a character item L2k18 left over 40 units of 2048 from Segoe UI's ink box, as Fira Sans's glyph, a glyph
// scaled to Segoe UI's box, or a composite's glyphs each placed where Segoe UI has it ("ẛ": the long s and the dot).
describe('the "other" characters drawn with Fira Sans, scaled or as their glyphs', () => {
  const regular = segoePairs(table, 'fonts/selawik/selawk.ttf');
  const bold = segoePairs(table, 'fonts/selawik/selawkb.ttf');
  const fira = 'fonts/segoe-parts/FiraSans-Regular.ttf';
  const inter = 'fonts/segoe-parts/Inter-Regular.ttf';

  it('has the glyph, its file and its scale', () => {
    // "ẞ": Fira Sans's, 0.95 as wide; in bold, Fira Sans bold's as it is
    expect(segoeParts(regular, 'ẞ')).toEqual({ ids: [0], parts: [{ id: 252, x: -18, y: 0, file: fira, m: [0.95, 0, 0, 1] }] });
    expect(segoeParts(bold, 'ẞ')!.parts).toEqual([{ id: 252, x: 0, y: 0, file: 'fonts/segoe-parts/FiraSans-Bold.ttf' }]);
    // "Ƽ": Noto Sans's, 0.85 as wide
    expect(segoeParts(regular, 'Ƽ')!.parts).toEqual([{ id: 904, x: 34, y: -16, file: 'fonts/segoe-parts/NotoSans-Regular.ttf', m: [0.85, 0, 0, 1] }]);
    // "ẛ": Inter's long s and dot above, each a part (before, the two moved as one)
    expect(segoeParts(regular, 'ẛ')!.parts).toEqual([
      { id: 646, x: -66, y: -18, file: inter },
      { id: 2700, x: -47, y: 254, file: inter },
    ]);
    for (const c of 'ẞƼẛɈƽ') expect(segoeDrawnAsParts(regular, c), c).toBe(true);
    expect(segoePartFace(fira)).toEqual({ file: fira, bold: false, italic: false });
    expect(segoePartFace('fonts/segoe-parts/FiraSans-Bold.ttf')).toEqual({ file: 'fonts/segoe-parts/FiraSans-Bold.ttf', bold: true, italic: false });
  });

  it('cuts Fira Sans to the glyphs the table names, and downloads it only with a text that draws with it', () => {
    for (const [file, pairs] of [
      ['FiraSans-Regular.ttf', regular],
      ['FiraSans-Bold.ttf', bold],
    ] as const) {
      const ids = [...segoePartFilesByChar(pairs).keys()].flatMap((ch) => segoeParts(pairs, ch)!.parts.filter((p) => p.file?.endsWith(file)).map((p) => p.id));
      expect(ids.length, file).toBeGreaterThan(3);
      const outlines = trueTypeOutlines(readFileSync(`tools/leve/engine/fonts/segoe-parts/${file}`), ids);
      for (const id of ids) expect(outlines.get(id)?.length, `${file} ${id}`).toBeGreaterThan(0);
    }
    const byChar = segoePartFilesByChar(regular);
    const segoe: DrawFont = { family: 'Segoe UI', pointSize: 10, weight: 50, italic: false };
    const page = (text: string): DrawPage =>
      ({ states: { 0: { font: segoe } }, item: { datas: [{ state: 0, texts: [{ text }] }], children: [] } }) as unknown as DrawPage;
    const of = (font: DrawFont) => (font.family === 'Segoe UI' ? byChar : null);
    expect(segoePartFilesOfPage(page('ẞ'), of)).toEqual([fira]);
    expect(segoePartFilesOfPage(page('ĸ Ʒ'), of).sort()).toEqual([inter]);
  });
});

// Item L2k21: "ȴ" and "Ɉ", which items L2k18 and L2k20 left over 100 units of 2048 from Segoe UI's ink box, drawn with
// Selawik's pieces, one scaled apart in width and height: "ȴ" its "l" stretched along the stem and a flattened "o" for
// the loop, "Ɉ" its "J" lowered onto the baseline (0.76 of its height) and a stroke.
describe('"ȴ" and "Ɉ" drawn with Selawik’s pieces scaled in width and height', () => {
  const regular = segoePairs(table, 'fonts/selawik/selawk.ttf');
  const bold = segoePairs(table, 'fonts/selawik/selawkb.ttf');
  const light = segoePairs(table, 'fonts/selawik/selawkl.ttf');

  it('has the pieces and their scales, of no other file', () => {
    expect(segoeParts(regular, 'ȴ')).toEqual({
      ids: [0],
      parts: [
        { id: 167, x: 0, y: -482, m: [1, 0, 0, 1.32] },
        { id: 180, x: 253, y: -411, m: [0.55, 0, 0, 0.4] },
      ],
    });
    expect(segoeParts(light, 'ȴ')!.parts).toEqual([
      { id: 167, x: 0, y: -454, m: [1, 0, 0, 1.3] },
      { id: 180, x: 215, y: -398, m: [0.5, 0, 0, 0.35] },
    ]);
    expect(segoeParts(bold, 'Ɉ')!.parts).toEqual([
      { id: 48, x: -38, y: 344, m: [1.05, 0, 0, 0.76] },
      { id: 335, x: 132, y: 0 },
    ]);
    expect(segoeParts(regular, 'Ɉ')!.parts.map((p) => [p.id, p.file, p.m])).toEqual([
      [48, undefined, [1.05, 0, 0, 0.76]],
      [335, undefined, undefined],
    ]);
    for (const [pairs, c] of [[regular, 'ȴ'], [light, 'ȴ'], [regular, 'Ɉ'], [bold, 'Ɉ']] as const) {
      expect(segoeDrawnAsParts(pairs, c), c).toBe(true);
      expect(segoePartFilesByChar(pairs).has(c), c).toBe(false);
    }
    // "ȴ" in bold stays as item L2k20 had it (Noto Sans bold's, 1.2 as big: within 100 already)
    expect(segoeParts(bold, 'ȴ')!.parts.map((p) => [p.file, p.m])).toEqual([['fonts/segoe-parts/NotoSans-Bold.ttf', [1.2, 0, 0, 1.2]]]);
  });

  it('puts the stretched pieces in place of Selawik’s .notdef with their scale', () => {
    const advance = segoeAdvance(regular, 'ȴ')!;
    expect(segoeOther(regular, 'ȴ', '', [{ id: 0, cluster: 0, advance: 1322, dx: 0, dy: 0 }], 2048)).toEqual([
      { id: 167, cluster: 0, advance, dx: 0, dy: -482, raw: advance, parts: 2, m: [1, 0, 0, 1.32] },
      { id: 180, cluster: 0, advance: 0, dx: 253 - advance, dy: -411, raw: 0, m: [0.55, 0, 0, 0.4] },
    ]);
  });
});

// Item L2k19: the stroke of "Ⱥ", "Ȼ", "ȼ" and "Ⱦ", longer and less steep in Segoe UI than Selawik's "/" (a mirrored "\"),
// as the "/" made longer with its ends level and as thick across, and "Ɛ" and "ƹ" as a wider mirrored "3".
describe('the stroke made longer and the wider mirrored "3"', () => {
  const regular = segoePairs(table, 'fonts/selawik/selawk.ttf');
  const bold = segoePairs(table, 'fonts/selawik/selawkb.ttf');
  const light = segoePairs(table, 'fonts/selawik/selawkl.ttf');

  it('has the pieces with their scale, the stroke’s slanted, of no other file', () => {
    expect(segoeParts(light, 'Ⱥ')!.parts).toEqual([
      { id: 2, x: 0, y: 0 },
      { id: 250, x: 825, y: 71, m: [-1.0958, 0, 0.2058, 1.05] },
    ]);
    expect(segoeParts(light, 'Ɛ')!.parts).toEqual([{ id: 236, x: 1133, y: 0, m: [-1.15, 0, 0, 1] }]);
    expect(segoeParts(regular, 'ȼ')!.parts).toEqual([
      { id: 128, x: -10, y: 10 },
      { id: 250, x: 895, y: -13, m: [-1.0986, 0, 0.0704, 0.85] },
    ]);
    expect(segoeParts(bold, 'Ⱦ')!.parts).toEqual([
      { id: 86, x: 0, y: 0 },
      { id: 250, x: 1042, y: 64, m: [-1.1, 0, 0.1587, 1] },
    ]);
    for (const [pairs, c] of [[light, 'Ⱥ'], [light, 'Ȼ'], [light, 'Ɛ'], [regular, 'Ɛ'], [regular, 'ƹ'], [regular, 'Ⱦ'], [bold, 'ȼ']] as const) {
      expect(segoeDrawnAsParts(pairs, c), c).toBe(true);
      expect(segoePartFilesByChar(pairs).has(c), c).toBe(false);
    }
    // "Ⱥ" in regular and bold stays as items L2k18 and L2k20 had it (Inter's and Fira Sans's, within 40 already)
    expect(segoeParts(regular, 'Ⱥ')!.parts.map((p) => p.file)).toEqual(['fonts/segoe-parts/Inter-Regular.ttf']);
    expect(segoeParts(bold, 'Ⱥ')!.parts.map((p) => p.file)).toEqual(['fonts/segoe-parts/FiraSans-Bold.ttf']);
  });

  it('draws a mirrored part’s contours the other way, so a path of the text filled nonzero keeps the ink both cover', () => {
    // a square drawn counter-clockwise, mirrored: clockwise, then turned back
    const square = [0, 0, 0, 1, 10, 0, 1, 10, 10, 1, 0, 10, 4];
    const area = (o: number[]) => {
      let sum = 0;
      const pts: number[][] = [];
      for (let i = 0; i < o.length; ) {
        const op = o[i++];
        const n = [2, 2, 4, 6, 0][op];
        if (n) pts.push([o[i + n - 2], o[i + n - 1]]);
        i += n;
      }
      for (let k = 0; k < pts.length; k += 1) sum += pts[k][0] * pts[(k + 1) % pts.length][1] - pts[(k + 1) % pts.length][0] * pts[k][1];
      return sum / 2;
    };
    expect(area(square)).toBe(100);
    expect(area(scaledOutline(square, [-1, 0, 0, 1], (v) => v))).toBe(100);
    expect(area(scaledOutline(square, [-1.1, 0, 0.2, 1], (v) => v))).toBeCloseTo(110);
    expect(area(scaledOutline(square, [-1, 0, 0, -1], (v) => v))).toBe(100);
  });
});

// Item L2k22: the parts of items L2k9 and L2k15 still over 100 units of 2048 from Segoe UI's ink box, with other ways
// of PIECES_LATER: Selawik's macron at 0.65 of its length (Segoe UI's is shorter) and the marks placed where Segoe UI's
// are ("="), "ŉ" with the apostrophe and the "n" apart, "Ǉ" with the "J" lowered onto the baseline, the letter scaled
// ("Ƃ"), the hook as the comma below mirrored ("Ʈ"), or item L2k15's own way with the nearest box ("Ƒ" in light).
describe('the parts of items L2k9 and L2k15 nearer Segoe UI’s ink', () => {
  const regular = segoePairs(table, 'fonts/selawik/selawk.ttf');
  const bold = segoePairs(table, 'fonts/selawik/selawkb.ttf');
  const light = segoePairs(table, 'fonts/selawik/selawkl.ttf');

  it('has the new parts, of no other file', () => {
    expect(segoeParts(regular, 'ŉ')).toEqual({ ids: [0], parts: [{ id: 254, x: -120, y: 1229 }, { id: 174, x: 82, y: 50 }] });
    expect(segoeParts(regular, 'Ǉ')!.parts).toEqual([{ id: 51, x: 0, y: 0 }, { id: 48, x: 994, y: 350, m: [1.05, 0, 0, 0.76] }]);
    expect(segoeParts(regular, 'Ḳ')!.parts).toEqual([{ id: 49, x: 0, y: 0 }, { id: 259, x: 402, y: -296 }]);
    expect(segoeParts(regular, 'Ḻ')!.parts).toEqual([{ id: 51, x: 0, y: 0 }, { id: 331, x: 837, y: -1416, m: [0.65, 0, 0, 1] }]);
    expect(segoeParts(regular, 'Ƃ')!.parts).toEqual([{ id: 127, x: 32, y: 21, m: [0.95, 0, 0, 0.8] }, { id: 347, x: 138, y: 94 }]);
    expect(segoeParts(bold, 'ứ')!.parts.map((p) => p.m)).toEqual([undefined, [0.7, 0, 0, 0.7], undefined]);
    expect(segoeParts(light, 'Ƒ')!.parts).toEqual([{ id: 32, x: 0, y: 0 }, { id: 341, x: -148, y: 94 }]);
    for (const [pairs, c] of [[regular, 'ŉ'], [regular, 'Ǉ'], [regular, 'Ǌ'], [regular, 'ṯ'], [bold, 'Ḹ'], [bold, 'ỻ'], [light, 'ȶ'], [light, 'ẕ'], [light, 'Ʈ']] as const) {
      expect(segoeDrawnAsParts(pairs, c), c).toBe(true);
      expect(segoePartFilesByChar(pairs).has(c), c).toBe(false);
    }
  });

  it('starts a character’s text in the PDF at the part on the line, or at an invisible copy of a scaled letter', () => {
    const textOf = (pairs: Map<string, number>, c: string) => {
      const glyphs = segoeOther(pairs, c, '', [{ id: 0, cluster: 0, advance: 1000, dx: 0, dy: 0 }], 2048)!;
      return segoeTextParts(glyphs, glyphs[0].raw);
    };
    // "ŉ": the "n" on the line, not the raised apostrophe nearer the start
    expect(textOf(regular, 'ŉ')).toEqual({ first: 1, rest: [0], scaled: [], copy: false });
    // "Ḻ": the "L", the macron below a path
    expect(textOf(regular, 'Ḻ')).toEqual({ first: 0, rest: [], scaled: [1], copy: false });
    // "Ƃ": the "b" scaled, its invisible copy at the start, then the macron
    expect(textOf(regular, 'Ƃ')).toEqual({ first: 0, rest: [1], scaled: [0], copy: true });
    // every part with a scale, as item L2k17's "ǝ"
    expect(textOf(regular, 'ǝ')).toEqual({ first: 0, rest: [], scaled: [0], copy: true });
    // item L2k9's "ợ": the "o", then the horn and the dot below
    expect(textOf(regular, 'ợ').first).toBe(0);
  });
});

// Item L2k23: the light "Ɋ" and "ƴ", which item L2k22 left over 100 units of 2048 from Segoe UI's ink box: "Ɋ" (a capital
// small q with a hook tail) as Selawik's "O" narrower and its dotless "j" mirrored and smaller, the stem and its hook;
// the thin hook of the light "ƴ" as Selawik's acute on the arm.
describe('the light "Ɋ" and "ƴ" nearer Segoe UI’s ink', () => {
  const regular = segoePairs(table, 'fonts/selawik/selawk.ttf');
  const bold = segoePairs(table, 'fonts/selawik/selawkb.ttf');
  const light = segoePairs(table, 'fonts/selawik/selawkl.ttf');

  it('has the new pieces, of no other file', () => {
    expect(segoeParts(light, 'Ɋ')).toEqual({
      ids: [0],
      parts: [
        { id: 64, x: 10, y: 0, m: [0.9, 0, 0, 1] },
        { id: 164, x: 1401, y: 36, m: [-0.85, 0, 0, 0.85] },
      ],
    });
    // the regular's too: within 40 now (item L2k22's scaled "Q" at 44)
    expect(segoeParts(regular, 'Ɋ')!.parts).toEqual([
      { id: 64, x: 9, y: 0, m: [0.9, 0, 0, 1] },
      { id: 164, x: 1445, y: 20, m: [-0.85, 0, 0, 0.85] },
    ]);
    expect(segoeParts(light, 'ƴ')!.parts).toEqual([
      { id: 224, x: 9, y: -8, m: [0.95, 0, 0, 1.05] },
      { id: 338, x: 540, y: -480 },
    ]);
    for (const [pairs, c] of [[light, 'Ɋ'], [regular, 'Ɋ'], [light, 'ƴ']] as const) {
      expect(segoeDrawnAsParts(pairs, c), c).toBe(true);
      expect(segoePartFilesByChar(pairs).has(c), c).toBe(false);
    }
    // "ƴ" in regular and bold keeps item L2k15's quotation mark (within 40 already), and "Ɋ" in bold another font's glyph
    expect(segoeParts(regular, 'ƴ')!.parts.map((p) => p.id)).toEqual([224, 254]);
    expect(segoeParts(bold, 'ƴ')!.parts.map((p) => p.id)).toEqual([224, 254]);
    expect(segoeParts(bold, 'Ɋ')!.parts.every((p) => p.file)).toBe(true);
  });

  it('starts the text in the PDF at an invisible copy of the scaled letter', () => {
    const textOf = (pairs: Map<string, number>, c: string) => {
      const glyphs = segoeOther(pairs, c, '', [{ id: 0, cluster: 0, advance: 1000, dx: 0, dy: 0 }], 2048)!;
      return segoeTextParts(glyphs, glyphs[0].raw);
    };
    expect(textOf(light, 'Ɋ')).toEqual({ first: 0, rest: [], scaled: [0, 1], copy: true });
    expect(textOf(light, 'ƴ')).toEqual({ first: 0, rest: [1], scaled: [0], copy: true });
  });
});

// Item L2k16: "ỉ" and "Ỉ", which items L2k14 to L2k23 left over 100 units of 2048 from Segoe UI's ink box: DejaVu Sans's
// hook above is some 450 units wide, Segoe UI's some 280 (on its dotless "ı" or the "I"), so they are drawn with Selawik's
// "ı" (as tall as Segoe UI's) or "I" and Noto Sans's hook above of the weight, smaller, where Segoe UI's hook is.
describe('"ỉ" and "Ỉ" nearer Segoe UI’s ink', () => {
  const regular = segoePairs(table, 'fonts/selawik/selawk.ttf');
  const bold = segoePairs(table, 'fonts/selawik/selawkb.ttf');
  const light = segoePairs(table, 'fonts/selawik/selawkl.ttf');
  const noto = (weight: string) => `fonts/segoe-parts/NotoSans-${weight}.ttf`;

  it('has Selawik’s letter and Noto Sans’s hook above, smaller', () => {
    expect(segoeParts(regular, 'ỉ')).toEqual({
      ids: [0],
      parts: [
        { id: 154, x: 0, y: 0, m: [1, 0, 0, 1.05] },
        { id: 1200, x: 730, y: 222, file: noto('Regular'), m: [0.8, 0, 0, 0.8] },
      ],
    });
    expect(segoeParts(regular, 'Ỉ')!.parts).toEqual([
      { id: 39, x: 0, y: 0 },
      { id: 1200, x: 748, y: 570, file: noto('Regular'), m: [0.8, 0, 0, 0.8] },
    ]);
    expect(segoeParts(bold, 'ỉ')!.parts[1]).toEqual({ id: 1200, x: 775, y: 305, file: noto('Bold'), m: [0.75, 0, 0, 0.75] });
    expect(segoeParts(light, 'Ỉ')!.parts[1]).toEqual({ id: 1200, x: 703, y: 570, file: noto('Light'), m: [0.8, 0, 0, 0.8] });
    // the page downloads Noto Sans's file of the weight with such a text, and draws the parts only where it has it
    for (const [pairs, weight] of [[regular, 'Regular'], [bold, 'Bold'], [light, 'Light']] as const) {
      for (const c of 'ỉỈ') {
        expect(segoePartFilesByChar(pairs).get(c), c).toEqual([noto(weight)]);
        expect(segoeDrawnAsParts(pairs, c), c).toBe(true);
        expect(segoeDrawnAsParts(pairs, c, (file) => file !== noto(weight)), c).toBe(false);
      }
    }
    // the other characters with a hook above keep DejaVu Sans's (item L2k14)
    expect(segoeParts(regular, 'ả')!.parts[1].file).toBe('fonts/dejavu/DejaVuSans.ttf');
  });

  it('starts the text in the PDF at the letter, or at an invisible copy of the scaled "ı"', () => {
    const textOf = (pairs: Map<string, number>, c: string) => {
      const glyphs = segoeOther(pairs, c, '', [{ id: 0, cluster: 0, advance: 1000, dx: 0, dy: 0 }], 2048)!;
      return segoeTextParts(glyphs, glyphs[0].raw);
    };
    expect(textOf(regular, 'ỉ')).toEqual({ first: 0, rest: [], scaled: [0, 1], copy: true });
    expect(textOf(regular, 'Ỉ')).toEqual({ first: 0, rest: [], scaled: [1], copy: false });
  });
});

// Item L2k11: "place" lines outside the Latin blocks: the Latin ligatures ("ﬁ", "ﬀ", "ﬃ", which the engine's font, Bravura
// Text, drew as no letters) as Selawik's letters, "♯" (Campania's moved by its GPOS, or DejaVu Sans's, by the script) as
// one glyph where Segoe UI has its ink, and in bold Greek and Cyrillic (DejaVu Sans's regular glyph) as a bold glyph of a
// free font, where Segoe UI Bold has its ink.
describe('the ligatures, "♯" and the bold Greek and Cyrillic nearer Segoe UI’s ink', () => {
  const regular = segoePairs(table, 'fonts/selawik/selawk.ttf');
  const bold = segoePairs(table, 'fonts/selawik/selawkb.ttf');
  const light = segoePairs(table, 'fonts/selawik/selawkl.ttf');
  // (item L2k30: the files cut to Greek and Cyrillic)
  const boldFiles = ['NotoSans', 'Inter', 'FiraSans'].map((f) => `fonts/segoe-parts/${f}-GreekCyrillic-Bold.ttf`);

  it('draws the ligatures with Selawik’s letters and "♯" with one glyph, in every weight', () => {
    for (const pairs of [regular, bold, light]) {
      for (const c of 'ﬀﬁﬂﬃﬄ') {
        const parts = segoeParts(pairs, c)!;
        expect(parts.ids, c).toEqual([0]);
        expect(parts.parts.length, c).toBe([...c.normalize('NFKD')].length);
        expect(parts.parts.every((p) => !p.file && !p.m), c).toBe(true);
      }
      expect(segoeParts(pairs, '♯')!.parts.length).toBe(1);
      expect(segoeDrawnAsParts(pairs, '♯')).toBe(true);
    }
  });

  // (item L2k24: and in regular and light, with a glyph of the weight's free fonts or DejaVu Sans's moved; item L2k26:
  // Armenian and Georgian too, below)
  it('draws Greek and Cyrillic with a glyph of the weight', () => {
    const weights: [string, Map<string, number>, string][] = [
      ['selawk.ttf', regular, 'Regular'],
      ['selawkb.ttf', bold, 'Bold'],
      ['selawkl.ttf', light, 'Light'],
    ];
    for (const [file, pairs, weight] of weights) {
      const files = ['NotoSans', 'Inter', 'FiraSans'].map((f) => `fonts/segoe-parts/${f}-GreekCyrillic-${weight}.ttf`);
      const scripts = [...others(file).keys()].filter((c) => /^[\p{sc=Greek}\p{sc=Cyrillic}]$/u.test(c));
      expect(scripts.length, file).toBeGreaterThan(500);
      const drawn = scripts.filter((c) => segoeParts(pairs, c));
      expect(drawn.length / scripts.length, file).toBeGreaterThan(0.9);
      for (const c of 'ΤΑΨωГораДЖ') {
        const parts = segoeParts(pairs, c)!.parts;
        expect(parts.every((p) => !p.file || p.file === 'fonts/dejavu/DejaVuSans.ttf' || files.includes(p.file)), `${file} ${c}`).toBe(true);
      }
      // the cut files have their glyphs
      for (const cut of files) {
        const ids = drawn.flatMap((ch) => segoeParts(pairs, ch)!.parts.filter((p) => p.file === cut).map((p) => p.id));
        const outlines = trueTypeOutlines(readFileSync(cut.replace('fonts/segoe-parts/', 'tools/leve/engine/fonts/segoe-parts/')), ids);
        for (const id of ids) expect(outlines.get(id)?.length, `${cut} ${id}`).toBeGreaterThan(0);
      }
    }
    // in bold, with a bold glyph (item L2k11)
    for (const c of 'ΤΑΨωΓГораДЖ') expect(segoeParts(bold, c)!.parts.every((p) => p.file && boldFiles.includes(p.file)), c).toBe(true);
    // "Ј" and "Ϳ" as Selawik's "J" lowered onto the baseline (Segoe UI's has no descender), "ѷ" as its "v", "r" and graves
    for (const c of 'ЈͿ') expect(segoeParts(bold, c)!.parts.map((p) => [p.file, p.m?.[3]]), c).toEqual([[undefined, 0.76]]);
    expect(segoeParts(bold, 'ѷ')!.parts.every((p) => !p.file)).toBe(true);
  });

  it('downloads the bold file for a page with bold Greek or Cyrillic', () => {
    const font: DrawFont = { family: 'Segoe UI', pointSize: 10, weight: 75, italic: false };
    const byChar = segoePartFilesByChar(bold);
    const page = (text: string): DrawPage =>
      ({ states: { 0: { font } }, item: { datas: [{ state: 0, texts: [{ text }] }], children: [] } }) as unknown as DrawPage;
    const of = (f: DrawFont) => (f.family === 'Segoe UI' ? byChar : null);
    const files = segoePartFilesOfPage(page('ΤΑ Гора'), of);
    expect(files.length).toBeGreaterThan(0);
    expect(files.every((f) => boldFiles.includes(f))).toBe(true);
    expect(segoePartFilesOfPage(page('Abc ﬁ'), of)).toEqual([]);
  });

  // Item L2k25: in a Latin text the engine draws "♯" with Bravura and "ﬅ" with Bravura Text, and the page has not DejaVu
  // Sans: their DejaVu Sans glyph comes from its cut file, downloaded for such a text only
  it('draws "♯" and "ﬅ" with DejaVu Sans’s cut file, downloaded for a Latin text with them', () => {
    const cut = 'fonts/segoe-parts/DejaVuSans.ttf';
    expect(segoePartFace(cut)).toEqual({ file: cut, bold: false, italic: false });
    const ids: number[] = [];
    for (const [pairs, chars] of [
      [regular, '♯ﬅ'],
      [bold, '♯ﬅ'],
      [light, '♯'],
    ] as const) {
      for (const c of chars) {
        const parts = segoeParts(pairs, c)!.parts;
        expect(parts.map((p) => p.file), c).toEqual([cut]);
        ids.push(...parts.map((p) => p.id));
      }
    }
    // the light "ﬅ" is Noto Sans Light's (item L2k11)
    expect(segoeParts(light, 'ﬅ')!.parts.map((p) => p.file)).toEqual(['fonts/segoe-parts/NotoSans-Light.ttf']);
    const outlines = trueTypeOutlines(readFileSync('tools/leve/engine/fonts/segoe-parts/DejaVuSans.ttf'), ids);
    for (const id of ids) expect(outlines.get(id)?.length, `${id}`).toBeGreaterThan(0);
    // no other character's of the Latin blocks, Greek or Cyrillic: the engine draws them with the whole file (item L2k26:
    // only the signs and IPA a font before DejaVu Sans has, below)
    for (const [file, pairs] of [
      ['selawk.ttf', regular],
      ['selawkb.ttf', bold],
      ['selawkl.ttf', light],
    ] as const) {
      const withCut = [...others(file).keys()].filter((c) => segoeParts(pairs, c)?.parts.some((p) => p.file === cut));
      expect(withCut.filter((c) => /^[\u0000-ɏḀ-ỿﬀ-ﬆ♯\p{sc=Greek}\p{sc=Cyrillic}]$/u.test(c)).join(''), file).toBe(file === 'selawkl.ttf' ? '♯' : '♯ﬅ');
    }
    const font: DrawFont = { family: 'Segoe UI', pointSize: 10, weight: 50, italic: false };
    const page = (text: string): DrawPage =>
      ({ states: { 0: { font } }, item: { datas: [{ state: 0, texts: [{ text }] }], children: [] } }) as unknown as DrawPage;
    const byChar = segoePartFilesByChar(regular);
    const of = (f: DrawFont) => (f.family === 'Segoe UI' ? byChar : null);
    expect(segoePartFilesOfPage(page('Fá♯ menor'), of)).toEqual([cut]);
    expect(segoePartFilesOfPage(page('ﬅo'), of)).toEqual([cut]);
    expect(segoePartFilesOfPage(page('Fá menor'), of)).toEqual([]);
  });

  // Item L2k26: Armenian, Georgian, IPA and the signs, which the page drew with DejaVu Sans's regular glyph at its origin,
  // as one glyph of a free font of the weight (Noto Sans Armenian and Noto Sans Georgian for their scripts) where Segoe
  // UI has its ink; a sign the engine may take from a font before DejaVu Sans (Campania's "₂", Bravura's "⅛"), from the
  // cut file of item L2k25, downloaded for a Latin text with it
  it('draws Armenian, Georgian, IPA and the signs with a glyph of the weight', () => {
    const cut = 'fonts/segoe-parts/DejaVuSans.ttf';
    const weights: [string, Map<string, number>, string][] = [
      ['selawk.ttf', regular, 'Regular'],
      ['selawkb.ttf', bold, 'Bold'],
      ['selawkl.ttf', light, 'Light'],
    ];
    const scripts: [string, RegExp, number][] = [
      ['Armenian', /^\p{sc=Armenian}$/u, 0.9],
      ['Georgian', /^\p{sc=Georgian}$/u, 0.95],
      ['IPA', /^\p{sc=Latin}$/u, 0.98],
      ['signs', /^\p{sc=Common}$/u, 0.95],
    ];
    for (const [file, pairs, weight] of weights) {
      const own = [...others(file)].filter(([c, o]) => c > 'ɏ' && !/^[Ḁ-ỿﬀ-ﬆ♯]$/u.test(c) && o.parts.length);
      for (const [name, script, share] of scripts) {
        const chars = own.filter(([c]) => script.test(c)).map(([c]) => c);
        const drawn = chars.filter((c) => segoeParts(pairs, c));
        expect(drawn.length / chars.length, `${file} ${name}`).toBeGreaterThan(share);
      }
      const armenian = `fonts/segoe-parts/NotoSansArmenian-${weight}.ttf`;
      const georgian = `fonts/segoe-parts/NotoSansGeorgian-${weight}.ttf`;
      // Armenian and Georgian mostly with Noto Sans Armenian's and Noto Sans Georgian's glyph, else DejaVu Sans's (from
      // its cut file for the Armenian ligatures "ﬔ ﬕ", which Bravura Text has; item L2k32: "Լ" as Selawik's "L" and "ı";
      // item L2k33: "Զ" as DejaVu Sans's glyph and two "ı")
      for (const [name, script, cutFile] of [
        ['Armenian', /^\p{sc=Armenian}$/u, armenian],
        ['Georgian', /^\p{sc=Georgian}$/u, georgian],
      ] as const) {
        const drawn = own.filter(([c]) => script.test(c) && !'ԼԶ'.includes(c) && segoeParts(pairs, c)).map(([c]) => segoeParts(pairs, c)!.parts);
        expect(drawn.every((parts) => parts.every((p) => [cutFile, cut, 'fonts/dejavu/DejaVuSans.ttf'].includes(p.file!))), `${file} ${name}`).toBe(true);
        expect(drawn.filter((parts) => parts[0].file === cutFile).length / drawn.length, `${file} ${name}`).toBeGreaterThan(0.4);
      }
      for (const c of 'Աբ') expect(segoeParts(pairs, c)!.parts.map((p) => p.file), `${file} ${c}`).toEqual([armenian]);
      for (const c of 'აბ') expect(segoeParts(pairs, c)!.parts.map((p) => p.file), `${file} ${c}`).toEqual([georgian]);
      // the signs a font before DejaVu Sans has from the cut file, the others from the whole file or a free font's
      for (const c of '₂⁴⅛') expect(segoeParts(pairs, c)?.parts.every((p) => p.file === cut || (p.file && p.file !== 'fonts/dejavu/DejaVuSans.ttf')), `${file} ${c}`).toBe(true);
      // (the cut file of DejaVu Sans: "₂ ⅺ ﬔ ﬕ" in regular; in bold and light the signs are other fonts' glyphs)
      for (const cutFile of pairs === regular ? [armenian, georgian, cut] : [armenian, georgian]) {
        const ids = own.flatMap(([c]) => segoeParts(pairs, c)?.parts.filter((p) => p.file === cutFile).map((p) => p.id) ?? []);
        expect(ids.length, cutFile).toBeGreaterThan(0);
        const outlines = trueTypeOutlines(readFileSync(cutFile.replace('fonts/segoe-parts/', 'tools/leve/engine/fonts/segoe-parts/')), ids);
        for (const id of ids) expect(outlines.get(id)?.length, `${cutFile} ${id}`).toBeGreaterThan(0);
      }
    }
    // the files a page downloads, by its texts' characters
    const font: DrawFont = { family: 'Segoe UI', pointSize: 10, weight: 50, italic: false };
    const page = (text: string): DrawPage =>
      ({ states: { 0: { font } }, item: { datas: [{ state: 0, texts: [{ text }] }], children: [] } }) as unknown as DrawPage;
    const byChar = segoePartFilesByChar(regular);
    const of = (f: DrawFont) => (f.family === 'Segoe UI' ? byChar : null);
    expect(segoePartFilesOfPage(page('H₂O'), of)).toEqual([cut]);
    expect(segoePartFilesOfPage(page('Աբ'), of)).toEqual(['fonts/segoe-parts/NotoSansArmenian-Regular.ttf']);
    expect(segoePartFilesOfPage(page('ბა'), of)).toEqual(['fonts/segoe-parts/NotoSansGeorgian-Regular.ttf']);
    expect(segoePartFace('fonts/segoe-parts/NotoSansGeorgian-Bold.ttf')).toEqual({ file: 'fonts/segoe-parts/NotoSansGeorgian-Bold.ttf', bold: true, italic: false });
  });

  // Item L2k29: where those were still over 100 units from Segoe UI's ink box, a glyph scaled further (0.4 to 2.5, one
  // scale at most twice the other): "❶" larger, "●" smaller, the tone letter "꜈" taller; "Ւ", which had no line in
  // regular, wider
  it('scales a glyph further where it was far from Segoe UI’s', () => {
    for (const [file, pairs, weight] of [
      ['selawk.ttf', regular, 'Regular'],
      ['selawkb.ttf', bold, 'Bold'],
      ['selawkl.ttf', light, 'Light'],
    ] as const) {
      const one = (c: string) => {
        const parts = segoeParts(pairs, c)!.parts;
        expect(parts.length, `${file} ${c}`).toBe(1);
        return parts[0].m!;
      };
      const ring = one('❶');
      expect(ring[0], file).toBe(ring[3]);
      expect(ring[0], file).toBeGreaterThan(1.2);
      expect(one('●')[0], file).toBeLessThan(0.8);
      expect(one('꜈')[3], file).toBeGreaterThan(1.2);
      expect(one('Ւ')[0], file).toBeGreaterThan(1.2);
      expect(segoeParts(pairs, 'Ւ')!.parts[0].file, file).toBe(`fonts/segoe-parts/NotoSansArmenian-${weight}.ttf`);
    }
  });

  // Item L2k31: where those were still over 100 units, a glyph scaled to Segoe UI's box and put on it ("Ϥ", "უ"), and
  // "ↇ ↈ", which no font before had, with Noto Sans Symbols of the weight, "♣ ♠" with Noto Sans Symbols 2
  it('puts a glyph on Segoe UI’s box where it was still far, and the roman numerals and suits of the symbol fonts', () => {
    for (const [file, pairs, weight] of [
      ['selawk.ttf', regular, 'Regular'],
      ['selawkb.ttf', bold, 'Bold'],
      ['selawkl.ttf', light, 'Light'],
    ] as const) {
      const drawn = (c: string) => segoeParts(pairs, c)!.parts;
      // ("Ϥ", DejaVu Sans's glyph some 0.8 as wide and 0.75 as high, as Segoe UI's box; item L2k32: in regular and
      // light, Noto Sans Coptic's, more of Segoe UI's ink)
      const [coptic] = drawn('Ϥ');
      expect(coptic.file, file).toBe(weight === 'Bold' ? 'fonts/dejavu/DejaVuSans.ttf' : 'fonts/segoe-parts/NotoSansCoptic-Regular.ttf');
      if (weight === 'Bold') expect(coptic.m![3], file).toBeCloseTo(0.75, 1);
      expect(coptic.m![0], file).not.toBe(coptic.m![3]);
      for (const c of 'ↇↈ') expect(drawn(c).map((p) => p.file), `${file} ${c}`).toEqual([`fonts/segoe-parts/NotoSansSymbols-${weight}.ttf`]);
      for (const c of '♣♠') expect(drawn(c).map((p) => p.file), `${file} ${c}`).toEqual(['fonts/segoe-parts/NotoSansSymbols2-Regular.ttf']);
      for (const cutFile of [`fonts/segoe-parts/NotoSansSymbols-${weight}.ttf`, 'fonts/segoe-parts/NotoSansSymbols2-Regular.ttf']) {
        const ids = [...others(file).keys()].flatMap((c) => segoeParts(pairs, c)?.parts.filter((p) => p.file === cutFile).map((p) => p.id) ?? []);
        expect(ids.length, cutFile).toBeGreaterThan(1);
        const outlines = trueTypeOutlines(readFileSync(cutFile.replace('fonts/segoe-parts/', 'tools/leve/engine/fonts/segoe-parts/')), ids);
        for (const id of ids) expect(outlines.get(id)?.length, `${cutFile} ${id}`).toBeGreaterThan(0);
      }
    }
    expect(segoePartFace('fonts/segoe-parts/NotoSansSymbols-Bold.ttf')?.bold).toBe(true);
    expect(segoePartFace('fonts/segoe-parts/NotoSansSymbols2-Regular.ttf')?.bold).toBe(false);
  });

  // Item L2k32: "ꟷ" as Selawik's en dash longer and thicker, "ꞽ" as its dotless "ı" and Noto Sans's hook above, "Լ" as
  // its "L" and a short stem for the foot's end; the light "Ϣ" and "Ϫ" with Noto Sans Coptic
  it('draws the sideways and glottal I and Liwn with pieces, and Coptic with Noto Sans Coptic', () => {
    for (const [file, pairs, weight] of [
      ['selawk.ttf', regular, 'Regular'],
      ['selawkb.ttf', bold, 'Bold'],
      ['selawkl.ttf', light, 'Light'],
    ] as const) {
      const drawn = (c: string) => segoeParts(pairs, c)!.parts;
      const [dash] = drawn('ꟷ');
      expect(drawn('ꟷ').length, file).toBe(1);
      expect(dash.file ?? null, file).toBeNull();
      expect(dash.m![0], file).toBe(1.4);
      expect(drawn('ꞽ').map((p) => p.file ?? null), file).toEqual([null, `fonts/segoe-parts/NotoSans-IPA-${weight}.ttf`]);
      expect(drawn('Լ').map((p) => p.file ?? null), file).toEqual([null, null]);
      expect(drawn('Լ')[1].y, file).toBe(-200);
      if (weight !== 'Light') continue;
      for (const c of 'ϢϪ') expect(drawn(c).map((p) => p.file), `${file} ${c}`).toEqual(['fonts/segoe-parts/NotoSansCoptic-Regular.ttf']);
      const cutFile = 'fonts/segoe-parts/NotoSansCoptic-Regular.ttf';
      const ids = [...others(file).keys()].flatMap((c) => segoeParts(pairs, c)?.parts.filter((p) => p.file === cutFile).map((p) => p.id) ?? []);
      const outlines = trueTypeOutlines(readFileSync(cutFile.replace('fonts/segoe-parts/', 'tools/leve/engine/fonts/segoe-parts/')), ids);
      for (const id of ids) expect(outlines.get(id)?.length, `${cutFile} ${id}`).toBeGreaterThan(0);
    }
    expect(segoePartFace('fonts/segoe-parts/NotoSansCoptic-Regular.ttf')?.bold).toBe(false);
  });

  // Item L2k33: "Ϧ" as Selawik's "h", "ȷ" and "_"; "₯" as DejaVu Sans's glyph narrower and shorter, Selawik's acute and a
  // small "o"; "Զ" as DejaVu Sans's glyph and two short "ı" for the bar's ends, 200 units below the baseline
  it('draws Khei, the drachma and Za with pieces, DejaVu Sans’s glyph among them', () => {
    for (const [file, pairs] of [
      ['selawk.ttf', regular],
      ['selawkb.ttf', bold],
      ['selawkl.ttf', light],
    ] as const) {
      const drawn = (c: string) => segoeParts(pairs, c)!.parts;
      expect(drawn('Ϧ').map((p) => p.file ?? null), file).toEqual([null, null, null]);
      const dejaVu = 'fonts/dejavu/DejaVuSans.ttf';
      const [drachma, ...drachmaPieces] = drawn('₯');
      expect([drachma.file, ...drachmaPieces.map((p) => p.file ?? null)], file).toEqual([dejaVu, null, null]);
      expect(drachma.m![0], file).toBeLessThan(1);
      expect(drachma.m![3], file).toBeLessThan(1);
      const [za, ...ends] = drawn('Զ');
      expect([za.file, ...ends.map((p) => p.file ?? null)], file).toEqual([dejaVu, null, null]);
      for (const end of ends) expect(end.y, file).toBe(-200);
    }
  });

  // Item L2k27: the Greek and Cyrillic still over 100 units from Segoe UI's box: "υ" shorter with Selawik's flag at the
  // top of its stem, the stigma as Noto Sans's "ς" and Selawik's acute (the regular capital as "C", acute and cedilla),
  // and the rest each font's glyph scaled to Segoe UI's box ("ꙮ"); the bold "ϗ" and "ѵ" have a line
  it('draws upsilon and stigma with pieces, and the far Greek and Cyrillic scaled to Segoe UI’s box', () => {
    for (const [file, pairs, weight] of [
      ['selawk.ttf', regular, 'Regular'],
      ['selawkb.ttf', bold, 'Bold'],
      ['selawkl.ttf', light, 'Light'],
    ] as const) {
      const drawn = (c: string) => segoeParts(pairs, c)!.parts;
      const [upsilon, flag, ...rest] = drawn('υ');
      expect(rest.length, file).toBe(0);
      expect(upsilon.m![3], file).toBe(0.9);
      expect(flag.file ?? null, file).toBeNull();
      if (weight !== 'Bold') expect(drawn('\u1f7b').map((p) => [p.file ?? null, p.id]), file).toEqual(drawn('\u03cd').map((p) => [p.file ?? null, p.id]));
      const [sigma, top] = drawn('ϛ');
      expect([sigma.file, top.file ?? null], file).toEqual([`fonts/segoe-parts/NotoSans-GreekCyrillic-${weight}.ttf`, null]);
      expect(sigma.m![3], file).toBeLessThan(1);
      const [eyes] = drawn('ꙮ');
      expect(eyes.m, file).toBeDefined();
      expect(eyes.m![0], file).not.toBe(eyes.m![3]);
    }
    expect(segoeParts(regular, 'Ϛ')!.parts.map((p) => p.file ?? null)).toEqual([null, null, null]);
    for (const c of 'ϗѵ') expect(segoeParts(bold, c), c).toBeDefined();
  });

  it('gives a ligature’s parts one text in the PDF, at its advance', () => {
    const glyphs = segoeOther(regular, 'ﬁ', '', [{ id: 0, cluster: 0, advance: 1000, dx: 0, dy: 0 }], 2048)!;
    expect(glyphs.length).toBe(2);
    expect(glyphs[0].parts).toBe(2);
    expect(glyphs[0].raw).toBe(segoeAdvance(regular, 'ﬁ'));
  });
});

// Item L2k30: Noto Sans, Inter and Fira Sans cut apart by the script of the characters their glyphs draw (a Greek text
// downloaded Noto Sans's IPA too: 52 to 58 KB with Brotli): the Latin blocks', "♯" and the ligatures' in the file they
// were in, Greek and Cyrillic, the IPA and the signs each in a file of their own
describe('the free fonts’ files cut apart by script', () => {
  const weights = [
    ['selawk.ttf', 'Regular'],
    ['selawkb.ttf', 'Bold'],
    ['selawkl.ttf', 'Light'],
  ] as const;
  const latinBlocks = /^[\u0000-ɏḀ-ỿﬀ-ﬆ♯]$/u;
  const scriptOf = (c: string) =>
    /^[\p{sc=Greek}\p{sc=Cyrillic}]$/u.test(c) ? 'GreekCyrillic' : latinBlocks.test(c) ? '' : /^\p{sc=Latin}$/u.test(c) ? 'IPA' : 'Signs';
  const cutOf = /^fonts\/segoe-parts\/(NotoSans|Inter|FiraSans)-(?:(GreekCyrillic|IPA|Signs)-)?(Regular|Bold|Light)\.ttf$/;

  it('draws each character with the file of its script, which has its glyphs', () => {
    for (const [file, weight] of weights) {
      const pairs = segoePairs(table, `fonts/selawik/${file}`);
      const byFile = new Map<string, number[]>();
      for (const c of others(file).keys()) {
        for (const p of segoeParts(pairs, c)?.parts ?? []) {
          const cut = p.file ? cutOf.exec(p.file) : null;
          if (!cut) continue;
          expect([cut[2] ?? '', cut[3]], `${file} ${c}`).toEqual([scriptOf(c), weight]);
          byFile.set(p.file!, [...(byFile.get(p.file!) ?? []), p.id]);
        }
      }
      // all twelve files of the weight, each with the glyphs its characters draw
      expect(byFile.size, file).toBe(12);
      for (const [cut, ids] of byFile) {
        const outlines = trueTypeOutlines(readFileSync(cut.replace('fonts/segoe-parts/', 'tools/leve/engine/fonts/segoe-parts/')), ids);
        for (const id of ids) expect(outlines.get(id)?.length, `${cut} ${id}`).toBeGreaterThan(0);
      }
    }
  });

  it('downloads only the files of a text’s scripts', () => {
    const font: DrawFont = { family: 'Segoe UI', pointSize: 10, weight: 50, italic: false };
    const page = (text: string): DrawPage =>
      ({ states: { 0: { font } }, item: { datas: [{ state: 0, texts: [{ text }] }], children: [] } }) as unknown as DrawPage;
    const byChar = segoePartFilesByChar(segoePairs(table, 'fonts/selawik/selawk.ttf'));
    const of = (f: DrawFont) => (f.family === 'Segoe UI' ? byChar : null);
    const scripts = (text: string) => [...new Set(segoePartFilesOfPage(page(text), of).map((f) => cutOf.exec(f)?.[2] ?? f))].sort();
    expect(scripts('ΤΑ Гора Δέλτα Жизнь')).toEqual(['GreekCyrillic']);
    expect(scripts('ɐʃᴀꜥ')).toEqual(['IPA']);
    expect(scripts('→ ∞ ‖ №')).toEqual(['Signs']);
    for (const c of ['NotoSans', 'Inter', 'FiraSans']) expect(segoePartFace(`fonts/segoe-parts/${c}-IPA-Bold.ttf`)?.bold, c).toBe(true);
  });

  // The SVG takes the points as FreeType hints them, and Noto Sans and Inter (no instructions) with its autohinter,
  // which measures the font on the letters of its blue strings in the file's cmap: the four files of each have the
  // same, or a glyph moved by up to half a unit of 1200 dpi
  it('keeps in each file of a font without instructions the letters FreeType’s autohinter measures', () => {
    const tables = (b: Buffer) => {
      const t = new Map<string, number>();
      for (let i = 0; i < b.readUInt16BE(4); i++) t.set(b.toString('latin1', 12 + 16 * i, 16 + 16 * i), b.readUInt32BE(20 + 16 * i));
      return t;
    };
    const characters = (b: Buffer) => {
      const at = tables(b).get('cmap')!;
      const found = new Set<number>();
      for (let i = 0; i < b.readUInt16BE(at + 2); i++) {
        const o = at + b.readUInt32BE(at + 8 + i * 8);
        if (b.readUInt16BE(o) === 4) {
          const s = b.readUInt16BE(o + 6) / 2;
          for (let k = 0; k < s; k++) {
            const [end, start] = [b.readUInt16BE(o + 14 + k * 2), b.readUInt16BE(o + 16 + s * 2 + k * 2)];
            const [delta, range] = [b.readInt16BE(o + 16 + s * 4 + k * 2), b.readUInt16BE(o + 16 + s * 6 + k * 2)];
            for (let c = start; c <= end && c !== 0xffff; c++) {
              const g = range ? b.readUInt16BE(o + 16 + s * 6 + k * 2 + range + (c - start) * 2) : c;
              if (g && (g + delta) & 0xffff) found.add(c);
            }
          }
        }
      }
      return found;
    };
    const measured = new Set([...'THEZOCQSLUfijkdbhxzroescpqgjyuoΓΒΕΖΘΟΩΔΞβθδζλξαειοπστωγημρφχψБВЕПЗОСЭШхпншезосруф'].map((c) => c.codePointAt(0)!));
    for (const family of ['NotoSans', 'Inter', 'FiraSans']) {
      for (const weight of ['Regular', 'Bold', 'Light']) {
        const files = ['', 'GreekCyrillic-', 'IPA-', 'Signs-'].map((s) => readFileSync(`tools/leve/engine/fonts/segoe-parts/${family}-${s}${weight}.ttf`));
        expect(tables(files[0]).has('fpgm'), family).toBe(family === 'FiraSans');
        if (family === 'FiraSans') continue;
        const letters = files.map((b) => [...characters(b)].filter((c) => measured.has(c)).sort((x, y) => x - y).join());
        expect(new Set(letters).size, `${family} ${weight}`).toBe(1);
        expect(letters[0].length, `${family} ${weight}`).toBeGreaterThan(0);
      }
    }
  });
});
