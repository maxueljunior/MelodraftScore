
import { writeFileSync } from 'node:fs';
import { scene } from '../people';
import { label } from './label';
import { hand, measure, TAGS, write } from '../hands';
import { apart, writeApart } from '../handsApart';
const teach = process.argv.includes('--teach');
const [out, kind, many, from] = process.argv.slice(2);
const all = Array.from({ length: Number(many) }, (_v, i) => {
  const seed = Number(from) + i;
  TAGS.length = 0;
  const s: any = kind === 'people' ? scene(seed) : kind === 'hands' ? (() => { const truth = measure(seed); return { truth, strokes: write(hand(seed), truth), slurs: [] }; })() : (() => { const truth = measure(seed); return { truth, strokes: writeApart(apart(seed), truth), slurs: [] }; })();
  if (teach) { if (TAGS.length !== s.strokes.length) throw new Error(`${seed} ${TAGS.length} ${s.strokes.length}`); return { who: 100000 + seed, page: 0, ...label(s.strokes, TAGS) }; }
  const truth = [...s.truth].sort((a: any, b: any) => a.x - b.x).map((t: any) => t);
  const arcs = s.slurs.map((q: any) => ({ kind: 'slur', from: truth.indexOf(q.from), to: truth.indexOf(q.to) }));
  truth.forEach((t: any, k: number) => { if (t.tie) { const n = truth.findIndex((o: any, j: number) => j > k && o.type === 'note'); if (n > 0) arcs.push({ kind: 'tie', from: k, to: n }); } });
  return { who: seed, page: 0, staff: 0, at: 0, voices: 1, arcs, links: [], truth: truth.map((t: any) => t.type === 'rest' ? { type: 'rest', x: t.x, base: t.base, dots: t.dots } : { type: 'note', x: t.x, heads: t.heads, acc: t.heads.map((_h: number, i: number) => t.acc?.[i] ?? null), base: t.base, dots: t.dots, beam: t.beam === undefined ? [] : [t.beam] }), strokes: s.strokes.map((p: any[], id: number) => ({ of: '?', id, box: [0, 0, 1, 1], pts: p.map((q) => [q.x, q.y]) })) };
});
writeFileSync(out, JSON.stringify(all));
