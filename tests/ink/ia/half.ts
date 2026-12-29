// The way Draw is used: some notes are written already and others are drawn beside them (`near`), and the last thing is not
// finished yet (`cut`). Made of the measures of `pages`; what is not finished is not judged.
//   node tests/ink/run.mjs ia/half <data>/mus/odd.json <data>/mus near|cut
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { rng } from '../hands';

const [from, folder, kind] = process.argv.slice(2);
const all = JSON.parse(readFileSync(from, 'utf8')) as any[];
const out: any[] = [];
all.forEach((m, n) => {
  if (m.voices !== 1 || m.truth.length < 2) return;
  const r = rng(n * 131 + (kind === 'near' ? 1 : 2));
  for (let i = 0; i < 5; i += 1) r();
  // Things that hold together: a note with all that is its own, the notes of a beam
  const of = new Map<number, string>(m.strokes.map((s: any) => [s.id, s.of]));
  const root = new Map<number, number>([...of.keys()].map((i) => [i, i]));
  const top = (i: number): number => { let a = i; while (root.get(a) !== a) a = root.get(a)!; return a; };
  const arc = (i: number): boolean => of.get(i) === 'slur' || of.get(i) === 'tie';
  for (const [a, b] of m.links) if (root.has(a) && root.has(b) && !arc(a) && !arc(b)) root.set(top(a), top(b));
  const groups = new Map<number, any[]>();
  for (const t of m.truth) { const ids = (t.ids ?? []).filter((i: number) => root.has(i)); if (!ids.length) return; ids.slice(1).forEach((i: number) => root.set(top(i), top(ids[0]))); }
  for (const t of m.truth) { const g = top(t.ids.find((i: number) => root.has(i))); groups.set(g, [...(groups.get(g) ?? []), t]); }
  if (groups.size < 2) return;
  const order = [...groups].sort((a, b) => Math.min(...a[1].map((t) => t.x)) - Math.min(...b[1].map((t) => t.x)));
  const state = new Map<number, 'drawn' | 'printed' | 'open' | 'gone'>();
  if (kind === 'near') order.forEach(([g]) => state.set(g, r() < 0.5 ? 'printed' : 'drawn'));
  else { const last = 1 + Math.floor(r() * (order.length - 1)); order.forEach(([g], i) => state.set(g, i < last ? 'drawn' : i === last ? 'open' : 'gone')); }
  if (![...state.values()].includes('drawn') || (kind === 'near' && ![...state.values()].includes('printed'))) return;
  const keep = m.truth.filter((t: any) => state.get(top(t.ids.find((i: number) => root.has(i)))) === 'drawn');
  const arcs = m.arcs.map((a: any) => ({ kind: a.kind, from: keep.indexOf(m.truth[a.from]), to: keep.indexOf(m.truth[a.to]) }));
  const whole = arcs.every((a: any) => a.from >= 0 && a.to >= 0);
  const strokes: any[] = [];
  const open = m.strokes.filter((s: any) => state.get(top(s.id)) === 'open');
  const stay = new Set(open.filter((_s: any, i: number) => i < Math.ceil(open.length * (0.25 + 0.6 * r()))));
  for (const s of m.strokes) {
    if (arc(s.id)) { if (whole) strokes.push(s); continue; }
    const how = state.get(top(s.id)) ?? 'gone';
    if (how === 'drawn') strokes.push(s); else if (how === 'open' && stay.has(s)) strokes.push({ ...s, skip: true });
  }
  const linked = new Map<number, number[]>();
  for (const [a, b] of m.links) { linked.set(a, [...(linked.get(a) ?? []), b]); linked.set(b, [...(linked.get(b) ?? []), a]); }
  const printed = m.truth.filter((t: any) => t.type === 'note' && state.get(top(t.ids.find((i: number) => root.has(i)))) === 'printed').map((t: any, id: number) => {
    const st = m.strokes.find((q: any) => q.of === 'stem' && t.ids.some((i: number) => linked.get(i)?.includes(q.id)));
    const mid = t.heads.reduce((q: number, y: number) => q + y, 0) / t.heads.length;
    const up = st ? mid - st.box[1] > st.box[3] - mid : true;
    return { id, x: t.x, heads: t.heads, up, stem: st ? { x: (st.box[0] + st.box[2]) / 2, tip: up ? st.box[1] : st.box[3] } : null, base: t.base, dots: t.dots };
  });
  out.push({ ...m, truth: keep, arcs: whole ? arcs : [], strokes, printed });
});
writeFileSync(join(folder, `${kind}.json`), JSON.stringify(out));
console.log(kind, out.length, 'measures');
