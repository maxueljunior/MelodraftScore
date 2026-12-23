// Item L26b: writes in the score what was understood (understand.ts's events), with the note input's own actions, the ones the toolbar
// and the keys do. A phrase is one thing for whoever dictates: it is taken back whole.
import type { Spot } from './places';
import type { StaffNote } from './staff';
import { octaveSaid } from './understand';

/** The score, as the writer needs it (main.ts). */
export interface ScoreHands {
  /** Does an action of the note input by its MuseScore code; false when it was not done. A note's takes its octave. */
  act(code: string, args?: string): Promise<boolean>;
  /** The codes marked in the note input toolbar. */
  checked(): readonly string[];
  /** The pitch of the note selected, which is the one just written (a MIDI key's number); null when there is none. */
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
  /** The notes go to another octave from now on. */
  octave(octave: number): void;
}

/** The octaves one can work in, by the number MuseScore gives them: 4 begins at the middle C. */
export const OCTAVES = { least: 1, usual: 4, most: 8 };
/** How the living staff shows an octave: under a treble clef from the middle C up, a bass clef below it, and as in print an 8 or a 15 at
 *  the clef when the octave is out of its reach.
 *  @returns `low`, the step its C is drawn at; `up`, how many octaves higher than they are the notes are drawn */
export const drawnAt = (octave: number): { bass: boolean; up: number; low: number } => {
  const bass = octave < 4;
  const up = octave > 5 ? 5 - octave : octave < 2 ? 2 - octave : 0;
  // (the lines at the bottom are of the E4 and of the G2)
  return { bass, up, low: 7 * (octave + up) - (bass ? 18 : 30) };
};

const LETTERS = 'CDEFGAB';
const NAMES = {
  pt: { C: 'dó', D: 'ré', E: 'mi', F: 'fá', G: 'sol', A: 'lá', B: 'si', R: 'pausa' },
  en: { C: 'C', D: 'D', E: 'E', F: 'F', G: 'G', A: 'A', B: 'B', R: 'rest' },
} as Record<'pt' | 'en', Record<string, string>>;
/** The names of an octave's C and B, as they are said: "dó 3" and "si 3" are "C4" and "B4". */
export const octaveEnds = (octave: number, lang: 'pt' | 'en'): { low: string; high: string } => {
  const [low, high] = ['C', 'B'].map((letter) => NAMES[lang][letter] + (lang === 'pt' ? ' ' : '') + octaveSaid(octave, lang));
  return { low, high };
};
const SIGNS: Record<string, string> = { '#': '♯', b: '♭', '': '', n: '♮' };

interface Said {
  /** The first is the note, the others of its chord; none for a rest. */
  names: { letter: string; accidental: '' | '#' | 'b' }[];
  /** 0: as the last one. */
  duration: number;
  dots: number;
  triplet: boolean;
  /** From it on the notes go to this octave; 0: no change. */
  change: number;
  /** A number, or one over (">") or under ("<") the one the notes go to; none: that one. */
  octave: string;
}

/** One phrase written: how to take it back. */
interface Written {
  /** The steps Undo had before it. */
  from: number;
  notes: number;
  /** The octave of its last note. */
  at?: number;
  events: string[];
  /** Of "uma oitava acima": how far the last note went. */
  moved?: number;
  /** Of "oitava cinco": where the notes went before, and where they go since. */
  octaves?: [number, number];
}

/** "F#8.", "C_", "R4", "C2+E+G", "D8t", "C4@5", "B_@>". */
export function parseNote(event: string): Said | null {
  const match = /^([A-GR])([#b]?)(\d+|_)(\.?)((?:\+[A-G][#b]?)*)(t?)(?:@([\d<>]))?$/.exec(event);
  if (!match) return null;
  const [, letter, accidental, duration, dot, more, triplet, octave] = match;
  const rest = letter === 'R';
  const names = rest ? [] : [{ letter, accidental }, ...more.split('+').filter(Boolean).map((one) => ({ letter: one[0], accidental: one.slice(1) }))];
  return { names: names as Said['names'], duration: duration === '_' ? 0 : Number(duration), dots: dot ? 1 : 0, triplet: !!triplet, change: 0, octave: octave ?? '' };
}

export class Writer {
  private readonly hands: ScoreHands;
  private readonly told: WriterEars;
  private phrases: Written[] = [];
  /** The duration now, as the last note written has it. */
  private duration = 4;
  private dots = 0;
  /** Where the notes go: every one stays in this octave, but for those said to be of another. */
  octave = OCTAVES.usual;
  /** The octave of the last note written, of a chord its first. */
  at = OCTAVES.usual;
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

  /** The notes go to this octave from now on. */
  work(octave: number): void {
    this.octave = Math.min(OCTAVES.most, Math.max(OCTAVES.least, octave));
    this.told.octave(this.octave);
  }

  private octaveOf(said: string): number {
    return said === '>' ? this.octave + 1 : said === '<' ? this.octave - 1 : said ? Number(said) : this.octave;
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
    if (first === '@up' || first === '@down') return this.move(first);
    if (first.startsWith('@fix:')) return this.fix(first.slice(5));
    if (first.startsWith('@') && !first.startsWith('@octave:')) return true;

    const from = hands.place();
    const before = this.octave;
    // The notes, each with the change of octave said before it
    let change = 0;
    const said: Said[] = [];
    for (const event of events) {
      const one = parseNote(event);
      if (event.startsWith('@octave:')) change = Number(event.slice(8));
      else if (one) {
        said.push({ ...one, change });
        change = 0;
      }
    }
    if (!said.length) {
      this.work(change);
      this.phrases.push({ from, notes: 0, events, octaves: [before, this.octave] });
      return true;
    }
    if (!hands.checked().includes('note-input') && !(await hands.act('note-input'))) return false;
    this.readDuration();
    let notes = 0;
    for (let i = 0; i < said.length; i += 1) {
      const one = said[i];
      if (one.change) this.work(one.change);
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
    if (change) this.work(change);
    if (!notes) return false;
    this.phrases.push({ from, notes, at: this.at, events, octaves: this.octave === before ? undefined : [before, this.octave] });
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
        // (a chord goes up from its first note)
        const octave = this.octaveOf(one.octave);
        const done = await (i ? hands.act(`chord-${letter.toLowerCase()}`) : hands.act(`note-${letter.toLowerCase()}`, String(octave)));
        if (!i && !done) return false;
        if (!i) {
          this.at = octave;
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
    let under = -Infinity;
    const steps = names.map(({ letter, accidental }, i) => {
      // Where the score has it, as the clef here shows it; a chord's go up from its first. All within reach of the staff
      let step = LETTERS.indexOf(letter) + drawnAt(this.octave).low;
      if (i) while (step <= under) step += 7;
      else {
        step += 7 * (this.at - this.octave);
        while (step > 13) step -= 7;
        while (step < -4) step += 7;
      }
      under = step;
      return { step, accidental };
    });
    // (a note of another octave says which)
    const other = this.at === this.octave ? '' : ` ${octaveSaid(this.at, this.lang)}`;
    return {
      steps,
      duration: this.duration,
      dots: this.dots,
      word: names.length ? names.map(({ letter, accidental }) => texts[letter] + SIGNS[accidental]).join(' ') + other : texts.R,
    };
  }

  /** Moves the last note; it is a phrase of its own, taken back by itself. With no note to move, it is where the notes go that changes. */
  private async move(way: '@up' | '@down'): Promise<boolean> {
    const { hands } = this;
    const last = this.phrases.at(-1);
    if (last ? !last.notes && !last.moved : hands.pitch() === null) {
      return this.perform([`@octave:${this.octave + (way === '@up' ? 1 : -1)}`]);
    }
    const from = hands.place();
    if (!(await hands.act(way === '@up' ? 'pitch-up-octave' : 'pitch-down-octave'))) return false;
    const moved = way === '@up' ? 7 : -7;
    this.at += moved / 7;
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
    // (unless it was changed by hand since)
    if (last?.octaves && this.octave === last.octaves[1]) this.work(last.octaves[0]);
    if (last?.moved) {
      this.at -= last.moved / 7;
      this.told.moved(-last.moved);
    } else if (last?.notes) this.told.tookBack(last.notes);
    return true;
  }

  /** "não, era fá sustenido": the last note written, put right. */
  private async fix(name: string): Promise<boolean> {
    const { hands } = this;
    const last = this.phrases.findLast((one) => one.notes);
    const which = last?.events.findLastIndex((one) => !one.startsWith('@')) ?? -1;
    const old = parseNote(last?.events[which] ?? '');
    if (!last || !old || old.names.length !== 1) return false;
    // (what moved it since goes too)
    this.phrases.length = this.phrases.indexOf(last) + 1;
    await this.undoTo(this.written - 1);
    this.readDuration();
    const [said, octave] = name.split('@');
    const one: Said = { ...old, names: [{ letter: said[0], accidental: said.slice(1) as '' | '#' | 'b' }] };
    const { accidental, letter } = one.names[0];
    if (accidental) await hands.act(accidental === '#' ? 'sharp' : 'flat');
    // (in the octave it was in, if none is said)
    const at = octave ? this.octaveOf(octave) : (last.at ?? this.octave);
    if (!(await hands.act(`note-${letter.toLowerCase()}`, String(at)))) return false;
    this.at = at;
    last.at = at;
    this.written = hands.place();
    this.told.fixed(this.staffNote(one), [await hands.spot()]);
    last.events = last.events.map((event, i) => (i === which ? event.replace(/^[A-G][#b]?/, said).replace(/(@.)?$/, (now) => (octave ? `@${octave}` : now)) : event));
    return true;
  }
}

/** Which note of its run of triplets the one at `i` is, from 0. */
function notesOfTriplet(said: Said[], i: number): number {
  let from = i;
  while (from > 0 && said[from - 1].triplet) from -= 1;
  return i - from;
}
