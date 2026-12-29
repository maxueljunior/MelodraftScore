// People in a hurry (docs/CANETA.md): the strokes of someone who only wants the notes in the score, and does not mind the
// rules of handwriting: stems at either side of the head and to either way, heads not painted, lines that stop before what
// they are for or go past it, accidentals far from their note, a mouse that draws corners. Made after what the first
// testers did (videos of 2026-12-28). By code too, so NOT real handwriting: the testers' own drawings are cases in tests/unit/leveInkRead.test.ts.
import { ACC, headId, headOf, headsOf, RESTS, TAGS, uid, type Tag, accidental, bend, between, draw, hand, loop, measure, off, one, restPaths, rng, type Hand, type TNote, type Truth } from './hands';
import type { Pt } from '../../leve/src/ink/inkShapes';

export interface Person {
  h: Hand;
  /** The side of the head its stems are at: as the rule says, the other one, or as it comes */
  side: 'rule' | 'other' | 'any';
  way: 'rule' | 'up' | 'any';
  /** Whether it paints the heads of notes that have a flag or a beam: their flag says enough */
  paints: boolean;
  /** Rings drawn with a mouse have corners */
  corners: number;
  /** One stroke for the first stem, the beam and the last stem */
  bridge: boolean;
  /** How far the stem stops from the head, the beam from the stems */
  gap: number;
  beam: number;
  /** How far the accidentals are, and off their height */
  far: number;
  high: number;
}

export function person(seed: number): Person {
  const r = rng(seed * 31 + 7);
  const h = { ...hand(seed), slant: between(r, -0.12, 0.2), tremble: between(r, 0.02, 0.075), miss: between(r, 0.06, 0.17), headSize: between(r, 0.8, 1.35), stem: between(r, 2.3, 4.2), joined: 'none' as const };
  return {
    h,
    side: one(r, ['rule', 'other', 'other', 'any']),
    way: one(r, ['rule', 'rule', 'up', 'any']),
    paints: r() < 0.5,
    corners: one(r, [0, 0, 5, 6, 8]),
    bridge: r() < 0.25,
    gap: between(r, 0, 0.32),
    beam: between(r, 0.1, 0.4),
    far: between(r, 1.2, 2.9),
    high: between(r, 0, 0.7),
  };
}

/** The music with the room a person in a hurry gives it */
export function room(truth: Truth[]): Truth[] {
  let more = 0;
  return truth.map((t) => {
    if (t.type === 'note' && t.acc) more += 0.9;
    return { ...t, x: t.x * 1.2 + more };
  });
}

export function scrawl(p: Person, truth: Truth[]): Pt[][] {
  const { h } = p;
  const { r } = h;
  const out: Pt[][] = [];
  const put = (path: Pt[], tag: Tag, tremble = 1): void => { TAGS.push(tag); out.push(draw(h, path, tremble)); };
  const done = new Set<Truth>();
  const head = (x: number, y: number, open: boolean): Pt[] => {
    const s = h.headSize;
    const c = { x: x + between(r, -1, 1) * h.miss, y: y + between(r, -1, 1) * Math.min(0.17, h.miss) };
    if (open) {
      const [from, sweep] = [between(r, 0, 6), 6.28 * between(r, 0.9, 1.18)];
      const path = loop(c.x, c.y, 0.6 * s, 0.43 * s, between(r, -0.4, 0.1), from, sweep);
      return p.corners ? path.filter((_q, i) => i % Math.ceil(path.length / p.corners) === 0 || i === path.length - 1) : path;
    }
    const [dx, dy] = [0.5 * s, 0.3 * s * between(r, 0.6, 1.5)];
    if (h.head === 'slash') return [{ x: c.x - dx, y: c.y + dy }, { x: c.x + dx, y: c.y - dy }];
    return loop(c.x, c.y, 0.5 * s, 0.36 * s, -0.35, between(r, 0, 6), 6.28 * between(r, 1.9, 2.8)).map((q, i, all) => ({ x: c.x + (q.x - c.x) * (1 - (0.75 * i) / all.length), y: c.y + (q.y - c.y) * (1 - (0.75 * i) / all.length) }));
  };
  truth.forEach((item, index) => {
    if (done.has(item)) return;
    if (item.type === 'rest') {
      restPaths(h, item.base, item.x).forEach((q) => put(q, { of: [RESTS[item.base]], id: headId(item), to: [] }));
      if (item.dots) put([{ x: item.x + 1.2, y: 1.5 }, { x: item.x + 1.26, y: 1.54 }], { of: ['augmentationDot'], id: uid(), to: [headId(item)] }, 0.2);
      done.add(item);
      return;
    }
    const group = item.beam === undefined ? [item] : (truth.filter((o) => o.type === 'note' && o.beam === item.beam) as TNote[]);
    group.forEach((g) => done.add(g));
    const all = group.flatMap((g) => g.heads);
    const rule = all.reduce((a, b) => a + b, 0) / all.length >= 2;
    const up = p.way === 'rule' ? rule : p.way === 'up' ? true : r() < 0.5;
    const down = up ? 1 : -1;
    const right = (up ? 1 : -1) * (p.side === 'rule' ? 1 : p.side === 'other' ? -1 : r() < 0.5 ? 1 : -1);
    const long = h.stem + 0.5 * Math.max(0, Math.log2(Math.max(...group.map((g) => g.base))) - 3);
    const beamed = group.length > 1;
    const reach = up ? Math.min(...all) - long : Math.max(...all) + long;
    const slope = beamed ? between(r, -0.16, 0.16) : 0;
    const plan = group.map((g) => {
      const far = up ? Math.max(...g.heads) : Math.min(...g.heads);
      const near = up ? Math.min(...g.heads) : Math.max(...g.heads);
      const x = g.x + right * (0.55 * h.headSize + between(r, -0.1, 1) * p.gap);
      return { g, x, from: far + between(r, -0.35, 0.35), tip: beamed ? reach + slope * (x - group[0].x) : near - down * long };
    });
    for (const q of plan) q.g.heads.forEach((y, k) => { const open = q.g.base <= 2 || (q.g.base > 4 && !p.paints); put(head(q.g.x, y, open), { of: [headOf(q.g.base, open)], id: headId(q.g, k), to: [] }); });
    const tF = { of: ['flag8thUp'], to: headsOf(item) };
    const stem = (q: (typeof plan)[0]): Pt[] => (r() < 0.6 ? [off(h, q.x, q.from), off(h, q.x, q.tip)] : [off(h, q.x, q.tip), off(h, q.x, q.from)]);
    const first = plan[0];
    const last = plan[plan.length - 1];
    const bridge = beamed && p.bridge;
    for (const q of plan) if (q.g.base > 1 && !(bridge && (q === first || q === last))) put(stem(q), { of: ['stem'], id: uid(), to: headsOf(q.g) });
    if (!beamed) {
      for (let i = 0; i < Math.log2(item.base) - 2; i += 1) {
        const a = off(h, first.x, first.tip + down * i * 0.8);
        put(h.flag === 'straight' ? [a, off(h, first.x + 1, a.y + down * between(r, 0.5, 1.2))] : bend(a, { x: first.x + 0.2, y: a.y + down * 0.8 }, off(h, first.x + 0.9, a.y + down * 1.5)), { ...tF, id: uid() });
      }
    } else {
      const levels = group.map((g) => Math.log2(g.base) - 2);
      const at = (x: number, level: number): number => reach + slope * (x - group[0].x) + down * level * 0.8;
      if (bridge) put([off(h, first.x, first.from), off(h, first.x, at(first.x, 0), 0.5), off(h, last.x, at(last.x, 0), 0.5), off(h, last.x, last.from)], { of: ['beam', 'stem', 'stem'], id: uid(), to: headsOf(...group), ends: [headsOf(first.g), headsOf(last.g)] } as any);
      for (let level = bridge ? 1 : 0; level < Math.max(...levels); level += 1) {
        for (let i = 0; i < plan.length; i += 1) {
          if (levels[i] <= level) continue;
          let j = i;
          while (j + 1 < plan.length && levels[j + 1] > level) j += 1;
          let [a, b] = [plan[i].x, plan[j].x];
          const over = i === j ? 0.1 : between(r, -0.6, 1) * p.beam;
          if (i === j) [a, b] = i > 0 ? [plan[i].x - 1, plan[i].x] : [plan[i].x, plan[i].x + 1];
          put([off(h, a - over, at(a, level)), off(h, b + over, at(b, level))], { of: ['beam'], id: uid(), to: headsOf(...plan.slice(i, j + 1).map((q) => q.g)) });
          i = j;
        }
      }
    }
    for (const g of group) {
      g.heads.forEach((y, k) => {
        const acc = g.acc?.[k];
        if (acc && acc !== 'sharp2') accidental(h, acc, g.x - p.far + (right < 0 ? -0.35 : 0), y + between(r, -1, 1) * p.high).forEach((s, _i, all_: any) => put(s, (all_.tag ??= { of: [ACC[acc]], id: uid(), to: [headId(g, k)] })));
        if (g.dots) {
          const d = { x: g.x + Math.max(1.2, right > 0 ? 0.55 * h.headSize + 0.75 : 0), y: y + between(r, -0.5, 0.3) };
          put([d, { x: d.x + 0.08, y: d.y + 0.06 }], { of: ['augmentationDot'], id: uid(), to: [headId(g, k)] }, 0.2);
        }
      });
      const next = g.tie ? (truth.slice(index).find((o) => o.type === 'note' && o.x > g.x) as TNote | undefined) : undefined;
      if (next) {
        const [a, b] = [off(h, g.x + between(r, 0, 0.5), g.heads[0] + down * 0.7, 1.5), off(h, next.x - between(r, 0, 0.5), next.heads[0] + down * 0.7, 1.5)];
        put(bend(a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + down * between(r, 1, 2.6) }, b), { of: ['slur'], id: uid(), to: [headId(g), headId(next)] });
      }
    }
  });
  return out;
}

/** A slur: from an item of the music to another, over the ones between */
export interface TSlur {
  from: TNote;
  to: TNote;
}
export const scene = (seed: number): { truth: Truth[]; strokes: Pt[][]; slurs: TSlur[] } => {
  const p = person(seed);
  const r = rng(seed * 53 + 11);
  const truth = room(measure(seed));
  // Double sharps, drawn as an x, sometimes with dots round it
  const crosses: Pt[][] = [];
  const CT: Tag[] = [];
  const slurs: TSlur[] = [];
  const notes = truth.filter((t): t is TNote => t.type === 'note');
  const crossed = notes.filter((t) => t.acc?.[0] === 'sharp' && r() < 0.35);
  crossed.forEach((t) => (t.acc = undefined));
  const strokes = scrawl(p, truth);
  for (const t of crossed) {
    const [x, y, a, b] = [t.x - p.far, t.heads[0] + between(r, -1, 1) * p.high, between(r, 0.45, 0.85), between(r, 0.45, 0.95)];
    const cTag = { of: ['accidentalDoubleSharp'], id: uid(), to: [headId(t)] };
    CT.push(cTag, cTag);
    crosses.push(...[[off(p.h, x - a, y - b), off(p.h, x + a, y + b)], [off(p.h, x + a, y - b), off(p.h, x - a, y + b)]].map((q) => draw(p.h, q)));
    if (r() < 0.3) for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) CT.push(cTag), crosses.push(draw(p.h, [{ x: x + i * a, y: y + j * b }, { x: x + i * a + 0.06, y: y + j * b + 0.05 }], 0.2));
    t.acc = ['sharp2'];
  }
  if (r() < 0.5 && notes.length > 1) {
    const i = Math.floor(r() * (notes.length - 1));
    const j = Math.min(notes.length - 1, i + 1 + Math.floor(r() * 4));
    const [from, to] = [notes[i], notes[j]];
    const same = j === i + 1 && from.heads.some((y) => to.heads.includes(y));
    if (!same && !notes.slice(i, j).some((n) => n.tie)) {
      // Over what is there, or under it, from near a head (or on it) to near another
      const over = r() < 0.5 ? -1 : 1;
      const lie = strokes.flat().filter((q) => q.x > from.x - 0.8 && q.x < to.x + 0.8);
      const far = over < 0 ? Math.min(...lie.map((q) => q.y)) : Math.max(...lie.map((q) => q.y));
      const [a, b] = [from, to].map((n) => off(p.h, n.x + between(r, -0.4, 0.4), (over < 0 ? Math.min(...n.heads) : Math.max(...n.heads)) + over * between(r, 0.1, 1.2), 1.5));
      TAGS.push({ of: ['slur'], id: uid(), to: [headId(from, over < 0 ? 0 : from.heads.length - 1), headId(to, over < 0 ? 0 : to.heads.length - 1)] });
      strokes.push(draw(p.h, bend(a, { x: (a.x + b.x) / 2, y: far + over * between(r, 0.6, 2.4) }, b)));
      slurs.push({ from, to });
    }
  }
  TAGS.push(...CT);
  return { truth, strokes: [...strokes, ...crosses], slurs };
};
