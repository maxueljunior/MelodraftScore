// The measures counted by movement (item L78 of docs/LEVE.md): where a movement begins, how it is counted, and what is written
// to change it. What the scripts read and write is tested with the engine: tools/leve/check-movements.mjs.
import { describe, expect, it } from 'vitest';
import { movementsOf, movementStarts, writtenFor, type MeasureRead, type MovementsBefore } from '../../leve/src/movements';

/** Three pieces of three measures, each ended by the final barline */
const three = (over: Record<number, MeasureRead> = {}): MeasureRead[] =>
  Array.from({ length: 9 }, (_, i) => ({ ...((i + 1) % 3 ? {} : { ends: 1 as const }), ...(i === 3 || i === 6 ? { tempo: ['Andante'] } : {}), ...over[i] }));

describe('where a movement begins', () => {
  it('is after a final barline, with a tempo or a title', () => {
    expect(movementStarts(three())).toEqual([3, 6]);
    expect(movementStarts(three({ 3: { tempo: undefined } }))).toEqual([6]);
    expect(movementStarts(three({ 2: { ends: 1, frame: ['Second movement'] }, 3: {} }))).toEqual([3, 6]);
    // the name of one is enough after a repeat too
    expect(movementStarts(three({ 2: { ends: 2 } }))).toEqual([6]);
    expect(movementStarts(three({ 2: { ends: 2 }, 3: { words: ['II. Adagio'] } }))).toEqual([3, 6]);
    expect(movementStarts([{}, {}, {}])).toEqual([]);
    expect(movementStarts([])).toEqual([]);
  });

  it('is not after a Fine, nor at an exercise of a book', () => {
    expect(movementStarts(three({ 2: { ends: 1, last: ['<i>Fine</i>'] } }))).toEqual([6]);
    expect(movementStarts(three({ 2: { ends: 1, marks: ['fine'] } }))).toEqual([6]);
    expect(movementStarts(three({ 3: { tempo: ['Allegro'], words: ['2.'] }, 6: { tempo: ['Allegro'], words: ['Ex. 3'] } }))).toEqual([]);
  });

  it('is not where a part goes back to end in the one before', () => {
    // a trio, and "D.C. al Fine" to the minuet
    expect(movementStarts(three({ 5: { ends: 1, last: ['D.C. al Fine'] } }))).toEqual([6]);
    expect(movementStarts(three({ 5: { ends: 1, jumps: [['start', 'fine', '']] } }))).toEqual([6]);
    // with the Fine in it, it is one
    expect(movementStarts(three({ 4: { marks: ['fine'] }, 5: { ends: 1, jumps: [['start', 'fine', '']] } }))).toEqual([3, 6]);
  });

  it('is where the score says it, with a section break or a count that begins again', () => {
    expect(movementStarts([{}, { section: 1 }, {}, {}])).toEqual([2]);
    expect(movementStarts([{}, {}, { offset: -2 }, {}])).toEqual([2]);
    expect(movementStarts([{}, {}, { offset: -1 }, {}])).toEqual([]);
  });
});

describe('how they are counted', () => {
  it('is from 1 in each, whole, or in some only', () => {
    expect(movementsOf(three()).each).toBe(false);
    expect(movementsOf(three({ 2: { ends: 1, section: 2 }, 5: { ends: 1, section: 2 } })).each).toBe(true);
    expect(movementsOf(three({ 2: { ends: 1, section: 2 } })).each).toBeNull();
    expect(movementsOf([{}, {}]).each).toBe(false);
  });

  it('changes, and goes back to what the score had, its own breaks too', () => {
    const before: MovementsBefore = {};
    const whole = movementsOf(three({ 2: { ends: 1, line: 1 }, 5: { ends: 1, section: 1 } }));
    expect(writtenFor(whole, true, before)).toEqual([[2, 0, 0], [2, 0, 0]]);
    const each = movementsOf(three({ 2: { ends: 1, section: 2 }, 5: { ends: 1, section: 2 } }));
    expect(writtenFor(each, false, before)).toEqual([[0, 0, 1], [1, 0, 0]]);
    // a score opened counted so: its breaks stay, and only the count goes on
    expect(writtenFor(each, false, {})).toEqual([[1, 0, 0], [1, 0, 0]]);
    // one counted again by its numbers only (MusicXML's)
    expect(writtenFor(movementsOf([{}, {}, { offset: -2 }]), false, {})).toEqual([[0, 0, 0]]);
  });
});
