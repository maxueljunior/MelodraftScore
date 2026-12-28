// Measures the reader: node tests/ink/run.mjs measure [hands] [from]        the hands it was built with
//                      node tests/ink/run.mjs measure --people [hands]     people in a hurry (people.ts)
//                      node tests/ink/run.mjs measure --apart [hands]      the ones kept apart, for the final number only
import { apart, writeApart } from './handsApart';
import { hand, measure, write } from './hands';
import { scene } from './people';
import { check, type Count } from './score';

const args = process.argv.slice(2);
const separate = args.includes('--apart');
const people = args.includes('--people');
const [many, from] = args.filter((a) => !a.startsWith('--')).map(Number);
const total = new Map<string, Count>();
const errors = new Map<string, number>();
const bad: number[] = [];
let took = 0;
for (let i = 0; i < (many || 400); i += 1) {
  const seed = (from || (separate ? 500_000 : 1)) + i;
  const hurried = people ? scene(seed) : null;
  const truth = hurried?.truth ?? measure(seed);
  const strokes = hurried?.strokes ?? (separate ? writeApart(apart(seed), truth) : write(hand(seed), truth));
  const start = performance.now();
  const result = check(truth, strokes, hurried?.slurs);
  took = Math.max(took, performance.now() - start);
  if (result.errors.length) bad.push(seed);
  for (const e of result.errors) errors.set(e.replace(/-?\d+(\.\d)?(?=[,\]a-z])/g, (m, _d, at) => (e[at - 1] === 'n' || e[at - 1] === 'r' ? m : 'y')), (errors.get(e) ?? 0) + 1);
  for (const [name, c] of [...result.counts, ['tie', result.ties] as const, ['slur', result.slurs] as const]) {
    const t = total.get(name) ?? { right: 0, wrong: 0, asked: 0 };
    total.set(name, { right: t.right + c.right, wrong: t.wrong + c.wrong, asked: t.asked + c.asked });
  }
}
const sum = { right: 0, wrong: 0, asked: 0 };
for (const [name, c] of [...total].sort()) {
  const n = c.right + c.wrong + c.asked;
  sum.right += c.right;
  sum.wrong += c.wrong;
  sum.asked += c.asked;
  console.log(`${name.padEnd(28)} ${String(n).padStart(5)}  right ${((100 * c.right) / Math.max(1, c.right + c.wrong)).toFixed(1).padStart(5)}%  asked ${((100 * c.asked) / Math.max(1, n)).toFixed(1).padStart(5)}%  wrong ${c.wrong}`);
}
const n = sum.right + sum.wrong + sum.asked;
console.log(`\nOf what it turned into music: ${((100 * sum.right) / (sum.right + sum.wrong)).toFixed(2)}% right. Asked or waiting: ${((100 * sum.asked) / n).toFixed(2)}%. Items: ${n}. Slowest measure: ${took.toFixed(0)} ms`);
if (args.includes('--errors')) {
  for (const [e, k] of [...errors].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(k, e);
  console.log('seeds', bad.slice(0, 40).join(' '));
}
