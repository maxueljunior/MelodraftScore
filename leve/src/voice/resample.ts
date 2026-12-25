// Item L26h: the microphone's sound at the recognizer's samples a second, as it comes: pieces of any length go in, and what comes out is the
// same whatever the pieces were, so that a phrase can be sent while it is being said.
//
// Also imported by the tests: only erasable TypeScript here.

/** Samples a second of what the recognizer hears. */
export const RATE = 16000;
/** How many of the slower rate's samples each side of one it is made of, and in how many places between two samples the filter is worked out. */
const REACH = 16;
const PLACES = 256;

export class Resampler {
  /** Samples in for each one out. */
  private readonly step: number;
  /** Of the filter: samples in each side of its middle, and its values from the middle on, `PLACES` for each sample. */
  private readonly reach: number;
  private readonly filter: Float32Array;
  private kept: Float32Array;
  /** Where the next sample out is, counted from the first one kept. */
  private at: number;

  constructor(rate: number, to = RATE) {
    this.step = rate / to;
    // (a little under half the slower rate: what is over it would come out as something else)
    const wide = Math.max(1, this.step) / 0.92;
    this.reach = Math.ceil(REACH * wide);
    this.filter = new Float32Array(this.reach * PLACES + 2);
    for (let i = 0; i < this.filter.length; i += 1) {
      const x = i / PLACES;
      const far = x / this.reach;
      if (far >= 1) continue;
      const turn = (Math.PI * x) / wide;
      // (a Blackman window over the ideal filter)
      this.filter[i] = ((turn ? Math.sin(turn) / turn : 1) * (0.42 + 0.5 * Math.cos(Math.PI * far) + 0.08 * Math.cos(2 * Math.PI * far))) / wide;
    }
    this.kept = new Float32Array(this.reach);
    this.at = this.reach;
  }

  push(sound: Float32Array): Float32Array {
    if (this.step === 1) return sound;
    const { step, reach, filter } = this;
    const all = new Float32Array(this.kept.length + sound.length);
    all.set(this.kept);
    all.set(sound, this.kept.length);
    const out: number[] = [];
    let { at } = this;
    for (; at + reach < all.length; at += step) {
      const middle = Math.floor(at);
      let sum = 0;
      for (let i = middle - reach + 1; i <= middle + reach; i += 1) {
        const place = Math.abs(i - at) * PLACES;
        const near = Math.floor(place);
        if (near >= filter.length - 1) continue;
        sum += all[i] * (filter[near] + (filter[near + 1] - filter[near]) * (place - near));
      }
      out.push(sum);
    }
    const gone = Math.max(0, Math.floor(at) - reach);
    this.kept = all.slice(gone);
    this.at = at - gone;
    return Float32Array.from(out);
  }
}
