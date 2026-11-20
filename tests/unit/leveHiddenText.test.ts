// The characters Qt hides in a text (item L6p of docs/LEVE.md): the PDF and the SVG leave out the glyph of a line
// feed, form feed, carriage return, line or paragraph separator and soft hyphen, and its advance, as the desktop's.
import { describe, expect, it } from 'vitest';
import { shownGlyphs } from '../../leve/src/draw';

const glyphs = (text: string) => [...text].map((_, i) => ({ id: i + 1, cluster: i, advance: 100 }));

describe('shownGlyphs', () => {
  it('drops the glyph of each hidden character', () => {
    const text = 'ABCD\rEFGH';
    expect(shownGlyphs(text, glyphs(text)).map((g) => text[g.cluster]).join('')).toBe('ABCDEFGH');
    for (const hidden of ['\n', '\f', ' ', ' ', '­']) {
      expect(shownGlyphs(`a${hidden}b`, glyphs(`a${hidden}b`)).map((g) => g.cluster)).toEqual([0, 2]);
    }
  });

  it('keeps other spaces and every glyph of a text without hidden characters', () => {
    const text = 'a b\tc d';
    expect(shownGlyphs(text, glyphs(text))).toEqual(glyphs(text));
  });

  it('hides only the first glyph of a cluster, as Qt does', () => {
    const shaped = [
      { id: 1, cluster: 0 },
      { id: 2, cluster: 1 },
      { id: 3, cluster: 1 },
      { id: 4, cluster: 2 },
    ];
    expect(shownGlyphs('a\rb', shaped).map((g) => g.id)).toEqual([1, 3, 4]);
  });
});
