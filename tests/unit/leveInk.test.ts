// The pen mode without the page nor the engine (leve/src/ink/): when the ink is converted, where each symbol goes, the open
// measure, and what the pen takes, chooses and rubs out.
import { describe, expect, it, vi } from 'vitest';
import { BAR_WAIT, InkWhen, type Clock, type Wait } from '../../leve/src/ink/inkWhen';
import { freeFrom, place, printedOf, ticksOf } from '../../leve/src/ink/inkPlace';
import { firstOpen, layPaper, slotsOf } from '../../leve/src/ink/inkBar';
import { meterFor } from '../../leve/src/ink/inkFrame';
import { headAt, pick, rubbed, under } from '../../leve/src/ink/inkMove';
import { INK_TEXTS } from '../../leve/src/ink/inkTexts';
import type { Base, Reading, ReadNote, ReadRest } from '../../leve/src/ink/inkRead';
import type { LookCell, LookEl } from '../../leve/src/ink/inkWrite';

const nobody = (): boolean => false;
/** A chord of a quarter's length or another, its head at `x` (the page's units, 10 to a space) */
const chord = (tick: number, ticks: number, x: number, lines: number[], more: Partial<LookEl> = {}): LookEl =>
  ({ tick, ticks, x: x - 6, w: 12, rest: false, base: 1920 / ticks, dots: 0, voice: 0, up: true, stem: [x + 6, 0], tuplet: false, notes: lines.map((line) => ({ line, x: x - 6, w: 12, pitch: 60, tpc: 14, tied: false })), ...more }) as LookEl;
const pause = (tick: number, ticks: number, x: number, more: Partial<LookEl> = {}): LookEl => ({ tick, ticks, x: x - 5, w: 10, rest: true, base: 1920 / ticks, dots: 0, voice: 0, up: false, stem: null, tuplet: false, notes: [], ...more }) as LookEl;
/** Measures of 4/4 one after the other, 200 units wide */
const cell = (measure: number, els: LookEl[], more: Partial<LookCell> = {}): LookCell => ({ measure, staff: 0, page: 0, tick: measure * 1920, ticks: 1920, x0: measure * 200, x1: measure * 200 + 200, start: measure * 200 + 5, y: 100, sp: 10, clef: 0, key: 0, beats: 480, no: '', els, ...more }) as LookCell;
const empty = (measure: number): LookCell => cell(measure, [pause(measure * 1920, 1920, measure * 200 + 100)]);
const note = (x: number, base: Base, more: Partial<ReadNote> = {}): ReadNote => ({ type: 'note', x, heads: [{ y: 3 }], base, dots: 0, up: true, strokes: [Math.round(x * 10)], ...more });
const rest = (x: number, base: Base): ReadRest => ({ type: 'rest', x, base, dots: 0, strokes: [Math.round(x * 10)] });
const reading = (...items: Reading['items']): Reading => ({ items, doubts: [], waiting: [], waits: [] });
const origin = { x: 0, y: 100, sp: 10 };
const put = (cells: LookCell[], read: Reading, { open = false, unread = [] as number[], mine = nobody as (s: number, t: number, n: number) => boolean } = {}) => {
  const papers = open ? [layPaper(cells, 0, cells.find((c) => freeFrom(c, mine))!.measure, 8, mine)!] : [];
  return place(read, slotsOf(cells, papers), origin, printedOf(cells, origin).els, mine, unread);
};

describe('the pen: when the ink is converted', () => {
  const setup = (how: 'auto' | 'hand' = 'auto', wait: Wait = 'normal') => {
    let run: (() => void) | null = null;
    const waits: number[] = [];
    const clock: Clock = { set: (f, ms) => ((run = f), waits.push(ms)), clear: () => void (run = null) };
    const [convert, waiting] = [vi.fn(), vi.fn()];
    return { when: new InkWhen(convert, waiting, how, wait, clock), convert, waiting, waits, ring: () => { const f = run; run = null; f?.(); } };
  };
  it('by itself: each stroke starts the wait again, and the pen down holds it', () => {
    const { when, convert, waits, ring } = setup();
    when.penDown(); ring(); when.penUp(true);
    expect(waits).toEqual([1000]);
    when.penDown(); ring();
    expect(convert).not.toHaveBeenCalled();
    when.penUp(true); ring();
    expect(waits).toEqual([1000, 1000]);
    expect(convert.mock.calls).toEqual([['wait']]);
    // What stayed as ink does not start it again, until there is a new stroke
    when.penDown(); when.penUp(false); ring();
    expect(convert).toHaveBeenCalledTimes(1);
  });
  it('by hand: nothing without the button', () => {
    const { when, convert, waits, ring } = setup('hand');
    when.penDown(); when.penUp(true); ring();
    expect([waits, convert.mock.calls]).toEqual([[], []]);
    when.now();
    expect(convert.mock.calls).toEqual([['asked']]);
  });
  it('by measure: only once a barline is drawn, and a stroke after it holds it', () => {
    const { when, convert, waits, ring } = setup();
    when.setHow('bar');
    when.penDown(); when.penUp(true); ring();
    expect([waits, convert.mock.calls]).toEqual([[], []]);
    when.penDown(); when.penUp(true, true);
    expect(waits).toEqual([BAR_WAIT]);
    when.penDown(); ring();
    expect(convert).not.toHaveBeenCalled();
    when.penUp(true, true); ring();
    expect(convert.mock.calls).toEqual([['wait']]);
    // The barline erased: nothing to wait for
    when.penDown(); when.penUp(true, true); when.changed(3, false); ring();
    expect(convert).toHaveBeenCalledTimes(1);
  });
  it('changing the way with ink waiting loses nothing', () => {
    const { when, convert, ring } = setup('hand');
    when.penDown(); when.penUp(true);
    when.setHow('auto'); ring();
    expect(convert.mock.calls).toEqual([['wait']]);
    when.penDown(); when.penUp(true);
    when.setHow('hand'); ring();
    expect(convert).toHaveBeenCalledTimes(1);
  });
  it('the wait is short, normal or long', () => {
    const { when, waits } = setup('auto', 'short');
    when.penDown(); when.penUp(true); when.setWait('long');
    expect(waits).toEqual([650, 1800]);
  });
});

describe('the pen: where each symbol goes', () => {
  it('in an empty measure, one right after the other, whatever the space between them', () => {
    const { ops, left } = put([empty(0)], reading(note(3, 8), note(5, 16), rest(12, 4), note(30, 4)), { open: true });
    expect(ops.map((o) => [o.k, 'tick' in o ? o.tick : 0])).toEqual([['note', 0], ['note', 240], ['rest', 360], ['note', 840]]);
    expect(left).toEqual([]);
  });
  it('after what is at its left, over rests only', () => {
    const cells = [cell(0, [chord(0, 480, 20, [6]), pause(480, 480, 60), pause(960, 960, 120)])];
    const { ops } = put(cells, reading(note(15, 4)), { open: true });
    expect(ops).toMatchObject([{ k: 'note', tick: 480, num: 1, den: 4 }]);
  });
  it('in the column of a chord, it goes in the chord', () => {
    const cells = [cell(0, [chord(0, 480, 20, [6]), pause(480, 480, 60), pause(960, 960, 120)])];
    const { ops } = put(cells, reading(note(2, 4, { heads: [{ y: 1 }] })));
    expect(ops).toEqual([{ k: 'add', staff: 0, tick: 0, voice: 0, heads: [{ line: 2 }] }]);
  });
  it('what does not fit stays as ink: in a full measure, and past the measure\'s end', () => {
    const full = [cell(0, [0, 1, 2, 3].map((i) => chord(i * 480, 480, 20 + i * 45, [6])))];
    expect(put(full, reading(note(4.5, 4)))).toMatchObject({ ops: [], left: [{ why: 'between' }] });
    const some = [cell(0, [chord(0, 480, 20, [6]), pause(480, 480, 60), pause(960, 960, 120)]), empty(1)];
    expect(put(some, reading(note(15, 1)), { open: true })).toMatchObject({ ops: [], left: [{ why: 'full' }] });
  });
  it('the notes under one beam go in together or not at all', () => {
    const cells = [cell(0, [chord(0, 960, 20, [6]), chord(960, 720, 60, [6]), pause(1680, 240, 120)])];
    const { ops, left } = put(cells, reading(note(13, 8, { beam: 1 }), note(16, 8, { beam: 1 })), { open: true });
    expect(ops).toEqual([]);
    expect(left.map((l) => l.why)).toEqual(['full', 'full']);
  });
  it('a rest the person wrote is never written over', () => {
    const cells = [cell(0, [pause(0, 480, 20), pause(480, 480, 60), pause(960, 960, 120)])];
    const mine = (_s: number, tick: number): boolean => tick === 0;
    expect(put(cells, reading(note(15, 4)), { open: true, mine }).ops).toMatchObject([{ tick: 480 }]);
  });
  it('what is at the right of ink not read waits for it', () => {
    const { ops, left } = put([empty(0)], reading(note(3, 4), note(20, 4)), { open: true, unread: [10] });
    expect(ops).toMatchObject([{ tick: 0 }]);
    expect(left).toMatchObject([{ why: 'after' }]);
  });
  it('a beam over printed quarters makes them eighths, one step', () => {
    const cells = [cell(0, [chord(0, 480, 20, [6]), chord(480, 480, 60, [5]), pause(960, 960, 120)])];
    const drawn = [0, 1].map((printed) => note(printed ? 6 : 2, 8, { printed, heads: [], beam: 1, strokes: [1] }));
    expect(put(cells, reading(...drawn)).ops).toEqual([{ k: 'beam', staff: 0, ticks: [0, 480], num: 1, den: 8, end: 960 }]);
  });
  it('a tie between two printed notes, over the barline too', () => {
    const cells = [cell(0, [chord(0, 1440, 20, [6]), chord(1440, 480, 180, [6])]), cell(1, [chord(1920, 480, 220, [6]), pause(2400, 1440, 300)])];
    const { ops } = put(cells, reading({ type: 'tie', from: { printed: 1 }, to: { printed: 2 }, y: 3, strokes: [9] }));
    expect(ops).toEqual([{ k: 'tie', staff: 0, tick: 1440, line: 6, to: 1920 }]);
  });
  it('the times of the notes, dotted too', () => {
    expect([ticksOf(1, 0), ticksOf(4, 1), ticksOf(8, 1), ticksOf(32, 0)]).toEqual([1920, 720, 360, 60]);
  });
});

describe('the pen: the open measure', () => {
  it('has room to write by hand, and goes on over the empty ones that follow', () => {
    const paper = layPaper([empty(0), empty(1), empty(2)], 0, 0, 8, nobody)!;
    expect(paper.cells.map((c) => c.cell.measure)).toEqual([0, 1, 2]);
    // (16 sixteenths a little over two spaces apart)
    for (const c of paper.cells) expect((c.x1 - c.x0) / 10).toBeGreaterThanOrEqual(36);
    expect(paper.flap).toBe(false);
  });
  it('does not cover what is written after it, but for a slip when there is no other room', () => {
    const written = cell(1, [chord(1920, 1920, 240, [6])]);
    const paper = layPaper([empty(0), written, empty(2)], 0, 0, 8, nobody)!;
    expect(paper.cells).toHaveLength(1);
    expect(paper.x1).toBeLessThanOrEqual(paper.x0 + 16 * 10 + 200);
    const tight = layPaper([cell(0, [chord(0, 1440, 150, [6]), pause(1440, 480, 185)]), written], 0, 0, 8, nobody)!;
    expect(tight.flap).toBe(true);
    expect((tight.x1 - tight.x0) / 10).toBeCloseTo(11);
  });
  it('starts at the first measure with room', () => {
    const full = cell(0, [chord(0, 1920, 100, [6])]);
    const seen = { x0: 0, y0: 0, x1: 900, y1: 600 };
    expect(firstOpen([full, empty(1), empty(2)], nobody, seen)).toEqual({ staff: 0, measure: 1 });
    expect(firstOpen([full], nobody, seen)).toBeNull();
    // Of two staves the upper one, although its room is further on; of what is not seen, only when there is no other
    const lower = [0, 1, 2].map((m) => ({ ...empty(m), staff: 1, y: 205 }));
    expect(firstOpen([...lower, full, empty(1)], nobody, seen)).toEqual({ staff: 0, measure: 1 });
    expect(firstOpen([...lower, full, empty(1)], nobody, { ...seen, x1: 190 })).toEqual({ staff: 1, measure: 0 });
    expect(firstOpen([full, empty(7)], nobody, seen)).toEqual({ staff: 0, measure: 7 });
  });
});

describe('the pen: a measure as long as it is written', () => {
  it('its paper has no end, and is much wider', () => {
    const cells = [empty(0), empty(1)];
    const paper = layPaper(cells, 0, 0, 1, nobody, Infinity, 1)!;
    expect(paper.open).toBe(true);
    expect(paper.cells).toHaveLength(1);
    expect(paper.x1 - paper.x0).toBeGreaterThanOrEqual(400);
    // Past what is written, however far
    expect(layPaper(cells, 0, 0, 1, nobody, Infinity, 2000)!.x1).toBeGreaterThanOrEqual(2000);
  });
  it('takes more than the time signature has', () => {
    const cells = [empty(0), empty(1)];
    const five = reading(...[10, 30, 50, 70, 90].map((x) => note(x / 10, 4)));
    const [slot, ...others] = slotsOf(cells, [layPaper(cells, 0, 0, 1, nobody, Infinity, 1)!]);
    const placed = place(five, [{ ...slot, x1: Infinity, cap: 7680 }, ...others], origin, printedOf(cells, origin).els, nobody, []);
    expect(placed.made.map((m) => m.tick)).toEqual([0, 480, 960, 1440, 1920]);
  });
  it('the time signature it would have: 3/4 and 6/8 by the notes under one beam', () => {
    const eighths = (each: number): { k: string; beam: number; num: number; den: number }[] => Array.from({ length: 6 }, (_v, i) => ({ k: 'note', beam: Math.floor(i / each), num: 1, den: 8 }));
    expect(meterFor(1440)).toEqual([3, 4]);
    expect(meterFor(1440, eighths(2))).toEqual([3, 4]);
    expect(meterFor(1440, eighths(3))).toEqual([6, 8]);
    expect(meterFor(2400)).toEqual([5, 4]);
    expect(meterFor(1680)).toEqual([7, 8]);
    expect(meterFor(120)).toEqual([1, 16]);
  });
});

describe('the pen: what it takes, chooses and rubs out', () => {
  const cells = [cell(0, [chord(0, 480, 20, [6]), chord(480, 480, 60, [4]), chord(960, 480, 100, [2, 6]), pause(1440, 480, 150)])];
  it('a head, only when the point is on it', () => {
    expect(headAt(cells, 21, 131)?.el.tick).toBe(0);
    // Beside it, the ink of a dot, an accidental, a stem or a tie
    for (const [x, y] of [[33, 130], [8, 130], [27, 118], [20, 140]]) expect(headAt(cells, x, y)).toBeNull();
    // A finger is wider
    expect(headAt(cells, 30, 130, 0.9)?.el.tick).toBe(0);
  });
  it('a loop chooses whole chords, and what is between them', () => {
    const loop = [{ x: 45, y: 80 }, { x: 120, y: 80 }, { x: 120, y: 125 }, { x: 45, y: 125 }];
    const picked = pick(cells, loop)!;
    expect([picked.from, picked.to, picked.notes.length]).toEqual([480, 1440, 3]);
    expect(pick(cells, loop.map((p) => ({ x: p.x + 500, y: p.y })))).toBeNull();
  });
  it('a zigzag takes the heads it covers; the rests only when the person wrote them', () => {
    const over = [{ x: 90, y: 125 }, { x: 110, y: 135 }];
    expect(under(cells, over, nobody)).toMatchObject([{ el: { tick: 960 }, lines: [6] }]);
    const rests = [{ x: 140, y: 100 }, { x: 165, y: 140 }];
    expect(under(cells, rests, nobody)).toEqual([]);
    expect(under(cells, rests, () => true)).toHaveLength(1);
    expect(rubbed(cells, [{ x: 60, y: 120 }], 2)).toMatchObject([{ el: { tick: 480 }, lines: null }]);
  });
});

describe('the pen: the texts', () => {
  it('are there in the seven languages, with the same values, and never name MuseScore', () => {
    const keys = Object.keys(INK_TEXTS.en).sort();
    expect(Object.keys(INK_TEXTS).sort()).toEqual(['de', 'en', 'es', 'fr', 'ja', 'pt', 'zh']);
    for (const [lang, texts] of Object.entries(INK_TEXTS) as [string, Record<string, string>][]) {
      expect(Object.keys(texts).sort(), lang).toEqual(keys);
      for (const key of keys) {
        expect(texts[key], `${lang} ${key}`).toBeTruthy();
        expect(texts[key]).not.toMatch(/MuseScore/i);
        expect((texts[key].match(/%\d/g) ?? []).sort(), `${lang} ${key}`).toEqual(((INK_TEXTS.en as Record<string, string>)[key].match(/%\d/g) ?? []).sort());
      }
    }
  });
});
