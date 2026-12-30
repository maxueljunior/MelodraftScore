// Two fingers of a hand on the glass, made by code (item L57): they never keep their distance as they move the page. Each
// has its own speed, starts a little before or after the other, shakes, and the hand turns on the elbow. A pinch is made the
// same way. In CSS pixels (about 6 in a millimetre) and milliseconds, 60 times a second.
import type { Finger } from '../../leve/src/twoFingers';

export interface Frame {
  t: number;
  a: Finger;
  b: Finger;
}
/** The same numbers each time for the same seed */
export const dice = (seed: number): (() => number) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
};
/** Speeds up and slows down as a hand does */
const ease = (u: number): number => {
  const v = Math.min(1, Math.max(0, u));
  return v * v * v * (10 - 15 * v + 6 * v * v);
};

export interface Pan {
  /** How far the hand goes, and to where (radians; 0 is to the right) */
  by: number;
  to: number;
  ms: number;
  /** The distance between the fingers and the angle of the line between them */
  apart: number;
  angle: number;
  /** How much further one finger goes than the other: 0.3 is 30% */
  faster: number;
  /** How much later the other starts */
  late: number;
  /** The shake of each finger, and how much the hand opens and closes on the way */
  shake: number;
  breath: number;
  /** How far the way bends */
  bend: number;
}
const STEP = 1000 / 60;

export function pan(p: Pan, dice: () => number, at = { x: 400, y: 500 }, start = 0): Frame[] {
  const [ux, uy] = [Math.cos(p.to), Math.sin(p.to)];
  const [ax, ay] = [Math.cos(p.angle), Math.sin(p.angle)];
  const [w1, w2, w3] = [dice() * 6.3, 2 + dice() * 5, dice() * 6.3];
  const jitter = [0, 0, 0, 0];
  const frames: Frame[] = [];
  const total = p.ms + p.late;
  for (let t = 0; t <= total + STEP; t += STEP) {
    for (let i = 0; i < 4; i += 1) jitter[i] = jitter[i] * 0.8 + (dice() + dice() + dice() - 1.5) * 1.2 * p.shake;
    const [ga, gb] = [ease(t / p.ms) * p.by * (1 + p.faster / 2), ease((t - p.late) / p.ms) * p.by * (1 - p.faster / 2)];
    const open = p.apart / 2 + ((Math.sin(w1 + (w2 * t) / total) - Math.sin(w1)) * p.breath) / 4;
    const bow = Math.sin((Math.PI * ease(t / total)) / 2) * p.bend * Math.cos(w3);
    const one = (go: number, side: number, id: number, i: number): Finger => ({
      id,
      x: at.x + ux * go - uy * bow + side * ax * open + (t ? jitter[i] : 0),
      y: at.y + uy * go + ux * bow + side * ay * open + (t ? jitter[i + 1] : 0),
    });
    frames.push({ t: start + t, a: one(ga, 1, 1, 0), b: one(gb, -1, 2, 2) });
  }
  return frames;
}
/** The hands that move the page: from slow to a flick, from fingers side by side to a wide hand. `to`: the way, in radians */
export const anyPan = (dice: () => number, to = (dice() < 0.5 ? 0 : Math.PI) + (dice() - 0.5) * 0.5): Pan => {
  const ms = 180 + dice() * 1200;
  const by = 80 + dice() * 420;
  return { by, to, ms, apart: 50 + dice() * 230, angle: dice() * Math.PI, faster: (dice() - 0.5) * 0.8, late: (dice() - 0.5) > 0 ? dice() * 45 : 0, shake: 0.5 + dice() * 2, breath: dice() * 22, bend: dice() * 0.3 * by };
};

export interface Pinch {
  from: number;
  to: number;
  ms: number;
  angle: number;
  /** One finger stays, as the thumb does */
  still: boolean;
  shake: number;
  /** The hand goes this far meanwhile */
  drift: number;
}
export function pinch(p: Pinch, dice: () => number, at = { x: 400, y: 500 }, start = 0): Frame[] {
  const [ax, ay] = [Math.cos(p.angle), Math.sin(p.angle)];
  const way = dice() * 6.3;
  const jitter = [0, 0, 0, 0];
  const frames: Frame[] = [];
  for (let t = 0; t <= p.ms + STEP; t += STEP) {
    for (let i = 0; i < 4; i += 1) jitter[i] = jitter[i] * 0.8 + (dice() + dice() + dice() - 1.5) * 1.2 * p.shake;
    const u = ease(t / p.ms);
    const open = p.from + (p.to - p.from) * u;
    const [sa, sb] = p.still ? [open - p.from / 2, p.from / 2] : [open / 2, open / 2];
    const [cx, cy] = [at.x + Math.cos(way) * p.drift * u, at.y + Math.sin(way) * p.drift * u];
    frames.push({ t: start + t, a: { id: 1, x: cx + ax * sa + (t ? jitter[0] : 0), y: cy + ay * sa + (t ? jitter[1] : 0) }, b: { id: 2, x: cx - ax * sb + (t ? jitter[2] : 0), y: cy - ay * sb + (t ? jitter[3] : 0) } });
  }
  return frames;
}
export const anyPinch = (dice: () => number): Pinch => {
  const small = 50 + dice() * 70;
  const wide = small + 90 + dice() * 200;
  const opens = dice() < 0.5;
  return { from: opens ? small : wide, to: opens ? wide : small, ms: 200 + dice() * 1100, angle: dice() * Math.PI, still: dice() < 0.35, shake: 0.5 + dice() * 2, drift: dice() * 40 };
};
