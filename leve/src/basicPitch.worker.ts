// File > Convert file…, audio that is not piano (item L23e of docs/LEVE.md): the worker that runs Basic Pitch
// (basicPitchRun.ts) away from the page, so the app stays responsive. It gets the audio (22050 Hz, mono:
// audioToScore.ts), says how far it is, and answers with the MIDI file of the notes. Started only for a conversion, with
// what it downloads (ONNX Runtime and the model, both from the app's own address); the page ends it to cancel.
import { transcribe, type Transcription } from './basicPitchRun';

export type BasicPitchAnswer =
  | { type: 'progress'; done: number; total: number }
  | ({ type: 'done' } & Transcription)
  | { type: 'error'; message: string };

const say = (answer: BasicPitchAnswer, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(answer, transfer);

self.onmessage = async (event: MessageEvent<{ audio: Float32Array }>) => {
  try {
    const result = await transcribe(event.data.audio, (done, total) => say({ type: 'progress', done, total }));
    say({ type: 'done', ...result }, [result.midi.buffer]);
  } catch (error) {
    say({ type: 'error', message: error instanceof Error ? error.message : String(error) });
  }
};
