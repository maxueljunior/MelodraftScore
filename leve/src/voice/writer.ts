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
  /** @returns false when the score has no such measure: nothing changes then */
  goTo(measure: number): Promise<boolean>;
  /** The measure of what is selected, which is the last note written; 0 with nothing selected. */
  measure(): number;
  /** Goes to a piano's other staff: the left hand's (`low`), or the right's.
   *  @returns false when the instrument has no such one */
  staff(low: boolean): Promise<boolean>;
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
  /** The notes have another length from now on. */
  length(length: Length): void;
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
const SIGNS: Record<Accidental, string> = { '#': '♯', b: '♭', '': '', n: '♮', '##': '♯♯', bb: '♭♭' };
const SHARPS: Record<string, string> = { '#': 'sharp', b: 'flat', n: 'nat', '##': 'sharp2', bb: 'flat2' };
/** The articulations by the letters the events have for them. */
const MARKS: Record<string, string> = { s: 'add-staccato', t: 'add-tenuto', a: 'add-sforzato', m: 'add-marcato' };

/** How long the notes are: 4 is a quarter; `dots`, 0 or 1. */
export interface Length {
  duration: number;
  dots: number;
}

type Accidental = StaffNote['steps'][number]['accidental'];

interface Said {
  /** The first is the note, the others of its chord; none for a rest. */
  names: { letter: string; accidental: Accidental }[];
  /** 0: as the last one. */
  duration: number;
  dots: number;
  /** How many share the time: 3 of a triplet, 0 of none. */
  tuplet: number;
  /** What changes from it on: "@octave:5", "@voice:2", "@staff:low". */
  before: string[];
  /** Its articulations, "=" when it is tied to the one before, and "(" and ")" where a slur begins and ends. */
  marks: string;
  /** A number, or one over (">") or under ("<") the one the notes go to; none: that one. */
  octave: string;
}

/** One phrase written: how to take it back. */
interface Written {
  /** The steps Undo had before it. */
  from: number;
  notes: number;
  /** Of each note: the steps Undo had with it written, and its octave. */
  put: { place: number; at: number }[];
  events: string[];
  /** Of "uma oitava acima": how far the last note went. */
  moved?: number;
  /** Of "oitava cinco": where the notes went before, and where they go since. */
  octaves?: [number, number];
  /** Of "voz dois", "mão esquerda": what takes it back. */
  back?: string;
  /** How long the notes were before it, and since. */
  lengths: [Length, Length];
}

const lengthOf = (said: string): Length => ({ duration: parseInt(said, 10), dots: said.endsWith('.') ? 1 : 0 });

/** What an event says of its note's name and length, for them to be changed: "F#8.", "C_". */
const NAME = /^[A-G](?:##|bb|[#bn])?/;
const HOW_LONG = /(?<=^[A-GR](?:##|bb|[#bn])?)(?:\d+|_)\.?/;

/** "F#8.", "C_", "R4", "C2+E+G", "D8t", "D16t5", "C4@5", "B_@>", "C_~s" (staccato), "C8~=" (tied to the one before). */
export function parseNote(event: string): Said | null {
  const match = /^([A-GR])((?:##|bb|[#bn])?)(\d+|_)(\.?)((?:\+[A-G](?:##|bb|[#bn])?)*)(t?)(\d?)(?:@([\d<>]))?(?:~([stam()=]+))?$/.exec(event);
  if (!match) return null;
  const [, letter, accidental, duration, dot, more, tuplet, many, octave, marks] = match;
  const rest = letter === 'R';
  const names = rest ? [] : [{ letter, accidental }, ...more.split('+').filter(Boolean).map((one) => ({ letter: one[0], accidental: one.slice(1) }))];
  return { names: names as Said['names'], duration: duration === '_' ? 0 : Number(duration), dots: dot ? 1 : 0, tuplet: tuplet ? Number(many) || 3 : 0, before: [], marks: marks ?? '', octave: octave ?? '' };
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
  /** The measure gone to. */
  measure = 0;
  /** The octave of the last note written, of a chord its first. */
  at = OCTAVES.usual;
  /** The notes of the phrase being written. */
  private put: Written['put'] = [];
  /** The articulations that were turned on for the notes being written. */
  private on = new Set<string>();
  /** The octave of the other hand, while the notes go to one. */
  private other: number | null = null;
  private low = false;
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
    this.other = null;
    this.low = false;
  }

  /** The notes go to this octave from now on. */
  work(octave: number): void {
    this.octave = Math.min(OCTAVES.most, Math.max(OCTAVES.least, octave));
    this.told.octave(this.octave);
  }

  /** Another voice, the other hand or another octave, for the notes from now on.
   *  @returns what takes it back; null when it was not done */
  private async part(change: string): Promise<string | null> {
    const { hands } = this;
    const [what, to] = change.slice(1).split(':');
    if (what === 'octave') {
      const was = this.octave;
      this.work(Number(to));
      return `@octave:${was}`;
    }
    if (what === 'voice') {
      const was = hands.checked().find((code) => code.startsWith('voice-'))?.slice(6) ?? '1';
      return (await hands.act(`voice-${to}`)) ? `@voice:${was}` : null;
    }
    const low = to === 'low';
    if (!(await hands.staff(low)) && low !== this.low) return null;
    const back = `@staff:${this.low ? 'low' : 'high'}`;
    if (low !== this.low) {
      // (each hand keeps its own octave; the left begins under the middle C)
      const was = this.octave;
      this.work(this.other ?? (low ? Math.min(was, OCTAVES.usual - 1) : Math.max(was, OCTAVES.usual)));
      this.other = was;
      this.low = low;
    }
    return back;
  }

  private octaveOf(said: string, octave = this.octave): number {
    return said === '>' ? octave + 1 : said === '<' ? octave - 1 : said ? Number(said) : octave;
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
    // Something asked for with more said in the same breath ("apaga isso, dó ré mi", "oitava cinco, agora apaga isso"): it is of what was
    // there before, so it goes first
    const at = events.length > 1 ? events.findIndex((one) => one.startsWith('@') && !/^@(?:octave|duration|voice|staff):/.test(one)) : -1;
    if (at >= 0) {
      const did = await this.perform([events[at]]);
      // (notes for a measure that is not there go nowhere)
      if (!did && events[at].startsWith('@goto')) return false;
      return (await this.perform(events.filter((_, i) => i !== at))) || did;
    }
    if (first === '@undo') return this.undo();
    if (first === '@repeat') {
      // (the last notes, not the octave or the length said since: they are of the ones to come)
      const last = this.phrases.findLast((one) => one.notes) ?? this.phrases.at(-1);
      return last ? this.perform(last.events) : false;
    }
    if (first === '@play' || first === '@start') {
      hands.play(first === '@start' ? 'start' : 'here');
      return true;
    }
    if (first.startsWith('@goto:')) {
      const to = first.slice(6);
      const measure = to === '+' ? hands.measure() + 1 : to === '-' ? hands.measure() - 1 : Number(to);
      const writes = hands.checked().includes('note-input');
      if (writes) this.readDuration();
      const { length } = this;
      const voice = writes && hands.checked().find((code) => code.startsWith('voice-'));
      if (measure < 1 || !(await hands.goTo(measure))) return false;
      this.measure = measure;
      // (the input begins again there, on the first staff and as long as what it finds: the hand, the voice and the length go on)
      if (hands.checked().includes('note-input') || (await hands.act('note-input'))) {
        if (this.low) await hands.staff(true);
        if (voice && !hands.checked().includes(voice)) await hands.act(voice);
        await this.setDuration(length.duration, length.dots);
      }
      return true;
    }
    if (first === '@flip') return this.flip();
    if (first === '@drop') return this.drop();
    if (/^@marks?:/.test(first)) return this.mark(first.slice(first.indexOf(':') + 1), first.startsWith('@marks'));
    if (first === '@up' || first === '@down') return this.move(first);
    if (first.startsWith('@fix:')) return this.fix(first.slice(5));
    if (first.startsWith('@fixall:')) return this.fixAll(first.slice(8));
    if (first.startsWith('@') && !/^@(?:octave|duration|voice|staff):/.test(first)) return true;

    const from = hands.place();
    const before = this.octave;
    // The notes, each with the changes said before it
    let changes: string[] = [];
    /** The length said for the notes to come, after these. */
    let length: Length | null = null;
    const said: Said[] = [];
    for (const event of events) {
      const one = parseNote(event);
      if (event.startsWith('@duration:')) length = lengthOf(event.slice(10));
      else if (event.startsWith('@')) changes.push(event);
      else if (one) {
        said.push({ ...one, before: changes });
        changes = [];
      }
    }
    // (with the note input off, the toolbar's length is that of the note selected, which nobody asked to change)
    const asks = said.length || length || changes.some((one) => !one.startsWith('@octave'));
    if (asks && !hands.checked().includes('note-input') && !(await hands.act('note-input'))) return false;
    this.readDuration();
    const was: Length = { duration: this.duration, dots: this.dots };
    if (!said.length) {
      let back: string | null = null;
      for (const change of changes) {
        back = await this.part(change);
        if (!back) return false;
      }
      if (length) await this.setDuration(length.duration, length.dots);
      const octaves: [number, number] | undefined = this.octave === before ? undefined : [before, this.octave];
      this.phrases.push({ from, notes: 0, put: [], events, octaves, back: back?.startsWith('@octave') ? undefined : (back ?? undefined), lengths: [was, this.length] });
      return true;
    }
    this.put = [];
    for (let i = 0; i < said.length; i += 1) {
      const one = said[i];
      for (const change of one.before) await this.part(change);
      if (one.tuplet && (i === 0 || said[i - 1].tuplet !== one.tuplet || nthOfTuplet(said, i) % one.tuplet === 0)) await this.tuplet(one.tuplet, one.duration || this.duration);
      if (!(await this.note(one))) break;
    }
    await this.articulate('');
    for (const change of changes) await this.part(change);
    if (length) await this.setDuration(length.duration, length.dots);
    const { put } = this;
    if (!put.length) return false;
    this.phrases.push({ from, notes: put.length, put, events, octaves: this.octave === before ? undefined : [before, this.octave], lengths: [was, this.length] });
    return true;
  }

  /** The next notes share the time of fewer of them, or of one more: three in the time of two, five and six in that of four, two in that
   *  of three. */
  private async tuplet(many: number, each: number): Promise<void> {
    const all = each / (many > 3 ? 4 : 2);
    const code = { 2: 'duplet', 3: 'triplet', 5: 'quintuplet', 6: 'sextuplet' }[many];
    // (none is longer than a semibreve)
    if (all < 1 || !code) return;
    await this.setDuration(all, many === 2 ? 1 : 0);
    await this.hands.act(code);
    await this.setDuration(each, 0);
  }

  /** Turns on the articulations of the next note, and off those of the one before; the ones the person turned on stay. */
  private async articulate(marks: string): Promise<void> {
    const { hands, on } = this;
    for (const [mark, code] of Object.entries(MARKS)) {
      const wanted = marks.includes(mark);
      if (wanted === hands.checked().includes(code) || (!wanted && !on.has(code))) continue;
      await hands.act(code);
      if (wanted) on.add(code);
      else on.delete(code);
    }
  }

  /** How long the next notes are. */
  get length(): Length {
    return { duration: this.duration, dots: this.dots };
  }

  /** Reads the toolbar's length again.
   *  @returns whether it is another */
  look(): boolean {
    const { duration, dots } = this;
    this.readDuration();
    return duration !== this.duration || dots !== this.dots;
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
    const other = duration !== this.duration || dots !== this.dots;
    if (!hands.checked().includes(`pad-note-${duration}`)) await hands.act(`pad-note-${duration}`);
    if (hands.checked().includes('pad-dot') !== dots > 0) await hands.act('pad-dot');
    this.duration = duration;
    this.dots = dots;
    if (other) this.told.length({ duration, dots });
  }

  private async note(one: Said): Promise<boolean> {
    if (one.duration) await this.setDuration(one.duration, one.dots);
    const spots = await this.place(one, this.octaveOf(one.octave));
    if (!spots) return false;
    this.told.wrote(this.staffNote(one), spots);
    return true;
  }

  /** Puts a note, a chord or a rest in the score.
   *  @returns where its heads were drawn; null when it was not done */
  private async place(one: Said, octave: number): Promise<(Spot | null)[] | null> {
    const { hands } = this;
    const spots: (Spot | null)[] = [];
    const written = (): void => void this.put.push({ place: hands.place(), at: this.at });
    await this.articulate(one.marks);
    if (!one.names.length) {
      if (!(await hands.act('rest'))) return null;
      written();
    } else if (one.marks.includes('=')) {
      if (!(await hands.act('tie'))) return null;
      written();
      spots.push(await hands.spot());
    } else {
      for (const [i, { letter, accidental }] of one.names.entries()) {
        // (one may be on already: undoing gives the input the last note's back)
        const on = Object.values(SHARPS).find((code) => hands.checked().includes(code));
        const code = SHARPS[accidental] ?? on;
        if (code && (accidental ? on !== code : true)) await hands.act(code);
        // (a chord goes up from its first note)
        const done = await (i ? hands.act(`chord-${letter.toLowerCase()}`) : hands.act(`note-${letter.toLowerCase()}`, String(octave)));
        if (!i && !done) return null;
        if (!i) {
          this.at = octave;
          written();
        }
        spots.push(await hands.spot());
      }
    }
    // (the slur is the input's while it goes on; asked for again, it ends)
    if (/[()]/.test(one.marks)) await hands.act('add-slur');
    return spots;
  }

  /** How the notes of a phrase would look on the staff, with nothing written. */
  sketch(events: string[]): StaffNote[] {
    const notes: StaffNote[] = [];
    let { octave, length } = this;
    for (const event of events) {
      if (event.startsWith('@octave:')) octave = Number(event.slice(8));
      const one = parseNote(event);
      if (!one) continue;
      if (one.duration) length = one;
      notes.push(this.staffNote(one, octave, this.octaveOf(one.octave, octave), length));
    }
    return notes;
  }

  private staffNote({ names }: Said, octave = this.octave, at = this.at, { duration, dots } = this.length): StaffNote {
    const texts = NAMES[this.lang];
    let under = -Infinity;
    const steps = names.map(({ letter, accidental }, i) => {
      // Where the score has it, as the clef here shows it; a chord's go up from its first. All within reach of the staff
      let step = LETTERS.indexOf(letter) + drawnAt(octave).low;
      if (i) while (step <= under) step += 7;
      else {
        step += 7 * (at - octave);
        while (step > 13) step -= 7;
        while (step < -4) step += 7;
      }
      under = step;
      return { step, accidental };
    });
    // (a note of another octave says which)
    const other = at === octave ? '' : ` ${octaveSaid(at, this.lang)}`;
    return {
      steps,
      duration,
      dots,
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
    this.phrases.push({ from, notes: 0, put: [], events: [way], moved, lengths: [this.length, this.length] });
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
    this.readDuration();
    const now = this.length;
    await this.undoTo(from);
    // (unless it was changed by hand since)
    if (last?.back) await this.part(last.back);
    if (last?.octaves && this.octave === last.octaves[1]) this.work(last.octaves[0]);
    if (last && this.hands.checked().includes('note-input')) {
      // (the input takes the length of the note it goes back to)
      this.readDuration();
      const [was, since] = last.lengths;
      const to = now.duration === since.duration && now.dots === since.dots ? was : now;
      await this.setDuration(to.duration, to.dots);
    }
    if (last?.moved) {
      this.at -= last.moved / 7;
      this.told.moved(-last.moved);
    } else if (last?.notes) this.told.tookBack(last.notes);
    return true;
  }

  /** "não, era fá sustenido", "não, era colcheia", "não, era dó mínima": the last note written, put right. */
  private async fix(right: string): Promise<boolean> {
    const [, name = '', length = '', octave = ''] = /^([A-G](?:##|bb|[#bn])?)?(\d+\.?)?(?:@(.))?$/.exec(right) ?? [];
    const last = this.phrases.findLast((one) => one.notes);
    const which = lastNote(last);
    const old = parseNote(last?.events[which] ?? '');
    // (with nothing written before it, a length is that of the notes to come)
    if (length && !name && !old) return this.perform([`@duration:${length}`]);
    // (a note of a triplet has the length of the others, and a tied one the name of the one before)
    if (!last || !old || (name ? old.names.length !== 1 || old.marks.includes('=') : old.tuplet)) return false;
    // (what moved it since goes too)
    this.phrases.length = this.phrases.indexOf(last) + 1;
    const was = await this.withoutLast(last);
    this.readDuration();
    const now = length ? lengthOf(length) : null;
    if (now) await this.setDuration(now.duration, now.dots);
    const one: Said = { ...old, names: name ? [{ letter: name[0], accidental: name.slice(1) as Accidental }] : old.names };
    // (in the octave it was in, if none is said)
    const spots = await this.place(one, octave ? this.octaveOf(octave) : was.at);
    await this.articulate('');
    if (!spots) return false;
    this.told.fixed(this.staffNote(one), spots);
    last.events = last.events.map((event, i) => {
      if (i !== which) return event;
      const renamed = name ? event.replace(NAME, name) : event;
      return (length ? renamed.replace(HOW_LONG, length) : renamed).replace(/(@.)?(~.*)?$/, (_, at = '', marks = '') => (octave ? `@${octave}` : at) + marks);
    });
    return true;
  }

  /** "não, eram colcheias": all the notes of the last phrase, put right. */
  private async fixAll(length: string): Promise<boolean> {
    const last = this.phrases.findLast((one) => one.notes);
    return last ? this.again(last, (event) => event.replace(HOW_LONG, length)) : this.perform([`@duration:${length}`]);
  }

  /** Writes a phrase again, each of its notes as `change` has it. */
  private async again(phrase: Written, change: (event: string, i: number) => string): Promise<boolean> {
    // (what was done since goes too: an octave moved, a length)
    while (this.phrases.includes(phrase)) await this.undo();
    let i = 0;
    return this.perform(phrase.events.map((event) => (event.startsWith('@') ? event : change(event, i++))));
  }

  /** Takes the last note of a phrase out of the score, with all that came after it. */
  private async withoutLast(phrase: Written): Promise<Written['put'][number]> {
    const last = phrase.put.pop()!;
    // (what a phrase goes on writing is counted with its own notes)
    this.put = phrase.put;
    await this.undoTo(last.place - 1);
    return last;
  }

  /** "apaga a última nota". */
  private async drop(): Promise<boolean> {
    const last = this.phrases.findLast((one) => one.notes);
    if (!last || last.notes < 2) return this.undo();
    this.phrases.length = this.phrases.indexOf(last) + 1;
    await this.withoutLast(last);
    last.notes -= 1;
    const which = lastNote(last);
    last.events = last.events.filter((_, i) => i !== which);
    this.told.tookBack(1);
    return true;
  }

  /** "inverte a haste": the last note's stem goes the other way. */
  private async flip(): Promise<boolean> {
    const from = this.hands.place();
    if (!(await this.hands.act('flip'))) return false;
    this.phrases.push({ from, notes: 0, put: [], events: ['@flip'], lengths: [this.length, this.length] });
    return true;
  }

  /** "staccato", "liga essas notas", said after the phrase they are of: all its notes, or (`all` false) the last one.
   *  @param marks as in the events */
  private async mark(marks: string, all: boolean): Promise<boolean> {
    const last = this.phrases.findLast((one) => one.notes);
    const which = lastNote(last);
    if (!last) return false;
    const slur = marks === '()';
    // The last note goes on for as long again
    if (marks === '=' || (slur && last.notes < 2)) {
      if (last.events[which].startsWith('R')) return false;
      return this.perform([last.events[which].replace(HOW_LONG, '_').replace(/t\d?(?=@|~|$)/, '').replace(/(?:~.*)?$/, '~=')]);
    }
    return this.again(last, (event, i) => {
      const own = slur ? (i === 0 ? '(' : i === last.notes - 1 ? ')' : '') : all || i === last.notes - 1 ? marks : '';
      if (!own || event.startsWith('R')) return event;
      const [note, before = ''] = event.split('~');
      return `${note}~${[...new Set(before + own)].join('')}`;
    });
  }
}

/** The place of a phrase's last note among its events. */
const lastNote = (phrase?: Written): number => phrase?.events.findLastIndex((one) => !one.startsWith('@')) ?? -1;

/** Which note of its run of tuplets the one at `i` is, from 0. */
function nthOfTuplet(said: Said[], i: number): number {
  let from = i;
  while (from > 0 && said[from - 1].tuplet === said[i].tuplet) from -= 1;
  return i - from;
}
