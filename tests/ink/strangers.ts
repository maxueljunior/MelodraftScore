// What the reader does not know (docs/CANETA.md, L56b): dynamics, clefs, letters, numbers, accidentals by themselves and
// scribbles, drawn by real people. None of them is to become a note by itself: they are to be asked, or to stay as ink.
//   git clone --depth 1 https://github.com/apacha/homus <folder>/homus
//   curl -o <folder>/uji.txt https://archive.ics.uci.edu/ml/machine-learning-databases/uji-penchars/version2/ujipenchars2.txt
//   curl -r 0-700000 -o <folder>/qd_squiggle.ndjson https://storage.googleapis.com/quickdraw_dataset/full/simplified/squiggle.ndjson   (and zigzag)
//   node tests/ink/run.mjs strangers <folder> [--apart] [--why] [--list] [--only=clef] [--dump=<file>]
// HOMUS: see homus.ts. UJI Pen Characters 2 (Llorens and others, 2008; CC BY 4.0): letters of 60 people with a pen. Quick, Draw!
// (Google; CC BY 4.0): with a finger or a mouse. The drawings stay out of this repository and of the app.
//   python3 tests/ink/muscimaOthers.py <MUSCIMA>/v2.0/data/annotations <folder>/mus      (when it is there: real pages)
// The people of odd numbers are the ones the reader may be adjusted with; --apart measures the others.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readInk, type Printed } from '../../leve/src/ink/inkRead';
import type { Pt } from '../../leve/src/ink/inkShapes';
import { between, one, rng } from './hands';

type Drawing = Pt[][];
export interface Stranger { group: string; name: string; who: number; strokes: Drawing; printed: Printed[] }
const boxOf = (strokes: Drawing): { x0: number; x1: number; y0: number; y1: number } => {
  const p = strokes.flat();
  return { x0: Math.min(...p.map((q) => q.x)), x1: Math.max(...p.map((q) => q.x)), y0: Math.min(...p.map((q) => q.y)), y1: Math.max(...p.map((q) => q.y)) };
};
const middle = (v: number[]): number => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
const move = (d: Drawing, k: number, x: number, y: number): Drawing => d.map((s) => s.map((p) => ({ x: x + p.x * k, y: y + p.y * k })));

/** The drawings, in spaces of the staff, each where people put it */
export function strangers(folder: string, apart: boolean): Stranger[] {
  const out: Stranger[] = [];
  const mine = (who: number): boolean => (who % 2 === 0) === apart;
  // Clefs and accidentals of HOMUS, at the size of their writer
  const TALL: Record<string, number> = { 'Barline': 4, 'Quarter-Note': 3.2, 'Half-Note': 3.2, 'Eighth-Note': 3.4, 'G-Clef': 7.4, '4-4-Time': 4, '3-4-Time': 4, '2-4-Time': 4, 'F-Clef': 3.6, 'C-Clef': 4.3 };
  const AT: Record<string, [string, number]> = { 'G-Clef': ['clef G', 2.3], 'F-Clef': ['clef F', 1.6], 'C-Clef': ['clef C', 2], 'Sharp': ['sign alone', 2], 'Flat': ['sign alone', 2], 'Natural': ['sign alone', 2] };
  const homus = join(folder, 'homus/HOMUS');
  for (const who of readdirSync(homus).map(Number).filter((w) => w && mine(w)).sort((a, b) => a - b)) {
    const all = readdirSync(join(homus, `${who}`)).sort().map((file) => {
      const [name, ...lines] = readFileSync(join(homus, `${who}`, file), 'utf8').split('\n').map((l) => l.trim()).filter(Boolean);
      return { name, strokes: lines.map((l) => l.split(';').filter(Boolean).map((p) => { const [x, y] = p.split(',').map(Number); return { x, y }; })).filter((s) => s.length) };
    }).filter((s) => s.strokes.length);
    const sp = middle(Object.entries(TALL).map(([name, tall]) => all.filter((s) => s.name === name).map((s) => { const b = boxOf(s.strokes); return (b.y1 - b.y0) / tall; })).filter((v) => v.length).map(middle));
    const count = new Map<string, number>();
    for (const s of all) {
      const at = AT[s.name];
      const n = count.get(s.name) ?? 0;
      count.set(s.name, n + 1);
      if (!at || n >= 4) continue;
      const r = rng(who * 977 + n * 31 + s.name.length);
      for (let i = 0; i < 4; i += 1) r();
      const b = boxOf(s.strokes);
      out.push({ group: at[0], name: s.name, who, strokes: move(s.strokes, 1 / sp, -b.x0 / sp, at[1] + between(r, -0.4, 0.4) - (b.y0 + b.y1) / 2 / sp), printed: [] });
    }
  }
  // Letters and numbers of UJI
  const letters = new Map<number, Map<string, Drawing[]>>();
  const lines = readFileSync(join(folder, 'uji.txt'), 'utf8').split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const m = /^WORD (\S+) \w+_W(\d+)-/.exec(lines[i]);
    if (!m || !mine(Number(m[2]))) continue;
    const n = Number(/\d+/.exec(lines[i + 1])![0]);
    const strokes = Array.from({ length: n }, (_v, k) => {
      const v = lines[i + 2 + k].split('#')[1].trim().split(/\s+/).map(Number);
      return Array.from({ length: v.length / 2 }, (_w, j) => ({ x: v[2 * j], y: v[2 * j + 1] }));
    });
    const of = letters.get(Number(m[2])) ?? new Map<string, Drawing[]>();
    letters.set(Number(m[2]), of);
    of.set(m[1], [...(of.get(m[1]) ?? []), strokes]);
  }
  const WORDS: [string, string[]][] = [
    ['dynamic p', ['p', 'p']], ['dynamic f', ['f', 'f']], ['dynamics of 2', ['mp', 'mf', 'pp', 'ff', 'sf', 'fp']],
    ['number', ['1', '2', '3', '4', '5']], ['letter', ['a', 'b', 'd', 'e', 'g', 'h', 'l', 'o', 'q', 't', 'y']], ['capital', ['A', 'B', 'C', 'D', 'E', 'F', 'G']],
    ['word', ['la', 'do', 'me', 'rit', 'cresc', 'dolce', 'Am', 'Dm', 'arco', 'tu']],
  ];
  for (const [who, of] of [...letters].sort((a, b) => a[0] - b[0])) {
    const tall = (list: string[]): number => middle(list.flatMap((c) => of.get(c) ?? []).map((d) => { const b = boxOf(d); return b.y1 - b.y0; }));
    const unit = tall(['a', 'c', 'e', 'o', 'n', 'u']);
    for (const [group, words] of WORDS) for (const [w, word] of words.entries()) {
      const r = rng(who * 1973 + w * 47 + group.length * 7);
      for (let i = 0; i < 4; i += 1) r();
      const size = between(r, 1, 1.7) * (group === 'number' ? 0.75 : 1);
      let x = 0;
      // (the pages they wrote on had lines: every letter is kept where it was over its own)
      const strokes: Drawing = [];
      for (const [c, char] of [...word].entries()) {
        const d = of.get(char)![(w + c) % of.get(char)!.length];
        const b = boxOf(d);
        // The base line: under the letter, but for the ones that go past it
        const low = 'pqgy'.includes(char) ? b.y0 + unit * 1.05 : b.y1;
        strokes.push(...move(d, size / unit, x - (b.x0 * size) / unit, (-low * size) / unit));
        x += ((b.x1 - b.x0) * size) / unit + between(r, 0.12, 0.45);
      }
      const place = r();
      const above = group === 'number' || group === 'capital' || word.length > 1 && /[A-Z]/.test(word);
      const y = place < 0.35 ? between(r, 2, 4) : above ? between(r, -2.4, -1) : between(r, 6.4, 8);
      const printed: Printed[] = place > 0.65 ? [{ id: 1, x: between(r, 0.2, 1), heads: [one(r, [1, 1.5, 2, 2.5, 3])], up: true, stem: null, base: 4, dots: 0 }] : [];
      for (const p of printed) p.stem = p.heads[0] > 2 ? { x: p.x + 0.55, tip: p.heads[0] - 3.5 } : ((p.up = false), { x: p.x - 0.55, tip: p.heads[0] + 3.5 });
      // (over or under all of the note)
      const top = printed.length ? Math.min(printed[0].heads[0], printed[0].stem!.tip) - 0.9 : 9;
      const foot = printed.length ? Math.max(printed[0].heads[0], printed[0].stem!.tip) + 1 + size * 1.8 : -9;
      out.push({ group, name: word, who, strokes: move(strokes, 1, 0, above ? Math.min(y, top) : Math.max(y, foot)), printed });
    }
  }
  for (const kind of ['squiggle', 'zigzag']) {
    const all = readFileSync(join(folder, `qd_${kind}.ndjson`), 'utf8').split('\n').slice(0, -1).map((l) => JSON.parse(l) as { drawing: number[][][] });
    all.filter((_d, i) => mine(i)).slice(0, 150).forEach((d, i) => {
      const r = rng(i * 7919 + kind.length);
      for (let k = 0; k < 4; k += 1) r();
      const strokes = d.drawing.map(([x, y]) => x.map((v, k) => ({ x: v, y: y[k] })));
      const k = between(r, 1.6, 4.5) / 255;
      const b = boxOf(strokes);
      out.push({ group: 'scribble', name: kind, who: i, strokes: move(strokes, k, 0, between(r, 0.5, 3.5) - ((b.y0 + b.y1) / 2) * k), printed: [] });
    });
  }
  // Real pages: each thing where it was written, among the notes that were there
  const pages = join(folder, `mus/${apart ? 'even' : 'odd'}.others.json`);
  type Note = { x: number; y: number; stem: [[number, number], [number, number]] | null };
  if (existsSync(pages)) for (const m of JSON.parse(readFileSync(pages, 'utf8')) as { who: number; group: string; name: string; strokes: [number, number][][]; notes: Note[] }[]) {
    const chords = new Map<string, Printed>();
    for (const n of m.notes) {
      const key = n.stem ? n.stem.join() : `${n.x}`;
      const up = !n.stem || Math.abs(n.stem[1][1] - n.y) < Math.abs(n.stem[0][1] - n.y);
      const p = chords.get(key) ?? { id: chords.size + 1, x: n.x, heads: [], up, stem: n.stem && { x: n.stem[0][0], tip: n.stem[up ? 0 : 1][1] }, base: n.stem ? 4 : 1, dots: 0 };
      p.heads.push(n.y);
      chords.set(key, p);
    }
    out.push({ group: `page: ${m.group}`, name: m.name, who: m.who, strokes: m.strokes.map((s) => s.map(([x, y]) => ({ x, y }))), printed: [...chords.values()].sort((a, b) => a.x - b.x) });
  }
  return out;
}

if (process.argv.slice(3).every((a) => a.startsWith('--'))) {
  const has = (name: string): boolean => process.argv.includes(`--${name}`);
  const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
  const groups = new Map<string, { n: number; wrong: number; offered: number; as: Map<string, number>; who: string[] }>();
  const dump: unknown[] = [];
  for (const s of strangers(process.argv[2], has('apart'))) {
    if (only && !s.group.includes(only)) continue;
    const g = groups.get(s.group) ?? { n: 0, wrong: 0, offered: 0, as: new Map<string, number>(), who: [] as string[] };
    groups.set(s.group, g);
    g.n += 1;
    const ink = s.strokes.map((points, id) => ({ id, points }));
    // As in the app: after the wait, and once more when the hand is still
    let read = readInk(ink, s.printed);
    if (!read.items.length) read = readInk(ink, s.printed, true);
    if (read.doubts.some((d) => d.choices.length)) g.offered += 1;
    if (!read.items.length) {
      dump.push({ ...s, as: '-' });
      continue;
    }
    g.wrong += 1;
    const as = read.items.map((i) => (i.type === 'note' ? `${i.printed !== undefined ? '+' : ''}n${i.base}${i.heads.length > 1 ? `(${i.heads.length})` : ''}` : i.type === 'rest' ? `r${i.base}` : i.type)).join(' ');
    g.as.set(as, (g.as.get(as) ?? 0) + 1);
    dump.push({ ...s, as });
    g.who.push(`${s.who}:${s.name}=${as}`);
  }
  const to = process.argv.find((a) => a.startsWith('--dump='))?.slice(7);
  if (to) writeFileSync(to, JSON.stringify(dump));
  const all = { n: 0, wrong: 0 };
  for (const [name, g] of groups) {
    all.n += g.n;
    all.wrong += g.wrong;
    console.log(`${name.padEnd(16)} ${String(g.n).padStart(4)}  written ${((100 * g.wrong) / g.n).toFixed(1).padStart(5)}%  asked with answers ${((100 * g.offered) / g.n).toFixed(1).padStart(5)}%`);
    if (has('why')) console.log(`      ${[...g.as].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${v}x ${k}`).join(' | ')}`);
    if (has('list')) console.log(g.who.join('  '));
  }
  console.log(`\nAll: ${((100 * all.wrong) / all.n).toFixed(1)}% written with no question, of ${all.n}`);
}
