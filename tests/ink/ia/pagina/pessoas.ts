// The files people sent from the page, as one file that `pages` measures. Their drawings stay out of this repository.
//   node tests/ink/run.mjs ia/pagina/pessoas <folder of files> <data folder>/mus/pessoas.json
//   node tests/ink/run.mjs pages <data folder>/mus --set=pessoas
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [folder, out] = process.argv.slice(2);
const asked = JSON.parse(readFileSync('tests/ink/ia/pagina/compassos.json', 'utf8')) as any[];
const all: any[] = [];
const seen = new Set<string>();
for (const name of readdirSync(folder).sort()) {
  let got: any;
  try { got = JSON.parse(readFileSync(join(folder, name), 'utf8')); } catch { console.log(`${name}: not a file of the page`); continue; }
  if (got?.kind !== 'melodraft-desenhar' || got.version !== 1) { console.log(`${name}: not a file of the page`); continue; }
  if (seen.has(got.id)) { console.log(`${name}: the same person again, left out`); continue; }
  seen.add(got.id);
  let [drawn, by] = [0, new Set<string>()];
  for (const m of got.measures) {
    const want = asked.find((a) => a.id === m.measure);
    if (!want || !m.strokes.length) continue;
    drawn += 1;
    const strokes = m.strokes.map((s: any, id: number) => {
      by.add(s.by);
      const pts = s.pts.map((p: number[]) => [p[0], p[1]]);
      return { of: '?', id, box: [Math.min(...pts.map((p: number[]) => p[0])), Math.min(...pts.map((p: number[]) => p[1])), Math.max(...pts.map((p: number[]) => p[0])), Math.max(...pts.map((p: number[]) => p[1]))], pts };
    });
    all.push({ who: seen.size, page: asked.indexOf(want) + 1, staff: 0, at: 0, voices: 1, order: true, truth: want.items.map((t: any) => ({ ...t, beam: t.beam ? [t.beam] : [], ...(t.type === 'note' ? { acc: t.heads.map((_h: number, k: number) => t.acc?.[k] ?? null) } : {}) })), arcs: (want.arcs ?? []).map((a: any) => ({ kind: a.kind, from: a.from, to: a.to })), strokes });
  }
  console.log(`${name}: person ${seen.size}, ${drawn} of ${asked.length} measures, with ${[...by].join(' and ')}`);
}
writeFileSync(out, JSON.stringify(all));
console.log(`${seen.size} people, ${all.length} measures`);
