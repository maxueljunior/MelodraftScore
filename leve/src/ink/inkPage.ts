// Many symbols close together, as in a full measure: every note, rest, accidental, dot, arc and ledger line that these strokes
// may be is a proposal with a cost, and what is read is the set of them that explains all of the ink for the least. So a stem
// is a stem because its head, its beam and what is beside it make sense too. No DOM and no score here.
// Adjusted with real pages (tests/ink/pages.ts); nothing of them is in it.
import { corners, near, shapeOf, splitAtStems, xAt, yAt, type Shape } from './inkShapes';
import { bow, headLook, humps, isArc, isDot, spans, squared, type HeadLook } from './inkLook';
import { hollow, singles, type Around, type Single, type SingleSign } from './inkSingle';

type Base = 1 | 2 | 4 | 8 | 16 | 32;
export type PageItem =
  | { kind: 'note'; base: Base; heads: number[]; x: number; up: boolean; beam?: number }
  | { kind: 'rest'; base: Base; x: number }
  | { kind: 'sign'; sign: SingleSign; x: number; x1: number; y: number }
  | { kind: 'dot' | 'arc' | 'ledger' | 'none' };
export interface PagePart {
  item: PageItem;
  /** The strokes it is made of (a stroke may be of two notes, when the pen was not lifted) */
  strokes: number[];
  cost: number;
  /** How much worse everything gets if it is not this, and what it is then */
  margin: number;
  or: PageItem | null;
}

const over = (v: number, max: number, per = 1): number => Math.max(0, v - max) / per;
const under = (v: number, min: number, per = 1): number => Math.max(0, min - v) / per;

type El = Shape & { id: number; of: Shape; look: HeadLook | null };
interface Hyp { els: number[]; mask: bigint; cost: number; item: PageItem; key: string }

/** What a stroke with no meaning costs */
const NONE = 1.7;

export function readPage(shapes: Shape[]): PagePart[] {
  const els: El[] = shapes
    .flatMap((of) => (of.straight > 0.95 ? [of] : splitAtStems(of, 1.15)).flatMap((p) => cut(p)).map((p) => ({ ...p, of })))
    .sort((a, b) => a.x0 - b.x0)
    .map((p, id) => ({ ...p, id, look: headLook(p) }));
  const elsOf = new Map<Shape, El[]>();
  for (const e of els) elsOf.set(e.of, [...(elsOf.get(e.of) ?? []), e]);
  const up = els.filter((e) => e.angle > 60 && e.straight > 0.86 && e.L > 0.95);
  const heads = els.filter((e) => e.look && e.look.cost < 1.15 && !up.includes(e));
  const headAt = (x: number, y: number, dir: number): boolean =>
    heads.some((h) => { const past = (h.cy - y) * dir; return past > -0.65 && past < 2.8 && Math.max(0, h.x0 - x, x - h.x1) < 1.08; });

  // Symbols alone: accidentals, rests, whole notes, and the notes whose heads are in pieces
  interface Alone { set: Shape[]; as: Single; x0: number; x1: number; level: number; before: boolean }
  const alone: Alone[] = [];
  const loose = shapes.filter((s) => s.h < 6 && s.w < 4.5);
  const seen = new Set<string>();
  const index = new Map(shapes.map((s, i) => [s, i]));
  const close = new Map(loose.map((s) => [s, loose.filter((o) => o !== s && o.x0 - s.x1 < 0.45 && s.x0 - o.x1 < 0.45 && near(o, s) < 0.45)]));
  const grow = (set: Shape[]): void => {
    const key = set.map((s) => index.get(s)!).sort((a, b) => a - b).join();
    if (seen.has(key) || seen.size > 3000) return;
    seen.add(key);
    single(set);
    if (set.length > 4) return;
    for (const s of new Set(set.flatMap((o) => close.get(o)!))) {
      if (set.includes(s)) continue;
      const all = [...set, s];
      const [w, h] = [Math.max(...all.map((o) => o.x1)) - Math.min(...all.map((o) => o.x0)), Math.max(...all.map((o) => o.y1)) - Math.min(...all.map((o) => o.y0))];
      if (w <= 3 && h <= 5.6) grow(all);
    }
  };
  const single = (set: Shape[]): void => {
    const b = { x0: Math.min(...set.map((s) => s.x0)), x1: Math.max(...set.map((s) => s.x1)), y0: Math.min(...set.map((s) => s.y0)), y1: Math.max(...set.map((s) => s.y1)) };
    const right = heads.filter((h) => !set.includes(h.of) && h.cx > b.x1 - 0.18 && h.x0 - b.x1 < 2.4 && h.cy > b.y0 - 0.5 && h.cy < b.y1 + 0.5);
    const around: Around = { before: right.length > 0, close: 0, after: false };
    const read = singles(set, around);
    if (b.y1 - b.y0 < 2.2 && b.y1 - b.y0 > 0.88 && b.x1 - b.x0 < 2.2) {
      // (small, it is told by what it would be as big as most people write it)
      const k = Math.min(2, 3.38 / (b.y1 - b.y0));
      const [cx, cy] = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
      const big = set.map((s) => shapeOf(s.stroke, s.pts.map((p) => ({ x: cx + (p.x - cx) * k, y: cy + (p.y - cy) * k }))));
      for (const s of singles(big, around)) {
        if (s.kind === 'sign') read.push({ ...s, cost: s.cost + 0.05, y: cy + (s.y - cy) / k });
        else if (s.kind === 'rest' && s.base > 2) read.push({ ...s, cost: s.cost + 0.068 });
      }
    }
    const before = right.some((h) => h.x0 - b.x1 < 1.4 && Math.abs(h.cy - (b.y0 + b.y1) / 2) < 0.7);
    for (const as of read) {
      if (!(as.cost <= 1.8) || as.kind === 'dot') continue;
      const level = as.kind !== 'sign' ? 0 : right.length ? Math.min(...right.map((h) => Math.abs(h.cy - as.y))) : 2;
      alone.push({ set, as, x0: b.x0, x1: b.x1, level, before });
    }
  };
  for (const s of loose) {
    if (!isDot(s)) grow([s]);
    // The two rests that are a box
    if (squared(s) && s.w > 1.3 * s.h && s.cy > 0.6 && s.cy < 2.4) {
      const base = s.cy < 1.5 ? 1 : 2;
      alone.push({ set: [s], as: { kind: 'rest', base, cost: over(Math.abs(s.cy - (base === 1 ? 1.26 : 1.74)), 0.35, 0.3) }, x0: s.x0, x1: s.x1, level: 0, before: false });
    }
  }
  // What is a sharp for sure is of no beam, and its lines up are no stems. (Two notes under two beams have their heads)
  const crossed = new Set<Shape>();
  for (const { set, as, level } of alone) {
    if (as.kind !== 'sign' || as.sign !== 'sharp' || as.cost > 0.35 || level > 1 || set.length < 3) continue;
    const ends = up.filter((u) => set.includes(u.of) && [u.y0, u.y1].some((y) => heads.some((h) => !set.includes(h.of) && Math.abs(h.cy - y) < 0.43 && Math.max(0, h.x0 - xAt(u, y), xAt(u, y) - h.x1) < 0.3)));
    if (ends.length < 2) set.forEach((o) => crossed.add(o));
  }

  // The beams: lines over the ends of two stems or more, with a head at the other end of them
  interface Beam { e: El; stems: { u: El; top: boolean }[]; g: number }
  const beams: Beam[] = [];
  type Under = { u: El; top: boolean; d: number; off: number; far: boolean };
  const like = els.filter((e) => e.straight >= 0.88 && e.angle <= 52 && e.w >= 0.8 && bow(e) <= 0.12 && !up.includes(e) && !crossed.has(e.of));
  const meet = new Map(like.map((e) => [e, up.flatMap((u): Under[] => {
    if (u === e || crossed.has(u.of)) return [];
    const x = xAt(u, e.cy);
    const y = yAt(e, x);
    const off = Math.max(0, e.x0 - x, x - e.x1);
    if (off > 1.22) return [];
    const [t, b] = [Math.abs(y - u.y0), Math.abs(y - u.y1)];
    const top = t < b;
    // (a second or a third beam is farther from the end)
    if ((Math.min(t, b) > Math.max(0.8, 0.5 * u.L) && y > u.y0 && y < u.y1) || y < u.y0 - 1.8 || y > u.y1 + 1.8) return [];
    const far = y < u.y0 - 0.9 || y > u.y1 + 0.9;
    return headAt(xAt(u, top ? u.y1 : u.y0), top ? u.y1 : u.y0, top ? 1 : -1) ? [{ u, top, d: Math.min(t, b), off, far }] : [];
  })]));
  for (const e of like) {
    const at = meet.get(e)!.filter((a) => a.off < 0.55 && !a.far);
    const free = (a: Under): boolean => !like.some((o) => o !== e && meet.get(o)!.some((b) => b.u === a.u && b.off < 0.55 && !b.far));
    // Stems that stop short of it, and one that stops short of the stem it goes to, which has no other
    if (at.length && e.w > 1.2) at.push(...meet.get(e)!.filter((a) => a.off < 0.55 && a.far && free(a) && at.every((o) => o.top === a.top)));
    for (const side of [-1, 1]) {
      const [next] = meet.get(e)!.filter((a) => a.off >= 0.55 && (a.u.cx - e.cx) * side > 0 && a.d < 1.2 && e.w > 1.2).sort((a, b) => a.off - b.off);
      if (next && free(next) && at.every((a) => a.top === next.top) && next.off < 0.5 * e.w) at.push(next);
    }
    // (some beams go between notes above and notes below)
    const tops = at.filter((a) => a.top).length;
    const mixed = tops > 0 && tops < at.length && at.every((a) => (a.top ? a.u.cy > yAt(e, a.u.cx) : a.u.cy < yAt(e, a.u.cx)) && a.d < 0.68);
    const stems = mixed ? at : at.filter((a) => a.top === tops * 2 >= at.length);
    if (stems.length < 2 || Math.max(...stems.map((s) => s.u.cx)) - Math.min(...stems.map((s) => s.u.cx)) < 0.7) continue;
    beams.push({ e, stems, g: beams.length });
  }
  // (the first one is at the ends; a second one alone is a line across)
  for (let i = beams.length - 1; i >= 0; i -= 1) {
    const b = beams[i];
    const first = b.stems.some(({ u, top }) => beams.some((o) => o.stems.some((s) => s.u === u) && Math.abs(yAt(o.e, u.cx) - (top ? u.y0 : u.y1)) < (o.stems.length > 2 ? 1.8 : 0.85)));
    if (!first) beams.splice(i, 1);
  }
  for (const b of beams) for (const o of beams) if (o.g !== b.g && o.stems.some((s) => b.stems.some((t) => t.u === s.u))) { const was = o.g; beams.forEach((q) => { if (q.g === was) q.g = b.g; }); }
  const beamed = new Map<El, { top: boolean; g: number }>();
  for (const b of beams) for (const s of b.stems) if (!beamed.has(s.u)) beamed.set(s.u, { top: s.top, g: b.g });
  const isBeam = new Set(beams.map((b) => b.e));

  const hyps: Hyp[] = [];
  const bit = (ids: number[]): bigint => ids.reduce((m, id) => m | (1n << BigInt(id)), 0n);
  const add = (of: El[], cost: number, item: PageItem): void => {
    const ids = [...new Set(of.map((e) => e.id))].filter((id) => !isBeam.has(els[id]));
    if (!ids.length || !(cost <= 3)) return;
    hyps.push({ els: ids, mask: bit(ids), cost, item, key: keyOf(item) });
  };

  // Ledger lines: flat, out of the staff, with a head on them or past them
  const ledgers = new Map<number, number>();
  for (const e of els) {
    const off = e.cy < 2 ? -e.cy : e.cy - 4;
    if (isBeam.has(e) || off < 0.35 || e.straight < 0.9 || e.angle > 24 || e.w < 0.6 || e.w > 3.4) continue;
    const by = heads.some((h) => h !== e && Math.min(h.x1, e.x1) - Math.max(h.x0, e.x0) > 0.15 * Math.min(h.w, e.w) && (e.cy < 2 ? h.cy < e.cy + 0.45 : h.cy > e.cy - 0.45) && (h.straight < 0.86 || h.angle > e.angle + 7 || h.w < 0.75 * e.w));
    ledgers.set(e.id, (by ? 0.08 : 0.8) + over(Math.abs(e.cy - Math.round(e.cy)), 0.3, 0.6) + over(e.angle, 14, 25));
  }
  const lined = (e: El): boolean => (ledgers.get(e.id) ?? 9) < 0.5;

  /** A round head at this end of a stem: it is its head, whatever else could be */
  const rounded = (x: number, y: number, set: (e: El) => boolean): boolean =>
    heads.some((h) => h.look!.cost < 0.45 && h.rounds > 0.95 && !isDot(h) && !lined(h) && !set(h) && Math.abs(h.cy - y) < 1.42 && Math.max(0, h.x0 - x, x - h.x1) < 0.68);

  /** What is drawn over a head, to paint it or to close it */
  const riders = new Map(heads.map((h) => [h, els.filter((e) => {
    if (e === h || isBeam.has(e) || lined(e) || up.includes(e) || e.w > 1.9 || e.h > 1.6 || e.w * e.h > h.w * h.h * 1.2 || (e.of === h.of)) return false;
    const [w, t] = [Math.min(h.x1, e.x1) - Math.max(h.x0, e.x0), Math.min(h.y1, e.y1) - Math.max(h.y0, e.y0)];
    return w > 0.55 * e.w - 0.05 && t > 0.55 * e.h - 0.05 && w > 0 && t > 0;
  })]));

  // Notes, stem by stem
  for (const u of up) {
    const group = beamed.get(u);
    const twin = up.some((o) => o !== u && !beamed.has(o) && Math.abs(o.cx - u.cx) < 0.95 && Math.min(o.y1, u.y1) - Math.max(o.y0, u.y0) > 0.5 * Math.min(o.L, u.L));
    for (const way of [true, false]) {
      // (what leans is more likely the tail of a rest)
      let cost = 0.12 + over(78 - u.angle, 0, 10) + over(bow(u), 0.086, 0.2) + under(u.L, group ? 1 : 1.7, 1.2) + over(u.L, 7, 1.5) + (twin && !group ? 0.68 : 0);
      if (group && group.top !== way) cost += 1.5;
      const [end, tip] = way ? [u.y1, u.y0] : [u.y0, u.y1];
      if (rounded(xAt(u, tip), tip, () => false) && !rounded(xAt(u, end), end, () => false)) cost += 0.6;
      const inward = (y: number): number => (way ? end - y : y - end);
      const mine = heads.flatMap((h) => {
        if (h === u || isBeam.has(h)) return [];
        const x = xAt(u, h.cy);
        const gap = Math.max(0, h.x0 - x, x - h.x1);
        const inn = inward(h.cy);
        if (gap > 0.95 || inn < -5.67 || inn > Math.max(0.9, u.L - 0.9)) return [];
        const side = way ? h.cx - x : x - h.cx;
        const c = h.look!.cost + over(gap, 0.3, 0.8) + over(-inn, 0.45, 1.7) + (side > 0.12 ? (heads.some((o) => o !== h && o.of !== h.of && o.x0 > h.x1 - 0.2 && o.x0 - h.x1 < 1.8 && Math.abs(o.cy - h.cy) < 0.65) ? (group ? 0.9 : 1.1) : 0.3) : 0) + (isDot(h) ? 0.6 : 0) + (lined(h) ? 1.28 : 0) + (group ? (h.straight > 0.9 && h.angle < 30 && inn > 0.4 * u.L ? 0.4 : 0) : over(inn, Math.max(0.43, u.L - 2)));
        return c - over(-inn, 0.32, 1.7) < 1.2 ? [{ h, inn, c }] : [];
      }).sort((a, b) => a.inn - b.inn);
      if (!mine.length) continue;
      // What is at the other end: beams, short ones, or flags
      let levels = 0;
      const ends: { e: El; c: number; d: number }[] = [];
      if (group) {
        for (const b of beams) if (b.g === group.g) {
          const x = xAt(u, b.e.cy);
          if ((x > b.e.x0 - 0.45 && x < b.e.x1 + 0.45) || b.stems.some((s) => s.u === u)) levels += 1;
        }
        for (const e of els) {
          if (e === u || isBeam.has(e) || up.includes(e) || e.straight < 0.8 || e.angle > 50 || e.w < 0.3 || e.w > 2.4) continue;
          const x = xAt(u, e.cy);
          const y = yAt(e, x);
          const d = Math.abs(y - tip);
          const gap = Math.max(0, e.x0 - x, x - e.x1);
          if (gap > 0.7 || d > Math.max(1.3, 0.45 * u.L) || (way ? y < tip - 0.4 : y > tip + 0.4) || d < 0.058) continue;
          ends.push({ e, c: 0.1 + gap + over(gap, 0.4, 1) + over(e.angle, 32, 20) + over(d, 0.5 * u.L, 0.8), d });
        }
      } else {
        for (const e of els) {
          if (e === u || up.includes(e) || isBeam.has(e) || e.L < 0.4 || e.L > 4.6 || e.w < 0.18) continue;
          const [a, b] = [e.pts[0], e.pts[e.pts.length - 1]];
          const [root, free] = Math.abs(a.x - xAt(u, a.y)) <= Math.abs(b.x - xAt(u, b.y)) ? [a, b] : [b, a];
          const x = xAt(u, root.y);
          const d = way ? root.y - tip : tip - root.y;
          if (Math.abs(root.x - x) > 0.7 || d < -0.7 || d > 0.72 * u.L) continue;
          const back = way ? free.y - root.y : root.y - free.y;
          const c = 0.02 + over(Math.abs(root.x - x), 0.25, 0.5) + under(e.x1 - x, 0.4, 0.3) + over(x - e.x0, 0.35, 0.4) + under(back, -0.1, 0.5) + over(d, 0.55 * u.L, 0.6) + (e.look && e.rounds > 0.95 && e.gap < 0.4 ? 0.8 : 0) + over(e.h, u.L * 0.95, 0.5);
          if (c < 1.6) ends.push({ e, c, d });
        }
      }
      ends.sort((a, b) => a.d - b.d);
      const g = beamed.get(u)?.g;
      for (let from = 0; from < Math.min(3, mine.length); from += 1) {
        for (let n = 1; n <= Math.min(5, mine.length - from); n += 1) for (let skip = 0; skip < (n > 2 && n < 5 ? n - 1 : 1); skip += 1) {
          // (what is between two heads may be of something else)
          const set = mine.slice(from, from + n).filter((_h, i) => !skip || i !== skip);
          const ys = set.map((s) => s.h.cy);
          if (n > 1 && Math.min(...ys.slice(1).map((y, i) => Math.abs(y - ys[i]))) < 0.38) continue;
          if (set.some((s) => set.some((o) => riders.get(o.h)!.includes(s.h)))) continue;
          const open = set.reduce((t, s) => t + (riders.get(s.h)!.length ? hollow([s.h, ...riders.get(s.h)!]) : s.h.look!.open), 0) / set.length;
          for (let k = 0; k <= Math.min(3, ends.length); k += 1) {
            const f = ends.slice(0, k);
            if (f.some((q) => set.some((s) => s.h === q.e || riders.get(s.h)!.includes(q.e)))) continue;
            const count = levels + k;
            if (count > 3) continue;
            // (its first head is at the end of the stem, or past it, and the others one after another)
            const past = set.map((s) => -s.inn).filter((v) => v > 0.45);
            const far = over(-set[set.length - 1].inn, 2.1, 0.4) + past.slice(1).reduce((t, v, i) => t + 0.05 + over(past[i] - v, 1.7, 1.2), 0);
            let c = cost + set.reduce((t, s) => t + s.c - over(-s.inn, 1.11, 1.7), 0) + over(-set[set.length - 1].inn, 0.45, 2.6) + far + over(set[0].inn, 0.5, 0.6) + f.reduce((t, q) => t + q.c, 0) + (k && !group ? over(f[0].d, 0.5, 1) : 0) + 0.04 * (set.length - 1);
            // (one symbol in one stroke is told as a whole)
            if (f.every((q) => q.e.of === u.of) && set.every((q) => q.h.of === u.of) && !group) c += 0.27;
            const els_ = [u, ...set.map((s) => s.h), ...set.flatMap((s) => riders.get(s.h)!), ...f.map((q) => q.e)];
            const at = { kind: 'note' as const, heads: [...ys].sort((a, b) => a - b), x: set.reduce((t, s) => t + s.h.cx, 0) / set.length, up: way, ...(g !== undefined ? { beam: g } : {}) };
            if (count) add(els_, c + 0.1 * open, { ...at, base: (4 * 2 ** count) as Base });
            else for (const base of [2, 4] as const) add(els_, c + 1.1 * over(base === 2 ? 1 - open : open, 0.3), { ...at, base });
          }
        }
      }
    }
  }

  for (const { set, as, x0, x1, level, before } of alone) {
    const of = set.flatMap((s) => elsOf.get(s)!);
    if (of.some((e) => isBeam.has(e))) continue;
    // (a line that stops short of the beam over it is no stem of it)
    const hangs = Math.max(0, ...of.map((e) => {
      const at = beamed.get(e);
      if (!at) return 0;
      const gap = Math.min(...beams.filter((b) => b.stems.some((s) => s.u === e)).map((b) => Math.abs(yAt(b.e, e.cx) - (at.top ? e.y0 : e.y1))));
      return Math.max(0.15, Math.min(1, 1 - (gap - 0.35) / 0.6));
    }));
    // (nothing is written against a stem at its right but its flags)
    const leans = as.kind === 'sign' && up.some((u) => !of.includes(u) && !crossed.has(u.of) && u.L > 1.7 && of.every((e) => e.cx > xAt(u, e.cy)) && of.some((e) => e.x0 - xAt(u, e.cy) < 0.4 && e.cy > u.y0 - 0.2 && e.cy < u.y1 + 0.2 && near(e, u) < 0.3));
    if (as.kind === 'sign') add(of, as.cost + 0.05 + (leans ? 0.5 : 0) + over(level, 0.6, 0.9) + (before ? 0 : 0.25) + 0.8 * hangs, { kind: 'sign', sign: as.sign, x: (x0 + x1) / 2, x1, y: as.y });
    else if (as.kind === 'rest') add(of, as.cost + 0.2 + 2 * hangs + (before ? 0.36 : 0), { kind: 'rest', base: as.base, x: (x0 + x1) / 2 });
    else if (as.kind === 'note') {
      // (a stem with its head left out, or the head without the stem)
      const lost = as.base === 1
        ? up.some((u) => !of.includes(u) && !crossed.has(u.of) && [u.y0, u.y1].some((y) => Math.max(0, x0 - xAt(u, y), xAt(u, y) - x1) < 0.5 && Math.abs(y - as.y) < 2.71))
        : of.some((u) => up.includes(u) && rounded(xAt(u, as.up ? u.y0 : u.y1), as.up ? u.y0 : u.y1, (h) => Math.abs(h.cy - as.y) < 0.6));
      add(of, as.cost + (lost ? 1 : 0) + (as.base > 1 ? 0.3 : 0.2) + 3 * hangs + (before ? 0.5 : 0) + 0.5 * of.filter((e) => lined(e) || isDot(e)).length + 0.1 * Math.max(0, set.length - 2), { kind: 'note', base: as.base, heads: [as.y], x: as.x, up: as.up });
    }
  }

  for (const e of els) {
    if (isBeam.has(e)) continue;
    const whole = elsOf.get(e.of)!.length === 1;
    add([e], !whole && e.L < 0.5 ? 0.25 : e.L < 0.4 ? 0.5 : Math.min(2.9, NONE + over(e.L, 2, 3)), { kind: 'none' });
    if (isDot(e) && whole) {
      const by = heads.some((h) => h !== e && !isDot(h) && !lined(h) && e.cx - h.cx > 0.4 && e.cx - h.cx < 1.73 && Math.abs(h.cy - e.cy) < 0.85);
      const rest = shapes.some((s) => s !== e.of && s.h > 1 && e.cx - s.x1 > 0 && e.cx - s.x1 < 1.4 && e.cy > s.y0 - 0.3 && e.cy < s.y1 + 0.3);
      add([e], by ? 0.3 : rest ? 0.3 : 0.9, { kind: 'dot' });
    }
    const line = ledgers.get(e.id);
    if (line !== undefined) add([e], line, { kind: 'ledger' });
  }
  const ends = heads.filter((h) => !isDot(h) && h.look!.cost < 0.7);
  for (const a of shapes) {
    const of = elsOf.get(a)!;
    if (a.w < 1.1 || a.angle > 68 || a.rounds > 1.15 || of.some((e) => isBeam.has(e))) continue;
    if (isArc(a) || spans(a, ends)) add(of, 0.12 + 0.1 * (of.length - 1), { kind: 'arc' });
    else if (bow(a) > 0.06 && bow(a) < 1.5 && a.h < 6 && humps(a) < 2) add(of, 0.45 + under(bow(a), 0.13, 0.1) + 0.2 * (of.length - 1), { kind: 'arc' });
  }

  // The set of them that explains everything for the least
  const all = els.filter((e) => !isBeam.has(e));
  if (!all.length) return [];
  const byFirst = new Map<number, Hyp[]>();
  const best = new Map<string, Hyp>();
  for (const h of hyps) {
    const key = `${h.mask}${h.key}`;
    if (!best.has(key) || best.get(key)!.cost > h.cost) best.set(key, h);
  }
  for (const h of best.values()) for (const id of h.els) byFirst.set(id, [...(byFirst.get(id) ?? []), h]);
  for (const list of byFirst.values()) list.sort((a, b) => a.cost / a.els.length - b.cost / b.els.length);
  interface State { mask: bigint; cost: number; last: Hyp | null; from: State | null }
  const search = (from: State, of: El[], width: number, ban?: (h: Hyp) => boolean): State => {
    // (each step explains the first stroke that is not yet)
    let live = new Map<bigint, State>([[from.mask, from]]);
    for (const e of of) {
      const next = new Map<bigint, State>();
      const b = 1n << BigInt(e.id);
      const put = (s: State): void => {
        const was = next.get(s.mask);
        if (!was || was.cost > s.cost) next.set(s.mask, s);
      };
      for (const s of live.values()) {
        if (s.mask & b) { put(s); continue; }
        for (const h of byFirst.get(e.id) ?? []) if (!(h.mask & s.mask) && !ban?.(h)) put({ mask: s.mask | h.mask, cost: s.cost + h.cost, last: h, from: s });
      }
      live = next.size > width ? new Map([...next].sort((p, q) => score(p[1]) - score(q[1])).slice(0, width)) : next;
    }
    return [...live.values()].reduce((a, s) => (s.cost < a.cost ? s : a));
  };
  // (what explains more strokes is ahead of what explains fewer)
  const count = (m: bigint): number => { let n = 0; for (let k = m; k; k &= k - 1n) n += 1; return n; };
  const score = (s: State): number => s.cost - 0.22 * count(s.mask);
  const start: State = { mask: 0n, cost: 0, last: null, from: null };
  const chosen = (s: State): Hyp[] => { const out: Hyp[] = []; for (let t: State | null = s; t?.last; t = t.from) out.unshift(t.last); return out; };
  const islands = split(all, [...best.values()]);
  const out: PagePart[] = [];
  for (const of of islands) {
    const win = search(start, of, 60);
    const hyps_ = chosen(win);
    for (const h of hyps_) {
      let [margin, or]: [number, PageItem | null] = [9, null];
      if (h.item.kind === 'note' || h.item.kind === 'rest' || h.item.kind === 'sign') {
        // What it is if it is not this: the same strokes and the ones beside them, once more
        const other = search(start, of, 16, (o) => o.key === h.key && (o.mask & h.mask) !== 0n);
        margin = other.cost - win.cost;
        or = chosen(other).filter((o) => o.mask & h.mask).sort((a, b) => count(b.mask & h.mask) - count(a.mask & h.mask))[0]?.item ?? null;
      }
      out.push({ item: h.item, strokes: [...new Set(h.els.map((id) => els[id].stroke))], cost: h.cost, margin, or });
    }
  }
  // (each beam goes with its notes)
  for (const p of out) if (p.item.kind === 'note' && p.item.beam !== undefined) {
    const { beam } = p.item;
    p.strokes = [...new Set([...p.strokes, ...beams.filter((b) => b.g === beam).map((b) => b.e.stroke)])];
  }
  return out;

  /** The strokes that no proposal joins are read apart */
  function split(of: El[], from: Hyp[]): El[][] {
    const root = new Map(of.map((e) => [e.id, e.id]));
    const top = (i: number): number => { while (root.get(i) !== i) i = root.get(i)!; return i; };
    for (const h of from) for (const id of h.els) root.set(top(id), top(h.els[0]));
    const sets = new Map<number, El[]>();
    for (const e of of) sets.set(top(e.id), [...(sets.get(top(e.id)) ?? []), e]);
    return [...sets.values()];
  }
}
function keyOf(i: PageItem): string {
  if (i.kind === 'note') return `n${i.base}[${i.heads.map((y) => Math.round(y * 2)).join()}]`;
  if (i.kind === 'rest') return `r${i.base}`;
  return i.kind === 'sign' ? i.sign : i.kind;
}
/** A beam and what is drawn with it without lifting the pen: apart at the corners */
function cut(p: Shape): Shape[] {
  if (p.w < 1.6 || p.straight > 0.9 || p.L > 3 * Math.max(p.w, p.h) || p.rounds > 0.95) return [p];
  const at = corners(p.pts, 0.3);
  if (at.length < 3 || at.length > 5) return [p];
  const parts = at.slice(1).map((to, i) => shapeOf(p.stroke, p.pts.slice(at[i], to + 1))).filter((q) => q.L > 0.35);
  return parts.length > 1 && parts.some((q) => q.straight > 0.95 && q.w > 1.4 && q.angle < 45) && !isArc(p) ? parts : [p];
}
