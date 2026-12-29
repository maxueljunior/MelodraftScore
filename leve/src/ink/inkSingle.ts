// One symbol drawn alone, told by its build as a whole: a line with a head at one end and flags at the other, a leaning line
// with hooks at its left, a zigzag, a cross… For what inkRead.ts, that shares out strokes one by one, is not sure of: heads
// away from their stems or made of two strokes, stems gone over twice, flags of any bend. No DOM and no score here.
// Adjusted by looking at how a hundred musicians write (tests/ink/homus.ts); no drawing of theirs is in it.
import { squared } from './inkLook';
import { corners, shapeOf, splitAtStems, xAt, yAt, type Pt, type Shape } from './inkShapes';

export type SingleSign = 'sharp' | 'flat' | 'natural' | 'sharp2';
export type Single = { cost: number } & (
  | { kind: 'note'; base: 1 | 2 | 4 | 8 | 16 | 32; x: number; y: number; up: boolean }
  | { kind: 'rest'; base: 1 | 2 | 4 | 8 | 16 | 32 }
  | { kind: 'sign'; sign: SingleSign; y: number }
  | { kind: 'dot' }
);
/** What is written around it: a note right after it, at its height; a note right before it */
export interface Around {
  before: boolean;
  after: boolean;
  /** How much what is before a note is an accidental and not one more note: 0 to 1, by how close it is */
  close?: number;
}

const over = (v: number, max: number, per = 1): number => Math.max(0, v - max) / per;
const under = (v: number, min: number, per = 1): number => Math.max(0, min - v) / per;
interface Box { x0: number; x1: number; y0: number; y1: number; w: number; h: number; cx: number; cy: number }
function boxOf(shapes: { x0: number; x1: number; y0: number; y1: number }[]): Box {
  const x0 = Math.min(...shapes.map((s) => s.x0));
  const x1 = Math.max(...shapes.map((s) => s.x1));
  const y0 = Math.min(...shapes.map((s) => s.y0));
  const y1 = Math.max(...shapes.map((s) => s.y1));
  return { x0, x1, y0, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}
const around = (w: number, h: number): number => Math.PI * (3 * (w + h) / 2 - Math.sqrt((3 * w + h) * (w + 3 * h)) / 2);
const near = (a: Shape, b: Shape): number => {
  let least = Infinity;
  for (const p of a.pts) for (const q of b.pts) least = Math.min(least, (p.x - q.x) ** 2 + (p.y - q.y) ** 2);
  return Math.sqrt(least);
};
const ink = (parts: Shape[]): number => parts.reduce((t, p) => t + p.L, 0);

/** 0 painted (or a dash), 1 an oval with room inside */
export function hollow(parts: Shape[]): number {
  const b = boxOf(parts);
  const thin = Math.min(b.w, b.h);
  if (thin < 0.32) return 0;
  const rounds = ink(parts) / Math.max(0.1, around(b.w, b.h));
  // The part of the middle that has no ink: rays from the centre that meet the outline far from it
  const pts = parts.flatMap((p) => p.pts);
  const rays = Array.from({ length: 12 }, () => Infinity);
  for (const p of pts) {
    const [dx, dy] = [(p.x - b.cx) / Math.max(0.2, b.w / 2), (p.y - b.cy) / Math.max(0.2, b.h / 2)];
    const at = Math.floor(((Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI)) * 12) % 12;
    rays[at] = Math.min(rays[at], Math.hypot(dx, dy));
  }
  const met = rays.filter((r) => r < Infinity);
  const room = met.reduce((t, r) => t + Math.min(1, r), 0) / Math.max(1, met.length);
  const open = Math.max(0, Math.min(1, (met.length - 5) / 4)) * Math.max(0, Math.min(1, (room - 0.42) / 0.22));
  // (around twice, one inside the other, is painted)
  const turns = Math.max(...parts.map((p) => p.turns));
  // (back where it started without having gone around: to and fro)
  if (parts.length === 1 && parts[0].gap < 0.2 && turns < 0.65 && parts[0].fill < 0.52) return 0;
  return open * Math.max(0, Math.min(1, (2.15 - rounds) / 0.5)) * Math.max(0, Math.min(1, (1.95 - turns) / 0.4));
}
/** How much parts together are like a head: a dash, a scribble, an oval */
function headCost(parts: Shape[]): number {
  const b = boxOf(parts);
  let cost = over(b.w, 2.2, 0.4) + over(b.h, 1.8, 0.4) + under(Math.max(b.w, b.h), 0.45, 0.3);
  // (an open curve is a flag, or a hook)
  if (parts.length === 1 && parts[0].straight < 0.88 && (parts[0].rounds < 0.72 || (parts[0].rounds < 1.4 && parts[0].turns < 0.55 && b.h > 0.5))) cost += 0.45;
  if (parts.length === 1 && parts[0].straight > 0.88 && parts[0].angle > 72) cost += 0.5;
  return cost;
}

type Piece = Shape & { of: Shape };
const piecesOf = (shapes: Shape[], min: number): Piece[] => shapes.flatMap((of) => splitAtStems(of, min).map((p) => ({ ...p, of })));

function notes(shapes: Shape[], box: Box, out: Single[]): void {
  if (box.h < 1.9 || box.h > 7.5 || box.w > 4.5) return;
  const pieces = piecesOf(shapes, Math.max(1, 0.34 * box.h));
  const lines = pieces.filter((p) => p.angle > 58 && p.straight > 0.82 && p.L > Math.max(1, 0.34 * box.h));
  for (const stem of lines) {
    const rest = pieces.filter((p) => p !== stem && !(p.L > 0.5 && p.pts.every((q) => Math.abs(q.x - xAt(stem, q.y)) < (p.h > 0.45 * stem.h ? 0.32 : 0.16) && (p.angle > 65 || (q.y > stem.y0 - 0.5 && q.y < stem.y1 + 0.5)))));
    for (const up of [true, false]) {
      const [end, tip] = up ? [stem.y1, stem.y0] : [stem.y0, stem.y1];
      const ex = xAt(stem, end);
      const far = (p: Piece): number => Math.abs(p.cy - end) + 0.3 * Math.max(0, Math.abs(p.cx - ex) - 0.8);
      const may = rest.filter((p) => far(p) < Math.min(1.7, 0.5 + 0.5 * stem.L) && Math.abs(p.cx - ex) < 2 && p.h < 2 && p.w < 2.6 && far(p) < Math.abs(p.cy - tip) && !(p.of === stem.of && p.L < 0.3));
      // The head is what is at the end, and what is drawn over it or closes it. Which one it is, the whole tells
      for (const seed of may) {
        const heads: Piece[] = [seed];
        const flags: Piece[] = [];
        let cost = 0;
        for (const p of rest) {
          if (p === seed) continue;
          const b = boxOf([seed]);
          // (the two halves of an oval)
          const [sx, sy] = seed.turns < 0.6 && seed.rounds < 1 && p.straight < 0.96 && p.turns < 0.6 && p.w > 0.5 * seed.w && p.w > 1.2 * p.h ? [0.55, 0.85] : [0.4, 0.5];
          if (may.includes(p) && p.x0 > b.x0 - sx && p.x1 < b.x1 + sx && p.y0 > b.y0 - sy && p.y1 < b.y1 + sy) {
            heads.push(p);
            // (a flag may touch it)
            if (p.of !== seed.of && sy < 0.8 && (p.x0 < b.x0 - 0.15 || p.x1 > b.x1 + 0.15 || p.y0 < b.y0 - 0.2 || p.y1 > b.y1 + 0.2)) cost += 0.25;
          }
          else flags.push(p);
        }
        const head = boxOf(heads);
        if (shapes.length === 1 && heads.length === 1 && heads[0].turns < 0.6 && heads[0].rounds < 1.4) cost += 0.3;
        cost += headCost(heads) + under(ink(heads), 0.4, 0.3);
        const side = up ? ex - head.cx : head.cx - ex;
        cost += under(side, -0.2, 0.5);
        const gap = Math.max(0, head.x0 - ex, ex - head.x1, up ? head.y0 - end : end - head.y1);
        cost += 0.08 + over(gap, 1, 0.9);
        // The flags: one for each stroke that comes from the stem to its right
        const each = new Map<Shape, Piece[]>();
        for (const f of flags) each.set(f.of, [...(each.get(f.of) ?? []), f]);
        let count = 0;
        const roots: number[] = [];
        for (const [, f] of each) {
          const b = boxOf(f);
          const long = ink(f);
          // (the tick where the hand leaves the stem)
          if (long < 0.25 || (f.every((p) => p.of === stem.of) && long < Math.min(0.8, 0.3 * stem.L))) {
            cost += 0.05;
            continue;
          }
          count += 1;
          roots.push(f.flatMap((p) => p.pts).reduce((a, q) => (Math.abs(q.x - xAt(stem, q.y)) < Math.abs(a.x - xAt(stem, a.y)) ? q : a)).y);
          const root = Math.min(...f.flatMap((p) => p.pts).map((q) => Math.hypot(q.x - xAt(stem, q.y), Math.max(0, stem.y0 - q.y, q.y - stem.y1))));
          const at = xAt(stem, b.cy);
          // (and none past the head)
          cost += over((roots[roots.length - 1] - head.cy) * (up ? 1 : -1), 0, 0.4);
          cost += over(root, 0.9, 0.7);
          cost += under(b.x1 - at, 0.3, 0.25);
          // (hooks to the left are of a rest)
          cost += under(b.cx - at, 0.05, 0.3);
          cost += over(at - b.x0, 1.1, 0.4);
          cost += over(b.h, 0.95 * box.h, 0.5);
          // (at the half of the stem away from the head)
          cost += over(up ? b.y0 - stem.y0 : stem.y1 - b.y1, Math.max(0.9 * stem.h, stem.h - 0.3), 0.5);
          // (a scribble is a head)
          if (f.length === 1 && long > 2.2 * around(b.w, b.h)) cost += 0.7;
        }
        if (count > 3) continue;
        // (flags follow one another more closely than the head follows the last of them)
        if (count > 1) {
          const ys = roots.map((y) => Math.abs(y - tip)).sort((a, b) => a - b);
          const steps = ys.slice(1).map((y, i) => y - ys[i]);
          if (ink(heads) < 1.6 * around(head.w, head.h)) cost += Math.min(0.7, over(Math.max(...steps) - (Math.abs(head.cy - tip) - ys[ys.length - 1]), 0, 0.5));
        }
        const open = hollow(heads);
        const base = count ? ((4 * 2 ** count) as 8 | 16 | 32) : open > 0.5 ? 2 : 4;
        if (!count) cost += under(Math.abs(open - 0.5), 0.12, 0.3);
        cost += over(stem.L, 6, 1) + under(stem.L, 1.2, 0.6);
        out.push({ kind: 'note', base, x: head.cx, y: head.cy, up, cost });
      }
    }
  }
}

/** The tail of a rest with hooks: the longest run that goes down to the left, however much it leans, and what is left */
function tailOf(s: Shape, h: number, fine = 1): { tail: Shape; left: Shape[] } | null {
  const at = corners(s.pts, fine * Math.max(0.16, 0.055 * h));
  let best: [number, number] | null = null;
  let most = 0;
  for (const sign of [1, -1]) {
    let from = 0;
    for (let i = 1; i <= at.length; i += 1) {
      const [a, b] = [s.pts[at[i - 1]], s.pts[at[Math.min(i, at.length - 1)]]];
      const [dx, dy] = [(b.x - a.x) * sign, (b.y - a.y) * sign];
      if (i < at.length && dy > 0 && dx < 0.4 * dy && dy > 0.45 * Math.abs(dx)) continue;
      if (i - 1 > from) {
        const [p, q] = [s.pts[at[from]], s.pts[at[i - 1]]];
        const d = Math.hypot(p.x - q.x, p.y - q.y);
        if (d > most) [most, best] = [d, [at[from], at[i - 1]]];
      }
      from = i;
    }
  }
  if (!best) return null;
  const left = [s.pts.slice(0, best[0] + 1), s.pts.slice(best[1])].filter((p) => p.length > 2).map((p) => shapeOf(s.stroke, p)).filter((p) => p.L > 0.3);
  const tail = shapeOf(s.stroke, s.pts.slice(best[0], best[1] + 1));
  // (bent: the hook went into it)
  return tail.straight < 0.86 && fine === 1 ? tailOf(s, h, 0.45) ?? { tail, left } : { tail, left };
}
/** Whether a zigzag starts to the left, as a crotchet's rest does and the hook of a quaver's does not */
function leansBack(s: Shape, h: number): boolean {
  const pts = s.pts[0].y <= s.pts[s.pts.length - 1].y ? s.pts : [...s.pts].reverse();
  const [a, b, c] = runsOf(pts, h);
  return !!c && b.x < a.x && a.x - b.x > 0.28 * (b.y - a.y);
}
function hooked(shapes: Shape[], box: Box, out: Single[]): void {
  if (box.h < 1.1 || box.h > 6 || box.w > 3.8) return;
  for (const of of shapes) {
    const found = tailOf(of, box.h);
    if (!found) continue;
    const { tail } = found;
    if (tail.angle < 33 || tail.straight < 0.85 || tail.h < 0.5 * box.h || (!tail.rises && tail.angle < 78)) continue;
    const start = 0.05 + over(box.y1 - tail.y1, 0.2 * box.h, 0.4) + over(tail.y0 - box.y0, 0.32 * box.h, 0.3) + under(tail.angle, 38, 12);
    const hooks: Shape[] = [];
    for (const p of [...found.left, ...shapes.filter((o) => o !== of)]) {
      if (p.L < 0.15 || p.pts.every((q) => Math.abs(q.x - xAt(tail, q.y)) < 0.2)) continue;
      // (the tick where the hand leaves the tail)
      if (p.stroke === of.stroke && p.cy > tail.y1 - 0.2 * tail.h && p.L < 0.35 * tail.L) continue;
      hooks.push(p);
    }
    if (!hooks.length) continue;
    // (a hook and its blob, drawn apart, are one)
    const levels: Shape[][] = [];
    hooks.sort((a, b) => b.w - a.w);
    // (as many blobs as hooks, one at the left of each)
    if (hooks.length === 4 || hooks.length === 6) {
      const blobs = hooks.slice(hooks.length / 2);
      const pairs = hooks.slice(0, hooks.length / 2).map((k) => {
        const [b] = blobs.sort((m, n) => Math.hypot(m.cx - k.x0, m.cy - k.cy) - Math.hypot(n.cx - k.x0, n.cy - k.cy));
        if (!b || b.cx > k.cx || Math.max(b.w, b.h) > 1 || near(b, k) > 0.6) return null;
        blobs.shift();
        return [k, b];
      });
      if (pairs.every((q) => q)) levels.push(...(pairs as Shape[][]));
    }
    for (const p of levels.length ? [] : hooks) {
      const start = (o: Shape): Pt => (o.pts[0].x < o.pts[o.pts.length - 1].x ? o.pts[0] : o.pts[o.pts.length - 1]);
      const gap = (l: Shape[]): number => Math.hypot(Math.max(0, p.x0 - start(l[0]).x, start(l[0]).x - p.x1), Math.max(0, p.y0 - start(l[0]).y, start(l[0]).y - p.y1));
      // (a line of its own, however short, is one more hook)
      const blob = (Math.max(p.w, p.h) < 0.35 && !(p.straight > 0.9 && p.L > 0.2)) || (Math.max(p.w, p.h) < 0.9 && p.rounds > 0.85);
      const mate = blob ? levels.filter((l) => l[0].w > 1.3 * p.w && gap(l) < 0.4).sort((m, n) => gap(m) - gap(n))[0] : undefined;
      if (mate) mate.push(p);
      else levels.push([p]);
    }
    const ways = [levels];
    // (three pieces or more in two heaps, one under the other: two hooks, however the pen went about them)
    if (levels.length !== 2 && hooks.length > 2 && hooks.length < 6) {
      const down = [...hooks].sort((p, q) => p.cy - q.cy);
      const [[gap, at], [next]] = down.slice(1).map((p, i) => [p.cy - down[i].cy, i + 1]).sort((m, g) => g[0] - m[0]);
      if (gap > 0.1 * box.h && next < 0.6 * gap) ways.push([down.slice(0, at), down.slice(at)]);
    }
    for (const levels of ways) {
      if (levels.length > 3) continue;
      // (hooks one under the other are of nothing else)
      let cost = start - 0.05 * (levels.length - 1) + (levels === ways[0] || ways[0].length < 3 ? 0 : 0.2);
      levels.sort((a, b) => boxOf(a).cy - boxOf(b).cy);
      for (const l of levels) {
        const b = boxOf(l);
        const x = xAt(tail, b.cy);
        cost += over(b.x1 - x, 0.65, 0.35) + under(x - b.x0, 0.3, 0.2) + over(x - b.x1, 0.7, 0.6) + over(b.h, 0.55 * box.h, 0.4);
      }
      const [first, last] = [boxOf(levels[0]), boxOf(levels[levels.length - 1])];
      cost += over(first.y0 - tail.y0, 0.35 * box.h, 0.3) + under(tail.y1 - last.cy, 0.24 * box.h, 0.2);
      // (a painted head at the side of a line that stands is a note)
      if (levels.length === 1 && shapes.length > 1 && tail.angle > 78 && ink(hooks) > 2.2) cost += 0.6;
      // (three runs or more, with no blob: a crotchet's zigzag)
      if (levels.length === 1 && shapes.length === 1 && of.turns < 0.6 && first.h > 0.22 * box.h && leansBack(of, box.h)) cost += 0.6;
      // (one that hangs from a beam stands where the notes do)
      cost += Math.min(levels.length > 1 ? 0.35 : 1.2, over(Math.abs(box.cy - 1.75), 1.6, 0.5));
      out.push({ kind: 'rest', base: (4 * 2 ** levels.length) as 8 | 16 | 32, cost });
    }
  }
}

/** Where a path turns from one side to the other, with its ends */
function runsOf(path: Pt[], h: number): Pt[] {
  const step = Math.max(0.12, 0.05 * h);
  const turns: Pt[] = [path[0]];
  let [low, high] = [path[0], path[0]];
  let to = 0;
  for (const p of path) {
    if (p.x < low.x) low = p;
    if (p.x > high.x) high = p;
    if (to >= 0 && high.x - p.x > step) {
      if (high !== path[0]) turns.push(high);
      [to, low, high] = [-1, p, p];
    } else if (to <= 0 && p.x - low.x > step) {
      if (low !== path[0]) turns.push(low);
      [to, high, low] = [1, p, p];
    }
  }
  turns.push(path[path.length - 1]);
  return turns;
}
/** The zigzag of a crotchet's rest: down all the way, going to one side and the other three times at least */
function zigzag(shapes: Shape[], box: Box, out: Single[]): void {
  if (box.h < 1.5 || box.h > 5.5 || shapes.length > 2 || box.w > 1.35 * box.h || box.w < 0.12 * box.h) return;
  const [first, second] = shapes.map((s) => ({ s, way: s.pts[0].y <= s.pts[s.pts.length - 1].y ? s.pts : [...s.pts].reverse() })).sort((a, b) => a.way[0].y - b.way[0].y);
  let path: Pt[] = first.way;
  let cost = 0.1;
  if (second) {
    // The second one goes on from the first, or from its last bend
    const from = second.way[0];
    let [least, at] = [Infinity, 0];
    path.forEach((p, i) => {
      const d = Math.hypot(p.x - from.x, p.y - from.y);
      if (d < least) [least, at] = [d, i];
    });
    if (least > 0.6 || path[at].y < box.y0 + 0.3 * box.h || second.s.h < 0.2 * box.h || second.s.rounds > 1.3 || first.s.h < 0.45 * box.h) return;
    if (runsOf(path, box.h).length < 4) cost += 0.15;
    path = [...path.slice(0, at + 1), ...second.way];
  }
  const turns = runsOf(path, box.h);
  const runs = turns.length - 1;
  const falls = turns.slice(1).map((p, i) => (p.y - turns[i].y) / box.h);
  const most = Math.max(...falls);
  cost += under(path[path.length - 1].y - path[0].y, 0.7 * box.h, 0.25 * box.h) + over(ink(shapes) / box.h, 4, 0.6);
  cost += runs < 3 ? 0.9 : over(most, 0.72, 0.15);
  // (a hook and a long tail: a quaver's rest)
  if (!second && most > 0.58 && falls.indexOf(most) < 3 && falls.indexOf(most) > falls.length - 3 && !leansBack(first.s, box.h)) cost += 0.5;
  // (around, and not from side to side: a head)
  cost += over(-Math.min(...falls), 0.3, 0.15) + over(Math.max(...shapes.map((s) => s.turns)), most > 0.6 ? 0.6 : 1.7, 0.25) + over(Math.abs(box.cy - 1.75), 1.6, 0.5);
  out.push({ kind: 'rest', base: 4, cost });
}

/** Two lines up, the left one higher, joined by two across */
function natural(shapes: Shape[], box: Box, near_: Around, out: Single[]): void {
  if (box.h < 1.3 || box.h > 5.5 || box.w > 2.6 || box.w > 0.95 * box.h || shapes.length > 5) return;
  const pieces = piecesOf(shapes, 0.24 * box.h).filter((p) => p.L > 0.2);
  const ups = pieces.filter((p) => p.angle > 50 && p.straight > 0.78 && p.h > 0.26 * box.h);
  for (const l of ups) for (const r of ups) {
    if (l === r || r.cx - l.cx < 0.15) continue;
    const [top, low] = [(r.y0 - l.y0) / box.h, (r.y1 - l.y1) / box.h];
    const others = pieces.filter((p) => p !== l && p !== r);
    const inside = others.filter((p) => p.cy > l.y0 + 0.08 * box.h && p.cy < r.y1 - 0.05 * box.h);
    let cost = 0.1 + under(top, 0.16, 0.08) + under(low, 0.16, 0.08) + over(l.y0 - box.y0, 0.1 * box.h, 0.3) + over(box.y1 - r.y1, 0.1 * box.h, 0.3);
    cost += 0.5 * (others.length - inside.length) + over(others.length, 4, 1) + over(r.cx - l.cx, 1.5, 0.5);
    // What joins them: across in two places
    const across = inside.filter((p) => p.angle < 58 && p.w > 0.18);
    const joins = across.length + (near(l, r) < 0.2 ? 0.5 : 0);
    cost += joins >= 2 ? 0 : joins >= 1 ? 0.25 : 0.9;
    // (one stroke that turns twice, with nothing across: the zigzag)
    if (shapes.length === 1 && shapes[0].L < 1.75 * box.h) cost += 0.5;
    out.push({ kind: 'sign', sign: 'natural', y: (r.y0 + l.y1) / 2, cost });
  }
  if (!near_.before) return;
  // The same in the two strokes of a quick hand, however they lean: down and across, across and down, one lower than the other
  if (shapes.length === 2) {
    const [a, b] = [...shapes].sort((p, q) => p.y0 - q.y0);
    const [aw, bw] = [a, b].map((s) => (s.pts[0].y <= s.pts[s.pts.length - 1].y || s.h < 0.5 * s.L ? s.pts : [...s.pts].reverse()));
    const cost = 0.2 + under(b.y0 - a.y0, 0.12 * box.h, 0.1 * box.h) + under(b.y1 - a.y1, 0.2 * box.h, 0.1 * box.h) + over(near(a, b), 0.35, 0.3)
      + under(a.h, 0.4 * box.h, 0.1 * box.h) + under(b.h, 0.4 * box.h, 0.1 * box.h) + under(aw[aw.length - 1].x - Math.min(...a.pts.map((p) => p.x)), 0.2, 0.2) + under(bw[bw.length - 1].y, b.y1 - 0.2 * box.h, 0.3);
    out.push({ kind: 'sign', sign: 'natural', y: (b.y0 + a.y1) / 2, cost });
  }
  // Or in one: a line, a turn or a loop at the middle, a line
  if (shapes.length === 1) {
    const { pts } = shapes[0];
    const wide = (from: number, to: number): number => {
      const x = pts.filter((p) => p.y >= box.y0 + from * box.h && p.y <= box.y0 + to * box.h).map((p) => p.x);
      return x.length ? Math.max(...x) - Math.min(...x) : 9;
    };
    const [top, mid, low] = [wide(0, 0.22), wide(0.3, 0.7), wide(0.78, 1)];
    out.push({ kind: 'sign', sign: 'natural', y: box.cy, cost: 0.3 + over(Math.max(top, low), 0.75 * mid, 0.25) + under(mid, 0.3, 0.2) + under(pts[pts.length - 1].y, box.y1 - 0.15 * box.h, 0.3) + under(box.y0 + 0.2 * box.h, pts[0].y, 0.3) });
  }
}

/** Two lines up through two across */
function sharp(shapes: Shape[], box: Box, near_: Around, out: Single[]): void {
  if (!near_.before || shapes.length > 6 || box.h < 1 || box.h > 5.2 || box.w > 3.2) return;
  const pieces = shapes.flatMap((s) => {
    if (s.straight > 0.93) return [s];
    const at = corners(s.pts, 0.22);
    return at.length > 8 ? [s] : at.slice(1).map((to, i) => shapeOf(s.stroke, s.pts.slice(at[i], to + 1)));
  });
  const ups = pieces.filter((p) => p.angle > 52 && p.straight > 0.8 && p.h > 0.42 * box.h);
  const acrosses = pieces.filter((p) => p.angle < 56 && p.straight > 0.75 && p.w > 0.35 * box.w && p.w > 0.3);
  let best: { cost: number; y: number } | null = null;
  for (const l of ups) for (const r of ups) {
    if (l === r || r.cx - l.cx < 0.1 || r.cx - l.cx > 1.7) continue;
    for (const a of acrosses) for (const b of acrosses) {
      if (a === b || a === l || a === r || b === l || b === r || b.cy - a.cy < 0.15) continue;
      const meet = [[l, a], [r, a], [l, b], [r, b]].map(([u, c]) => { const y = yAt(c, xAt(u, c.cy)); const x = xAt(u, y); return { u, c, x, y }; });
      let cost = 0.1 + over(shapes.length, 4, 5) + under(shapes.length, 3, 5);
      // Each line goes on past the ones it crosses, or nearly gets to them
      for (const { u, c, x, y } of meet) cost += over(Math.max(c.x0 - x, x - c.x1), 0.05, 0.6) + over(Math.max(u.y0 - y, y - u.y1), 0.05, 0.6);
      const [top, foot] = [[meet[0].y - l.y0, meet[1].y - r.y0], [l.y1 - meet[2].y, r.y1 - meet[3].y]];
      const [left, right] = [Math.min(meet[0].x - a.x0, meet[2].x - b.x0), Math.min(a.x1 - meet[1].x, b.x1 - meet[3].x)];
      // (a natural: its left line stops at the lower one across, its right one starts at the upper)
      cost += under((foot[0] + top[1]) / box.h, 0.16, 0.12) + under(left + right, 0.12, 0.3);
      const used = new Set([l, r, a, b].map((q) => q.stroke));
      for (const s of shapes) if (!used.has(s.stroke)) cost += over(s.L, 0.25, 1.2);
      cost += over(Math.abs(l.cy - r.cy), 0.4 * box.h, 0.5);
      if (!best || cost < best.cost) best = { cost, y: (meet[0].y + meet[1].y + meet[2].y + meet[3].y) / 4 };
    }
  }
  if (best) out.push({ kind: 'sign', sign: 'sharp', y: best.y, cost: best.cost });
}

/** Which way a stroke lies, also one gone over again and again: its angle, and whether it rises to the right */
function lie(s: Shape): { angle: number; rises: boolean; wide: number } {
  let [xx, yy, xy] = [0, 0, 0];
  const [mx, my] = [s.pts.reduce((t, p) => t + p.x, 0) / s.pts.length, s.pts.reduce((t, p) => t + p.y, 0) / s.pts.length];
  for (const p of s.pts) [xx, yy, xy] = [xx + (p.x - mx) ** 2, yy + (p.y - my) ** 2, xy + (p.x - mx) * (p.y - my)];
  const way = 0.5 * Math.atan2(2 * xy, xx - yy);
  const [ux, uy] = [Math.cos(way), Math.sin(way)];
  const across = s.pts.map((p) => (p.y - my) * ux - (p.x - mx) * uy);
  const deg = Math.abs((way * 180) / Math.PI);
  return { angle: deg > 90 ? 180 - deg : deg, rises: xy < 0, wide: (Math.max(...across) - Math.min(...across)) / Math.max(0.2, Math.hypot(s.w, s.h)) };
}
/** Two strokes through one another, not at their ends */
/** A line up with its belly at the right of its foot */
function flat(shapes: Shape[], box: Box, near_: Around, out: Single[]): void {
  if (!near_.before || box.h < 1.2 || box.h > 5 || box.w > 0.95 * box.h || shapes.length > 3) return;
  const pieces = piecesOf(shapes, 0.4 * box.h);
  for (const line of pieces) {
    if (line.angle < 60 || line.straight < 0.88 || line.h < 0.6 * box.h) continue;
    const belly = pieces.filter((p) => p !== line && p.L > 0.25);
    if (!belly.length) continue;
    const b = boxOf(belly);
    const foot = xAt(line, line.y1);
    const cost = 0.15 + over(line.y0 - box.y0, 0.1 * box.h, 0.2) + under(b.x1 - foot, 0.35, 0.15) + over(foot - b.x0, 0.65, 0.3) + under(b.y0 - line.y0, 0.28 * box.h, 0.15 * box.h)
      + over(Math.abs(b.y1 - line.y1), 0.24 * box.h, 0.1 * box.h) + under(b.h, 0.18 * box.h, 0.1 * box.h) + over(ink(belly), 3.2 * Math.max(b.w, b.h), 0.8);
    out.push({ kind: 'sign', sign: 'flat', y: box.y1 - 0.24 * box.h, cost });
  }
  // In one stroke, bent all over: thin above, and round below to the right
  if (shapes.length > 1) return;
  const { pts } = shapes[0];
  const xs = (from: number, to: number): number[] => pts.filter((p) => p.y >= box.y0 + from * box.h && p.y <= box.y0 + to * box.h).map((p) => p.x);
  const [top, low, foot] = [xs(0, 0.3), xs(0.45, 0.92), xs(0.88, 1)];
  if (!top.length || !low.length || !foot.length) return;
  const wide = Math.max(...low) - Math.min(...low);
  // (the belly comes back to the left, and what is under it is no line)
  const back = pts.slice(Math.floor(pts.length / 2)).filter((p) => p.y > box.y0 + 0.55 * box.h);
  const right = Math.max(...low);
  const after = pts.slice(pts.findIndex((p) => p.x === right)).map((p) => p.x);
  out.push({ kind: 'sign', sign: 'flat', y: box.y1 - 0.24 * box.h, cost: 0.3 + over(Math.max(...top) - Math.min(...top), 0.5 * wide, 0.25) + under(wide, 0.35, 0.15) + under(right - Math.max(...after.slice(-1)), 0.45 * wide, 0.25 * wide) + (back.length ? 0 : 0.5) });
}
function crossed(a: Shape, b: Shape): boolean {
  const inside = (s: Shape, p: Pt): boolean => {
    const [x, y] = [(p.x - s.x0) / Math.max(0.1, s.w), (p.y - s.y0) / Math.max(0.1, s.h)];
    const along = s.w > s.h ? x : y;
    return along > 0.14 && along < 0.86;
  };
  return a.pts.some((p) => inside(a, p) && b.pts.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 0.13 && inside(b, q)));
}
/** An x, with or without the points some put around it */
function cross(shapes: Shape[], box: Box, near_: Around, out: Single[]): void {
  if (!near_.before || Math.max(box.w, box.h) > 3.2 || shapes.length > 7) return;
  let parts = shapes;
  let cost = 0.1;
  if (shapes.length === 1) {
    // Without lifting the pen: a line, back by the side, and the other line
    const { pts } = shapes[0];
    const at = corners(pts, 0.28);
    const runs = at.slice(1).map((to, i) => shapeOf(shapes[0].stroke, pts.slice(at[i], to + 1))).filter((r) => r.L > 0.45 * Math.max(box.w, box.h));
    for (const a of runs) for (const b of runs) if (a !== b && a.rises !== b.rises && crossed(a, b)) parts = [a, b];
    if (parts.length < 2) return;
    cost += 0.15;
  }
  const [a, b, ...dots] = [...parts].sort((p, q) => Math.max(q.w, q.h) - Math.max(p.w, p.h));
  if (!b || Math.max(b.w, b.h) < 0.4 || !crossed(a, b)) return;
  const [la, lb] = [lie(a), lie(b)];
  for (const l of [la, lb]) cost += under(l.angle, 14, 10) + over(l.angle, 80, 8) + over(l.wide, 0.4, 0.15);
  cost += (la.rises === lb.rises ? 0.8 : 0) + over(box.h / Math.max(0.2, box.w), 2, 0.5) + under(Math.max(b.w, b.h) / Math.max(a.w, a.h), 0.45, 0.2);
  for (const d of dots) cost += over(Math.max(d.w, d.h), 0.55 * Math.max(a.w, a.h), 0.3);
  if (dots.length && dots.length < 3) cost += 0.4;
  // (then the two lines are no natural)
  if (cost < 0.5) for (const o of out) if (o.kind === 'sign' && o.sign === 'natural' && box.h < 1.5 * box.w) o.cost += 0.5;
  out.push({ kind: 'sign', sign: 'sharp2', y: box.cy, cost });
}

/** What lies flat: a whole note, or the rests that are a box */
function lying(shapes: Shape[], box: Box, out: Single[]): void {
  if (box.h > 1.9 || box.w < 0.6 || box.w > 3 || box.h > 1.25 * box.w || shapes.length > 6) return;
  const open = hollow(shapes);
  const straight = shapes.length === 1 && shapes[0].straight > 0.85;
  if (straight) return;
  const wound = shapes.reduce((t, s) => t + s.turns, 0);
  // (four corners where the rests go: the box of one)
  const boxed = shapes.length === 1 && squared(shapes[0]) && box.w > 1.1 * box.h && box.cy > 0.6 && box.cy < 2.4;
  out.push({ kind: 'note', base: 1, x: box.cx, y: box.cy, up: false, cost: 0.1 + (boxed ? 0.9 : 0) + under(wound, 0.65, 0.25) + under(open, 0.75, 0.4) + under(box.h, 0.45, 0.2) });
  const painted = 1 - open;
  const at = box.cy < 1.5 ? 1 : 2;
  out.push({ kind: 'rest', base: at, cost: 0.15 + (boxed ? 0 : under(painted, 0.6, 0.5)) + under(box.w / Math.max(0.1, box.h), 1.6, 0.3) + over(box.h, 0.95, 0.25) + over(Math.abs(box.cy - (at === 1 ? 1.26 : 1.74)), 0.35, 0.2) + (boxed ? 0 : under(ink(shapes), 1.8, 0.5)) });
}

/** The readings of these strokes as one symbol, the likeliest first */
export function singles(shapes: Shape[], near_: Around): Single[] {
  const box = boxOf(shapes);
  const out: Single[] = [];
  if (near_.after && Math.max(box.w, box.h) < 0.95) out.push({ kind: 'dot', cost: 0.1 + over(Math.max(box.w, box.h), 0.6, 0.6) });
  notes(shapes, box, out);
  hooked(shapes, box, out);
  zigzag(shapes, box, out);
  natural(shapes, box, near_, out);
  flat(shapes, box, near_, out);
  sharp(shapes, box, near_, out);
  cross(shapes, box, near_, out);
  lying(shapes, box, out);
  // Right before a note at its height it is an accidental, most likely; away from any, never
  for (const o of out) {
    if (near_.before) o.cost += o.kind === 'sign' ? 0 : 0.9 * (near_.close ?? 1);
    else if (o.kind === 'sign') o.cost += 0.5;
  }
  const best = new Map<string, Single>();
  for (const o of out.sort((a, b) => a.cost - b.cost)) {
    const key = o.kind === 'sign' ? o.sign : o.kind === 'dot' ? 'dot' : `${o.kind}${o.base}${o.kind === 'note' && o.base > 1 ? `${o.up} ${Math.round(o.y / 0.7)}` : ''}`;
    if (!best.has(key)) best.set(key, o);
  }
  return [...best.values()];
}
