// Items L26b and L26d: where a spoken phrase begins and ends, from how loud the sound is against what else is heard in the room: its steady
// noise (a fan, the street), short knocks (keys, a door), and people farther from the microphone. The figures were adjusted on
// tools/leve/voz/ruido.mjs.
//
// Also imported by the Node tools and the tests: only erasable TypeScript here.

/** All of a phrase so far. `cut`: how many times its beginning was found to be further on; with the same `cut`, a phrase only grows. */
interface SoFar {
  sound: Float32Array;
  cut: number;
  far: boolean;
}
/** What a piece of sound brought: `start` a phrase began; `more` it goes on; `pause` it may have ended (`silent`: the seconds since the
 *  voice did); `resume` it had not; `end` it had, and `loud` is how loud the voice was; `drop` what began was no phrase (a knock).
 *  `far`: much quieter than the last phrases of the one who dictates, so probably someone else. */
export type PhraseEvent =
  | { type: 'start' }
  | { type: 'resume' }
  | { type: 'drop' }
  | ({ type: 'more' } & SoFar)
  | ({ type: 'pause'; silent: number } & SoFar)
  | ({ type: 'end'; loud: number } & SoFar);

const FRAME = 0.02;
const frames = (seconds: number): number => Math.round(seconds / FRAME);
/** Of sound over the noise for a phrase to begin; of quiet for a pause (each time the voice comes back, `MORE` for the next one: who
 *  hesitates once does it again), and for the end; kept from before the beginning and after the end; the least a phrase has; the most. */
const BEGIN = frames(0.06);
const PAUSE = frames(0.24);
const MORE = frames(0.1);
const END = frames(0.7);
const BEFORE = frames(0.5);
const AFTER = frames(0.24);
const LEAST = frames(0.14);
const MOST = frames(20);
/** How often what was said so far is told. */
const SO_FAR = frames(0.16);
/** A frame is as loud as the middle one of so many: a knock is shorter than that, a word is not. */
const WIDE = 5;
/** The steady noise is the quietest moment of the last seconds. How many times louder than it a voice is, to begin and to go on, and the
 *  quietest that counts at all. */
const STEADY = frames(2);
const OVER = 2.4;
const STILL = 1.6;
const FLOOR = 0.0025;
/** In a phrase, what is this much quieter than its loudest is a pause: a microphone that turns itself up in the silence
 *  makes the room's noise as loud as it likes. */
const BELOW = 0.09;
/** What is left of the loudest after each frame: half in about 3 s. */
const FADES = 0.9955;
/** What else is heard: how loud the loudest twentieth of the last seconds between phrases was. A voice is twice as loud as that, but
 *  never asked to be louder than a part of how loud it is itself: `NEAR` of its last phrases to begin, `CAP` of this one to go on, `BACK`
 *  to go on after a pause. */
const AROUND = frames(8);
const HIGH = 0.95;
const TWICE = 2;
const NEAR = 0.5;
const CAP = 0.22;
const BACK = 0.6;
/** A phrase quieter than this part of the last ones is `far`. People do not say all their phrases as loud: with 0.7, one in ten of one's own
 *  was taken for someone else's (tools/leve/voz/cortes.mjs), and what is no music is told apart by what it says. */
const FARTHER = 0.35;
/** What is left of how loud the last phrases were after each frame: half in about a minute, for one who moves away. */
const FORGETS = 0.9998;
/** Going on takes `LOUD` loud frames among the last `AMONG`. */
const LOUD = 2;
const AMONG = 10;
/** The voice has gone and only what is around goes on: nearly all of the last moment (`AWAY`) is quieter than this part of the voice
 *  (`LESS`), and no louder than what is around or, where others are heard at all (`HEARD`), than what is said low (`LOW`); or, louder than
 *  what was around (someone began to talk), nearly all of a longer one is this `FAINT`. People say some words of a phrase much lower than
 *  the others: with less than this, one in five phrases was cut in the middle in a quiet room (tools/leve/voz/cortes.mjs). */
const GONE = frames(0.64);
const AWAY = frames(0.96);
const LESS = 0.6;
const ALIKE = 1.35;
const HEARD = 0.1;
const LOW = 0.4;
const LONG = frames(2);
const FAINT = 0.3;
/** Of the beginning of a phrase, before it was known to be one: it is the voice, and does not count as what is around. */
const ONSET = frames(0.12);
/** What a phrase begins with, as low as `LOW` for `LEADS`, or quieter than this part of its voice (`LEAD`) for `SOFTLY`, was not the voice,
 *  but what is around (many begin a phrase softly); what is quieter still (`FAR`), for longer, is left out of the phrase. */
const LEAD = 0.75;
const LEADS = frames(0.5);
const SOFTLY = frames(1.5);
const FAR = 0.25;
const FARS = frames(1);

/** The value that a part (0 to 1) of these are under. */
function part(values: ArrayLike<number>, of: number): number {
  const sorted = Float32Array.from(values).sort();
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * of))] : 0;
}

export class Phrases {
  private readonly rate: number;
  private readonly size: number;
  private rest = new Float32Array(0);
  /** The sound kept: all of the phrase, or the last moment before one. */
  private frames: Float32Array[] = [];
  /** How loud the last frames were, as they are and with the knocks out. (It begins in silence: who speaks as soon as the microphone opens
   *  is not the noise of the room.) */
  private readonly raw: number[] = [];
  private readonly last: number[] = [0];
  private loudest = 0;
  private speaking = false;
  private paused = false;
  /** Frames in a row over the noise, before a phrase; under it, in one. */
  private run = 0;
  private pauses = 0;
  /** How loud the phrase's loud frames were, and most of them; whether each of its last frames was one. */
  private voiced: number[] = [];
  private usual = 0;
  /** How loud each frame of it was, from the first loud one. */
  private lead: number[] = [];
  private marks: boolean[] = [];
  private around: number[] = [];
  private others = 0;
  /** How loud the phrases that were music were, lately. */
  private near = 0;
  private count = 0;
  private cut = 0;

  constructor(rate: number) {
    this.rate = rate;
    this.size = Math.round(rate * FRAME);
  }

  /** The room's steady noise. */
  private get quiet(): number {
    return Math.min(...this.last);
  }

  /** Whether what is around is nearly as loud as the voice: no gate can tell them apart for sure. */
  get crowded(): boolean {
    return this.near > 0 && Math.max(this.others, this.quiet * STILL) > this.near * 0.4;
  }

  /** What a phrase that ended was, once it is understood: the voice that dictates, or something else in the room. (What is no music and as
   *  loud as that voice may well be the same person, speaking of something else.) */
  judge(loud: number, music: boolean): void {
    if (music) this.near = this.near ? this.near * 0.7 + loud * 0.3 : loud;
    else if (loud < this.near * FARTHER) for (let i = 0; i < AROUND / 10; i += 1) this.around.push(loud);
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
    this.raw.push(Math.sqrt(sum / frame.length));
    if (this.raw.length > WIDE) this.raw.shift();
    const loud = [...this.raw].sort((a, b) => a - b)[this.raw.length >> 1];
    this.last.push(loud);
    if (this.last.length > STEADY) this.last.shift();
    this.count += 1;
    this.near *= FORGETS;
    this.loudest = this.speaking || this.run ? Math.max(loud, this.loudest * FADES) : loud;
    this.frames.push(frame);
    const noise = this.quiet;

    if (!this.speaking) {
      this.around.push(loud);
      if (this.around.length > AROUND) this.around.splice(0, this.around.length - AROUND);
      // (what is as loud as the voice was the voice, saying something else)
      if (this.count % 10 === 0) this.others = part(this.around, HIGH);
      const over = loud > Math.max(FLOOR, noise * OVER, Math.min(this.others * TWICE, this.near * NEAR));
      this.run = over ? this.run + 1 : 0;
      const keep = BEFORE + this.run;
      if (this.frames.length > keep) this.frames.splice(0, this.frames.length - keep);
      if (this.run < BEGIN) return;
      this.speaking = true;
      // (what the phrase began with is the voice, not what is around it)
      this.around.splice(-Math.min(this.around.length, this.run + ONSET));
      this.others = part(this.around, HIGH);
      this.paused = false;
      this.pauses = 0;
      this.voiced = this.last.slice(-this.run);
      this.usual = loud;
      this.lead = [...this.voiced];
      this.marks = [];
      this.run = 0;
      events.push({ type: 'start' });
      return;
    }

    const over = loud > Math.max(FLOOR, noise * STILL, this.loudest * BELOW, Math.min(this.others * TWICE, this.usual * (this.paused ? BACK : CAP)));
    if (over) this.voiced.push(loud);
    this.lead.push(loud);
    if (this.count % 10 === 0 || this.voiced.length < 20) this.usual = part(this.voiced, 0.8);
    if (this.count % 10 === 0) this.begins();
    this.marks.push(over);
    if (this.marks.length > AMONG) this.marks.shift();
    if (over && this.marks.filter(Boolean).length >= LOUD) {
      this.run = 0;
      if (this.paused) {
        this.paused = false;
        this.pauses += 1;
        events.push({ type: 'resume' });
      }
    } else this.run += 1;
    if (this.frames.length > BEFORE + GONE && this.count % 5 === 0) {
      const now = part(this.last.slice(-AWAY), 0.85);
      const gone = now < this.usual * LESS && now < Math.max(this.others * ALIKE, this.others > this.usual * HEARD ? this.usual * LOW : 0);
      if (gone || (this.frames.length > BEFORE + LONG && part(this.last.slice(-LONG), 0.9) < this.usual * FAINT)) this.run = Math.max(this.run, GONE);
    }
    if (this.run >= END || this.frames.length >= MOST) this.close(events);
    else if (!this.paused && this.run >= Math.min(END - 5, PAUSE + this.pauses * MORE) && this.voiced.length >= LEAST) {
      this.paused = true;
      events.push({ type: 'pause', ...this.soFar(), silent: this.run * FRAME });
    } else if (!this.paused && this.lead.length % SO_FAR === 0 && this.voiced.length >= LEAST) events.push({ type: 'more', ...this.soFar() });
  }

  /** Someone else was heard first, farther away, and the voice came over it: what it began with tells how loud the room is. */
  private begins(): void {
    const low = this.lead.findIndex((one) => one > this.usual * LOW);
    const before = low >= LEADS ? low : this.lead.findIndex((one) => one > this.usual * LEAD);
    if (low >= LEADS || before >= SOFTLY) {
      this.others = Math.max(this.others, part(this.lead.slice(0, before), HIGH));
      this.voiced = this.voiced.filter((one) => one > (this.usual * (low >= LEADS ? LOW : LEAD)) / 2);
    }
    const far = this.lead.findIndex((one) => one > this.usual * FAR);
    if (far < FARS || this.paused) return;
    this.frames.splice(0, far);
    this.lead.splice(0, far);
    this.cut += 1;
  }

  private close(events: PhraseEvent[]): void {
    events.push(this.voiced.length >= LEAST ? { type: 'end', ...this.soFar(), loud: part(this.voiced, 0.8) } : { type: 'drop' });
    this.speaking = false;
    this.paused = false;
    this.run = 0;
    this.frames = [];
  }

  /** (Where nothing else is heard there is nobody else: what is said low is the same person.) */
  private get far(): boolean {
    return this.others > this.near * HEARD && part(this.voiced, 0.8) < this.near * FARTHER;
  }

  private soFar(): SoFar {
    return { sound: this.sound(), cut: this.cut, far: this.far };
  }

  /** The phrase up to its last loud frame and a little more: a pause and the end that follows give the same sound. */
  private sound(): Float32Array {
    const count = Math.max(1, this.frames.length - Math.max(0, this.run - AFTER));
    const out = new Float32Array(count * this.size);
    for (let i = 0; i < count; i += 1) out.set(this.frames[i], i * this.size);
    return out;
  }

  /** Samples a second of what goes in. */
  get sampleRate(): number {
    return this.rate;
  }
}
