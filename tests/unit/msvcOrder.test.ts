import { describe, expect, it } from 'vitest';
import { insertOrder, newScoreOrder } from '../../tools/engine-probe/msvc-order-check.mjs';

// What the real MuseScore Studio 4.7.6 (built with MSVC) wrote in audiosettings.json, 2026-11-05.
// The WebAssembly version writes its tracks in the same order (overlay projectaudiosettings.cpp).
describe('order of tracks in audiosettings.json, as the real app writes it', () => {
  it.each([
    ['base (flute)', ['1/flute', '999/metronome'], ['999/metronome', '1/flute']],
    ['mixer (flute, cello: cello and metronome share a bucket)', ['1/flute', '2/violoncello', '999/metronome'], ['2/violoncello', '999/metronome', '1/flute']],
    ['chords (piano and its chord symbols)', ['1/piano', '1/chord_symbols', '999/metronome'], ['999/metronome', '1/piano', '1/chord_symbols']],
    ['rich-fixture (two parts)', ['1/grand-piano', '2/piano', '999/metronome'], ['999/metronome', '1/grand-piano', '2/piano']],
    ['drums', ['1/drumset', '999/metronome'], ['999/metronome', '1/drumset']],
  ])('a new score: %s', (_name, scoreOrder, file) => {
    expect(newScoreOrder(scoreOrder)).toEqual(file);
  });

  it('a file read and written again (MuseScore4.exe -o) keeps MSVC order for the file order', () => {
    expect(insertOrder(['2/violoncello', '999/metronome', '1/flute'])).toEqual(['999/metronome', '2/violoncello', '1/flute']);
    expect(insertOrder(['1/flute', '999/metronome'])).toEqual(['1/flute', '999/metronome']);
    expect(insertOrder(['999/metronome', '1/flute'])).toEqual(['999/metronome', '1/flute']);
  });
});
