// The hands kept apart (docs/CANETA.md, "Como provar"): written before the reader existed, with shapes of their own (none is
// shared with hands.ts, which the reader was tuned with), and looked at only for the final number. Made by code too: NOT
// real handwriting. If the reader is ever changed because of what these say, they are no longer apart: write new ones.
import type { Pt } from '../../leve/src/ink/inkShapes';
import { rng, type Acc, type Rng, type TNote, type Truth } from './hands';

interface Apart {
  r: Rng;
  /** Size of everything but the staff */
  size: number;
  /** Rotation of every stroke, in radians */
  turn: number;
  wobble: number;
  loose: number;
  head: 'dash' | 'spiral' | 'comma' | 'zig';
  hollow: 'egg' | 'open' | 'over';
  stemBow: number;
  tail: 'hook' | 'dash' | 'wave';
  crotchet: 'lightning' | 'three' | 'snake';
  quaver: 'check' | 'curl';
  layers: number;
  speed: number;
}

const u = (r: Rng, a: number, b: number): number => a + (b - a) * r();
const g = (r: Rng): number => (r() + r() + r() - 1.5) / 0.75;

export function apart(seed: number): Apart {
  const r = rng(seed * 104729 + 71);
  const pick = <T>(of: readonly T[]): T => of[Math.floor(r() * of.length)];
  return {
    r,
    size: u(r, 0.85, 1.2),
    turn: u(r, -0.08, 0.12),
    wobble: u(r, 0.01, 0.05),
    loose: u(r, 0.03, 0.12),
    head: pick(['dash', 'dash', 'spiral', 'comma', 'zig']),
    hollow: pick(['egg', 'open', 'over']),
    stemBow: u(r, -0.12, 0.12),
    tail: pick(['hook', 'dash', 'wave']),
    crotchet: pick(['lightning', 'three', 'snake']),
    quaver: pick(['check', 'curl']),
    layers: Math.floor(r() * 3),
    speed: u(r, 0.05, 0.4),
  };
}

/** Catmull and Rom's curve through the points */
function through(points: Pt[]): Pt[] {
  if (points.length < 3) return points;
  const out: Pt[] = [points[0]];
  for (let i = 0; i + 1 < points.length; i += 1) {
    const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
    for (let k = 1; k <= 8; k += 1) {
      const t = k / 8;
      const f = (p: number, q: number, s: number, w: number): number => 0.5 * (2 * q + (s - p) * t + (2 * p - 5 * q + 4 * s - w) * t * t + (3 * q - p - 3 * s + w) * t ** 3);
      out.push({ x: f(a.x, b.x, c.x, d.x), y: f(a.y, b.y, c.y, d.y) });
    }
  }
  return out;
}

export function writeApart(h: Apart, truth: Truth[]): Pt[][] {
  const { r } = h;
  const strokes: { path: Pt[]; layer: number }[] = [];
  const put = (path: Pt[], layer: number): void => {
    const [mx, my] = [path.reduce((s, p) => s + p.x, 0) / path.length, path.reduce((s, p) => s + p.y, 0) / path.length];
    const [ax, ay] = [g(r) * h.loose * 0.6, g(r) * h.loose * 0.6];
    let [vx, vy] = [0, 0];
    const out: Pt[] = [];
    // (a slow drift of the hand, and the pen's speed: fewer points where it is fast)
    for (let i = 0; i < path.length; i += 1) {
      const next = path[i + 1] ?? path[i];
      const n = Math.max(1, Math.round(Math.hypot(next.x - path[i].x, next.y - path[i].y) / h.speed));
      for (let k = 0; k < n; k += 1) {
        vx = vx * 0.8 + g(r) * h.wobble * 0.35;
        vy = vy * 0.8 + g(r) * h.wobble * 0.35;
        const [x, y] = [path[i].x + ((next.x - path[i].x) * k) / n - mx, path[i].y + ((next.y - path[i].y) * k) / n - my];
        out.push({ x: mx + ax + vx + x * Math.cos(h.turn) - y * Math.sin(h.turn), y: my + ay + vy + x * Math.sin(h.turn) + y * Math.cos(h.turn) });
      }
    }
    strokes.push({ path: out, layer });
  };
  const s = h.size;
  const solid = (x: number, y: number): Pt[] => {
    if (h.head === 'dash') return through([{ x: x - 0.55 * s, y: y + 0.3 }, { x, y: y + u(r, -0.05, 0.05) }, { x: x + 0.52 * s, y: y - 0.34 }]);
    if (h.head === 'comma') return through([{ x: x + 0.5 * s, y: y - 0.32 }, { x: x - 0.1, y: y - 0.12 }, { x: x - 0.52 * s, y: y + 0.28 }, { x: x - 0.1, y: y + 0.3 }, { x: x + 0.4 * s, y: y - 0.12 }]);
    if (h.head === 'zig') return through([-0.5, -0.3, -0.15, 0.02, 0.18, 0.34, 0.5].map((dx, i) => ({ x: x + dx * s, y: y - dx * 0.3 + (i % 2 ? 0.27 : -0.27) * s * (1 - Math.abs(dx)) })));
    const turns = u(r, 1.7, 2.6);
    return Array.from({ length: 40 }, (_v, i) => {
      const a = (i / 39) * turns * 6.283;
      const k = 0.2 + (0.8 * i) / 39;
      return { x: x + 0.52 * s * k * Math.cos(a), y: y + 0.36 * s * k * Math.sin(a) - 0.15 * k * Math.cos(a) };
    });
  };
  const hollow = (x: number, y: number): Pt[] => {
    const from = u(r, -2.5, 0.5);
    const sweep = 6.283 * (h.hollow === 'open' ? u(r, 0.86, 0.95) : h.hollow === 'over' ? u(r, 1.1, 1.25) : u(r, 0.98, 1.04));
    return Array.from({ length: 30 }, (_v, i) => {
      const a = from - (sweep * i) / 29;
      const [px, py] = [0.66 * s * Math.cos(a), 0.4 * s * Math.sin(a) * (h.hollow === 'egg' ? 1 + 0.15 * Math.cos(a) : 1)];
      return { x: x + px * 0.94 + py * 0.3, y: y + py * 0.94 - px * 0.3 };
    });
  };
  const tick = (x: number, y: number): void => {
    const at = Math.abs(y - Math.round(y)) < 0.1 ? y - 0.45 : y;
    put([{ x, y: at }, { x: x + u(r, 0.02, 0.16), y: at + u(r, -0.08, 0.1) }], 3);
  };
  const sign = (kind: Acc, x: number, y: number): void => {
    const q = (dx: number, dy: number): Pt => ({ x: x + dx * s, y: y + dy * s });
    if (kind === 'sharp') {
      const lines = [[q(-0.22, -1.2), q(-0.32, 1.3)], [q(0.36, -1.35), q(0.24, 1.2)], [q(-0.72, -0.22), q(0.7, -0.62)], [q(-0.75, 0.62), q(0.62, 0.25)]];
      (r() < 0.5 ? lines : [lines[2], lines[3], lines[0], lines[1]]).forEach((l) => put(l, 3));
    } else if (kind === 'natural') {
      put([q(-0.32, -1.5), q(-0.36, 0.55), q(0.36, 0.3)], 3);
      put([q(-0.34, -0.35), q(0.34, -0.62), q(0.32, 1.45)], 3);
    } else {
      put([...through([q(-0.34, -2), q(-0.36, -0.6), q(-0.34, 0.6)]), ...through([q(-0.3, 0.52), q(0.25, 0.2), q(0.42, -0.25), q(0.2, -0.52), q(-0.3, -0.2)])], 3);
    }
  };
  const rest = (base: number, x: number): void => {
    const q = (dx: number, y: number): Pt => ({ x: x + dx * s, y: 2 + (y - 2) * (0.5 + s / 2) });
    if (base <= 2) {
      const top = base === 1 ? 1.03 : 1.47;
      const low = top + 0.47;
      if (r() < 0.5) put([q(-0.65, low), q(-0.62, top), q(0.62, top), q(0.65, low), q(-0.6, low), q(-0.4, top + 0.2), q(0.5, top + 0.25)], 0);
      else put([q(-0.6, top + 0.08), q(0.6, top + 0.06), q(-0.58, top + 0.24), q(0.62, top + 0.22), q(-0.6, low - 0.05), q(0.6, low - 0.06)], 0);
    } else if (base === 4) {
      if (h.crotchet === 'lightning') put([q(-0.25, 0.7), q(0.42, 1.5), q(-0.18, 2.05), q(0.48, 2.85), q(-0.05, 2.75), q(0.15, 3.35)], 0);
      else if (h.crotchet === 'three') put(through([q(-0.3, 0.75), q(0.35, 1.35), q(-0.1, 1.95), q(0.45, 2.6), q(-0.1, 2.75), q(0.2, 3.3)]), 0);
      else put(through([q(0.4, 0.85), q(0, 0.65), q(-0.35, 1.05), q(0, 1.7), q(0.4, 2.3), q(0.1, 2.9), q(-0.4, 2.8)]), 0);
    } else {
      const n = Math.log2(base) - 2;
      const top = n === 1 ? 1.05 : n === 2 ? 0.85 : 0.05;
      const bar = (i: number): Pt[] => {
        const [y, right] = [top + i, 0.5 - 0.28 * i];
        return h.quaver === 'check' ? [q(right - 0.9, y - 0.03), q(right - 0.6, y + 0.12), q(right, y - 0.02)] : through([q(right - 0.8, y), q(right - 0.72, y + 0.3), q(right - 0.4, y + 0.38), q(right, y)]);
      };
      put([...bar(0), q(0.5 - 0.28 * (n + 1), top + n + 1.15)], 0);
      for (let i = 1; i < n; i += 1) put(bar(i), 0);
    }
  };
  const done = new Set<Truth>();
  truth.forEach((item, index) => {
    if (done.has(item)) return;
    done.add(item);
    if (item.type === 'rest') {
      rest(item.base, item.x);
      if (item.dots) tick(item.x + 1, 1.5);
      return;
    }
    const group = item.beam === undefined ? [item] : (truth.filter((o) => o.type === 'note' && o.beam === item.beam) as TNote[]);
    group.forEach((o) => done.add(o));
    const all = group.flatMap((o) => o.heads);
    const up = all.reduce((a, b) => a + b, 0) / all.length > 1.99;
    const d = up ? -1 : 1;
    const end = (up ? Math.min(...all) : Math.max(...all)) + d * u(r, 2.7, 3.5) * (group.length > 1 ? 1.05 : 1);
    const tilt = group.length > 1 ? u(r, -0.1, 0.1) : 0;
    const tips = group.map((o) => ({ o, x: o.x - d * (0.52 * s + u(r, -0.08, 0.15)), y: 0 }));
    for (const t of tips) t.y = end + tilt * (t.x - tips[0].x);
    for (const { o, x, y } of tips) {
      for (const at of o.heads) put(o.base <= 2 ? hollow(o.x, at) : solid(o.x, at), 0);
      if (o.base > 1) {
        const from = up ? Math.max(...o.heads) : Math.min(...o.heads);
        put(through([{ x, y: from - d * 0.05 }, { x: x + h.stemBow, y: (from + y) / 2 }, { x: x + u(r, -0.08, 0.08), y }]), 1);
      }
      if (group.length === 1 && o.base > 4) {
        for (let i = 0; i < Math.log2(o.base) - 2; i += 1) {
          const y0 = y - d * i * 0.78;
          if (h.tail === 'dash') put([{ x: x - 0.04, y: y0 }, { x: x + 0.9 * s, y: y0 - d * 0.7 }], 2);
          else if (h.tail === 'hook') put(through([{ x, y: y0 }, { x: x + 0.3, y: y0 - d * 0.55 }, { x: x + 0.85 * s, y: y0 - d * 0.95 }, { x: x + 0.7 * s, y: y0 - d * 1.6 }]), 2);
          else put(through([{ x, y: y0 }, { x: x + 0.45, y: y0 - d * 0.25 }, { x: x + 0.95 * s, y: y0 - d * 1.05 }]), 2);
        }
      }
      o.heads.forEach((at, k) => {
        const acc = o.acc?.[k];
        if (acc && acc !== 'sharp2') sign(acc, o.x - 1.45, at);
      });
      if (o.dots) for (const at of o.heads) tick(o.x + u(r, 1.05, 1.4), at);
    }
    if (group.length > 1) {
      const levels = group.map((o) => Math.log2(o.base) - 2);
      for (let level = 1; level <= Math.max(...levels); level += 1) {
        for (let i = 0; i < levels.length; i += 1) {
          if (levels[i] < level || (i > 0 && levels[i - 1] >= level)) continue;
          let j = i;
          while (levels[j + 1] >= level) j += 1;
          const y = (n: number): number => tips[n].y - d * (level - 1) * 0.7;
          const [a, b] = i === j ? (i ? [{ x: tips[i].x - 0.85, y: y(i) }, { x: tips[i].x + 0.03, y: y(i) }] : [{ x: tips[i].x - 0.03, y: y(i) }, { x: tips[i].x + 0.85, y: y(i) }]) : [{ x: tips[i].x - u(r, 0, 0.2), y: y(i) }, { x: tips[j].x + u(r, 0, 0.25), y: y(j) }];
          put(through([a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + u(r, -0.06, 0.06) }, b]), 2);
        }
      }
    }
    const last = group[group.length - 1];
    if (last.tie) {
      const next = truth.slice(index).find((o) => o.type === 'note' && o.x > last.x) as TNote | undefined;
      if (next) {
        const [a, b] = [last.x + 0.35, next.x - 0.4];
        const y = last.heads[0] - d * 0.75;
        put(through([{ x: a, y }, { x: a + (b - a) * 0.3, y: y - d * 0.5 }, { x: a + (b - a) * 0.72, y: y - d * 0.5 }, { x: b, y }]), 3);
      }
    }
  });
  // Some write note after note, some all the heads first, some leave the stems' beams and signs to the end
  if (h.layers === 1) strokes.sort((a, b) => a.layer - b.layer);
  if (h.layers === 2) strokes.sort((a, b) => Math.min(a.layer, 2) - Math.min(b.layer, 2) || a.path[0].x - b.path[0].x);
  return strokes.map((k) => k.path);
}
