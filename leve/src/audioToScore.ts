// File > Convert file…, audio that is not piano (item L23e of docs/LEVE.md): converted on the device, by Basic Pitch
// (basicPitch.ts and basicPitch.worker.ts), never sent anywhere. The page reads the audio (the browser's own decoder,
// at Basic Pitch's 22050 Hz and in mono, as librosa.load gives it to Basic Pitch), and the worker turns it into a MIDI
// file. Piano goes to the conversion service instead (Transkun, item L23b), which is more accurate for it.
import { SAMPLE_RATE } from './basicPitch';
import type { BasicPitchAnswer } from './basicPitch.worker';
import { pieceMissing } from './pieces';

/** The audio as Basic Pitch reads it: 22050 samples a second, the channels averaged. Throws when the browser cannot
 *  read the file. */
export async function decodeAudio(file: Blob): Promise<Float32Array> {
  const context = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  const buffer = await context.decodeAudioData(await file.arrayBuffer());
  const mono = new Float32Array(buffer.length);
  for (let c = 0; c < buffer.numberOfChannels; c += 1) {
    const channel = buffer.getChannelData(c);
    for (let i = 0; i < mono.length; i += 1) mono[i] += channel[i];
  }
  if (buffer.numberOfChannels > 1) for (let i = 0; i < mono.length; i += 1) mono[i] /= buffer.numberOfChannels;
  return mono;
}

/** A conversion on the device: `done` gives the MIDI file and how many notes it has, `progress` how many of the
 *  model's windows are done (none while ONNX Runtime and the model download), and `cancel` stops it. */
export interface DeviceRun {
  done: Promise<{ midi: Uint8Array; notes: number }>;
  cancel(): void;
}

export function convertOnDevice(audio: Float32Array, progress: (done: number, total: number) => void): DeviceRun {
  const worker = new Worker(new URL('./basicPitch.worker.ts', import.meta.url), { type: 'module' });
  let fail: (error: Error) => void = () => {};
  const done = new Promise<{ midi: Uint8Array; notes: number }>((resolve, reject) => {
    fail = reject;
    worker.onmessage = (event: MessageEvent<BasicPitchAnswer>) => {
      const answer = event.data;
      if (answer.type === 'progress') progress(answer.done, answer.total);
      else {
        worker.terminate();
        if (answer.type === 'done') resolve({ midi: answer.midi, notes: answer.notes.length });
        else reject(new Error(answer.message));
      }
    };
    worker.onerror = (event) => {
      worker.terminate();
      // (with nothing to say, its script did not come: item L29)
      if (!event.message) pieceMissing();
      reject(new Error(event.message || 'the converter did not start'));
    };
  });
  worker.postMessage({ audio }, [audio.buffer]);
  return {
    done,
    cancel() {
      worker.terminate();
      fail(new Error('cancelled'));
    },
  };
}
