// Item L26d: where a spoken phrase begins and ends, with something else to be heard in the room. The sounds are made here: noise that goes
// up and down as syllables do is a voice, near or far; the measure with recorded voices is tools/leve/voz/ruido.mjs.
import { describe, expect, it } from 'vitest';
import { Phrases, type PhraseEvent } from '../../leve/src/voice/phrases';

const RATE = 16000;
let seed = 1;
const chance = (): number => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
const noise = (seconds: number, loud: number): Float32Array => Float32Array.from({ length: seconds * RATE }, () => (chance() * 2 - 1) * loud * Math.sqrt(3));
/** Five syllables a second, none of them silent for long. */
const voice = (seconds: number, loud: number): Float32Array => noise(seconds, loud).map((v, i) => v * (0.35 + 0.65 * Math.abs(Math.sin((Math.PI * 5 * i) / RATE))));
const nothing = (seconds: number): Float32Array => new Float32Array(seconds * RATE);
const inARow = (...parts: Float32Array[]): Float32Array => {
  const out = new Float32Array(parts.reduce((sum, one) => sum + one.length, 0));
  let at = 0;
  for (const one of parts) {
    out.set(one, at);
    at += one.length;
  }
  return out;
};
const over = (a: Float32Array, b: Float32Array): Float32Array => a.map((v, i) => v + (b[i % b.length] ?? 0));

type Told = PhraseEvent & { at: number };
/** What the cutter tells, each with its second, given the sound as the microphone gives it; `music`: whether each phrase was. */
function heard(sound: Float32Array, music: (n: number) => boolean = () => true, phrases = new Phrases(RATE)): Told[] {
  const told: Told[] = [];
  let ends = 0;
  for (let at = 0; at < sound.length; at += 2048)
    for (const event of phrases.push(sound.subarray(at, at + 2048))) {
      told.push({ ...event, at: (at + 2048) / RATE });
      if (event.type === 'end') phrases.judge(event.loud, music(ends++));
    }
  return told;
}
const ends = (told: Told[]): Extract<Told, { type: 'end' }>[] => told.filter((one) => one.type === 'end');

/** Two seconds of the room, then three phrases of two seconds, each with two seconds after it: they end at 4, 8 and 12. */
const dictated = inARow(nothing(2), ...[1, 2, 3].flatMap(() => [voice(2, 0.1), nothing(2)]));
const inTime = (told: Told[]): void => {
  const at = ends(told).map((one) => one.at);
  expect(at).toHaveLength(3);
  [4, 8, 12].forEach((over, i) => {
    expect(at[i]).toBeGreaterThan(over);
    expect(at[i]).toBeLessThan(over + 1);
  });
};

describe('where a phrase ends', () => {
  it('knows it in a second, in silence', () => inTime(heard(dictated)));

  it('knows it over a noise that never stops', () => inTime(heard(over(dictated, noise(3, 0.025)))));

  it('knows it over keys and knocks', () => {
    // (one of 40 ms every 300 ms, louder than the voice)
    const keys = inARow(noise(0.04, 0.2), nothing(0.26));
    inTime(heard(over(dictated, keys)));
    expect(heard(over(nothing(6), keys)).filter((one) => one.type === 'end')).toHaveLength(0);
  });

  it('gives the same sound at the pause and at the end, so that the work begun at the pause counts', () => {
    const told = heard(inARow(nothing(1), voice(1.5, 0.1), nothing(1.5))).filter((one) => one.type !== 'more');
    expect(told.map(({ type }) => type)).toEqual(['start', 'pause', 'end']);
    const [, pause, end] = told as [Told, { sound: Float32Array }, { sound: Float32Array }];
    expect(end.sound).toEqual(pause.sound);
    // (the voice, a little before it and a little after)
    expect(end.sound.length / RATE).toBeGreaterThan(1.8);
    expect(end.sound.length / RATE).toBeLessThan(2.4);
  });

  it('tells what was said so far while someone speaks, each time more of the same', () => {
    const told = heard(inARow(nothing(1), voice(2.6, 0.1), nothing(1.5)));
    const more = told.filter((one) => one.type === 'more');
    expect(more).toHaveLength(13);
    expect(more.at(-1)!.at).toBeLessThan(told.find((one) => one.type === 'pause')!.at);
    const last = ends(told)[0].sound;
    for (const { sound } of more) expect(sound).toEqual(last.slice(0, sound.length));
  });

  it('does not take some words said low, in the middle or at the beginning, for the end', () => {
    // (six in a row, so that what is around is known: how each one began is not it)
    const low = inARow(voice(1.5, 0.12), voice(1, 0.04), voice(1, 0.12), nothing(1.5));
    const soft = inARow(voice(0.8, 0.05), voice(1.5, 0.12), voice(0.8, 0.06), voice(1, 0.12), nothing(1.5));
    expect(ends(heard(inARow(nothing(1), low, soft, low, soft, low, soft)))).toHaveLength(6);
  });

  it('waits for who hesitates', () => {
    const told = heard(inARow(nothing(1), voice(1, 0.1), nothing(0.45), voice(1, 0.1), nothing(1.5))).filter((one) => one.type !== 'more');
    expect(told.map(({ type }) => type)).toEqual(['start', 'pause', 'resume', 'pause', 'end']);
  });

  it('hears who speaks as soon as the microphone opens, with a fan on too', () => {
    for (const room of [nothing(4), noise(4, 0.025)]) {
      const [first, ...more] = ends(heard(over(inARow(voice(2, 0.1), nothing(2)), room)));
      expect(more).toHaveLength(0);
      expect(first.sound.length / RATE).toBeGreaterThan(1.9);
      expect(first.at).toBeLessThan(3);
    }
  });

  it('ends at once when the microphone is let go of', () => {
    const phrases = new Phrases(RATE);
    heard(inARow(nothing(1), voice(1.5, 0.1)), undefined, phrases);
    expect(phrases.finish().map(({ type }) => type)).toEqual(['end']);
    expect(phrases.finish()).toEqual([]);
  });
});

describe('other people around', () => {
  /** Someone else, four times quieter, who speaks for three seconds and stops for one. */
  const others = inARow(voice(3, 0.025), nothing(1));

  it('learns the voice that dictates, and does not wait for them', () => {
    const phrases = new Phrases(RATE);
    heard(dictated, undefined, phrases);
    inTime(heard(over(dictated, others), undefined, phrases).filter((one) => one.type === 'end' && !one.far));
  });

  it('learns that they are not who dictates', () => {
    const phrases = new Phrases(RATE);
    heard(dictated, undefined, phrases);
    // (the first time, in a quiet room, it may be the one who dictates, speaking low: what it says tells. Then they are only what is around)
    const [first, ...more] = ends(heard(inARow(voice(2, 0.03), nothing(2), voice(2, 0.03), nothing(2)), () => false, phrases));
    expect(first.far).toBe(false);
    expect(more).toEqual([]);
    const [mine] = ends(heard(inARow(voice(2, 0.1), nothing(2)), undefined, phrases));
    expect(mine.far).toBe(false);
  });

  it('does not take for theirs what the one who dictates says lower', () => {
    const phrases = new Phrases(RATE);
    heard(dictated, undefined, phrases);
    for (const loud of [0.07, 0.05, 0.1, 0.03]) {
      const told = heard(inARow(voice(2, loud), nothing(1.5)), undefined, phrases).filter((one) => 'far' in one);
      expect(told.length).toBeGreaterThan(3);
      expect(told.filter((one) => 'far' in one && one.far)).toEqual([]);
    }
  });

  it('does not take the one who dictates for them, when that one speaks of something else', () => {
    const phrases = new Phrases(RATE);
    const quiet = heard(inARow(voice(2, 0.1), nothing(1), dictated), (n) => n > 0, phrases);
    expect(ends(quiet).map(({ far }) => far)).toEqual([false, false, false, false]);
    ends(heard(inARow(voice(2, 0.1), nothing(2)), () => false, phrases));
    expect(phrases.crowded).toBe(false);
  });

  it('knows when they are nearly as loud', () => {
    const phrases = new Phrases(RATE);
    heard(dictated, undefined, phrases);
    expect(phrases.crowded).toBe(false);
    heard(noise(8, 0.05), () => false, phrases);
    expect(phrases.crowded).toBe(true);
  });
});
