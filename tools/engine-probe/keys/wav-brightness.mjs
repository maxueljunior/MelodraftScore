// Item 2e4d of docs/PARIDADE.md: how bright a recording is, to see the effect of Preferences > Audio & MIDI > "Use
// warmer instrument sound by enabling the low-pass filter" (FluidSynth's IIR low-pass filter of each voice,
// synth.iir-lowpass-filter.active) in the real app's audio export and in the web's.
// For each WAV file: the spectral centroid (Hz) and the share of the energy above 2, 4 and 8 kHz, over the whole
// file (4096-sample Hann windows, every 2048 samples, frames quieter than -60 dBFS left out). With two files, also
// the level of their difference, sample by sample, against the first (dB): 0 is "the same file", -inf is identical.
// Usage: node tools/engine-probe/keys/wav-brightness.mjs <a.wav> [<b.wav> ...] [--json out.json]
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
  if (!fmt || !data) throw new Error(`${path}: no fmt or data chunk`);
  const bytes = fmt.bits / 8;
  const frames = Math.floor(data.length / (fmt.channels * bytes));
  const mono = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let c = 0; c < fmt.channels; c++) {
      const o = (i * fmt.channels + c) * bytes;
      if (fmt.format === 3 && fmt.bits === 32) sum += data.readFloatLE(o);
      else if (fmt.bits === 16) sum += data.readInt16LE(o) / 32768;
      else if (fmt.bits === 24) sum += data.readIntLE(o, 3) / 8388608;
      else sum += data.readInt32LE(o) / 2147483648;
    }
    mono[i] = sum / fmt.channels;
  }
  return { ...fmt, mono };
}

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const wr = Math.cos(a * k);
        const wi = Math.sin(a * k);
        const xr = re[i + k + len / 2] * wr - im[i + k + len / 2] * wi;
        const xi = re[i + k + len / 2] * wi + im[i + k + len / 2] * wr;
        re[i + k + len / 2] = re[i + k] - xr;
        im[i + k + len / 2] = im[i + k] - xi;
        re[i + k] += xr;
        im[i + k] += xi;
      }
    }
  }
}

export function brightness(w) {
  const N = 4096;
  const hann = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
  const power = new Float64Array(N / 2);
  for (let at = 0; at + N <= w.mono.length; at += N / 2) {
    let e = 0;
    for (let i = 0; i < N; i++) e += w.mono[at + i] ** 2;
    if (10 * Math.log10(e / N + 1e-20) < -60) continue;
    const re = new Float64Array(N);
    const im = new Float64Array(N);
    for (let i = 0; i < N; i++) re[i] = w.mono[at + i] * hann[i];
    fft(re, im);
    for (let k = 0; k < N / 2; k++) power[k] += re[k] ** 2 + im[k] ** 2;
  }
  let total = 0;
  let weighted = 0;
  const above = { 2000: 0, 4000: 0, 8000: 0 };
  for (let k = 1; k < N / 2; k++) {
    const f = (k * w.rate) / N;
    total += power[k];
    weighted += power[k] * f;
    for (const edge of Object.keys(above)) if (f >= Number(edge)) above[edge] += power[k];
  }
  const share = (x) => Number((100 * x / total).toFixed(3));
  return { centroidHz: Math.round(weighted / total), above2k: share(above[2000]), above4k: share(above[4000]), above8k: share(above[8000]) };
}

export function differenceDb(a, b) {
  const n = Math.min(a.mono.length, b.mono.length);
  let ea = 0;
  let ed = 0;
  for (let i = 0; i < n; i++) {
    ea += a.mono[i] ** 2;
    ed += (a.mono[i] - b.mono[i]) ** 2;
  }
  return ed === 0 ? -Infinity : Number((10 * Math.log10(ed / ea)).toFixed(1));
}

if (process.argv[1] && process.argv[1].endsWith('wav-brightness.mjs')) {
  const args = process.argv.slice(2);
  const jsonAt = args.indexOf('--json');
  const jsonOut = jsonAt >= 0 ? args.splice(jsonAt, 2)[1] : null;
  const waves = args.map((p) => ({ path: p, w: readWav(p) }));
  const report = waves.map(({ path, w }) => ({ path, rate: w.rate, seconds: Number((w.mono.length / w.rate).toFixed(2)), ...brightness(w) }));
  if (waves.length >= 2) for (let i = 1; i < waves.length; i++) report[i].differenceFromFirstDb = differenceDb(waves[0].w, waves[i].w);
  for (const r of report) console.log(JSON.stringify(r));
  if (jsonOut) writeFileSync(jsonOut, JSON.stringify(report, null, 2));
}
