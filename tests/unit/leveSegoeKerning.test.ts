// Segoe UI's kerning in a score's texts (item L2k2 of docs/LEVE.md): the engine reads the table next to Selawik's files
// (tools/leve/engine/fonts/segoe-kerning.txt, res/fonts/selawik/ in the app) and kerns the texts it measures; the page
// draws them with the same file's pairs (draw.ts).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SEGOE_KERNING } from '../../leve/src/segoeKerning';
import { kernedAsSegoe, qtGlyphPlaces, segoeComposed, segoeKerned, segoeKerningFileOf, segoePairs, type DrawFont } from '../../leve/src/draw';

const table = readFileSync('tools/leve/engine/fonts/segoe-kerning.txt', 'utf8');

/** segoePairs's pairs only (two characters), without item L2k4's composed characters (one). */
const onlyPairs = (pairs: Map<string, number>) => new Map([...pairs].filter(([key]) => key.length === 2));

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
    for (const [weight, file, count] of [
      ['regular', 'selawk.ttf', 3406],
      ['bold', 'selawkb.ttf', 4828],
      ['light', 'selawkl.ttf', 3000],
    ] as const) {
      const pairs = onlyPairs(segoePairs(table, `fonts/selawik/${file}`));
      expect(pairs.size, file).toBe(count);
      expect(sorted(pairs), file).toEqual(sorted(tsPairs(weight)));
    }
    const regular = segoePairs(table, 'fonts/selawik/selawk.ttf');
    expect(regular.get('AV')).toBe(-140);
    expect(regular.get('To')).toBe(-200);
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
    expect([regular.size, boxes('selawkb.ttf').size, boxes('selawkl.ttf').size]).toEqual([296, 301, 290]);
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
    expect(onlyPairs(segoePairs(table, 'fonts/selawik/selawk.ttf')).size).toBe(3406);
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
    expect([regular.size, chars('selawkb.ttf').size, chars('selawkl.ttf').size]).toEqual([189, 189, 189]);
    // the 79 of U+0020 to U+024F ("ĉ", "ŝ", "ǎ", "ǔ"), and others: Vietnamese "ố", "ễ"
    expect([...regular.keys()].filter((c) => c.codePointAt(0)! <= 0x24f)).toHaveLength(79);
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
    expect([...page.keys()].filter((key) => key.length === 1)).toHaveLength(10);
    expect([...segoePairs(table, 'fonts/selawik/selawkb.ttf').keys()].filter((key) => key.length === 1)).toHaveLength(23);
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
