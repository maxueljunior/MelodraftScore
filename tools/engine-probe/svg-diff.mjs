// Compares SVG pages as sets of lines, so a change of drawing order doesn't count as a difference.
// Lines that differ are paired by class and order to report how far their numbers moved.
// Usage: node tools/engine-probe/svg-diff.mjs <realDir> <webDir> <score> [score...]
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const [realDir, webDir, ...scores] = process.argv.slice(2);
const classOf = (line) => /class="([^"]+)"/.exec(line)?.[1] ?? '(no class)';
const numbers = (line) => (line.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);

function onlyIn(a, b) {
  const counts = new Map();
  for (const line of b) counts.set(line, (counts.get(line) ?? 0) + 1);
  return a.filter((line) => {
    const n = counts.get(line) ?? 0;
    if (n > 0) counts.set(line, n - 1);
    return n === 0;
  });
}

for (const score of scores) {
  const stats = new Map();
  let total = 0;
  let sameOrder = 0;
  for (let p = 1; existsSync(join(realDir, `${score}-${p}.svg`)); p++) {
    const real = readFileSync(join(realDir, `${score}-${p}.svg`), 'utf8').split(/\r?\n/);
    const web = readFileSync(join(webDir, `${score}-${p}.svg`), 'utf8').split(/\r?\n/);
    total += real.length;
    sameOrder += real.filter((line, i) => line === web[i]).length;
    const a = onlyIn(real, web).filter((l) => !l.startsWith('<title>'));
    const b = onlyIn(web, real).filter((l) => !l.startsWith('<title>'));
    const byClass = (lines) => {
      const m = new Map();
      for (const l of lines) m.set(classOf(l), [...(m.get(classOf(l)) ?? []), l]);
      return m;
    };
    const [ma, mb] = [byClass(a), byClass(b)];
    for (const c of new Set([...ma.keys(), ...mb.keys()])) {
      const s = stats.get(c) ?? { real: 0, web: 0, comparable: 0, maxDelta: 0, example: null };
      const [la, lb] = [ma.get(c) ?? [], mb.get(c) ?? []];
      s.real += la.length;
      s.web += lb.length;
      for (let i = 0; i < Math.min(la.length, lb.length); i++) {
        const [x, y] = [numbers(la[i]), numbers(lb[i])];
        if (x.length !== y.length) continue;
        s.comparable++;
        const d = Math.max(...x.map((v, j) => Math.abs(v - y[j])));
        if (d > s.maxDelta) {
          s.maxDelta = d;
          s.example = { page: p, real: la[i].slice(0, 140), web: lb[i].slice(0, 140) };
        }
      }
      stats.set(c, s);
    }
  }
  console.log(`== ${score}: ${sameOrder} of ${total} lines match in the same position`);
  for (const [c, s] of stats) {
    console.log(`  ${c}: ${s.real} real and ${s.web} web lines have no exact match; ${s.comparable} pairable, max number moved ${s.maxDelta.toFixed(3)}`);
    if (s.example) console.log(`    real ${s.example.real}\n    web  ${s.example.web}`);
  }
}
