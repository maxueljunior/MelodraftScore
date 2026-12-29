// What is told before the reading, by where it is and what it is with, so that the readers see it plainly (docs/CANETA.md): the
// ledger lines, with the heads on them, and the rests that are a box drawn with one side missing. No DOM and no score here.
import { bow, headLook, isDot, isStem, squared } from './inkLook';
import { shapeOf, splitAtStems, xAt, yAt, type Pt, type Shape } from './inkShapes';

/** A head out of the staff, with the ledger lines that say which note it is */
export interface Ledgered {
  stroke: number;
  /** Where it was drawn, and the height that its lines give it (null: it is a rest, with its line) */
  x: number;
  at: number;
  y: number | null;
  lines: number[];
}
export interface Tidy {
  shapes: Shape[];
  ledgered: Ledgered[];
}

const path = (...at: [number, number][]): Pt[] =>
  at.slice(1).flatMap(([x, y], i) => {
    const [px, py] = at[i];
    const n = Math.max(2, Math.ceil(Math.hypot(x - px, y - py) / 0.12));
    return Array.from({ length: n + (i ? 0 : 1) }, (_v, k) => { const t = (k + (i ? 1 : 0)) / n; return { x: px + (x - px) * t, y: py + (y - py) * t }; });
  });

/** The ledger lines, and their heads. Nobody measures how far from the staff these are: what tells the note is how many
 *  lines there are, and whether the head is on the last one or past it. */
function ledgers(shapes: Shape[]): { lines: Set<Shape>; heads: Map<Shape, Shape>; of: Ledgered[] } {
  const found = { lines: new Set<Shape>(), heads: new Map<Shape, Shape>(), of: [] as Ledgered[] };
  const flat = shapes.filter((s) => (s.cy < 0 ? -s.cy : s.cy - 4) > 0.4 && s.angle < 20 && s.straight > 0.93 && s.w > 0.7 && s.w < 6.5 && bow(s) < 0.12);
  if (!flat.length) return found;
  type Part = { s: Shape; of: Shape };
  const parts: Part[] = shapes.filter((s) => !flat.includes(s) && !isDot(s)).flatMap((of) => (of.straight > 0.93 ? [of] : splitAtStems(of)).map((s) => ({ s, of })));
  /** How far a line up goes past this line, to each of its sides */
  const across = (l: Shape, s: Shape): number => {
    const x = xAt(s, l.cy);
    const y = yAt(l, x);
    return x > l.x0 - 0.1 && x < l.x1 + 0.1 ? Math.min(y - s.y0, s.y1 - y) : -1;
  };
  const steep = parts.filter(({ s }) => s.straight > 0.86 && s.angle > 50 && s.L > 0.6);
  const heads = parts.filter(({ s }) => {
    const look = headLook(s);
    if (look && look.cost < 0.9) return s.straight < 0.86 || s.angle > 12;
    // (a dash almost straight up, with a line through it)
    return s.straight > 0.9 && s.angle > 50 && s.angle < 82 && s.L < 3.3;
  });
  const at = new Map<Part, { l: Shape; past: number }[]>();
  for (const l of flat) {
    // (two lines up through it: a sharp)
    if (steep.filter(({ s }) => across(l, s) > 0.3).length > 1) continue;
    const mine = heads.filter(({ s }) => {
      if (s.cx < l.x0 - 0.3 || s.cx > l.x1 + 0.3) return false;
      const past = (yAt(l, s.cx) - s.cy) * (l.cy < 0 ? 1 : -1);
      const long = s.straight > 0.86 && (s.L > 1.6 || s.angle > 70);
      if (long) return across(l, s) > 0.22 * s.L && s.cx - l.x0 > 0.3 && l.x1 - s.cx > 0.3;
      return past > -0.42 && past < 1.15;
    });
    // (a long dash is a head only when there is no other)
    const short = mine.filter(({ s }) => (headLook(s)?.cost ?? 9) < 0.9);
    const of = short.length ? short : mine.slice(0, 1);
    // (a line at the ends of more stems than it has heads is a beam)
    const stems = parts.filter((p) => !of.includes(p) && isStem(p.s) && p.s.L > 1.5 && [p.s.y0, p.s.y1].some((y) => { const x = xAt(p.s, y); return x > l.x0 - 0.4 && x < l.x1 + 0.4 && Math.abs(yAt(l, x) - y) < 0.7; }));
    if (!of.length || (stems.length > 1 && stems.length > of.length)) continue;
    // (what starts at the end of a stem that has its head at the other one is a flag)
    if (stems.some(({ s: u }) => {
      const [tip, y] = l.cy < 0 ? [u.y0, u.y1] : [u.y1, u.y0];
      const x = xAt(u, tip);
      const down = (yAt(l, x) - tip) * (l.cy < 0 ? 1 : -1);
      return down > -0.3 && down < 0.3 * u.L && Math.min(Math.abs(l.x0 - x), Math.abs(l.x1 - x)) < 0.45 && heads.some(({ s }) => (headLook(s)?.cost ?? 9) < 0.7 && Math.abs(s.cy - y) < 0.9 && Math.max(0, s.x0 - xAt(u, y), xAt(u, y) - s.x1) < 0.6);
    })) continue;
    for (const h of of) at.set(h, [...(at.get(h) ?? []), { l, past: (yAt(l, h.s.cx) - h.s.cy) * (l.cy < 0 ? 1 : -1) }]);
  }
  for (const [h, near] of at) {
    const { s, of } = h;
    // (the ones between its line and the staff are its too)
    const out = near[0].l.cy < 0 ? 1 : -1;
    for (const l of flat) if (!near.some((n) => n.l === l) && Math.sign(-l.cy) * 1 === out && s.cx > l.x0 - 0.4 && s.cx < l.x1 + 0.4) {
      const past = (yAt(l, s.cx) - s.cy) * out;
      if (past > -0.5) near.push({ l, past });
    }
    near.sort((a, b) => a.past - b.past);
    const through = across(near[0].l, s) > 0.12;
    const long = s.straight > 0.86 && s.L > 1.6;
    const raw = out > 0 ? -s.cy : s.cy - 4;
    // Its last line, and whether it is on it or past it: as it was drawn, and not too far from where it was. The others
    // are of the notes beside it. (Null: the lines say too little, and it stays where it was)
    let best: { cost: number; n: number | null; k: number; on: boolean } = { cost: 2.6, n: null, k: near.length, on: false };
    for (let k = 0; k <= near.length; k += 1) for (const on of k ? [true, false] : [false]) {
      const inner = near.slice(near.length - k);
      const n = k + (on ? 0 : 0.5);
      // (people draw them closer together than the lines of the staff)
      const away = k ? Math.abs((out > 0 ? 0 : 4) - inner[0].l.cy) / k : 1;
      const gap = Math.max(0.6, Math.min(1, away));
      const last = k ? Math.abs(inner[0].past / gap - (on ? 0 : 0.5)) / (on && through ? (s.straight > 0.86 && across(inner[0].l, s) > 0.2 * s.h ? 0.8 : 0.4) : 0.3) : 0;
      const others = near.slice(0, near.length - k).reduce((t, { past }) => t + (past < -0.25 ? 0.3 : 1.5), 0);
      const cost = (on && long ? 0 : last) + others + Math.min(0.8, Math.abs(n - raw)) / 1.5;
      if (cost < best.cost) best = { cost, n, k, on };
    }
    const { n, on } = best;
    const mine = near.slice(near.length - best.k);
    if (!mine.length) continue;
    mine.forEach(({ l }) => found.lines.add(l));
    let drawn = s;
    if (s === of) {
      // As a dash that leans, whatever it was
      if (s.straight > 0.86 && (s.L > 1.6 || s.angle > 58)) {
        const y = on ? yAt(mine[0].l, s.cx) : s.cy;
        drawn = shapeOf(s.stroke, path([s.cx - 0.5, y + 0.36], [s.cx + 0.5, y - 0.36]));
      }
      // The stem that starts at its line, away from it, is its stem
      const gap = (x: number): number => (x < drawn.x0 ? x - drawn.x0 : Math.max(0, x - drawn.x1));
      const to = parts.filter((p) => isStem(p.s) && p.s.L > 1.8).map(({ s: u }) => { const y = drawn.cy < u.cy ? u.y0 : u.y1; return { x: xAt(u, y), y }; })
        .filter(({ x, y }) => mine.some(({ l }) => x > l.x0 - 0.35 && x < l.x1 + 0.35 && Math.abs(yAt(l, x) - y) < 0.7) && Math.abs(gap(x)) < 2.2)
        .sort((a, b) => Math.abs(gap(a.x)) - Math.abs(gap(b.x)))[0];
      const go = to ? gap(to.x) : 0;
      const free = ![...at.keys()].some((o) => o !== h && to && Math.abs(o.s.cx - to.x) < Math.abs(s.cx - to.x));
      if (Math.abs(go) > 0.4 && free) drawn = shapeOf(s.stroke, drawn.pts.map((p) => ({ x: p.x + go - Math.sign(go) * 0.1, y: p.y })));
      if (drawn !== s) found.heads.set(of, drawn);
    }
    found.of.push({ stroke: s.stroke, x: drawn.cx, at: drawn.cy, y: n === null ? null : out > 0 ? -n : 4 + n, lines: mine.map(({ l }) => l.stroke) });
  }
  return found;
}

/** The box of a rest with three sides, as the pen goes down, across and up; the hand trembles, so it is told by the two
 *  corners it goes into, by the side it closes, and by where it starts and ends */
function box(s: Shape): Shape | null {
  if (s.w < 0.5 || s.w > 2.4 || s.h < 0.3 || s.h > 1.2 || s.cy < 0.7 || s.cy > 2.6 || s.straight > 0.86 || s.rounds > 1.05) return null;
  const { x0, x1, y0, y1, w, h, pts } = s;
  const [a, b] = pts[0].x < pts[pts.length - 1].x ? [pts[0], pts[pts.length - 1]] : [pts[pts.length - 1], pts[0]];
  if (a.x - x0 > 0.22 * w || x1 - b.x > 0.22 * w) return null;
  const into = (x: number, y: number): number => Math.min(...pts.map((p) => Math.hypot((p.x - x) / w, (p.y - y) / h)));
  for (const [y, far] of [[y0, 1], [y1, -1]] as const) {
    // (an oval stays at 0.2 of the corners)
    if (into(x0, y) + into(x1, y) > 0.36 || [a, b].some((p) => (p.y - y) * far < 0.25 || (p.y - y) * far < 0.4 * h)) continue;
    return shapeOf(s.stroke, path([x0, y0], [x0, y1], [x1, y1], [x1, y0], [x0, y0]));
  }
  return null;
}
/** The rest that is a box, drawn as it is printed out of the staff: on a line of its own, or under it */
function hats(shapes: Shape[], taken: Set<Shape>): { lines: Set<Shape>; boxes: Map<Shape, Shape>; of: Ledgered[] } {
  const found = { lines: new Set<Shape>(), boxes: new Map<Shape, Shape>(), of: [] as Ledgered[] };
  for (const l of shapes) {
    if (taken.has(l) || l.angle > 14 || l.straight < 0.93 || l.w < 0.8 || l.w > 3 || l.cy < 0.5 || l.cy > 2.7) continue;
    const near = shapes.filter((s) => s !== l && s.x1 > l.x0 - 0.4 && s.x0 < l.x1 + 0.4 && s.y1 > l.cy - 1.3 && s.y0 < l.cy + 1.3);
    const [s] = near;
    if (near.length !== 1 || s.w > 0.95 * l.w || s.w < 0.4 || s.h > 1.2 || s.h < 0.25 || s.x0 < l.x0 - 0.15 || s.x1 > l.x1 + 0.15) continue;
    if (!box(s) && !squared(s) && !(s.straight < 0.6 && s.rounds > 1.6)) continue;
    const [up, down] = [l.cy - s.y0, s.y1 - l.cy];
    if (Math.max(up, down) < 0.25 || Math.min(up, down) > 0.4 * Math.max(up, down) || Math.min(up, down) < -0.35) continue;
    const y = up > down ? 1.74 : 1.26;
    const [x0, x1] = [Math.min(s.x0, s.cx - 0.6), Math.max(s.x1, s.cx + 0.6)];
    found.lines.add(l);
    found.boxes.set(s, shapeOf(s.stroke, path([x0, y - 0.27], [x0, y + 0.27], [x1, y + 0.27], [x1, y - 0.27], [x0, y - 0.27])));
    found.of.push({ stroke: s.stroke, x: s.cx, at: y, y: null, lines: [l.stroke] });
  }
  return found;
}

export function tidy(shapes: Shape[]): Tidy {
  const { lines, heads, of } = ledgers(shapes);
  const hat = hats(shapes, lines);
  return {
    shapes: shapes.filter((s) => !lines.has(s) && !hat.lines.has(s)).map((s) => heads.get(s) ?? hat.boxes.get(s) ?? box(s) ?? s),
    ledgered: [...of, ...hat.of],
  };
}
