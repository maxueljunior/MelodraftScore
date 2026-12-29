// Hands that write music, made by code (docs/CANETA.md): the strokes a pen would give for notes, rests, accidentals, dots and
// ties, each hand with its own slant, tremble, heads, flags and order. NOT real handwriting: what is measured with them says
// how the reader does with strokes made like these, and nothing more.
//
// These are the hands the reader was built with. The ones kept apart for the final number are in handsApart.ts.
import type { Pt } from '../../leve/src/ink/inkShapes';

export type Acc = 'sharp' | 'flat' | 'natural';
export interface TNote {
  type: 'note';
  x: number;
  /** The heads' heights, in spaces from the top line (0) down */
  heads: number[];
  base: 1 | 2 | 4 | 8 | 16 | 32;
  dots: 0 | 1;
  /** The accidental of each head */
  acc?: (Acc | 'sharp2' | undefined)[];
  /** The notes with the same number are under one beam */
  beam?: number;
  /** Tied to the next note */
  tie?: boolean;
  /** Which way the stem is said to go; `write` chooses it by the heads */
  up?: boolean;
}
export interface TRest {
  type: 'rest';
  x: number;
  base: 1 | 2 | 4 | 8 | 16 | 32;
  dots: 0 | 1;
}
export type Truth = TNote | TRest;

export type Rng = () => number;
/** Mulberry32: the same numbers for the same seed, on every machine */
export const rng = (seed: number): Rng => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
export const between = (r: Rng, a: number, b: number): number => a + (b - a) * r();
export const one = <T>(r: Rng, of: readonly T[]): T => of[Math.floor(r() * of.length)];

export interface Hand {
  r: Rng;
  slant: number;
  tremble: number;
  /** How far a point meant to be somewhere falls from it */
  miss: number;
  head: 'slash' | 'blob' | 'loop';
  headSize: number;
  stem: number;
  gap: number;
  flag: 'straight' | 'curved';
  order: 'notes' | 'layers';
  joined: 'none' | 'head' | 'flag';
  rest4: 'zigzag' | 's' | 'z';
  rest8: 'seven' | 'dot';
  box: 'fill' | 'outline';
  dotStyle: 'tap' | 'tick';
  sample: number;
  grid: number;
}

export function hand(seed: number): Hand {
  const r = rng(seed);
  return {
    r,
    slant: between(r, -0.06, 0.16),
    tremble: between(r, 0.01, 0.055),
    miss: between(r, 0.03, 0.13),
    head: one(r, ['slash', 'slash', 'blob', 'loop']),
    headSize: between(r, 0.85, 1.25),
    stem: between(r, 2.6, 3.7),
    gap: between(r, -0.1, 0.25),
    flag: one(r, ['straight', 'curved']),
    order: one(r, ['notes', 'layers']),
    joined: one(r, ['none', 'none', 'none', 'head', 'flag']),
    rest4: one(r, ['zigzag', 's', 'z']),
    rest8: one(r, ['seven', 'dot']),
    box: one(r, ['fill', 'outline']),
    dotStyle: one(r, ['tap', 'tick']),
    sample: between(r, 0.08, 0.35),
    grid: one(r, [0, 0, 0.03, 0.07]),
  };
}

/** A path as this hand draws it: slanted, trembling, sampled as its device does */
export function draw(h: Hand, path: Pt[], tremble = 1): Pt[] {
  const { r } = h;
  const dense: Pt[] = [];
  for (let i = 1; i < path.length; i += 1) {
    const [a, b] = [path[i - 1], path[i]];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.04));
    for (let k = i === 1 ? 0 : 1; k <= n; k += 1) dense.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  }
  const waves = [0, 1, 2, 3].map(() => ({ fx: between(r, 0.4, 2.2), px: r() * 6.28, py: r() * 6.28, a: h.tremble * tremble * between(r, 0.3, 1) }));
  let along = 0;
  const mid = dense[Math.floor(dense.length / 2)];
  const shaken = dense.map((p, i) => {
    if (i) along += Math.hypot(p.x - dense[i - 1].x, p.y - dense[i - 1].y);
    let { x, y } = p;
    for (const w of waves) {
      x += w.a * Math.sin(w.fx * along * 2 + w.px);
      y += w.a * Math.sin(w.fx * along * 2 + w.py);
    }
    return { x: x + h.slant * (mid.y - y), y };
  });
  const out: Pt[] = [];
  let since = Infinity;
  for (let i = 0; i < shaken.length; i += 1) {
    if (i) since += Math.hypot(shaken[i].x - shaken[i - 1].x, shaken[i].y - shaken[i - 1].y);
    if (since < h.sample * between(r, 0.6, 1.4) && i < shaken.length - 1) continue;
    since = 0;
    const g = h.grid;
    out.push(g ? { x: Math.round(shaken[i].x / g) * g, y: Math.round(shaken[i].y / g) * g } : shaken[i]);
  }
  return out;
}

export const bend = (a: Pt, c: Pt, b: Pt, n = 14): Pt[] =>
  Array.from({ length: n + 1 }, (_v, i) => {
    const t = i / n;
    const u = 1 - t;
    return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
  });
export const loop = (cx: number, cy: number, rx: number, ry: number, rot: number, from: number, sweep: number): Pt[] => {
  const n = Math.max(12, Math.ceil(Math.abs(sweep) * 6));
  return Array.from({ length: n + 1 }, (_v, i) => {
    const a = from + (sweep * i) / n;
    const [x, y] = [rx * Math.cos(a), ry * Math.sin(a)];
    return { x: cx + x * Math.cos(rot) - y * Math.sin(rot), y: cy + x * Math.sin(rot) + y * Math.cos(rot) };
  });
};
export const off = (h: Hand, x: number, y: number, k = 1): Pt => ({ x: x + between(h.r, -1, 1) * h.miss * k, y: y + between(h.r, -1, 1) * h.miss * k });

function headPath(h: Hand, x: number, y: number, open: boolean): Pt[] {
  const s = h.headSize;
  const c = off(h, x, y, 0.8);
  if (open) return loop(c.x, c.y, 0.6 * s, 0.42 * s, -0.35, between(h.r, 0, 6), 6.28 * between(h.r, 0.96, 1.12));
  if (h.head === 'slash') {
    const [dx, dy] = [0.5 * s * between(h.r, 0.85, 1.15), 0.32 * s * between(h.r, 0.8, 1.3)];
    const [a, b] = [{ x: c.x - dx, y: c.y + dy }, { x: c.x + dx, y: c.y - dy }];
    return h.r() < 0.5 ? [a, b] : [b, a];
  }
  if (h.head === 'loop') return loop(c.x, c.y, 0.5 * s, 0.36 * s, -0.35, between(h.r, 0, 6), 6.28 * between(h.r, 1.8, 2.6)).map((p, i, all) => ({ x: c.x + (p.x - c.x) * (1 - (0.6 * i) / all.length), y: c.y + (p.y - c.y) * (1 - (0.6 * i) / all.length) }));
  const n = 11;
  return Array.from({ length: n }, (_v, i) => {
    const dx = -0.52 + (1.04 * i) / (n - 1);
    return { x: c.x + (dx + (i % 2 ? 0.1 : -0.02)) * s, y: c.y + ((i % 2 ? -0.36 : 0.36) * Math.sqrt(Math.max(0.05, 1 - (dx / 0.56) ** 2)) - dx * 0.25) * s };
  });
}

export function accidental(h: Hand, kind: Acc, x: number, y: number): Pt[][] {
  const c = off(h, x, y);
  const k = between(h.r, 0.85, 1.15);
  const at = (dx: number, dy: number): Pt => ({ x: c.x + dx * k + between(h.r, -1, 1) * h.miss * 0.5, y: c.y + dy * k + between(h.r, -1, 1) * h.miss * 0.5 });
  if (kind === 'sharp') return [[at(-0.25, -1.35), at(-0.3, 1.45)], [at(0.3, -1.45), at(0.25, 1.35)], [at(-0.65, -0.3), at(0.65, -0.6)], [at(-0.65, 0.6), at(0.65, 0.3)]];
  if (kind === 'natural') {
    return h.r() < 0.5
      ? [[at(-0.35, -1.4), at(-0.35, 0.6), at(0.35, 0.4)], [at(-0.35, -0.4), at(0.35, -0.6), at(0.35, 1.4)]]
      : [[at(-0.35, -1.4), at(-0.35, 0.65)], [at(0.35, -0.6), at(0.35, 1.4)], [at(-0.35, -0.4), at(0.35, -0.6)], [at(-0.35, 0.6), at(0.35, 0.4)]];
  }
  const a = at(-0.35, -1.9);
  const b = at(-0.35, 0.55);
  if (h.r() < 0.6) return [[a, b, ...bend(b, { x: c.x + 1.1 * k, y: c.y - 0.1 }, at(0.15, -0.6)), ...bend(at(0.1, -0.62), { x: c.x - 0.1, y: c.y - 0.65 }, at(-0.33, -0.25))]];
  return [[a, b], [...bend(at(-0.33, -0.35), { x: c.x + 0.9 * k, y: c.y - 1 }, at(0.35, 0)), ...bend(at(0.33, 0.02), { x: c.x + 0.2, y: c.y + 0.35 }, b)]];
}

export function restPaths(h: Hand, base: number, x: number): Pt[][] {
  const o = off(h, x, 0, 1.5);
  const at = (dx: number, y: number): Pt => ({ x: o.x + dx + between(h.r, -1, 1) * h.miss * 0.6, y: y + o.y + between(h.r, -1, 1) * h.miss * 0.6 });
  if (base <= 2) {
    const [top, bottom] = base === 1 ? [1.02, 1.5] : [1.5, 1.98];
    if (h.box === 'outline') return [[at(-0.6, top), at(0.6, top), at(0.6, bottom), at(-0.6, bottom), at(-0.58, top)]];
    return [Array.from({ length: 9 }, (_v, i) => at(-0.62 + (1.24 * i) / 8, i % 2 ? top + 0.04 : bottom - 0.04))];
  }
  if (base === 4) {
    if (h.rest4 === 'zigzag') return [[at(-0.3, 0.6), at(0.4, 1.4), at(-0.1, 2), at(0.5, 2.7), ...bend(at(0.45, 2.7), at(-0.4, 2.5), at(0.1, 3.4), 8)]];
    if (h.rest4 === 's') return [[...bend(at(0.45, 0.8), at(-0.6, 0.2), at(-0.1, 1.5), 8), ...bend(at(-0.05, 1.55), at(0.9, 2.4), at(-0.4, 2.9), 8)]];
    return [[at(-0.4, 0.8), at(0.45, 1.5), at(-0.25, 2.2), at(0.5, 2.9), at(0, 3.3)]];
  }
  const hooks = Math.log2(base) - 2;
  const top = hooks === 1 ? 1 : hooks === 2 ? 0.9 : 0.1;
  const len = 1 + hooks;
  const lean = 0.32;
  const hook = (i: number): Pt[] => {
    const y = top + i;
    const right = 0.5 - lean * i;
    if (h.rest8 === 'seven') return [at(right - 0.95, y + 0.03), at(right, y)];
    return [at(right - 0.85, y + 0.05), at(right - 0.7, y + 0.28), ...bend(at(right - 0.6, y + 0.42), at(right - 0.25, y + 0.5), at(right, y), 6)];
  };
  const first = hook(0);
  const tail = at(0.5 - lean * len, top + len + 0.1);
  return [[...first, tail], ...Array.from({ length: hooks - 1 }, (_v, i) => hook(i + 1))];
}

/** What each stroke is, told beside it: its class (several, when the pen was not lifted), the symbol it is of, and what it goes with */
export interface Tag { of: string[]; id: string; to: string[] }
export const TAGS: Tag[] = [];
export const headId = (t: Truth, k = 0): string => { const n = t as any; n.nid ??= `${Math.random()}`; return `${n.nid}/${k}`; };
export const headsOf = (...t: Truth[]): string[] => t.flatMap((n) => (n.type === 'note' ? n.heads.map((_h, k) => headId(n, k)) : [headId(n)]));
export const ACC: Record<string, string> = { sharp: 'accidentalSharp', flat: 'accidentalFlat', natural: 'accidentalNatural', sharp2: 'accidentalDoubleSharp' };
export const RESTS: Record<number, string> = { 1: 'restWhole', 2: 'restHalf', 4: 'restQuarter', 8: 'rest8th', 16: 'rest16th', 32: 'rest32nd' };
export const headOf = (base: number, open: boolean): string => (base === 1 ? 'noteheadWhole' : open ? 'noteheadHalf' : 'noteheadFull');
let fresh = 0;
export const uid = (): string => `s${(fresh += 1)}`;
/** The strokes of what `truth` says, in the order this hand draws them. */
export function write(h: Hand, truth: Truth[]): Pt[][] {
  const out: Pt[][] = [];
  const put = (path: Pt[], tag: Tag, tremble = 1): void => { TAGS.push(tag); out.push(draw(h, path, tremble)); };
  const done = new Set<Truth>();
  const dot = (x: number, y: number, to: string): void => {
    const tag = { of: ['augmentationDot'], id: uid(), to: [to] };
    // (a dot on a line goes to the space above it)
    const at = off(h, x, Math.abs(y - Math.round(y)) < 0.1 ? y - 0.5 : y);
    if (h.dotStyle === 'tap') put([at, { x: at.x + 0.05, y: at.y + 0.03 }], tag, 0.2);
    else put([at, { x: at.x + 0.12, y: at.y + 0.12 }], tag, 0.2);
  };
  truth.forEach((item, index) => {
    if (done.has(item)) return;
    if (item.type === 'rest') {
      restPaths(h, item.base, item.x).forEach((p) => put(p, { of: [RESTS[item.base]], id: headId(item), to: [] }));
      if (item.dots) dot(item.x + 1.1, 1.5, headId(item));
      done.add(item);
      return;
    }
    const group = item.beam === undefined ? [item] : (truth.filter((o) => o.type === 'note' && o.beam === item.beam) as TNote[]);
    group.forEach((g) => done.add(g));
    const all = group.flatMap((g) => g.heads);
    const up = all.reduce((a, b) => a + b, 0) / all.length >= 2;
    const side = up ? 1 : -1;
    // (three flags or beams need a longer stem)
    const long = h.stem + (Math.max(...group.map((g) => g.base)) === 32 ? 0.6 : 0);
    const reach = up ? Math.min(...all) - long : Math.max(...all) + long;
    const slope = group.length > 1 ? between(h.r, -0.12, 0.12) : 0;
    const beamed = group.length > 1;
    const plan = group.map((g) => {
      const far = up ? Math.max(...g.heads) : Math.min(...g.heads);
      const nearest = up ? Math.min(...g.heads) : Math.max(...g.heads);
      const x = g.x + side * (0.5 * h.headSize + (h.head === 'slash' && g.base > 2 ? h.gap * 0.6 : h.gap));
      const tip = beamed ? reach + slope * (x - group[0].x) : nearest - side * long;
      return { g, x, from: far, tip };
    });
    const heads = (p: (typeof plan)[0]): Pt[][] => p.g.heads.map((y) => headPath(h, p.g.x, y, p.g.base <= 2));
    const stem = (p: (typeof plan)[0]): Pt[] => {
      const a = off(h, p.x, p.from, 0.7);
      const b = off(h, p.x, p.tip, 0.7);
      return h.r() < 0.7 ? [a, b] : [b, a];
    };
    const flags = (p: (typeof plan)[0]): Pt[][] => {
      const n = Math.log2(p.g.base) - 2;
      if (beamed || n < 1) return [];
      return Array.from({ length: n }, (_v, i) => {
        const a = off(h, p.x + 0.02, p.tip + side * i * 0.75, 0.5);
        return h.flag === 'straight'
          ? [a, off(h, p.x + 0.95, a.y + side * 0.85)]
          : bend(a, { x: p.x + 0.15, y: a.y + side * 0.75 }, off(h, p.x + 0.85, a.y + side * 1.5));
      });
    };
    const tH = (p: (typeof plan)[0], k: number): Tag => ({ of: [headOf(p.g.base, p.g.base <= 2)], id: headId(p.g, k), to: [] });
    const tS = (p: (typeof plan)[0]): Tag => ({ of: ['stem'], id: uid(), to: headsOf(p.g) });
    const tF = (p: (typeof plan)[0]): Tag => ({ of: ['flag8thUp'], id: uid(), to: headsOf(p.g) });
    const joinable = !beamed && item.heads.length === 1 && item.base > 1;
    if (h.joined === 'head' && joinable && (h.head !== 'blob' || item.base === 2)) {
      const [p] = plan;
      const head = heads(p)[0];
      const [a, b] = [off(h, p.x, p.from, 0.4), off(h, p.x, p.tip, 0.7)];
      put([...(Math.hypot(head[0].x - a.x, head[0].y - a.y) < Math.hypot(head[head.length - 1].x - a.x, head[head.length - 1].y - a.y) ? [...head].reverse() : head), a, b], { ...tH(p, 0), of: [tH(p, 0).of[0], 'stem'] });
      flags(p).forEach((f) => put(f, tF(p)));
    } else if (h.joined === 'flag' && joinable && item.base === 8) {
      const [p] = plan;
      heads(p).forEach((s, k) => put(s, tH(p, k)));
      const [f] = flags(p);
      put([off(h, p.x, p.from, 0.7), f[0], ...f.slice(1)], { ...tF(p), of: ['flag8thUp', 'stem'] });
    } else if (h.order === 'layers') {
      plan.map((p) => heads(p).map((s, k) => ({ s, tag: tH(p, k) }))).flat().forEach((q) => put(q.s, q.tag));
      if (item.base > 1) plan.map((p) => ({ s: stem(p), tag: tS(p) })).forEach((q) => put(q.s, q.tag));
      plan.flatMap((p) => flags(p).map((s) => ({ s, tag: tF(p) }))).forEach((q) => put(q.s, q.tag));
    } else {
      for (const p of plan) {
        heads(p).forEach((s, k) => put(s, tH(p, k)));
        if (p.g.base > 1) put(stem(p), tS(p));
        flags(p).forEach((f) => put(f, tF(p)));
      }
    }
    if (beamed) {
      const levels = group.map((g) => Math.log2(g.base) - 2);
      const y = (x: number, level: number): number => reach + slope * (x - group[0].x) + side * level * 0.72;
      for (let level = 0; level < Math.max(...levels); level += 1) {
        let i = 0;
        while (i < plan.length) {
          if (levels[i] <= level) {
            i += 1;
            continue;
          }
          let j = i;
          while (j + 1 < plan.length && levels[j + 1] > level) j += 1;
          let [a, b] = [plan[i].x, plan[j].x];
          // A beam of one note is a short one, to its left when there is a note there
          if (i === j) [a, b] = i > 0 ? [plan[i].x - 0.9, plan[i].x] : [plan[i].x, plan[i].x + 0.9];
          const over = between(h.r, -0.05, 0.25) * (i === j ? 0.4 : 1);
          put([off(h, a - over, y(a, level), 0.7), off(h, b + over, y(b, level), 0.7)], { of: ['beam'], id: uid(), to: headsOf(...plan.slice(i, j + 1).map((q) => q.g)) });
          i = j + 1;
        }
      }
    }
    for (const g of group) {
      g.heads.forEach((y, k) => {
        const acc = g.acc?.[k];
        if (acc && acc !== 'sharp2') { const tag = { of: [ACC[acc]], id: uid(), to: [headId(g, k)] }; accidental(h, acc, g.x - 1.5, y).forEach((s) => put(s, tag)); }
        if (g.dots) dot(g.x + between(h.r, 1.1, 1.4), y, headId(g, k));
      });
      if (g.tie) {
        const next = truth.slice(index).find((o) => o.type === 'note' && o.x > g.x) as TNote | undefined;
        if (next) {
          const below = up ? 1 : -1;
          const [a, b] = [off(h, g.x + 0.45, g.heads[0] + below * 0.8), off(h, next.x - 0.45, next.heads[0] + below * 0.8)];
          put(bend(a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + below * between(h.r, 0.9, 1.5) }, b), { of: ['slur'], id: uid(), to: [headId(g), headId(next)] });
        }
      }
    }
  });
  return out;
}

/** Music for one measure, made by chance: what is beamed, how far apart, which heights. */
export function measure(seed: number): Truth[] {
  const r = rng(seed * 7919 + 13);
  const out: Truth[] = [];
  let x = 1.5;
  let left = 32;
  let group = 0;
  const height = (): number => Math.round(between(r, -1, 5) * 2) / 2;
  const step = (y: number): number => Math.max(-1.5, Math.min(5.5, y + Math.round(between(r, -3, 3)) / 2));
  while (left > 0) {
    const kind = r();
    if (kind < 0.2) {
      const base = one(r, [4, 4, 8, 8, 16, 2, 32, 1] as const);
      const dots = base <= 8 && base > 1 && r() < 0.12 ? 1 : 0;
      const len = (32 / base) * (dots ? 1.5 : 1);
      if (len > left) continue;
      out.push({ type: 'rest', x, base, dots });
      left -= len;
      x += 2.4 + (dots ? 0.6 : 0) + between(r, 0, 0.8);
    } else if (kind < 0.6 && left >= 4) {
      const pattern = one(r, [[8, 8], [16, 16, 16, 16], [8, 16, 16], [16, 16, 8], [8.5, 16], [8.5, 32, 32], [32, 32, 8.5], [16, 8, 16], [8, 8, 8, 8]]);
      const len = pattern.reduce((a, b) => a + (32 / Math.floor(b)) * (b % 1 ? 1.5 : 1), 0);
      if (len > left) continue;
      let y = height();
      group += 1;
      for (const b of pattern) {
        const base = Math.floor(b) as TNote['base'];
        out.push({ type: 'note', x, heads: [y], base, dots: b % 1 ? 1 : 0, beam: group });
        x += (b % 1 ? 2.5 : 1.9) + between(r, 0, 0.6);
        y = step(y);
      }
      left -= len;
      x += 0.6;
    } else {
      const base = one(r, [4, 4, 4, 2, 2, 8, 16, 1, 32] as const);
      const dots = base <= 8 && base > 1 && r() < 0.15 ? 1 : 0;
      const len = (32 / base) * (dots ? 1.5 : 1);
      if (len > left) continue;
      const y = height();
      const heads = r() < 0.2 ? [y, Math.min(5.5, y + one(r, [1, 1.5, 2]))] : [y];
      const acc = heads.length === 1 && r() < 0.3 ? [one(r, ['sharp', 'flat', 'natural'] as const)] : undefined;
      if (acc) x += 1.3;
      const note: TNote = { type: 'note', x, heads, base, dots, acc };
      const before = out[out.length - 1];
      if (before?.type === 'note' && before.beam === undefined && before.heads.length === 1 && heads.length === 1 && !acc && r() < 0.25) {
        note.heads = [before.heads[0]];
        before.tie = true;
      }
      out.push(note);
      left -= len;
      x += 2.4 + (dots ? 0.6 : 0) + between(r, 0, 1);
    }
  }
  return out;
}
