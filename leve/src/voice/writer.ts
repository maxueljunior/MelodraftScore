// Item L26b: writes in the score what was understood (understand.ts's events), with the note input's own actions, the ones the toolbar
// and the keys do. A phrase is one thing for whoever dictates: it is taken back whole.
import type { Spot } from './places';
import type { StaffNote } from './staff';
import { isLow, ofKind } from './instruments';
import { dynamicCell, keyCell, TEMPOS, timeCell } from './score';
import { octaveSaid } from './understand';

/** Where the next note goes: the staff and its voice, as MuseScore's track (four to a staff), the time in its ticks, which stays the same
 *  whatever the other staves get, and the number of its measure. */
export interface Place {
  track: number;
  tick: number;
  measure: number;
}

/** A staff of the score, from the top: which instrument it is of, that one's name and MuseScore's id for it. */
export interface ScoreStaff {
  part: number;
  name: string;
  instrument: string;
  shown: boolean;
}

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
  /** Takes the note input to where someone points, a place on a page of the score.
   *  @returns false when there is no staff there */
  point(page: number, x: number, y: number): Promise<boolean>;
  /** Where the next note goes; null while the note input is off. */
  input(): Place | null;
  /** Takes the note input to another place, by its time or by a measure's number, with no note put there.
   *  @returns false when the score has no such place: nothing changes then */
  go(to: { track: number } & ({ tick: number } | { measure: number })): Promise<boolean>;
  staves(): Promise<ScoreStaff[]>;
  /** The measure of what is selected, which is the last note written; 0 with nothing selected. */
  measure(): number;
  /** Where the note just written was drawn. */
  spot(): Promise<Spot | null>;
  /** Puts a tempo at a time of the score, or changes the one there: a number of quarter notes a minute, or a name and how fast it is.
   *  @returns false when it cannot be done now */
  tempo(tempo: { text: string; quarters: number }, tick: number): Promise<boolean>;
  /** From the start of the score, or from what is selected. */
  play(from: 'start' | 'here'): void;
}

/** What the staff and the reader of the screen are told. */
export interface WriterEars {
  /** `spots`: where each head was drawn, a chord's from its first. */
  wrote(note: StaffNote, spots: (Spot | null)[]): void;
  /** `many`: which note, from the last one, which is 1. */
  fixed(note: StaffNote, spots: (Spot | null)[], many: number): void;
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
  /** What changes from it on: "@octave:5", "@voice:2", "@staff:low", "@part:violin". */
  before: string[];
  /** Its articulations, "=" when it is tied to the one before, and "(" and ")" where a slur begins and ends. */
  marks: string;
  /** A number, or one over (">") or under ("<") the one the notes go to; none: that one. */
  octave: string;
}

/** The sign a note said without one has in the score, by its pitch there. */
function signOf(letter: string, pitch: number | null): Accidental {
  const off = pitch === null ? 0 : (pitch - { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[letter]! + 120) % 12;
  return off === 1 ? '#' : off === 11 ? 'b' : '';
}

/** A note in the score: the steps Undo had with it written, its octave, where it was put, and what it is, with its length and its octave
 *  said in full ("Eb8@4", "C2+E+G@5", "R4"). */
interface Put {
  place: number;
  at: number;
  in: Place | null;
  is: string;
  /** What the band calls it, with the sign it has in the score. */
  word: string;
}

/** One phrase written: how to take it back. */
interface Written {
  /** The steps Undo had before it. */
  from: number;
  notes: number;
  put: Put[];
  events: string[];
  /** Of "uma oitava acima": how far the last note went. */
  moved?: number;
  /** Of "a penúltima era um lá": the note put right, of which phrase, and what it was. */
  set?: { one: Put; of: Written; was: string; event: string; name: string };
  /** Of "oitava cinco": where the notes went before, and where they go since. */
  octaves?: [number, number];
  /** How long the notes were before it, and since. */
  lengths: [Length, Length];
  /** Where the notes went before it, and since. */
  before: Places;
  to: Place | null;
}

/** Where the notes go, and where they go on in the other staves. */
interface Places {
  here: Place | null;
  /** When the passage being dictated begins: a staff with nothing of it yet begins there too. */
  base: number | null;
  /** When each track the notes left goes on. */
  kept: Map<number, number>;
  /** The octave of each staff they left. */
  octaves: Map<number, number>;
  /** Of each track that is written to the score's end, the time of its last note: the input has nowhere to go on from it, and stays there. */
  full: Map<number, number>;
  octave: number;
}

/** The staff of a track. */
const staffOf = (place: { track: number }): number => place.track >> 2;
const same = (a: Place | null, b: Place | null): boolean => a?.track === b?.track && a?.tick === b?.tick;
/** What changes where the notes go, and how. */
const CHANGES = /^@(?:octave|duration|voice|staff|part):/;

const lengthOf = (said: string): Length => ({ duration: parseInt(said, 10), dots: said.endsWith('.') ? 1 : 0 });

const event = ({ duration, dots }: Length): string => `${duration}${dots ? '.' : ''}`;
/** The same note some octaves higher. */
const higher = (is: string, by: number): string => is.replace(/@(\d)$/, (_, octave: string) => `@${Number(octave) + by}`);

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
  /** The octave of the last note written, of a chord its first. */
  at = OCTAVES.usual;
  /** The notes of the phrase being written. */
  private put: Put[] = [];
  /** The articulations that were turned on for the notes being written. */
  private on = new Set<string>();
  /** Where the notes go on in the other staves (`Places`). */
  private base: number | null = null;
  private kept = new Map<number, number>();
  private octaves = new Map<number, number>();
  private full = new Map<number, number>();
  /** Where the last phrase left them. */
  private left: Place | null = null;
  /** What was asked for and could not be done. */
  refused = '';
  /** The score's changes when `begin` turned the note input on; -1: it did not. */
  private begun = -1;
  /** The score's changes as the last phrase left them: others since, and what was written is not ours to take back. */
  private seen = -1;
  lang: 'pt' | 'en' = 'pt';
  /** The phrase being said: its number, its notes as they were last told, and what is written of it. */
  private now: { id: number; events: string[]; phrase: Written | null; refused: string } | null = null;

  /** How many notes the last "delete the last three" took: there may have been fewer. */
  dropped = 0;
  /** What "again" did again. */
  repeated: string[] = [];

  constructor(hands: ScoreHands, told: WriterEars) {
    this.hands = hands;
    this.told = told;
  }

  /** Another score is shown: what was written before cannot be taken back from here. */
  forget(): void {
    this.phrases = [];
    this.base = null;
    this.kept.clear();
    this.octaves.clear();
    this.full.clear();
    this.left = null;
  }

  /** The notes go to this octave from now on. */
  work(octave: number): void {
    this.octave = Math.min(OCTAVES.most, Math.max(OCTAVES.least, octave));
    this.told.octave(this.octave);
  }

  /** Another instrument, the other hand, another voice or another octave, for the notes from now on.
   *  @returns whether it was done: nothing moves when it was not */
  private async part(change: string): Promise<boolean> {
    const [what, to] = change.slice(1).split(':');
    if (what === 'octave') this.work(Number(to));
    else {
      const track = await this.trackOf(change);
      if (track === null || !(await this.toTrack(track))) {
        this.refused = change;
        return false;
      }
    }
    return true;
  }

  /** The track of what was said: "@voice:2", "@staff:low", "@part:violin:2", "@part:+"; null when the score has none. */
  private async trackOf(change: string): Promise<number | null> {
    const here = this.hands.input();
    if (!here) return null;
    const [what, to, many] = change.slice(1).split(':');
    const staff = staffOf(here);
    if (what === 'voice') return staff * 4 + Number(to) - 1;
    const staves = await this.hands.staves();
    const of = (part: number): number[] => staves.flatMap((one, i) => (one.part === part && one.shown ? [i] : []));
    const now = staves[staff]?.part;
    if (what === 'staff') {
      const hands = of(now);
      return hands.length < 2 ? null : hands[to === 'low' ? 1 : 0] * 4;
    }
    const parts = [...new Set(staves.flatMap((one) => (one.shown ? [one.part] : [])))];
    if (to === '+' || to === '-') {
      const next = parts[parts.indexOf(now) + (to === '+' ? 1 : -1)];
      return next === undefined ? null : of(next)[0] * 4;
    }
    const named = to ? ofKind(to, parts.map((part) => staves[of(part)[0]])).map((one) => one.part) : parts;
    // (said with no number, one of them is as good as another: the notes stay where they are, or go to the first)
    const part = many ? named[Number(many) - 1] : named.includes(now) ? now : named[0];
    if (part === undefined) return null;
    return part === now ? here.track : of(part)[0] * 4;
  }

  /** The notes go to another staff, or to another voice of it: on from where they stopped there, or from where the passage began. */
  private async toTrack(track: number): Promise<boolean> {
    const { hands } = this;
    const here = hands.input();
    if (!here) return false;
    if (here.track === track) return true;
    const base = this.base ?? here.tick;
    if (!(await hands.go({ track, tick: Math.max(this.kept.get(track) ?? base, base) }))) return false;
    this.kept.set(here.track, here.tick);
    await this.octaveAt(here, track);
    // (as long as they were, whatever is there)
    await this.setDuration(this.duration, this.dots);
    return true;
  }

  /** Each staff keeps its own octave; the first time, a left hand's and a low instrument's are under the middle C. */
  private async octaveAt(from: Place, track: number): Promise<void> {
    const [was, now] = [staffOf(from), staffOf({ track })];
    if (was === now) return;
    this.octaves.set(was, this.octave);
    let octave = this.octaves.get(now);
    if (octave === undefined) {
      const staves = await this.hands.staves();
      const hand = staves[was]?.part === staves[now]?.part;
      const low = hand ? now > was : isLow(staves[now]);
      octave = low ? Math.min(hand ? this.octave : OCTAVES.usual, OCTAVES.usual - 1) : Math.max(hand ? this.octave : 0, OCTAVES.usual);
    }
    if (octave !== this.octave) this.work(octave);
  }

  /** The place may have been changed by hand since the last phrase: the notes go on from there, and the passage begins there. (Asked before
   *  a phrase, not in the middle of one, which changes it by itself.) */
  private async follow(): Promise<void> {
    const here = this.hands.input();
    const { left, base } = this;
    if (!here || same(here, left)) return;
    this.left = here;
    // (gone back over what was dictated, as undoing it does, the passage is still the same)
    if (left?.track === here.track && base !== null && here.tick >= base && here.tick <= left.tick) return;
    this.base = here.tick;
    if (!left) return;
    this.kept.set(left.track, left.tick);
    await this.octaveAt(left, here.track);
  }

  /** Undone by hand, phrases or notes of one: the notes go on in the other staves where they did before. */
  private undone(): void {
    const at = this.hands.place();
    const i = this.phrases.findIndex((one) => (one.put.at(-1)?.place ?? one.from) > at);
    if (i < 0) return;
    const one = this.phrases[i];
    const some = one.from < at;
    const as = some ? this.phrases[i + 1]?.before : one.before;
    if (as) ({ base: this.base, kept: this.kept, octaves: this.octaves, full: this.full } = as);
    const left = some ? one.to : one.before.here;
    if (as && left && this.left && staffOf(left) !== staffOf(this.left)) this.work(as.octave);
    this.left = left;
  }

  /** The note input is on, where the notes were going. */
  private async start(): Promise<boolean> {
    const { hands, left } = this;
    if (hands.checked().includes('note-input')) return true;
    if (!(await hands.act('note-input'))) return false;
    // (it begins at the note selected, which is the last one written: what comes goes after it, not over it)
    const last = this.phrases.findLast((one) => one.notes)?.put.at(-1)?.in;
    if (left && last && this.seen === hands.edits() && same(hands.input(), last)) await hands.go(left);
    await this.follow();
    return true;
  }

  /** The staff and the voice of the next note, as MuseScore's track. */
  get track(): number | undefined {
    return (this.hands.input() ?? this.left)?.track;
  }

  /** The note input is on before anything is said, for the person to see where the first note goes. */
  async begin(): Promise<void> {
    if (this.hands.checked().includes('note-input') || !(await this.start())) return;
    this.begun = this.hands.edits();
  }

  /** It goes off again when nothing was written since `begin`: a click on the score would write a note. */
  async rest(): Promise<void> {
    const { hands, begun } = this;
    this.begun = -1;
    if (begun === hands.edits() && hands.checked().includes('note-input')) await hands.act('note-input');
  }

  /** Where the next note goes: the instrument's name, which hand's staff of it (null where it has one), the voice and the measure; `first`: no staff is over it. */
  async where(): Promise<{ name: string; hand: 'low' | 'high' | null; voice: number; measure: number; first: boolean } | null> {
    const here = this.hands.input();
    if (!here) return null;
    const staves = await this.hands.staves();
    const one = staves[staffOf(here)];
    if (!one) return null;
    const hands = staves.filter(({ part, shown }) => part === one.part && shown);
    return { name: one.name, hand: hands.length < 2 ? null : hands[0] === one ? 'high' : 'low', voice: (here.track % 4) + 1, measure: here.measure, first: staves.find(({ shown }) => shown) === one };
  }

  /** Someone points at a place in the score: the notes go there. */
  async point(page: number, x: number, y: number): Promise<boolean> {
    this.refused = '';
    if (!(await this.start())) return false;
    await this.follow();
    this.readDuration();
    const { left } = this;
    if (!(await this.hands.point(page, x, y))) return false;
    const here = this.hands.input();
    if (left && here) {
      this.kept.set(left.track, left.tick);
      await this.octaveAt(left, here.track);
    }
    this.kept.delete(here?.track ?? -1);
    this.full.delete(here?.track ?? -1);
    this.base = here?.tick ?? null;
    this.left = here;
    await this.setDuration(this.duration, this.dots);
    return true;
  }

  private places(): Places {
    return { here: this.hands.input(), base: this.base, kept: new Map(this.kept), octaves: new Map(this.octaves), full: new Map(this.full), octave: this.octave };
  }

  /** Does what is asked of the notes written last, and goes back to where the next ones were going when it is somewhere else. */
  private async there(what: () => Promise<boolean>): Promise<boolean> {
    const { hands, octave, base } = this;
    const here = hands.input();
    const last = this.phrases.findLast((one) => one.notes);
    if (!here || !last?.to || same(last.to, here)) return what();
    const kept = new Map(this.kept);
    const octaves = new Map(this.octaves);
    const did = await what();
    const from = hands.place();
    const before = { ...this.places(), octave: octaves.get(staffOf(last.to)) ?? octave };
    const now = before.here;
    Object.assign(this, { base, kept, octaves });
    if (now && now.track !== here.track) kept.set(now.track, now.tick);
    if (this.octave !== octave) this.work(octave);
    // (it says nothing of the octave the notes go on in)
    if (staffOf(last.to) !== staffOf(here)) this.at = octave;
    this.readDuration();
    const { length } = this;
    await hands.go(here);
    await this.setDuration(length.duration, length.dots);
    // (as what was said to go there, it can be taken back by itself)
    if (now?.track !== here.track) this.phrases.push({ from, notes: 0, put: [], events: [], lengths: [length, length], before, to: here });
    return did;
  }

  private octaveOf(said: string, octave = this.octave): number {
    return said === '>' ? octave + 1 : said === '<' ? octave - 1 : said ? Number(said) : octave;
  }

  /** Does what a phrase says.
   *  @returns whether anything was done */
  async write(events: string[]): Promise<boolean> {
    const { hands } = this;
    this.refused = '';
    await this.catchUp();
    const did = await this.perform(events);
    this.seen = hands.edits();
    this.left = hands.input() ?? this.left;
    return did;
  }

  /** What was done to the score by hand since the last phrase. */
  private async catchUp(): Promise<void> {
    if (this.seen !== this.hands.edits()) {
      this.undone();
      this.phrases = [];
    }
    await this.follow();
  }

  /** Whether there is something to take back. */
  get canUndo(): boolean {
    return this.phrases.length > 0;
  }

  /** The last notes written, the last at the end, as `Put.is` has them: what someone may ask to be changed. */
  written(): string[] {
    if (this.seen !== this.hands.edits()) return [];
    return this.phrases.flatMap(({ put }) => put.map(({ is }) => is)).slice(-16);
  }

  /** The notes of a phrase that is still being said, all of them, as they are understood now: what is in the score of it is changed only
   *  from where it is no longer the same. However many times this is called, it is one phrase to take back.
   *  @returns whether all of them are in the score */
  async live(id: number, told: string[]): Promise<boolean> {
    const { hands } = this;
    this.refused = '';
    if (this.now?.id !== id) this.now = { id, events: [], phrase: null, refused: '' };
    const { now } = this;
    if (!told.length && !now.events.length) return true;
    if (told.some((one) => CHANGES.test(one)) || !hands.input()) if (!(await this.start())) return false;
    await this.catchUp();
    // (a hand or an instrument the score does not have: whoever speaks still wants the notes)
    const events: string[] = [];
    let missing = '';
    for (const one of told) {
      if (/^@(?:staff|part):/.test(one) && (await this.trackOf(one)) === null) missing = one === '@staff:high' ? missing : one;
      else events.push(one);
    }
    const old = now.events;
    // (changed by hand meanwhile: what is there stays)
    if (now.phrase && !this.phrases.includes(now.phrase)) Object.assign(now, { phrase: null });
    let same = 0;
    while (same < old.length && same < events.length && old[same] === events[same]) same += 1;
    // A triplet is written from its first note; a slur, or another place, from the phrase's
    let run = 0;
    while (run < same && parseNote(old[same - 1 - run])?.tuplet) run += 1;
    const each = run ? parseNote(old[same - 1])!.tuplet : 1;
    if (run % each && (same < old.length || parseNote(events[same] ?? '')?.tuplet)) same -= run % each;
    if (same < old.length && now.phrase) {
      const isNote = (one: string): boolean => !one.startsWith('@');
      if ([...old, ...events].some((one) => /~[()]/.test(one)) || old.slice(same).some((one) => CHANGES.test(one) && !one.startsWith('@duration'))) same = 0;
      const many = old.slice(same).filter(isNote).length;
      const { phrase } = now;
      if (!old.slice(0, same).some(isNote)) {
        await this.undo();
        same = 0;
        now.phrase = null;
      } else if (many) {
        for (let i = 0; i < many && phrase.put.length; i += 1) await this.withoutLast(phrase);
        phrase.notes = phrase.put.length;
        this.told.tookBack(many);
      }
      if (now.phrase) {
        phrase.events = old.slice(0, same);
        phrase.to = hands.input();
        this.readDuration();
        let [length] = phrase.lengths;
        for (const one of phrase.events) {
          const said = one.startsWith('@duration:') ? one.slice(10) : /^(?:R|[A-G](?:##|bb|[#bn])?)(\d+\.?)/.exec(one)?.[1];
          if (said) length = lengthOf(said);
        }
        await this.setDuration(length.duration, length.dots);
        phrase.lengths = [phrase.lengths[0], this.length];
      }
    }
    now.events = events;
    const more = events.slice(same);
    let did = true;
    if (more.length) {
      const from = this.phrases.length;
      did = await this.perform(more);
      for (const one of this.phrases.splice(from)) {
        const { phrase } = now;
        if (!phrase) this.phrases.push((now.phrase = one));
        else {
          phrase.notes += one.notes;
          phrase.put.push(...one.put);
          phrase.events = [...phrase.events, ...one.events];
          if (one.octaves) phrase.octaves = [phrase.octaves?.[0] ?? one.octaves[0], one.octaves[1]];
          phrase.lengths = [phrase.lengths[0], one.lengths[1]];
          phrase.to = one.to;
        }
      }
    }
    // (nothing new was said: what could not be done of it still cannot)
    if (more.length || same < old.length) now.refused = this.refused;
    this.refused = now.refused || missing;
    this.seen = hands.edits();
    this.left = hands.input() ?? this.left;
    return did;
  }

  private async perform(events: string[]): Promise<boolean> {
    const { hands } = this;
    const [first] = events;
    if (!first) return false;
    // Something asked for with more said in the same breath ("apaga isso, dó ré mi", "oitava cinco, agora apaga isso"): it is of what was
    // there before, so it goes first
    const at = events.length > 1 ? events.findIndex((one) => one.startsWith('@') && !CHANGES.test(one)) : -1;
    if (at >= 0) {
      // (a measure is of the staff said with it, before it or after; "the next one" is that of the staff they are in then)
      const notes = events.findIndex((one) => !one.startsWith('@'));
      const until = /^@goto:[+-]$/.test(events[at]) ? at : notes < 0 ? events.length : notes;
      const staff = events[at].startsWith('@goto') ? events.filter((one, i) => /^@(?:voice|staff|part):/.test(one) && i < until) : [];
      if (staff.length) {
        if (!(await this.perform(staff))) return false;
        if (await this.perform([events[at], ...events.filter((one, i) => i !== at && !staff.includes(one))])) return true;
        // (nothing moves when the measure is not there)
        if (this.refused === events[at]) await this.undo();
        return false;
      }
      const did = await this.perform([events[at]]);
      // (notes for a measure that is not there go nowhere)
      if (!did && events[at].startsWith('@goto')) return false;
      return (await this.perform(events.filter((_, i) => i !== at))) || did;
    }
    if (first === '@undo') return this.undo();
    if (first === '@repeat') {
      // (the last notes, not the octave or the length said since: they are of the ones to come)
      const last = this.phrases.findLast((one) => one.notes) ?? this.phrases.at(-1);
      this.repeated = last?.events ?? [];
      return last ? this.perform(last.events) : false;
    }
    if (first === '@play' || first === '@start') {
      hands.play(first === '@start' ? 'start' : 'here');
      return true;
    }
    if (first.startsWith('@goto:')) {
      const to = first.slice(6);
      const measure = to === '+' ? hands.measure() + 1 : to === '-' ? hands.measure() - 1 : Number(to);
      if (hands.checked().includes('note-input')) this.readDuration();
      if (measure < 1 || !(await this.start()) || !(await hands.go({ track: hands.input()?.track ?? 0, measure }))) {
        this.refused = first;
        return false;
      }
      this.full.delete(hands.input()?.track ?? -1);
      // (every staff goes on from there, unless it is past it already)
      this.base = hands.input()?.tick ?? null;
      await this.setDuration(this.duration, this.dots);
      return true;
    }
    if (first === '@flip') return this.flip();
    if (/^@(?:key|time|tempo|dynamic|measures|cannot):/.test(first)) return this.score(first);
    if (first.startsWith('@drop')) return this.there(() => this.drop(Number(first.slice(6)) || 1));
    if (first.startsWith('@set:')) return this.set(Number(first.split(':')[1]), first.split(':')[2]);
    if (/^@marks?:/.test(first)) return this.there(() => this.mark(first.slice(first.indexOf(':') + 1), first.startsWith('@marks')));
    if (first === '@up' || first === '@down') return this.move(first);
    if (first.startsWith('@fix:')) return this.there(() => this.fix(first.slice(5)));
    if (first.startsWith('@fixall:')) return this.there(() => this.fixAll(first.slice(8)));
    if (first.startsWith('@') && !CHANGES.test(first)) return true;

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
    if (asks && !(await this.start())) return false;
    this.readDuration();
    const was = this.length;
    const from = hands.place();
    const before = this.places();
    /** Each of them, until one that cannot be done. */
    const change = async (all: string[]): Promise<boolean> => {
      for (const one of all) if (!(await this.part(one))) return false;
      return true;
    };
    const octaves = (): [number, number] | undefined => (this.octave === before.octave ? undefined : [before.octave, this.octave]);
    if (!said.length) {
      if (!(await change(changes))) return false;
      if (length) await this.setDuration(length.duration, length.dots);
      this.phrases.push({ from, notes: 0, put: [], events, octaves: octaves(), lengths: [was, this.length], before, to: hands.input() });
      return true;
    }
    this.put = [];
    for (let i = 0; i < said.length; i += 1) {
      const one = said[i];
      // (notes for a staff that is not there go nowhere)
      if (!(await change(one.before))) break;
      if (one.tuplet && (i === 0 || said[i - 1].tuplet !== one.tuplet || nthOfTuplet(said, i) % one.tuplet === 0)) await this.tuplet(one.tuplet, one.duration || this.duration);
      if (!(await this.note(one))) break;
    }
    await this.articulate('');
    if (!this.refused) await change(changes);
    if (length) await this.setDuration(length.duration, length.dots);
    const { put } = this;
    if (!put.length) return false;
    this.phrases.push({ from, notes: put.length, put, events, octaves: octaves(), lengths: [was, this.length], before, to: hands.input() });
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
    this.told.wrote(this.drawn, spots);
    return true;
  }

  /** The words of the notes of a phrase that is in the score, one for each; none when it is not. */
  words(id: number): string[] {
    return (this.now?.id === id && this.now.phrase?.put.map(({ word }) => word)) || [];
  }

  /** The note last put in the score, as the band shows it. */
  private drawn!: StaffNote;

  /** Puts a note, a chord or a rest in the score.
   *  @returns where its heads were drawn; null when it was not done */
  private async place(one: Said, octave: number): Promise<(Spot | null)[] | null> {
    const { hands } = this;
    const spots: (Spot | null)[] = [];
    // (a name said alone takes the sign of the key, or the one before it in the measure: "dó" in D major is C♯, and the band says so)
    const names = one.names.map((name) => ({ ...name }));
    await this.room();
    const put = hands.input();
    const from = hands.place();
    const written = (): void => {
      const [name = 'R', ...others] = one.names.map(({ letter, accidental }) => letter + accidental);
      const tuplet = one.tuplet ? `t${one.tuplet === 3 ? '' : one.tuplet}` : '';
      this.put.push({ place: hands.place(), at: this.at, in: put, is: [name + event(this.length) + tuplet, ...others].join('+') + (name === 'R' ? '' : `@${this.at}`), word: '' });
    };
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
        if (!i && hands.pitch() === null) {
          // (a drum staff takes strokes, not names: only its cursor went on)
          await this.undoTo(from);
          if (put) await hands.go(put);
          this.refused = '@percussion';
          return null;
        }
        if (!i) {
          this.at = octave;
          written();
        }
        if (!accidental) names[i].accidental = signOf(letter, hands.pitch());
        spots.push(await hands.spot());
      }
    }
    this.drawn = this.staffNote({ ...one, names });
    this.put.at(-1)!.word = this.drawn.word;
    if (put && same(hands.input(), put)) this.full.set(put.track, put.tick);
    // (the slur is the input's while it goes on; asked for again, it ends)
    if (/[()]/.test(one.marks)) await hands.act('add-slur');
    return spots;
  }

  /** At the end of the score the next note would be written over the last one: it goes to a measure more. */
  private async room(): Promise<void> {
    const { hands } = this;
    const here = hands.input();
    if (!here || this.full.get(here.track) !== here.tick) return;
    this.full.delete(here.track);
    const next = { track: here.track, measure: here.measure + 1 };
    // (another staff may have made it longer)
    if (!(await hands.go(next)) && (await hands.act('append-measure'))) await hands.go(next);
    await this.setDuration(this.duration, this.dots);
  }

  /** How the notes of a phrase would look on the staff, with nothing written. */
  sketch(events: string[]): StaffNote[] {
    const notes: StaffNote[] = [];
    let { octave, length } = this;
    for (const event of events) {
      if (event.startsWith('@octave:')) octave = Number(event.slice(8));
      if (event.startsWith('@staff:')) octave = event.endsWith('low') ? Math.min(octave, OCTAVES.usual - 1) : Math.max(octave, OCTAVES.usual);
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
    const before = this.places();
    if (!(await hands.act(way === '@up' ? 'pitch-up-octave' : 'pitch-down-octave'))) return false;
    const moved = way === '@up' ? 7 : -7;
    this.at += moved / 7;
    this.told.moved(moved);
    this.shift(moved / 7);
    this.phrases.push({ from, notes: 0, put: [], events: [way], moved, lengths: [this.length, this.length], before, to: before.here });
    return true;
  }

  /** The last note is some octaves higher than it was. */
  private shift(by: number): void {
    const one = this.phrases.findLast(({ notes }) => notes)?.put.at(-1);
    if (one) one.is = higher(one.is, by);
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
    if (last) {
      const { before, to } = last;
      ({ base: this.base, kept: this.kept, octaves: this.octaves, full: this.full } = before);
      if (before.here && this.hands.input() && !same(before.here, this.hands.input())) await this.hands.go(before.here);
      // (unless it was changed by hand since)
      const other = !!before.here && !!to && staffOf(before.here) !== staffOf(to);
      if (this.octave !== before.octave && (other || this.octave === last.octaves?.[1])) this.work(before.octave);
    }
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
      this.shift(-last.moved / 7);
    } else if (last?.set) this.unset(last.set);
    else if (last?.notes) this.told.tookBack(last.notes);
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
    const sets = this.backTo(last);
    const was = await this.withoutLast(last);
    this.readDuration();
    const now = length ? lengthOf(length) : null;
    if (now) await this.setDuration(now.duration, now.dots);
    const one: Said = { ...old, names: name ? [{ letter: name[0], accidental: name.slice(1) as Accidental }] : old.names };
    // (in the octave it was in, if none is said)
    const spots = await this.place(one, octave ? this.octaveOf(octave) : was.at);
    await this.articulate('');
    if (!spots) return false;
    this.told.fixed(this.drawn, spots, 1);
    last.events = last.events.map((event, i) => {
      if (i !== which) return event;
      const renamed = name ? event.replace(NAME, name) : event;
      return (length ? renamed.replace(HOW_LONG, length) : renamed).replace(/(@.)?(~.*)?$/, (_, at = '', marks = '') => (octave ? `@${octave}` : at) + marks);
    });
    for (const { one: put, name: to } of sets) await this.right(put, to);
    return true;
  }

  /** "a penúltima era um lá": the note so many from the last one takes another name, with its length and its octave. */
  private async set(many: number, name: string): Promise<boolean> {
    if (many === 1) return this.fix(name);
    const one = this.phrases.flatMap(({ put }) => put).at(-many);
    return !!one && this.right(one, name, many);
  }

  /** Writes another note in the place of one already written, and goes back to where the notes were going.
   *  @param many which one it is, for the staff to show it; 0: it shows it already */
  private async right(one: Put, name: string, many = 0): Promise<boolean> {
    const { hands, length, at } = this;
    const here = hands.input();
    const of = this.phrases.find(({ put }) => put.includes(one));
    const old = parseNote(one.is);
    if (!here || !of || !one.in || !old || old.names.length !== 1) return false;
    const from = hands.place();
    const before = this.places();
    if (!(await hands.go(one.in))) return false;
    await this.setDuration(old.duration, old.dots);
    const kept = this.put;
    this.put = [];
    const said: Said = { ...old, names: [{ letter: name[0], accidental: name.slice(1) as Accidental }] };
    const spots = await this.place(said, Number(old.octave) || this.octave);
    const [put] = this.put;
    const note = this.drawn;
    this.put = kept;
    this.full = new Map(before.full);
    this.at = at;
    await hands.go(here);
    await this.setDuration(length.duration, length.dots);
    if (!spots || !put) return false;
    // (its phrase said again says it right)
    const which = of.events.map((said, i) => (said.startsWith('@') ? -1 : i)).filter((i) => i >= 0)[of.put.indexOf(one)];
    const event = of.events[which] ?? '';
    this.phrases.push({ from, notes: 0, put: [], events: [`@set:${many}:${name}`], lengths: [length, length], before, to: before.here, set: { one, of, was: one.is, event, name } });
    one.is = put.is;
    one.word = put.word;
    if (event) of.events[which] = event.replace(NAME, name);
    if (many) this.told.fixed(note, spots, many);
    return true;
  }

  /** The note put right is as it was. */
  private unset({ one, of, was, event }: NonNullable<Written['set']>): void {
    const which = of.events.map((said, i) => (said.startsWith('@') ? -1 : i)).filter((i) => i >= 0)[of.put.indexOf(one)];
    if (event && which !== undefined) of.events[which] = event;
    one.is = was;
  }

  /** A phrase is the last one again, to have its last note changed.
   *  @returns what was put right since in the notes before that one, which goes with it and is to be done again */
  private backTo(last: Written): NonNullable<Written['set']>[] {
    const gone = this.phrases.splice(this.phrases.indexOf(last) + 1).flatMap(({ set }) => set ?? []);
    gone.toReversed().forEach((set) => this.unset(set));
    return gone.filter(({ one }) => one !== last.put.at(-1));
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
    if (last.in && !same(last.in, this.hands.input())) await this.hands.go(last.in);
    if (last.in) this.full.delete(last.in.track);
    return last;
  }

  /** "apaga a última nota", "apaga as duas últimas". */
  private async drop(many = 1): Promise<boolean> {
    if (many > 1) {
      let gone = 0;
      while (gone < many && this.phrases.some((one) => one.notes) && (await this.drop())) gone += 1;
      this.dropped = gone;
      return gone > 0;
    }
    this.dropped = 1;
    const last = this.phrases.findLast((one) => one.notes);
    if (!last || (last.notes < 2 && last === this.phrases.at(-1))) return this.undo();
    const sets = this.backTo(last);
    await this.withoutLast(last);
    last.notes -= 1;
    const which = lastNote(last);
    last.events = last.events.filter((_, i) => i !== which);
    if (!last.notes) this.phrases.pop();
    this.told.tookBack(1);
    for (const { one, name } of sets) await this.right(one, name);
    return true;
  }

  /** "Sol maior", "três por quatro", "andamento 120", "mezzo forte", "mais quatro compassos": the score's own things, each one step to undo. */
  private async score(event: string): Promise<boolean> {
    const { hands } = this;
    const [, what, value, how] = /^@(\w+):([^:]+)(?::(\w+))?$/.exec(event) ?? [];
    if (what === 'cannot' || !(await this.start())) {
      this.refused = event;
      return false;
    }
    this.readDuration();
    const from = hands.place();
    const before = this.places();
    const { here } = before;
    const track = here?.track ?? 0;
    const start = { track, measure: 1 } as const;
    let did = false;
    if (what === 'measures') did = await hands.act('append-measures', value);
    else if (what === 'dynamic') {
      const last = this.phrases.findLast((one) => one.notes)?.put ?? [];
      const at = (how === 'first' ? last[0] : last.at(-1))?.in;
      // (with nothing written yet, on the rest the first note takes the place of)
      did = (!(at ?? here) || (await hands.go((at ?? here)!))) && (await hands.act('palette-apply', dynamicCell(value)));
    } else {
      const there = how === 'here' || (await hands.go(start));
      if (what === 'tempo') {
        const quarters = TEMPOS[value] ?? (Number(value) || 0);
        did = there && (await hands.tempo({ text: value, quarters }, how === 'here' ? (here?.tick ?? 0) : 0));
      } else did = there && (await hands.act('palette-apply', what === 'key' ? keyCell(Number(value)) : timeCell(value)));
    }
    if (here && !same(here, hands.input() ?? { ...here, tick: -1 })) await hands.go(here);
    await this.setDuration(this.duration, this.dots);
    // (already so: nothing to take back)
    if (did && hands.place() > from) this.phrases.push({ from, notes: 0, put: [], events: [event], lengths: [this.length, this.length], before, to: hands.input() });
    if (!did) this.refused = event;
    return did;
  }

  /** "inverte a haste": the last note's stem goes the other way. */
  private async flip(): Promise<boolean> {
    const from = this.hands.place();
    const before = this.places();
    if (!(await this.hands.act('flip'))) return false;
    this.phrases.push({ from, notes: 0, put: [], events: ['@flip'], lengths: [this.length, this.length], before, to: before.here });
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
