// Item L26a1: the notes said in rhythm (falar.py's `ritmo`), with the metronome's beat known: does each word's start give
// the note's duration back? A duration is the distance to the next note's start, to the nearest eighth.
//   node ritmo.mjs <heard.json ...>
import { readFileSync } from 'node:fs';
const LEAD = 0.25; // the silence falar.py puts before
const table = new Map();
for (const row of process.argv.slice(2).flatMap((file) => JSON.parse(readFileSync(file, 'utf8')))) {
  if (row.group !== 'ritmo') continue;
  const eighth = 30 / row.bpm;
  const at = [];
  row.rhythm.reduce((sum, length) => (at.push(sum), sum + length), 0);
  const heard = row.heard.filter(([word]) => word !== '[unk]');
  const t = table.get(row.place) ?? table.set(row.place, { notes: 0, names: 0, placed: 0, whole: 0, lines: 0, errors: [] }).get(row.place);
  t.lines++;
  // Each word heard to the note whose place is nearest, one to one
  const found = new Array(at.length).fill(null);
  const late = heard.map(([, , start]) => start - LEAD);
  for (let i = 0; i < heard.length; i++) {
    const k = Math.round(late[i] / eighth);
    const n = at.indexOf(k);
    const near = at.reduce((best, a, j) => (Math.abs(late[i] - a * eighth) < Math.abs(late[i] - at[best] * eighth) ? j : best), 0);
    t.errors.push(late[i] - at[near] * eighth);
    if (n >= 0 && !found[n]) found[n] = heard[i][0];
  }
  let whole = heard.length === at.length;
  row.names.forEach((name, i) => {
    t.notes++;
    if (found[i]) t.placed++;
    if (found[i] === name.toLowerCase()) t.names++;
    else whole = false;
  });
  t.whole += whole;
}
for (const [place, t] of table) {
  t.errors.sort((a, b) => a - b);
  const at = (q) => `${Math.round(1000 * t.errors[Math.floor(q * (t.errors.length - 1))])} ms`;
  console.log(`${place.padEnd(6)} a note heard at its place ${((100 * t.placed) / t.notes).toFixed(1)}%, with its name ${((100 * t.names) / t.notes).toFixed(1)}%, whole lines ${t.whole}/${t.lines}; the start is off by ${at(0.05)} to ${at(0.95)}, median ${at(0.5)}`);
}
