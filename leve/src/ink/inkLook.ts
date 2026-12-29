// What a stroke may be on its own: a head, a dot, a stem, an arc. No DOM and no score here (docs/CANETA.md).
import { splitAtStems, type Shape } from './inkShapes';
import { hollow } from './inkSingle';

const over = (v: number, max: number, per = 1): number => Math.max(0, v - max) / per;
const under = (v: number, min: number, per = 1): number => Math.max(0, min - v) / per;
const clamp = (v: number): number => Math.max(0, Math.min(1, v));

/** How far the path bows out of the straight line between its ends, over that line */
export function bow(s: Shape): number {
  const a = s.pts[0];
  const b = s.pts[s.pts.length - 1];
  const c = Math.hypot(b.x - a.x, b.y - a.y);
  if (c < 0.3) return 1;
  let far = 0;
  for (const p of s.pts) far = Math.max(far, Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / c);
  return far / c;
}

/** How many times it goes out to one side of the line between its ends: an arc does once */
export function humps(s: Shape): number {
  const a = s.pts[0];
  const b = s.pts[s.pts.length - 1];
  const c = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  let [n, was] = [0, 0];
  for (const p of s.pts) {
    const d = ((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / c;
    if (Math.abs(d) < Math.max(0.2, 0.08 * c)) continue;
    if (Math.sign(d) !== was) n += 1;
    was = Math.sign(d);
  }
  return Math.max(1, n);
}

/** The sharpest turn of a path, in degrees, half a space to each side of it */
export function sharpest(s: Shape): number {
  let most = 0;
  for (let i = 5; i + 5 < s.pts.length; i += 1) {
    const [a, b, c] = [s.pts[i - 5], s.pts[i], s.pts[i + 5]];
    const turn = Math.abs(Math.atan2((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x), (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y)));
    most = Math.max(most, turn);
  }
  return (most * 180) / Math.PI;
}
/** An arc for sure, whatever it goes over: wide, bowed once to one side, and with no corner, which a beam with its stems has */
export const isArc = (s: Shape): boolean => {
  if (s.w < 2.2 || s.angle > 68 || s.rounds > 0.85 || s.h > 9 || bow(s) < 0.13 || bow(s) > 1.6 || humps(s) > 1) return false;
  return sharpest(s) < (splitAtStems(s).filter(isStem).length > 1 ? 45 : 75);
};

/** From one of these heads to another, over them or under them, however short */
export const spans = (s: Shape, heads: Shape[]): boolean => {
  if (s.w < 0.9 || s.angle > 60 || s.rounds > 0.85 || s.L > 3 * s.w || bow(s) < 0.2 || humps(s) !== 1 || sharpest(s) > 90) return false;
  const at = (p: { x: number; y: number }): Shape | undefined =>
    heads.filter((h) => h.stroke !== s.stroke && Math.hypot(Math.max(0, h.x0 - p.x, p.x - h.x1), Math.max(0, h.y0 - p.y, p.y - h.y1)) < 0.6).sort((m, n) => Math.hypot(m.cx - p.x, m.cy - p.y) - Math.hypot(n.cx - p.x, n.cy - p.y))[0];
  const [a, b] = [at(s.pts[0]), at(s.pts[s.pts.length - 1])];
  return !!a && !!b && a !== b && Math.abs(a.cx - b.cx) > 0.9 && (s.y0 < Math.min(a.y0, b.y0) - 0.15 || s.y1 > Math.max(a.y1, b.y1) + 0.15);
};

export interface HeadLook {
  cost: number;
  /** 0 filled in, 1 hollow */
  open: number;
}
/** How far apart two boxes are */
export const gapOf = (a: { x0: number; x1: number; y0: number; y1: number }, b: { x0: number; x1: number; y0: number; y1: number }): number => Math.hypot(Math.max(0, a.x0 - b.x1, b.x0 - a.x1), Math.max(0, a.y0 - b.y1, b.y0 - a.y1));
/** Whether a path once round is a box and not an oval: it goes into the corners of the space it takes */
export function squared(s: Shape): boolean {
  if (s.gap > 0.4 || s.fill < 0.8 || s.w < 0.75) return false;
  const into = (x: number, y: number): number => Math.min(...s.pts.map((p) => Math.hypot((p.x - x) / s.w, (p.y - y) / Math.max(s.h, 0.3))));
  // (an oval stays at 0.2 of them)
  return [into(s.x0, s.y0), into(s.x1, s.y0), into(s.x0, s.y1), into(s.x1, s.y1)].filter((d) => d < 0.13).length >= 3;
}
/** How much a shape is like a notehead: a slanted dash, a blob, a ring */
export function headLook(s: Shape): HeadLook | null {
  if (s.w < 0.28 || s.w > 2.3 || s.h > 1.75 || s.L < 0.5) return null;
  if (s.straight > 0.86) {
    if (s.L > 2.3 || s.angle > 74) return null;
    return { cost: over(s.L, 1.65, 0.5) + over(s.angle, 58, 15) + under(s.angle, 9, 18) + (s.rises ? 0 : 0.25), open: 0 };
  }
  // (painted, it may come out flat, or tall)
  const size = over(s.w, 1.75, 0.3) + over(s.h, 1.35, 0.25) + Math.min(0.7, over(s.h / Math.max(s.w, 0.1), 1.25, 0.3)) + Math.min(0.4, over(s.w / Math.max(s.h, 0.1), 2.05, 0.3)) + under(Math.max(s.w, s.h), 0.6, 0.15);
  // Drawn around once and closed, with room inside
  const ring = Math.min(clamp((s.fill - 0.4) / 0.16), clamp((1.75 - s.rounds) / 0.35), clamp((0.36 - s.gap) / 0.12), clamp((1.72 - s.turns) / 0.4));
  // (four corners: the box of a rest)
  if (ring > 0.5 && squared(s)) return { cost: size + 0.9, open: ring };
  // A curved dash is a head too, when it is short
  const loose = ring < 0.5 && s.rounds < 0.75 && s.gap > 0.5 ? over(bow(s), 0.12, 0.2) + 0.2 : 0;
  // (nobody closes a ring to the millimetre: room in the middle, whichever way it is looked at)
  return { cost: size + loose + under(s.gap > 0.4 ? s.fill : 1, 0.25, 0.5), open: hollow([s]) > 0.55 ? Math.max(ring, 0.85 * hollow([s])) : ring };
}

export const isDot = (s: Shape): boolean => Math.max(s.w, s.h) < 0.43 || (s.L < 0.7 && Math.max(s.w, s.h) < 0.52);
export const isStem = (s: Shape): boolean => s.angle >= 63 && s.straight > 0.88 && s.L >= 1.3;
