import { describe, expect, it } from 'vitest';
import { changesOrder, insertOrder, newScoreOrder } from '../../tools/engine-probe/msvc-order-check.mjs';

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

  // tests/fixtures/editor/real-instruments.mscz (item 5a): real-wizard.mscz opened, Violin added, then
  // the Flute replaced by an Oboe. The Violin went in while the Flute was still there (same bucket,
  // before it); the Oboe after the Flute was gone.
  it('follows the real sequence of inserts and erases (item 5f)', () => {
    const changes = ['999/metronome', '1/flute', '2/piano', '3/violin', '-1/flute', '1/oboe'];
    expect(changesOrder(changes)).toEqual(['999/metronome', '3/violin', '2/piano', '1/oboe']);
    // The earlier model (file order, then the tracks there now by part id) gave another order
    expect(insertOrder(['999/metronome', '2/piano', '1/oboe', '3/violin'])).toEqual(['999/metronome', '2/piano', '1/oboe', '3/violin']);
    // real-instrchange.mscz: the Oboe of an instrument change added after the file's tracks
    expect(changesOrder(['999/metronome', '1/flute', '2/piano', '1/oboe'])).toEqual(['999/metronome', '1/flute', '2/piano', '1/oboe']);
  });
});
