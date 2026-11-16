// The sound. Downloaded only when the user first plays (never with the first screen): this file, then the audio
// engine and the sound font.
//
// The audio engine is the web prototype's MuseAudio.js (MuseScore's own audio engine: sequencer, mixer and
// FluidSynth, compiled apart from the app), run in an AudioWorklet by the prototype's worklet script, both as they
// are. This file does what the prototype's page code does around them (tools/engine-probe/overlay/src/web/appjs/
// distr/audiodriver.js and the sound font part of muimpl.js): it makes the worklet, hands it one end of a
// MessagePort and the engine's worker the other (the two then talk without the page), and gives the worklet the
// sound font when it asks.
import type { EngineClient } from './engineClient';
import type { AudioFiles } from './protocol';

/** What the page is told while the sound gets ready: the step, and for the sound font how much has come. */
export type AudioProgress = { step: 'engine' } | { step: 'soundFont'; received: number; total: number } | { step: 'starting' };

/** Why there is no sound, for a message to the user. */
export class AudioError extends Error {
  readonly reason: 'notBuilt' | 'failed';
  constructor(reason: 'notBuilt' | 'failed', message?: string) {
    super(message ?? reason);
    this.reason = reason;
  }
}

/** Where the sound font is kept between visits. Its address has the file's hash, so a kept copy is never stale. */
const SOUND_FONT_CACHE = 'notavia-sound-fonts-v1';

type WorkletMessage =
  | { type: 'DRIVER_INITED' }
  | { type: 'LOAD_SOUND_FONT'; requestId: number; url: string; path: string }
  | { type: 'SOUND_FONT_ADDED'; requestId: number; url: string; ok: number }
  | { type: 'debug'; msg: unknown }
  | { type: 'MIDI_OUT' };

async function fetchSoundFont(url: string, total: number, onProgress: (received: number) => void): Promise<ArrayBuffer> {
  let cache: Cache | null = null;
  try {
    // Cache Storage exists only on HTTPS and localhost; elsewhere the browser's own cache keeps the font.
    cache = globalThis.caches ? await caches.open(SOUND_FONT_CACHE) : null;
  } catch {
    cache = null;
  }
  const kept = await cache?.match(url).catch(() => undefined);
  if (kept) {
    onProgress(total);
    return kept.arrayBuffer();
  }
  const response = await fetch(url, cache ? { cache: 'no-store' } : undefined);
  if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
  const bytes = new Uint8Array(total);
  let received = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (received + value.length > bytes.length) throw new Error('the sound font is not the size expected');
    bytes.set(value, received);
    received += value.length;
    onProgress(received);
  }
  if (received !== total) throw new Error('the sound font did not come whole');
  if (cache) {
    // Older fonts go, then this one is kept. With no room to keep it, it is downloaded again on the next visit.
    try {
      for (const old of await cache.keys()) await cache.delete(old);
      await cache.put(url, new Response(bytes.slice(), { headers: { 'content-type': 'application/octet-stream' } }));
    } catch (error) {
      console.warn('could not keep the sound font:', error);
    }
  }
  return bytes.buffer;
}

export class AudioOutput {
  private readonly context: AudioContext;
  private node: AudioWorkletNode | null = null;
  private analyser: AnalyserNode | null = null;
  private readonly log: boolean;
  readonly ready: Promise<void>;

  /** `context` was made (and resumed) inside a click or key press: browsers let sound start only then. */
  constructor(
    context: AudioContext,
    engine: EngineClient,
    base: string,
    files: AudioFiles | null,
    /** The audio engine's own log goes to the browser's console. */
    log: boolean,
    onProgress: (progress: AudioProgress) => void,
  ) {
    this.context = context;
    this.log = log;
    this.ready = (files ? this.start(engine, base, files, onProgress) : Promise.reject(new AudioError('notBuilt'))).catch((error: unknown) => {
      void this.context.close();
      throw error instanceof AudioError ? error : new AudioError('failed', error instanceof Error ? error.message : String(error));
    });
  }

  private async start(engine: EngineClient, base: string, files: AudioFiles, onProgress: (progress: AudioProgress) => void): Promise<void> {
    const context = this.context;
    onProgress({ step: 'engine' });
    const [fontPath, fontSize, fontHash] = files.soundFont;
    // The audio engine names a sound font by its file name ("MS Basic"), so the address it is told has no hash.
    const fontUrl = `${base}${fontPath.split('/').map(encodeURIComponent).join('/')}`;
    // Everything is downloaded before anything is linked: if the network fails here, the next press starts again.
    // The two scripts go to the worklet as one, as in the prototype: the second calls what the first defines.
    const [texts, font] = await Promise.all([
      Promise.all(
        ['audio/MuseAudio.js', 'audio/audio_worklet_processor.js'].map(async (name) => {
          const response = await fetch(`${base}${name}?v=${files.engine}`);
          if (!response.ok) throw new Error(`could not download ${name} (${response.status})`);
          return response.text();
        }),
      ),
      fetchSoundFont(`${fontUrl}?v=${fontHash}`, fontSize, (received) => onProgress({ step: 'soundFont', received, total: fontSize })),
    ]);
    onProgress({ step: 'starting' });
    const code = URL.createObjectURL(new Blob([texts.join('')], { type: 'application/javascript' }));
    try {
      await context.audioWorklet.addModule(code);
    } finally {
      URL.revokeObjectURL(code);
    }
    const node = new AudioWorkletNode(context, 'musedriver-processor', {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [2],
    });
    this.node = node;

    const fontAdded = new Promise<void>((resolve, reject) => {
      node.port.onmessage = ({ data }: MessageEvent<WorkletMessage>) => {
        if (this.log && data.type !== 'MIDI_OUT') console.log('[audio]', data.type === 'debug' ? data.msg : data);
        if (data.type === 'DRIVER_INITED') {
          node.port.postMessage({ type: 'ADD_SOUND_FONT', url: fontUrl });
        } else if (data.type === 'LOAD_SOUND_FONT') {
          // Handed over, not copied: the worklet's file system keeps this same buffer as the file.
          node.port.postMessage({ type: 'SOUND_FONT_DATA', requestId: data.requestId, url: data.url, path: data.path, buffer: font }, [font]);
        } else if (data.type === 'SOUND_FONT_ADDED') {
          if (data.ok) resolve();
          else reject(new Error('the audio engine could not read the sound font'));
        }
      };
    });

    // One end of the port to the worklet, the other to the engine's worker.
    const channel = new MessageChannel();
    const linked = engine.request('playInit', { port: channel.port2 }, [channel.port2]);
    node.port.postMessage({ type: 'INITIALIZE_DRIVER', config: { MUSE_MODULE_AUDIO_WORKER: 'OFF' }, rpcPort: channel.port1, options: {} }, [channel.port1]);
    await Promise.all([linked, fontAdded]);

    // The audio engine starts only once it has the sound font: it then knows which sounds there are when the
    // score's tracks are added (the prototype does the same; a track added before would stay silent).
    node.connect(context.destination);
    void context.resume();
    // The output as the prototype's driver reports it (audiodriver.js, outputSpec).
    await engine.request('playStart', {
      sampleRate: context.sampleRate,
      samplesPerChannel: Math.max(Math.round(context.baseLatency * context.sampleRate), 128),
    });
  }

  /** Before each "play": a context the browser suspended (a tab left in the background) plays again. */
  resume(): void {
    if (this.context.state !== 'running') void this.context.resume();
  }

  /** The loudest sample going out now, from 0 to 1 (for the browser test, and later the mixer's meters). */
  peak(): number {
    if (!this.node) return 0;
    if (!this.analyser) {
      this.analyser = this.context.createAnalyser();
      this.analyser.fftSize = 2048;
      this.node.connect(this.analyser);
    }
    const samples = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(samples);
    let peak = 0;
    for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
    return peak;
  }
}
