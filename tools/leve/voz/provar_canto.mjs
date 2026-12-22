// Item L26e1: runs cantar.mjs over the recordings of montar_canto.py and counts the notes.
//   PITCHY=<.../pitchy/index.js> node provar_canto.mjs ouvir <work dir> <part> <parts>      (what is heard, kept in <work dir>/ouvido)
//   node provar_canto.mjs contar <work dir> [--half treino|prova] [--group canta|toca] [--each] [--rules '{"dip":5}']
//   PITCHY=... node provar_canto.mjs tons        (pure tones, silence and noise)
//   PITCHY=... node provar_canto.mjs fala <index.json>      (how much is written from people talking)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { compare } from './comparar.mjs';
import { follow, listen, tuning } from './cantar.mjs';

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const name = (midi) => NAMES[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);

export function readWav(path) {
  const file = readFileSync(path);
  let at = 12;
  let rate = 0;
  while (file.toString('latin1', at, at + 4) !== 'data') {
    if (file.toString('latin1', at, at + 4) === 'fmt ') rate = file.readUInt32LE(at + 12);
    at += 8 + file.readUInt32LE(at + 4);
  }
  const size = Math.min(file.readUInt32LE(at + 4), file.length - at - 8) >> 1;
  const audio = new Float32Array(size);
  for (let i = 0; i < size; i++) audio[i] = file.readInt16LE(at + 8 + 2 * i) / 32768;
  return { audio, rate };
}

/** Which note of `b` each note of `a` is in time, one to one, the closest first; -1 for none. */
function pair(a, b) {
  const all = [];
  a.forEach((x, i) =>
    b.forEach((y, j) => {
      const both = Math.min(x.until, y.until) - Math.max(x.start, y.start);
      const shorter = Math.min(x.until - x.start, y.until - y.start);
      if (both >= 0.5 * shorter && both > 0) all.push([both / (Math.max(x.until, y.until) - Math.min(x.start, y.start)), i, j]);
    }),
  );
  const out = a.map(() => -1);
  const taken = new Set();
  for (const [, i, j] of all.sort((x, y) => y[0] - x[0])) if (out[i] < 0 && !taken.has(j)) (out[i] = j), taken.add(j);
  return out;
}

const spans = (notes) => notes.map(([start, midi, long]) => ({ start, until: start + long, midi, long }));

/** One recording's counts. `tuned`: the person's own tuning taken off, as the app would after a first note. */
export function score(row, notes, tuned) {
  const wanted = row.notes.map(spans);
  const got = notes.map((note) => ({ ...note, long: note.until - note.start }));
  const theirs = row.group === 'canta' ? tuning(wanted.flat()) : 0;
  let mine = tuned && got.length ? tuning(got) : 0;
  if (tuned) mine -= Math.round(mine - theirs);
  const want = wanted.map((list) => list.map((note) => Math.round(note.midi - theirs)));
  const wrote = got.map((note) => Math.round(note.midi - mine));
  const c = { agreed: 0, right: 0, octave: 0, wrong: 0, missed: 0, again: 0, againMissed: 0, written: got.length, extra: 0, late: [], far: [], lengths: [[0, 0], [0, 0], [0, 0]] };
  const matches = wanted.map((list) => pair(list, got));
  const both = wanted[1] ? pair(wanted[0], wanted[1]) : wanted[0].map((_, i) => i);
  wanted[0].forEach((note, i) => {
    if (both[i] < 0 || (wanted[1] && want[1][both[i]] !== want[0][i])) return;
    c.agreed++;
    const length = c.lengths[note.long < 0.15 ? 0 : note.long < 0.3 ? 1 : 2];
    length[1]++;
    const repeated = i > 0 && want[0][i - 1] === want[0][i];
    if (repeated) c.again++;
    const j = matches[0][i] >= 0 || !wanted[1] ? matches[0][i] : matches[1][both[i]];
    if (j < 0) {
      c.missed++;
      if (repeated) c.againMissed++;
    } else if (wrote[j] === want[0][i]) {
      c.right++;
      length[0]++;
      c.late.push(got[j].sure - note.start);
    } else if ((wrote[j] - want[0][i]) % 12 === 0) c.octave++;
    else c.wrong++, c.far.push(wrote[j] - want[0][i]);
  });
  const known = new Set(matches.flat());
  c.extra = got.filter((_, j) => !known.has(j)).length;
  // As a list, the way the speech test counts: the detector against each annotator, and one annotator against the other
  c.list = want.map((list) => compare(list.map(name), wrote.map(name)));
  c.people = want[1] ? compare(want[0].map(name), want[1].map(name)) : null;
  return c;
}

const pct = (a, b) => `${((100 * a) / Math.max(1, b)).toFixed(1)}%`;

export function summary(list) {
  const sum = (key) => list.reduce((total, c) => total + c[key], 0);
  const late = list.flatMap((c) => c.late).sort((a, b) => a - b);
  const right = sum('right');
  const listed = (pick) => {
    const all = list.map(pick).filter(Boolean);
    const add = (key) => all.reduce((total, c) => total + c[key], 0);
    const notes = add('right') + add('duration') + add('wrong') + add('missed');
    return all.length ? `${pct(add('right'), notes)} (+${pct(add('extra'), notes)})` : '-';
  };
  return {
    right: right / sum('agreed'),
    extra: sum('extra') / sum('written'),
    text:
      `right ${pct(right, sum('agreed'))}  octave ${pct(sum('octave'), sum('agreed'))}  wrong ${pct(sum('wrong'), sum('agreed'))}  missed ${pct(sum('missed'), sum('agreed'))} ` +
      `(repeated ${pct(sum('againMissed'), sum('again'))} of ${sum('again')})  extra ${pct(sum('extra'), sum('written'))}  of ${sum('agreed')} notes; ` +
      `by length (under 0.15 s, to 0.3 s, over) ${[0, 1, 2].map((k) => pct(list.reduce((t, c) => t + c.lengths[k][0], 0), list.reduce((t, c) => t + c.lengths[k][1], 0))).join(' ')}; ` +
      `written after ${(1000 * (late[late.length >> 1] ?? 0)).toFixed(0)} ms, 9 of 10 in ${(1000 * (late[Math.floor(late.length * 0.9)] ?? 0)).toFixed(0)} ms; ` +
      `as a list ${listed((c) => c.list[0])}, second ${listed((c) => c.list[1])}, people between them ${listed((c) => c.people)}`,
  };
}

export const heardOf = (work, row) => JSON.parse(readFileSync(`${work}/ouvido/${basename(row.file)}.json`, 'utf8')).map(([time, midi, clarity, db]) => ({ time, midi, clarity, db }));

async function main([what, ...args]) {
  const option = (key) => (args.includes(key) ? args.splice(args.indexOf(key), 2)[1] : null);
  const rules = JSON.parse(option('--rules') ?? '{}');
  const pitchy = what === 'contar' ? null : (await import(process.env.PITCHY)).PitchDetector;
  if (what === 'ouvir') {
    const [work, part, parts] = args;
    mkdirSync(`${work}/ouvido`, { recursive: true });
    const rows = JSON.parse(readFileSync(`${work}/index.json`, 'utf8')).filter((_, i) => i % parts === Number(part));
    const begun = performance.now();
    let seconds = 0;
    for (const row of rows) {
      const out = `${work}/ouvido/${basename(row.file)}.json`;
      if (existsSync(out)) continue;
      const { audio, rate } = readWav(row.file);
      seconds += audio.length / rate;
      const heard = listen(pitchy, audio, rate);
      writeFileSync(out, JSON.stringify(heard.map((one) => [+one.time.toFixed(4), +one.midi.toFixed(3), +one.clarity.toFixed(3), +one.db.toFixed(1)])));
    }
    console.log(`${rows.length} files, ${seconds.toFixed(0)} s of sound in ${((performance.now() - begun) / 1000).toFixed(0)} s`);
  } else if (what === 'contar') {
    const half = option('--half');
    const group = option('--group');
    const each = args.includes('--each');
    const [work] = args;
    const table = new Map();
    for (const row of JSON.parse(readFileSync(`${work}/index.json`, 'utf8'))) {
      if ((half && row.half !== half) || (group && row.group !== group)) continue;
      const notes = follow(heardOf(work, row), rules);
      for (const tuned of row.group === 'canta' ? [true, false] : [false]) {
        const c = score(row, notes, tuned);
        const key = `${row.half} ${row.group}${tuned ? ' afinado' : ''} ${row.place}`;
        const keys = each && row.place === 'limpo' && (tuned || row.group === 'toca') ? [key, `  ${key} ${row.group === 'canta' ? row.name : row.who}`] : [key];
        for (const k of keys) table.set(k, [...(table.get(k) ?? []), c]);
      }
    }
    for (const [key, list] of [...table].sort((a, b) => a[0].trim().localeCompare(b[0].trim()))) console.log(`${key.padEnd(28)} ${summary(list).text}`);
  } else if (what === 'fala') {
    const rows = JSON.parse(readFileSync(args[0], 'utf8'));
    let seconds = 0;
    let notes = 0;
    let touched = 0;
    for (const row of rows) {
      const { audio, rate } = readWav(row.file);
      const found = follow(listen(pitchy, audio, rate), rules).length;
      seconds += audio.length / rate;
      notes += found;
      touched += found > 0;
    }
    console.log(`${rows.length} files, ${seconds.toFixed(0)} s of talk: ${touched} wrote something, ${notes} notes, ${(notes / (seconds / 60)).toFixed(0)} a minute`);
  } else if (what === 'tons') {
    const rate = 44100;
    let wrong = 0;
    for (let midi = 36; midi <= 96; midi++) {
      const hertz = 440 * 2 ** ((midi - 69) / 12);
      const audio = new Float32Array(rate).map((_, i) => (i < rate / 5 || i > rate * 0.8 ? 0 : 0.2 * [1, 0.5, 0.3].reduce((sum, level, k) => sum + level * Math.sin((2 * Math.PI * hertz * (k + 1) * i) / rate), 0)));
      const notes = follow(listen(pitchy, audio, rate), rules);
      if (notes.length !== 1 || Math.round(notes[0].midi) !== midi) wrong++, console.log(name(midi), notes.map((note) => note.midi.toFixed(2)));
    }
    console.log(`tones C2 to C7: ${61 - wrong} of 61 right`);
    console.log(`silence: ${follow(listen(pitchy, new Float32Array(rate * 3), rate), rules).length} notes; noise: ${follow(listen(pitchy, new Float32Array(rate * 10).map(() => 0.2 * (Math.random() - 0.5)), rate), rules).length} notes`);
  }
}
if (process.argv[1]?.endsWith('provar_canto.mjs')) await main(process.argv.slice(2));
