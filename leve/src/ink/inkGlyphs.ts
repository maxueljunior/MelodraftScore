// The signs that are written in one way or a few (accidentals and rests), told by comparing clouds of points: the strokes
// of the pen against drawings of each sign, in any order and any direction of the strokes (the idea of the "$P" family of
// recognizers by Vatavu, Anthony and Wobbrock; written here from the description, for so few signs). No DOM, no score.
import type { Pt } from './inkShapes';

export type Glyph = 'sharp' | 'flat' | 'natural' | 'rest1' | 'rest2' | 'rest4' | 'rest8' | 'rest16' | 'rest32';

/** The drawings: lines of x y pairs, in spaces. Several for a sign that hands write in several ways. */
const DRAWINGS: [Glyph, string[]][] = [
  ['sharp', ['.35 0 .3 3', '.95 -.15 .9 2.85', '0 1.15 1.3 .75', '0 2.15 1.3 1.75']],
  ['sharp', ['.55 0 .25 2.8', '1.1 0 .8 2.8', '0 1 1.4 .85', '-.05 1.9 1.3 1.75']],
  ['sharp', ['.75 0 .3 3', '1.25 -.05 .8 2.9', '0 1.2 1.5 .85', '-.1 2.15 1.4 1.8']],
  ['sharp', ['.3 0 .4 2.9', '.85 0 .95 2.8', '0 1.1 1.25 .9', '0 2 1.3 1.8']],
  ['sharp', ['.3 0 .25 2.6', '.8 -.1 .75 2.5', '-.2 .95 1.3 .55', '-.2 1.85 1.3 1.45']],
  ['natural', ['0 0 0 2.1', '0 2.1 .8 1.85', '0 .95 .8 .7', '.8 .7 .8 2.9']],
  ['natural', ['.05 0 0 2 .75 1.8', '.05 .95 .8 .75 .75 2.8']],
  ['natural', ['0 0 0 2.4', '0 2 .7 1.9', '0 .8 .7 .7', '.7 .4 .7 2.8']],
  ['natural', ['.3 0 0 2.1 .75 1.9', '.15 .9 .95 .7 .65 2.8']],
  ['natural', ['0 0 .1 2.1 .8 2', '.05 .9 .75 .8 .85 2.9']],
  ['flat', ['0 0 0 2.5', '0 1.6 .4 1.3 .75 1.45 .7 1.85 .35 2.25 0 2.5']],
  ['flat', ['0 0 .02 2.6 .5 2.25 .8 1.8 .7 1.4 .35 1.35 .05 1.7']],
  ['flat', ['0 0 0 2.4 .7 2 .65 1.5 .1 1.5']],
  // Crotchet rest: the zigzag with its hook, an "S", a "Z" with a tail
  ['rest4', ['0 0 .75 .85 .3 1.45 .95 2.2 .45 2.05 .25 2.4 .55 2.9']],
  ['rest4', ['0 0 .7 .8 .1 1.4 .8 2.2 .2 2.2 .5 2.9']],
  ['rest4', ['.8 .2 .4 0 .1 .4 .3 .9 .7 1.3 .75 1.9 .4 2.4 0 2.2']],
  ['rest4', ['.85 .3 .5 0 .1 .3 .15 .8 .6 1.2 .85 1.7 .6 2.3 .1 2.3']],
  ['rest4', ['0 0 .8 .7 .1 1.5 .9 2.3 .35 2.7']],
  // Quaver rest: a "7", or its dot and curve
  ['rest8', ['0 .1 .25 .4 1 0', '1 0 .4 2']],
  ['rest8', ['0 0 .95 .05 .35 2']],
  ['rest8', ['.05 .1 .2 .25 .1 .3 0 .15 .1 .1 .3 .45 .65 .4 1 0 .45 2.1']],
  ['rest16', ['.2 .1 .4 .4 1.2 0 .3 3', '0 1.1 .25 1.4 .95 1.05']],
  ['rest16', ['.2 0 1.2 .05 .35 2.9', '0 1 .95 1.05']],
  ['rest16', ['1.2 0 .3 3', '.25 .1 .45 .4 1.2 0', '0 1.1 .2 1.4 .9 1.05']],
  ['rest32', ['.35 .1 .55 .4 1.4 0 .3 4', '.15 1.1 .35 1.4 1.15 1.05', '0 2.1 .15 2.4 .9 2.05']],
  ['rest32', ['.35 0 1.4 .05 .35 3.9', '.15 1 1.15 1.05', '0 2 .9 2.05']],
  ['rest32', ['1.4 0 .3 4', '.35 .1 .55 .4 1.4 0', '.15 1.1 .35 1.4 1.1 1.05', '0 2.1 .15 2.4 .85 2.05']],
];

const N = 32;
/** Past this distance two drawings have nothing in common */
const FAR = 0.17;

const lineOf = (text: string): Pt[] => {
  const n = text.split(' ').map(Number);
  return Array.from({ length: n.length / 2 }, (_v, i) => ({ x: n[2 * i], y: n[2 * i + 1] }));
};

export interface Cloud {
  points: Pt[];
  /** Width over height */
  shape: number;
}

/** N points spread evenly over the strokes, their middle at 0 and their larger side 1 (the proportions stay). */
export function cloud(strokes: Pt[][]): Cloud {
  let total = 0;
  for (const s of strokes) for (let i = 1; i < s.length; i += 1) total += Math.hypot(s[i].x - s[i - 1].x, s[i].y - s[i - 1].y);
  const step = total / (N - 0.5) || 1;
  const out: Pt[] = [];
  let left = step / 2;
  for (const s of strokes) {
    for (let i = 1; i < s.length; i += 1) {
      let a = s[i - 1];
      const b = s[i];
      let d = Math.hypot(b.x - a.x, b.y - a.y);
      while (d >= left && d > 0) {
        a = { x: a.x + ((b.x - a.x) * left) / d, y: a.y + ((b.y - a.y) * left) / d };
        out.push(a);
        d = Math.hypot(b.x - a.x, b.y - a.y);
        left = step;
      }
      left -= d;
    }
  }
  while (out.length < N) out.push(out[out.length - 1] ?? { x: 0, y: 0 });
  out.length = N;
  const xs = out.map((p) => p.x);
  const ys = out.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const size = Math.max(x1 - x0, y1 - y0, 0.01);
  return { points: out.map((p) => ({ x: (p.x - (x0 + x1) / 2) / size, y: (p.y - (y0 + y1) / 2) / size })), shape: (x1 - x0) / Math.max(0.01, y1 - y0) };
}

/** How far each point of one cloud is from a point of its own in the other, on average. */
function apart(a: Pt[], b: Pt[], most: number): number {
  let best = most;
  for (let start = 0; start < N; start += 8) {
    for (const [p, q] of [[a, b], [b, a]]) {
      const free = new Array<boolean>(N).fill(true);
      let sum = 0;
      for (let k = 0; k < N && sum < best * N; k += 1) {
        const i = (start + k) % N;
        let min = Infinity;
        let at = 0;
        for (let j = 0; j < N; j += 1) {
          if (!free[j]) continue;
          const d = (p[i].x - q[j].x) ** 2 + (p[i].y - q[j].y) ** 2;
          if (d < min) {
            min = d;
            at = j;
          }
        }
        free[at] = false;
        sum += Math.sqrt(min);
      }
      best = Math.min(best, sum / N);
    }
  }
  return best;
}

const TEMPLATES = DRAWINGS.map(([glyph, lines]) => ({ glyph, cloud: cloud(lines.map(lineOf)) }));

/** The distance to the nearest drawing of each sign (about 0.05 for a careful hand, 0.12 and more for something else). */
export function glyphDistances(strokes: Pt[][]): Map<Glyph, number> {
  const drawn = cloud(strokes);
  const out = new Map<Glyph, number>();
  for (const t of TEMPLATES) {
    // (nothing as narrow or as wide as this is that sign; and past this distance nothing is any)
    const wide = drawn.shape / t.cloud.shape;
    if (wide < 0.4 || wide > 2.5) continue;
    const most = out.get(t.glyph) ?? FAR;
    const d = apart(drawn.points, t.cloud.points, most);
    if (d < most) out.set(t.glyph, d);
  }
  return out;
}
