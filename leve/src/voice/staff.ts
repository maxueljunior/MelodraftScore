// Item L26b: the living staff of the voice panel, on a canvas. The five lines are strings that the voice shakes: each has
// a band of its sound, the low ones below, and the waves come out of the microphone, at the right. They still at the pen (Melodraft's own),
// which writes what was understood: the note leaves the wave in tangerine, with the word it was understood from under it, as
// a song's words are, so that whoever speaks can check without looking away. The time a wave takes from the edge to the pen is about the time it takes
// to understand a phrase, and so the wait is something to look at.
//
// The live waveform (a level kept for each moment, that runs to the left) follows the behaviour of ElevenLabs' Live
// Waveform on 21st.dev (https://21st.dev/@ElevenLabs-crawled/components/live-waveform); the rest is ours.
import { FLAG, GLYPHS, headFor, REST, type GlyphName } from './glyphs';
import { PEN_PARTS } from './penShape';

const SIGN: Record<string, GlyphName> = { '#': 'sharp', b: 'flat', n: 'natural', '##': 'doubleSharp', bb: 'doubleFlat' };

/** What one note (or rest) on the staff looks like. */
export interface StaffNote {
  /** Lines and spaces up from the bottom line; null for a rest. */
  steps: { step: number; accidental: '' | '#' | 'b' | 'n' | '##' | 'bb' }[];
  /** 1, 2, 4, 8 or 16. */
  duration: number;
  dots: number;
  /** The word it was understood from. */
  word: string;
}

interface Shown extends StaffNote {
  /** 0 in pencil. */
  id: number;
  /** Where it stands, counted in notes, and where it goes to. */
  place: number;
  to: number;
  born: number;
  /** When it began to leave (undone, or changed for another), or 0; `rubbed`: it was in pencil. */
  left: number;
  rubbed?: boolean;
  /** Where each head is drawn: it runs after `steps` when the note is put right. */
  drawn: number[];
  dried: number;
}

/** Levels of the five bands, from the lowest, 0 to 1. */
export type Levels = readonly number[];

export interface StaffInks {
  /** The lines, the words, and the notes when they dry. */
  line: string;
  fresh: string;
  /** The size of the words, in pixels. */
  letters: number;
}

const LINES = 5;
/** The most and the least room of a note, in staff spaces. */
const WIDE = 3.6;
const TIGHT = 2.4;
/** Where the clef ends and where a note is no longer under it, in staff spaces. */
const CLEAR = [3.6, 6];
/** From the last note to the pen, in staff spaces. */
const REACH = 2.6;
/** Seconds a wave takes from the microphone to the pen. */
const TRAVEL = 1.5;
const HISTORY = 240;
const paths = new Map<GlyphName, Path2D>();
const glyph = (name: GlyphName): Path2D => {
  let path = paths.get(name);
  if (!path) paths.set(name, (path = new Path2D(GLYPHS[name].path)));
  return path;
};

const clamp = (v: number, low = 0, high = 1): number => Math.min(high, Math.max(low, v));
const smooth = (v: number): number => v * v * (3 - 2 * v);
/** Out past its place and back, once. */
const spring = (v: number): number => 1 - Math.exp(-6 * v) * Math.cos(8 * v);

export class LivingStaff {
  readonly canvas = document.createElement('canvas');
  /** The levels now; asked for at each frame while listening. */
  levels: (() => Levels) | null = null;
  private readonly draw2d = this.canvas.getContext('2d')!;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
  private inks: StaffInks;
  private width = 0;
  private height = 0;
  /** A staff space, in pixels. */
  private space = 12;
  /** How far from the right edge the lines end, and what it runs to: the microphone's middle, or the words of the first use. */
  private inset = -1;
  private insetTo = 0;
  /** The part of the height where the middle line goes. */
  private middle = 0.52;
  /** The part of the lines' length where the pen stands. */
  private penAt = 0.58;
  /** The room of a note, in staff spaces, and what it runs to: a phrase is seen whole while it can be. */
  private spread = WIDE;
  private spreadTo = WIDE;
  private notes: Shown[] = [];
  /** What the pen will write, each over what stood there in pencil. */
  private queue: { note: StaffNote; done: (id: number) => void; over?: Shown }[] = [];
  /** In pencil: the notes of the phrases not yet sure, the first said first. */
  private pencil: { phrase: number; notes: Shown[] }[] = [];
  private nextId = 1;
  /** How many notes have been written: the place of the next. */
  private count = 0;
  /** What `count` looks like while the staff runs. */
  private head = 0;
  private lastWritten = -Infinity;
  /** The levels that came in, the newest first, and the time of each. */
  private history: { at: number; levels: number[] }[] = [];
  private frame = 0;
  private before = 0;
  private listening = false;
  private thinking = 0;
  /** How warm the strings are by the pen, 0 to 1: a phrase is being understood there. */
  private heat = 0;
  /** How much of the lines is drawn, 0 to 1: the download, before the first use. */
  private inked = 1;
  /** The pen's stroke: when it began. */
  private stroke = -Infinity;
  /** The octave the notes go to: the step its C is drawn at, and what that runs to; the clef and its 8 or 15; how much of it is seen, 0 to 1. */
  private low = -2;
  private lowTo = -2;
  /** How much higher than its place the staff stands, in staff spaces: the lowest C keeps clear of the words under it, and the clef's 8 of
   *  the buttons over it. */
  private rise = 0;
  private riseTo = 0;
  private bass = false;
  private mark = 0;
  private lit = 0;
  private litTo = 0;
  /** The octave changed after the last note: the pen goes to it. */
  private aimed = true;

  constructor(inks: StaffInks) {
    this.inks = inks;
    this.canvas.className = 'speech-staff';
    this.canvas.setAttribute('aria-hidden', 'true');
    new ResizeObserver(() => this.resize()).observe(this.canvas);
    this.calm.addEventListener('change', this.wake);
  }

  /** (the app's appearance can change its colours) */
  setInks(inks: StaffInks): void {
    this.inks = inks;
    this.wake();
  }

  /** Where the lines end, in pixels from the right edge, the part of the height where the middle one goes, and the part of their
   *  length where the pen stands. */
  setPlace(inset: number, middle: number, pen: number): void {
    this.penAt = pen;
    this.middle = middle;
    if (this.inset < 0) this.inset = inset;
    this.insetTo = inset;
    this.wake();
  }

  setListening(on: boolean): void {
    this.listening = on;
    this.wake();
  }

  /** Draws only this much of the lines (0 to 1), from the left: the pen goes along at the end of them. */
  setInked(part: number): void {
    this.inked = clamp(part);
    this.wake();
  }

  /** The octave the notes go to, lit across the staff; null before the first use.
   *  @param octave its clef, the step its C is drawn at, and how many octaves higher than they are the notes are drawn, which the clef says */
  setOctave(octave: { bass: boolean; low: number; up: number } | null): void {
    this.litTo = octave ? 1 : 0;
    if (octave) {
      const { bass, low, up } = octave;
      // (what stands under a clef that changes would be read wrong: it goes on, as at the end of a line)
      if (up !== this.mark || bass !== this.bass) {
        this.pencil = [];
        for (const one of this.queue) one.over = undefined;
      }
      if ((up !== this.mark || bass !== this.bass) && this.notes.length) this.count += Math.ceil(this.width / this.gap) + 1;
      this.bass = bass;
      this.mark = up;
      this.lowTo = low;
      this.riseTo = low < -2 ? 1 : up < 0 ? -1 : 0;
      this.aimed = true;
    }
    this.wake();
  }

  /** A phrase is being understood: the pen waits over the paper. */
  setThinking(on: boolean): void {
    this.thinking = on ? performance.now() : 0;
    this.wake();
  }

  /** A phrase of so many notes comes: they stand closer when there are many.
   *  @returns whether all of them can be seen at once */
  expect(notes: number): boolean {
    const room = this.penX / this.space - REACH - CLEAR[1];
    const each = room / Math.max(1, notes - 1);
    this.spreadTo = clamp(each, TIGHT, WIDE);
    this.wake();
    return each >= TIGHT;
  }

  /** The last note written goes up or down, as far as the staff's room lets it. */
  move(steps: number): void {
    const last = this.notes.findLast((one) => !one.left && one.steps.length);
    if (!last || last.steps.some(({ step }) => step + steps > 13 || step + steps < -4)) return;
    last.steps = last.steps.map((one) => ({ ...one, step: one.step + steps }));
    this.stroke = performance.now();
    this.wake();
  }

  /** The notes of a phrase as they are understood so far, in pencil: they may still change, and the pen goes over them when they are sure.
   *  None: what is left of them is rubbed out. */
  sketch(phrase: number, notes: StaffNote[]): void {
    const now = performance.now();
    let group = this.pencil.find((one) => one.phrase === phrase);
    if (!group) {
      if (!notes.length) return;
      this.pencil.push((group = { phrase, notes: [] }));
    }
    const kept = group.notes;
    for (const one of kept.splice(notes.length)) this.notes.push({ ...one, left: now, rubbed: true });
    notes.forEach((note, i) => {
      const one = kept[i];
      const drawn = note.steps.map(({ step }, head) => one?.drawn[head] ?? step);
      if (one) Object.assign(one, note, { drawn });
      else {
        kept.push({ ...note, id: 0, place: NaN, to: 0, born: now, left: 0, drawn, dried: 0 });
        this.stroke = now;
        this.aimed = false;
      }
    });
    if (!notes.length) this.pencil.splice(this.pencil.indexOf(group), 1);
    this.wake();
  }

  /** Writes notes one after the other, over the ones of its phrase that stand in pencil.
   *  @param written called for each when the pen has written it, with its number */
  write(notes: StaffNote[], written: (id: number, index: number) => void = () => {}, phrase = 0): void {
    const group = this.pencil.find((one) => one.phrase === phrase);
    notes.forEach((note, index) => this.queue.push({ note, done: (id) => written(id, index), over: group?.notes.shift() }));
    this.wake();
  }

  /** A note written changes for another in its place: the last one, or the one so many from it. */
  fix(note: Partial<StaffNote>, many = 1): number | null {
    const there = this.notes.filter((one) => !one.left);
    const last = many > 1 ? there.at(-many) : there.findLast((one) => one.steps.length);
    if (!last) return null;
    Object.assign(last, note);
    if (last.drawn.length !== last.steps.length) last.drawn = last.steps.map((one) => one.step);
    last.dried = 0;
    last.born = performance.now() - 200;
    this.stroke = performance.now();
    this.wake();
    return last.id;
  }

  /** Takes the last `many` notes back, to the wave they came from. */
  undo(many: number): void {
    const now = performance.now();
    // (the ones the pen has not come to yet go first)
    const drawn = many - this.queue.splice(Math.max(0, this.queue.length - many)).length;
    const going = drawn ? this.notes.filter((one) => !one.left).slice(-drawn) : [];
    going.reverse().forEach((one, i) => (one.left = now + i * 60));
    this.count -= going.length;
    this.wake();
  }

  /** The ink of a note dries: the score has it. */
  dry(id: number): void {
    const one = this.notes.find((note) => note.id === id);
    if (one) one.dried = performance.now();
    this.wake();
  }

  clear(): void {
    this.notes = [];
    this.queue = [];
    this.pencil = [];
    this.count = 0;
    this.head = 0;
    this.wake();
  }

  /** Where a note's head is on the page, and its size: where its flight to the score begins. */
  headOf(id: number, head = 0): { x: number; y: number; space: number } | null {
    const one = this.notes.find((note) => note.id === id);
    if (!one) return null;
    const box = this.canvas.getBoundingClientRect();
    return { x: box.left + this.xOf(one), y: box.top + this.yOf(one.drawn[head] ?? 4), space: this.space };
  }

  readonly wake = (): void => {
    if (!this.frame) this.frame = requestAnimationFrame(this.tick);
  };

  private resize(): void {
    const box = this.canvas.getBoundingClientRect();
    const ratio = Math.min(devicePixelRatio || 1, 3);
    this.width = box.width;
    this.height = box.height;
    this.canvas.width = Math.round(box.width * ratio);
    this.canvas.height = Math.round(box.height * ratio);
    this.draw2d.setTransform(ratio, 0, 0, ratio, 0, 0);
    // (a third of the height for what stands over the lines, and the words under them)
    this.space = clamp(box.height / 12, 8, 16);
    this.wake();
  }

  /** Tells the notes in pencil their places, after the ones the pen will write.
   *  @returns how many notes there are with them */
  private lineUp(): number {
    let to = this.count;
    let last = to;
    const stand = (one: Shown | undefined): void => {
      if (one) {
        one.to = to;
        if (Number.isNaN(one.place)) one.place = to;
        last = to + 1;
      }
      to += 1;
    };
    for (const { over } of this.queue) stand(over);
    for (const { notes } of this.pencil) notes.forEach(stand);
    return last;
  }

  private get sketched(): Shown[] {
    return [...this.queue.flatMap(({ over }) => over ?? []), ...this.pencil.flatMap(({ notes }) => notes)];
  }

  private get end(): number {
    return this.width - Math.max(0, this.inset);
  }
  private get penX(): number {
    return Math.round(this.end * this.penAt);
  }
  private get bottom(): number {
    return Math.round(this.height * this.middle + this.space * (2 - this.rise)) + 0.5;
  }
  private get gap(): number {
    return this.space * this.spread;
  }
  private yOf(step: number): number {
    return this.bottom - (step * this.space) / 2;
  }
  private xOf(one: Shown): number {
    return this.penX - this.space * REACH + (one.place - this.head + 1) * this.gap;
  }

  private readonly tick = (now: number): void => {
    this.frame = 0;
    const passed = Math.min(0.05, (now - (this.before || now)) / 1000);
    this.before = now;
    if (!this.width) return;
    this.next(now);
    const still = this.calm.matches;
    const speed = still ? 1 : 1 - Math.exp(-passed * 11);
    const last = this.lineUp();
    const sketched = this.sketched;
    this.head += (last - this.head) * speed;
    this.spread += (this.spreadTo - this.spread) * speed;
    this.inset += (this.insetTo - this.inset) * (still ? 1 : 1 - Math.exp(-passed * 7));
    this.low += (this.lowTo - this.low) * (still ? 1 : 1 - Math.exp(-passed * 9));
    this.rise += (this.riseTo - this.rise) * (still ? 1 : 1 - Math.exp(-passed * 9));
    this.lit += (this.litTo - this.lit) * (still ? 1 : 1 - Math.exp(-passed * 7));
    for (const one of [...this.notes, ...sketched]) {
      one.steps.forEach((to, i) => (one.drawn[i] += (to.step - one.drawn[i]) * speed));
      one.place += (one.to - one.place) * speed;
    }
    this.notes = this.notes.filter((one) => (!one.left || now - one.left < 420) && this.xOf(one) > -this.gap);

    // (a string starts from rest, answers at once, and goes on shaking a little, also when the microphone closes)
    if (!this.history.length && this.listening) this.history.push({ at: now - 80, levels: Array<number>(LINES).fill(0) });
    const before = this.history[0]?.levels;
    const levels = this.listening ? this.levels?.() : before?.some((level) => level > 0.01) ? before.map(() => 0) : null;
    if (levels && before) this.history.unshift({ at: now, levels: levels.map((level, i) => before[i] + (level - before[i]) * (level > before[i] ? 0.35 : 0.12)) });
    const heat = this.thinking || this.queue.length ? 1 : 0;
    this.heat += (heat - this.heat) * (still ? 1 : 1 - Math.exp(-passed * (heat ? 7 : 3)));
    while (this.history.length > HISTORY || (this.history.length && now - this.history[this.history.length - 1].at > (TRAVEL + 0.4) * 1000)) this.history.pop();
    this.paint(now);

    const moving =
      this.listening || this.inked < 1 || Math.abs(this.lowTo - this.low) > 0.01 || Math.abs(this.riseTo - this.rise) > 0.01 || Math.abs(this.litTo - this.lit) > 0.01 || Math.abs(this.insetTo - this.inset) > 0.3 || Math.abs(this.spreadTo - this.spread) > 0.005 || this.thinking || this.queue.length || this.history.length || this.heat > 0.01 || Math.abs(last - this.head) > 0.002 ||
      now - this.stroke < 900 || [...this.notes, ...sketched].some((one) => one.left || now - one.born < 900 || (one.dried && now - one.dried < 1700));
    if (moving) this.wake();
    else this.before = 0;
  };

  /** The pen writes the next of the queue, each a moment after the last. */
  private next(now: number): void {
    if (!this.queue.length || now - this.lastWritten < (this.calm.matches ? 0 : this.queue[0].over ? 45 : 130)) return;
    const { note, done, over } = this.queue.shift()!;
    const id = this.nextId;
    this.nextId += 1;
    // (over the pencil it does not come out of nothing: it settles)
    const drawn = note.steps.map(({ step }, head) => over?.drawn[head] ?? step);
    this.notes.push({ ...note, id, place: over && !Number.isNaN(over.place) ? over.place : this.count, to: this.count, born: over ? now - 200 : now, left: 0, drawn, dried: 0 });
    this.count += 1;
    this.lastWritten = now;
    this.stroke = now;
    this.aimed = false;
    done(id);
  }

  /** The level that came in `age` seconds ago, 0 when there is none. */
  private levelAt(line: number, age: number, now: number): number {
    const { history } = this;
    let low = 0;
    let high = history.length - 1;
    if (high < 1) return 0;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (now - history[middle].at < age * 1000) low = middle + 1;
      else high = middle;
    }
    const older = history[low];
    const newer = history[Math.max(0, low - 1)];
    const between = older.at === newer.at ? 0 : clamp((newer.at - (now - age * 1000)) / (newer.at - older.at));
    if (Math.abs(now - older.at - age * 1000) > 120) return 0;
    return newer.levels[line] + (older.levels[line] - newer.levels[line]) * between;
  }

  private paint(now: number): void {
    const c = this.draw2d;
    const { width, height, space, penX, end, inks } = this;
    const still = this.calm.matches;
    c.clearRect(0, 0, width, height);
    c.lineCap = 'round';
    c.lineJoin = 'round';

    if (this.inked < 1) {
      this.paintInked(c, now);
      return;
    }
    this.octave(c);
    // The lines. After the pen they are ink on paper; before it, strings
    const since = (now - this.stroke) / 1000;
    const pluck = still || since > 0.9 ? 0 : Math.exp(-since * 6) * space * 0.16;
    for (let line = 0; line < LINES; line += 1) {
      const y = this.yOf(line * 2);
      c.beginPath();
      c.moveTo(0, y);
      for (let x = Math.max(0, penX - space * 14); x < penX; x += 4) {
        // (a note written plucks them, less the farther it is)
        const near = 1 - (penX - x) / (space * 14);
        c.lineTo(x, y + pluck * near * near * Math.sin(x * 0.11 + since * 60 + line));
      }
      c.lineTo(penX, y);
      c.strokeStyle = inks.line;
      c.globalAlpha = 0.6;
      c.lineWidth = 1;
      c.stroke();

      const length = end - penX;
      // (a loud voice does not reach the words under the staff, nor the band's edge)
      const reach = { up: Math.max(8, y - 14), down: Math.max(8, height - 40 - y) };
      const wave = (offset: number): void => {
        c.beginPath();
        c.moveTo(penX, y);
        for (let x = 0; x <= length; x += 3) {
          const age = (1 - x / length) * TRAVEL;
          const level = this.levelAt(line, age, now);
          // It stills on its way to the pen, the last part the most; the other end is held too (under the microphone)
          const room = smooth(clamp(x / (length * 0.45))) * smooth(clamp((length - x) / (space * 3)));
          const turn = (x * (0.026 + line * 0.009)) / (space / 12) + now * 0.0052 + line * 1.9 + offset;
          const shape = Math.sin(turn) * 0.8 + Math.sin(turn * 1.7 + line * 2) * 0.2;
          const far = shape * level * room * space * (1.9 + 0.35 * (LINES - line));
          const most = far > 0 ? reach.down : reach.up;
          c.lineTo(penX + x, y + most * Math.tanh(far / most));
        }
      };
      if (still) {
        c.beginPath();
        c.moveTo(penX, y);
        c.lineTo(end, y);
        c.lineWidth = 1 + 3 * this.levelAt(line, 0, now);
        c.globalAlpha = 0.75;
        c.stroke();
        continue;
      }
      c.strokeStyle = this.warm(c, length);
      // A second, fainter thread beside each: a string that shakes is seen in more than one place
      wave(0.55);
      c.globalAlpha = 0.28;
      c.lineWidth = 1;
      c.stroke();
      wave(0);
      c.globalAlpha = this.listening ? 0.95 : 0.6;
      c.lineWidth = 1.4;
      c.stroke();
    }
    this.barline(c, end);
    c.globalAlpha = 1;

    this.clef(c);
    for (const one of [...this.sketched, ...this.notes]) this.note(c, one, now);
    this.pen(c, now, since);
  }

  /** Where the notes go: the seven places from its C to its B, as far as the pen. */
  private octave(c: CanvasRenderingContext2D): void {
    if (this.lit < 0.01) return;
    const top = this.yOf(this.low + 6.5);
    c.globalAlpha = 0.14 * this.lit;
    c.fillStyle = this.inks.line;
    c.fillRect(0, top, this.penX, this.yOf(this.low - 0.5) - top);
    c.globalAlpha = 1;
  }

  /** The lines end as a staff does. */
  private barline(c: CanvasRenderingContext2D, x: number): void {
    c.globalAlpha = 0.75;
    c.strokeStyle = this.inks.line;
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(x, this.yOf(0));
    c.lineTo(x, this.yOf(8));
    c.stroke();
  }

  /** The strings' ink: by the pen it warms up while a phrase is understood. */
  private warm(c: CanvasRenderingContext2D, length: number): string | CanvasGradient {
    const { inks, penX, heat } = this;
    if (heat < 0.01) return inks.line;
    const ink = c.createLinearGradient(penX, 0, penX + length * 0.55, 0);
    try {
      ink.addColorStop(0, `color-mix(in srgb, ${inks.fresh} ${Math.round(heat * 100)}%, ${inks.line})`);
    } catch {
      ink.addColorStop(0, heat > 0.5 ? inks.fresh : inks.line);
    }
    ink.addColorStop(1, inks.line);
    return ink;
  }

  /** The staff drawn by the pen as the download goes. */
  private paintInked(c: CanvasRenderingContext2D, now: number): void {
    const { inks, end: width } = this;
    const end = Math.max(this.space * 2, width * this.inked);
    c.lineWidth = 1;
    for (let line = 0; line < LINES; line += 1) {
      const y = this.yOf(line * 2);
      for (const [from, to, alpha] of [[0, end, 0.9], [end, width, 0.18]]) {
        c.strokeStyle = inks.line;
        c.globalAlpha = alpha;
        c.beginPath();
        c.moveTo(from, y);
        c.lineTo(to, y);
        c.stroke();
      }
    }
    c.globalAlpha = 1;
    if (end > this.space * 6) this.clef(c);
    const bob = this.calm.matches ? 0 : Math.sin(now * 0.004) * 4;
    this.pen(c, now, 9, Math.min(end, width - this.space * 4), this.yOf(4 + bob));
  }

  private stamp(c: CanvasRenderingContext2D, name: GlyphName, x: number, y: number, size = this.space): void {
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    c.fill(glyph(name));
    c.restore();
  }

  private clef(c: CanvasRenderingContext2D): void {
    c.fillStyle = this.inks.line;
    const { space, mark } = this;
    const bass = this.bass && this.litTo > 0;
    // (each stands on the line it names: the treble clef on the G, the bass clef on the F)
    this.stamp(c, bass ? 'bassClef' : 'trebleClef', space * 0.9, this.yOf(bass ? 6 : 2));
    if (!mark || !this.litTo) return;
    // As in print: 8 at its foot, the notes sound an octave lower than the clef has them; at its head, higher
    c.font = `italic 700 ${space * 1.15}px 'Archivo Variable', Archivo, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(Math.abs(mark) * 7 + 1), space * 2.2, mark > 0 ? this.yOf(-1.6) : this.yOf(12.1));
  }

  /** The notes near the left edge go out under the clef. */
  private fade(x: number): number {
    return smooth(clamp((x / this.space - CLEAR[0]) / (CLEAR[1] - CLEAR[0])));
  }

  private note(c: CanvasRenderingContext2D, one: Shown, now: number): void {
    const { space, inks } = this;
    const still = this.calm.matches;
    let x = this.xOf(one);
    const age = (now - one.born) / 1000;
    const birth = still ? 1 : spring(clamp(age / 0.7, 0, 1));
    const pencil = !one.id;
    let alpha = this.fade(x) * clamp(age / 0.08) * (pencil ? 0.55 : 1);
    let shift = 0;
    if (one.left) {
      const out = still ? 1 : clamp((now - one.left) / 400);
      if (now < one.left) shift = 0;
      else if (one.rubbed) alpha *= 1 - out;
      else {
        // Back into the wave
        x += smooth(out) * space * 7;
        shift = Math.sin(out * 9) * space * 0.8 * out;
        alpha *= 1 - out;
      }
    }
    if (alpha <= 0) return;
    c.save();
    c.globalAlpha = alpha;
    // Fresh ink is tangerine; as the score has it, it dries to the colour of the lines
    const dried = one.dried ? smooth(clamp((now - one.dried) / 1600)) : 0;
    const both = dried > 0 && dried < 1 ? [inks.fresh, inks.line] : [dried || pencil ? inks.line : inks.fresh];
    both.forEach((ink, i) => {
      c.globalAlpha = i ? alpha * dried : alpha;
      c.fillStyle = ink;
      c.strokeStyle = ink;
      this.sign(c, one, x, shift, birth);
    });
    // (the words in pencil are to be read all the same)
    c.globalAlpha = Math.min(1, alpha * (pencil ? 1.45 : 1)) * clamp((age - 0.1) / 0.2);
    c.fillStyle = inks.line;
    c.font = `600 ${inks.letters}px 'Archivo Variable', Archivo, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    c.fillText(one.word, x + space * 0.65, this.height - 16, this.gap - 5);
    c.restore();
  }

  private sign(c: CanvasRenderingContext2D, one: Shown, x: number, shift: number, birth: number): void {
    const { space } = this;
    if (!one.steps.length) {
      const y = this.yOf(one.duration === 1 ? 6 : 4) + shift;
      this.stamp(c, REST[one.duration], x, y, space * birth);
      this.dots(c, one, x + space * 1.6, y - space / 2);
      return;
    }
    const heads = one.drawn.map((step) => this.yOf(step) + shift);
    const mean = one.drawn.reduce((a, b) => a + b, 0) / one.drawn.length;
    const up = mean < 4;
    const name = headFor(one.duration);
    const size = space * birth;
    const wide = GLYPHS[name].width;
    one.drawn.forEach((step, i) => {
      // The short lines over and under the staff
      c.lineWidth = 1.4;
      c.beginPath();
      for (let ledger = -2; ledger >= Math.round(step); ledger -= 2) this.ledger(c, x, this.yOf(ledger) + shift, wide);
      for (let ledger = 10; ledger <= Math.round(step); ledger += 2) this.ledger(c, x, this.yOf(ledger) + shift, wide);
      c.stroke();
      this.stamp(c, name, x + ((space - size) * wide) / 2, heads[i], size);
      const accidental = one.steps[i]?.accidental;
      if (accidental) {
        const sign: GlyphName = SIGN[accidental];
        this.stamp(c, sign, x - space * (GLYPHS[sign].width + 0.25), heads[i], size);
      }
    });
    if (one.duration > 1) {
      const thick = space * 0.13;
      const stemX = up ? x + wide * space - thick / 2 : x + thick / 2;
      // (three and four flags ask for a longer stem)
      const stem = space * (one.duration > 32 ? 4.5 : one.duration > 16 ? 3.9 : 3.5) * birth;
      const far = up ? Math.min(...heads) - stem : Math.max(...heads) + stem;
      c.lineWidth = thick;
      c.beginPath();
      c.moveTo(stemX, up ? Math.max(...heads) - space * 0.15 : Math.min(...heads) + space * 0.15);
      c.lineTo(stemX, far);
      c.stroke();
      if (one.duration >= 8) this.stamp(c, `${FLAG[one.duration]}${up ? 'Up' : 'Down'}`, stemX - thick / 2, far, size);
    }
    heads.forEach((y, i) => this.dots(c, one, x + space * (wide + 0.45), Math.round(one.drawn[i]) % 2 ? y : y - space / 2));
  }

  private ledger(c: CanvasRenderingContext2D, x: number, y: number, wide: number): void {
    c.moveTo(x - this.space * 0.35, y);
    c.lineTo(x + this.space * (wide + 0.35), y);
  }

  private dots(c: CanvasRenderingContext2D, one: Shown, x: number, y: number): void {
    for (let i = 0; i < one.dots; i += 1) {
      c.beginPath();
      c.arc(x + i * this.space * 0.5, y, this.space * 0.2, 0, Math.PI * 2);
      c.fill();
    }
  }

  /** Melodraft's pen, its nib on the staff. */
  private pen(c: CanvasRenderingContext2D, now: number, since: number, x = this.penX, over?: number): void {
    const { space, inks } = this;
    const still = this.calm.matches;
    const last = this.sketched.at(-1) ?? this.notes.findLast((one) => !one.left);
    const target = over ?? (last?.drawn.length && !this.aimed ? this.yOf(last.drawn[0]) : this.yOf(this.litTo ? this.low + 3 : 4));
    let y = target;
    // (it lies down to reach the high notes, as a hand does)
    const high = Math.max(0, (this.yOf(6) - target) / (space / 2));
    let lean = 54 + Math.min(30, high * 4.5);
    if (!still) {
      const dip = since < 0.5 ? Math.sin(clamp(since / 0.5) * Math.PI) : 0;
      // It writes with a short stroke; while a phrase is understood it breathes over the paper; else it rests a little higher
      y -= space * (0.55 - 0.55 * dip);
      lean += dip * -9;
      if (this.thinking) {
        const breath = Math.sin((now - this.thinking) * 0.007);
        y -= space * (0.35 + 0.2 * breath);
        lean += 3 * breath;
      }
    }
    // (smaller where the lines are short, not to touch the microphone)
    const size = space * 0.0185 * (over === undefined ? clamp(((this.end - x) / space - 2.6) / 5.6, 0.7) : 1);
    // (and in a low band it lies down enough to be seen whole)
    const lying = (Math.acos(clamp((y - space * 0.9) / (337 * size))) * 180) / Math.PI;
    c.save();
    c.translate(x, y);
    c.rotate((Math.max(lean, lying) * Math.PI) / 180);
    c.scale(size, size);
    c.translate(0, -162);
    c.fillStyle = inks.line;
    for (const part of PEN) c.fill(part, 'evenodd');
    c.restore();
  }
}

const PEN = PEN_PARTS.map((path) => new Path2D(path));
