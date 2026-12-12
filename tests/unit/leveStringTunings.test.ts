// Item L10i10 of docs/LEVE.md: what the string tunings' popup decides (StringTuningsSettingsModel, leve/src/stringTunings.ts):
// the pitches as engraving's pitch2string and string2pitch write and read them, the presets of a guitar, and the args of
// each change (a preset, the number of strings, a string shown or hidden, a string's pitch and the preset it comes to).
import { describe, expect, it } from 'vitest';
import type { TuningsPopupState } from '../../leve/src/protocol';
import {
  countChange,
  numbersOfStrings,
  pitchToString,
  presetChange,
  presetKey,
  presetList,
  stepText,
  stringToPitch,
  toUnicodeAccidentals,
  valueChange,
  valueText,
  visibleChange,
} from '../../leve/src/stringTunings';

const STANDARD = [40, 45, 50, 55, 59, 64];
/** A classical guitar's string tunings as the palette's cell adds it: no preset, every string shown */
const guitar = (preset = '', pitches = STANDARD, shown = [true, true, true, true, true, true]): TuningsPopupState => ({
  type: 'tunings',
  page: 0,
  box: [0, 0, 1, 1],
  instrument: 'guitar-nylon',
  family: 'guitars',
  count: pitches.length,
  preset,
  strings: pitches.map((pitch, i) => [pitch, false, shown[i]]),
});

describe('the string tunings popup (L10i10)', () => {
  it('writes and reads the pitches as engraving does', () => {
    expect(pitchToString(40, false)).toBe('e2');
    expect(pitchToString(46, true)).toBe('b♭2');
    expect(pitchToString(46, false)).toBe('a♯2');
    expect(pitchToString(0, false)).toBe('C-1');
    expect(pitchToString(128, false)).toBe('----');
    expect(valueText(46, true)).toBe('B♭2');
    expect(toUnicodeAccidentals('Eb2')).toBe('E♭2');
    expect(toUnicodeAccidentals('bb3')).toBe('b♭3');
    expect(toUnicodeAccidentals('F#3')).toBe('F♯3');
    expect(stringToPitch('E2')).toBe(40);
    expect(stringToPitch('E♭2')).toBe(39);
    expect(stringToPitch('C-1')).toBe(0);
    expect(stringToPitch('H2')).toBe(-1);
    expect(stringToPitch('E')).toBe(-1);
    expect(stepText(40, true)).toBe('f2');
    expect(stepText(40, false)).toBe('e♭2');
  });

  it('finds the guitar presets by the family', () => {
    expect(presetKey(guitar())).toBe('guitars');
    expect(presetKey({ instrument: 'tuba', family: 'tubas' })).toBeNull();
    expect(numbersOfStrings(guitar())).toContain(6);
    // Without a preset, "Custom" first with the strings as they are
    const list = presetList(guitar(), 'Custom');
    expect(list[0]).toEqual({ name: 'Custom', pitches: STANDARD, flats: false });
    expect(list[1].name).toBe('Standard');
    expect(presetList(guitar('Standard'), 'Custom')[0].name).toBe('Standard');
  });

  it('gives the args of each change', () => {
    expect(presetChange(guitar(), 'Dropped D', 'Custom')).toBe('preset 6 1 38 45 50 55 59 64 Dropped D');
    expect(presetChange(guitar(), 'Nothing', 'Custom')).toBeNull();
    expect(countChange(guitar(), 6)).toBeNull();
    expect(countChange(guitar(), 7)).toMatch(/^count 7 [01] (\d+ ){7}\S/);
    // The popup's row 0 is the highest string (index 5); hidden, the others listed from the highest
    expect(visibleChange(guitar(), 0)).toBe('visible 4 3 2 1 0');
    expect(visibleChange(guitar('', STANDARD, [true, true, true, true, true, false]), 0)).toBe('visible 5 4 3 2 1 0');
    // The lowest string to D: Dropped D's pitches, so that preset; to E flat: none, so Custom
    expect(valueChange(guitar('Standard'), 5, 'D2', 'Custom')).toBe('string 0 38 0 Dropped D');
    expect(valueChange(guitar('Standard'), 5, 'Eb2', 'Custom')).toBe('string 0 39 1 Custom');
    // Back to E: Standard again; the same pitch typed changes nothing; a text that is not a pitch is refused
    expect(valueChange(guitar('Custom', [39, 45, 50, 55, 59, 64]), 5, 'e2', 'Custom')).toBe('string 0 40 0 Standard');
    expect(valueChange(guitar('Standard'), 0, 'E4', 'Custom')).toBeNull();
    expect(valueChange(guitar('Standard'), 0, 'X4', 'Custom')).toBe(false);
    // Without a preset, a change makes it "Custom" (updateCurrentPreset), unless the pitches are a preset's
    expect(valueChange(guitar(), 0, 'F4', 'Custom')).toBe('string 5 65 0 Custom');
  });
});
