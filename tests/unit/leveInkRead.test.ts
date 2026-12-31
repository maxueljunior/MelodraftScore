// The pen's reader (leve/src/ink/inkRead.ts): what each drawing is, in the hands tests/ink/hands.ts makes by code.
import { describe, expect, it } from 'vitest';
import { isLasso, isScratch, readInk, type Printed, type Pt, type ReadNote, type ReadRest } from '../../leve/src/ink/inkRead';
import { barsOf, meterOf } from '../../leve/src/ink/inkFrame';
import { settleRests } from '../../leve/src/ink/inkPlace';
import type { LookCell } from '../../leve/src/ink/inkWrite';
import { hand, measure, write, type Hand, type TNote, type Truth } from '../ink/hands';
import { scene } from '../ink/people';
import { check } from '../ink/score';

/** A steady hand: what is tested is the symbol, not the trembling */
const steady = (more: Partial<Hand> = {}): Hand => ({ ...hand(5), tremble: 0.015, miss: 0.03, slant: 0.05, head: 'slash', headSize: 1, gap: 0, flag: 'curved', order: 'notes', joined: 'none', sample: 0.1, grid: 0, ...more });
const n = (x: number, y: number, base: TNote['base'], more: Partial<TNote> = {}): TNote => ({ type: 'note', x, heads: [y], base, dots: 0, up: y >= 2, ...more });
const rest = (x: number, base: TNote['base'], dots: 0 | 1 = 0): Truth => ({ type: 'rest', x, base, dots });
const read = (truth: Truth[], h = steady()): ReturnType<typeof readInk> => readInk(write(h, truth).map((points, id) => ({ id, points })));
const said = (items: ReturnType<typeof readInk>['items']): string =>
  items
    .filter((i): i is ReadNote | ReadRest => i.type !== 'tie' && i.type !== 'slur')
    .map((i) => `${i.type === 'rest' ? 'r' : 'n'}${i.base}${'.'.repeat(i.dots)}${i.type === 'note' ? i.heads.map((q) => q.sign ?? '').join('') : ''}`)
    .join(' ');

describe('the pen: what a drawing is', () => {
  for (const head of ['slash', 'blob', 'loop'] as const) {
    it(`notes from the whole to the thirty-second, the head a ${head}`, () => {
      const out = read([n(2, 2.5, 1), n(6, 2.5, 2), n(10, 3, 4), n(14, 3, 8), n(18, 3, 16), n(22, 3, 32)], steady({ head }));
      expect(said(out.items)).toBe('n1 n2 n4 n8 n16 n32');
    });
  }
  it('rests from the whole to the thirty-second', () => {
    expect(said(read([rest(2, 1), rest(6, 2), rest(10, 4), rest(14, 8), rest(18, 16), rest(22, 32)]).items)).toBe('r1 r2 r4 r8 r16 r32');
  });
  it('dots and accidentals', () => {
    expect(said(read([n(3, 3, 4, { dots: 1 }), n(9, 2.5, 4, { acc: ['sharp'] }), n(14, 2.5, 2, { acc: ['flat'] }), n(20, 1.5, 4, { acc: ['natural'] })]).items)).toBe('n4. n4sharp n2flat n4natural');
  });
  describe('what is no note is asked, and is not written', () => {
    const way = (dx: number, dy: number, k: number, ...p: [number, number][]): Pt[] => p.slice(1).flatMap(([x, y], i) => Array.from({ length: 13 }, (_v, j) => ({ x: dx + k * (p[i][0] + ((x - p[i][0]) * j) / 12), y: dy + k * (p[i][1] + ((y - p[i][1]) * j) / 12) })).slice(i ? 1 : 0));
    const belly: [number, number][] = [[0, 0.4], [0.2, 0.1], [0.5, 0], [0.85, 0.15], [0.95, 0.5], [0.8, 0.9], [0.45, 1.1], [0, 0.9]];
    const clef: [number, number][] = [[1, 4.6], [0.7, 4.1], [1, 3.7], [1.5, 4], [1.6, 4.8], [1, 5.4], [0.3, 5.1], [0, 4.3], [0.4, 3.2], [1.2, 2.2], [1.5, 1.1], [1.2, 0], [0.8, 0.8], [0.85, 2], [1.2, 6.2], [1, 7], [0.5, 7], [0.4, 6.5]];
    const written: Printed = { id: 1, x: 5.4, heads: [2.5], up: true, stem: { x: 6, tip: -1 }, base: 4, dots: 0 };
    const cases: [string, Pt[][], Printed[]][] = [
      ['a p under a note', [way(5, 6, 1.4, [0, 0.1], [0, 2.1]), way(5, 6, 1.4, ...belly)], [written]],
      ['a p on the staff', [way(5, 1, 1.4, [0, 0.1], [0, 2.1]), way(5, 1, 1.4, ...belly)], []],
      ['an f under a note', [way(5, 6, 1.3, [1.3, 0.2], [1.1, 0], [0.8, 0.3], [0.5, 1.6], [0.3, 2.2], [0, 2.3]), way(5, 6, 1.3, [0.3, 0.9], [1.1, 0.9])], [written]],
      ['a treble clef', [way(5, -1.2, 1, ...clef)], []],
    ];
    for (const [name, strokes, on] of cases) {
      it(name, () => {
        for (const done of [false, true]) expect(readInk(strokes.map((points, id) => ({ id, points })), on, done).items).toEqual([]);
      });
    }
    it('but for what was read as a rest, which is not looked at again: a bass clef is still an eighth rest', () => {
      const clef = [way(5, 0, 1, [0.2, 1], [0.5, 1.2], [0.6, 0.8], [0.2, 0.6], [0.3, 0.2], [0.9, 0], [1.5, 0.5], [1.4, 1.6], [0.8, 2.6], [0, 3.2]), way(5, 0, 1, [2, 0.5], [2.08, 0.55]), way(5, 0, 1, [2, 1.4], [2.08, 1.45])];
      expect(readInk(clef.map((points, id) => ({ id, points })), [], true).items.map((i) => [i.type, 'base' in i && i.base])).toEqual([['rest', 8]]);
    });
    it('with what it was read as for the answer, and its strokes in one question', () => {
      const [, strokes, on] = cases[0];
      const { doubts } = readInk(strokes.map((points, id) => ({ id, points })), on, true);
      expect(doubts.map((d) => [d.why, [...d.strokes].sort(), d.choices.length])).toEqual([['other', [0, 1], 1]]);
    });
  });
  describe('a sharp is two lines crossed by two, however it is drawn, on a written note', () => {
    const at = (x: number, y: number): Printed => ({ id: 7, x, heads: [y], up: false, stem: { x: x - 0.55, tip: y + 3.5 }, base: 4, dots: 0 });
    const way = (...p: [number, number][]): Pt[] => p.slice(1).flatMap(([x1, y1], i) => Array.from({ length: 13 }, (_v, k) => ({ x: p[i][0] + ((x1 - p[i][0]) * k) / 12, y: p[i][1] + ((y1 - p[i][1]) * k) / 12 })).slice(i ? 1 : 0));
    const four = (h: number, w: number, lean: number): Pt[][] => [way([5 - w / 2 + lean, 2 - h / 2], [5 - w / 2 - lean, 2 + h / 2]), way([5 + w / 2 + lean, 2 - h / 2], [5 + w / 2 - lean, 2 + h / 2]), way([5 - w, 2 - h * 0.13], [5 + w, 2 - h * 0.2]), way([5 - w, 2 + h * 0.2], [5 + w, 2 + h * 0.13])];
    const see = (strokes: Pt[][], done = false): ReturnType<typeof readInk> => readInk(strokes.map((points, id) => ({ id, points })), [at(7.4, 2)], done);
    for (const [name, h, w, lean] of [['as printed', 2.8, 0.6, 0], ['tall', 4.4, 1, 0.1], ['small', 1.7, 0.5, 0.05], ['leaning', 3, 0.7, 0.4], ['wide', 2, 1.2, 0]] as const) {
      it(name, () => {
        for (const order of [[0, 1, 2, 3], [2, 3, 0, 1], [0, 2, 1, 3], [3, 1, 2, 0]]) {
          const strokes = order.map((i) => four(h, w, lean)[i]);
          const { items, doubts, waiting } = see(strokes);
          expect([said(items), (items[0] as ReadNote).printed, doubts, waiting], `${order}`).toEqual(['n4sharp', 7, [], []]);
          // Half of it waits for the rest: it is never one more note
          for (const k of [1, 2, 3]) expect([said(see(strokes.slice(0, k)).items), see(strokes.slice(0, k)).doubts], `${order}, ${k}`).toEqual(['', []]);
        }
      });
    }
    it('one line forgotten: a sharp once the hand is still', () => {
      expect(said(see(four(2.8, 0.6, 0).slice(0, 3)).items)).toBe('');
      expect(said(see(four(2.8, 0.6, 0).slice(0, 3), true).items)).toBe('n4sharp');
    });
    it('a flat and a natural by a written note are not a half note and a stem', () => {
      const flat = way([4.7, 0.1], [4.7, 2.6], [5.4, 2.1], [5.3, 1.5], [4.7, 1.7]);
      expect(said(see([flat], true).items)).toBe('n4flat');
      const natural = [way([4.6, 0.6], [4.6, 2.6], [5.4, 2.4]), way([4.6, 1.6], [5.4, 1.4], [5.4, 3.4])];
      expect(said(see(natural).items)).toBe('n4natural');
      expect(said(see(natural.slice(0, 1)).items)).toBe('');
    });
  });
  it('what comes late goes on the note just written: a stem on a whole note, a flag on a quarter', () => {
    const on = (base: Printed['base']): Printed => ({ id: 1, x: 3, heads: [3], up: true, stem: base === 1 ? null : { x: 3.55, tip: -0.5 }, base, dots: 0 });
    const only = (truth: Truth, keep: (top: number, low: number) => boolean, over: Printed, h: number): ReadNote | null => {
      const all = write(hand(h), [truth]).map((points, id) => ({ id, points }));
      const strokes = all.filter(({ points }) => keep(Math.min(...points.map((q) => q.y)), Math.max(...points.map((q) => q.y))));
      // (some hands draw the stem and the rest in one stroke)
      return strokes.length === 1 && all.length === (truth.type === 'note' && truth.base === 8 ? 3 : 2) ? (readInk(strokes, [over]).items[0] as ReadNote) : null;
    };
    const hands = Array.from({ length: 60 }, (_v, h) => h + 1);
    const stems = hands.map((h) => only(n(3, 3, 2, { up: true }), (top, low) => low - top > 2.2, on(1), h)).filter((o) => o !== null);
    const flags = hands.map((h) => only(n(3, 3, 8, { up: true }), (_top, low) => low < 1.9, on(4), h)).filter((o) => o !== null);
    expect(Math.min(stems.length, flags.length)).toBeGreaterThan(30);
    for (const o of stems) expect(o).toMatchObject({ printed: 1, base: 2 });
    for (const o of flags) expect(o).toMatchObject({ printed: 1, base: 8 });
  });
  it('the first hook of a longer rest waits for the others, and a box rest in its place is not asked about', () => {
    for (let h = 1; h < 40; h += 1) {
      const ink = write(hand(h), [rest(3, 32)]).map((points, id) => ({ id, points }));
      expect(said(readInk(ink).items), `${h}`).toBe('r32');
      expect(said(readInk(ink.slice(0, 1)).items), `${h}`).not.toMatch(/n/);
    }
    const plain = (base: 1 | 2): number => Array.from({ length: 100 }, (_v, h) => said(read([rest(3, base)], hand(h + 1)).items) === `r${base}`).filter(Boolean).length;
    expect(Math.min(plain(1), plain(2))).toBeGreaterThan(85);
  });
  it('a chord is one note with its heads', () => {
    const [chord] = read([n(3, 0, 4, { heads: [1, 2, 3], up: true })]).items as ReadNote[];
    expect(chord.heads).toHaveLength(3);
  });
  it('beams of one, two and three, mixed in one group', () => {
    const at = (x: number, base: TNote['base'], dots: 0 | 1 = 0): TNote => n(x, 3, base, { beam: 1, up: true, dots });
    expect(said(read([at(2, 8), at(5, 16), at(8, 16)]).items)).toBe('n8 n16 n16');
    expect(said(read([at(2, 8, 1), at(5, 32), at(8, 32)]).items)).toBe('n8. n32 n32');
  });
  it('a ledger line goes with its note, and changes nothing in it', () => {
    for (const y of [-1, -1.5, 5, 5.5]) {
      const strokes = write(steady(), [n(4, y, 4, { up: y > 2 })]);
      const at = y < 0 ? -1 : 5;
      const all = [...strokes, [{ x: 3.2, y: at }, { x: 3.7, y: at + 0.01 }, { x: 4.2, y: at }, { x: 4.8, y: at + 0.02 }]].map((points, id) => ({ id, points }));
      const { items, waiting, doubts } = readInk(all);
      expect([said(items), waiting, doubts, Math.round((items[0] as ReadNote).heads[0].y * 2) / 2], `${y}`).toEqual(['n4', [], [], y]);
    }
  });
  it('a head with no stem waits, and is never a note', () => {
    const out = readInk([{ id: 0, points: [{ x: 2, y: 3.2 }, { x: 2.5, y: 3 }, { x: 3, y: 2.8 }] }]);
    expect(out.items).toHaveLength(0);
    expect(out.waiting).toEqual([0]);
  });
  it('a scribble is a doubt, not a note', () => {
    const curl = Array.from({ length: 60 }, (_v, i) => ({ x: 3 + i * 0.05 + 1.6 * Math.cos(i * 0.6), y: 2 + 1.7 * Math.sin(i * 0.41) }));
    expect(readInk([{ id: 0, points: curl }]).items).toHaveLength(0);
  });
  it('the strokes come in any order', () => {
    const strokes = write(steady(), [n(2, 3, 8, { beam: 1, up: true }), n(5, 2.5, 8, { beam: 1, up: true })]);
    const back = [...strokes].reverse();
    expect(said(readInk(back.map((points, id) => ({ id, points }))).items)).toBe('n8 n8');
  });
  it('a zigzag is a scratch and a closed line is a lasso; a note is neither', () => {
    const zigzag = Array.from({ length: 7 }, (_v, i) => ({ x: i * 0.4 + (i % 2 ? 2 : 0), y: 1 + i * 0.25 }));
    expect(isScratch(zigzag)).toBe(true);
    const loop = Array.from({ length: 40 }, (_v, i) => ({ x: 6 * Math.cos((i / 39) * 6.3), y: 4 * Math.sin((i / 39) * 6.3) }));
    expect(isLasso(loop)).toBe(true);
    for (const stroke of write(steady({ head: 'loop' }), [n(2, 3, 4), n(6, 2, 1), rest(10, 4)])) {
      expect(isScratch(stroke)).toBe(false);
      expect(isLasso(stroke)).toBe(false);
    }
  });
  it('60 measures in 20 hands: at least 95% right of what it converts', () => {
    let [right, wrong] = [0, 0];
    for (let i = 0; i < 60; i += 1) {
      const truth = measure(i + 1);
      for (const c of check(truth, write(hand((i % 20) + 1), truth)).counts.values()) {
        right += c.right;
        wrong += c.wrong;
      }
    }
    expect(right).toBeGreaterThan(200);
    expect(right / (right + wrong)).toBeGreaterThan(0.95);
  });
});

// What the first testers drew (videos of 2026-12-28), and the reader of then did not read
describe('the pen: people who only want the notes in the score', () => {
  const line = (...p: [number, number][]): Pt[] => p.slice(1).flatMap((b, i) => Array.from({ length: 15 }, (_v, k) => ({ x: p[i][0] + ((b[0] - p[i][0]) * k) / 14, y: p[i][1] + ((b[1] - p[i][1]) * k) / 14 })));
  const ring = (x: number, y: number): Pt[] => Array.from({ length: 40 }, (_v, i) => ({ x: x + 0.6 * Math.cos(-1.2 + (i / 39) * 6.3), y: y + 0.45 * Math.sin(-1.2 + (i / 39) * 6.3) }));
  const arc = (x0: number, y0: number, x1: number, y1: number, high: number): Pt[] => Array.from({ length: 30 }, (_v, i) => ({ x: x0 + ((x1 - x0) * i) / 29, y: y0 + ((y1 - y0) * i) / 29 - high * Math.sin((Math.PI * i) / 29) }));
  const dash = (x: number, y: number): Pt[] => line([x - 0.5, y + 0.3], [x + 0.5, y - 0.3]);
  const printed = (id: number, x: number, y: number): Printed => ({ id, x, heads: [y], up: false, stem: { x: x - 0.55, tip: y + 3.5 }, base: 8, dots: 0 });
  const of = (strokes: Pt[][], on: Printed[] = []) => readInk(strokes.map((points, id) => ({ id, points })), on);
  const sure = (strokes: Pt[][], on: Printed[] = []) => {
    const out = of(strokes, on);
    expect([out.doubts, out.waiting]).toEqual([[], []]);
    return out;
  };
  const cases: [string, Pt[][], string][] = [
    ['a half note, its stem up at the left', [ring(2, 3), line([1.4, 3], [1.4, -0.3])], 'n2'],
    ['a half note, its stem down at the right', [ring(2, 1), line([2.6, 1], [2.6, 4.3])], 'n2'],
    ['a quarter note, its stem up at the left', [dash(2, 3), line([1.5, 3.2], [1.5, -0.2])], 'n4'],
    ['a stem that stops half a space before its head', [ring(2, 3), line([3.1, 2.6], [3.1, -0.6])], 'n2'],
    ['two quavers not painted, stems at the left', [ring(2, 3), ring(5, 2.5), line([1.4, 3], [1.4, -0.5]), line([4.4, 2.5], [4.4, -0.5]), line([1.3, -0.5], [4.5, -0.5])], 'n8 n8'],
    ['a quaver not painted, with its flag', [ring(2, 1), line([1.4, 1], [1.4, 4.5]), line([1.4, 4.5], [2.4, 3.3])], 'n8'],
  ];
  for (const [name, strokes, want] of cases) it(name, () => expect(said(sure(strokes).items)).toBe(want));
  it('three half notes on a stem at the left are a chord', () => {
    const [chord] = sure([ring(2, 3), ring(2, 2), ring(2, 1), line([1.4, 3], [1.4, -1.5])]).items as ReadNote[];
    expect([chord.base, chord.heads.length]).toEqual([2, 3]);
  });
  it('an x is a double sharp, two flats a double flat, and a sharp a space and a half too high is of the only note near', () => {
    const note = [printed(1, 4.5, 1)];
    const sign = (strokes: Pt[][]): unknown => (sure(strokes, note).items[0] as ReadNote).heads[0].sign;
    const flat = (x: number): Pt[] => line([x, -1], [x, 1.5], [x + 0.7, 1.1], [x + 0.7, 0.7], [x, 0.7]);
    expect(sign([line([2.2, 0.3], [3.2, 1.7]), line([3.2, 0.3], [2.2, 1.7])])).toBe('sharp2');
    expect(sign([flat(2.6)])).toBe('flat');
    expect(sign([line([2.5, -1.9], [2.5, 0.8]), line([3.1, -2], [3.1, 0.7]), line([2.1, -0.7], [3.6, -1]), line([2.1, 0.2], [3.6, -0.1])])).toBe('sharp');
  });
  it('an arc is a tie between two notes of a height in a row, and a slur between any others', () => {
    const row = [printed(1, 2, 1), printed(2, 5, 1), printed(3, 8, 2), printed(4, 11, 1)];
    const got = (stroke: Pt[]): unknown => sure([stroke], row).items.map((i) => (i.type === 'tie' || i.type === 'slur' ? [i.type, i.from.printed, i.to.printed] : i.type));
    expect(got(arc(2, 0.3, 5, 0.3, 0.7))).toEqual([['tie', 1, 2]]);
    expect(got(arc(5, 0.3, 8, 1.3, 0.8))).toEqual([['slur', 2, 3]]);
    expect(got(arc(2, 1, 11, 1, 4.4))).toEqual([['slur', 1, 4]]);
  });
  it('says what each thing not finished lacks, one by one', () => {
    const lacks = (strokes: Pt[][], on: Printed[] = []): unknown => of(strokes, on).waits.map((w) => [w.why, [...w.strokes].sort(), w.sign].filter((v) => v !== undefined));
    expect(lacks([dash(2, 3)])).toEqual([['head', [0]]]);
    expect(lacks([line([2, 3], [2, -0.3])])).toEqual([['stem', [0]]]);
    expect(lacks([line([2.5, -0.4], [2.5, 2.3]), line([3.1, -0.5], [3.1, 2.2]), line([2.1, 0.8], [3.6, 0.5]), line([2.1, 1.7], [3.6, 1.4])])).toEqual([['sign', [0, 1, 2, 3], 'sharp']]);
    expect(lacks([arc(2, 0.3, 6, 0.3, 1.2)])).toEqual([['arc', [0]]]);
    // A note read well beside something that is not
    const both = of([dash(2, 3), line([2.5, 3], [2.5, -0.3]), line([9, 3], [9, -0.3])]);
    expect([said(both.items), both.waits]).toEqual(['n4', [{ strokes: [2], why: 'stem' }]]);
  });
  // The ways of drawing seen in the handwriting of real musicians (HOMUS), drawn anew here: none of their drawings is kept
  const blob = (x: number, y: number): Pt[] => Array.from({ length: 30 }, (_v, i) => ({ x: x + 0.2 * Math.cos((i / 29) * 8), y: y + 0.2 * Math.sin((i / 29) * 8) }));
  const turn = (x: number, y: number, w: number, h: number, a: number, z: number): Pt[] => Array.from({ length: 30 }, (_v, i) => ({ x: x + w * Math.cos(a + ((z - a) * i) / 29), y: y + h * Math.sin(a + ((z - a) * i) / 29) }));
  const real: [string, Pt[][], string][] = [
    ['a quarter rest in a stroke', [line([2, 0], [2.7, 0.9], [2.1, 1.6], [2.9, 2.6], [2.2, 2.5], [2.1, 3], [2.5, 3.5])], 'r4'],
    ['a quarter rest in two strokes', [line([2, 0.2], [2.8, 1.1], [2.1, 1.9], [3, 2.8]), turn(2.6, 3.1, 0.55, 0.45, -0.9, -4.6)], 'r4'],
    ['a quarter rest like a lightning', [line([2.6, 0], [2.1, 1.4], [2.9, 1.7], [2.3, 3.4])], 'r4'],
    ['an eighth rest like a seven', [line([2, 1], [3, 1], [2.4, 3.1])], 'r8'],
    ['an eighth rest with its dot painted', [blob(2.2, 1), line([2.3, 1.2], [3.2, 0.8], [2.5, 3.1])], 'r8'],
    ['a sixteenth rest with its dots painted', [blob(2.2, 1), blob(1.9, 2.1), line([2.3, 1.2], [3.3, 0.8], [2.4, 4]), line([2, 2.3], [2.9, 1.9])], 'r16'],
    ['a thirty-second rest with its dots painted', [blob(2.2, 0), blob(1.9, 1.1), blob(1.6, 2.1), line([2.3, 0.2], [3.4, -0.2], [2.3, 4]), line([2, 1.3], [3, 0.9]), line([1.7, 2.3], [2.7, 1.9])], 'r32'],
    ['a thirty-second rest, its line first', [line([3.4, 0], [2.4, 4]), line([2.1, 0.1], [2.4, 0.4], [3.3, 0]), line([1.8, 1.2], [2.1, 1.5], [3.1, 1.1]), line([1.6, 2.3], [1.9, 2.6], [2.8, 2.2])], 'r32'],
    ['a quarter note scribbled in a stroke', [line([2, 3.2], [2.9, 2.9], [2.1, 3.3], [2.95, 3], [2.15, 3.4], [3, 3.1], [3, -0.3])], 'n4'],
    ['a half note whose head does not close', [turn(2, 3, 0.6, 0.45, 0.5, 5.9), line([2.6, 2.8], [2.6, -0.3])], 'n2'],
  ];
  for (const [name, strokes, want] of real) it(name, () => expect(said(sure(strokes).items)).toBe(want));
  it('a natural and a double sharp drawn in a stroke', () => {
    const note = [printed(1, 4.4, 1)];
    const sign = (strokes: Pt[][]): unknown => {
      const out = readInk(strokes.map((points, id) => ({ id, points })), note, true);
      expect([out.items.length, out.doubts, out.waiting]).toEqual([1, [], []]);
      return (out.items[0] as ReadNote).heads[0].sign;
    };
    expect(sign([line([2, -0.8], [2, 1.5], [2.8, 1.3], [2.8, 0.3], [2, 0.5], [2.8, 0.3], [2.8, 2.5])])).toBe('natural');
    expect(sign([line([2, 0.5], [3, 1.5], [3, 0.5], [2, 1.5])])).toBe('sharp2');
  });
  describe('a whole measure as people write it: nothing quite touches (inkPage.ts)', () => {
    const full = (x: number, y: number): Pt[] => line([x - 0.55, y + 0.25], [x + 0.35, y - 0.3], [x - 0.45, y + 0.35], [x + 0.5, y - 0.2], [x - 0.3, y + 0.35], [x + 0.55, y]);
    const say = (strokes: Pt[][], done = true): unknown => {
      const out = readInk(strokes.map((points, id) => ({ id, points })), [], done);
      return [out.items.map((i) => (i.type === 'note' ? `n${i.base}[${i.heads.map((h) => Math.round(h.y)).join()}]` : i.type === 'rest' ? `r${i.base}` : i.type)).join(' '), out.doubts.length, out.waiting.length];
    };
    it('four eighths under a beam their stems stop short of', () => {
      const heads = [full(2, 3), full(4.5, 2), full(7, 3), full(9.5, 2)];
      const stems = [[2.3, 2.6], [4.8, 1.6], [7.3, 2.6], [9.8, 1.6]].map(([x, y]) => line([x, y], [x, -0.7]));
      expect(say([...heads, ...stems, line([2.1, -1.3], [10, -1.5])])).toEqual(['n8[3] n8[2] n8[3] n8[2]', 0, 0]);
    });
    it('chords whose stem ends above their heads', () => {
      expect(say([full(2, 3), full(2, 4), line([2.3, 2.2], [2.3, -0.5]), full(6, 2), full(6, 4), line([6.3, 3.8], [6.3, -1])])).toEqual(['n4[3,4] n4[2,4]', 0, 0]);
    });
    it('a note over the staff, with its ledger lines', () => {
      expect(say([full(3, -2), line([2.4, -1], [3.6, -1]), line([2.4, -2], [3.6, -2]), line([2.8, -1.9], [2.8, 1.8]), full(7, 2), line([7.3, 2], [7.3, -1.4])])).toEqual(['n4[-2] n4[2]', 0, 0]);
    });
    it('a sixteenth rest between two notes of a beam, up where they are and down against the beam, its two hooks drawn apart', () => {
      const notes = [full(2, 0), line([1.5, 0], [1.5, 4]), full(7, -0.5), line([6.5, -0.5], [6.5, 4]), line([1.4, 4], [6.6, 4])];
      for (const y of [0, 1.5]) {
        const hooks = [line([3.4, y - 1.1], [3.6, y - 0.7], [4.6, y - 1.1], [3.6, y + 1.2]), line([3.1, y - 0.2], [3.3, y + 0.2], [4.1, y])];
        expect(say([...notes, ...hooks])).toEqual(['n8[0] r16 n8[0]', 0, 0]);
      }
    });
    it('heads painted flat, under two beams that do not reach the stems', () => {
      const thin = (x: number, y: number): Pt[] => line([x - 0.7, y + 0.12], [x + 0.7, y - 0.12], [x - 0.6, y + 0.18], [x + 0.65, y], [x - 0.5, y + 0.05]);
      const stems = [2.6, 5.1].map((x) => line([x, 2.7], [x, -0.8]));
      expect(say([thin(2, 3), thin(4.5, 3), ...stems, line([2.5, -1], [5.3, -1]), line([2.9, -0.2], [4.7, -0.2])])).toEqual(['n16[3] n16[3]', 0, 0]);
    });
    it('the second head of a chord, a dash across the stem, is no flag', () => {
      expect(say([full(5, 0), line([4.5, 0.1], [4.5, 5]), line([4.1, 3.4], [5, 3.05]), full(9, 1), line([8.5, 1.1], [8.5, 4.6])])).toEqual(['n4[0,3] n4[1]', 0, 0]);
    });
  });
  it('a head as much painted as open, with its flat: which of the two notes it is, is asked', () => {
    const wound = Array.from({ length: 50 }, (_v, i) => ({ x: 4 + 0.62 * (1 - i / 98) * Math.cos((i / 49) * 11.3), y: 2.5 + 0.45 * (1 - i / 98) * Math.sin((i / 49) * 11.3) }));
    const flat = write(hand(44), [n(4, 2.5, 2, { acc: ['flat'] })]).filter((s) => s.every((q) => q.x < 3.35));
    const out = of([wound, line([4.6, 2.45], [4.6, -0.75]), ...flat]);
    expect([out.items.length, out.doubts.map((d) => said(d.choices))]).toEqual([0, ['n2flat n4flat']]);
  });
  it('a stem with three flags is one note, though a flag may look like a head or the four like a sharp', () => {
    const flags = (dy: number): Pt[][] => [0, 0.7, 1.4].map((k) => line([3, dy + k], [3.6, dy + k + 0.45], [3.7, dy + k + 0.9]));
    expect(said(sure([dash(2.6, 4.2), line([3, 3.4], [3, 0]), ...flags(0)]).items)).toBe('n32');
  });
  it('a sixteenth rest with a dot and a hook drawn apart, twice', () => {
    expect(said(sure([blob(2, 1), line([2.3, 1.2], [3.2, 0.9]), blob(1.8, 2), line([2.1, 2.2], [2.9, 1.9]), line([3.3, 0.6], [2.4, 4])]).items)).toBe('r16');
  });
  it('hurried people made by code: nearly all read, and hardly ever wrong', () => {
    let [right, wrong, asked] = [0, 0, 0];
    for (let seed = 1; seed <= 60; seed += 1) {
      const { truth, strokes, slurs } = scene(seed);
      const { counts, ties, slurs: arcs } = check(truth, strokes, slurs);
      for (const c of [...counts.values(), ties, arcs]) [right, wrong, asked] = [right + c.right, wrong + c.wrong, asked + c.asked];
    }
    expect(right / (right + wrong)).toBeGreaterThan(0.95);
    expect(asked / (right + wrong + asked)).toBeLessThan(0.13);
  });
});

// What a tester's video showed (2026-12-29); the shapes are made here, not theirs
describe('the pen: what a tester drew and was not understood', () => {
  const line = (...p: [number, number][]): Pt[] => p.slice(1).flatMap(([x1, y1], i) => Array.from({ length: 14 }, (_v, k) => ({ x: p[i][0] + ((x1 - p[i][0]) * k) / 13 + 0.02 * Math.sin(k), y: p[i][1] + ((y1 - p[i][1]) * k) / 13 })).slice(i ? 1 : 0));
  const sure = (strokes: Pt[][], printed: Printed[] = []): ReturnType<typeof readInk> => readInk(strokes.map((points, id) => ({ id, points })), printed, true);
  const heads = (strokes: Pt[][]): string => sure(strokes).items.flatMap((i) => (i.type === 'note' ? [`${i.base}:${i.heads.map((h) => h.y).join('+')}`] : [])).join(' ');
  it('a half rest is a box, with three sides, or four, or on a line', () => {
    expect(said(sure([line([4, 2], [4, 1.35], [5.3, 1.4], [5.3, 2])]).items)).toBe('r2');
    expect(said(sure([line([4, 2], [4, 1.35], [5.3, 1.35], [5.3, 2], [4, 2])]).items)).toBe('r2');
  });
  it('a dash across a line under the staff is the head of a note there: its height goes by the lines drawn', () => {
    // Middle C, and the A two lines under the staff
    expect(heads([line([3.3, 5], [4.8, 5]), line([3.7, 5.25], [4.4, 4.75]), line([4.4, 4.8], [4.4, 1.6])])).toBe('4:5');
    expect(heads([line([3.3, 5], [4.8, 5]), line([3.3, 6.1], [4.8, 6.1]), line([3.7, 6.35], [4.4, 5.85]), line([4.4, 5.9], [4.4, 2.6])])).toBe('4:6');
  });
  it('a slur over notes just written under a beam is no rest', () => {
    const printed: Printed[] = [0, 1, 2, 3].map((i) => ({ id: i, x: 4 + 2.2 * i, heads: [3], up: true, stem: { x: 4.55 + 2.2 * i, tip: -0.4 }, base: 8, dots: 0 }));
    const arc = Array.from({ length: 24 }, (_v, i) => ({ x: 4 + (6.6 * i) / 23, y: 4.1 + 1.2 * Math.sin((Math.PI * i) / 23) }));
    expect(sure([arc], printed).items.map((i) => i.type)).toEqual(['slur']);
  });
  it('a whole rest in a measure that has something else is a half rest', () => {
    const cell = { staff: 0, measure: 0, tick: 0, ticks: 1920, beats: 480, x0: 0, x1: 100, y: 0, sp: 10, els: [], no: '' } as unknown as LookCell;
    const whole = (): ReadRest => ({ type: 'rest', base: 1, dots: 0, x: 12, strokes: [9] }) as unknown as ReadRest;
    const note = { type: 'note', base: 4, dots: 0, x: 4, heads: [{ y: 2 }], strokes: [1] } as unknown as ReadNote;
    const slot = { cell, x0: 0, x1: 300, open: 0 };
    const two = { items: [note, whole()], doubts: [], waiting: [] } as unknown as ReturnType<typeof readInk>;
    settleRests(two, [slot], { x: 0, y: 0, sp: 10 }, () => false);
    expect((two.items[1] as ReadRest).base).toBe(2);
    const alone = { items: [whole()], doubts: [], waiting: [] } as unknown as ReturnType<typeof readInk>;
    settleRests(alone, [slot], { x: 0, y: 0, sp: 10 }, () => false);
    expect((alone.items[0] as ReadRest).base).toBe(1);
  });
});

describe('the pen: the measure drawn by hand (inkFrame.ts)', () => {
  const line = (...p: [number, number][]): Pt[] => p.slice(1).flatMap(([x1, y1], i) => Array.from({ length: 14 }, (_v, k) => ({ x: p[i][0] + ((x1 - p[i][0]) * k) / 13 + 0.02 * Math.sin(k), y: p[i][1] + ((y1 - p[i][1]) * k) / 13 })).slice(i ? 1 : 0));
  const ids = (strokes: Pt[][]): { id: number; points: Pt[] }[] => strokes.map((points, id) => ({ id, points }));
  const bar = (x: number, top = -0.3, foot = 4.3): Pt[] => line([x + 0.2, top], [x, foot]);
  it('a line down the staff is a barline, with some of it left out or too long; a stem is not', () => {
    const notes = write(steady(), [n(3, 3, 4), n(7, 1, 4), n(11, 3.5, 2)]);
    expect(barsOf(ids(notes))).toEqual([]);
    for (const [top, foot] of [[-0.3, 4.3], [0.3, 3.8], [-1.2, 5]]) expect(barsOf(ids([...notes, bar(15, top, foot)])).map((b) => b.id), `${top} ${foot}`).toEqual([notes.length]);
  });
  const figures: Record<string, [number, number][][]> = {
    2: [[[0, 0.4], [0.5, 0], [0.9, 0.4], [0, 1.8], [1.2, 1.8]]],
    3: [[[0, 0.2], [0.7, 0], [1, 0.4], [0.4, 0.8], [1.1, 1.3], [0.7, 1.85], [0, 1.8]]],
    4: [[[0.7, 0], [0, 1.1], [1.3, 1.1]], [[0.9, 0.6], [0.85, 1.9]]],
    6: [[[0.9, 0], [0.2, 0.7], [0, 1.4], [0.4, 1.9], [0.9, 1.6], [0.8, 1.1], [0.1, 1.3]]],
    8: [[[0.9, 0.2], [0.5, 0], [0.1, 0.4], [0.5, 0.85], [1, 1.4], [0.5, 1.9], [0.05, 1.45], [0.5, 0.9], [0.9, 0.25]]],
  };
  const put = (figure: string, y: number): Pt[][] => figures[figure].map((s) => line(...s.map(([x, v]): [number, number] => [x + 1, v + y])));
  for (const meter of ['2/4', '3/4', '4/4', '6/8']) {
    it(`the time signature ${meter}, with the notes after it`, () => {
      const [num, den] = meter.split('/');
      const strokes = [...put(num, 0), ...put(den, 2.1), ...write(steady(), [n(8, 3, 4), n(12, 2, 4)])];
      const seen = meterOf(ids(strokes));
      expect([seen?.num, seen?.den].join('/')).toBe(meter);
      expect(seen!.strokes.length).toBe(strokes.length - write(steady(), [n(8, 3, 4), n(12, 2, 4)]).length);
    });
  }
  it('notes at the start of a measure are no time signature', () => {
    for (let seed = 0; seed < 60; seed += 1) expect(meterOf(ids(write(hand(seed), measure(seed)))), String(seed)).toBeNull();
  });
});
