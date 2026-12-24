// File > Convert file…, audio that is not piano (item L23e of docs/LEVE.md): Basic Pitch 0.4.0 (Spotify, Apache-2.0;
// https://github.com/spotify/basic-pitch), the parts of it that are not its model, rewritten from its Python
// (basic_pitch/inference.py and note_creation.py) with its defaults, so the notes come out the same as
// `basic-pitch <out> <audio>` gives (tools/leve/conversao/basicpitch_run.py, and the measure in the registry, L23e):
// the audio cut into the windows the model reads, its outputs put back together, the notes made from them, and a MIDI
// file the engine's importer opens. The model runs in basicPitch.worker.ts. Plain logic, so tests/unit drives it.
// Not here: the pitch bends (the score has no use for them; the notes are the same without them).

export const SAMPLE_RATE = 22050;
const FFT_HOP = 256;
/** the samples of one window (AUDIO_N_SAMPLES) and the frames the model gives for it (ANNOT_N_FRAMES) */
export const WINDOW_SAMPLES = SAMPLE_RATE * 2 - FFT_HOP;
const ANNOTATIONS_FPS = Math.floor(SAMPLE_RATE / FFT_HOP);
const WINDOW_FRAMES = ANNOTATIONS_FPS * 2;
const OVERLAP_FRAMES = 30;
const OVERLAP_SAMPLES = OVERLAP_FRAMES * FFT_HOP;
const HOP_SAMPLES = WINDOW_SAMPLES - OVERLAP_SAMPLES;
/** the 88 keys of a piano, from A0 (MIDI 21) */
export const PITCHES = 88;
const MIDI_OFFSET = 21;
const MAX_FREQ_IDX = 87;
// predict()'s defaults
const ONSET_THRESHOLD = 0.5;
const FRAME_THRESHOLD = 0.3;
const MIN_NOTE_FRAMES = Math.round((127.7 / 1000) * (SAMPLE_RATE / FFT_HOP));
const ENERGY_TOLERANCE = 11;

/** How many windows the model reads for this many samples (get_audio_input: half an overlap of silence before). */
export const windowCount = (samples: number): number => Math.ceil((samples + OVERLAP_SAMPLES / 2) / HOP_SAMPLES);

/** Window `index` of the audio (window_audio_file), the zeros past the end included. */
export function windowAt(audio: Float32Array, index: number): Float32Array {
  const window = new Float32Array(WINDOW_SAMPLES);
  // (the padded audio starts with OVERLAP_SAMPLES / 2 zeros)
  const from = index * HOP_SAMPLES - OVERLAP_SAMPLES / 2;
  const start = Math.max(0, from);
  const end = Math.min(audio.length, from + WINDOW_SAMPLES);
  if (end > start) window.set(audio.subarray(start, end), start - from);
  return window;
}

/** unwrap_output for the outputs of the windows in order (each WINDOW_FRAMES × PITCHES): the overlapping frames off
 *  both ends of each, joined, and cut to the audio's length. */
export function unwrap(windows: Float32Array[], samples: number): { frames: number; data: Float32Array } {
  const half = OVERLAP_FRAMES / 2;
  const kept = WINDOW_FRAMES - 2 * half;
  const frames = Math.min(windows.length * kept, Math.floor(samples * (ANNOTATIONS_FPS / SAMPLE_RATE)));
  const data = new Float32Array(frames * PITCHES);
  for (let w = 0; w < windows.length; w += 1) {
    const at = w * kept;
    if (at >= frames) break;
    const count = Math.min(kept, frames - at);
    data.set(windows[w].subarray(half * PITCHES, (half + count) * PITCHES), at * PITCHES);
  }
  return { frames, data };
}

/** A note: start and end in seconds, its MIDI pitch, and its amplitude (0 to 1). */
export type Note = [start: number, end: number, pitch: number, amplitude: number];

/** get_infered_onsets: the onsets the model gives, or larger where the frames jump up. */
function inferredOnsets(onsets: Float32Array, frames: Float32Array, count: number): Float64Array | null {
  const diff = new Float64Array(count * PITCHES);
  let maxDiff = 0;
  let maxOnset = -Infinity;
  for (let t = 0; t < count; t += 1) {
    for (let f = 0; f < PITCHES; f += 1) {
      const i = t * PITCHES + f;
      if (onsets[i] > maxOnset) maxOnset = onsets[i];
      if (t < 2) continue;
      const d = Math.min(frames[i] - frames[i - PITCHES], frames[i] - frames[i - 2 * PITCHES]);
      if (d > 0) {
        diff[i] = d;
        if (d > maxDiff) maxDiff = d;
      }
    }
  }
  // (with no jump at all, Python divides by zero and every onset turns NaN: none is a peak)
  if (maxDiff === 0) return null;
  const out = new Float64Array(count * PITCHES);
  for (let i = 0; i < out.length; i += 1) out[i] = Math.max(onsets[i], (maxOnset * diff[i]) / maxDiff);
  return out;
}

const mean = (frames: Float32Array, from: number, to: number, f: number): number => {
  let sum = 0;
  for (let t = from; t < to; t += 1) sum += frames[t * PITCHES + f];
  return sum / (to - from);
};

/** output_to_notes_polyphonic with predict()'s defaults, and the frames turned into seconds (model_frames_to_time):
 *  `frames` and `onsets` are the unwrapped outputs (count × PITCHES). Notes in the order Python makes them. */
export function notesFrom(frames: Float32Array, onsets: Float32Array, count: number): Note[] {
  const notes: [number, number, number, number][] = [];
  const energy = Float64Array.from(frames);
  const clear = (t: number, f: number) => {
    const i = t * PITCHES + f;
    energy[i] = 0;
    if (f < MAX_FREQ_IDX) energy[i + 1] = 0;
    if (f > 0) energy[i - 1] = 0;
  };
  const onset = inferredOnsets(onsets, frames, count);
  if (onset) {
    // scipy.signal.argrelmax along time (strictly larger than both neighbours; never the first or last frame), at the
    // threshold, and from the last onset back (by time, then by pitch)
    for (let t = count - 2; t >= 1; t -= 1) {
      for (let f = PITCHES - 1; f >= 0; f -= 1) {
        const i = t * PITCHES + f;
        const v = onset[i];
        if (!(v > onset[i - PITCHES] && v > onset[i + PITCHES] && v >= ONSET_THRESHOLD)) continue;
        let k = 0;
        let end = t + 1;
        for (; end < count - 1 && k < ENERGY_TOLERANCE; end += 1) k = energy[end * PITCHES + f] < FRAME_THRESHOLD ? k + 1 : 0;
        end -= k;
        if (end - t <= MIN_NOTE_FRAMES) continue;
        for (let s = t; s < end; s += 1) clear(s, f);
        notes.push([t, end, f + MIDI_OFFSET, mean(frames, t, end, f)]);
      }
    }
  }
  // The "melodia trick": from the strongest frame left, a note each way while the energy lasts. The frames only ever go
  // to zero, so taking them in the order of their energy (ties by place, as numpy's argmax) is the same as asking for the
  // largest again each time.
  const order: number[] = [];
  for (let i = 0; i < energy.length; i += 1) if (energy[i] > FRAME_THRESHOLD) order.push(i);
  order.sort((a, b) => energy[b] - energy[a] || a - b);
  for (const at of order) {
    if (energy[at] === 0) continue;
    const mid = Math.floor(at / PITCHES);
    const f = at % PITCHES;
    energy[at] = 0;
    let i = mid + 1;
    let k = 0;
    while (i < count - 1 && k < ENERGY_TOLERANCE) {
      k = energy[i * PITCHES + f] < FRAME_THRESHOLD ? k + 1 : 0;
      clear(i, f);
      i += 1;
    }
    const end = i - 1 - k;
    i = mid - 1;
    k = 0;
    while (i > 0 && k < ENERGY_TOLERANCE) {
      k = energy[i * PITCHES + f] < FRAME_THRESHOLD ? k + 1 : 0;
      clear(i, f);
      i -= 1;
    }
    const start = i + 1 + k;
    if (end - start <= MIN_NOTE_FRAMES) continue;
    notes.push([start, end, f + MIDI_OFFSET, mean(frames, start, end, f)]);
  }
  // model_frames_to_time
  const offset = (FFT_HOP / SAMPLE_RATE) * (WINDOW_FRAMES - WINDOW_SAMPLES / FFT_HOP) + 0.0018;
  const time = (t: number) => (t * FFT_HOP) / SAMPLE_RATE - offset * Math.floor(t / WINDOW_FRAMES);
  return notes.map(([s, e, p, a]) => [time(s), time(e), p, a]);
}

/** The notes as a standard MIDI file (format 1, 120 beats a minute and 220 ticks a beat, as pretty_midi writes it),
 *  one piano track: the score is a reduction of what sounded. */
export function midiOf(notes: readonly Note[]): Uint8Array<ArrayBuffer> {
  const TICKS = 220;
  const tick = (seconds: number) => Math.max(0, Math.round(seconds * 2 * TICKS));
  const events: { tick: number; on: boolean; pitch: number; velocity: number }[] = [];
  for (const [start, end, pitch, amplitude] of notes) {
    const velocity = Math.min(127, Math.max(1, Math.round(127 * amplitude)));
    events.push({ tick: tick(start), on: true, pitch, velocity }, { tick: tick(end), on: false, pitch, velocity: 0 });
  }
  // (at the same tick a note ends before the next begins)
  events.sort((a, b) => a.tick - b.tick || Number(a.on) - Number(b.on) || a.pitch - b.pitch);
  const text = (s: string) => [...s].map((c) => c.charCodeAt(0));
  const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  const vlq = (n: number) => {
    const out = [n & 127];
    for (n >>>= 7; n > 0; n >>>= 7) out.unshift((n & 127) | 128);
    return out;
  };
  const track = (body: number[]) => [...text('MTrk'), ...u32(body.length + 4), ...body, 0, 255, 47, 0];
  // the tempo: 500000 microseconds a beat
  const head = [...text('MThd'), ...u32(6), 0, 1, 0, 2, 0, TICKS, ...track([0, 255, 81, 3, 7, 161, 32])];
  // (one push per value: a long piece has more of them than a call takes as arguments)
  const body: number[] = [0, 192, 0];
  let last = 0;
  for (const e of events) {
    for (const b of vlq(e.tick - last)) body.push(b);
    body.push(e.on ? 144 : 128, e.pitch, e.velocity);
    last = e.tick;
  }
  const notesHead = [...text('MTrk'), ...u32(body.length + 4)];
  const out = new Uint8Array(head.length + notesHead.length + body.length + 4);
  out.set(head);
  out.set(notesHead, head.length);
  out.set(body, head.length + notesHead.length);
  out.set([0, 255, 47, 0], head.length + notesHead.length + body.length);
  return out;
}
