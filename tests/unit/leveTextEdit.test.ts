// Item L10c3 of docs/LEVE.md: the keys a fingering and a sticking take as they are typed (Fingering and
// Sticking::isEditAllowed, leve/src/textEdit.ts): Space goes to the shortcuts (to the next note's text); the arrows go to
// the engine as the text's keys, also with Ctrl, which there moves to the next or previous one at the text's edges (in
// the order the keys were typed: tools/leve/check-chords.mjs, near-steps.json).
import { describe, expect, it } from 'vitest';
import { isEditAllowed } from '../../leve/src/textEdit';

const SPACE = 0x20;
const LEFT = 0x01000012;
const RIGHT = 0x01000014;

describe('a fingering or a sticking edited', () => {
  it('gives Space to the shortcuts, but Ctrl+Space (a space in the text)', () => {
    expect(isEditAllowed(SPACE, 0, ' ', 'near')).toBe(false);
    expect(isEditAllowed(SPACE, 1, ' ', 'near')).toBe(false);
    expect(isEditAllowed(SPACE, 2, ' ', 'near')).toBe(true);
  });
  it('takes the arrows, Ctrl too (a word), unlike a chord symbol and a figured bass', () => {
    expect(isEditAllowed(LEFT, 0, '', 'near')).toBe(true);
    expect(isEditAllowed(RIGHT, 0, '', 'near')).toBe(true);
    expect(isEditAllowed(LEFT, 2, '', 'near')).toBe(true);
    expect(isEditAllowed(RIGHT, 2, '', 'near')).toBe(true);
    expect(isEditAllowed(LEFT, 2, '', 'harmony')).toBe(false);
    expect(isEditAllowed(RIGHT, 2, '', 'figuredBass')).toBe(false);
  });
  it('leaves the other texts as they were', () => {
    expect(isEditAllowed(SPACE, 0, ' ', null)).toBe(true);
    expect(isEditAllowed(LEFT, 2, '', null)).toBe(true);
  });
});

// Item L10e: a lyric's keys (Lyrics::isEditAllowed): "_", "-", Enter, Up and Down without a modifier, with Shift or on
// the number pad are the lyrics' shortcuts (add-melisma, next-syllable, add-lyric-verse, next- and prev-lyric-verse);
// Space goes to the next one; the arrows and Backspace go to the engine, which moves at the text's edges.
const MINUS = 0x2d;
const UNDERSCORE = 0x5f;
const RETURN = 0x01000004;
const NUM_ENTER = 0x01000005;
const UP = 0x01000013;
const DOWN = 0x01000015;
const BACKSPACE = 0x01000003;

describe('a lyric edited', () => {
  it('gives -, _, Enter, Up and Down to the shortcuts, alone, with Shift or on the number pad', () => {
    for (const key of [MINUS, UNDERSCORE, RETURN, NUM_ENTER, UP, DOWN]) {
      for (const mods of [0, 1, 8]) expect(isEditAllowed(key, mods, '', 'lyrics')).toBe(false);
      expect(isEditAllowed(key, 2, '', 'lyrics')).toBe(true);
    }
    expect(isEditAllowed(SPACE, 0, ' ', 'lyrics')).toBe(false);
    expect(isEditAllowed(SPACE, 2, ' ', 'lyrics')).toBe(true);
  });
  it('takes the arrows and Backspace, Ctrl too, and the letters', () => {
    for (const key of [LEFT, RIGHT, BACKSPACE]) {
      expect(isEditAllowed(key, 0, '', 'lyrics')).toBe(true);
      expect(isEditAllowed(key, 2, '', 'lyrics')).toBe(true);
    }
    expect(isEditAllowed(0x41, 0, 'a', 'lyrics')).toBe(true);
  });
  it('leaves the other texts their "-" and Enter', () => {
    expect(isEditAllowed(MINUS, 0, '-', 'near')).toBe(true);
    expect(isEditAllowed(RETURN, 0, '\r', null)).toBe(true);
  });
});
