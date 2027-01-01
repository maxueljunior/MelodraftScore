// Which measure of a converted score each of its measures is while it is edited (items L23n and L81 of docs/LEVE.md),
// against a score that knows it: every change, undo and redo, with measures that are alike and that are not.
import { describe, expect, it } from 'vitest';
import { Follower, type Links } from '../../leve/src/followed';
import type { PartOp, TimelineData } from '../../leve/src/protocol';

interface Measure {
  /** Which one it was, null for one written since; and its cells, a digit per staff. */
  was: number | null;
  cells: string;
}
const action = (code: string): PartOp => ['edit', '', code, ''];
const EDIT = action('time-delete');

/** A score with an undo stack as the engine's. */
class Score {
  private stack: Measure[][];
  private at = 0;
  private selected: [number, number] | null = null;
  private readonly follower = new Follower(0);

  constructor(cells: string[]) {
    this.stack = [cells.map((c, was) => ({ was, cells: c }))];
    this.look();
  }
  get now(): Measure[] {
    return this.stack[this.at];
  }
  get truth(): Links {
    return this.now.map(({ was }) => was);
  }
  data(): TimelineData {
    const { now, selected } = this;
    const staves = now[0]?.cells.length ?? 1;
    return {
      measures: now.map((_, m) => m + 1), irregular: [], metas: [], range: false,
      staves: Array.from({ length: staves }, () => ['A', true]),
      cells: Array.from({ length: staves }, (_, s) => now.map((m, i) => Number(m.cells[s]) + (selected && i >= selected[0] && i <= selected[1] ? 2 : 0)).join('')),
    };
  }
  look(): Links {
    return this.follower.follow(this.data()).links;
  }
  get arranged(): number {
    return this.follower.follow(this.data()).arranged;
  }
  select(from: number, to = from, look = true): this {
    this.selected = [from, to];
    if (look) this.look();
    return this;
  }
  change(next: Measure[], op: PartOp = EDIT): this {
    this.stack = [...this.stack.slice(0, this.at + 1), next];
    this.at += 1;
    this.selected = null;
    this.follower.step(op, this.at);
    return this;
  }
  remove(from: number, to = from, look = true): this {
    this.select(from, to).change(this.now.filter((_, m) => m < from || m > to));
    if (look) this.look();
    return this;
  }
  /** Empty measures before one. */
  insert(at: number, count = 1, op = action('insert-measures'), from = at, to = from): this {
    this.select(from, to).change([...this.now.slice(0, at), ...Array.from({ length: count }, () => ({ was: null, cells: '0'.repeat(this.now[0].cells.length) })), ...this.now.slice(at)], op).look();
    return this;
  }
  /** What a measure has written over another. */
  paste(from: number, to: number): this {
    this.select(to).change(this.now.map((m, i) => (i === to ? { ...m, cells: this.now[from].cells } : m))).look();
    return this;
  }
  /** A measure goes before another: one made there, with what it has, and it is taken. */
  move(from: number, to: number): this {
    this.insert(to);
    const old = from >= to ? from + 1 : from;
    return this.paste(old, to).remove(old);
  }
  go(to: number, look = true): this {
    const op: PartOp = to === this.at - 1 ? ['undo'] : to === this.at + 1 ? ['redo'] : ['undoTo', to];
    this.at = to;
    this.follower.step(op, to);
    if (look) this.look();
    return this;
  }
  undo = (look = true): this => this.go(this.at - 1, look);
  redo = (look = true): this => this.go(this.at + 1, look);
}

const ALIKE = Array<string>(8).fill('11');
const DIFFERENT = ['11', '10', '01', '11', '00', '11', '11', '01'];

describe('the measures of an edited score', () => {
  it('are the right ones after one is taken, put back, and another is taken (item L81)', () => {
    const score = new Score(ALIKE.slice(4)).remove(2);
    expect(score.look()).toEqual([0, 1, 3]);
    expect(score.undo().look()).toEqual([0, 1, 2, 3]);
    expect(score.remove(0).look()).toEqual([1, 2, 3]);
    expect(score.undo().look()).toEqual([0, 1, 2, 3]);
    expect(score.redo().look()).toEqual([1, 2, 3]);
  });

  it('are the right ones when the changes come before they are looked at', () => {
    const score = new Score(ALIKE.slice(4)).remove(2, 2, false).undo(false).remove(0, 0, false);
    expect(score.look()).toEqual([1, 2, 3]);
    // (and an undo to a state never looked at)
    const other = new Score(ALIKE.slice(4)).remove(3, 3, false).remove(0);
    expect(other.undo().look()).toHaveLength(3);
    expect(other.undo().look()).toEqual([0, 1, 2, 3]);
  });

  for (const [name, cells] of [['alike', ALIKE], ['different', DIFFERENT]] as const) {
    it(`are followed through each change, undo and redo, when they are ${name}`, () => {
      const steps: ((score: Score) => Score)[] = [
        (s) => s.remove(1), (s) => s.insert(2), (s) => s.insert(0, 2), (s) => s.remove(1, 2), (s) => s.move(0, 2), (s) => s.move(3, 1), (s) => s.paste(0, 1), (s) => s.remove(s.now.length - 1),
      ];
      for (const first of steps) {
        for (const second of steps) {
          for (const third of steps) {
            const score = new Score([...cells]);
            const told = () => expect(score.look(), [first, second, third].join(' ')).toEqual(score.truth);
            told();
            first(score);
            told();
            const before = score.truth;
            score.undo();
            told();
            score.redo();
            expect(score.look()).toEqual(before);
            score.undo();
            second(score);
            told();
            third(score);
            told();
            score.go(0);
            told();
            score.redo();
            told();
          }
        }
      }
    });
  }

  it('are as they were while a part is shown, by what is selected', () => {
    const follower = new Follower(0);
    const data = (cells: string[]): TimelineData => ({ measures: [...cells[0]].map((_, m) => m + 1), irregular: [], metas: [], range: false, staves: cells.map(() => ['A', true]), cells });
    follower.follow(data(['1111', '1111']));
    follower.follow(data(['1131']), false);
    follower.step(EDIT, 1);
    expect(follower.follow(data(['111']), false).links).toEqual([0, 1, 3]);
    expect(follower.follow(data(['111', '111']))).toMatchObject({ links: [0, 1, 3], arranged: 0 });
  });

  it('are the right ones with empty ones put among others as empty, in each place the menu has', () => {
    const score = new Score(Array<string>(6).fill('0'));
    for (const [at, code, from, to] of [[4, 'insert-measures-after-selection', 2, 3], [0, 'insert-measures-at-start-of-score', 3, 3], [8, 'append-measures', 1, 1]] as const) {
      score.insert(at, 1, action(code), from, to);
      expect(score.look(), code).toEqual(score.truth);
    }
    score.go(0);
    expect(score.look()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('are the right ones when notes are written past the end, and when one is split in two', () => {
    const score = new Score(['1', '1', '0']).select(2);
    score.change([...score.now.slice(0, 2), { was: 2, cells: '1' }, { was: null, cells: '1' }], action('note-c'));
    expect(score.look()).toEqual([0, 1, 2, null]);
    const other = new Score(['1', '1', '1']).select(1);
    other.change([other.now[0], other.now[1], { was: null, cells: '1' }, other.now[2]], action('split-measure'));
    expect(other.look()).toEqual([0, 1, null, 2]);
    other.select(1, 2).change([other.now[0], other.now[1], other.now[3]], action('join-measures'));
    expect(other.look()).toEqual([0, 1, 2]);
  });

  it('joined to the change before, in the same place of the undo stack', () => {
    const follower = new Follower(0);
    const data = (row: string): TimelineData => ({ measures: [...row].map((_, m) => m + 1), irregular: [], metas: [], range: false, staves: [['A', true]], cells: [row] });
    follower.follow(data('1111'));
    follower.step(EDIT, 1);
    follower.follow(data('1311'));
    follower.step(EDIT, 1);
    expect(follower.follow(data('111')).links).toEqual([0, 2, 3]);
    follower.step(['undo'], 0);
    expect(follower.follow(data('1111')).links).toEqual([0, 1, 2, 3]);
  });

  it('say when the staves are not the ones it was converted with, and when they are again', () => {
    const score = new Score(DIFFERENT);
    expect(score.arranged).toBe(0);
    // (two staves that change places are as many)
    score.change(score.now.map((m) => ({ ...m, cells: [...m.cells].reverse().join('') })), ['layoutMove', false, [0], 1, true]);
    const moved = score.arranged;
    expect(moved).not.toBe(0);
    expect(score.remove(0).arranged).toBe(moved);
    expect(score.undo().undo().arranged).toBe(0);
    expect(score.redo().arranged).toBe(moved);
    score.undo().change(score.now.map((m) => ({ ...m, cells: `0${m.cells}` })));
    expect([0, moved]).not.toContain(score.arranged);
  });
});
