// Item L26b: writes in the score what was understood (understand.ts's events), with the note input's own actions, the ones the toolbar
// and the keys do. A phrase is one thing for whoever dictates: it is taken back whole.
import type { StaffNote } from './staff';

/** The score, as the writer needs it (main.ts). */
export interface ScoreHands {
  /** Does an action of the note input by its MuseScore code; false when it was not done. */
  act(code: string): Promise<boolean>;
  /** The codes marked in the note input toolbar. */
  checked(): readonly string[];
  /** Counts the changes to the score, whoever made them. */
  changes(): number;
  undo(): Promise<void>;
  goTo(measure: number): Promise<void>;
  play(): void;
}

/** What the staff and the reader of the screen are told. */
export interface WriterEars {
  wrote(note: StaffNote): Promise<void> | void;
  fixed(note: StaffNote): void;
  tookBack(notes: number): void;
}

const LETTERS = 'CDEFGAB';
const NAMES = {
  pt: { C: 'dó', D: 'ré', E: 'mi', F: 'fá', G: 'sol', A: 'lá', B: 'si', R: 'pausa' },
  en: { C: 'C', D: 'D', E: 'E', F: 'F', G: 'G', A: 'A', B: 'B', R: 'rest' },
} as Record<'pt' | 'en', Record<string, string>>;
const SIGNS: Record<string, string> = { '#': '♯', b: '♭', '': '', n: '♮' };

interface Said {
  /** The first is the note, the others of its chord; none for a rest. */
  names: { letter: string; accidental: '' | '#' | 'b' }[];
  /** 0: as the last one. */
  duration: number;
  dots: number;
  triplet: boolean;
}

/** One phrase written: how to take it back. */
interface Written {
  changes: number;
  /** The score's changes after it: more than that, and someone else wrote. */
  until: number;
  notes: number;
  events: string[];
}

/** "F#8.", "C_", "R4", "C2+E+G", "D8t". */
export function parseNote(event: string): Said | null {
  const match = /^([A-GR])([#b]?)(\d+|_)(\.?)((?:\+[A-G][#b]?)*)(t?)$/.exec(event);
  if (!match) return null;
  const [, letter, accidental, duration, dot, more, triplet] = match;
  const rest = letter === 'R';
  const names = rest ? [] : [{ letter, accidental }, ...more.split('+').filter(Boolean).map((one) => ({ letter: one[0], accidental: one.slice(1) }))];
  return { names: names as Said['names'], duration: duration === '_' ? 0 : Number(duration), dots: dot ? 1 : 0, triplet: !!triplet };
}

export class Writer {
  private readonly hands: ScoreHands;
  private readonly told: WriterEars;
  private phrases: Written[] = [];
  /** The duration now, as the last note written has it. */
  private duration = 4;
  private dots = 0;
  /** Where the last note went on the living staff: the next takes the nearest octave, as the score's does. */
  private step = 6;
  lang: 'pt' | 'en' = 'pt';

  constructor(hands: ScoreHands, told: WriterEars) {
    this.hands = hands;
    this.told = told;
  }

  /** Another score is shown: what was written before cannot be taken back from here. */
  forget(): void {
    this.phrases = [];
  }

  /** Does what a phrase says.
   *  @returns whether anything was done */
  async write(events: string[]): Promise<boolean> {
    const { hands } = this;
    const [first] = events;
    if (!first) return false;
    if (first === '@undo') return this.undo();
    if (first === '@repeat') {
      const last = this.phrases.at(-1);
      return last ? this.write(last.events) : false;
    }
    if (first === '@play') {
      hands.play();
      return true;
    }
    if (first.startsWith('@goto:')) {
      await hands.goTo(Number(first.slice(6)));
      return true;
    }
    if (first === '@up' || first === '@down') return hands.act(first === '@up' ? 'pitch-up-octave' : 'pitch-down-octave');
    if (first.startsWith('@fix:')) return this.fix(first.slice(5));
    if (first.startsWith('@')) return true;

    const before = hands.changes();
    if (!hands.checked().includes('note-input') && !(await hands.act('note-input'))) return false;
    this.readDuration();
    let notes = 0;
    const said = events.map(parseNote).filter((one) => !!one);
    for (let i = 0; i < said.length; i += 1) {
      const one = said[i];
      // Three of a triplet share the time of two
      if (one.triplet && (i === 0 || !said[i - 1].triplet || notesOfTriplet(said, i) % 3 === 0)) {
        const each = one.duration || this.duration;
        await this.setDuration(each / 2, 0);
        await hands.act('triplet');
        await this.setDuration(each, 0);
      }
      if (!(await this.note(one))) break;
      notes += 1;
    }
    if (!notes) return false;
    this.phrases.push({ changes: hands.changes() - before, until: hands.changes(), notes, events });
    return true;
  }

  /** The toolbar's duration may have been changed by hand meanwhile. */
  private readDuration(): void {
    const checked = this.hands.checked();
    const pad = checked.map((code) => /^pad-note-(\d+)$/.exec(code)?.[1]).find(Boolean);
    if (pad) {
      this.duration = Number(pad);
      this.dots = checked.includes('pad-dot') ? 1 : 0;
    }
  }

  private async setDuration(duration: number, dots: number): Promise<void> {
    const { hands } = this;
    if (!hands.checked().includes(`pad-note-${duration}`)) await hands.act(`pad-note-${duration}`);
    if (hands.checked().includes('pad-dot') !== dots > 0) await hands.act('pad-dot');
    this.duration = duration;
    this.dots = dots;
  }

  private async note(one: Said): Promise<boolean> {
    const { hands } = this;
    if (one.duration) await this.setDuration(one.duration, one.dots);
    if (!one.names.length) {
      if (!(await hands.act('rest'))) return false;
    } else {
      for (const [i, { letter, accidental }] of one.names.entries()) {
        if (accidental) await hands.act(accidental === '#' ? 'sharp' : 'flat');
        const done = await hands.act(`${i ? 'chord' : 'note'}-${letter.toLowerCase()}`);
        if (!i && !done) return false;
      }
    }
    await this.told.wrote(this.staffNote(one));
    return true;
  }

  private staffNote({ names }: Said): StaffNote {
    const texts = NAMES[this.lang];
    const steps = names.map(({ letter, accidental }, i) => {
      const plain = LETTERS.indexOf(letter) - 2;
      // The nearest to the one before; a chord's go up from its first. All within reach of the staff
      let step = plain;
      if (i) while (step <= this.step) step += 7;
      else {
        step += 7 * Math.round((this.step - plain) / 7);
        while (step > 9) step -= 7;
        while (step < -2) step += 7;
      }
      this.step = step;
      return { step, accidental };
    });
    if (steps.length) this.step = steps[0].step;
    return {
      steps,
      duration: this.duration,
      dots: this.dots,
      word: names.length ? names.map(({ letter, accidental }) => texts[letter] + SIGNS[accidental]).join(' ') : texts.R,
    };
  }

  private async undo(): Promise<boolean> {
    const last = this.phrases.pop();
    // (written over by hand since: one step back, as Undo's button)
    const mine = last && last.until === this.hands.changes();
    const steps = mine ? last.changes : 1;
    for (let i = 0; i < steps; i += 1) await this.hands.undo();
    if (mine) this.told.tookBack(last.notes);
    const before = this.phrases.at(-1);
    if (mine && before) before.until = this.hands.changes();
    return true;
  }

  /** "não, era fá sustenido": the last note written, put right. */
  private async fix(name: string): Promise<boolean> {
    const { hands } = this;
    const last = this.phrases.at(-1);
    const old = last && parseNote(last.events.at(-1)!);
    if (!last || !old || old.names.length !== 1 || last.until !== hands.changes()) return false;
    await hands.undo();
    this.readDuration();
    const one: Said = { ...old, names: [{ letter: name[0], accidental: name.slice(1) as '' | '#' | 'b' }] };
    const { accidental, letter } = one.names[0];
    if (accidental) await hands.act(accidental === '#' ? 'sharp' : 'flat');
    if (!(await hands.act(`note-${letter.toLowerCase()}`))) return false;
    this.told.fixed(this.staffNote(one));
    last.events = [...last.events.slice(0, -1), last.events.at(-1)!.replace(/^[A-G][#b]?/, name)];
    last.until = hands.changes();
    return true;
  }
}

/** Which note of its run of triplets the one at `i` is, from 0. */
function notesOfTriplet(said: Said[], i: number): number {
  let from = i;
  while (from > 0 && said[from - 1].triplet) from -= 1;
  return i - from;
}
