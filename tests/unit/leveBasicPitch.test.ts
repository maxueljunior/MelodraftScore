// Item L23e: Basic Pitch's code outside its model (leve/src/basicPitch.ts) against its Python. The notes expected below
// are what basic_pitch.note_creation (0.4.0) gives for the same made-up model outputs: output_to_notes_polyphonic with
// predict()'s defaults, and model_frames_to_time. The same notes for real audio, in the browser: registry, L23e.
import { describe, expect, it } from 'vitest';
import { PITCHES, WINDOW_SAMPLES, midiOf, notesFrom, unwrap, windowAt, windowCount, type Note } from '../../leve/src/basicPitch';

describe('Basic Pitch outside its model', () => {
  it('cuts the audio into the windows the model reads, half an overlap of silence first', () => {
    // (Python: range(0, len(audio) + 3840, 36164))
    expect(windowCount(0)).toBe(1);
    expect(windowCount(36164 - 3840)).toBe(1);
    expect(windowCount(36164 - 3840 + 1)).toBe(2);
    expect(windowCount(22050 * 60)).toBe(Math.ceil((22050 * 60 + 3840) / 36164));
    const audio = Float32Array.from({ length: 80_000 }, (_, i) => i + 1);
    const first = windowAt(audio, 0);
    expect(first.length).toBe(WINDOW_SAMPLES);
    expect(first[3839]).toBe(0);
    expect(first[3840]).toBe(1);
    const second = windowAt(audio, 1);
    expect(second[0]).toBe(36164 - 3840 + 1);
    const last = windowAt(audio, windowCount(audio.length) - 1);
    expect(last[last.length - 1]).toBe(0);
  });

  it('puts the windows back together without their overlapping frames, cut to the length of the audio', () => {
    const windows = [0, 1].map((w) => Float32Array.from({ length: 172 * PITCHES }, (_, i) => w * 1000 + Math.floor(i / PITCHES)));
    const { frames, data } = unwrap(windows, 22050 * 3);
    // floor(66150 * 86 / 22050) = 258, and 2 windows keep 142 frames each
    expect(frames).toBe(258);
    expect(data[0]).toBe(15);
    expect(data[141 * PITCHES]).toBe(156);
    expect(data[142 * PITCHES]).toBe(1015);
    expect(data[257 * PITCHES]).toBe(1130);
  });

  it('makes the same notes as Python from the same model outputs', () => {
    const T = 300;
    const frames = new Float32Array(T * PITCHES);
    const onsets = new Float32Array(T * PITCHES);
    const set = (m: Float32Array, t: number, f: number, v: number) => (m[t * PITCHES + f] = v);
    // a note with its onset: MIDI 60, frames 10 to 40
    for (let t = 10; t <= 40; t += 1) set(frames, t, 39, 0.8);
    set(onsets, 10, 39, 0.9);
    set(onsets, 9, 39, 0.2);
    set(onsets, 11, 39, 0.3);
    // a note with no onset, across two windows: MIDI 71, frames 150 to 199, louder and louder
    for (let t = 150; t < 200; t += 1) set(frames, t, 50, Math.fround(0.4 + ((t - 150) * 0.3) / 49));
    // too short to be a note
    for (let t = 60; t < 65; t += 1) set(frames, t, 20, 0.9);
    set(onsets, 60, 20, 0.95);
    // a chord
    for (let t = 220; t <= 260; t += 1) {
      set(frames, t, 30, 0.5);
      set(frames, t, 34, 0.6);
    }
    set(onsets, 220, 30, 0.7);
    set(onsets, 220, 34, 0.8);
    // a note that stops for 5 frames and starts again: a second onset, found from the jump in the frames
    for (let t = 100; t < 130; t += 1) set(frames, t, 45, t >= 112 && t < 117 ? 0.1 : 0.9);
    set(onsets, 100, 45, 0.6);
    const python: Note[] = [
      [2.5438689342403626, 3.019878004535147, 55, 0.6],
      [2.5438689342403626, 3.019878004535147, 51, 0.5],
      [1.3583673469387756, 1.509297052154195, 66, 0.9],
      [1.1609977324263039, 1.3003174603174603, 66, 0.9],
      [0.11609977324263039, 0.47600907029478456, 60, 0.8],
      [1.7414965986394557, 2.3000594104308387, 71, 0.546939],
    ];
    const notes = notesFrom(frames, onsets, T);
    expect(notes.map(([s, e, p]) => [s, e, p])).toEqual(python.map(([s, e, p]) => [s, e, p]));
    notes.forEach(([, , , a], i) => expect(a).toBeCloseTo(python[i][3], 5));
  });

  it('makes no note from silence', () => {
    const frames = new Float32Array(100 * PITCHES);
    expect(notesFrom(frames, frames, 100)).toEqual([]);
  });

  it('writes a MIDI file the way pretty_midi does: 120 a minute, 220 ticks a beat, a piano', () => {
    const midi = midiOf([
      [0.5, 1, 60, 0.8],
      [1, 1.5, 60, 0.4],
    ]);
    const text = (at: number) => String.fromCharCode(...midi.subarray(at, at + 4));
    expect(text(0)).toBe('MThd');
    expect([...midi.subarray(8, 14)]).toEqual([0, 1, 0, 2, 0, 220]);
    expect(text(14)).toBe('MTrk');
    const second = 14 + 8 + midi[21];
    expect(text(second)).toBe('MTrk');
    // the program (piano), then on at 220 ticks, off at 440 before the next on at 440, off at 660, and the end
    expect([...midi.subarray(second + 8)]).toEqual([0, 192, 0, 129, 92, 144, 60, 102, 129, 92, 128, 60, 0, 0, 144, 60, 51, 129, 92, 128, 60, 0, 0, 255, 47, 0]);
  });
});
