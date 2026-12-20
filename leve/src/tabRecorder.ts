// File > Convert file…, the sound of a tab (item L23f of docs/LEVE.md), in place of the desktop's link from YouTube or
// Audio.com (LinkEntryPage.qml): this app downloads no link (the sites' terms forbid it, and they block servers; registry,
// "Análise: Converter arquivo"). The person picks a tab that plays (getDisplayMedia with the tab's audio: Chrome and Edge
// on a computer; not Firefox, Safari or any phone), and its sound is kept, from the first sound on, as 16-bit mono PCM at
// a rate that lets the service's longest audio fit in its largest file, until Stop, the end of the sharing, or that
// longest audio. It becomes a WAV file, which goes on as any audio file chosen (convertFile.ts).

/** Where the sound of a tab can be recorded: here; not in this browser (a computer: Firefox, Safari), which is said; or
 *  not at all (a phone or a tablet without a mouse, where no browser records a tab), where nothing is shown. */
export type TabRecording = 'yes' | 'browser' | 'no';

export function tabRecording(): TabRecording {
  const ua = (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData;
  if (ua?.mobile || !matchMedia('(any-pointer: fine)').matches) return 'no';
  const devices = navigator.mediaDevices as MediaDevices | undefined;
  // (the tab's audio comes only where the browser knows its constraint for it: the Chromium browsers; Firefox and
  // Safari share a screen without its sound)
  const supported = devices?.getSupportedConstraints?.() as Record<string, boolean> | undefined;
  return typeof devices?.getDisplayMedia === 'function' && supported?.suppressLocalAudioPlayback && typeof AudioWorkletNode === 'function' ? 'yes' : 'browser';
}

/** The highest usual rate at which `maxSeconds` of 16-bit mono audio fit in `maxBytes` (a WAV file): 32000 for the
 *  service's 10 minutes and 50 MB. Basic Pitch reads at 22050 and Transkun at 44100 (its ffmpeg resamples). */
export function recordRate(maxBytes: number, maxSeconds: number): number {
  for (const rate of [44100, 32000, 22050, 16000]) if (44 + rate * 2 * maxSeconds <= maxBytes) return rate;
  return 16000;
}

/** A WAV file: 16-bit PCM, one channel. */
export function wavFile(samples: Int16Array, rate: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(44 + samples.byteLength);
  const view = new DataView(out.buffer);
  const text = (at: number, s: string) => [...s].forEach((ch, i) => view.setUint8(at + i, ch.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.byteLength, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.byteLength, true);
  out.set(new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength), 44);
  return out;
}

/** Below this peak a block is silence (-54 dBFS). */
export const QUIET = 0.002;

/** The sound kept, block by block: nothing until the first sound, but a quarter of a second before it; after the last
 *  sound, a quarter of a second; and never more than `maxSamples`. */
export class Takes {
  private before: Int16Array[] = [];
  private blocks: Int16Array[] = [];
  private kept = 0;
  /** the samples kept up to the end of the last block with sound */
  private lastSound = 0;
  started = false;
  readonly rate: number;
  readonly maxSamples: number;
  constructor(rate: number, maxSamples: number) {
    this.rate = rate;
    this.maxSamples = maxSamples;
  }

  get samples(): number {
    return this.kept;
  }
  get full(): boolean {
    return this.kept >= this.maxSamples;
  }

  /** Adds a block; gives its peak. */
  add(block: Float32Array): number {
    let peak = 0;
    const pcm = new Int16Array(block.length);
    for (let i = 0; i < block.length; i += 1) {
      const v = Math.max(-1, Math.min(1, block[i]));
      const a = Math.abs(v);
      if (a > peak) peak = a;
      pcm[i] = Math.round(v < 0 ? v * 0x8000 : v * 0x7fff);
    }
    if (this.full) return peak;
    const loud = peak >= QUIET;
    if (!this.started && !loud) {
      // (the silence before the first sound: the last blocks that make a quarter of a second, at least)
      this.before.push(pcm);
      let held = this.before.reduce((n, b) => n + b.length, 0);
      while (this.before.length > 1 && held - this.before[0].length >= this.rate / 4) held -= this.before.shift()!.length;
      return peak;
    }
    if (!this.started) {
      this.started = true;
      for (const b of this.before) this.keep(b);
      this.before = [];
    }
    this.keep(pcm);
    if (loud) this.lastSound = this.kept;
    return peak;
  }

  private keep(pcm: Int16Array): void {
    const room = this.maxSamples - this.kept;
    const part = pcm.length > room ? pcm.subarray(0, room) : pcm;
    this.blocks.push(part);
    this.kept += part.length;
  }

  /** The sound kept, to a quarter of a second after the last sound; null when no sound came. */
  result(): Int16Array | null {
    if (!this.started) return null;
    const length = Math.min(this.kept, this.lastSound + Math.round(this.rate / 4));
    const out = new Int16Array(length);
    let at = 0;
    for (const b of this.blocks) {
      if (at >= length) break;
      const part = b.subarray(0, length - at);
      out.set(part, at);
      at += part.length;
    }
    return out;
  }
}

/** Seconds as the time of a recording: 0:42, 10:00. */
export const clock = (seconds: number): string => {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

// The recorder in the audio thread: the channels averaged, sent to the page in blocks of 4096 samples.
const WORKLET = `registerProcessor('melodraft-tab-recorder', class extends AudioWorkletProcessor {
  constructor() { super(); this.block = new Float32Array(4096); this.at = 0; }
  process(inputs) {
    const input = inputs[0];
    if (input && input.length) {
      const n = input[0].length;
      for (let i = 0; i < n; i += 1) {
        let v = 0;
        for (let c = 0; c < input.length; c += 1) v += input[c][i];
        this.block[this.at++] = v / input.length;
        if (this.at === this.block.length) { this.port.postMessage(this.block, [this.block.buffer]); this.block = new Float32Array(4096); this.at = 0; }
      }
    }
    return true;
  }
});`;

/** Why a recording did not start. */
export type RecordRefusal = 'cancelled' | 'noAudio' | 'failed';

/** How a recording ended by itself: the longest audio reached, or the tab's sharing ended (the browser's Stop sharing,
 *  or the tab closed). */
export type RecordEnd = 'limit' | 'tab';

export interface RecordHooks {
  /** each block: its peak, the seconds kept, and whether the sound has come */
  block(peak: number, seconds: number, started: boolean): void;
  ended(why: RecordEnd): void;
}

/** A recording going on. */
export interface TabRecorder {
  /** Stops, and gives the WAV file's bytes and its seconds (null when no sound came). */
  stop(): { wav: Uint8Array<ArrayBuffer>; seconds: number } | null;
}

/** Asks for a tab (the browser's own window) and records its sound. Called right in a click: the browser asks for it.
 *  Rejects with a RecordRefusal. */
export async function recordTab(rate: number, maxSeconds: number, hooks: RecordHooks): Promise<TabRecorder> {
  const context = new AudioContext({ sampleRate: rate, latencyHint: 'playback' });
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: { displaySurface: 'browser' },
      audio: { suppressLocalAudioPlayback: false, echoCancellation: false, noiseSuppression: false, autoGainControl: false } as MediaTrackConstraints,
      // (a tab: not this one, nor a screen or the system's sound, which would take this page's own sounds too)
      preferCurrentTab: false,
      selfBrowserSurface: 'exclude',
      systemAudio: 'exclude',
      surfaceSwitching: 'include',
      monitorTypeSurfaces: 'exclude',
    } as DisplayMediaStreamOptions);
  } catch (error) {
    void context.close();
    throw ((error as Error)?.name === 'NotAllowedError' || (error as Error)?.name === 'AbortError' ? 'cancelled' : 'failed') satisfies RecordRefusal;
  }
  const audio = stream.getAudioTracks();
  if (!audio.length) {
    for (const track of stream.getTracks()) track.stop();
    void context.close();
    throw 'noAudio' satisfies RecordRefusal;
  }
  const code = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
  const takes = new Takes(rate, Math.floor(maxSeconds * rate));
  let over = false;
  const finish = () => {
    if (over) return false;
    over = true;
    for (const track of stream.getTracks()) track.stop();
    void context.close();
    return true;
  };
  try {
    await context.audioWorklet.addModule(code);
    await context.resume();
  } catch {
    finish();
    throw 'failed' satisfies RecordRefusal;
  } finally {
    URL.revokeObjectURL(code);
  }
  const node = new AudioWorkletNode(context, 'melodraft-tab-recorder', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
  node.port.onmessage = (event: MessageEvent<Float32Array>) => {
    if (over) return;
    const peak = takes.add(event.data);
    hooks.block(peak, takes.samples / rate, takes.started);
    if (takes.full && finish()) hooks.ended('limit');
  };
  context.createMediaStreamSource(new MediaStream(audio)).connect(node);
  // (the node gives silence; joined to the output so the browser runs it)
  node.connect(context.destination);
  for (const track of stream.getTracks()) {
    track.addEventListener('ended', () => {
      if (finish()) hooks.ended('tab');
    });
  }
  return {
    stop() {
      finish();
      const samples = takes.result();
      return samples ? { wav: wavFile(samples, rate), seconds: samples.length / rate } : null;
    },
  };
}
