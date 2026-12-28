// The reader over real handwriting: HOMUS, 100 musicians with a pen on a tablet (Calvo-Zaragoza and Oncina, 2014; revised in
// github.com/apacha/homus). Its licence is not stated: the drawings stay out of this repository and of the app, and are only
// read here to measure.
//   git clone --depth 1 https://github.com/apacha/homus <folder>
//   node tests/ink/run.mjs homus <folder>/HOMUS [--apart] [--why] [--only=Sharp,Flat] [--list]
// The musicians of odd numbers are the ones the reader may be adjusted with; --apart measures the others, never looked at.
// Each symbol was drawn alone: here it is put where it goes, by a printed note or on the staff, at the size of its writer.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readInk, type Printed, type ReadItem } from '../../leve/src/ink/inkRead';
import type { Pt } from '../../leve/src/ink/inkShapes';
import { between, rng } from './hands';

const [folder] = process.argv.slice(2);
const has = (name: string): boolean => process.argv.includes(`--${name}`);
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');

/** What each symbol is to be read as, and its usual height, in the pixels of the tablet, by which a writer's size is told */
const WANT: Record<string, { want: string[]; at: 'before' | 'after' | 'rest' | 'alone' }> = {
  'Sharp': { want: ['sharp'], at: 'before' },
  'Flat': { want: ['flat'], at: 'before' },
  'Natural': { want: ['natural'], at: 'before' },
  'Double-Sharp': { want: ['sharp2'], at: 'before' },
  'Dot': { want: ['dot'], at: 'after' },
  'Whole-Note': { want: ['n1'], at: 'alone' },
  'Half-Note': { want: ['n2'], at: 'alone' },
  'Quarter-Note': { want: ['n4'], at: 'alone' },
  'Eighth-Note': { want: ['n8'], at: 'alone' },
  'Sixteenth-Note': { want: ['n16'], at: 'alone' },
  'Thirty-Two-Note': { want: ['n32'], at: 'alone' },
  'Whole-Half-Rest': { want: ['r1', 'r2'], at: 'rest' },
  'Quarter-Rest': { want: ['r4'], at: 'rest' },
  'Eighth-Rest': { want: ['r8'], at: 'rest' },
  'Sixteenth-Rest': { want: ['r16'], at: 'rest' },
  'Thirty-Two-Rest': { want: ['r32'], at: 'rest' },
};
const TALL: Record<string, number> = { 'Barline': 4, 'Quarter-Note': 3.2, 'Half-Note': 3.2, 'Eighth-Note': 3.4, 'G-Clef': 7.4, '4-4-Time': 4, '3-4-Time': 4, '2-4-Time': 4, 'F-Clef': 3.6, 'C-Clef': 4.3 };

interface Sample { name: string; who: number; file: string; strokes: Pt[][] }
const samples: Sample[] = [];
for (const who of readdirSync(folder).map(Number).filter((w) => w && (w % 2 === 0) === has('apart'))) {
  for (const file of readdirSync(join(folder, `${who}`)).sort()) {
    const [name, ...lines] = readFileSync(join(folder, `${who}`, file), 'utf8').split('\n').map((l) => l.trim()).filter(Boolean);
    const strokes = lines.map((l) => l.split(';').filter(Boolean).map((p) => { const [x, y] = p.split(',').map(Number); return { x, y }; })).filter((s) => s.length);
    if (strokes.length) samples.push({ name, who, file, strokes });
  }
}
const boxOf = (strokes: Pt[][]): { x0: number; x1: number; y0: number; y1: number } => {
  const p = strokes.flat();
  return { x0: Math.min(...p.map((q) => q.x)), x1: Math.max(...p.map((q) => q.x)), y0: Math.min(...p.map((q) => q.y)), y1: Math.max(...p.map((q) => q.y)) };
};
const middle = (v: number[]): number => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
/** The staff space of each writer: the middle of what their tall symbols say */
const space = new Map<number, number>();
for (const who of new Set(samples.map((s) => s.who))) {
  const each = Object.keys(TALL).map((name) => samples.filter((s) => s.who === who && s.name === name).map((s) => { const b = boxOf(s.strokes); return (b.y1 - b.y0) / TALL[name]; })).filter((v) => v.length).map(middle);
  space.set(who, middle(each));
}

const said = (items: ReadItem[]): string =>
  items
    .map((i) => {
      if (i.type === 'tie' || i.type === 'slur') return i.type;
      if (i.type === 'rest') return `r${i.base}${'.'.repeat(i.dots)}`;
      if (i.printed !== undefined) return [...i.heads.map((h) => h.sign ?? 'head'), ...(i.dots ? ['dot'] : []), ...(i.heads.length || i.dots ? [] : [`=n${i.base}`])].join('+');
      return `n${i.base}${'.'.repeat(i.dots)}${i.heads.length > 1 ? `(${i.heads.length})` : ''}${i.heads.map((h) => h.sign ?? '').join('')}`;
    })
    .join(' ');
const printed = (id: number, x: number, y: number): Printed => ({ id, x, heads: [y], up: false, stem: { x: x - 0.55, tip: y + 3.5 }, base: 4, dots: 0 });

const total = { right: 0, asked: 0, wrong: 0 };
/** Asked, with the right answer among the ones offered */
let offered = 0;
for (const [name, { want, at }] of Object.entries(WANT)) {
  if (only && !only.includes(name)) continue;
  const count = { right: 0, asked: 0, wrong: 0 };
  const as = new Map<string, number>();
  const list: string[] = [];
  for (const [k, s] of samples.filter((o) => o.name === name).entries()) {
    const r = rng(s.who * 977 + k * 31 + 7);
    for (let i = 0; i < 4; i += 1) r();
    const sp = space.get(s.who)!;
    const b = boxOf(s.strokes);
    const line = Math.round(between(r, 0, 8)) / 2;
    let on: Printed[] = [];
    // Where its top left corner goes
    const [w, h] = [(b.x1 - b.x0) / sp, (b.y1 - b.y0) / sp];
    let [x, y] = [4, between(r, 0, 1)];
    if (at === 'before') {
      on = [printed(1, 2, 2), printed(2, 9, line), printed(3, 12.5, 1)];
      // (the belly of a flat is at the height of the note)
      [x, y] = [9 - 0.55 - between(r, 0.2, 1.2) - w, line - (name === 'Flat' ? 0.76 : 0.5) * h + between(r, -0.35, 0.35)];
    } else if (at === 'after') {
      on = [printed(1, 2, line), printed(2, 8, 1)];
      [x, y] = [2 + between(r, 0.8, 1.6), line - h / 2 + between(r, -0.4, 0.4)];
    } else if (at === 'rest') y = (name === 'Whole-Half-Rest' ? (k % 2 ? 1.26 : 1.74) : 1.95 + between(r, -0.25, 0.25)) - h / 2;
    const ink = s.strokes.map((q, id) => ({ id, points: q.map((p) => ({ x: x + (p.x - b.x0) / sp, y: y + (p.y - b.y0) / sp })) }));
    // As in the app: after the wait, and what then waits or is in doubt once more when the hand is still
    let out = readInk(ink, on);
    if (!out.items.length) out = readInk(ink, on, true);
    const got = said(out.items);
    const good = name === 'Whole-Half-Rest' ? [k % 2 ? 'r1' : 'r2'] : want;
    const how = good.includes(got) && !out.doubts.length && !out.waiting.length ? 'right' : !got || out.doubts.length || out.waiting.length ? 'asked' : 'wrong';
    if (how === 'asked' && out.doubts.some((d) => said(d.choices).split(' ').some((c) => good.includes(c)))) offered += 1;
    count[how] += 1;
    total[how] += 1;
    if (how === 'right') continue;
    const key = `${got || '-'}${out.doubts.length ? ` ?${out.doubts.map((d) => said(d.choices).replace(/ /g, '/') || d.why).join(';')}` : ''}${out.waits.length ? ` ...${out.waits.map((q) => q.sign ?? q.why).join(',')}` : ''}`;
    as.set(key, (as.get(key) ?? 0) + 1);
    list.push(`${s.who}/${s.file} ${key}`);
  }
  const all = count.right + count.asked + count.wrong;
  const pc = (v: number): string => `${((100 * v) / all).toFixed(1).padStart(5)}%`;
  console.log(`${name.padEnd(16)} ${String(all).padStart(4)}  right ${pc(count.right)}  asked ${pc(count.asked)}  wrong ${pc(count.wrong)}`);
  if (has('why') && as.size) console.log(`      ${[...as].sort((a, c) => c[1] - a[1]).slice(0, 12).map(([key, v]) => `${v}× ${key}`).join(' | ')}`);
  if (has('list')) console.log(list.join('\n'));
}
const all = total.right + total.asked + total.wrong;
console.log(`\nAll: ${((100 * total.right) / all).toFixed(1)}% right, ${((100 * total.asked) / all).toFixed(1)}% asked (${((100 * offered) / all).toFixed(1)}% with the right answer offered), ${((100 * total.wrong) / all).toFixed(1)}% wrong, of ${all}. Spaces of the writers: ${[...space.values()].sort((a, c) => a - c).filter((_v, i, l) => i % Math.ceil(l.length / 6) === 0).map((v) => v.toFixed(0)).join(' ')} px`);
