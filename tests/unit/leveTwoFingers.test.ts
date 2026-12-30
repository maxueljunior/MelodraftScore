// Two fingers over the score (item L57; leve/src/twoFingers.ts): hands made by code (tests/ink/twoHands.ts), which shake,
// start one finger late and go faster with the other, only move the score; a pinch zooms it.
import { describe, expect, it } from 'vitest';
import { Rail, TwoFingers, type Finger } from '../../leve/src/twoFingers';
import { anyPan, anyPinch, dice, pan, pinch, type Frame, type Pan } from '../ink/twoHands';

/** The gesture through the frames: the zoom at the end (null: none), when it began and its zoom then, and the movement */
const run = (frames: Frame[], canZoom?: () => boolean) => {
  const hand = new TwoFingers(frames[0].a, frames[0].b, canZoom);
  const out = { zoom: null as number | null, first: null as number | null, at: Infinity, x: 0, y: 0, jump: 0 };
  for (const f of frames.slice(1)) {
    const { dx, dy, ratio } = hand.move(f.a, f.b, f.t);
    if (ratio !== null) {
      if (out.first === null) [out.first, out.at] = [ratio, f.t];
      else out.jump = Math.max(out.jump, Math.abs(Math.log(ratio / out.zoom!)));
      out.zoom = ratio;
    } else {
      out.x += dx;
      out.y += dy;
    }
  }
  return out;
};
const many = <T>(n: number, seed: number, make: (d: () => number) => T): T[] => Array.from({ length: n }, (_v, i) => make(dice(seed + i)));
const steady: Pan = { by: 300, to: 0, ms: 600, apart: 120, angle: 0, faster: 0, late: 0, shake: 0, breath: 0, bend: 0 };

describe('two fingers over the score', () => {
  it('a hand that only moves does not zoom, however it shakes: 1 in 200 at most, and nearly all did before', () => {
    const hands = many(3000, 1, (d) => pan(anyPan(d), d));
    expect(hands.filter((frames) => run(frames).zoom !== null).length / hands.length).toBeLessThan(0.005);
    const spread = ({ a, b }: Frame): number => Math.hypot(a.x - b.x, a.y - b.y);
    expect(hands.filter((frames) => Math.abs(spread(frames[frames.length - 1]) / spread(frames[0]) - 1) > 0.01).length / hands.length).toBeGreaterThan(0.9);
  });

  it('one finger faster than the other, or later, is no pinch, whichever way the fingers are held', () => {
    for (const angle of [0, 0.8, Math.PI / 2, 2.4]) {
      for (const faster of [-0.45, 0.45]) expect(run(pan({ ...steady, angle, faster, breath: 15, shake: 1 }, dice(5))).zoom, `${angle} ${faster}`).toBeNull();
      expect(run(pan({ ...steady, angle, late: 40, shake: 1 }, dice(6))).zoom, `${angle} late`).toBeNull();
    }
  });

  it('nearly sideways goes straight, and up or down as well; a slant goes where the hand goes', () => {
    const sideways = many(2000, 5000, (d) => run(pan(anyPan(d), d)));
    expect(sideways.filter((o) => o.y === 0).length / sideways.length).toBeGreaterThan(0.98);
    expect(Math.min(...sideways.filter((o) => o.zoom === null).map((o) => Math.abs(o.x)))).toBeGreaterThan(40);
    expect(run(pan({ ...steady, to: Math.PI / 2 + 0.2 }, dice(1))).x).toBe(0);
    const slant = run(pan({ ...steady, to: Math.PI / 4 }, dice(1)));
    expect(slant.x).toBeGreaterThan(170);
    expect(slant.y).toBeGreaterThan(170);
    // Sideways first and then down, in the same gesture
    const rail = new Rail();
    let down = 0;
    for (let i = 0; i < 40; i += 1) down += rail.step(6, 0.5).dy;
    expect(down).toBe(0);
    for (let i = 0; i < 40; i += 1) down += rail.step(0, 6).dy;
    expect(down).toBeGreaterThan(120);
  });

  it('a pinch zooms, opening and closing, from 1 and with no jump', () => {
    const hands = many(2000, 9000, (d) => {
      const p = anyPinch(d);
      return { p, frames: pinch(p, d) };
    });
    for (const { p, frames } of hands) {
      const o = run(frames);
      expect(o.zoom, JSON.stringify(p)).not.toBeNull();
      expect(o.first).toBe(1);
      expect(Math.sign(o.zoom! - 1)).toBe(Math.sign(p.to - p.from));
    }
    // From one picture to the next, no more than the fingers themselves did
    const slow = run(pinch({ from: 80, to: 240, ms: 1000, angle: 0.4, still: false, shake: 0, drift: 0 }, dice(3)));
    expect(slow.jump).toBeLessThan(0.05);
  });

  it('moves first and opens later, in the same gesture: the score moves, and then zooms', () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const d = dice(seed);
      const way = pan({ ...steady, apart: 90, faster: 0.2, shake: 1.5, breath: 10, angle: seed / 20 }, d);
      const last = way[way.length - 1];
      const mid = { x: (last.a.x + last.b.x) / 2, y: (last.a.y + last.b.y) / 2 };
      const [dx, dy] = [last.a.x - last.b.x, last.a.y - last.b.y];
      const open = pinch({ from: Math.hypot(dx, dy), to: Math.hypot(dx, dy) + 150, ms: 500, angle: Math.atan2(dy, dx), still: false, shake: 1, drift: 10 }, d, mid, last.t);
      const o = run([...way, ...open.slice(1)]);
      expect(o.at, `${seed}`).toBeGreaterThan(last.t);
      expect(o.zoom!, `${seed}`).toBeGreaterThan(1.2);
      expect(o.x, `${seed}`).toBeGreaterThan(200);
    }
  });

  it('with the zoom locked the clearest pinch only moves', () => {
    const o = run(pinch({ from: 60, to: 300, ms: 500, angle: 0, still: true, shake: 1, drift: 0 }, dice(2)), () => false);
    expect(o.zoom).toBeNull();
    expect(o.x).toBeGreaterThan(80);
  });

  it('a third finger that comes and goes leaves the zoom where it was', () => {
    const f = (id: number, x: number): Finger => ({ id, x, y: 100 });
    const hand = new TwoFingers(f(1, 100), f(2, 200));
    for (let i = 1; i <= 10; i += 1) hand.move(f(1, 100 - 5 * i), f(2, 200 + 5 * i), i * 16);
    const { ratio } = hand.move(f(1, 50), f(2, 250), 200);
    expect(ratio!).toBeGreaterThan(1.2);
    const after = hand.move(f(2, 250), f(3, 600), 216);
    expect(after.ratio!).toBeCloseTo(ratio!, 6);
    expect([after.dx, after.dy]).toEqual([0, 0]);
  });
});
