// The pieces of a text drawn with other fonts (item L2d of docs/LEVE.md): the web prototype draws a character the text's
// font has not got with the first font of Qt's list that has it, and as the font's .notdef glyph when none has; the
// engine measures it so and gives each text's pieces ("runs"), which the canvas, the PDF and the SVG draw one after the
// other, each with its font.
import { describe, expect, it } from 'vitest';
import { fontStylesOf, NOTDEF, qtGlyphPlaces, textPieces, type DrawFont, type DrawPage } from '../../leve/src/draw';

const edwin: DrawFont = { family: 'Edwin', pointSize: 10, weight: 50, italic: false, type: 1 };

describe('textPieces', () => {
  it('gives the whole text with its own font when the engine gave no pieces', () => {
    expect(textPieces({ text: 'Tempo' }, edwin)).toEqual([{ font: edwin, text: 'Tempo', notdef: false }]);
  });

  it('gives each piece with its font file as the family, and the .notdef pieces', () => {
    // "Tempo 𝅘𝅥 = 90 中": the note from Bravura (a surrogate pair), 中 from no font
    const text = 'Tempo \u{1D15F} = 90 中';
    const pieces = textPieces(
      { text, runs: [[0, 6, ''], [6, 2, 'fonts/bravura/Bravura.otf'], [8, 6, ''], [14, 1, '', 1]] },
      edwin,
    );
    expect(pieces.map((p) => p.text)).toEqual(['Tempo ', '\u{1D15F}', ' = 90 ', '中']);
    expect(pieces.map((p) => p.font.family)).toEqual(['Edwin', 'fonts/bravura/Bravura.otf', 'Edwin', 'Edwin']);
    expect(pieces.map((p) => p.notdef)).toEqual([false, false, false, true]);
    // the style stays the text's: a bold text's piece is asked bold of its font
    expect(textPieces({ text: 'x', runs: [[0, 1, 'fonts/dejavu/DejaVuSans.ttf']] }, { ...edwin, weight: 75 })[0].font.weight).toBe(75);
  });

  it('gives a piece of the engine its direction, in the order they are drawn from the left (item L2u3)', () => {
    // "שלום 123": "שלום " at bidi level 1 and "123" at level 2, which Qt draws on the left
    const pieces = textPieces({ text: 'שלום 123', runs: [[5, 3, ''], [0, 5, '', 0, 1]] }, edwin);
    expect(pieces.map((p) => [p.text, p.direction, p.notdef])).toEqual([
      ['123', 'ltr', false],
      ['שלום ', 'rtl', false],
    ]);
  });

  it('draws a .notdef piece with a character no font has, which the browser draws as the .notdef glyph', () => {
    expect([...NOTDEF]).toHaveLength(1);
    expect(NOTDEF.codePointAt(0)).toBe(0x10fffd);
  });
});

describe('fontStylesOf', () => {
  it('asks for the font file of each piece, in the text\'s style', () => {
    const page = {
      a_viewport: [0, 0, 1000, 1000],
      states: { 1: { pen: { style: 1, color: '#000000', width: 0, capStyle: 0, joinStyle: 0 }, brush: { style: 0, color: '#000000' }, font: { ...edwin, weight: 75 }, transform: [] } },
      item: {
        datas: [],
        children: [{ datas: [{ state: 1, texts: [{ text: '𝅘𝅥 = 90', runs: [[0, 2, 'fonts/bravura/Bravura.otf'], [2, 5, '']] }] }] }],
      },
    } as unknown as DrawPage;
    expect(fontStylesOf(page)).toEqual([
      { family: 'Edwin', bold: true, italic: false, type: 1 },
      { family: 'fonts/bravura/Bravura.otf', bold: true, italic: false, type: 1 },
    ]);
  });
});

describe('qtGlyphPlaces', () => {
  it('gives the advance where the next piece starts', () => {
    const places = qtGlyphPlaces({ ...edwin, pointSize: 46.666667, weight: 75, hinting: 0 }, 1000, [
      { advance: 798, dx: 0, dy: 0 },
      { advance: 770, dx: 0, dy: 0 },
    ], [798, 770]);
    expect(places.x).toEqual([0, 186]);
    expect(places.advance).toBe(186 + 179);
  });
});
