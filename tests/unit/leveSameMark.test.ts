// The same mark on almost every note of a converted score (item L50c of docs/LEVE.md): what is asked about and what is
// not. The band, and the engine's side, are tested in the browser (tests/e2e/leveConvert.spec.ts).
import { describe, expect, it } from 'vitest';
import { bareIn, chordsOf, readCount } from '../../leve/src/sameMark';
import { SAME_MARK_TEXTS } from '../../leve/src/sameMarkTexts';

describe('the same mark on almost every note', () => {
  it('is asked about: a user’s concerto, with a staccato on each of its chords', () => {
    expect(readCount([5216, 'articStaccato', 5216])!.mark).toEqual({ symbol: 'articStaccato', name: 'Staccato', has: 5216, chords: 5216 });
    expect(readCount([100, 'articAccent', 4, 'articTenuto', 90])!.mark).toMatchObject({ name: 'Tenuto', has: 90 });
    expect(readCount([40, 'ornamentTrill', 40])!.mark).toMatchObject({ name: null });
  });

  it('is not where it is on many: the pages of staccato exercises with the most of them', () => {
    // (the most of the 1170 pages converted to measure the Converter; a lesson of the "Gran staccato"; an intermezzo)
    for (const [has, chords] of [[184, 279], [130, 198], [229, 379], [89, 237], [24, 265]]) expect(readCount([chords, 'articStaccato', has])!.mark).toBeNull();
    // (a line of an exercise may have it on all)
    expect(readCount([24, 'articStaccato', 24])!.mark).toBeNull();
    expect(readCount([100])).toEqual({ chords: 100, mark: null });
  });

  it('is not known of a part, and the count that ended before the last page finds none', () => {
    expect(readCount(null)).toBeNull();
    expect(readCount([])).toEqual({ chords: null, mark: null });
    // no more than these can be without a mark for one to be on almost all
    expect(bareIn(100)).toBe(10);
    expect(bareIn(5216)).toBe(521);
  });

  it('counts the chords of the file, the grace notes too', () => {
    const note = (inside: string) => `<note>${inside}</note>`;
    const pitch = '<pitch><step>C</step><octave>4</octave></pitch>';
    expect(chordsOf([note(pitch), note(`<chord/>${pitch}`), note(`<grace/>${pitch}`), note('<rest/>'), note(`<chord />${pitch}`), note('<unpitched/>')].join(''))).toBe(3);
  });
});

it('the texts, in every language, with the mark’s name in the question', () => {
  for (const [lang, texts] of Object.entries(SAME_MARK_TEXTS)) {
    for (const key of ['all', 'almost'] as const) expect(texts[key], lang).toContain('{0}');
    for (const text of Object.values(texts)) expect(text.trim(), lang).not.toBe('');
  }
});
