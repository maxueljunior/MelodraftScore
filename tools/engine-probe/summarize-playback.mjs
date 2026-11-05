// Prints what probe-playback.mjs recorded as one timeline: each step, the playback commands the app
// sent to the audio engine around it (with the position a Seek or Play carries), the loudest 50 ms
// of audio in the 700 ms after it, the pitch class that sounds most from 50 to 350 ms after it
// (when there is sound), and the cursor found in each screenshot.
// Usage: node tools/engine-probe/summarize-playback.mjs <outDir of probe-playback.mjs>
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
const report = JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8'));
const levels = JSON.parse(readFileSync(join(dir, 'levels.json'), 'utf8'));
const t0 = report.steps[0].t;
const sec = (t) => ((t - t0) / 1000).toFixed(2).padStart(6);
const loudest = (from, ms) => {
  const inside = levels.filter((l) => l.t >= from && l.t < from + ms);
  return inside.length ? Math.max(...inside.map((l) => l.rms)) : null;
};

// record.wav: 32-bit float stereo, written by probe-playback.mjs; its first sample is at
// report.recording.firstSampleAt (page time, ms).
const wav = readFileSync(join(dir, 'record.wav'));
const rate = wav.readUInt32LE(24);
const frames = (wav.length - 44) / 8;
const mono = (i) => (wav.readFloatLE(44 + i * 8) + wav.readFloatLE(48 + i * 8)) / 2;
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
function pitchClass(fromMs, toMs) {
  const start = Math.round(((fromMs - report.recording.firstSampleAt) / 1000) * rate);
  const n = Math.round(((toMs - fromMs) / 1000) * rate);
  if (start < 0 || start + n > frames) return null;
  const energy = new Array(12).fill(0);
  for (let midi = 36; midi <= 96; midi++) {
    const k = 2 * Math.cos((2 * Math.PI * 440 * 2 ** ((midi - 69) / 12)) / rate);
    let s1 = 0;
    let s2 = 0;
    for (let i = 0; i < n; i++) {
      const s0 = mono(start + i) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1))) + k * s1 - s2;
      s2 = s1;
      s1 = s0;
    }
    energy[midi % 12] += s1 * s1 + s2 * s2 - k * s1 * s2;
  }
  const total = energy.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return null;
  const best = energy.indexOf(Math.max(...energy));
  const share = energy[best] / total;
  return `${NAMES[best]} (${Math.round(share * 100)}% of the energy)`;
}

const events = [
  ...report.steps.map((s) => ({ t: s.t, kind: 'step', s })),
  ...report.control.filter((m) => m.dir === 'app->engine').map((m) => ({ t: m.t, kind: 'rpc', m })),
].sort((a, b) => a.t - b.t);

for (const e of events) {
  if (e.kind === 'rpc') {
    const args = e.m.doubles.length ? ` ${e.m.doubles.join(' ')}` : '';
    console.log(`${sec(e.t)}        -> ${e.m.method}${args}`);
    continue;
  }
  const { step, cursor } = e.s;
  const acts = step.startsWith('key:') || step.startsWith('click:');
  const level = acts ? loudest(e.t, 700) : null;
  const pitch = level !== null && level > 0.005 ? pitchClass(e.t + 50, e.t + 350) : null;
  const where = cursor ? ` cursor x ${cursor.left}-${cursor.right}, y ${cursor.top}-${cursor.bottom}` : step.startsWith('shot:') ? ' no cursor' : '';
  const focus = e.s.focused ? ` ${JSON.stringify(e.s.focused)}` : '';
  const sound = level === null ? '' : `  [loudest 50 ms in 0.7 s: ${level.toFixed(4)}${pitch ? `, pitch ${pitch}` : ''}]`;
  console.log(`${sec(e.t)} ${step}${focus}${sound}${where}`);
}
if (report.pageErrors.length) console.log('page errors:', report.pageErrors);
