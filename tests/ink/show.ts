// Draws a measure of a hand with what the reader made of it: node tests/ink/run.mjs show <seed> [--apart] > /tmp/x.svg
import { apart, writeApart } from './handsApart';
import { hand, measure, write, type Truth } from './hands';
import { check } from './score';

const seeds = process.argv.slice(2).filter((a) => !a.startsWith('--')).map(Number);
const separate = process.argv.includes('--apart');
const rows = seeds.map((seed, row) => {
  const truth: Truth[] = measure(seed);
  const strokes = separate ? writeApart(apart(seed), truth) : write(hand(seed), truth);
  const { reading, errors } = check(truth, strokes);
  const K = 22;
  const y0 = row * 260 + 110;
  const kind = new Map<number, string>();
  for (const s of reading.waiting) kind.set(s, '#999');
  for (const d of reading.doubts) for (const s of d.strokes) kind.set(s, '#c60');
  const colors = ['#0645ad', '#0a7d32', '#8a1fb5', '#b01030'];
  reading.items.forEach((it, i) => it.strokes.forEach((s) => kind.set(s, colors[i % 4])));
  const lines = [0, 1, 2, 3, 4].map((l) => `<path d="M0 ${y0 + l * K}H1700" stroke="#bbb"/>`).join('');
  const ink = strokes.map((s, i) => `<path d="M${s.map((p) => `${(p.x * K).toFixed(1)} ${(y0 + p.y * K).toFixed(1)}`).join('L')}" fill="none" stroke="${kind.get(i) ?? 'red'}" stroke-width="2.5" stroke-linecap="round"/><text x="${s[0].x * K}" y="${y0 + s[0].y * K - 4}" font-size="8" fill="#888">${i}</text>`).join('');
  const words = reading.items.map((it) => (it.type === 'tie' || it.type === 'slur' ? '' : `<text x="${it.x * K - 10}" y="${y0 + 130}" font-size="13">${it.type === 'rest' ? 'r' : 'n'}${it.base}${it.dots ? '.' : ''}${it.type === 'note' ? it.heads.map((h) => h.sign?.[0] ?? '').join('') : ''}</text>`)).join('');
  return `${lines}${ink}${words}<text x="4" y="${y0 - 90}" font-size="13">${seed}: ${errors.join('; ')}</text>`;
});
console.log(`<svg xmlns="http://www.w3.org/2000/svg" width="1700" height="${seeds.length * 260 + 20}" style="background:#fff">${rows.join('')}</svg>`);
