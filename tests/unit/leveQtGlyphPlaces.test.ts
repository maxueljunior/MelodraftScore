// The size and places Qt gives a text in the desktop's PDF and SVG (item L6q of docs/LEVE.md): the point size in
// whole pixels at 360 dpi, and, with the default hinting, each advance in whole pixels.
import { describe, expect, it } from 'vitest';
import { qtGlyphPlaces, qtPixelSize, type DrawFont } from '../../leve/src/draw';

const edwinBold: DrawFont = { family: 'Edwin', pointSize: 46.666667, weight: 75, italic: false, type: 1, hinting: 0 };
// "ABCD\rEFGH" of text-rehearsal-lines.ove without its "\r", as HarfBuzz shapes it in Edwin Bold (1000 units per em)
const advances = [798, 770, 769, 833, 756, 720, 820, 870];
const glyphs = advances.map((advance) => ({ advance, dx: 0, dy: 0 }));

describe('qtPixelSize', () => {
  it('rounds the size to whole pixels at 360 dpi', () => {
    expect(qtPixelSize(edwinBold)).toBe(233); // 233.33
    expect(qtPixelSize({ ...edwinBold, pointSize: 66.141732 })).toBe(331); // 330.71, a staff's Leland
    expect(qtPixelSize({ ...edwinBold, pointSize: 30 })).toBe(150);
  });
});

describe('qtGlyphPlaces', () => {
  it('puts each glyph where the desktop SVG has it', () => {
    // The desktop's SVG has these letters' outlines at these places (1/1200 inch from the text's origin)
    const places = qtGlyphPlaces(edwinBold, 1000, glyphs, advances);
    expect(places.size).toBe(233);
    expect(places.x).toEqual([0, 186, 365, 544, 738, 914, 1082, 1273]);
  });

  it('keeps the fractions of a font with vertical or no hinting', () => {
    const places = qtGlyphPlaces({ ...edwinBold, hinting: 2 }, 1000, glyphs.slice(0, 3), advances.slice(0, 3));
    expect(places.x).toEqual([0, Math.round(798 * 0.233 * 64) / 64, (Math.round(798 * 0.233 * 64) + Math.round(770 * 0.233 * 64)) / 64]);
  });

  it('adds the kerning to the rounded advance, and rounds the sum', () => {
    // A 818 after kerning (833 of its own): 194 + (-3.5 in 26.6) rounds to 191
    const places = qtGlyphPlaces(edwinBold, 1000, [{ advance: 818, dx: 0, dy: 0 }, { advance: 756, dx: 0, dy: 0 }], [833, 756]);
    expect(places.x).toEqual([0, 191]);
  });
});
