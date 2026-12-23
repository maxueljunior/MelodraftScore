// Item L26b: writes in the score what was understood (understand.ts's events), with the note input's own actions, the ones the toolbar
// and the keys do. A phrase is one thing for whoever dictates: it is taken back whole.
import type { Spot } from './places';
import type { StaffNote } from './staff';

/** The score, as the writer needs it (main.ts). */
export interface ScoreHands {
  /** Does an action of the note input by its MuseScore code; false when it was not done. */
  act(code: string): Promise<boolean>;
  /** The codes marked in the note input toolbar. */
  checked(): readonly string[];
  /** The pitch of the note just written (a MIDI key's number), as it sounds. */
  pitch(): number | null;
  /** How many steps Undo has behind it. */
  place(): number;
  /** Counts the changes to the score, whoever made them, Undo too. */
  edits(): number;
  undo(): Promise<void>;
  goTo(measure: number): Promise<void>;
  /** Where the note just written was drawn. */
  spot(): Promise<Spot | null>;
  /** From the start of the score, or from what is selected. */
  play(from: 'start' | 'here'): void;
}

/** What the staff and the reader of the screen are told. */
export interface WriterEars {
  /** `spots`: where each head was drawn, a chord's from its first. */
  wrote(note: StaffNote, spots: (Spot | null)[]): void;
  fixed(note: StaffNote, spots: (Spot | null)[]): void;
  tookBack(notes: number): void;
  /** The last note went up or down, by this many lines and spaces. */
  moved(steps: number): void;
}

const LETTERS = 'CDEFGAB';
const SEMITONES = [0, 2, 4, 5, 7, 9, 11];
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
  /** The steps Undo had before it. */
  from: number;
  notes: number;
  events: string[];
  /** Of "uma oitava acima": how far the last note went. */
  moved?: number;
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
  /** The pitch of the last note written, of a chord its first. */
  private pitch: number | null = null;
  /** The steps Undo had with the last note written. */
  private written = 0;
  /** The score's changes as the last phrase left them: others since, and what was written is not ours to take back. */
  private seen = -1;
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
    if (this.seen !== this.hands.edits()) this.phrases = [];
    const did = await this.perform(events);
    this.seen = this.hands.edits();
    return did;
  }

  private async perform(events: string[]): Promise<boolean> {
    const { hands } = this;
    const [first] = events;
    if (!first) return false;
    if (first === '@undo') return this.undo();
    if (first === '@repeat') {
      const last = this.phrases.at(-1);
      return last ? this.perform(last.events) : false;
    }
    if (first === '@play' || first === '@start') {
      hands.play(first === '@start' ? 'start' : 'here');
      return true;
    }
    if (first.startsWith('@goto:')) {
      await hands.goTo(Number(first.slice(6)));
      return true;
    }
    if (first === '@up' || first === '@down') return this.octave(first);
    if (first.startsWith('@fix:')) return this.fix(first.slice(5));
    if (first.startsWith('@')) return true;

    const from = hands.place();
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
    this.phrases.push({ from, notes, events });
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
    const spots: (Spot | null)[] = [];
    if (!one.names.length) {
      if (!(await hands.act('rest'))) return false;
    } else {
      for (const [i, { letter, accidental }] of one.names.entries()) {
        if (accidental) await hands.act(accidental === '#' ? 'sharp' : 'flat');
        const done = await hands.act(`${i ? 'chord' : 'note'}-${letter.toLowerCase()}`);
        if (!i && !done) return false;
        if (!i) {
          this.pitch = hands.pitch();
          this.written = hands.place();
        }
        spots.push(await hands.spot());
      }
    }
    this.told.wrote(this.staffNote(one), spots);
    return true;
  }

  private staffNote({ names }: Said): StaffNote {
    const texts = NAMES[this.lang];
    const steps = names.map(({ letter, accidental }, i) => {
      const at = LETTERS.indexOf(letter);
      // Where the score has it, as a treble clef shows it; a chord's go up from its first. All within reach of the staff
      const pitch = i ? null : this.pitch;
      let step = at - 2;
      if (i) while (step <= this.step) step += 7;
      else {
        step += pitch === null ? 7 * Math.round((this.step - step) / 7) : 7 * (Math.round((pitch - SEMITONES[at]) / 12) - 5);
        while (step > 13) step -= 7;
        while (step < -4) step += 7;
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

  /** Moves the last note; it is a phrase of its own, taken back by itself. */
  private async octave(way: '@up' | '@down'): Promise<boolean> {
    const { hands } = this;
    const from = hands.place();
    if (!(await hands.act(way === '@up' ? 'pitch-up-octave' : 'pitch-down-octave'))) return false;
    this.pitch = hands.pitch();
    const moved = way === '@up' ? 7 : -7;
    this.told.moved(moved);
    this.phrases.push({ from, notes: 0, events: [way], moved });
    return true;
  }

  private async undoTo(place: number): Promise<void> {
    while (this.hands.place() > place) {
      const before = this.hands.place();
      await this.hands.undo();
      if (this.hands.place() >= before) break;
    }
  }

  private async undo(): Promise<boolean> {
    const last = this.phrases.pop();
    // (nothing of ours, or written over by hand since: one step back, as Undo's button)
    const from = last ? last.from : this.hands.place() - 1;
    if (from < 0) return false;
    await this.undoTo(from);
    if (last?.moved) this.told.moved(-last.moved);
    else if (last) this.told.tookBack(last.notes);
    return true;
  }

  /** "não, era fá sustenido": the last note written, put right. */
  private async fix(name: string): Promise<boolean> {
    const { hands } = this;
    const last = this.phrases.findLast((one) => one.notes);
    const old = last && parseNote(last.events.at(-1)!);
    if (!last || !old || old.names.length !== 1) return false;
    // (what moved it since goes too)
    this.phrases.length = this.phrases.indexOf(last) + 1;
    await this.undoTo(this.written - 1);
    this.readDuration();
    const one: Said = { ...old, names: [{ letter: name[0], accidental: name.slice(1) as '' | '#' | 'b' }] };
    const { accidental, letter } = one.names[0];
    if (accidental) await hands.act(accidental === '#' ? 'sharp' : 'flat');
    if (!(await hands.act(`note-${letter.toLowerCase()}`))) return false;
    this.pitch = hands.pitch();
    this.written = hands.place();
    this.told.fixed(this.staffNote(one), [await hands.spot()]);
    last.events = [...last.events.slice(0, -1), last.events.at(-1)!.replace(/^[A-G][#b]?/, name)];
    return true;
  }
}

/** Which note of its run of triplets the one at `i` is, from 0. */
function notesOfTriplet(said: Said[], i: number): number {
  let from = i;
  while (from > 0 && said[from - 1].triplet) from -= 1;
  return i - from;
}
