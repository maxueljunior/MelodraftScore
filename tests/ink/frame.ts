// The barlines and the time signatures drawn by hand (leve/src/ink/inkFrame.ts), measured: the ones of HOMUS (see homus.ts:
// its drawings are only read here), where they must be seen, and measures of notes made by code, where there are none.
//   node tests/ink/run.mjs frame <folder>/HOMUS [--apart] [--list]
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { barsOf, meterOf } from '../../leve/src/ink/inkFrame';
import type { Pt } from '../../leve/src/ink/inkShapes';
import { hand, measure, write } from './hands';
import { scene } from './people';

const [folder] = process.argv.slice(2);
const has = (name: string): boolean => process.argv.includes(`--${name}`);
const WANT: Record<string, string> = { '2-2-Time': '2/2', '2-4-Time': '2/4', '3-4-Time': '3/4', '3-8-Time': '3/8', '4-4-Time': '4/4', '6-8-Time': '6/8', '9-8-Time': '9/8', '12-8-Time': '12/8', 'Common-Time': '4/4', 'Cut-Time': '2/2' };
const count = new Map<string, Map<string, number>>();
const add = (name: string, got: string): void => {
  const of = count.get(name) ?? count.set(name, new Map()).get(name)!;
  of.set(got, (of.get(got) ?? 0) + 1);
};
const boxOf = (p: Pt[]): number[] => [Math.min(...p.map((q) => q.x)), Math.min(...p.map((q) => q.y)), Math.max(...p.map((q) => q.x)), Math.max(...p.map((q) => q.y))];
const way = (...p: [number, number][]): Pt[] => p.slice(1).flatMap(([x, y], i) => Array.from({ length: 13 }, (_v, k) => ({ x: p[i][0] + ((x - p[i][0]) * k) / 12, y: p[i][1] + ((y - p[i][1]) * k) / 12 })).slice(i ? 1 : 0));
for (const who of readdirSync(folder).map(Number).filter((w) => w && (w % 2 === 0) === has('apart'))) {
  for (const file of readdirSync(join(folder, `${who}`)).sort()) {
    const [name, ...lines] = readFileSync(join(folder, `${who}`, file), 'utf8').split('\n').map((l) => l.trim()).filter(Boolean);
    if (!WANT[name] && name !== 'Barline') continue;
    const strokes = lines.map((l) => l.split(';').filter(Boolean).map((p) => { const [x, y] = p.split(',').map(Number); return { x, y }; })).filter((s) => s.length);
    const [x0, y0, , y1] = boxOf(strokes.flat());
    // Over the staff, a little more or less, with a note after it
    const tall = name === 'Common-Time' ? 2.2 : name === 'Cut-Time' ? 3 : 4 + ((who * 7 + file.length) % 5) * 0.2 - 0.3;
    const k = tall / Math.max(1, y1 - y0);
    const drawn = strokes.map((s) => s.map((p) => ({ x: 1 + (p.x - x0) * k, y: 2 + (p.y - (y0 + y1) / 2) * k })));
    const right = boxOf(drawn.flat())[2];
    const note = [way([right + 1.6, 2.3], [right + 2.5, 1.8]), way([right + 2.5, 1.9], [right + 2.5, -1.4])];
    if (name === 'Barline') {
      if (strokes.length > 1) continue;
      const ink = [...note.map((s) => s.map((p) => ({ x: p.x - right - 2.2, y: p.y }))), ...drawn, ...note].map((points, id) => ({ id, points }));
      add(name, String(barsOf(ink).length));
    } else {
      const got = meterOf([...drawn, ...note].map((points, id) => ({ id, points })));
      add(name, got ? (got.or.length && [got, ...got.or].some((m) => `${m.num}/${m.den}` === WANT[name]) ? 'asked' : got.strokes.length === drawn.length ? `${got.num}/${got.den}` : 'strokes') : '-');
      if (has('list') && got && `${got.num}/${got.den}` !== WANT[name]) console.log(name, who, file, got.num, got.den, got.cost.toFixed(2));
    }
  }
}
const [all, seen, wrong] = [0, 0, 0];
const sum = { all, seen, wrong };
for (const [name, of] of [...count].sort()) {
  const n = [...of.values()].reduce((a, b) => a + b, 0);
  const right = of.get(WANT[name] ?? '1') ?? 0;
  if (WANT[name]) [sum.all, sum.seen, sum.wrong] = [sum.all + n, sum.seen + right, sum.wrong + n - right - (of.get('-') ?? 0) - (of.get('asked') ?? 0)];
  console.log(name.padEnd(12), String(n).padStart(4), `seen ${((100 * right) / n).toFixed(1)}%`, [...of].filter(([g]) => g !== (WANT[name] ?? '1')).sort((a, b) => b[1] - a[1]).map(([g, c]) => `${g}:${c}`).join(' '));
}
console.log(`Time signatures: ${((100 * sum.seen) / sum.all).toFixed(1)}% seen as they are, ${((100 * sum.wrong) / sum.all).toFixed(1)}% as another (the rest is asked, or not seen), of ${sum.all}`);
// Notes, rests and accidentals, with no barline and no time signature among them
const none = { n: 0, bars: 0, meters: 0 };
const look = (strokes: Pt[][]): void => {
  const ink = strokes.map((points, id) => ({ id, points }));
  none.n += 1;
  if (barsOf(ink).length) none.bars += 1;
  const m = meterOf(ink);
  if (m) { none.meters += 1; if (has('list')) console.log('notes as', m.num, m.den, m.cost.toFixed(2)); }
};
for (let seed = 1; seed <= 400; seed += 1) {
  look(scene(seed).strokes);
  const h = hand(seed);
  look(write(h, measure(seed)));
}
console.log(`Measures with neither: ${none.n}; a barline seen in ${none.bars}, a time signature in ${none.meters}`);
