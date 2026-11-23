// Item L5e of docs/LEVE.md: the sound against the desktop app's, sample by sample.
//   node tools/leve/check-sound-real.mjs [score ...]
//
// Needs MuseScore Studio 4.7.6 installed (Windows). Each score is exported to WAV (44100 Hz, 32-bit float, the
// app's defaults) twice: by the desktop app (MuseScore4.exe -o x.wav) and by the light version's export (the two
// engines in Node, tools/leve/check-sound.mjs with export=wav, as File > Export makes it in the page; the page plays
// the same sound, sample by sample, in blocks of 128: item L6c). Both use MS Basic: the desktop app plays Muse Sounds
// only with the MuseSampler library, and its log says when it is missing (checked here). The files go to
// .cache/leve/sound-real/. Each pair must have the same length and differ by no more than 1e-4 (-80 dB) in any sample:
// both apps compute the same thing, and only the rounding of the floats differs (wasm against x64).
// Also prints tools/engine-probe/compare-audio.mjs's view of each pair (loudness, envelope, pitch classes).
// Without scores: the playback fixtures, triumph, MuseScore's test of swing given by staff and system texts, and its
// test of a capo (both were not applied before item L5e), a grace note under sfpp (item L5s), and notes with two
// articulations that the audio engine goes through (item L5t).
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cacheDir } from './engine.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const MUSESCORE = 'C:\\Program Files\\MuseScore 4\\bin\\MuseScore4.exe';
const OUT = join(cacheDir, 'sound-real');
const LOGS = join(process.env.LOCALAPPDATA ?? '', 'MuseScore/MuseScore4/logs');
const MAX_DIFFERENCE = 1e-4;

if (!existsSync(MUSESCORE)) {
  console.log('MuseScore Studio 4.7.6 is not installed here: nothing compared');
  process.exit(0);
}
const args = process.argv.slice(2);
const scores = args.length ? args.map((s) => resolve(s)) : [
  ...['tempo', 'repeats', 'chords', 'mixer', 'drums'].map((n) => join(root, `tests/fixtures/playback/${n}.mscz`)),
  join(root, 'tests/fixtures/audio-midi/real-hide-off.mscz'),
  join(root, 'tests/fixtures/canvas/triumph.mscz'),
  join(cacheDir, 'ms/src/importexport/midi/tests/midiexport_data/testSwingTexts.mscx'),
  join(root, 'tests/fixtures/playback/capo_mode_changes.mscx'),
  // Item L5s: a grace note under sfpp (Subito and Acciaccatura: the order of MuseScore's articulation maps), alone and
  // in MuseScore's demo it was taken from
  join(root, 'tests/fixtures/playback/grace-sfpp.mscx'),
  join(cacheDir, 'ms/demos/Dynamic_Strings.mscx'),
  // Item L5t: the same order in the audio engine. A note with palm mute and distortion (the first that maps to a
  // program picks it), and notes with a pedal and a bend (different controllers: the same either way)
  join(root, 'tests/fixtures/playback/articulation-order.mscx'),
  join(root, 'tests/fixtures/playback/pedal-bend.mscx'),
];
mkdirSync(OUT, { recursive: true });

function samples(file) {
  const b = readFileSync(file);
  let at = 12;
  let fmt = null;
  let data = null;
  while (at + 8 <= b.length) {
    const id = b.toString('ascii', at, at + 4);
    const size = b.readUInt32LE(at + 4);
    if (id === 'fmt ') fmt = { format: b.readUInt16LE(at + 8), channels: b.readUInt16LE(at + 10), rate: b.readUInt32LE(at + 12), bits: b.readUInt16LE(at + 22) };
    if (id === 'data') data = b.subarray(at + 8, at + 8 + size);
    at += 8 + size + (size % 2);
  }
  if (!fmt || fmt.format !== 3 || fmt.bits !== 32) throw new Error(`${file}: not a 32-bit float WAV`);
  return { ...fmt, data: new Float32Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.length)) };
}

const db = (x) => +(10 * Math.log10(x || 1e-30)).toFixed(1);
let failed = false;
const report = [];
for (const score of scores) {
  const name = basename(score, extname(score));
  const real = join(OUT, `${name}.real.wav`);
  const light = join(OUT, `${name}.leve.wav`);
  const logsBefore = new Set(existsSync(LOGS) ? readdirSync(LOGS) : []);
  // Start-Process -Wait: called directly, the app returns before the file is written.
  execFileSync('powershell.exe', ['-NoProfile', '-Command', `$p = Start-Process '${MUSESCORE}' -ArgumentList '-o "${real}" "${score}"' -PassThru -Wait -WindowStyle Hidden; exit $p.ExitCode`]);
  const log = (existsSync(LOGS) ? readdirSync(LOGS) : []).filter((f) => f.endsWith('.log') && !logsBefore.has(f)).map((f) => join(LOGS, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
  const logText = log ? readFileSync(log, 'utf8') : '';
  const source = logText.includes('MuseSampler library not found') ? 'MS Basic (no MuseSampler)' : logText ? 'MuseSampler present: Muse Sounds may play' : 'unknown (no log)';
  if (!logText.includes('MuseSampler library not found')) failed = true;
  execFileSync(process.execPath, [join(here, 'check-sound.mjs'), '--render', 'whole', '--block', '4096', `${score}#exportonly,export=wav/44100/3/0`], { maxBuffer: 1 << 26 });
  copyFileSync(join(cacheDir, 'sound-check/whole-0-0.wav'), light);

  const a = samples(real);
  const b = samples(light);
  let first = -1;
  let max = 0;
  let error = 0;
  let signal = 0;
  let worstSecond = -300;
  const perSecond = a.rate * a.channels;
  for (let s = 0; s * perSecond < Math.min(a.data.length, b.data.length); s += 1) {
    let e = 0;
    let x = 0;
    for (let i = s * perSecond; i < Math.min(a.data.length, b.data.length, (s + 1) * perSecond); i += 1) {
      const d = a.data[i] - b.data[i];
      if (d !== 0 && first < 0) first = i;
      max = Math.max(max, Math.abs(d));
      e += d * d;
      x += a.data[i] * a.data[i];
    }
    error += e;
    signal += x;
    if (x > 0) worstSecond = Math.max(worstSecond, db(e / x));
  }
  const view = JSON.parse(execFileSync(process.execPath, [join(root, 'tools/engine-probe/compare-audio.mjs'), real, light], { encoding: 'utf8' }));
  const same = a.data.length === b.data.length && max <= MAX_DIFFERENCE;
  if (!same) failed = true;
  report.push({
    score: basename(score),
    source,
    seconds: [+(a.data.length / perSecond).toFixed(3), +(b.data.length / perSecond).toFixed(3)],
    same,
    firstDifferenceSeconds: first < 0 ? null : +(first / perSecond).toFixed(3),
    maxDifference: +max.toExponential(2),
    differenceDb: db(error / signal),
    worstSecondDb: worstSecond,
    compareAudio: { envelope: view.envelopeCorrelation, levelDb: view.levelDb.difference, chromaMedian: view.chroma.median, chromaMin: view.chroma.min },
  });
}
console.log(JSON.stringify(report, null, 1));
if (failed) {
  console.error('the sound is not the desktop app\'s');
  process.exit(1);
}
