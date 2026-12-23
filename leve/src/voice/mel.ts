// Item L26b: the picture of the sound that Whisper reads: 80 bands of frequency (Slaney's mel scale), one column every
// 10 ms, of 16,000 samples a second. The same as Whisper's own (n_fft 400, hop 160, a Hann window, edges mirrored).
//
// Also imported by the Node tools in tools/leve/voz/: only erasable TypeScript here.

export const RATE = 16000;
const SIZE = 400;
export const HOP = 160;
export const BANDS = 80;

const hz = (mel: number): number => (mel < 15 ? (mel * 200) / 3 : 1000 * Math.exp((mel - 15) * (Math.log(6.4) / 27)));
const TOP_MEL = 15 + Math.log(RATE / 2 / 1000) / (Math.log(6.4) / 27);

/** Each band: its first bin and the weight of each bin from there. */
const FILTERS: { from: number; weights: Float32Array }[] = [];
const COS = new Float32Array(101 * 201);
const SIN = new Float32Array(101 * 201);
const HANN = new Float32Array(SIZE);

function prepare(): void {
  const edges = Array.from({ length: BANDS + 2 }, (_, i) => hz((TOP_MEL * i) / (BANDS + 1)));
  for (let band = 0; band < BANDS; band += 1) {
    const [low, mid, high] = edges.slice(band, band + 3);
    const weights: number[] = [];
    let from = -1;
    for (let bin = 0; bin <= SIZE / 2; bin += 1) {
      const f = (bin * RATE) / SIZE;
      const weight = Math.max(0, Math.min((f - low) / (mid - low), (high - f) / (high - mid)));
      if (weight > 0 && from < 0) from = bin;
      if (from >= 0 && weight > 0) weights.push((weight * 2) / (high - low));
    }
    FILTERS.push({ from: Math.max(from, 0), weights: Float32Array.from(weights) });
  }
  for (let k = 0; k <= 100; k += 1) {
    for (let n = 0; n <= 200; n += 1) {
      const turn = (2 * Math.PI * ((k * n) % SIZE)) / SIZE;
      COS[k * 201 + n] = Math.cos(turn);
      SIN[k * 201 + n] = Math.sin(turn);
    }
  }
  for (let n = 0; n < SIZE; n += 1) HANN[n] = 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / SIZE);
}

/**
 * @param audio the sound, mono, 16,000 samples a second
 * @param frames how many columns to give: what the sound does not fill is silence
 * @returns BANDS rows of `frames` columns
 */
export function melOf(audio: Float32Array, frames: number): Float32Array {
  if (!FILTERS.length) prepare();
  const length = frames * HOP;
  const at = (i: number): number => {
    // (mirrored at both edges of the sound with its silence)
    const j = i < 0 ? -i : i >= length ? 2 * (length - 1) - i : i;
    return j < audio.length ? audio[j] : 0;
  };
  const out = new Float32Array(BANDS * frames);
  const sum = new Float32Array(201);
  const gap = new Float32Array(201);
  const power = new Float32Array(201);
  const floor = Math.log10(1e-10);
  let top = -Infinity;
  for (let frame = 0; frame < frames; frame += 1) {
    const start = frame * HOP - SIZE / 2;
    if (start - 1 > audio.length && start + SIZE < length) {
      for (let band = 0; band < BANDS; band += 1) out[band * frames + frame] = floor;
      top = Math.max(top, floor);
      continue;
    }
    // A real signal needs half the turns, and the bins k and 200 - k share theirs
    sum[0] = at(start) * HANN[0];
    sum[200] = at(start + 200) * HANN[200];
    for (let n = 1; n < 200; n += 1) {
      const a = at(start + n) * HANN[n];
      const b = at(start + SIZE - n) * HANN[SIZE - n];
      sum[n] = a + b;
      gap[n] = a - b;
    }
    for (let k = 0; k <= 100; k += 1) {
      const row = k * 201;
      let evenCos = 0;
      let oddCos = 0;
      let evenSin = 0;
      let oddSin = 0;
      for (let n = 0; n < 200; n += 2) {
        evenCos += sum[n] * COS[row + n];
        oddCos += sum[n + 1] * COS[row + n + 1];
        evenSin += gap[n] * SIN[row + n];
        oddSin += gap[n + 1] * SIN[row + n + 1];
      }
      evenCos += sum[200] * COS[row + 200];
      power[k] = (evenCos + oddCos) ** 2 + (evenSin + oddSin) ** 2;
      power[200 - k] = (evenCos - oddCos) ** 2 + (evenSin - oddSin) ** 2;
    }
    for (let band = 0; band < BANDS; band += 1) {
      const { from, weights } = FILTERS[band];
      let total = 0;
      for (let i = 0; i < weights.length; i += 1) total += weights[i] * power[from + i];
      const log = Math.log10(Math.max(total, 1e-10));
      if (log > top) top = log;
      out[band * frames + frame] = log;
    }
  }
  for (let i = 0; i < out.length; i += 1) out[i] = (Math.max(out[i], top - 8) + 4) / 4;
  return out;
}
