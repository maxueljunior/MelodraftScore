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
