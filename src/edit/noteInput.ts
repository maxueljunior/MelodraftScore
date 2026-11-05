/**
 * Note input, following MuseScore Studio 4.7.6. Function names in comments refer to
 * the original (Score::setNoteRest, Score::makeGap...). Keys are plain tokens like
 * `c`, `shift+e`, `ctrl+up` or `5`, so tests can replay recorded sequences.
 */
import { applyBeams } from './beaming';
import { BarTimeline, eventEnd, isRestEvent, voiceOf, type BarEvent } from './barTimeline';
import { ACCIDENTAL_NAMES, NOTE_ORDER_AFTER_ACCIDENTAL, keyAlter, locateStaff, measuresOf } from './musicxmlEdit';
import {
  TICKS_PER_QUARTER,
  TimeSignature,
  durationTicks,
  toDurationList,
  toRhythmicDurationList,
  type BarInfo,
  type Duration,
  type DurationName,
} from './rhythm';
import type { ScoreDocument } from './scoreDocument';
import { actualLength, asSingleDuration, nominalLength, tupletDenominator, writeTuplets, type Tuplet } from './tuplets';

const childrenOf = (element: Element, name?: string): Element[] => {
  const all = Array.from(element.children);
  return name ? all.filter((child) => child.localName === name) : all;
};
const childText = (element: Element, name: string): string | undefined => childrenOf(element, name)[0]?.textContent?.trim();

const STEPS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const SEMITONES = [0, 2, 4, 5, 7, 9, 11];
/** Keys 1 to 7. */
const DURATION_KEYS: DurationName[] = ['64th', '32nd', '16th', 'eighth', 'quarter', 'half', 'whole'];
/** Elements that join two notes, and so must go when either end goes. */
const PAIRED_NOTATIONS = ['slur', 'glissando', 'slide'];

/** Input can't go here. The message is for the person typing. */
export class InputBlocked extends Error {}

interface Pitch {
  step: string;
  alter: number;
  octave: number;
}

const midiOf = (pitch: Pitch): number => (pitch.octave + 1) * 12 + SEMITONES[STEPS.indexOf(pitch.step)] + pitch.alter;
const lineOf = (pitch: Pitch): number => pitch.octave * 7 + STEPS.indexOf(pitch.step);

function pitchOf(note: Element): Pitch | null {
  const pitch = childrenOf(note, 'pitch')[0];
  if (!pitch) return null;
  return {
    step: childText(pitch, 'step') ?? 'C',
    alter: Number(childText(pitch, 'alter')) || 0,
    octave: Number(childText(pitch, 'octave')) || 0,
  };
}

const samePitch = (a: Pitch, b: Pitch): boolean => midiOf(a) === midiOf(b);

/** A key that would go past MIDI's 0 to 127 does nothing. */
function checkRange(pitch: Pitch): void {
  const midi = midiOf(pitch);
  if (midi < 0 || midi > 127) throw new InputBlocked('');
}

function setPitch(note: Element, pitch: Pitch): void {
  const node = childrenOf(note, 'pitch')[0];
  const doc = note.ownerDocument;
  const add = (name: string, value: string | number): void => {
    const child = doc.createElement(name);
    child.textContent = String(value);
    node.append(child);
  };
  node.replaceChildren();
  add('step', pitch.step);
  if (pitch.alter) add('alter', pitch.alter);
  add('octave', pitch.octave);
}

// Tonal pitch classes, for spelling a semitone step the way the original does.
const TPC_C = 14;
const TPC_A = 17;
const TPC_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];

const tpcOf = (pitch: Pitch): number => 13 + TPC_ORDER.indexOf(pitch.step) + 7 * pitch.alter;

function spellTpc(tpc: number, midi: number): Pitch {
  const alter = Math.floor((tpc - 13) / 7);
  const step = TPC_ORDER[tpc - 13 - 7 * alter];
  return { step, alter, octave: Math.floor((midi - alter) / 12) - 1 };
}

const hasTie = (note: Element, type: string): boolean => childrenOf(note, 'tie').some((tie) => tie.getAttribute('type') === type);

function notationsOf(note: Element): Element {
  const existing = childrenOf(note, 'notations')[0];
  if (existing) return existing;
  const created = note.ownerDocument.createElement('notations');
  note.insertBefore(created, childrenOf(note).find((child) => ['lyric', 'play', 'listen'].includes(child.localName)) ?? null);
  return created;
}

function removeIfEmpty(element: Element | undefined): void {
  if (element && element.children.length === 0) element.remove();
}

function addTie(note: Element, type: 'start' | 'stop'): void {
  const doc = note.ownerDocument;
  const tie = doc.createElement('tie');
  tie.setAttribute('type', type);
  const anchor = childrenOf(note, 'duration')[0];
  const existingStop = type === 'start' ? childrenOf(note, 'tie')[0] : undefined;
  note.insertBefore(tie, (existingStop ?? anchor).nextSibling);

  const tied = doc.createElement('tied');
  tied.setAttribute('type', type);
  const notations = notationsOf(note);
  if (type === 'stop') notations.prepend(tied);
  else notations.append(tied);
}

function removeTie(note: Element, type: 'start' | 'stop'): void {
  childrenOf(note, 'tie').filter((tie) => tie.getAttribute('type') === type).forEach((tie) => tie.remove());
  const notations = childrenOf(note, 'notations')[0];
  if (!notations) return;
  childrenOf(notations, 'tied').filter((tied) => tied.getAttribute('type') === type).forEach((tied) => tied.remove());
  removeIfEmpty(notations);
}

function appendText(parent: Element, name: string, value: string | number): void {
  const child = parent.ownerDocument.createElement(name);
  child.textContent = String(value);
  parent.append(child);
}

function setDuration(note: Element, duration: Duration, ticks: number): void {
  const doc = note.ownerDocument;
  childrenOf(note, 'duration')[0].textContent = String(ticks);
  childrenOf(note, 'type').forEach((type) => type.remove());
  childrenOf(note, 'dot').forEach((dot) => dot.remove());
  const after = childrenOf(note).find((child) => ['accidental', 'time-modification', 'stem', 'notehead', 'notehead-text', 'staff', 'beam', 'notations', 'lyric', 'play', 'listen'].includes(child.localName)) ?? null;
  if (duration.measure) return;
  const type = doc.createElement('type');
  type.textContent = duration.type;
  note.insertBefore(type, after);
  for (let dot = 0; dot < duration.dots; dot++) note.insertBefore(doc.createElement('dot'), after);
}

function setChordFlags(notes: Element[]): void {
  notes.forEach((note, index) => {
    const flag = childrenOf(note, 'chord')[0];
    if (index === 0) flag?.remove();
    else if (!flag) note.prepend(note.ownerDocument.createElement('chord'));
  });
}

function setAccidental(note: Element, name: string | null): void {
  const existing = childrenOf(note, 'accidental')[0];
  if (!name) {
    existing?.remove();
    return;
  }
  if (existing) {
    existing.textContent = name;
    return;
  }
  const accidental = note.ownerDocument.createElement('accidental');
  accidental.textContent = name;
  note.insertBefore(accidental, childrenOf(note).find((child) => NOTE_ORDER_AFTER_ACCIDENTAL.includes(child.localName)) ?? null);
}

/** Attributes marking an accidental as asked for, which recomputing leaves in place. */
const isCourtesy = (accidental: Element | undefined): boolean =>
  !!accidental && ['cautionary', 'editorial', 'parentheses', 'bracket'].some((name) => accidental.getAttribute(name) === 'yes');

/** AccidentalState: what each line sounds like so far in a bar. */
class AccidentalState {
  private readonly lines = new Map<number, { alter: number; tie: boolean }>();

  constructor(private readonly fifths: number) {}

  get(line: number): number {
    return this.lines.get(line)?.alter ?? keyAlter(this.fifths, STEPS[((line % 7) + 7) % 7]);
  }

  tieContext(line: number): boolean {
    return this.lines.get(line)?.tie ?? false;
  }

  set(line: number, alter: number, tie = false): void {
    this.lines.set(line, { alter, tie });
  }
}

interface Selected {
  bar: number;
  /** 480-based, like everything in the state. */
  start: number;
  voice: number;
  /** MIDI numbers of the selected notes. Null for a rest. */
  pitches: number[] | null;
}

export interface InputState {
  bar: number;
  tick: number;
  /** Across the whole score, zero-based. */
  staff: number;
  /** 1 to 4. */
  voice: number;
  duration: DurationName;
  dots: number;
  /** The next note's accidental, as an alter. */
  accidental: number | null;
  selected: Selected | null;
}

export interface VoiceLayout {
  /** -1 when the voice has nothing in the bar. */
  layerIndex: number;
  starts: number[];
  length: number;
}

type Position = Pick<InputState, 'bar' | 'tick' | 'voice' | 'selected' | 'duration' | 'dots' | 'accidental'>;

export interface InputOutcome {
  kind: 'edit' | 'move' | 'state' | 'ignored';
  message?: string;
}

interface BarSettings {
  fifths: number;
  time: TimeSignature;
  clef: Clef | null;
}

/** Works on one part of a parsed document. Bars are written back by commit(). */
class Session {
  readonly part: Element;
  readonly staffNumber: number;
  readonly multiStaff: boolean;
  readonly measures: Element[];
  /** Score divisions per 480-based tick. */
  readonly unit: number;
  private readonly timelines = new Map<number, BarTimeline>();
  private readonly dirty = new Map<number, Set<string>>();
  private homeStaves: Map<string, number> | null = null;
  private readonly settingsCache = new Map<number, BarSettings>();

  /** `factor` makes room in the divisions for a tuplet that 480 doesn't divide, like 7 or 9. */
  constructor(doc: Document, staff: number, factor = 1) {
    const location = locateStaff(doc, staff);
    if (!location) throw new InputBlocked('That staff no longer exists.');
    this.part = location.part;
    this.staffNumber = location.number;
    this.multiStaff = location.multi;
    this.measures = measuresOf(location.part);
    this.unit = rescaleDivisions(location.part, factor) / TICKS_PER_QUARTER;
  }

  /** Score divisions for a 480-based tick. Ticks inside 7- and 9-tuplets aren't whole numbers. */
  at(tick: number): number {
    return Math.round(tick * this.unit);
  }

  timeline(bar: number): BarTimeline {
    let timeline = this.timelines.get(bar);
    if (!timeline) {
      timeline = new BarTimeline(this.measures[bar]);
      this.timelines.set(bar, timeline);
    }
    return timeline;
  }

  markDirty(bar: number, voiceId: string): void {
    if (!this.dirty.has(bar)) this.dirty.set(bar, new Set());
    this.dirty.get(bar)!.add(voiceId);
  }

  /** Voices live on staves by convention, not by rule, so look at what the part does. */
  voiceId(staffNumber: number, voice: number): string {
    if (!this.homeStaves) {
      const counts = new Map<string, Map<number, number>>();
      for (const measure of this.measures) {
        for (const note of childrenOf(measure, 'note')) {
          const id = voiceOf(note);
          const onStaff = Number(childText(note, 'staff')) || 1;
          if (!counts.has(id)) counts.set(id, new Map());
          counts.get(id)!.set(onStaff, (counts.get(id)!.get(onStaff) ?? 0) + 1);
        }
      }
      this.homeStaves = new Map(
        [...counts].map(([id, staves]) => [id, [...staves].reduce((a, b) => (b[1] > a[1] ? b : a))[0]]),
      );
    }
    const base = (staffNumber - 1) * 4;
    const ids = [...this.homeStaves].filter(([, staff]) => staff === staffNumber).map(([id]) => Number(id)).sort((a, b) => a - b);
    if (ids.every((id) => id > base && id <= base + 4)) return String(base + voice);
    if (ids[voice - 1] !== undefined) return String(ids[voice - 1]);
    let candidate = base + voice;
    while (this.homeStaves.has(String(candidate))) candidate++;
    return String(candidate);
  }

  private settings(bar: number): BarSettings {
    const known = this.settingsCache.get(bar);
    if (known) return known;
    let fifths = 0;
    let time = new TimeSignature(4, 4);
    let clef: Clef | null = null;
    for (let index = 0; index <= bar; index++) {
      for (const attributes of childrenOf(this.measures[index], 'attributes')) {
        for (const key of childrenOf(attributes, 'key')) {
          const number = key.getAttribute('number');
          if (!number || Number(number) === this.staffNumber) fifths = Number(childText(key, 'fifths')) || 0;
        }
        const timeElement = childrenOf(attributes, 'time')[0];
        const beats = timeElement && childText(timeElement, 'beats');
        if (timeElement && beats) {
          const numerator = beats.split('+').reduce((sum, part) => sum + (Number(part) || 0), 0);
          const denominator = Number(childText(timeElement, 'beat-type'));
          if (numerator > 0 && denominator > 0) time = new TimeSignature(numerator, denominator);
        }
        for (const element of childrenOf(attributes, 'clef')) {
          if ((Number(element.getAttribute('number')) || 1) === this.staffNumber) clef = readClef(element);
        }
      }
    }
    const settings = { fifths, time, clef };
    this.settingsCache.set(bar, settings);
    return settings;
  }

  fifths(bar: number): number {
    return this.settings(bar).fifths;
  }

  clef(bar: number): Clef | null {
    return this.settings(bar).clef;
  }

  /** A bar with music is as long as the music. That's how pickups and short bars look in a file. */
  barInfo(bar: number): BarInfo {
    const nominal = this.settings(bar).time;
    const content = this.timeline(bar).contentLength / this.unit;
    return { ticks: content > 0 ? content : nominal.ticksPerMeasure, nominal };
  }

  ensurePitched(bar: number): void {
    const clef = this.settings(bar).clef;
    if (clef && (clef.sign === 'percussion' || clef.sign === 'TAB')) {
      throw new InputBlocked('Note input is not available yet on percussion and tablature staves.');
    }
    if (childrenOf(this.measures[bar], 'note').some((note) => (Number(childText(note, 'staff')) || 1) === this.staffNumber && childrenOf(note, 'unpitched').length > 0)) {
      throw new InputBlocked('Note input is not available yet on percussion and tablature staves.');
    }
  }

  /** Measure::findAccidental: the alter a line has just before a tick. */
  accidentalState(bar: number, tick: number): AccidentalState {
    const state = new AccidentalState(this.fifths(bar));
    for (const event of this.staffEvents(bar)) {
      if (event.start >= this.at(tick)) break;
      for (const note of [...event.graces, ...event.notes]) {
        const pitch = pitchOf(note);
        if (!pitch || (hasTie(note, 'stop') && childrenOf(note, 'accidental').length === 0)) continue;
        state.set(lineOf(pitch), pitch.alter);
      }
    }
    return state;
  }

  private staffEvents(bar: number): BarEvent[] {
    return this.timeline(bar)
      .events.filter((event) => (Number(childText(event.notes[0], 'staff')) || 1) === this.staffNumber)
      .sort((a, b) => a.start - b.start || Number(a.voice) - Number(b.voice));
  }

  /** Note::updateAccidental over a whole bar of one staff. */
  private recomputeAccidentals(bar: number): void {
    const state = new AccidentalState(this.fifths(bar));
    for (const event of this.staffEvents(bar)) {
      for (const group of [event.graces, event.notes]) {
        for (const note of group) {
          const pitch = pitchOf(note);
          if (!pitch || !Number.isInteger(pitch.alter)) continue;
          const accidental = childrenOf(note, 'accidental')[0];
          const line = lineOf(pitch);
          const tiedBack = hasTie(note, 'stop');
          const name = ACCIDENTAL_NAMES[String(pitch.alter)] ?? null;
          let wanted = false;
          if (pitch.alter !== state.get(line) || state.tieContext(line)) {
            state.set(line, pitch.alter, tiedBack && !isCourtesy(accidental));
            wanted = !tiedBack;
          } else if (group.some((other) => other !== note && pitchOf(other) && lineOf(pitchOf(other)!) === line && pitchOf(other)!.alter !== pitch.alter)) {
            wanted = true;
          }
          if (wanted || isCourtesy(accidental)) setAccidental(note, name);
          else setAccidental(note, null);
        }
      }
    }
  }

  commit(): void {
    for (const [bar, voices] of this.dirty) {
      const timeline = this.timeline(bar);
      this.recomputeAccidentals(bar);
      for (const voiceId of voices) {
        const inFirstVoice = this.voiceId(this.staffNumber, 1) === voiceId;
        applyBeams(timeline.eventsIn(voiceId), this.barInfo(bar), this.unit, inFirstVoice);
        writeTuplets(timeline.eventsIn(voiceId));
      }
      timeline.write();
    }
  }
}

interface Clef {
  sign: string;
  line: number;
  octave: number;
}

const DEFAULT_CLEF_LINES: Record<string, number> = { G: 2, F: 4, C: 3 };

function readClef(element: Element): Clef {
  const sign = childText(element, 'sign') ?? 'G';
  return {
    sign,
    line: Number(childText(element, 'line')) || DEFAULT_CLEF_LINES[sign] || 3,
    octave: Number(childText(element, 'clef-octave-change')) || 0,
  };
}

const sameClef = (a: Clef, b: Clef): boolean => a.sign === b.sign && a.line === b.line && a.octave === b.octave;

/** The diatonic position of the staff's middle line. */
function middleLine(clef: Clef): number {
  const anchors: Record<string, number> = { G: 4 * 7 + 4, F: 3 * 7 + 3, C: 4 * 7 };
  return (anchors[clef.sign] ?? anchors.G) + (3 - clef.line) * 2 + clef.octave * 7;
}

/** line2pitch(4, clef, Key::C): the note on the middle line. */
function middleLinePitch(clef: Clef): number {
  const line = middleLine(clef);
  const octave = Math.floor(line / 7);
  return (octave + 1) * 12 + SEMITONES[line - octave * 7];
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/** Gives a part one `divisions` that holds every value input can write, and scales durations to it. */
function rescaleDivisions(part: Element, factor = 1): number {
  const measures = measuresOf(part);
  const found = measures.flatMap((measure) => childrenOf(measure, 'attributes').flatMap((attributes) => childrenOf(attributes, 'divisions')));
  const values = found.map((element) => Number(element.textContent) || 1);
  const target = values.reduce((all, value) => (all * value) / gcd(all, value), TICKS_PER_QUARTER * factor);
  if (found.length > 0 && values.every((value) => value === target)) return target;

  let current = values[0] ?? 1;
  for (const measure of measures) {
    for (const child of childrenOf(measure)) {
      if (child.localName === 'attributes') {
        const divisions = childrenOf(child, 'divisions')[0];
        if (divisions) {
          current = Number(divisions.textContent) || 1;
          divisions.textContent = String(target);
        }
      } else {
        for (const timed of childrenOf(child).filter((inner) => inner.localName === 'duration' || inner.localName === 'offset')) {
          timed.textContent = String(((Number(timed.textContent) || 0) * target) / current);
        }
      }
    }
  }
  if (found.length === 0) {
    const first = measures[0];
    if (first) {
      const attributes = childrenOf(first, 'attributes')[0] ?? first.ownerDocument.createElement('attributes');
      if (!attributes.parentNode) first.prepend(attributes);
      const divisions = first.ownerDocument.createElement('divisions');
      divisions.textContent = String(target);
      attributes.prepend(divisions);
    }
  }
  return target;
}

/** Creates a note element. A chord member copies staff and voice placement from the chord's head. */
function makeNote(session: Session, voiceId: string, written: { pitch: Pitch; forced: boolean } | null, chordHead?: Element, measureRest = false): Element {
  const doc = session.part.ownerDocument;
  const note = doc.createElement('note');
  if (written) {
    const pitch = doc.createElement('pitch');
    note.append(pitch);
    setPitch(note, written.pitch);
  } else {
    const rest = doc.createElement('rest');
    if (measureRest) rest.setAttribute('measure', 'yes');
    note.append(rest);
  }
  appendText(note, 'duration', chordHead ? childText(chordHead, 'duration') ?? '0' : 0);
  appendText(note, 'voice', voiceId);
  if (chordHead) {
    const type = childText(chordHead, 'type');
    if (type) appendText(note, 'type', type);
    childrenOf(chordHead, 'dot').forEach(() => note.append(doc.createElement('dot')));
  }
  if (written?.forced) {
    const accidental = doc.createElement('accidental');
    accidental.setAttribute('cautionary', 'yes');
    accidental.textContent = ACCIDENTAL_NAMES[String(written.pitch.alter)] ?? 'natural';
    note.append(accidental);
  }
  if (session.multiStaff) appendText(note, 'staff', session.staffNumber);
  return note;
}

/** Clears ties and paired marks that would be left pointing at a note being removed. */
function detach(session: Session, bar: number, event: BarEvent): void {
  for (const note of event.notes) {
    const pitch = pitchOf(note);
    if (pitch && hasTie(note, 'stop')) {
      const partner = tiePartner(session, bar, event, pitch, -1);
      if (partner) {
        removeTie(partner.note, 'start');
        session.markDirty(partner.bar, event.voice);
      }
    }
    if (pitch && hasTie(note, 'start')) {
      const partner = tiePartner(session, bar, event, pitch, 1);
      if (partner) {
        removeTie(partner.note, 'stop');
        session.markDirty(partner.bar, event.voice);
      }
    }
    for (const notations of childrenOf(note, 'notations')) {
      for (const name of PAIRED_NOTATIONS) {
        childrenOf(notations, name).forEach((mark) => removePartner(session.part, mark));
      }
    }
  }
}

function tiePartner(session: Session, bar: number, event: BarEvent, pitch: Pitch, direction: 1 | -1): { bar: number; note: Element; event: BarEvent } | null {
  const inBar = session.timeline(bar).eventsIn(event.voice);
  const position = inBar.indexOf(event);
  let neighbour: BarEvent | undefined = inBar[position + direction];
  let neighbourBar = bar;
  if (!neighbour) {
    neighbourBar = bar + direction;
    if (neighbourBar < 0 || neighbourBar >= session.measures.length) return null;
    const other = session.timeline(neighbourBar).eventsIn(event.voice);
    neighbour = direction === 1 ? other[0] : other.at(-1);
  }
  if (!neighbour) return null;
  const note = neighbour.notes.find((candidate) => {
    const other = pitchOf(candidate);
    return other && samePitch(other, pitch) && hasTie(candidate, direction === 1 ? 'stop' : 'start');
  });
  return note ? { bar: neighbourBar, note, event: neighbour } : null;
}

function removeEvent(session: Session, bar: number, event: BarEvent): void {
  detach(session, bar, event);
  const timeline = session.timeline(bar);
  timeline.events = timeline.events.filter((other) => other !== event);
}

export class NoteInput {
  active = false;
  state: InputState = { bar: 0, tick: 0, staff: 0, voice: 1, duration: 'quarter', dots: 0, accidental: null, selected: null };
  /** The input state at each version of the score, for undo and redo, as UndoMacro keeps it. */
  private readonly positions = new Map<string, Position>();

  constructor(private readonly document: ScoreDocument) {}

  start(bar: number, staff: number): void {
    this.active = true;
    Object.assign(this.state, { bar, tick: 0, staff, voice: 1, accidental: null, selected: null });
    try {
      const session = this.reader();
      const voiceId = session.voiceId(session.staffNumber, 1);
      const event = session.timeline(bar).eventsIn(voiceId).find((candidate) => candidate.start === 0);
      this.state.selected = event ? this.selectedFor(event, bar, 1, session.unit) : null;
    } catch {
      this.state.selected = null;
    }
  }

  stop(): void {
    this.active = false;
    this.state.accidental = null;
  }

  /**
   * How a bar's current voice is laid out, for drawing and clicking: which of the staff's
   * voices it is, counting only those with something in this bar, and when its events start.
   */
  voiceLayout(bar: number): VoiceLayout | null {
    try {
      const session = this.reader();
      const timeline = session.timeline(bar);
      const voiceId = this.targetVoice(session);
      const onStaff = timeline.events.filter((event) => (Number(childText(event.notes[0], 'staff')) || 1) === session.staffNumber);
      const voices = [...new Set(onStaff.map((event) => Number(event.voice)))].sort((a, b) => a - b);
      return {
        layerIndex: voices.indexOf(Number(voiceId)),
        starts: timeline.eventsIn(voiceId).map((event) => event.start / session.unit),
        length: session.barInfo(bar).ticks,
      };
    } catch {
      return null;
    }
  }

  /**
   * A click in note input: Score::putNote. A chord of the same length gets the note added,
   * or removed if it already has that pitch. Anything else is replaced.
   */
  placeAt(bar: number, tick: number, stepsFromTopLine: number): InputOutcome {
    return this.edit((session) => {
      const { state } = this;
      state.bar = bar;
      state.tick = tick;
      session.ensurePitched(bar);
      const voiceId = this.targetVoice(session);
      const line = middleLine(session.clef(bar) ?? { sign: 'G', line: 2, octave: 0 }) + 4 - stepsFromTopLine;
      const written = this.pitchOnLine(session, bar, tick, line);
      const event = session.timeline(bar).eventsIn(voiceId).find((candidate) => candidate.start === session.at(tick));
      checkRange(written.pitch);

      if (event && !event.tuplet?.foreign && !isRestEvent(event) && nominalLength(event.duration / session.unit, event.tuplet) === this.currentLength()) {
        const existing = event.notes.find((note) => {
          const pitch = pitchOf(note);
          return pitch && samePitch(pitch, written.pitch);
        });
        if (existing) {
          if (event.notes.length === 1) throw new InputBlocked('');
          event.notes = event.notes.filter((note) => note !== existing);
          setChordFlags(event.notes);
          session.markDirty(bar, voiceId);
          state.accidental = null;
          return;
        }
        const note = makeNote(session, voiceId, written, event.notes[0]);
        event.notes = [...event.notes, note].sort((a, b) => midiOf(pitchOf(a)!) - midiOf(pitchOf(b)!));
        setChordFlags(event.notes);
        session.markDirty(bar, voiceId);
        state.selected = { bar, start: tick, voice: state.voice, pitches: [midiOf(written.pitch)] };
        state.accidental = null;
        return;
      }

      const placed = this.setNoteRest(session, voiceId, bar, session.at(tick), this.currentLength(), [written]);
      state.selected = { bar: placed.bar, start: placed.start / session.unit, voice: state.voice, pitches: [midiOf(written.pitch)] };
      state.accidental = null;
      this.advanceFrom(session, placed.bar, placed.start, voiceId);
    });
  }

  private reader(): Session {
    return new Session(new DOMParser().parseFromString(this.document.xml, 'application/xml'), this.state.staff);
  }

  private selectedFor(event: BarEvent, bar: number, voice: number, unit: number): Selected {
    const pitches = event.notes.map(pitchOf).filter((pitch): pitch is Pitch => pitch !== null).map(midiOf);
    return {
      bar,
      start: event.start / unit,
      voice,
      pitches: isRestEvent(event) ? null : pitches.length ? [Math.max(...pitches)] : null,
    };
  }

  /** Shown after an edit that went through, like the original's message boxes during a command. */
  private notice: string | undefined;

  /** Runs an edit as one undo step. A refusal leaves the score as it was. */
  private edit(change: (session: Session) => void, factor = 1): InputOutcome {
    const before = this.document.xml;
    const position = this.position();
    let message: string | undefined;
    this.notice = undefined;
    const changed = this.document.edit((doc) => {
      try {
        const session = new Session(doc, this.state.staff, factor);
        change(session);
        session.commit();
        return true;
      } catch (error) {
        if (!(error instanceof InputBlocked)) throw error;
        message = error.message;
        return false;
      }
    });
    if (!changed) {
      Object.assign(this.state, position);
      return { kind: 'ignored', message };
    }
    this.positions.set(before, position);
    this.positions.set(this.document.xml, this.position());
    return { kind: 'edit', message: this.notice };
  }

  private position(): Position {
    const { bar, tick, voice, selected, duration, dots, accidental } = this.state;
    return { bar, tick, voice, selected, duration, dots, accidental };
  }

  /** Puts the cursor back after the document's undo or redo. */
  syncWithDocument(): void {
    const position = this.positions.get(this.document.xml);
    if (position) Object.assign(this.state, position);
  }

  key(token: string): InputOutcome {
    const { state } = this;
    if (/^[1-7]$/.test(token)) {
      state.duration = DURATION_KEYS[Number(token) - 1];
      state.dots = 0;
      return { kind: 'state' };
    }
    if (token === '.') {
      state.dots = state.dots ? 0 : 1;
      return { kind: 'state' };
    }
    if (token === 'num+' || token === 'num-' || token === 'nat') {
      const alter = token === 'num+' ? 1 : token === 'num-' ? -1 : 0;
      state.accidental = state.accidental === alter ? null : alter;
      return { kind: 'state' };
    }
    if (token === '0') return this.edit((session) => this.enterRest(session));
    const note = /^(shift\+)?([a-h])$/.exec(token);
    if (note) {
      const index = note[2] === 'h' ? 6 : STEPS.indexOf(note[2].toUpperCase());
      return this.edit((session) => this.enterNote(session, index, !!note[1]));
    }
    if (token === 't') return this.edit((session) => this.addTieToSelection(session));
    const tuplet = /^ctrl\+([2-9])$/.exec(token);
    if (tuplet) return this.edit((session) => this.addTuplet(session, Number(tuplet[1])), Number(tuplet[1]));
    if (token === 'up' || token === 'down') return this.editSelectedPitches(token === 'up', 'chromatic');
    if (token === 'ctrl+up' || token === 'ctrl+down') return this.editSelectedPitches(token === 'ctrl+up', 'octave');
    if (token === 'left' || token === 'right') return this.move(token === 'right');
    const voice = /^ctrl\+alt\+([1-4])$/.exec(token);
    if (voice) {
      state.voice = Number(voice[1]);
      return { kind: 'move' };
    }
    return { kind: 'ignored' };
  }

  private editSelectedPitches(up: boolean, mode: 'chromatic' | 'octave'): InputOutcome {
    if (!this.state.selected?.pitches) return { kind: 'ignored' };
    return this.edit((session) => this.upDown(session, up, mode));
  }

  private targetVoice(session: Session): string {
    return session.voiceId(session.staffNumber, this.state.voice);
  }

  // Moving

  private move(forward: boolean): InputOutcome {
    let session: Session;
    try {
      session = this.reader();
    } catch (error) {
      if (error instanceof InputBlocked) return { kind: 'ignored', message: error.message };
      throw error;
    }
    const voiceId = this.targetVoice(session);
    const { bar, tick } = this.state;
    const here = session.at(tick);
    let found: { bar: number; event: BarEvent } | null = null;
    if (forward) {
      for (let index = bar; index < session.measures.length && !found; index++) {
        const event = session.timeline(index).eventsIn(voiceId).find((candidate) => index > bar || candidate.start > here);
        if (event) found = { bar: index, event };
      }
    } else {
      for (let index = bar; index >= 0 && !found; index--) {
        const event = session.timeline(index).eventsIn(voiceId).filter((candidate) => index < bar || candidate.start < here).at(-1);
        if (event) found = { bar: index, event };
      }
    }
    if (!found) return { kind: 'ignored' };
    this.state.bar = found.bar;
    this.state.tick = found.event.start / session.unit;
    this.state.selected = this.selectedFor(found.event, found.bar, this.state.voice, session.unit);
    return { kind: 'move' };
  }

  /** InputState::nextInputPos: the voice's next event in the bar, or the next bar. */
  private advanceFrom(session: Session, bar: number, start: number, voiceId: string): void {
    const next = session.timeline(bar).eventsIn(voiceId).find((event) => event.start > start);
    if (next) {
      this.state.bar = bar;
      this.state.tick = next.start / session.unit;
    } else if (bar + 1 < session.measures.length) {
      this.state.bar = bar + 1;
      this.state.tick = 0;
    } else {
      this.state.bar = bar;
      this.state.tick = start / session.unit;
    }
  }

  // Entering

  private currentLength(): number {
    return durationTicks({ type: this.state.duration, dots: this.state.dots });
  }

  private enterRest(session: Session): void {
    const placed = this.setNoteRest(session, this.targetVoice(session), this.state.bar, session.at(this.state.tick), this.currentLength(), null);
    this.state.selected = { bar: placed.bar, start: placed.start / session.unit, voice: this.state.voice, pitches: null };
    this.advanceFrom(session, placed.bar, placed.start, this.targetVoice(session));
  }

  private enterNote(session: Session, index: number, add: boolean): void {
    const { state } = this;
    const voiceId = this.targetVoice(session);

    if (add && state.selected?.pitches) {
      const { bar, start, voice } = state.selected;
      const chordVoice = session.voiceId(session.staffNumber, voice);
      const event = session.timeline(bar).eventsIn(chordVoice).find((candidate) => candidate.start === session.at(start));
      if (event && !isRestEvent(event)) {
        this.addToChord(session, event, bar, index);
        return;
      }
    }

    session.ensurePitched(state.bar);
    const octave = this.closestOctave(session, voiceId, index);
    const line = (octave - 1) * 7 + index;
    const tick = session.at(state.tick);
    const written = this.pitchOnLine(session, state.bar, state.tick, line);
    checkRange(written.pitch);
    const placed = this.setNoteRest(session, voiceId, state.bar, tick, this.currentLength(), [written]);
    state.selected = { bar: placed.bar, start: placed.start / session.unit, voice: state.voice, pitches: [midiOf(written.pitch)] };
    state.accidental = null;
    this.advanceFrom(session, placed.bar, placed.start, voiceId);
  }

  /** noteValForPosition: the accidental asked for, or whatever the line has at this point in the bar. */
  private pitchOnLine(session: Session, bar: number, tick: number, line: number): { pitch: Pitch; forced: boolean } {
    const octave = Math.floor(line / 7);
    const step = STEPS[line - octave * 7];
    const fromBar = session.accidentalState(bar, tick).get(line);
    const asked = this.state.accidental;
    const alter = asked ?? fromBar;
    return { pitch: { step, alter, octave }, forced: asked !== null && asked === fromBar };
  }

  /** Score::resolveNoteInputParams, adding above the chord's top note. */
  private addToChord(session: Session, event: BarEvent, bar: number, index: number): void {
    session.ensurePitched(bar);
    const pitches = event.notes.map(pitchOf).filter((pitch): pitch is Pitch => pitch !== null);
    const top = pitches.reduce((a, b) => (midiOf(b) > midiOf(a) ? b : a));
    const octave = top.octave + (index <= STEPS.indexOf(top.step) ? 1 : 0);
    const written = this.pitchOnLine(session, bar, event.start / session.unit, octave * 7 + index);
    checkRange(written.pitch);

    const note = makeNote(session, event.voice, written, event.notes[0]);
    const ordered = [...event.notes, note].sort((a, b) => midiOf(pitchOf(a)!) - midiOf(pitchOf(b)!));
    setChordFlags(ordered);
    event.notes = ordered;
    session.markDirty(bar, event.voice);
    this.state.selected = { bar, start: event.start / session.unit, voice: this.state.selected!.voice, pitches: [midiOf(written.pitch)] };
    this.state.accidental = null;
  }

  /** The start of Score::resolveNoteInputParams: the octave closest to what came before. */
  private closestOctave(session: Session, voiceId: string, index: number): number {
    const current = this.referencePitch(session, voiceId);
    let octave = Math.floor(current / 12);
    const delta = octave * 12 + SEMITONES[index] - current;
    if (delta > 6) octave--;
    else if (delta < -6) octave++;
    return octave;
  }

  /** Walks back through the voice and the staff's clefs. Accidentals are ignored. */
  private referencePitch(session: Session, voiceId: string): number {
    const { bar, tick } = this.state;
    const changes: { bar: number; tick: number; clef: Clef }[] = [];
    let last: Clef | null = null;
    for (let index = 0; index <= bar; index++) {
      for (const { tick: at, element } of session.timeline(index).attributes()) {
        for (const clefElement of childrenOf(element, 'clef')) {
          if ((Number(clefElement.getAttribute('number')) || 1) !== session.staffNumber) continue;
          const clef = readClef(clefElement);
          if (!last || !sameClef(last, clef) || (index === 0 && at === 0)) changes.push({ bar: index, tick: at, clef });
          last = clef;
        }
      }
    }

    const here = session.at(tick);
    for (let index = bar; index >= 0; index--) {
      const chords = session
        .timeline(index)
        .eventsIn(voiceId)
        .filter((event) => (index < bar || event.start < here) && !isRestEvent(event) && event.notes.some((note) => pitchOf(note)));
      const chord = chords.at(-1);
      const clefs = changes.filter((change) => change.bar === index && (index < bar || change.tick <= here));
      const clefChange = clefs.at(-1);
      // At the same tick the clef comes first, so walking back the chord is met first.
      if (clefChange && (!chord || clefChange.tick > chord.start)) return middleLinePitch(clefChange.clef);
      if (chord) {
        const lowest = chord.notes.map(pitchOf).filter((pitch): pitch is Pitch => pitch !== null).reduce((a, b) => (midiOf(b) < midiOf(a) ? b : a));
        return midiOf(lowest) - lowest.alter;
      }
    }
    return 60;
  }

  // Score::setNoteRest and Score::makeGap

  private addEvent(timeline: BarTimeline, start: number, duration: number, voice: string, notes: Element[], graces: Element[] = [], tuplet: Tuplet | null = null): BarEvent {
    const event: BarEvent = { start, duration, voice, notes, graces, trailing: [], tuplet };
    timeline.events.push(event);
    return event;
  }

  private addRests(session: Session, bar: number, voiceId: string, from: number, to: number): void {
    if (to <= from) return;
    const timeline = session.timeline(bar);
    const info = session.barInfo(bar);
    let start = from;
    for (const duration of toRhythmicDurationList((to - from) / session.unit, true, from / session.unit, info, 0)) {
      const ticks = (duration.measure ? info.ticks : durationTicks(duration)) * session.unit;
      const note = makeNote(session, voiceId, null, undefined, duration.measure);
      setDuration(note, duration, ticks);
      this.addEvent(timeline, start, ticks, voiceId, [note]);
      start += ticks;
    }
  }

  /** Score::expandVoice. An empty later voice keeps its leading time as a hidden gap. */
  private expandVoice(session: Session, bar: number, voiceId: string, tick: number): void {
    const timeline = session.timeline(bar);
    const events = timeline.eventsIn(voiceId);
    if (events.some((event) => event.start === tick)) return;
    const previous = events.filter((event) => event.start < tick).at(-1);
    if (previous && eventEnd(previous) > tick) return;

    const isFirstVoice = session.voiceId(session.staffNumber, 1) === voiceId;
    const length = session.barInfo(bar).ticks * session.unit;
    if (events.length === 0 && tick === 0) {
      this.addRests(session, bar, voiceId, 0, length);
      return;
    }
    if (previous) this.addRests(session, bar, voiceId, eventEnd(previous), tick);
    else if (isFirstVoice) this.addRests(session, bar, voiceId, 0, tick);
    else if (events.length > 0) return; // Inside a gap before the voice's first event.

    const next = events.find((event) => event.start > tick);
    this.addRests(session, bar, voiceId, tick, next ? next.start : length);
  }

  /** The original's addClone: a same-pitch note with no ties, or a rest, for each value from `tick`. */
  private addClones(session: Session, bar: number, event: BarEvent, tick: number, durations: Duration[], tuplet: Tuplet | null): void {
    const timeline = session.timeline(bar);
    const info = session.barInfo(bar);
    let start = tick;
    for (const duration of durations) {
      const ticks = duration.measure ? info.ticks * session.unit : session.at(actualLength(durationTicks(duration), tuplet));
      if (isRestEvent(event)) {
        const note = makeNote(session, event.voice, null, undefined, duration.measure);
        setDuration(note, duration, ticks);
        if (session.multiStaff) carryStaff(event.notes[0], note);
        this.addEvent(timeline, start, ticks, event.voice, [note], [], tuplet);
      } else {
        const notes = event.notes.map((note) => {
          const clone = note.cloneNode(true) as Element;
          clone.removeAttribute('default-x');
          clone.removeAttribute('default-y');
          removeTie(clone, 'start');
          removeTie(clone, 'stop');
          childrenOf(clone, 'stem').forEach((stem) => stem.remove());
          childrenOf(clone, 'beam').forEach((beam) => beam.remove());
          for (const notations of childrenOf(clone, 'notations')) {
            for (const name of PAIRED_NOTATIONS) childrenOf(notations, name).forEach((mark) => mark.remove());
            removeIfEmpty(notations);
          }
          setDuration(clone, duration, ticks);
          return clone;
        });
        this.addEvent(timeline, start, ticks, event.voice, notes, [], tuplet);
      }
      start += ticks;
    }
  }

  /** What's left of an overwritten value, split by the bar's beats. */
  private cloneRemainder(session: Session, bar: number, event: BarEvent, tick: number, length: number): void {
    const durations = toRhythmicDurationList(length / session.unit, true, tick / session.unit, session.barInfo(bar), 0);
    this.addClones(session, bar, event, tick, durations, null);
  }

  /** The tuplet of the event that starts at a tick, if any. Input can't change tuplets it didn't make sense of. */
  private tupletAt(session: Session, bar: number, voiceId: string, tick: number): Tuplet | null {
    const tuplet = session.timeline(bar).eventsIn(voiceId).find((event) => event.start === tick)?.tuplet ?? null;
    if (tuplet?.foreign) throw new InputBlocked('Note input can\'t change this tuplet yet.');
    return tuplet;
  }

  /**
   * Score::makeGap. Lengths are written values at the level of `tuplet` (480 ticks), so inside a
   * tuplet they aren't what plays. The gap stops at the barline, or at the end of the tuplet.
   * A tuplet met from outside goes as a whole. Returns how much room was made.
   */
  private makeGap(session: Session, bar: number, voiceId: string, tick: number, wanted: number, tuplet: Tuplet | null): number {
    const local = (divisions: number): number => nominalLength(divisions / session.unit, tuplet);
    const events = session.timeline(bar).eventsIn(voiceId).filter((event) => event.start >= tick);
    let remaining = wanted;
    let accumulated = 0;
    let nextTick = tick;

    for (const event of events) {
      if (event.start < nextTick) continue; // Went with its tuplet.
      if (event.start > nextTick) {
        const gap = Math.min(local(event.start - nextTick), remaining);
        accumulated += gap;
        remaining -= gap;
        if (remaining <= 0) return accumulated;
      }
      if (tuplet && event.tuplet !== tuplet) return accumulated;

      if (event.tuplet && event.tuplet !== tuplet) {
        if (event.tuplet.foreign) throw new InputBlocked('Note input can\'t overwrite this tuplet yet.');
        const members = session.timeline(bar).eventsIn(voiceId).filter((other) => other.tuplet === event.tuplet);
        const end = eventEnd(members.at(-1)!);
        members.forEach((member) => removeEvent(session, bar, member));
        const length = local(end - event.start);
        nextTick = end;
        if (remaining < length) {
          // Rests, not clones, so the tuplet isn't made again.
          this.addRests(session, bar, voiceId, event.start + session.at(remaining), end);
          return wanted;
        }
        accumulated += length;
        remaining -= length;
        if (remaining <= 0) return accumulated;
        continue;
      }

      const length = local(event.duration);
      nextTick = eventEnd(event);
      removeEvent(session, bar, event);
      if (remaining < length) {
        if (tuplet) {
          const durations = toDurationList(length - remaining, false).reverse();
          this.addClones(session, bar, event, event.start + session.at(actualLength(remaining, tuplet)), durations, tuplet);
        } else {
          this.cloneRemainder(session, bar, event, event.start + session.at(remaining), event.duration - session.at(remaining));
        }
        return wanted;
      }
      accumulated += length;
      remaining -= length;
      if (remaining <= 0) return accumulated;
    }

    if (tuplet) return accumulated;
    const length = session.barInfo(bar).ticks * session.unit;
    return accumulated + Math.min(Math.max(0, local(length - nextTick)), remaining);
  }

  /** Score::handleOverlappingChordRest: the cursor is inside a note of this voice. */
  private cutOverlap(session: Session, bar: number, voiceId: string, tick: number): void {
    const previous = session.timeline(bar).eventsIn(voiceId).filter((event) => event.start < tick).at(-1);
    if (!previous || eventEnd(previous) <= tick) return;
    if (previous.tuplet) throw new InputBlocked('Note input can\'t go inside a tuplet yet.');

    const end = eventEnd(previous);
    const timeline = session.timeline(bar);
    for (const note of previous.notes) {
      const pitch = pitchOf(note);
      if (pitch && hasTie(note, 'start')) {
        const partner = tiePartner(session, bar, previous, pitch, 1);
        if (partner) {
          removeTie(partner.note, 'stop');
          session.markDirty(partner.bar, voiceId);
        }
        removeTie(note, 'start');
      }
    }
    timeline.events = timeline.events.filter((event) => event !== previous);

    let start = previous.start;
    let earlier: Element[] | null = null;
    for (const duration of toDurationList((tick - previous.start) / session.unit, true)) {
      const ticks = durationTicks(duration) * session.unit;
      const notes = previous.notes.map((note) => {
        const copy = earlier ? (note.cloneNode(true) as Element) : note;
        if (earlier) removeTie(copy, 'stop');
        setDuration(copy, duration, ticks);
        return copy;
      });
      if (earlier && !isRestEvent(previous)) {
        earlier.forEach((note) => addTie(note, 'start'));
        notes.forEach((note) => addTie(note, 'stop'));
      }
      this.addEvent(timeline, start, ticks, voiceId, notes, earlier ? [] : previous.graces);
      earlier = notes;
      start += ticks;
    }
    this.addRests(session, bar, voiceId, tick, end);
  }

  /**
   * Score::setNoteRest: places a note, or a rest if there are no pitches. `length` is a written
   * value at the level of the tuplet at the start, if there is one. What doesn't fit, in the
   * tuplet or the bar, goes on after it, tied.
   */
  private setNoteRest(session: Session, voiceId: string, startBar: number, startTick: number, length: number, pitches: { pitch: Pitch; forced: boolean }[] | null): { bar: number; start: number; first: BarEvent | null } {
    let bar = startBar;
    let tick = startTick;
    let remaining = length;
    let previous: Element[] | null = null;
    let first: BarEvent | null = null;
    let lastPlaced = { bar: startBar, start: startTick };
    let tuplet = this.tupletAt(session, bar, voiceId, tick);

    for (;;) {
      session.markDirty(bar, voiceId);
      session.ensurePitched(bar);
      this.cutOverlap(session, bar, voiceId, tick);
      this.expandVoice(session, bar, voiceId, tick);
      const timeline = session.timeline(bar);

      const target = timeline.eventsIn(voiceId).find((event) => event.start === tick);
      const graces = pitches && target && !isRestEvent(target) ? target.graces : [];
      const room = this.makeGap(session, bar, voiceId, tick, remaining, tuplet);
      if (room <= 0) break;

      for (const [index, duration] of toDurationList(room, true).entries()) {
        const ticks = session.at(actualLength(durationTicks(duration), tuplet));
        let notes: Element[];
        if (pitches) {
          notes = pitches.map((written) => {
            const note = makeNote(session, voiceId, written);
            setDuration(note, duration, ticks);
            return note;
          });
          setChordFlags(notes);
          if (previous) {
            previous.forEach((note) => addTie(note, 'start'));
            notes.forEach((note) => addTie(note, 'stop'));
          }
          previous = notes;
        } else {
          const note = makeNote(session, voiceId, null);
          setDuration(note, duration, ticks);
          notes = [note];
        }
        // The original leaves a second value of a split out of the tuplet; it stays in here so nothing overlaps.
        const event = this.addEvent(timeline, tick, ticks, voiceId, notes, index === 0 ? graces : [], tuplet);
        first ??= event;
        lastPlaced = { bar, start: tick };
        tick += ticks;
      }

      remaining -= room;
      if (remaining <= 0) break;
      if (tick >= session.barInfo(bar).ticks * session.unit) {
        if (bar + 1 >= session.measures.length) break; // The end of the score.
        bar++;
        tick = 0;
      }
      tuplet = this.tupletAt(session, bar, voiceId, tick);
    }
    return { ...lastPlaced, first };
  }

  // NotationNoteInput::addTuplet

  /**
   * Ctrl+2 to Ctrl+9: the value at the cursor becomes the input duration (Score::changeCRlen),
   * then a tuplet of `count` (Score::addTuplet). The cursor goes to its first rest, and the
   * input duration becomes the tuplet's unit.
   */
  private addTuplet(session: Session, count: number): void {
    const { state } = this;
    const voiceId = this.targetVoice(session);
    const bar = state.bar;
    const tick = session.at(state.tick);
    session.ensurePitched(bar);
    this.expandVoice(session, bar, voiceId, tick);
    let event = session.timeline(bar).eventsIn(voiceId).find((candidate) => candidate.start === tick);
    if (!event) throw new InputBlocked('');
    if (event.tuplet) throw new InputBlocked('Tuplets inside tuplets are not available yet.');
    session.markDirty(bar, voiceId);

    const wanted = this.currentLength();
    const length = event.duration / session.unit;
    const pitches = isRestEvent(event) ? null : event.notes.map(pitchOf).filter((pitch): pitch is Pitch => pitch !== null);
    if (length > wanted) {
      const end = eventEnd(event);
      event.duration = session.at(wanted);
      for (const note of event.notes) {
        childrenOf(note, 'rest')[0]?.removeAttribute('measure');
        setDuration(note, { type: state.duration, dots: state.dots }, event.duration);
      }
      this.addRests(session, bar, voiceId, eventEnd(event), end);
    } else if (length < wanted) {
      const placed = this.setNoteRest(session, voiceId, bar, tick, wanted, pitches && pitches.map((pitch) => ({ pitch, forced: false })));
      event = placed.first ?? event;
    }

    // Score::addTuplet, with the denominator worked out from the length (autoBaseLen).
    const total = event.duration / session.unit;
    const normal = tupletDenominator(count, total);
    const base = asSingleDuration(total / normal);
    if (!base) {
      this.notice = `Cannot create tuplet with ratio ${count}/${normal} for duration ${wholeFraction(total)}`;
      return;
    }
    const tuplet: Tuplet = { actual: count, normal, base, showNumber: null, foreign: false };

    // Score::cmdCreateTuplet: a fresh chord with the same pitches, then rests.
    const timeline = session.timeline(bar);
    detach(session, bar, event);
    const replaced = event;
    timeline.events = timeline.events.filter((other) => other !== replaced);
    const step = actualLength(durationTicks(base), tuplet);
    const members: BarEvent[] = [];
    for (let index = 0; index < count; index++) {
      const start = replaced.start + session.at(index * step);
      const end = replaced.start + session.at((index + 1) * step);
      const notes =
        index === 0 && pitches?.length
          ? pitches.map((pitch) => makeNote(session, voiceId, { pitch, forced: false }))
          : [makeNote(session, voiceId, null)];
      notes.forEach((note) => setDuration(note, base, end - start));
      setChordFlags(notes);
      members.push(this.addEvent(timeline, start, end - start, voiceId, notes, [], tuplet));
    }

    const selected = isRestEvent(members[0]) ? members[0] : members[1];
    state.tick = selected.start / session.unit;
    state.selected = this.selectedFor(selected, bar, state.voice, session.unit);
    state.duration = base.type;
    state.dots = base.dots;
  }

  // Score::cmdAddTie

  private addTieToSelection(session: Session): void {
    const { selected } = this.state;
    if (!selected?.pitches) throw new InputBlocked('');
    const voiceId = session.voiceId(session.staffNumber, selected.voice);
    const startTick = session.at(selected.start);
    const source = session.timeline(selected.bar).eventsIn(voiceId).find((event) => event.start === startTick);
    if (!source || isRestEvent(source)) throw new InputBlocked('');

    // Selecting a note's chord: every note in it is tied.
    for (const note of source.notes) {
      const pitch = pitchOf(note);
      if (pitch && hasTie(note, 'start')) {
        const partner = tiePartner(session, selected.bar, source, pitch, 1);
        if (partner) {
          removeTie(partner.note, 'stop');
          session.markDirty(partner.bar, voiceId);
        }
        removeTie(note, 'start');
      }
    }

    this.advanceFrom(session, selected.bar, startTick, voiceId);
    if (this.state.bar === selected.bar && this.state.tick === selected.start) throw new InputBlocked(''); // End of the score.

    const written = source.notes.map(pitchOf).filter((pitch): pitch is Pitch => pitch !== null).map((pitch) => ({ pitch, forced: false }));
    const placed = this.setNoteRest(session, voiceId, this.state.bar, session.at(this.state.tick), this.currentLength(), written);
    if (placed.first) {
      source.notes.forEach((note) => addTie(note, 'start'));
      placed.first.notes.forEach((note) => addTie(note, 'stop'));
    }
    session.markDirty(selected.bar, voiceId);
    this.state.selected = { bar: placed.bar, start: placed.start / session.unit, voice: selected.voice, pitches: written.map((item) => midiOf(item.pitch)) };
    this.advanceFrom(session, placed.bar, placed.start, voiceId);
  }

  // Score::upDown

  private upDown(session: Session, up: boolean, mode: 'chromatic' | 'octave'): void {
    const { selected } = this.state;
    if (!selected?.pitches) return;
    const voiceId = session.voiceId(session.staffNumber, selected.voice);
    const tick = session.at(selected.start);
    const event = session.timeline(selected.bar).eventsIn(voiceId).find((candidate) => candidate.start === tick);
    if (!event) return;

    const updated: number[] = [];
    for (const midi of selected.pitches) {
      const note = event.notes.find((candidate) => {
        const pitch = pitchOf(candidate);
        return pitch && midiOf(pitch) === midi;
      });
      const pitch = note && pitchOf(note);
      if (!note || !pitch) continue;
      const next = mode === 'octave' ? this.octaveStep(pitch, up) : this.chromaticStep(session, selected.bar, selected.start, pitch, up);
      for (const link of this.tiedChain(session, selected.bar, event, note, pitch)) {
        setPitch(link.note, next);
        if (mode === 'chromatic') setAccidental(link.note, null);
        session.markDirty(link.bar, voiceId);
      }
      updated.push(midiOf(next));
    }
    event.notes = [...event.notes].sort((a, b) => midiOf(pitchOf(a)!) - midiOf(pitchOf(b)!));
    setChordFlags(event.notes);
    this.state.selected = { ...selected, pitches: updated };
  }

  private octaveStep(pitch: Pitch, up: boolean): Pitch {
    const midi = midiOf(pitch);
    if (up ? midi >= 116 : midi <= 11) return pitch;
    return { ...pitch, octave: pitch.octave + (up ? 1 : -1) };
  }

  /** upDownChromatic: spelling follows the key and what the bar has so far. */
  private chromaticStep(session: Session, bar: number, tick: number, pitch: Pitch, up: boolean): Pitch {
    const midi = midiOf(pitch);
    if (up ? midi >= 127 : midi <= 0) return pitch;
    const key = session.fifths(bar);
    const tpc = tpcOf(pitch);
    const inBar = session.accidentalState(bar, tick).get(lineOf(pitch));
    let next: number;
    if (up) next = tpc > TPC_A + key && pitch.alter >= inBar ? tpc - 5 : tpc + 7;
    else next = tpc > TPC_C + key || pitch.alter > inBar ? tpc - 7 : tpc + 5;
    return spellTpc(next, midi + (up ? 1 : -1));
  }

  private tiedChain(session: Session, bar: number, event: BarEvent, note: Element, pitch: Pitch): { bar: number; note: Element }[] {
    const chain = [{ bar, note }];
    for (const direction of [-1, 1] as const) {
      let currentBar = bar;
      let currentEvent = event;
      let currentNote = note;
      while (hasTie(currentNote, direction === 1 ? 'start' : 'stop')) {
        const partner = tiePartner(session, currentBar, currentEvent, pitch, direction);
        if (!partner) break;
        chain.push({ bar: partner.bar, note: partner.note });
        currentBar = partner.bar;
        currentEvent = partner.event;
        currentNote = partner.note;
      }
    }
    return chain;
  }
}

/** A length in 480 ticks as a fraction of a whole note, the way the original prints a Fraction. */
function wholeFraction(ticks: number): string {
  const whole = 1920;
  const divisor = gcd(Math.round(ticks), whole);
  return `${Math.round(ticks) / divisor}/${whole / divisor}`;
}

function carryStaff(from: Element, to: Element): void {
  const staff = childText(from, 'staff');
  const own = childrenOf(to, 'staff')[0];
  if (staff && own) own.textContent = staff;
}

/** Removes the other end of a slur or similar mark, and the mark itself. */
function removePartner(part: Element, mark: Element): void {
  const type = mark.getAttribute('type');
  const number = mark.getAttribute('number') ?? '1';
  const all = Array.from(part.getElementsByTagName(mark.localName));
  const index = all.indexOf(mark);
  const wanted = type === 'start' ? 'stop' : 'start';
  const candidates = type === 'start' ? all.slice(index + 1) : all.slice(0, index).reverse();
  const partner = candidates.find((candidate) => (candidate.getAttribute('number') ?? '1') === number && candidate.getAttribute('type') === wanted);
  if (partner) {
    const holder = partner.parentElement;
    partner.remove();
    removeIfEmpty(holder ?? undefined);
  }
  mark.remove();
}

/** Delete on selected bars: the staff's voices go, and the first voice gets a full-bar rest. */
export function clearBars(doc: Document, range: { first: number; last: number; staff: number }): boolean {
  const session = new Session(doc, range.staff);
  const firstVoice = session.voiceId(session.staffNumber, 1);
  for (let bar = range.first; bar <= range.last && bar < session.measures.length; bar++) {
    const timeline = session.timeline(bar);
    const length = session.barInfo(bar).ticks * session.unit;
    for (const event of timeline.events.filter((candidate) => (Number(childText(candidate.notes[0], 'staff')) || 1) === session.staffNumber)) {
      removeEvent(session, bar, event);
    }
    const rest = makeNote(session, firstVoice, null, undefined, true);
    childrenOf(rest, 'duration')[0].textContent = String(length);
    timeline.events.push({ start: 0, duration: length, voice: firstVoice, notes: [rest], graces: [], trailing: [], tuplet: null });
    session.markDirty(bar, firstVoice);
  }
  session.commit();
  return true;
}

/** The token for a key press in note input, or null if it isn't one of ours. */
export function inputToken(event: KeyboardEvent, isMac: boolean): string | null {
  const modifier = isMac ? event.metaKey : event.ctrlKey;
  const key = event.key;
  if (modifier && event.altKey && /^[1-4]$/.test(event.code.replace(/^(Digit|Numpad)/, ''))) {
    return `ctrl+alt+${event.code.replace(/^(Digit|Numpad)/, '')}`;
  }
  if (modifier && !event.altKey && !event.shiftKey && /^Digit[2-9]$/.test(event.code)) return `ctrl+${event.code.slice(5)}`;
  if (modifier && !event.altKey && key === 'ArrowUp') return 'ctrl+up';
  if (modifier && !event.altKey && key === 'ArrowDown') return 'ctrl+down';
  if (modifier || event.altKey) return null;
  if (key === 'ArrowUp') return 'up';
  if (key === 'ArrowDown') return 'down';
  if (key === 'ArrowLeft') return 'left';
  if (key === 'ArrowRight') return 'right';
  if (key === '+') return 'num+';
  if (key === '-') return 'num-';
  if (key === '=') return 'nat';
  if (key === '.') return '.';
  if (/^[0-7]$/.test(key)) return key;
  const letter = key.toLowerCase();
  if (/^[a-h]$/.test(letter)) return event.shiftKey ? `shift+${letter}` : letter;
  if (letter === 't') return 't';
  return null;
}
