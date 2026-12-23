// Item L26b: where a spoken phrase begins and ends, from how loud the sound is against the room's own noise.
//
// Also imported by the Node tools and the tests: only erasable TypeScript here.

/** What a piece of sound brought: `start` a phrase began; `pause` it may have ended (the sound so far comes along, so that it can
 *  be worked on already); `resume` it had not; `end` it had, `sound` is the phrase; `drop` what began was no phrase (a knock). */
export type PhraseEvent =
  | { type: 'start' }
  | { type: 'resume' }
  | { type: 'drop' }
  | { type: 'pause' | 'end'; sound: Float32Array };

const FRAME = 0.02;
/** Seconds: of sound over the noise for a phrase to begin; of quiet for a pause, and for the end; kept from before the beginning;
 *  the least a phrase has; the most (Whisper hears 30). */
const BEGIN = 0.06;
const PAUSE = 0.28;
const END = 0.65;
const BEFORE = 0.3;
const LEAST = 0.14;
const MOST = 20;
/** How many times louder than the noise a voice is, to begin and to go on, and the quietest that counts at all. */
const OVER = 3.2;
const STILL = 2;
const FLOOR = 0.0025;
/** In a phrase, what is this much quieter than its loudest is a pause: a microphone that turns itself up in the silence
 *  makes the room's noise as loud as it likes. */
const BELOW = 0.09;
/** What is left of the loudest after each frame: half in about 3 s. */
const FADES = 0.9955;

export class Phrases {
  private readonly rate: number;
  private readonly size: number;
  private rest = new Float32Array(0);
  /** The sound kept: all of the phrase, or the last moment before one. */
  private frames: Float32Array[] = [];
  private noise = 0.004;
  private loudest = 0;
  private speaking = false;
  private paused = false;
  /** Frames in a row over the noise, before a phrase; under it, in one. */
  private run = 0;
  private voiced = 0;

  constructor(rate: number) {
    this.rate = rate;
    this.size = Math.round(rate * FRAME);
  }

  /** The noise of the room as measured: for the tests. */
  get quiet(): number {
    return this.noise;
  }

  /** Takes a piece of sound, of any length. */
  push(sound: Float32Array): PhraseEvent[] {
    const all = new Float32Array(this.rest.length + sound.length);
    all.set(this.rest);
    all.set(sound, this.rest.length);
    const events: PhraseEvent[] = [];
    let at = 0;
    for (; at + this.size <= all.length; at += this.size) this.frame(all.slice(at, at + this.size), events);
    this.rest = all.slice(at);
    return events;
  }

  /** Whoever speaks says it is over (let go of the button). */
  finish(): PhraseEvent[] {
    const events: PhraseEvent[] = [];
    if (this.speaking) this.close(events);
    this.frames = [];
    this.run = 0;
    return events;
  }

  private frame(frame: Float32Array, events: PhraseEvent[]): void {
    let sum = 0;
    for (const v of frame) sum += v * v;
    const loud = Math.sqrt(sum / frame.length);
    this.loudest = this.speaking || this.run ? Math.max(loud, this.loudest * FADES) : loud;
    const over = loud > Math.max(FLOOR, this.noise * (this.speaking ? STILL : OVER), this.speaking ? this.loudest * BELOW : 0);
    // The noise follows what is quiet at once, and what is loud very slowly (a fan that was turned on)
    this.noise += (loud - this.noise) * (loud < this.noise ? 0.2 : this.speaking ? 0.0004 : 0.006);
    this.frames.push(frame);

    if (!this.speaking) {
      this.run = over ? this.run + 1 : 0;
      const keep = Math.round(BEFORE / FRAME) + this.run;
      if (this.frames.length > keep) this.frames.splice(0, this.frames.length - keep);
      if (this.run * FRAME < BEGIN) return;
      this.speaking = true;
      this.paused = false;
      this.voiced = this.run;
      this.run = 0;
      events.push({ type: 'start' });
      return;
    }
    if (over) {
      this.voiced += 1;
      this.run = 0;
      if (this.paused) {
        this.paused = false;
        events.push({ type: 'resume' });
      }
    } else this.run += 1;
    const quiet = this.run * FRAME;
    if (quiet >= END || this.frames.length * FRAME >= MOST) this.close(events);
    else if (!this.paused && quiet >= PAUSE && this.voiced * FRAME >= LEAST) {
      this.paused = true;
      events.push({ type: 'pause', sound: this.sound() });
    }
  }

  private close(events: PhraseEvent[]): void {
    events.push(this.voiced * FRAME >= LEAST ? { type: 'end', sound: this.sound() } : { type: 'drop' });
    this.speaking = false;
    this.paused = false;
    this.run = 0;
    this.frames = [];
  }

  /** The phrase up to its last loud frame and a little more: a pause and the end that follows give the same sound. */
  private sound(): Float32Array {
    const count = Math.max(1, this.frames.length - Math.max(0, this.run - Math.round(0.16 / FRAME)));
    const out = new Float32Array(count * this.size);
    for (let i = 0; i < count; i += 1) out.set(this.frames[i], i * this.size);
    return out;
  }

  /** Samples a second of what goes in. */
  get sampleRate(): number {
    return this.rate;
  }
}
