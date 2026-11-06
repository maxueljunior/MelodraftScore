// Compares the timbre of recordings: the average spectrum of each, in third-octave bands from 50 Hz to
// 16 kHz, with the overall level taken out. Two SoundFonts playing the same notes give the same pitch
// classes and nearly the same loudness (compare-audio.mjs), but not the same spectrum. Prints, for
// each recording after the first, how far its bands are from the first's (RMS of the dB differences).
// Usage: node tools/engine-probe/compare-timbre.mjs <reference.wav> <other.wav>...
import { readFileSync } from 'node:fs';

function readWav(path) {
  const b = readFileSync(path);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') throw new Error(`${path}: not a WAV file`);
  let fmt = null;
  let data = null;
  for (let at = 12; at + 8 <= b.length;) {
    const id = b.toString('ascii', at, at + 4);
    const size = b.readUInt32LE(at + 4);
    if (id === 'fmt ') fmt = { format: b.readUInt16LE(at + 8), channels: b.readUInt16LE(at + 10), rate: b.readUInt32LE(at + 12), bits: b.readUInt16LE(at + 22) };
    if (id === 'data') data = b.subarray(at + 8, at + 8 + size);
    at += 8 + size + (size % 2);
  }
  const bytes = fmt.bits / 8;
  const frames = Math.floor(data.length / (bytes * fmt.channels));
  const mono = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    let s = 0;
    for (let c = 0; c < fmt.channels; c++) {
      const o = (i * fmt.channels + c) * bytes;
      if (fmt.format === 3 && fmt.bits === 32) s += data.readFloatLE(o);
      else if (fmt.bits === 16) s += data.readInt16LE(o) / 32768;
      else if (fmt.bits === 24) s += data.readIntLE(o, 3) / 8388608;
      else s += data.readInt32LE(o) / 2147483648;
    }
    mono[i] = s / fmt.channels;
  }
  return { rate: fmt.rate, mono };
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

const CENTERS = [];
for (let f = 50; f <= 16000; f *= 2 ** (1 / 3)) CENTERS.push(f);

// Band energies in dB, relative to the total; only windows with sound count
function bands(path) {
  const { rate, mono } = readWav(path);
  const N = 4096;
  const sum = new Float64Array(N / 2);
  let windows = 0;
  for (let at = 0; at + N <= mono.length; at += N / 2) {
    let energy = 0;
    for (let i = 0; i < N; i++) energy += mono[at + i] ** 2;
    if (Math.sqrt(energy / N) < 1e-3) continue;
    const re = new Float64Array(N);
    const im = new Float64Array(N);
    for (let i = 0; i < N; i++) re[i] = mono[at + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
    fft(re, im);
    for (let k = 0; k < N / 2; k++) sum[k] += re[k] ** 2 + im[k] ** 2;
    windows++;
  }
  const out = CENTERS.map((c) => {
    const lo = Math.floor((c / 2 ** (1 / 6) / rate) * N);
    const hi = Math.ceil((c * 2 ** (1 / 6) / rate) * N);
    let e = 0;
    for (let k = Math.max(lo, 1); k < Math.min(hi, N / 2); k++) e += sum[k];
    return e;
  });
  const total = out.reduce((a, b) => a + b, 0);
  return { windows, db: out.map((e) => 10 * Math.log10(e / total + 1e-12)) };
}

const [reference, ...others] = process.argv.slice(2);
const ref = bands(reference);
const result = { reference, windows: ref.windows, distances: {} };
for (const other of others) {
  const b = bands(other);
  // Only bands that carry sound in the reference (within 60 dB of its loudest band)
  const top = Math.max(...ref.db);
  const used = ref.db.map((d, i) => i).filter((i) => ref.db[i] > top - 60);
  const rms = Math.sqrt(used.reduce((a, i) => a + (b.db[i] - ref.db[i]) ** 2, 0) / used.length);
  result.distances[other] = +rms.toFixed(2);
}
console.log(JSON.stringify(result, null, 1));
