// The text a PDF reader copies from the light version's PDF (item L6o of docs/LEVE.md): each glyph the character
// the font's cmap gives it, as Qt's QFontSubset::createToUnicodeMap writes, and not the text it was shaped from.
import { describe, expect, it } from 'vitest';
import { toUnicodeCmap } from '../../leve/src/pdf';

const entries = (cmap: string) => [...cmap.matchAll(/<([0-9a-f]{4})><([0-9a-f]*)>/g)].map((m) => [m[1], m[2]]);

describe('toUnicodeCmap', () => {
  it('gives each glyph the character its cmap gives it', () => {
    // Leland: the pp ligature (glyph 0x11f) is the glyph of U+E52B, and copies as it, not as two U+E520
    expect(entries(toUnicodeCmap([0x15, 0x11f], [0xe050, 0xe52b]))).toEqual([
      ['0015', 'e050'],
      ['011f', 'e52b'],
    ]);
  });

  it('writes U+0000 for the .notdef, as Qt, and for a glyph no character of the BMP reaches', () => {
    // glyph 0, a half form of Devanagari (no character), and a glyph of U+1D15F only (beyond the BMP: Qt's map stops
    // at U+FFFF)
    expect(entries(toUnicodeCmap([0, 3395, 3401], [0, 0, 0]))).toEqual([
      ['0000', '0000'],
      ['0d43', '0000'],
      ['0d49', '0000'],
    ]);
  });

  it('is a CMap a reader takes, in blocks of 100', () => {
    const ids = Array.from({ length: 150 }, (_, i) => i + 1);
    const cmap = toUnicodeCmap(ids, ids.map((g) => 0x40 + g));
    expect(cmap.startsWith('/CIDInit/ProcSet findresource begin\n')).toBe(true);
    expect(cmap.match(/(\d+) beginbfchar/g)).toEqual(['100 beginbfchar', '50 beginbfchar']);
    expect(cmap.endsWith('endcmap\nCMapName currentdict/CMap defineresource pop\nend\nend\n')).toBe(true);
  });
});
