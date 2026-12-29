// The reader over real pages of handwritten music, measure by measure: beams, chords, slurs, accidentals and rests, as 50
// musicians wrote them. tests/ink/muscima.py makes the files, that stay out of this repository.
// Accidentals and rests found in a picture come in pieces no pen makes: with --homus=<folder>/HOMUS (see homus.ts) each is
// drawn with the strokes of a musician of the same half, at the size and place it has on the page.
//   node tests/ink/run.mjs pages <folder> --homus=<folder>/HOMUS [--apart] [--errors] [--list=beamed] [--every=4 --of=1]
// The writers of odd numbers are the ones the reader may be adjusted with; --apart measures the others, never looked at.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { resample, shapeOf } from '../../leve/src/ink/inkShapes';
import { partsOf } from './ia/label';
import { mix } from './ia/mix';
import { readInk, snap, type ReadNote, type ReadRest } from '../../leve/src/ink/inkRead';

interface TItem { type: 'note' | 'rest'; x: number; heads?: number[]; acc?: (string | null)[]; base: number; dots: number; beam?: number[] }
interface Measure { who: number; page: number; staff: number; at: number; voices: number; truth: TItem[]; arcs: { kind: string; from: number; to: number }[]; strokes: { of: string; id: number; box: number[]; pts: [number, number][] }[] }
const [folder] = process.argv.slice(2);
const has = (name: string): boolean => process.argv.includes(`--${name}`);
const value = (name: string): string | undefined => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const every = Number(value('every') ?? 1);
const all = (JSON.parse(readFileSync(join(folder, value('set') ? `${value('set')}.json` : has('apart') ? 'even.json' : 'odd.json'), 'utf8')) as Measure[]).filter((m, i) => { (m as any).raw = i; return m.voices === 1; }).map((m, n) => { (m as any).n = n; return m; }).filter((m) => (m as any).raw % every === Number(value('of') ?? 0) && (!value('who') || value('who')!.split(',').includes(`${m.who}`)) && (!value('page') || value('page')!.split(',').includes(`${m.page}`)));
const load = (name: string): Record<string, any> | null => value(name) ? Object.assign({}, ...value(name)!.split(',').map((f) => JSON.parse(readFileSync(f, 'utf8')))) : null;
const saved = load('saved');
const ai = load('ai');
const save: Record<string, any> = {};
const rows: any[] | undefined = value('rows') ? [] : undefined;
const weights = value('weights') ? JSON.parse(readFileSync(value('weights')!, 'utf8')) : undefined;

const sizeOf = (strokes: [number, number][][]): [number, number, number, number] => {
  const p = strokes.flat();
  const [x, y] = [p.map((q) => q[0]), p.map((q) => q[1])];
  return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
};
const PEN: Record<string, string> = { accidentalSharp: 'Sharp', accidentalFlat: 'Flat', accidentalNatural: 'Natural', accidentalDoubleSharp: 'Double-Sharp', restQuarter: 'Quarter-Rest', rest8th: 'Eighth-Rest', rest16th: 'Sixteenth-Rest', rest32nd: 'Thirty-Two-Rest', noteheadFull: 'Quarter-Note', noteheadHalf: 'Half-Note', noteheadWhole: 'Whole-Note' };
const drawn = new Map<string, [number, number][][][]>();
const homus = value('homus');
if (homus && existsSync(homus)) {
  for (const who of readdirSync(homus).map(Number).filter((w) => w && (w % 2 === 0) === has('apart') && (value('pens') === 'dev' ? w % 10 === 1 : value('pens') === 'teach' ? w % 10 !== 1 : true)).sort((a, b) => a - b)) {
    for (const file of readdirSync(join(homus, `${who}`)).sort()) {
      const [name, ...lines] = readFileSync(join(homus, `${who}`, file), 'utf8').split('\n').map((l) => l.trim()).filter(Boolean);
      if (!Object.values(PEN).includes(name)) continue;
      let strokes = lines.map((l) => l.split(';').filter(Boolean).map((p) => p.split(',').map(Number) as [number, number])).filter((s) => s.length);
      if (name === 'Quarter-Note' || name === 'Half-Note') {
        // (the head only, when it was drawn apart from its stem)
        const all = sizeOf(strokes);
        const tall = (s: [number, number][]): boolean => sizeOf([s])[3] - sizeOf([s])[1] > 0.55 * (all[3] - all[1]);
        if (strokes.length < 2 || strokes.filter(tall).length !== 1) continue;
        strokes = strokes.filter((s) => !tall(s));
      }
      drawn.set(name, [...(drawn.get(name) ?? []), strokes]);
    }
  }
}
/** The strokes of a measure, with a real pen's for the symbols a picture gives in pieces */
export function penned(m: Measure): Measure['strokes'] {
  const out: Measure['strokes'] = [];
  const seen = new Set<number>();
  for (const s of m.strokes) {
    const from = drawn.get(PEN[s.of] ?? '');
    if (!from) { out.push(s); continue; }
    if (seen.has(s.id)) continue;
    seen.add(s.id);
    const by = from[(s.id * 7919 + m.who * 104729 + m.page * 31 + m.at) % from.length];
    const [a0, b0, a1, b1] = sizeOf(by);
    // As big as the one on the page, in the shape that hand gave it
    const [c0, d0, c1, d1] = s.box;
    const k = Math.hypot(c1 - c0, d1 - d0) / Math.max(1, Math.hypot(a1 - a0, b1 - b0));
    for (const q of by) out.push({ ...((s as any).skip ? { skip: true } : {}), of: s.of, id: s.id, box: s.box, pts: q.map(([x, y]) => [(c0 + c1) / 2 + (x - (a0 + a1) / 2) * k, (d0 + d1) / 2 + (y - (b0 + b1) / 2) * k]) });
  }
  return out;
}

const groupOf = (t: TItem): string => {
  if (t.type === 'rest') return `rest 1/${t.base}`;
  const shape = t.heads!.length > 1 ? 'chord' : 'note';
  return t.beam?.length ? `${shape} beamed` : t.base >= 8 ? `${shape} with flags` : `${shape} 1/${t.base}`;
};
/** What was read of each thing written, by the order from left to right: the way that leaves the least to put right */
function inOrder(truth: TItem[], read: (ReadNote | ReadRest)[]): [number, ReadNote | ReadRest][] {
  const off = (t: TItem, i: ReadNote | ReadRest): number => {
    if (t.type !== i.type) return 1.5;
    const heads = i.type === 'note' ? i.heads.map((h) => snap(h.y)).sort((a, b) => a - b) : [];
    const want = [...(t.heads ?? [])].sort((a, b) => a - b);
    return (t.base === i.base ? 0 : 0.4) + (t.dots === i.dots ? 0 : 0.2) + (heads.length === want.length ? Math.min(0.6, heads.reduce((s, y, k) => s + Math.abs(y - want[k]), 0) * 0.2) : 0.5);
  };
  const cost = Array.from({ length: truth.length + 1 }, (_v, a) => Array.from({ length: read.length + 1 }, (_w, b) => (a && b ? 0 : a + b)));
  for (let a = 1; a <= truth.length; a += 1) for (let b = 1; b <= read.length; b += 1) cost[a][b] = Math.min(cost[a - 1][b] + 1, cost[a][b - 1] + 1, cost[a - 1][b - 1] + off(truth[a - 1], read[b - 1]));
  const out: [number, ReadNote | ReadRest][] = [];
  for (let [a, b] = [truth.length, read.length]; a && b;) {
    if (cost[a][b] === cost[a - 1][b - 1] + off(truth[a - 1], read[b - 1])) { out.push([a - 1, read[b - 1]]); a -= 1; b -= 1; } else if (cost[a][b] === cost[a - 1][b] + 1) a -= 1; else b -= 1;
  }
  return out;
}
type Count = { right: number; asked: number; wrong: number };
const zero = (): Count => ({ right: 0, asked: 0, wrong: 0 });
const total = new Map<string, Count>();
const parts = { base: [0, 0], height: [0, 0], sign: [0, 0], dot: [0, 0], heads: [0, 0] };
const errors = new Map<string, number>();
const list: string[] = [];
let whole = 0;
const kinds = new Map<string, [number, number]>();
let took = 0;
const add = (name: string, how: keyof Count, k = 1): void => {
  const c = total.get(name) ?? zero();
  c[how] += k;
  total.set(name, c);
};
if (value('dump')) {
  writeFileSync(value('dump')!, JSON.stringify(all.map((m) => ({ ...m, strokes: penned(m).flatMap((s, i) => { const parts = partsOf(shapeOf(i, resample(s.pts.map(([x, y]) => ({ x, y }))))); return parts.map((q) => ({ of: s.of, id: s.id, from: i, pts: parts.length > 1 ? q.pts.map((p) => [p.x, p.y]) : s.pts })); }) }))));
  writeFileSync(value('dump')! + '.pens', JSON.stringify(Object.fromEntries(drawn)));
  process.exit(0);
}
for (const m of all) {
  const start = performance.now();
  const ink = penned(m);
  // (what is not finished is not judged)
  const open = new Set(ink.flatMap((s, i) => ((s as any).skip ? [i] : [])));
  const key = `${(m as any).n}`;
  let out: any = saved?.[key] ?? readInk(ink.map((s, id) => ({ id, points: s.pts.map(([x, y]) => ({ x, y })) })), (m as any).printed ?? [], !has('going'));
  save[key] = out;
  if (ai) out = ai[key] ? mix(out, ai[key], { how: 'mix', truth: m.truth, arcs: m.arcs, w: weights, t: Number(value('t') ?? 0), ta: Number(value('ta') ?? value('t') ?? 0), rows, open }) : { items: [], doubts: [], waiting: [], waits: [] };
  took = Math.max(took, performance.now() - start);
  const items = out.items.filter((i: any): i is ReadNote | ReadRest => (i.type === 'note' || i.type === 'rest') && !(open.size && i.strokes.some((q: number) => open.has(q))));
  const at = new Map<ReadNote | ReadRest, number>();
  let clean = true;
  // Each read is of the nearest one written
  const pairs = m.truth.flatMap((t, k) => items.map((i: ReadNote | ReadRest) => ({ k, i, d: Math.abs(i.x - t.x) }))).filter((p) => p.d < 0.95).sort((a, b) => a.d - b.d);
  const got = new Map<number, ReadNote | ReadRest>();
  // (who copied a measure put things where they liked: what counts is the order)
  if ((m as any).order) for (const [k, i] of inOrder(m.truth, [...items].sort((a, b) => a.x - b.x))) { got.set(k, i); at.set(i, k); }
  else for (const p of pairs) if (!got.has(p.k) && !at.has(p.i)) { got.set(p.k, p.i); at.set(p.i, p.k); }
  const id = `${m.who}/${m.page}/${m.staff}/${m.at}`;
  m.truth.forEach((t, k) => {
    const i = got.get(k);
    const name = groupOf(t);
    if (!i) {
      add(name, 'asked');
      clean = false;
      if (value('list') && name.includes(value('list')!)) list.push(`${id} ${name} at ${t.x.toFixed(1)}: not read`);
      return;
    }
    const say = (b: number, dots: number, heads: string[]): string => `${b}${'.'.repeat(dots)}[${heads.join(',')}]`;
    const read = i.type === 'note' ? [...i.heads].sort((a, b) => a.y - b.y) : [];
    const want = t.type === 'note' ? t.heads!.map((y, q) => ({ y, sign: t.acc![q] ?? '' })).sort((a, b) => a.y - b.y) : [];
    const good = t.type === i.type && t.base === i.base && t.dots === i.dots && read.length === want.length && want.every((h, q) => ((t as any).free || snap(read[q].y) === h.y) && (read[q].sign ?? '') === h.sign);
    add(name, good ? 'right' : 'wrong');
    if (t.type === 'note' && i.type === 'note') {
      const mark = (p: keyof typeof parts, ok: boolean): void => { parts[p][ok ? 0 : 1] += 1; };
      mark('base', t.base === i.base);
      mark('heads', read.length === want.length);
      if (read.length === want.length) {
        mark('height', want.every((h, q) => snap(read[q].y) === h.y));
        if (want.some((h) => h.sign) || read.some((h) => h.sign)) mark('sign', want.every((h, q) => (read[q].sign ?? '') === h.sign));
      }
      if (t.dots || i.dots) mark('dot', t.dots === i.dots);
    }
    if (good) return;
    clean = false;
    const up = (y: number): string => (y < 0 || y > 4 ? 'out' : 'y');
    const e = `${t.type === 'rest' ? 'r' : 'n'}${say(t.base, t.dots, want.map((h) => up(h.y) + h.sign))} as ${i.type === 'rest' ? 'r' : 'n'}${say(i.base, i.dots, read.map((h, q) => (want.length === read.length && want[q].y !== snap(h.y) ? 'other' : up(snap(h.y))) + (h.sign ?? '')))}`;
    errors.set(e, (errors.get(e) ?? 0) + 1);
    if (value('list') && (name.includes(value('list')!) || e.includes(value('list')!))) list.push(`${id} ${name} at ${t.x.toFixed(1)}: ${e}`);
  });
  for (const i of items) if (!at.has(i)) {
    add('nothing there', 'wrong');
    clean = false;
    const e = `nothing as ${i.type === 'rest' ? 'r' : 'n'}${i.base}`;
    errors.set(e, (errors.get(e) ?? 0) + 1);
    if (value('list') && e.includes(value('list')!)) list.push(`${id} at ${i.x.toFixed(1)}: ${e}`);
  }
  // The arcs, by the notes they join
  const read = out.items.flatMap((i: any) => (i.type === 'tie' || i.type === 'slur' ? [[i.from, i.to].map((r) => (r.item === undefined ? undefined : at.get(out.items[r.item] as ReadNote)))] : []));
  const left = [...m.arcs];
  for (const [f, t] of read) {
    const k = left.findIndex((a) => a.from === f && a.to === t);
    add('slur or tie', k < 0 ? 'wrong' : 'right');
    if (k >= 0) left.splice(k, 1);
    else {
      clean = false;
      if (value('list') === 'slur') list.push(`${id} slur ${f}-${t}, wanted ${m.arcs.map((a) => `${a.from}-${a.to}`).join(' ')}`);
    }
  }
  const missed = Math.max(0, left.length - (read.length - (m.arcs.length - left.length)));
  if (missed) { add('slur or tie', 'asked', missed); clean = false; if (value('list') === 'slur') list.push(`${id} slur not read: ${left.map((a) => `${a.from}-${a.to}`).join(' ')}`); }
  if (clean) whole += 1;
  if (has('kinds')) {
    const of = m.strokes.map((s) => s.of);
    const key = [of.includes('beam') && 'beams', of.some((o) => o.startsWith('acc')) && 'accidentals', of.includes('legerLine') && 'ledgers', m.truth.some((t) => t.type === 'rest' && t.base > 2) && 'rests', m.truth.some((t) => (t.heads?.length ?? 0) > 1) && 'chords'].filter(Boolean).join('+') || 'plain';
    const k = kinds.get(key) ?? [0, 0];
    kinds.set(key, [k[0] + (clean ? 1 : 0), k[1] + 1]);
  }
}
for (const [k, [a, b]] of [...kinds].sort((p, q) => q[1][1] - p[1][1])) if (b > 7) console.log(`  ${k.padEnd(44)} ${b}  clean ${((100 * a) / b).toFixed(0)}%`);
const sum = zero();
const pc = (a: number, b: number): string => `${((100 * a) / Math.max(1, b)).toFixed(1).padStart(5)}%`;
for (const [name, c] of [...total].sort()) {
  const n = c.right + c.asked + c.wrong;
  if (!has('short')) console.log(`${name.padEnd(20)} ${String(n).padStart(5)}  right ${pc(c.right, n)}  asked ${pc(c.asked, n)}  wrong ${pc(c.wrong, n)}`);
  for (const k of ['right', 'asked', 'wrong'] as const) sum[k] += c[k];
}
const n = sum.right + sum.asked + sum.wrong;
if (!has('short')) console.log(`\nOf the notes read as notes: ${Object.entries(parts).map(([k, [a, b]]) => `${k} ${pc(a, a + b).trim()}`).join(', ')}`);
if (!has('quiet')) console.log(`Pages: ${pc(sum.right, n).trim()} right, ${pc(sum.asked, n).trim()} asked, ${pc(sum.wrong, n).trim()} wrong, of ${n}; measures with nothing to put right: ${pc(whole, all.length).trim()} of ${all.length}. Slowest: ${took.toFixed(0)} ms`);
if (has('errors')) for (const [e, k] of [...errors].sort((a, b) => b[1] - a[1]).slice(0, 45)) console.log(k, e);
if (value('list')) console.log(list.join('\n'));

if (value('save')) writeFileSync(value('save')!, JSON.stringify(save));
if (rows) writeFileSync(value('rows')!, JSON.stringify(rows));
