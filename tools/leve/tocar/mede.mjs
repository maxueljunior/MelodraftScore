// How well "Play and write" (item L71) reads what a simulated pianist plays (pianista.mjs), against the score played
// (pecas.mjs): the notes, their starts, their figures and the rests that nobody wrote.
//   node tools/leve/tocar/mede.mjs [ajuste|prova] [--seeds 6] [--by piece|level|tempo] [--show piece level bpm]
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { AJUSTE, notesOf, PROVA } from './pecas.mjs';
import { NIVEIS, play } from './pianista.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const work = mkdtempSync(join(tmpdir(), 'tocar-'));
const outfile = join(work, 'rhythm.mjs');
await build({ entryPoints: [join(root, 'leve/src/live/liveRhythm.ts')], bundle: true, format: 'esm', outfile, logLevel: 'error' });
const { Rhythm, TUNE, WAIT_MS } = await import(pathToFileURL(outfile).href);
rmSync(work, { recursive: true, force: true });

const args = process.argv.slice(2);
if (process.env.TUNE) Object.assign(TUNE, JSON.parse(process.env.TUNE));
const flag = (name, def) => (args.includes(name) ? args[args.indexOf(name) + 1] : def);
const set = args[0] === 'prova' ? PROVA : AJUSTE;
const seeds = Number(flag('--seeds', 6));
const TEMPOS = [60, 80, 100, 120, 140];

/** The keys given to the reader measure after measure, as the app does, and what it wrote as notes from the start */
export function write(piece, keys, bpm, choices = { least: 16, triplets: true }, staves = piece.staves.length) {
  const { bar, measures, beat } = notesOf(piece);
  const ms = 60000 / bpm / 480;
  const rhythm = new Rhythm(choices);
  const out = [];
  let left = [];
  let given = -Infinity;
  const all = keys.map((k) => ({ pitch: k.pitch, staff: k.staff, on: k.on / ms, off: k.off / ms }));
  for (let m = 0; m <= measures; m += 1) {
    const from = m * bar;
    const to = from + bar;
    const now_ = to + WAIT_MS / ms;
    const now = all.filter((k) => k.on >= given && k.on < now_).map((k) => ({ ...k, on: k.on - from, off: k.off > now_ ? null : k.off - from }));
    given = now_;
    // (what waited from the measure before is up by now, or still down)
    for (const k of left) {
      const key = all.find((a) => a.pitch === k.pitch && a.staff === k.staff && a.off > from && (k.on === -Infinity ? a.on < from + 1 : Math.abs(a.on - from - k.on) < 1));
      k.off = key ? (key.off > now_ ? null : key.off - from) : (k.off ?? 0);
    }
    const read = rhythm.read([...left, ...now], { ticks: bar, beat, ms }, staves);
    left = read.next;
    read.staves.forEach((sounds, staff) => {
      for (const s of sounds) {
        for (const pitch of s.pitches) {
          const tied = s.from.includes(pitch) && out.findLast((n) => n.pitch === pitch && n.staff === staff);
          if (tied && tied.at + tied.ticks === from + s.at) tied.ticks += s.ticks;
          else out.push({ staff, pitch, at: from + s.at, ticks: s.ticks });
        }
      }
    });
  }
  return out;
}

const restsOf = (notes, staff, end) => {
  const list = notes.filter((n) => n.staff === staff).sort((a, b) => a.at - b.at);
  const rests = [];
  let at = 0;
  for (const n of list) {
    if (n.at > at) rests.push(at);
    at = Math.max(at, n.at + n.ticks);
  }
  if (at < end) rests.push(at);
  return rests;
};

export function compare(piece, got) {
  const { notes, bar, measures } = notesOf(piece);
  const free = new Set(got);
  const sum = { notes: notes.length, there: 0, starts: 0, figures: 0, more: 0, rests: 0, falseRests: 0 };
  for (const note of notes) {
    // (the same note, the nearest one)
    const near = [...free].filter((g) => g.pitch === note.pitch && g.staff === note.staff && Math.abs(g.at - note.at) < 480).sort((a, b) => Math.abs(a.at - note.at) - Math.abs(b.at - note.at))[0];
    if (!near) continue;
    free.delete(near);
    sum.there += 1;
    if (Math.abs(near.at - note.at) < 1) {
      sum.starts += 1;
      if (Math.abs(near.ticks - note.ticks) < 1) sum.figures += 1;
    }
  }
  sum.more = free.size;
  piece.staves.forEach((_, staff) => {
    const real = new Set(restsOf(notes, staff, bar * measures));
    sum.rests += real.size;
    sum.falseRests += restsOf(got, staff, bar * measures).filter((at) => !real.has(at)).length;
  });
  return sum;
}

const add = (a, b) => Object.fromEntries(Object.keys(b).map((k) => [k, (a?.[k] ?? 0) + b[k]]));
const pct = (a, b) => `${((100 * a) / b).toFixed(1)}%`.padStart(7);
const line = (name, s) => console.log(`${name.padEnd(22)} ${String(s.notes).padStart(6)} notes  there ${pct(s.there, s.notes)}  starts ${pct(s.starts, s.notes)}  figures ${pct(s.figures, s.notes)}  more ${pct(s.more, s.notes)}  rests nobody wrote ${pct(s.falseRests, s.notes)}`);

const show = args.indexOf('--show');
if (show >= 0) {
  const [name, level, bpm] = args.slice(show + 1);
  const piece = [...AJUSTE, ...PROVA].find((p) => p.name === name);
  const { notes, bar } = notesOf(piece);
  const got = write(piece, play(notesOf(piece), Number(bpm), level, 1), Number(bpm));
  const say = (list, staff) => list.filter((n) => n.staff === staff).sort((a, b) => a.at - b.at || a.pitch - b.pitch).map((n) => `${n.at % bar ? '' : '| '}${n.pitch}@${n.at % bar}:${n.ticks}`).join(' ');
  piece.staves.forEach((_, staff) => console.log(`score   ${say(notes, staff)}\nwritten ${say(got, staff)}\n`));
} else {
  const by = new Map();
  for (const piece of set) {
    const score = notesOf(piece);
    for (const level of Object.keys(NIVEIS)) {
      for (const bpm of TEMPOS) {
        for (let seed = 1; seed <= seeds; seed += 1) {
          const sum = compare(piece, write(piece, play(score, bpm, level, seed * 7919 + bpm), bpm));
          for (const key of [level, `${level} ${bpm}`, `${piece.name} ${level}`]) by.set(key, add(by.get(key), sum));
        }
      }
    }
  }
  for (const level of Object.keys(NIVEIS)) line(level, by.get(level));
  console.log('');
  for (const level of Object.keys(NIVEIS)) for (const bpm of TEMPOS) line(`${level} ${bpm}`, by.get(`${level} ${bpm}`));
  console.log('');
  for (const piece of set) for (const level of Object.keys(NIVEIS)) line(`${piece.name} ${level}`, by.get(`${piece.name} ${level}`));
}
