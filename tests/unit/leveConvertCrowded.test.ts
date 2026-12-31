// Item L75: a score with too many notes to read, from the MIDI of an audio.
import { expect, it } from 'vitest';
import { CROWDED, notesPerSecond, tooFull } from '../../leve/src/convertCrowded';

type Beat = { pitched: number; drums?: number };
/** A MIDI of `count` quarters, each with these notes at its start; the tempo, in microseconds a quarter, in a track apart. */
function midi(count: number, { pitched, drums = 0 }: Beat, tempos: [beat: number, micros: number][] = [[0, 1_000_000]]): ArrayBuffer {
  const track = (events: number[]) => [0x4d, 0x54, 0x72, 0x6b, 0, 0, events.length >> 8, events.length & 255, ...events];
  const long = (n: number) => (n > 127 ? [128 + (n >> 7), n & 127] : [n]);
  let at = 0;
  const speeds = tempos.flatMap(([beat, micros]) => {
    const wait = (beat - at) * 480;
    at = beat;
    return [...long(wait), 0xff, 0x51, 3, micros >> 16, (micros >> 8) & 255, micros & 255];
  });
  // (running status, and a note ended by a note-on of velocity 0, as some writers do)
  const music = Array.from({ length: count }, () => [
    0, 0x90, 40, 80, ...Array.from({ length: pitched - 1 }, (_, k) => [0, 41 + k, 80]).flat(),
    ...Array.from({ length: drums }, (_, k) => [0, 0x99, 36 + k, 80]).flat(),
    ...long(480), 0x90, 40, 0, ...Array.from({ length: pitched - 1 }, (_, k) => [0, 41 + k, 0]).flat(),
    ...Array.from({ length: drums }, (_, k) => [0, 0x89, 36 + k, 0]).flat(),
  ]).flat();
  const end = [0, 0xff, 0x2f, 0];
  return new Uint8Array([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, 2, 1, 0xe0, ...track([...speeds, ...end]), ...track([...music, ...end])]).buffer;
}

it('counts the notes of a second, the drums apart, at the tempo of the file and through its changes', () => {
  expect(notesPerSecond(midi(8, { pitched: 6, drums: 3 }))).toEqual({ notes: 6, drums: 3 });
  expect(notesPerSecond(midi(8, { pitched: 6, drums: 3 }, [[0, 500_000]]))).toEqual({ notes: 12, drums: 6 });
  // (four quarters of a second, then four of half a second)
  expect(notesPerSecond(midi(8, { pitched: 6 }, [[0, 1_000_000], [4, 500_000]]))).toEqual({ notes: 8, drums: 0 });
});

it('tells only the score full of notes that has drums too: a piano played fast is as full, and right', () => {
  expect(tooFull(midi(8, { pitched: CROWDED.notes, drums: CROWDED.drums }))).toBe(true);
  expect(tooFull(midi(8, { pitched: CROWDED.notes - 1, drums: 12 }))).toBe(false);
  expect(tooFull(midi(8, { pitched: 30, drums: CROWDED.drums - 1 }))).toBe(false);
  expect(tooFull(midi(8, { pitched: 30 }))).toBe(false);
});

it('says nothing of a file with no notes, cut short, or that is not a MIDI', () => {
  const file = midi(8, { pitched: 20, drums: 5 });
  expect(tooFull(new ArrayBuffer(0))).toBe(false);
  expect(tooFull(new TextEncoder().encode('<score-partwise version="4.0"/>').buffer as ArrayBuffer)).toBe(false);
  for (let size = 0; size < file.byteLength; size += 7) expect(() => tooFull(file.slice(0, size))).not.toThrow();
  expect(tooFull(midi(1, { pitched: 20, drums: 5 }, [[0, 500_000]]))).toBe(false);
});
