// The measure drawn by hand (docs/CANETA.md, "O compasso desenhado"): the barlines and the time signature among the strokes
// of a staff. No DOM and no score; in spaces, 0 the staff's top line and 4 the bottom one, as the reader's.
import { bow, headLook } from './inkLook';
import { digits } from './inkGlyphs';
import { shape, xAt, type Pt, type Shape } from './inkShapes';

interface Ink {
  id: number;
  points: Pt[];
}
/** A line up as tall as the staff */
const tall = (s: Shape): boolean => s.angle >= 74 && s.straight > 0.88 && s.y0 < 0.8 && s.y1 > 3.2 && s.y0 > -2.6 && s.w < 1.3;

/** The barlines drawn, from the left. A stem is as tall, but has a head at one end (`heads`: the ones printed), and what
 *  belongs to a note or a sharp has something on it. */
export function barsOf(ink: Ink[], heads: Pt[] = []): { id: number; x: number }[] {
  const shapes = ink.filter((d) => d.points.length > 1).map((d) => shape(d.id, d.points));
  const up = shapes.filter((s) => s.angle > 62 && s.straight > 0.86 && s.L > 1.3);
  return shapes
    .filter((s) => {
      if (!tall(s)) return false;
      const off = (x0: number, x1: number, y: number): number => Math.max(0, x0 - xAt(s, y), xAt(s, y) - x1);
      const end = (y: number): number => Math.min(Math.abs(y - s.y0), Math.abs(y - s.y1), y > s.y0 && y < s.y1 ? 0.9 : 9);
      if (heads.some((h) => Math.abs(h.x - xAt(s, h.y)) < 1.1 && end(h.y) < 1)) return false;
      return shapes.every((o) => {
        if (o === s || o.y1 < s.y0 - 0.9 || o.y0 > s.y1 + 0.9) return true;
        const y = Math.max(s.y0, Math.min(s.y1, o.cy));
        const d = off(o.x0, o.x1, y);
        // (the other line of a double bar; an arc goes over a barline)
        if (tall(o)) return true;
        if (o.w > 2.2 && bow(o) > 0.07 && o.straight < 0.97 && o.x0 < s.cx - 0.8 && o.x1 > s.cx + 0.8) return true;
        if (d < 0.22) return false;
        const look = headLook(o);
        if (!look || look.cost > 0.9 || d > 1 || end(o.cy) > 1) return true;
        // A head by its end is a stem's, unless it has a stem of its own
        return up.some((u) => u !== s && Math.max(0, o.x0 - xAt(u, o.cy), xAt(u, o.cy) - o.x1) < Math.min(0.5, d) && u.y0 < o.y1 + 0.5 && u.y1 > o.y0 - 0.5);
      });
    })
    .map((s) => ({ id: s.stroke, x: s.cx }))
    .sort((a, b) => a.x - b.x);
}

export interface Meter {
  strokes: number[];
  num: number;
  den: number;
  /** How far from the drawings it is: 0 the same, 1 like nothing */
  cost: number;
  /** What else it may be, when it is not sure */
  or: Meter[];
}
const LONGEST = 1.6;
/** The time signature at the start of these strokes: a number over another, or a C. Null when there is none for sure. */
export function meterOf(ink: Ink[]): Meter | null {
  const shapes = ink.filter((d) => d.points.length > 1).map((d) => shape(d.id, d.points)).sort((a, b) => a.x0 - b.x0);
  if (!shapes.length) return null;
  // What stands first, one thing over another, apart from what follows
  const group: Shape[] = [shapes[0]];
  let right = shapes[0].x1;
  for (const s of shapes.slice(1)) {
    if (s.x0 > right + 0.12 && !(s.x0 < shapes[0].x0 + LONGEST && s.x1 < shapes[0].x0 + 3.2)) break;
    group.push(s);
    right = Math.max(right, s.x1);
  }
  const [y0, y1] = [Math.min(...group.map((s) => s.y0)), Math.max(...group.map((s) => s.y1))];
  if (group.length > 9 || y0 < -1.6 || y1 > 5.6 || y1 - y0 < 1.6 || right - shapes[0].x0 > 3.6) return null;
  const strokes = group.map((s) => s.stroke);
  const next = shapes[group.length];
  if (next && next.x0 - right < 0.35) return null;
  const all = new Map<string, Meter>();
  const keep = (m: Omit<Meter, 'or'>): void => {
    const name = `${m.num}/${m.den}`;
    if (m.cost < (all.get(name)?.cost ?? 9)) all.set(name, { ...m, or: [] });
  };
  // A C, alone or with its line
  const c = [...group].sort((a, b) => b.w * b.L - a.w * a.L)[0];
  const line = group.filter((s) => s !== c);
  if (group.length <= 2 && open(c) && line.every((s) => s.angle > 60 && s.straight > 0.86 && s.cx > c.x0 && s.cx < c.x1 && s.y0 < c.cy && s.y1 > c.cy)) {
    keep({ strokes, num: line.length ? 2 : 4, den: line.length ? 2 : 4, cost: 0.3 });
  }
  // The cut between the two numbers: wherever leaves strokes on both sides, by their middles
  const rows = [...group].sort((a, b) => a.cy - b.cy);
  for (let k = 1; k < rows.length; k += 1) {
    const [top, low] = [rows.slice(0, k), rows.slice(k)];
    const [t0, t1, l0, l1] = [Math.min(...top.map((s) => s.y0)), Math.max(...top.map((s) => s.y1)), Math.min(...low.map((s) => s.y0)), Math.max(...low.map((s) => s.y1))];
    if (t1 - l0 > 1.1 || t1 - t0 < 0.7 || l1 - l0 < 0.7 || t1 - t0 > 3.2 || l1 - l0 > 3.2) continue;
    const [num, den] = [numbers(top), numbers(low)];
    for (const [name, odd] of USUAL) {
      const [n, d] = name.split('/').map(Number);
      const [a, b] = [num.get(n), den.get(d)];
      if (a !== undefined && b !== undefined) keep({ strokes, num: n, den: d, cost: (a + b) / 2 + odd + Math.max(0, t1 - l0 - 0.4) * 0.3 });
    }
  }
  const [got] = [...all.values()].sort((a, b) => a.cost - b.cost);
  if (!got || got.cost > 1.1) return null;
  got.or = [...all.values()].filter((m) => m !== got && m.cost < got.cost + 0.12).sort((a, b) => a.cost - b.cost).slice(0, 2);
  return got;
}
/** A C: from the top at the right, round by the left, to the bottom at the right; the hand may curl its start */
function open(s: Shape): boolean {
  if (s.h < 0.8 || s.h > 4.4 || s.w < 0.5 || s.w > 1.7 * s.h || s.straight > 0.85) return false;
  const pts = s.pts[0].y < s.pts[s.pts.length - 1].y ? s.pts : [...s.pts].reverse();
  const west = pts.reduce((a, p) => (p.x < a.x ? p : a));
  const [from, to] = [pts[0], pts[pts.length - 1]];
  const at = pts.indexOf(west) / pts.length;
  const mid = pts.filter((p) => p.y > s.cy - 0.2 * s.h && p.y < s.cy);
  return from.y < s.cy + 0.05 * s.h && to.y > s.y1 - 0.45 * s.h && from.x > s.x0 + 0.35 * s.w && to.x > s.x0 + 0.45 * s.w && at > 0.2 && at < 0.85 && Math.abs(west.y - s.cy) < 0.36 * s.h
    && !mid.some((p) => p.x > s.x0 + 0.5 * s.w && pts.indexOf(p) > at * pts.length);
}
/** The time signatures there are, and how much likelier the others are than each */
const USUAL: [string, number][] = [['4/4', 0], ['3/4', 0], ['2/4', 0], ['6/8', 0], ['2/2', 0.03], ['3/8', 0.05], ['9/8', 0.05], ['12/8', 0], ['5/4', 0.25], ['6/4', 0.25], ['7/8', 0.25], ['3/2', 0.25], ['5/8', 0.3]];
/** What number some strokes may be: one digit, or a 1 and another */
function numbers(shapes: Shape[]): Map<number, number> {
  const out = new Map<number, number>();
  for (const d of digits(shapes.map((s) => s.pts))) if (d.is !== 'C') out.set(Number(d.is), d.cost);
  const [first, ...rest] = [...shapes].sort((a, b) => a.cx - b.cx);
  if (rest.length && first.h > 0.5 && first.cx < Math.min(...rest.map((s) => s.x0)) + 0.15) {
    const [one] = digits([first.pts]).filter((d) => d.is === '1');
    for (const d of digits(rest.map((s) => s.pts))) if (one && d.is === '2') out.set(12, d.cost - 0.15 + Math.max(0, one.cost - 0.6));
  }
  return out;
}

/** The time signature of a measure this long: in dotted quarters when its notes are under beams of three eighths */
export function meterFor(ticks: number, ops: { k: string; beam?: number; num?: number; den?: number }[] = []): [num: number, den: number] {
  const beams = new Map<number, number>();
  for (const op of ops) if (op.k === 'note' && op.beam !== undefined) beams.set(op.beam, (beams.get(op.beam) ?? 0) + (1920 * op.num!) / op.den!);
  const threes = [...beams.values()].filter((t) => t === 720).length;
  const compound = ticks % 720 === 0 && ticks / 720 <= 4 && threes > 0 && threes * 2 > beams.size;
  if (compound) return [ticks / 240, 8];
  const den = [4, 8, 16, 32, 64].find((d) => (ticks * d) % 1920 === 0) ?? 64;
  return [(ticks * den) / 1920, den];
}
