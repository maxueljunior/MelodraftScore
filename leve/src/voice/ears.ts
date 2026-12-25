// Item L26b: the microphone, only while it is on: how loud each band is now (the living staff's strings), and the phrases
// (phrases.ts) at the recognizer's samples a second.
import { Phrases, type PhraseEvent } from './phrases';
import { RATE, Resampler } from './resample';
import recorderUrl from './recorder.worklet.js?url&no-inline';

/** Why the microphone could not be used. */
export type EarsProblem = 'denied' | 'none' | 'busy' | 'unsupported';

/** The bands' edges, in Hz: a voice's own note below, its consonants above. */
const EDGES = [80, 220, 450, 950, 2100, 4800];
/** What makes each band's usual level about the same. */
const GAINS = [1, 1.05, 1.25, 1.6, 2.1];

export interface EarsHost {
  heard(event: PhraseEvent): void;
  /** The microphone went away (unplugged, or taken back by the person or the system). */
  lost(): void;
}

export class Ears {
  private readonly host: EarsHost;
  private context: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private bins = new Float32Array(0);
  /** The loudest band of the last seconds, in dB. */
  private top = -58;
  private phrases: Phrases | null = null;
  /** Counts the times it was opened: what comes from an earlier one is left out. */
  private turn = 0;

  constructor(host: EarsHost) {
    this.host = host;
  }

  get open(): boolean {
    return !!this.stream;
  }

  /** Asks for the microphone and listens. */
  async start(): Promise<EarsProblem | null> {
    if (this.stream) return null;
    if (!navigator.mediaDevices?.getUserMedia || !('AudioWorkletNode' in window)) return 'unsupported';
    this.turn += 1;
    const { turn } = this;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: false } });
    } catch (error) {
      const name = error instanceof DOMException ? error.name : '';
      return name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : name === 'NotFoundError' ? 'none' : 'busy';
    }
    const close = (): void => stream.getTracks().forEach((track) => track.stop());
    if (turn !== this.turn) {
      close();
      return null;
    }
    try {
      this.context ??= new AudioContext({ latencyHint: 'interactive' });
      const { context } = this;
      await context.resume();
      await context.audioWorklet.addModule(recorderUrl);
      if (turn !== this.turn) {
        close();
        return null;
      }
      const source = context.createMediaStreamSource(stream);
      const analyser = new AnalyserNode(context, { fftSize: 1024, smoothingTimeConstant: 0.55 });
      const recorder = new AudioWorkletNode(context, 'melodraft-voice', { numberOfOutputs: 0 });
      source.connect(analyser);
      source.connect(recorder);
      const phrases = new Phrases(RATE);
      const resampler = new Resampler(context.sampleRate);
      this.phrases = phrases;
      recorder.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
        if (turn === this.turn) phrases.push(resampler.push(data)).forEach((event) => this.host.heard(event));
      };
      this.bins = new Float32Array(analyser.frequencyBinCount);
      this.analyser = analyser;
      this.stream = stream;
      stream.getAudioTracks()[0].addEventListener('ended', () => {
        if (turn !== this.turn) return;
        this.stop();
        this.host.lost();
      });
    } catch {
      close();
      return 'busy';
    }
    return null;
  }

  /** The microphone off, and its light. What was being said until now is a phrase. */
  stop(): void {
    const events = this.phrases?.finish() ?? [];
    this.turn += 1;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.analyser?.disconnect();
    this.analyser = null;
    this.phrases = null;
    void this.context?.suspend();
    for (const event of events) this.host.heard(event);
  }

  /** What a phrase was, once it is understood: so it learns how loud the one who dictates is, and how loud the others. */
  judge(loud: number, music: boolean): void {
    this.phrases?.judge(loud, music);
  }

  /** Whether what is around is nearly as loud as the voice. */
  get crowded(): boolean {
    return !!this.phrases?.crowded;
  }

  /** The bands now, from the lowest, 0 to 1. */
  levels(): number[] {
    const { analyser, context, bins } = this;
    if (!analyser || !context) return EDGES.slice(1).map(() => 0);
    analyser.getFloatFrequencyData(bins);
    const width = context.sampleRate / analyser.fftSize;
    // (each microphone and each voice has its own loudness: against the loudest of the last seconds)
    this.top = Math.max(-58, this.top - 0.04);
    const levels = GAINS.map((_, i) => {
      let top = -Infinity;
      for (let bin = Math.max(1, Math.round(EDGES[i] / width)); bin <= Math.min(bins.length - 1, Math.round(EDGES[i + 1] / width)); bin += 1) top = Math.max(top, bins[bin]);
      return top;
    });
    this.top = Math.max(this.top, ...levels);
    return levels.map((level, i) => Math.min(1, Math.max(0, (level - this.top + 42) / 42) ** 1.8 * GAINS[i]));
  }
}
