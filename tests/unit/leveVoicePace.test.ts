// Item L26e: how long someone spoke says which phrase is too short or too long for the sound. A fan under the voice is not speech: it made
// a scale said once come out twice.
import { describe, expect, it } from 'vitest';
import { voicedSeconds } from '../../leve/src/voice/whisper';

const RATE = 16000;
/** Four words of 0.3 s in 2.4 s, with a noise under them. */
const words = (noise: number): Float32Array => {
  let seed = 1;
  const next = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Float32Array.from({ length: 2.4 * RATE }, (_, i) => {
    const said = i % (0.6 * RATE) > 0.2 * RATE && i % (0.6 * RATE) < 0.5 * RATE;
    return (said ? 0.3 * Math.sin(i / 8) : 0) + noise * (next() * 2 - 1);
  });
};

describe('how long someone spoke', () => {
  it('is the same with a fan on', () => {
    const quiet = voicedSeconds(words(0));
    expect(quiet).toBeGreaterThan(1.15);
    expect(quiet).toBeLessThan(1.35);
    for (const noise of [0.02, 0.05, 0.09]) expect(Math.abs(voicedSeconds(words(noise)) - quiet), `${noise}`).toBeLessThan(0.12);
  });
  it('is the whole sound when the voice never stops', () => {
    const sound = Float32Array.from({ length: RATE }, (_, i) => 0.3 * Math.sin(i / 8));
    expect(voicedSeconds(sound)).toBeGreaterThan(0.95);
  });
});
