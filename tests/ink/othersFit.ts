// What inkOthers.ts is taught with: everything the reader took for a note or a rest, out of music (1) and out of what is no
// music (0), with what is told of it. tests/ink/othersFit.py makes the weights.
//   node tests/ink/run.mjs othersFit <folder> <out.json> [--apart]       <folder>: see strangers.ts, with mus/ of muscima.py
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { unitsRead, type Printed } from '../../leve/src/ink/inkRead';
import { LOOKS } from '../../leve/src/ink/inkOthers';
import type { Pt } from '../../leve/src/ink/inkShapes';
import { between, hand, measure, one, rng, write, type Truth } from './hands';
import { person, room, scene, scrawl } from './people';
import { strangers } from './strangers';

const [folder, to] = process.argv.slice(2);
const apart = process.argv.includes('--apart');
interface Row { good: 0 | 1; from: string; who: number; x: number[] }
const rows: Row[] = [];
const round = (x: number[]): number[] => x.map((v) => Math.round(v * 1000) / 1000);
const read = (strokes: Pt[][], printed: Printed[]) => {
  const ink = strokes.map((points, id) => ({ id, points }));
  const first = unitsRead(ink, printed);
  return first.length ? first : unitsRead(ink, printed, true);
};
const wanted = (u: ReturnType<typeof read>[0], truth: { type: string; x: number; base: number }[]): boolean =>
  u.items.every((i) => truth.some((t) => Math.abs(t.x - i.x) < 0.95 && t.type === i.type && t.base === i.base));
const chord = (id: number, x: number, y: number, r: () => number): Printed => ({ id, x, heads: [y], up: y > 2, stem: y > 2 ? { x: x + 0.55, tip: y - 3.5 } : { x: x - 0.55, tip: y + 3.5 }, base: one(r, [4, 4, 8, 2] as const), dots: 0 });

// (an "o" by itself is a whole note, whoever looks at it)
for (const s of strangers(folder, apart)) if (s.name !== 'o') for (const u of read(s.strokes, s.printed)) rows.push({ good: 0, from: s.group, who: s.who, x: round(u.looks) });

// Notes and rests of musicians, one by one, some of them with written notes beside
const WANT: Record<string, [string, number]> = { 'Whole-Note': ['note', 1], 'Half-Note': ['note', 2], 'Quarter-Note': ['note', 4], 'Eighth-Note': ['note', 8], 'Sixteenth-Note': ['note', 16], 'Thirty-Two-Note': ['note', 32], 'Whole-Half-Rest': ['rest', 0], 'Quarter-Rest': ['rest', 4], 'Eighth-Rest': ['rest', 8], 'Sixteenth-Rest': ['rest', 16], 'Thirty-Two-Rest': ['rest', 32] };
const TALL: Record<string, number> = { 'Barline': 4, 'Quarter-Note': 3.2, 'Half-Note': 3.2, 'Eighth-Note': 3.4, 'G-Clef': 7.4, 'F-Clef': 3.6, 'C-Clef': 4.3 };
const middle = (v: number[]): number => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
const homus = join(folder, 'homus/HOMUS');
const heads: Pt[][][] = [];
const pens = new Map<string, { who: number; strokes: Pt[][] }[]>();
for (const who of readdirSync(homus).map(Number).filter((w) => w && (w % 2 === 0) === apart).sort((a, b) => a - b)) {
  const all = readdirSync(join(homus, `${who}`)).sort().map((file) => {
    const [name, ...lines] = readFileSync(join(homus, `${who}`, file), 'utf8').split('\n').map((l) => l.trim()).filter(Boolean);
    const strokes = lines.map((l) => l.split(';').filter(Boolean).map((p) => { const [x, y] = p.split(',').map(Number); return { x, y }; })).filter((s) => s.length);
    const pts = strokes.flat();
    return { name, strokes, x0: Math.min(...pts.map((p) => p.x)), x1: Math.max(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), y1: Math.max(...pts.map((p) => p.y)) };
  }).filter((s) => s.strokes.length);
  const sp = middle(Object.entries(TALL).map(([name, tall]) => all.filter((s) => s.name === name).map((s) => (s.y1 - s.y0) / tall)).filter((v) => v.length).map(middle));
  all.forEach((s, k) => {
    const want = WANT[s.name];
    if (!want) return;
    if (want[0] === 'rest') pens.set(s.name, [...(pens.get(s.name) ?? []), { who, strokes: s.strokes }]);
    const r = rng(who * 977 + k * 31 + 7);
    for (let i = 0; i < 4; i += 1) r();
    const cy = want[0] === 'rest' ? (want[1] ? 1.75 + between(r, -0.4, 0.4) : k % 2 ? 1.26 : 1.74) : between(r, 0.6, 3.4);
    const strokes = s.strokes.map((q) => q.map((p) => ({ x: (p.x - (s.x0 + s.x1) / 2) / sp, y: (p.y - (s.y0 + s.y1) / 2) / sp + cy })));
    if ((s.name === 'Quarter-Note' || s.name === 'Half-Note') && strokes.length === 2) {
      const [a, b] = strokes.map((q) => Math.max(...q.map((p) => p.y)) - Math.min(...q.map((p) => p.y)));
      if (Math.min(a, b) < 0.45 * Math.max(a, b)) heads.push([strokes[a < b ? 0 : 1]]);
    }
    const printed: Printed[] = r() < 0.5 ? [chord(1, -between(r, 2.6, 5), Math.round(between(r, 0, 8)) / 2, r), chord(2, between(r, 4, 7), Math.round(between(r, 0, 8)) / 2, r)] : [];
    const us = read(strokes, printed);
    if (us.length !== 1 || us[0].items.length !== 1) return;
    const [i] = us[0].items;
    if (i.type === want[0] && (want[1] ? i.base === want[1] : i.base < 4)) rows.push({ good: 1, from: `homus ${s.name}`, who, x: round(us[0].looks) });
  });
}
// One more head for a written chord
heads.forEach(([h], k) => {
  const r = rng(k * 131 + 5);
  for (let i = 0; i < 4; i += 1) r();
  const y = Math.round(between(r, 0, 8)) / 2;
  const at = y + one(r, [-3.5, -2, -1.5, -1, 1, 1.5, 2, 3.5]);
  const [cx, cy] = [middle(h.map((p) => p.x)), middle(h.map((p) => p.y))];
  if (at < -0.6 || at > 4.6) return;
  for (const u of read([h.map((p) => ({ x: p.x - cx + between(r, -0.02, 0.02), y: p.y - cy + at }))], [chord(1, 0, y, r)])) if (u.items.length === 1 && u.items[0].type === 'note' && u.items[0].printed !== undefined) rows.push({ good: 1, from: 'homus one more head', who: k, x: round(u.looks) });
});
// Measures by code: whole, and note by note
for (let n = 0; n < 500; n += 1) {
  const seed = (apart ? 900_000 : 20_000) + n;
  const add = (from: string, strokes: Pt[][], truth: Truth[], printed: Printed[] = []): void => {
    for (const u of read(strokes, printed)) if (wanted(u, truth)) rows.push({ good: 1, from, who: seed, x: round(u.looks) });
  };
  const whole = measure(seed);
  if (n < 250) {
    add('hands', write(hand(seed), whole), whole);
    const s = scene(seed);
    add('people', s.strokes, s.truth);
  }
  const t = whole[n % whole.length];
  if (t.type === 'note' && (t.beam !== undefined || t.tie)) continue;
  const r = rng(seed);
  for (let i = 0; i < 4; i += 1) r();
  add('hands alone', write(hand(seed), [t]), [t], r() < 0.5 ? [chord(1, t.x - between(r, 2.6, 5), 2, r)] : []);
  const [far] = room([t]);
  add('people alone', scrawl(person(seed), [far]), [far], r() < 0.5 ? [chord(1, far.x - between(r, 3, 5), 2, r)] : []);
}
// Real pages: whole measures, and each note not under a beam by itself among the others, written
interface TItem { type: 'note' | 'rest'; x: number; heads?: number[]; base: number; beam?: number[]; ids: number[] }
interface Measure { who: number; voices: number; truth: TItem[]; links: [number, number][]; strokes: { of: string; id: number; pts: [number, number][] }[] }
(JSON.parse(readFileSync(join(folder, `mus/${apart ? 'even' : 'odd'}.json`), 'utf8')) as Measure[]).filter((m, i) => m.voices === 1 && i % 3 === 0).forEach((m, k) => {
  const pts = (of: Measure['strokes']): Pt[][] => of.map((s) => s.pts.map(([x, y]) => ({ x, y })));
  if (k % 2 === 0) for (const u of read(pts(m.strokes), [])) if (wanted(u, m.truth)) rows.push({ good: 1, from: 'pages', who: m.who, x: round(u.looks) });
  const signs = new Set(m.strokes.filter((s) => s.of.startsWith('acc') || s.of === 'slur' || s.of === 'tie').map((s) => s.id));
  for (const [i, t] of m.truth.entries()) {
    if (t.beam?.length) continue;
    const ids = new Set([...t.ids, ...m.links.filter(([a, b]) => t.ids.includes(a) && !signs.has(b)).map(([, b]) => b)]);
    const printed = m.truth.flatMap((o, id): Printed[] => {
      if (id === i || o.type !== 'note') return [];
      const up = o.heads!.reduce((a, b) => a + b, 0) / o.heads!.length > 2;
      return [{ id, x: o.x, heads: o.heads!, up, stem: o.base === 1 ? null : up ? { x: o.x + 0.55, tip: Math.min(...o.heads!) - 3.5 } : { x: o.x - 0.55, tip: Math.max(...o.heads!) + 3.5 }, base: o.base as Printed['base'], dots: 0 }];
    });
    for (const u of read(pts(m.strokes.filter((s) => ids.has(s.id))), printed)) if (u.items.length === 1 && wanted(u, [t])) rows.push({ good: 1, from: 'pages alone', who: m.who, x: round(u.looks) });
  }
});
// The rests of the same pages again, all of them, in their measure and drawn by a real pen as big as they were there: what is
// asked the most without need, so inkOthers.ts judges them by trees of their own
const PEN: Record<string, string> = { restQuarter: 'Quarter-Rest', rest8th: 'Eighth-Rest', rest16th: 'Sixteenth-Rest' };
const size = (q: Pt[][]): [number, number, number, number] => { const p = q.flat(); return [Math.min(...p.map((v) => v.x)), Math.min(...p.map((v) => v.y)), Math.max(...p.map((v) => v.x)), Math.max(...p.map((v) => v.y))]; };
(JSON.parse(readFileSync(join(folder, `mus/${apart ? 'even' : 'odd'}.json`), 'utf8')) as Measure[]).filter((m) => m.voices === 1 && m.strokes.some((s) => PEN[s.of])).forEach((m, k) => {
  for (const turn of [0, 1, 2]) {
    const by = new Map<number, number>();
    const strokes: Pt[][] = [];
    for (const s of m.strokes) {
      const from = pens.get(PEN[s.of] ?? '');
      if (!from || turn === 0) { strokes.push(s.pts.map(([x, y]) => ({ x, y }))); continue; }
      if (by.has(s.id)) continue;
      const pen = from[(s.id * 7919 + k * 104729 + turn * 31337) % from.length];
      by.set(s.id, pen.who);
      const [a0, b0, a1, b1] = size(pen.strokes);
      const [c0, d0, c1, d1] = size(m.strokes.filter((o) => o.id === s.id).map((o) => o.pts.map(([x, y]) => ({ x, y }))));
      const f = Math.hypot(c1 - c0, d1 - d0) / Math.max(1, Math.hypot(a1 - a0, b1 - b0));
      for (const q of pen.strokes) strokes.push(q.map((p) => ({ x: (c0 + c1) / 2 + (p.x - (a0 + a1) / 2) * f, y: (d0 + d1) / 2 + (p.y - (b0 + b1) / 2) * f })));
    }
    const ids = m.truth.filter((t) => t.type === 'rest');
    for (const u of read(strokes, [])) {
      const [i] = u.items;
      const t = i.type === 'rest' ? ids.find((o) => Math.abs(o.x - i.x) < 0.95 && o.base === i.base) : undefined;
      if (t) rows.push({ good: 1, from: turn ? 'rests by pens' : 'rests of pages', who: by.get(t.ids[0]) ?? m.who, x: round(u.looks) });
    }
  }
});
writeFileSync(to, JSON.stringify({ looks: LOOKS, rows }));
const count = new Map<string, number>();
for (const r of rows) count.set(`${r.good} ${r.from}`, (count.get(`${r.good} ${r.from}`) ?? 0) + 1);
console.log([...count].map(([k, v]) => `${k}: ${v}`).join('\n'));
