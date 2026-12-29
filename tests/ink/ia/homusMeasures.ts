// Measures put together with symbols that real people drew on a screen (HOMUS): notes with their stems and flags, rests, signs, dots
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { headLook } from '../../../leve/src/ink/inkLook';
import type { Pt } from '../../../leve/src/ink/inkShapes';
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
      const stem = [...parts].filter((p) => p.shape.angle > 55 && p.shape.straight > 0.82).sort((x, y) => y.shape.L - x.shape.L)[0];
      const rest = parts.filter((p) => p !== stem);
      if (stem && rest.length) {
        const c = stem.shape;
        const low = rest.filter((p) => p.shape.cy > c.cy);
        const high = rest.filter((p) => p.shape.cy <= c.cy);
        // The end with the head: the other one has as many parts as flags
        const ok = [[low, high], [high, low]].filter(([h, f]) => h.length > 0 && h.length < 3 && f.length === n);
        const score = ([h]: typeof ok[0]): number => Math.min(...h.map((p) => headLook(p.shape)?.cost ?? 3)) + 0.7 * (h.length - 1);
        const [pick, next] = ok.sort((x, y) => score(x) - score(y));
        if (pick && score(pick) < 1.2 && (!next || score(next) - score(pick) > 0.25)) {
          const open = base === 2 || Math.max(...pick[0].map((p) => headLook(p.shape)?.open ?? 0)) > 0.6;
          sym.parts = [...pick[0].map((p) => ({ of: open ? 'noteheadHalf' : 'noteheadFull', sym: 0, pts: p.q })), { of: 'stem', sym: 1, pts: stem.q }, ...pick[1].map((p, i) => ({ of: 'flag8thUp', sym: 2 + i, pts: p.q }))];
          sym.links = [[0, 1], ...pick[1].map((_p, i) => [0, 2 + i])];
          const hb = box(pick[0].map((p) => p.q));
          sym.heads = { x: (hb[0] + hb[2]) / 2, y: (hb[1] + hb[3]) / 2 };
        }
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
    const from = id;
    id += 10;
    const move = (p: Pt[]): Pt[] => p.map((q) => ({ x: q.x + dx, y: q.y + dy }));
    for (const q of s.strokes) strokes.push({ of: '?', id: strokes.length, box: [0, 0, 1, 1], pts: move(q).map((p) => [p.x, p.y]) });
    for (const p of s.parts ?? s.strokes.flatMap((q, i) => split(i, q).parts.map((c): Part => ({ of: '?', sym: 9, pts: c.pts })))) { const q = pts24(move(p.pts)); parts.push({ of: p.of, id: from + p.sym, box: [Math.min(...q.map((a) => a[0])), Math.min(...q.map((a) => a[1])), Math.max(...q.map((a) => a[0])), Math.max(...q.map((a) => a[1]))], pts: q }); }
    s.links.forEach(([a, b]) => links.push([from + a, from + b]));
    return from;
  };
  const count = 3 + Math.floor(r() * 5);
  for (let k = 0; k < count; k += 1) {
    const kind = r();
    const y = Math.round(between(r, -1, 9)) / 2;
    if (kind < 0.27) {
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
  return teach ? { who: 200000 + who, page: 0, strokes: parts, links } : { who, page: 0, staff: 0, at: n, voices: 1, truth, arcs: [], links: [], strokes };
}).filter((m) => m.strokes.length > 1);
writeFileSync(out, JSON.stringify(all));
