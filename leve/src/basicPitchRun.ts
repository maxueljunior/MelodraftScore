// File > Convert file…, audio that is not piano (item L23e of docs/LEVE.md): Basic Pitch's model (nmp.onnx of Basic
// Pitch 0.4.0, Spotify, Apache-2.0) run in ONNX Runtime Web (MIT), on the processor and on one core: the app's page is
// not cross-origin isolated (leve/public/_headers, item L16), and the graphics card is slower for these models (item
// L23a). Window after window as basic_pitch.inference.run_inference, then the notes and the MIDI file (basicPitch.ts).
// basicPitch.worker.ts runs it for the app; tools/leve/conversao/bp-web/ runs it to measure.
import * as ort from 'onnxruntime-web/wasm';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { PITCHES, midiOf, notesFrom, unwrap, windowAt, windowCount, WINDOW_SAMPLES, type Note } from './basicPitch';
import { fetchAgain, fetchFirst } from './fetchAgain';
import model from './models/basic-pitch-nmp.onnx?url';

export interface Transcription {
  midi: Uint8Array;
  notes: Note[];
  /** milliseconds: ONNX Runtime and the model downloaded and started, the model run, the notes made */
  ms: { load: number; model: number; notes: number };
}

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = { wasm };

/** The audio (22050 Hz, mono) to notes; `progress` gets the windows done of all, the first time once the model is
 *  ready. */
export async function transcribe(audio: Float32Array, progress: (done: number, total: number) => void): Promise<Transcription> {
  const began = performance.now();
  // (ONNX Runtime asks for its WebAssembly once: item L29)
  const [bytes] = await Promise.all([fetchAgain(model, async (response) => new Uint8Array(await response.arrayBuffer())), fetchFirst([wasm])]);
  const session = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] });
  const loaded = performance.now();
  const total = windowCount(audio.length);
  const notes: Float32Array[] = [];
  const onsets: Float32Array[] = [];
  progress(0, total);
  try {
    for (let w = 0; w < total; w += 1) {
      const input = new ort.Tensor('float32', windowAt(audio, w), [1, WINDOW_SAMPLES, 1]);
      // (basic_pitch.inference.Model.predict: "note" and "onset"; the pitch contour is for the pitch bends, not made here)
      const out = await session.run({ 'serving_default_input_2:0': input }, ['StatefulPartitionedCall:1', 'StatefulPartitionedCall:2']);
      notes.push(out['StatefulPartitionedCall:1'].data as Float32Array);
      onsets.push(out['StatefulPartitionedCall:2'].data as Float32Array);
      progress(w + 1, total);
    }
  } finally {
    await session.release();
  }
  const ran = performance.now();
  const frames = unwrap(notes, audio.length);
  const onset = unwrap(onsets, audio.length);
  if (frames.data.length !== frames.frames * PITCHES) throw new Error('unexpected model output');
  const found = notesFrom(frames.data, onset.data, frames.frames);
  return { midi: midiOf(found), notes: found, ms: { load: loaded - began, model: ran - loaded, notes: performance.now() - ran } };
}
