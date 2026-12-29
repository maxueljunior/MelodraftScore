// Measures put together with symbols that real people drew on a screen (HOMUS): notes with their stems and flags, rests, signs, dots
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { headLook } from '../../../leve/src/ink/inkLook';
import { resample, shapeOf, xAt, type Pt, type Shape } from '../../../leve/src/ink/inkShapes';
import { pts24, split, type Out } from './label';
import { rng, between, one } from '../hands';
const [folder, out, half, many, seed0] = process.argv.slice(2);
const teach = process.argv.includes('--teach');
const mine = (w: number): boolean => (half === 'odd' ? w % 2 === 1 : half === 'final' ? w % 2 === 0 : half === 'dev' ? w % 10 === 1 : w % 2 === 1 && w % 10 !== 1);
const NOTE: Record<string, number> = { 'Whole-Note': 1, 'Half-Note': 2, 'Quarter-Note': 4, 'Eighth-Note': 8, 'Sixteenth-Note': 16, 'Thirty-Two-Note': 32 };
const REST: Record<string, [number, string]> = { 'Quarter-Rest': [4, 'restQuarter'], 'Eighth-Rest': [8, 'rest8th'], 'Sixteenth-Rest': [16, 'rest16th'], 'Thirty-Two-Rest': [32, 'rest32nd'] };
const SIGN: Record<string, [string, string]> = { Sharp: ['sharp', 'accidentalSharp'], Flat: ['flat', 'accidentalFlat'], Natural: ['natural', 'accidentalNatural'], 'Double-Sharp': ['sharp2', 'accidentalDoubleSharp'] };
const TALL: Record<string, number> = { 'Barline': 4, 'Quarter-Note': 3.2, 'Half-Note': 3.2, 'Eighth-Note': 3.4, 'G-Clef': 7.4, '4-4-Time': 4, '3-4-Time': 4, '2-4-Time': 4, 'F-Clef': 3.6, 'C-Clef': 4.3 };
interface S { name: string; strokes: Pt[][] }
const box = (s: Pt[][]): number[] => { const p = s.flat(); return [Math.min(...p.map((q) => q.x)), Math.min(...p.map((q) => q.y)), Math.max(...p.map((q) => q.x)), Math.max(...p.map((q) => q.y))]; };
const mid = (v: number[]): number => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
interface Part { of: string; sym: number; pts: Pt[] }
interface Sym { name: string; strokes: Pt[][]; parts: Part[] | null; heads?: Pt; links: number[][] }
const people = new Map<number, Map<string, Sym[]>>();
let [told, not] = [0, 0];
for (const who of readdirSync(folder).map(Number).filter((w) => w && mine(w)).sort((a, b) => a - b)) {
  const raw: S[] = readdirSync(join(folder, `${who}`)).sort().map((f) => { const [name, ...l] = readFileSync(join(folder, `${who}`, f), 'utf8').split('\n').map((x) => x.trim()).filter(Boolean); return { name, strokes: l.map((x) => x.split(';').filter(Boolean).map((p) => { const [a, b] = p.split(',').map(Number); return { x: a, y: b }; })).filter((s) => s.length) }; }).filter((s) => s.strokes.length);
  const space = mid(Object.keys(TALL).flatMap((n) => { const v = raw.filter((s) => s.name === n).map((s) => { const b = box(s.strokes); return (b[3] - b[1]) / TALL[n]; }); return v.length ? [mid(v)] : []; }));
  const by = new Map<string, Sym[]>();
  for (const s of raw) {
    if (!(s.name in NOTE || s.name in REST || s.name in SIGN || s.name === 'Dot' || s.name === 'Whole-Half-Rest')) continue;
    const b = box(s.strokes);
    const strokes = s.strokes.map((q) => q.map((p) => ({ x: (p.x - b[0]) / space, y: (p.y - (b[1] + b[3]) / 2) / space })));
    const parts = strokes.flatMap((q, i) => { const c = split(i, q); return c.one ? [{ q, i, shape: c.parts[0] }] : c.parts.map((p) => ({ q: p.pts, i, shape: p })); });
    const sym: Sym = { name: s.name, strokes, parts: null, links: [] };
    if (!(s.name in NOTE)) sym.parts = parts.map((p) => ({ of: REST[s.name]?.[1] ?? SIGN[s.name]?.[1] ?? (s.name === 'Dot' ? 'augmentationDot' : 'restWhole'), sym: 0, pts: p.q }));
    else if (s.name === 'Whole-Note') sym.parts = parts.map((p) => ({ of: 'noteheadWhole', sym: 0, pts: p.q }));
    else {
      const base = NOTE[s.name];
      const n = Math.max(0, Math.log2(base) - 2);
      // By the strokes as they were drawn, when there are as many as the note has parts; else by what they were split in
      type Unit = { shape: Shape; own: typeof parts };
      const whole = strokes.map((_q, i): Unit => { const own = parts.filter((p) => p.i === i); return { own, shape: own.length === 1 ? own[0].shape : shapeOf(i, resample(strokes[i])) }; });
      for (const units of [whole, parts.map((p): Unit => ({ own: [p], shape: p.shape }))]) {
        const stem = [...units].sort((x, y) => y.shape.h - x.shape.h)[0];
        const rest = units.filter((p) => p !== stem);
        if (rest.length < 1 + n || rest.length > 2 + n || stem.shape.angle < 48 || stem.shape.straight < 0.7 || stem.shape.h < 1.3) continue;
        const c = stem.shape;
        const [top, bottom] = [c.y0, c.y1];
        // Which one is the head: round, at an end of the stem or past it, with every flag nearer the other end
        const ways = rest.flatMap((p) => [true, false].map((low) => {
          const with_ = rest.filter((q) => q === p || (rest.length > 1 + n && Math.abs(q.shape.cx - p.shape.cx) < 0.45 && Math.abs(q.shape.cy - p.shape.cy) < 0.4));
          const flags_ = rest.filter((q) => !with_.includes(q));
          const [end, tip] = low ? [bottom, top] : [top, bottom];
          const far = (y: number): number => Math.abs(y - end) / c.h;
          // (a flag starts on the stem: the end of it that is nearer the stem is its root)
          const root = (q: Unit): number => { const e = [q.shape.pts[0], q.shape.pts[q.shape.pts.length - 1]].sort((u, v) => Math.abs(u.x - xAt(c, u.y)) - Math.abs(v.x - xAt(c, v.y))); return Math.abs(e[0].y - tip) / c.h; };
          const look = Math.min(headLook(p.shape)?.cost ?? 2, Math.max(p.shape.w, p.shape.h) < 0.9 && p.shape.L > 1.5 * Math.max(p.shape.w, p.shape.h) ? 0.35 : 2, Math.max(p.shape.w, p.shape.h) < 0.8 ? 0.8 : 2)
            // (flags go to the right: what is at the right of a stem's foot is one of them, and no head)
            + (n && low && p.shape.cx > xAt(c, p.shape.cy) + 0.15 && p.shape.x0 > xAt(c, p.shape.cy) - 0.25 ? 1.2 : 0);
          const cost = look + 2.5 * far(p.shape.cy) + 0.7 * (with_.length - 1) + flags_.reduce((t, q) => t + Math.max(0, root(q) - 0.25 - 0.17 * n) * 3, 0) + Math.max(0, p.shape.h - 1.5) + (flags_.some((q) => Math.abs(q.shape.cy - end) < Math.abs(p.shape.cy - end) - 0.1) ? 2 : 0);
          return { h: with_, f: flags_, cost };
        })).filter((w) => w.f.length === n).sort((x, y) => x.cost - y.cost);
        const next = ways.find((w) => !w.h.some((q) => ways[0].h.includes(q)));
        if (!ways.length || ways[0].cost > 1.6 || (next && next.cost - ways[0].cost < 0.35)) continue;
        const pick = [ways[0].h, ways[0].f];
        const open = base === 2 || Math.max(...pick[0].map((p) => headLook(p.shape)?.open ?? 0)) > 0.6;
        const of = (us: Unit[], name: string, sym0: number): Part[] => us.flatMap((q) => q.own.map((p) => ({ of: name, sym: sym0, pts: p.q })));
        sym.parts = [...of(pick[0], open ? 'noteheadHalf' : 'noteheadFull', 0), ...of([stem], 'stem', 1), ...pick[1].flatMap((p, i) => of([p], 'flag8thUp', 2 + i))];
        sym.links = [[0, 1], ...pick[1].map((_p, i) => [0, 2 + i])];
        const hb = box(pick[0].flatMap((p) => p.own.map((q) => q.q)));
        sym.heads = { x: (hb[0] + hb[2]) / 2, y: (hb[1] + hb[3]) / 2 };
        break;
      }
    }
    if (s.name === 'Whole-Note') sym.heads = { x: (b[2] - b[0]) / 2 / space, y: 0 };
    sym.parts ? (told += 1) : (not += 1);
    by.set(s.name, [...(by.get(s.name) ?? []), sym]);
  }
  people.set(who, by);
}
if (process.argv.includes('--pens')) {
  // Heads, signs and rests, by person, for the training to draw with
  const pens: Record<string, Record<string, number[][][][]>> = {};
  for (const [who, by] of people) for (const list of by.values()) for (const s of list) {
    const mine_ = (s.parts ?? []).filter((q) => q.sym === 0);
    if (!mine_.length) continue;
    const of = mine_[0].of;
    ((pens[of] ??= {})[who] ??= []).push(mine_.map((q) => pts24(q.pts)));
  }
  writeFileSync(out, JSON.stringify(pens));
  console.log(Object.entries(pens).map(([k, v]) => `${k} ${Object.keys(v).length} people ${Object.values(v).flat().length}`).join('; '));
  process.exit(0);
}
if (process.argv.includes('--sheet')) {
  // To look at the labels: head red, stem black, flags blue
  const c: Record<string, string> = { noteheadFull: 'red', noteheadHalf: 'orange', stem: 'black', flag8thUp: 'blue' };
  const list = [...people.values()].flatMap((by) => Object.keys(NOTE).slice(1).flatMap((k) => by.get(k) ?? [])).filter((s) => s.parts && s.name !== 'Half-Note' && s.name !== 'Quarter-Note').filter((_s, i) => i % 7 === 0).slice(0, 240);
  writeFileSync(out, `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="700">${list.map((s, i) => `<g transform="translate(${(i % 24) * 50 + 8},${Math.floor(i / 24) * 70 + 35}) scale(12)">${s.parts!.map((p) => `<polyline fill="none" stroke="${c[p.of]}" stroke-width="0.12" points="${p.pts.map((q) => `${q.x},${q.y}`).join(' ')}"/>`).join('')}</g>`).join('')}</svg>`);
}
console.log(half, people.size, 'people,', told, 'told part by part,', not, 'not');
const all = Array.from({ length: Number(many) }, (_v, n) => {
  const r = rng(Number(seed0) * 7919 + n * 131);
  for (let i = 0; i < 5; i += 1) r();
  const who = one(r, [...people.keys()]);
  const by = people.get(who)!;
  let x = between(r, 0.3, 1.5);
  const strokes: { of: string; id: number; box: number[]; pts: number[][] }[] = [];
  const parts: Out[] = [];
  const links: number[][] = [];
  const truth: any[] = [];
  let id = 1;
  const put = (s: Sym, dx: number, dy: number): number => {
    // (the number after the last one given: with the last one itself, a sign after a beam was taught as a beam)
    const from = (id += 1);
    id += 10;
    const move = (p: Pt[]): Pt[] => p.map((q) => ({ x: q.x + dx, y: q.y + dy }));
    for (const q of s.strokes) strokes.push({ of: '?', id: strokes.length, box: [0, 0, 1, 1], pts: move(q).map((p) => [p.x, p.y]) });
    for (const p of s.parts ?? s.strokes.flatMap((q, i) => split(i, q).parts.map((c): Part => ({ of: '?', sym: 9, pts: c.pts })))) { const q = pts24(move(p.pts)); parts.push({ of: p.of, id: from + p.sym, box: [Math.min(...q.map((a) => a[0])), Math.min(...q.map((a) => a[1])), Math.max(...q.map((a) => a[0])), Math.max(...q.map((a) => a[1]))], pts: q }); }
    s.links.forEach(([a, b]) => links.push([from + a, from + b]));
    return from;
  };
  const arcs: { kind: string; from: number; to: number }[] = [];
  const ledgers = r() < 0.7;
  /** The strokes of this person's stems and lines, to draw stems, beams and ledger lines with */
  const lines = [...(by.get('Quarter-Note') ?? []), ...(by.get('Half-Note') ?? []), ...(by.get('Eighth-Note') ?? [])].flatMap((q) => { const st = (q.parts ?? []).filter((p) => p.of === 'stem'); return st.length === 1 ? [st[0].pts] : []; });
  const headsOf_ = (open: boolean): Pt[][][] => (open ? (by.get('Half-Note') ?? []) : [...(by.get('Quarter-Note') ?? []), ...(by.get('Eighth-Note') ?? []), ...(by.get('Sixteenth-Note') ?? [])]).flatMap((q) => { const h = (q.parts ?? []).filter((p) => p.sym === 0); return h.length && (open || h[0].of === 'noteheadFull') ? [h.map((p) => p.pts)] : []; });
  /** One of those lines from here to there: turned and stretched, with the shake it had */
  const line = (a: Pt, b: Pt): Pt[] => {
    let l = one(r, lines);
    if ((l[l.length - 1].y - l[0].y) * (b.y - a.y || 1) < 0 && r() < 0.8) l = [...l].reverse();
    const [p, q] = [l[0], l[l.length - 1]];
    const d = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const k = Math.hypot(b.x - a.x, b.y - a.y) / d;
    const [ux, uy] = [(q.x - p.x) / d, (q.y - p.y) / d];
    const [vx, vy] = [(b.x - a.x) / (k * d), (b.y - a.y) / (k * d)];
    const side = Math.min(1.3, k);
    return l.map((t) => { const [s_, n_] = [(t.x - p.x) * ux + (t.y - p.y) * uy, (t.x - p.x) * -uy + (t.y - p.y) * ux]; return { x: a.x + s_ * k * vx - n_ * side * vy, y: a.y + s_ * k * vy + n_ * side * vx }; });
  };
  const add = (of: string, sym: number, pts: Pt[]): void => {
    strokes.push({ of: '?', id: strokes.length, box: [0, 0, 1, 1], pts: pts.map((p) => [p.x, p.y]) });
    const c = split(0, pts);
    for (const q_ of c.one ? [pts] : c.parts.map((g) => g.pts)) { const q = pts24(q_); parts.push({ of, id: sym, box: [Math.min(...q.map((a) => a[0])), Math.min(...q.map((a) => a[1])), Math.max(...q.map((a) => a[0])), Math.max(...q.map((a) => a[1]))], pts: q }); }
  };
  const miss = between(r, 0.02, 0.2);
  const near_ = (px: number, py: number): Pt => ({ x: px + between(r, -1, 1) * miss, y: py + between(r, -1, 1) * miss });
  /** Notes under a beam, or a chord, with this person's heads and lines */
  const built = (bases: number[], tall: number): void => {
    const open = bases[0] === 2;
    const pens = headsOf_(open);
    const up = r() < 0.5;
    const step = between(r, 1.5, 2.8);
    const mid = Math.round(between(r, up ? 2 : -2, up ? 10 : 6)) / 2;
    const way = up ? 1 : -1;
    const notes = bases.map((base, i) => { const y = mid + Math.round(between(r, -3, 3)) / 2; const hs = [y]; for (let k = 1; k < tall; k += 1) if (k === 1 && bases.length === 1 || r() < 0.4) hs.push(hs[hs.length - 1] - way * one(r, [1, 1, 1.5, 2])); return { base, x: x + 0.6 + i * step, hs: hs.sort((a, b) => a - b), ids: hs.map(() => (id += 1)) }; });
    const all_ = notes.flatMap((n_) => n_.hs);
    const reach = up ? Math.min(...all_) - between(r, 2, 3.6) : Math.max(...all_) + between(r, 2, 3.6);
    const slope = bases.length > 1 ? between(r, -0.14, 0.14) : 0;
    const sideway = r() < 0.8 ? 1 : -1;
    const tips: Pt[] = [];
    notes.forEach((n_) => {
      let right = 0.45;
      n_.hs.forEach((y, k) => {
        const h = one(r, pens);
        const b = box(h);
        right = (b[2] - b[0]) / 2;
        const at = near_(n_.x, y);
        h.forEach((q) => add(open ? 'noteheadHalf' : 'noteheadFull', n_.ids[k], q.map((p) => ({ x: p.x - (b[0] + b[2]) / 2 + at.x, y: p.y - (b[1] + b[3]) / 2 + at.y }))));
        if (ledgers) for (let l = y < 0 ? -1 : 5; y < 0 ? l >= y - 0.01 : l <= y + 0.01; l += y < 0 ? -1 : 1) { const lid = (id += 1); const w = between(r, 0.6, 1); add('legerLine', lid, line(near_(n_.x - w, l), near_(n_.x + w, l))); links.push([n_.ids[k], lid]); }
      });
      const sx = n_.x + way * sideway * (right + between(r, -0.1, 0.15));
      const foot = near_(sx, up ? Math.max(...n_.hs) : Math.min(...n_.hs));
      const tip = near_(sx + between(r, -0.15, 0.15), reach + slope * (sx - x));
      tips.push(tip);
      const sid = (id += 1);
      add('stem', sid, r() < 0.65 ? line(foot, tip) : line(tip, foot));
      n_.ids.forEach((h) => links.push([h, sid]));
    });
    const levels = bases.map((b) => Math.max(0, Math.log2(b) - 2));
    for (let level = 0; bases.length > 1 && level < Math.max(...levels); level += 1) for (let i = 0; i < bases.length; i += 1) {
      if (levels[i] <= level) continue;
      let j = i;
      while (j + 1 < bases.length && levels[j + 1] > level) j += 1;
      let [a, b] = [tips[i].x, tips[j].x];
      if (i === j) [a, b] = i > 0 ? [tips[i].x - between(r, 0.5, 1), tips[i].x] : [tips[i].x, tips[i].x + between(r, 0.5, 1)];
      const at = (px: number): number => reach + slope * (px - x) + way * level * between(r, 0.55, 0.85);
      const bid = (id += 1);
      const over_ = i === j ? 0.05 : between(r, -0.1, 0.3);
      add('beam', bid, line(near_(a - over_, at(a)), near_(b + over_, at(b))));
      notes.slice(i, j + 1).forEach((n_) => n_.ids.forEach((h) => links.push([h, bid])));
      i = j;
    }
    // An accidental or a dot now and then
    notes.forEach((n_, i) => {
      let sign: string | null = null;
      if (i === 0 && r() < 0.25) {
        const sn = one(r, ['Sharp', 'Flat', 'Natural']);
        const q = by.get(sn) && one(r, by.get(sn)!);
        if (q) { const qb = box(q.strokes); const sid = put(q, x - 0.2 - between(r, 0.1, 0.6) - qb[2], n_.hs[0] + (sn === 'Flat' ? -0.5 : 0)); links.push([n_.ids[0], sid]); sign = SIGN[sn][0]; }
      }
      truth.push({ type: 'note', x: n_.x, heads: n_.hs, acc: n_.hs.map((_h, k) => (k === 0 ? sign : null)), base: n_.base, dots: 0, beam: bases.length > 1 ? [1] : [] });
    });
    x += 0.6 + (bases.length - 1) * step + between(r, 1.2, 2);
  };
  const count = 3 + Math.floor(r() * 5);
  for (let k = 0; k < count; k += 1) {
    const kind = r();
    const y = Math.round(between(r, -1, 9)) / 2;
    if (kind > 0.6 && lines.length > 1 && headsOf_(false).length && headsOf_(true).length) {
      x += 0.9;
      if (kind > 0.72) built(one(r, [[8, 8], [8, 8], [8, 8, 8], [8, 8, 8, 8], [16, 16, 16, 16], [16, 16], [8, 16, 16], [16, 16, 8], [16, 8, 16], [32, 32]]), r() < 0.25 ? 3 : 1);
      else built([one(r, [4, 4, 2])], 3);
      continue;
    }
    if (kind < 0.18) {
      const name = one(r, Object.keys(REST));
      if (!by.get(name)) continue;
      const s = one(r, by.get(name)!);
      const b = box(s.strokes);
      put(s, x, 2 + between(r, -0.4, 0.4));
      truth.push({ type: 'rest', x: x + b[2] / 2, base: REST[name][0], dots: 0 });
      x += b[2] + between(r, 0.6, 1.8);
      continue;
    }
    const name = one(r, ['Whole-Note', 'Half-Note', 'Half-Note', 'Quarter-Note', 'Quarter-Note', 'Eighth-Note', 'Eighth-Note', 'Eighth-Note', 'Sixteenth-Note', 'Sixteenth-Note', 'Thirty-Two-Note']);
    if (!by.get(name)) continue;
    const s = one(r, by.get(name)!);
    if (teach && !s.parts) continue;
    const b = box(s.strokes);
    const at = s.heads;
    let sign: string | null = null;
    let signId = 0;
    if (at && r() < 0.35) {
      const sn = one(r, ['Sharp', 'Flat', 'Natural', 'Natural', 'Sharp', 'Double-Sharp']);
      if (by.get(sn)) {
        const q = one(r, by.get(sn)!);
        const qb = box(q.strokes);
        signId = put(q, x, y + (sn === 'Flat' ? -0.5 : 0) + between(r, -0.3, 0.3));
        x += qb[2] + between(r, 0.15, 0.9);
        sign = SIGN[sn][0];
      }
    }
    const from = put(s, x, y - (at?.y ?? 0));
    if (signId) links.push([from, signId]);
    let dots = 0;
    if (at && NOTE[name] <= 8 && by.get('Dot') && r() < 0.2) {
      const d = one(r, by.get('Dot')!);
      const db = box(d.strokes);
      const headRight = Math.max(...(s.parts ?? []).filter((p) => p.of.startsWith('note')).flatMap((p) => p.pts.map((q) => q.x)));
      const dx = headRight + between(r, 0.3, 0.8);
      const id_ = put(d, x + dx, (y % 1 ? y : y - 0.5) + between(r, -0.15, 0.15));
      links.push([from, id_]);
      dots = 1;
      b[2] = Math.max(b[2], dx + db[2]);
    }
    truth.push({ type: 'note', x: x + (at?.x ?? b[2] / 2), heads: [y], acc: [sign], base: NOTE[name], dots, beam: [], free: true });
    x += b[2] + between(r, 0.6, 1.8);
  }
  // A slur, over some of the notes or under them
  if (r() < 0.35) {
    const on = truth.map((t, i) => [t, i]).filter(([t]) => t.type === 'note' && !t.free) as [any, number][];
    if (on.length > 1) {
      const a = Math.floor(r() * (on.length - 1));
      const b = Math.min(on.length - 1, a + 1 + Math.floor(r() * 3));
      const [f, t] = [on[a], on[b]];
      const over = r() < 0.5 ? -1 : 1;
      const lie = strokes.flatMap((q) => q.pts).filter((p) => p[0] > f[0].x - 0.6 && p[0] < t[0].x + 0.6).map((p) => p[1]);
      const far = over < 0 ? Math.min(...lie) : Math.max(...lie);
      const edge = (n_: any): number => (over < 0 ? n_.heads[0] : n_.heads[n_.heads.length - 1]) + over * between(r, 0.4, 1);
      const [p, q] = [near_(f[0].x, edge(f[0])), near_(t[0].x, edge(t[0]))];
      const k = between(r, 0.7, 1.4);
      const top = far + over * between(r, 0.4, 1.4);
      const path = Array.from({ length: 26 }, (_u, i) => { const u = i / 25; const base_ = p.y + (q.y - p.y) * u; return { x: p.x + (q.x - p.x) * u + 0.04 * Math.sin(i * 0.7 + p.x), y: base_ + (top - (p.y + q.y) / 2) * Math.sin(Math.PI * u ** k) ** 0.8 + 0.05 * Math.sin(i * 0.9 + q.y) }; });
      const sid = (id += 1);
      add('slur', sid, r() < 0.8 ? path : [...path].reverse());
      const headAt = (n_: any): number => { const h = parts.filter((c) => c.of.startsWith('notehead') && Math.abs((c.box[0] + c.box[2]) / 2 - n_.x) < 0.5).sort((c, d) => over * ((d.box[1] + d.box[3]) - (c.box[1] + c.box[3])))[0]; return h?.id ?? 0; };
      for (const n_ of [f[0], t[0]]) if (headAt(n_)) links.push([sid, headAt(n_)]);
      arcs.push({ kind: 'slur', from: f[1], to: t[1] });
    }
  }
  const kindOf = new Map<number, string>();
  for (const p of parts) if ((kindOf.get(p.id) ?? p.of) !== p.of) throw new Error(`measure ${n}: ${p.of} and ${kindOf.get(p.id)} are one symbol`); else kindOf.set(p.id, p.of);
  return teach ? { who: 200000 + who, page: 0, strokes: parts, links } : { who, page: 0, staff: 0, at: n, voices: 1, truth, arcs, links: [], strokes };
}).filter((m) => m.strokes.length > 1);
if (process.argv.includes('--measures')) {
  const c: Record<string, string> = { noteheadFull: 'red', noteheadHalf: 'orange', stem: 'black', flag8thUp: 'blue', beam: 'green', slur: 'purple', legerLine: 'gray', '?': 'magenta' };
  writeFileSync(out, `<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="900">${(all as any[]).slice(0, 24).map((m, i) => `<g transform="translate(${(i % 3) * 460 + 8},${Math.floor(i / 3) * 110 + 30}) scale(11)">${[0, 1, 2, 3, 4].map((l) => `<line x1="0" x2="40" y1="${l}" y2="${l}" stroke="#ccc" stroke-width="0.05"/>`).join('')}${m.strokes.map((s: any) => `<polyline fill="none" stroke="${c[s.of] ?? 'brown'}" stroke-width="0.12" points="${s.pts.map((q: number[]) => q.join(',')).join(' ')}"/>`).join('')}</g>`).join('')}</svg>`);
} else if (!process.argv.includes('--sheet')) writeFileSync(out, JSON.stringify(all));
