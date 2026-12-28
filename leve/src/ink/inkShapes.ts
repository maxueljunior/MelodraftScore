// What a stroke of the pen looks like, before anyone says what it means (docs/CANETA.md): its size, how straight it is,
// where it turns. No DOM and no score here: everything is in spaces of the staff (y 0 is the top line, 4 the bottom one).

export interface Pt {
  x: number;
  y: number;
  /** Milliseconds from any start, and the pen's pressure (0 to 1), when the device gives them */
  t?: number;
  p?: number;
}

export interface Shape {
  /** The stroke it comes from (a stroke drawn without lifting the pen may give several shapes) */
  stroke: number;
  pts: Pt[];
  /** Length of the path */
  L: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  w: number;
  h: number;
  /** The middle of its box */
  cx: number;
  cy: number;
  /** From its first point to its last one, over its length: 1 is a straight line */
  straight: number;
  /** The angle to the horizontal, 0 to 90 degrees; `rises` when the end at the right is the higher one */
  angle: number;
  rises: boolean;
  /** The area inside the path once closed, over its box */
  fill: number;
  /** How far apart the ends are, over the length: near 0 is a closed loop */
  gap: number;
  /** The length over the outline of an oval of its size: 1 is drawn around once, 2 and more is filled in */
  rounds: number;
  /** How many times the pen went around, by how much it turned */
  turns: number;
}

const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);

/** The path with a point every `step`, the first and the last kept. */
export function resample(points: Pt[], step = 0.12): Pt[] {
  if (!points.length) return [];
  const out: Pt[] = [{ x: points[0].x, y: points[0].y }];
  let last = out[0];
  let left = step;
  for (let i = 1; i < points.length; i += 1) {
    let from: Pt = points[i - 1];
    const to = points[i];
    let d = dist(from, to);
    while (d >= left && d > 0) {
      const k = left / d;
      from = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
      out.push(from);
      last = from;
      d = dist(from, to);
      left = step;
    }
    left -= d;
  }
  const end = points[points.length - 1];
  if (dist(last, end) > step * 0.3) out.push({ x: end.x, y: end.y });
  return out;
}

/** Three neighbours averaged, the ends kept: takes out the tremble of the hand and the grid of the digitizer. */
function smooth(pts: Pt[]): Pt[] {
  if (pts.length < 5) return pts;
  return pts.map((p, i) => {
    if (i === 0 || i === pts.length - 1) return p;
    const a = pts[i - 1];
    const b = pts[i + 1];
    return { x: (a.x + 2 * p.x + b.x) / 4, y: (a.y + 2 * p.y + b.y) / 4 };
  });
}

const ovalOutline = (w: number, h: number): number => {
  const a = w / 2;
  const b = h / 2;
  return Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
};

export function shapeOf(stroke: number, pts: Pt[]): Shape {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  let L = 0;
  let twice = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const p = pts[i];
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
    if (i) L += dist(pts[i - 1], p);
    const q = pts[(i + 1) % pts.length];
    twice += p.x * q.y - q.x * p.y;
  }
  // (over steps of a fifth of a space, so that the tremble does not count)
  let turned = 0;
  for (let i = 4; i < pts.length; i += 2) {
    const [a, b, c] = [pts[i - 4], pts[i - 2], pts[i]];
    const [ux, uy, vx, vy] = [b.x - a.x, b.y - a.y, c.x - b.x, c.y - b.y];
    if (Math.hypot(ux, uy) > 0.02 && Math.hypot(vx, vy) > 0.02) turned += Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  }
  const a = pts[0];
  const b = pts[pts.length - 1];
  const chord = dist(a, b);
  const [left, right] = a.x <= b.x ? [a, b] : [b, a];
  const w = x1 - x0;
  const h = y1 - y0;
  return {
    stroke, pts, L, x0, y0, x1, y1, w, h,
    cx: (x0 + x1) / 2,
    cy: (y0 + y1) / 2,
    straight: L ? chord / L : 1,
    angle: chord ? (Math.atan2(Math.abs(b.y - a.y), Math.abs(b.x - a.x)) * 180) / Math.PI : 0,
    rises: right.y < left.y,
    fill: w * h > 0.01 ? Math.abs(twice / 2) / (w * h) : 0,
    gap: L ? chord / L : 1,
    rounds: L / Math.max(0.05, ovalOutline(w, h)),
    turns: Math.abs(turned) / (2 * Math.PI),
  };
}

/** Without the ticks at its ends: the pen touches the glass before the hand sets off, and turns back as it leaves. */
function trim(pts: Pt[]): Pt[] {
  const cut = (path: Pt[]): Pt[] => {
    let length = 0;
    for (let i = 1; i < path.length; i += 1) length += dist(path[i - 1], path[i]);
    // Where the first bit ends: the sharpest turn near the start
    let [at, most, run] = [0, 1.2, 0];
    for (let i = 1; i < path.length - 3 && run < Math.min(0.35, 0.15 * length); i += 1) {
      run += dist(path[i - 1], path[i]);
      const [a, b, c] = [path[Math.max(0, i - 3)], path[i], path[Math.min(path.length - 1, i + 4)]];
      const turn = Math.abs(Math.atan2((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x), (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y)));
      if (turn > most) [at, most] = [i, turn];
    }
    return at ? path.slice(at) : path;
  };
  if (pts.length < 10) return pts;
  // (a head drawn around has no ticks)
  const [w, h] = [Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x)), Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y))];
  if (Math.max(w, h) < 2 && pts.length * 0.12 > 1.6 * (w + h)) return pts;
  return cut(cut(pts).reverse()).reverse();
}
export const shape = (stroke: number, points: Pt[]): Shape => shapeOf(stroke, trim(smooth(resample(points))));

/** The corners of a path (Douglas and Peucker): the indices of the points kept. */
export function corners(pts: Pt[], within = 0.2): number[] {
  const keep = new Set([0, pts.length - 1]);
  const walk = (a: number, b: number): void => {
    let far = within;
    let at = -1;
    const p = pts[a];
    const q = pts[b];
    const len = dist(p, q);
    for (let i = a + 1; i < b; i += 1) {
      const r = pts[i];
      // (the distance to the segment, not to the line: a path that comes back on itself has a corner where it turns)
      const k = len ? Math.max(0, Math.min(1, ((r.x - p.x) * (q.x - p.x) + (r.y - p.y) * (q.y - p.y)) / (len * len))) : 0;
      const d = Math.hypot(r.x - p.x - k * (q.x - p.x), r.y - p.y - k * (q.y - p.y));
      if (d > far) {
        far = d;
        at = i;
      }
    }
    if (at < 0) return;
    keep.add(at);
    walk(a, at);
    walk(at, b);
  };
  walk(0, pts.length - 1);
  return [...keep].sort((a, b) => a - b);
}

/** How many times the path turns back on itself, counting only runs of at least `run`. */
export function reversals(s: Shape, run = 0.8): number {
  const at = corners(s.pts, 0.25);
  let turns = 0;
  let before: { x: number; y: number } | null = null;
  for (let i = 1; i < at.length; i += 1) {
    const a = s.pts[at[i - 1]];
    const b = s.pts[at[i]];
    const d = dist(a, b);
    if (d < run) continue;
    const now = { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
    if (before && before.x * now.x + before.y * now.y < -0.5) turns += 1;
    before = now;
  }
  return turns;
}

/** The parts of a stroke drawn without lifting the pen around its stems (nearly vertical runs of at least `min`): a head
 *  and its stem, a stem and its flag, two stems and the beam between them. One part when it has none, or is one. */
export function splitAtStems(s: Shape, min = 1.7): Shape[] {
  const walk = (pts: Pt[]): Pt[][] => {
    if (pts.length < 4) return [pts];
    const at = corners(pts, 0.17);
    let best: [number, number] | null = null;
    let bestLen = min;
    // Neighbouring runs that go the same way, up or down, are one
    for (let i = 0; i + 1 < at.length; i += 1) {
      let sign = 0;
      let to = -1;
      for (let j = i; j + 1 < at.length; j += 1) {
        const a = pts[at[j]];
        const b = pts[at[j + 1]];
        const dy = b.y - a.y;
        if (Math.abs(dy) < Math.abs(b.x - a.x) * 1.75) break;
        if (sign && Math.sign(dy) !== sign) break;
        sign = Math.sign(dy);
        to = j + 1;
      }
      if (to < 0) continue;
      const len = dist(pts[at[i]], pts[at[to]]);
      if (len > bestLen) {
        bestLen = len;
        best = [at[i], at[to]];
      }
    }
    if (!best) return [pts];
    const [a, b] = best;
    const out: Pt[][] = [];
    if (a > 2) out.push(...walk(pts.slice(0, a + 1)));
    out.push(pts.slice(a, b + 1));
    if (b < pts.length - 3) out.push(...walk(pts.slice(b)));
    return out;
  };
  const parts = walk(s.pts).map((pts) => shapeOf(s.stroke, pts)).filter((p, _i, all) => all.length === 1 || p.L > 0.35);
  return parts.length > 1 ? parts : [s];
}

/** The x of a nearly vertical shape at height y (its line, clipped to its ends) */
export function xAt(s: Shape, y: number): number {
  const a = s.pts[0];
  const b = s.pts[s.pts.length - 1];
  const [top, bottom] = a.y <= b.y ? [a, b] : [b, a];
  const k = Math.max(0, Math.min(1, (y - top.y) / Math.max(0.01, bottom.y - top.y)));
  return top.x + (bottom.x - top.x) * k;
}

/** The y of a nearly horizontal shape at x (its line, clipped to its ends) */
export function yAt(s: Shape, x: number): number {
  const a = s.pts[0];
  const b = s.pts[s.pts.length - 1];
  const [left, right] = a.x <= b.x ? [a, b] : [b, a];
  const k = Math.max(0, Math.min(1, (x - left.x) / Math.max(0.01, right.x - left.x)));
  return left.y + (right.y - left.y) * k;
}

/** The nearest that two shapes come to each other */
export function near(a: Shape, b: Shape): number {
  let best = Infinity;
  const dx = Math.max(0, Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1));
  const dy = Math.max(0, Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1));
  if (Math.hypot(dx, dy) > 1.5) return Math.hypot(dx, dy);
  for (const p of a.pts) for (const q of b.pts) best = Math.min(best, (p.x - q.x) ** 2 + (p.y - q.y) ** 2);
  return Math.sqrt(best);
}

/** Whether a point is inside the path once closed (the lasso) */
export function inside(pts: Pt[], x: number, y: number): boolean {
  let within = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    const a = pts[i];
    const b = pts[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) within = !within;
  }
  return within;
}
