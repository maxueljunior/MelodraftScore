// Compares two recordings of the same score: the real app's audio export (MuseScore4.exe -o x.wav)
// and what the WebAssembly version played (probe-audio.mjs, record.wav). The two can't match sample
// for sample: one is rendered offline, the other live, at different sample rates and start times.
// So this compares what a listener would: when the sound starts and ends, the loudness over time
// (20 ms windows), which pitch classes sound in each 100 ms window (chroma), and how loud the left
// channel is against the right (for pan).
// Usage: node tools/engine-probe/compare-audio.mjs <real.wav> <web.wav> [report.json]
import { readFileSync, writeFileSync } from 'node:fs';

function sample(data, o, fmt) {
  if (fmt.format === 3 && fmt.bits === 32) return data.readFloatLE(o);
  if (fmt.bits === 16) return data.readInt16LE(o) / 32768;
  if (fmt.bits === 24) return data.readIntLE(o, 3) / 8388608;
  return data.readInt32LE(o) / 2147483648;
}

function readWav(path) {
  const b = readFileSync(path);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') throw new Error(`${path}: not a WAV file`);
  let fmt = null;
  let data = null;
  for (let at = 12; at + 8 <= b.length;) {
    const id = b.toString('ascii', at, at + 4);
    const size = b.readUInt32LE(at + 4);
    if (id === 'fmt ') {
      fmt = { format: b.readUInt16LE(at + 8), channels: b.readUInt16LE(at + 10), rate: b.readUInt32LE(at + 12), bits: b.readUInt16LE(at + 22) };
      // WAVE_FORMAT_EXTENSIBLE (what a WASAPI loopback recording has): the real format is in the sub-format GUID.
      if (fmt.format === 0xfffe) fmt.format = b.readUInt16LE(at + 8 + 24);
    }
    if (id === 'data') data = b.subarray(at + 8, at + 8 + Math.min(size, b.length - at - 8));
    at += 8 + size + (size % 2);
  }
  if (!fmt || !data) throw new Error(`${path}: no fmt or data chunk`);
  const frames = Math.floor(data.length / (fmt.channels * fmt.bits / 8));
  const mono = new Float32Array(frames);
  let left = 0;
  let right = 0;
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let c = 0; c < fmt.channels; c++) {
      const o = (i * fmt.channels + c) * fmt.bits / 8;
      if (fmt.format === 3 && fmt.bits === 32) sum += data.readFloatLE(o);
      else if (fmt.bits === 16) sum += data.readInt16LE(o) / 32768;
      else if (fmt.bits === 24) sum += data.readIntLE(o, 3) / 8388608;
      else if (fmt.bits === 32) sum += data.readInt32LE(o) / 2147483648;
      else throw new Error(`${path}: unsupported format ${fmt.format}/${fmt.bits}`);
      if (c === 0) left += sample(data, o, fmt) ** 2;
      if (c === 1) right += sample(data, o, fmt) ** 2;
    }
    mono[i] = sum / fmt.channels;
  }
  return { ...fmt, mono, seconds: frames / fmt.rate, leftMinusRightDb: fmt.channels > 1 ? 10 * Math.log10(Math.max(left, 1e-12) / Math.max(right, 1e-12)) : 0 };
}

const WINDOW = 0.02;

function envelope(w) {
  const n = Math.round(w.rate * WINDOW);
  const out = [];
  for (let at = 0; at + n <= w.mono.length; at += n) {
    let s = 0;
    for (let i = at; i < at + n; i++) s += w.mono[i] * w.mono[i];
    out.push(Math.sqrt(s / n));
  }
  return out;
}

const db = (x) => 20 * Math.log10(Math.max(x, 1e-9));

function soundingRange(env) {
  const peak = Math.max(...env);
  const threshold = peak * 0.01; // -40 dB below the loudest window
  const first = env.findIndex((v) => v > threshold);
  let last = env.length - 1;
  while (last > 0 && env[last] <= threshold) last--;
  return { first, last, peak };
}

function correlation(a, b) {
  const n = Math.min(a.length, b.length);
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < n; i++) {
    ma += a[i];
    mb += b[i];
  }
  ma /= n;
  mb /= n;
  let num = 0;
  let da = 0;
  let dbb = 0;
  for (let i = 0; i < n; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    dbb += (b[i] - mb) ** 2;
  }
  return num / Math.sqrt(da * dbb);
}

// Chroma: energy of the 12 pitch classes, from Goertzel filters at MIDI notes 36 to 96.
function chroma(w, startSec, seconds) {
  const n = Math.round(w.rate * seconds);
  const start = Math.round(startSec * w.rate);
  const c = new Array(12).fill(0);
  if (start + n > w.mono.length) return null;
  for (let midi = 36; midi <= 96; midi++) {
    const f = 440 * 2 ** ((midi - 69) / 12);
    const k = 2 * Math.cos((2 * Math.PI * f) / w.rate);
    let s1 = 0;
    let s2 = 0;
    for (let i = 0; i < n; i++) {
      const s0 = w.mono[start + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1))) + k * s1 - s2;
      s2 = s1;
      s1 = s0;
    }
    c[midi % 12] += s1 * s1 + s2 * s2 - k * s1 * s2;
  }
  return c;
}

const cosine = (a, b) => {
  let d = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    d += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return d / Math.sqrt(na * nb || 1);
};

const [realPath, webPath, reportPath] = process.argv.slice(2);
const real = readWav(realPath);
const web = readWav(webPath);
const envReal = envelope(real);
const envWeb = envelope(web);
const rangeReal = soundingRange(envReal);
const rangeWeb = soundingRange(envWeb);

// Align on the first sound, then refine by the best envelope correlation within +/- 300 ms.
let best = { shift: 0, r: -2 };
for (let shift = -15; shift <= 15; shift++) {
  const a = envReal.slice(rangeReal.first, rangeReal.last + 1);
  const from = rangeWeb.first + shift;
  if (from < 0) continue;
  const b = envWeb.slice(from, from + a.length);
  if (b.length < a.length * 0.9) continue;
  const r = correlation(a.slice(0, b.length), b);
  if (r > best.r) best = { shift, r };
}
const offsetWeb = (rangeWeb.first + best.shift) * WINDOW;
const offsetReal = rangeReal.first * WINDOW;
const durationReal = (rangeReal.last - rangeReal.first + 1) * WINDOW;
const durationWeb = (rangeWeb.last - rangeWeb.first + 1) * WINDOW;

// Loudness over the sounding part, real against web.
const span = Math.min(durationReal, durationWeb);
const rms = (w, from) => {
  const a = Math.round(from * w.rate);
  const b = Math.round((from + span) * w.rate);
  let s = 0;
  for (let i = a; i < b; i++) s += w.mono[i] * w.mono[i];
  return Math.sqrt(s / (b - a));
};
const levelReal = rms(real, offsetReal);
const levelWeb = rms(web, offsetWeb);

// Pitch classes per 100 ms window, over windows where the real app is not near silent.
const CH = 0.1;
const similarities = [];
for (let t = 0; t + CH <= span; t += CH) {
  const i = Math.floor((offsetReal + t) / WINDOW);
  if (envReal[i] < rangeReal.peak * 0.05) continue;
  const a = chroma(real, offsetReal + t, CH);
  const b = chroma(web, offsetWeb + t, CH);
  if (a && b) similarities.push(cosine(a, b));
}
similarities.sort((x, y) => x - y);
const quantile = (q) => similarities[Math.min(similarities.length - 1, Math.floor(q * similarities.length))];

const report = {
  real: { file: realPath, rate: real.rate, channels: real.channels, seconds: +real.seconds.toFixed(3) },
  web: { file: webPath, rate: web.rate, channels: web.channels, seconds: +web.seconds.toFixed(3) },
  firstSoundSeconds: { real: +offsetReal.toFixed(2), web: +offsetWeb.toFixed(2) },
  soundingSeconds: { real: +durationReal.toFixed(2), web: +durationWeb.toFixed(2) },
  envelopeCorrelation: +best.r.toFixed(4),
  alignmentShiftMs: best.shift * WINDOW * 1000,
  levelDb: { real: +db(levelReal).toFixed(2), web: +db(levelWeb).toFixed(2), difference: +(db(levelWeb) - db(levelReal)).toFixed(2) },
  peakDb: { real: +db(rangeReal.peak).toFixed(2), web: +db(rangeWeb.peak).toFixed(2) },
  leftMinusRightDb: { real: +real.leftMinusRightDb.toFixed(2), web: +web.leftMinusRightDb.toFixed(2) },
  chroma: {
    windows: similarities.length,
    median: +quantile(0.5).toFixed(4),
    p10: +quantile(0.1).toFixed(4),
    min: +similarities[0].toFixed(4),
    above095: +(similarities.filter((s) => s >= 0.95).length / similarities.length).toFixed(4),
  },
};
if (reportPath) writeFileSync(reportPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
