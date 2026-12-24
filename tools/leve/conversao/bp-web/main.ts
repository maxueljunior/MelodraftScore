// Item L23e: runs the app's own Basic Pitch code (leve/src/audioToScore.ts, basicPitchRun.ts) on one audio file and
// leaves what came out in window.measured, for basicpitch-measure.mjs. ?name=cordas&input=python|decode&where=main|worker
//   input=python: the samples Basic Pitch read outside the browser (basicpitch_run.py's <name>.f32): the same notes or not
//   input=decode: the WAV read by the browser, as the app reads it (decodeAudio)
//   where=main: on the page's thread (what Chrome's CPU throttling slows: the simulated phone); worker: as the app runs it
import { convertOnDevice, decodeAudio } from '../../../../leve/src/audioToScore';
import { SAMPLE_RATE } from '../../../../leve/src/basicPitch';
import { transcribe } from '../../../../leve/src/basicPitchRun';

declare global {
  interface Window {
    measured?: Record<string, unknown>;
  }
}

const q = new URLSearchParams(location.search);
const name = q.get('name') ?? 'cordas';
(async () => {
  const began = performance.now();
  const audio =
    q.get('input') === 'python'
      ? new Float32Array(await (await fetch(`data/${name}.f32`)).arrayBuffer())
      : await decodeAudio(await (await fetch(`data/${name}.wav`)).blob());
  const decoded = performance.now();
  const seconds = audio.length / SAMPLE_RATE;
  let result: Record<string, unknown>;
  if (q.get('where') === 'worker') {
    const r = await convertOnDevice(audio, () => {}).done;
    result = { midi: [...r.midi], count: r.notes };
  } else {
    const r = await transcribe(audio, () => {});
    result = { midi: [...r.midi], notes: r.notes, count: r.notes.length, ms: r.ms };
  }
  window.measured = { ...result, audio_seconds: seconds, decode_ms: decoded - began, total_ms: performance.now() - began };
  document.title = 'Basic Pitch, measured: done';
})().catch((error: unknown) => {
  window.measured = { error: error instanceof Error ? `${error.message}\n${error.stack}` : String(error) };
});
