// Lists where sounds start in a WAV file: each onset's time (from the first sound, and from the
// start of the file), its peak level, and its strongest pitch class. For short sounds over silence,
// such as metronome clicks and count-in, where compare-audio.mjs's envelope says little.
// An onset is a 5 ms window at least 12 dB louder than the window 20 ms before it, and above -50 dB.
// Usage: node tools/engine-probe/wav-onsets.mjs <file.wav> [from seconds] [to seconds] [report.json]
import { readFileSync, writeFileSync } from 'node:fs';

export function readWav(path) {
  const b = readFileSync(path);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') throw new Error(`${path}: not a WAV file`);
  let fmt = null;
  let data = null;
  for (let at = 12; at + 8 <= b.length;) {
    const id = b.toString('ascii', at, at + 4);
    const size = b.readUInt32LE(at + 4);
    if (id === 'fmt ') {
      fmt = { format: b.readUInt16LE(at + 8), channels: b.readUInt16LE(at + 10), rate: b.readUInt32LE(at + 12), bits: b.readUInt16LE(at + 22) };
      if (fmt.format === 0xfffe) fmt.format = b.readUInt16LE(at + 8 + 24);
    }
    if (id === 'data') data = b.subarray(at + 8, at + 8 + Math.min(size, b.length - at - 8));
    at += 8 + size + (size % 2);
  }
  const frames = Math.floor(data.length / (fmt.channels * fmt.bits / 8));
  const mono = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let c = 0; c < fmt.channels; c++) {
      const o = (i * fmt.channels + c) * fmt.bits / 8;
      if (fmt.format === 3 && fmt.bits === 32) sum += data.readFloatLE(o);
      else if (fmt.bits === 16) sum += data.readInt16LE(o) / 32768;
      else if (fmt.bits === 32) sum += data.readInt32LE(o) / 2147483648;
      else throw new Error(`${path}: unsupported format`);
    }
    mono[i] = sum / fmt.channels;
  }
  return { ...fmt, mono, seconds: frames / fmt.rate };
}

const db = (x) => 20 * Math.log10(Math.max(x, 1e-9));
const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

function pitchClass(w, start, seconds) {
  const n = Math.round(w.rate * seconds);
  if (start + n > w.mono.length) return null;
  const c = new Array(12).fill(0);
  for (let midi = 36; midi <= 108; midi++) {
    const k = 2 * Math.cos((2 * Math.PI * 440 * 2 ** ((midi - 69) / 12)) / w.rate);
    let s1 = 0;
    let s2 = 0;
    for (let i = 0; i < n; i++) {
      const s0 = w.mono[start + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1))) + k * s1 - s2;
      s2 = s1;
      s1 = s0;
    }
    c[midi % 12] += s1 * s1 + s2 * s2 - k * s1 * s2;
  }
  const total = c.reduce((a, b) => a + b, 0) || 1;
  const best = c.indexOf(Math.max(...c));
  return { name: NAMES[best], share: +(c[best] / total).toFixed(2) };
}

export function onsets(w, from = 0, to = Infinity) {
  const n = Math.round(w.rate * 0.005);
  const env = [];
  for (let at = 0; at + n <= w.mono.length; at += n) {
    let s = 0;
    for (let i = at; i < at + n; i++) s += w.mono[i] * w.mono[i];
    env.push(Math.sqrt(s / n));
  }
  const found = [];
  let last = -Infinity;
  for (let i = 0; i < env.length; i++) {
    const t = (i * n) / w.rate;
    if (t < from || t > to) continue;
    if (db(env[i]) > -50 && db(env[i]) - db(i >= 4 ? env[i - 4] : 0) >= 12 && t - last > 0.05) {
      let peak = 0;
      for (let j = i; j < Math.min(env.length, i + 20); j++) peak = Math.max(peak, env[j]);
      found.push({ t: +t.toFixed(3), peakDb: +db(peak).toFixed(1), pitch: pitchClass(w, i * n, 0.05) });
      last = t;
    }
  }
  const first = found.length ? found[0].t : 0;
  return found.map((o) => ({ ...o, fromFirst: +(o.t - first).toFixed(3) }));
}

if (process.argv[1]?.endsWith('wav-onsets.mjs')) {
  const [path, from, to, reportPath] = process.argv.slice(2);
  const w = readWav(path);
  const list = onsets(w, from ? Number(from) : 0, to ? Number(to) : Infinity);
  const report = { file: path, rate: w.rate, seconds: +w.seconds.toFixed(3), onsets: list };
  if (reportPath) writeFileSync(reportPath, JSON.stringify(report, null, 1));
  for (const o of list) console.log(`${o.t.toFixed(3)}  +${o.fromFirst.toFixed(3)}  ${o.peakDb} dB  ${o.pitch ? `${o.pitch.name} ${o.pitch.share}` : ''}`);
  console.log(`${list.length} onsets in ${w.seconds.toFixed(2)} s`);
}
