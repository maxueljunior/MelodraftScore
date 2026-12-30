// "Play and write" (item L71): the metronome, in an audio context of its own, so that nothing the engine does makes it
// late. The clock of the whole mode is the page's (performance.now, the MIDI messages' own): each click is given to the
// sound card ahead, for when it will be HEARD, so a slow output (Bluetooth) does not push the notes played with it.
import { setContextSink } from '../audioOutputs';

/** Clicks are given to the sound card this long before they are heard */
const AHEAD_MS = 250;

export interface Tap {
  /** When it is heard, in the page's clock */
  at: number;
  /** 2 a measure's first beat, 1 a beat, 0 what goes between them in a compound meter */
  weight: 0 | 1 | 2;
}

export class LiveClick {
  private context: AudioContext | null = null;
  /** The page's clock less the audio's, in milliseconds, for what is heard */
  private offset: number | null = null;
  private sounding: OscillatorNode[] = [];

  /** Inside a click or a key: browsers let sound start only then */
  open(sink: string): void {
    if (!this.context) {
      try {
        this.context = new AudioContext({ latencyHint: 'interactive' });
      } catch {
        return;
      }
      if (sink) setContextSink(this.context, sink).catch(() => {});
    }
    void this.context.resume().catch(() => {});
  }

  /** What the output adds between a sound made and heard, in milliseconds */
  get latency(): number {
    return Math.round(((this.context?.outputLatency || this.context?.baseLatency) ?? 0) * 1000);
  }

  /** The audio's clock against the page's, followed slowly: the two run apart by a few parts in a million */
  private read(): number | null {
    const context = this.context;
    if (!context || context.state !== 'running') return this.offset;
    const now = performance.now();
    const guess = now - (context.currentTime - (context.outputLatency || context.baseLatency || 0)) * 1000;
    const stamp = context.getOutputTimestamp?.();
    let seen = guess;
    if (stamp?.performanceTime && stamp.contextTime) {
      const heard = stamp.performanceTime - stamp.contextTime * 1000;
      // (a browser that gives a stamp of another clock, or of long ago, is not believed)
      if (Math.abs(heard - guess) < 400) seen = heard;
    }
    this.offset = this.offset === null || Math.abs(seen - this.offset) > 60 ? seen : this.offset + (seen - this.offset) * 0.05;
    return this.offset;
  }

  /** Gives the sound card the clicks to be heard soon; returns how many of `taps`, in order, are done */
  give(taps: Tap[], now: number): number {
    const offset = this.read();
    let done = 0;
    for (const { at, weight } of taps) {
      if (at > now + AHEAD_MS) break;
      done += 1;
      const context = this.context;
      if (!context || offset === null || context.state !== 'running') continue;
      const when = (at - offset) / 1000;
      if (when < context.currentTime) continue;
      const tone = context.createOscillator();
      const gain = context.createGain();
      tone.type = 'triangle';
      tone.frequency.value = weight === 2 ? 1760 : weight ? 1175 : 880;
      const loud = weight === 2 ? 0.5 : weight ? 0.32 : 0.1;
      gain.gain.setValueAtTime(0, when);
      gain.gain.linearRampToValueAtTime(loud, when + 0.001);
      gain.gain.exponentialRampToValueAtTime(0.0008, when + 0.045);
      tone.connect(gain).connect(context.destination);
      tone.start(when);
      tone.stop(when + 0.05);
      this.sounding.push(tone);
      tone.onended = () => (this.sounding = this.sounding.filter((o) => o !== tone));
    }
    return done;
  }

  /** The clicks on their way are not heard */
  hush(): void {
    for (const tone of this.sounding) {
      try {
        tone.stop();
      } catch {
        // (it has ended)
      }
    }
    this.sounding = [];
  }

  close(): void {
    this.hush();
    void this.context?.close().catch(() => {});
    this.context = null;
    this.offset = null;
  }
}
