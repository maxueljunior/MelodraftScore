/**
 * Tuplets in a MusicXML bar, following MuseScore Studio 4.7.6: Tuplet::computeTupletDenominator,
 * Tuplet::calcHasBracket, and how exportmusicxml.cpp writes `<time-modification>` and `<tuplet>`.
 */
import type { BarEvent } from './barTimeline';
import { durationTicks, hooksOf, isDurationName, toDurationList, type Duration } from './rhythm';

const childrenOf = (element: Element, name?: string): Element[] => {
  const all = Array.from(element.children);
  return name ? all.filter((child) => child.localName === name) : all;
};
const childText = (element: Element, name: string): string | undefined => childrenOf(element, name)[0]?.textContent?.trim();

/** One tuplet. Events in it share the same object. */
export interface Tuplet {
  /** actual-notes and normal-notes. Equal (and not written) for ratios like 3:3. */
  actual: number;
  normal: number;
  /** The tuplet's unit, baseLen in the original: the whole tuplet is `actual` of these. */
  base: Duration;
  /** What the file said, kept for tuplets input didn't create. */
  showNumber: string | null;
  /**
   * Read from a file in a form input doesn't handle: nested, or with no start and stop.
   * Input refuses to change these, and their markup is left as it is.
   */
  foreign: boolean;
}

/** Tuplet::computeTupletDenominator: the normal number for `count` notes over a length in 480 ticks. */
export function tupletDenominator(count: number, length: number): number {
  if (count <= 0) return 0;
  const noteLength = length / count;
  let base = 1920; // A whole note, then halves; every value stays exact in floating point.
  while (!Number.isInteger(length / base) || base / 2 >= noteLength) base /= 2;
  return length / base;
}

/** TDuration::isValid(Fraction): a single value, with up to four dots. */
export function asSingleDuration(length: number): Duration | null {
  const [first] = toDurationList(length, true, 4);
  return first && durationTicks(first) === length ? first : null;
}

/** Ticks of a duration element of a tuplet, as the tuplet plays it. */
export const actualLength = (nominal: number, tuplet: Tuplet | null): number => (tuplet ? (nominal * tuplet.normal) / tuplet.actual : nominal);
/** The written value of an element of a tuplet, from what it plays. Rounded, since 7 and 9 don't divide evenly. */
export const nominalLength = (actual: number, tuplet: Tuplet | null): number =>
  tuplet ? Math.round(((actual * tuplet.actual) / tuplet.normal) * 1000) / 1000 : actual;

function readDuration(note: Element, typeName: string, dotName: string): Duration | null {
  const holder = typeName === 'type' ? note : childrenOf(note, 'time-modification')[0];
  const type = holder && childText(holder, typeName);
  if (!type || !isDurationName(type)) return null;
  return { type, dots: childrenOf(holder, dotName).length };
}

/** Builds the tuplet for a note that starts one. */
export function readTuplet(note: Element): Tuplet {
  const modification = childrenOf(note, 'time-modification')[0];
  const actual = Number(modification && childText(modification, 'actual-notes')) || 1;
  const normal = Number(modification && childText(modification, 'normal-notes')) || actual;
  const start = tupletMarks(note).find((mark) => mark.getAttribute('type') === 'start');
  return {
    actual,
    normal,
    base: readDuration(note, 'normal-type', 'normal-dot') ?? readDuration(note, 'type', 'dot') ?? { type: 'eighth', dots: 0 },
    showNumber: start?.getAttribute('show-number') ?? null,
    foreign: false,
  };
}

export function tupletMarks(note: Element): Element[] {
  return childrenOf(note, 'notations').flatMap((notations) => childrenOf(notations, 'tuplet'));
}

const NOTE_ORDER_AFTER_TIME_MODIFICATION = ['stem', 'notehead', 'notehead-text', 'staff', 'beam', 'notations', 'lyric', 'play', 'listen'];

function removeMarkup(note: Element): void {
  childrenOf(note, 'time-modification').forEach((element) => element.remove());
  for (const notations of childrenOf(note, 'notations')) {
    childrenOf(notations, 'tuplet').forEach((element) => element.remove());
    if (notations.children.length === 0) notations.remove();
  }
}

function append(parent: Element, name: string, value?: string | number): Element {
  const child = parent.ownerDocument.createElement(name);
  if (value !== undefined) child.textContent = String(value);
  parent.append(child);
  return child;
}

/** Tied and let-ring go first in `<notations>`, then the tuplet, as the export writes them. */
function addMark(note: Element, mark: Element): void {
  let notations = childrenOf(note, 'notations')[0];
  if (!notations) {
    notations = note.ownerDocument.createElement('notations');
    note.insertBefore(notations, childrenOf(note).find((child) => ['lyric', 'play', 'listen'].includes(child.localName)) ?? null);
  }
  const after = childrenOf(notations).find((child) => child.localName !== 'tied' && child.localName !== 'tuplet') ?? null;
  notations.insertBefore(mark, after);
}

const beamsOf = (event: BarEvent): Map<number, string> =>
  new Map(childrenOf(event.notes[0], 'beam').map((beam) => [Number(beam.getAttribute('number')) || 1, beam.textContent?.trim() ?? '']));
const isChord = (event: BarEvent): boolean => childrenOf(event.notes[0], 'rest').length === 0;
const typeOf = (event: BarEvent): Duration['type'] | null => {
  const type = childText(event.notes[0], 'type');
  return type && isDurationName(type) ? type : null;
};
const beamCount = (event: BarEvent): number => {
  const type = typeOf(event);
  return type ? hooksOf(type) : 0;
};

/**
 * Tuplet::calcHasBracket with the default automatic bracket: none when the tuplet's notes
 * are exactly a beam, or a stretch of one that its sub-beams set apart.
 * `voice` is the voice's events in time order, with beams already written.
 */
function hasBracket(members: BarEvent[], voice: BarEvent[]): boolean {
  const first = members[0];
  const last = members.at(-1)!;
  if (first === last) return false;
  if (!isChord(first) || !isChord(last)) return true;

  // Beam groups, from the written beams of level 1.
  const groupOf = new Map<BarEvent, number>();
  let group = -1;
  let open = false;
  for (const event of voice) {
    const level1 = beamsOf(event).get(1);
    if (!level1) {
      open = false;
      continue;
    }
    if (level1 === 'begin' || !open) group++;
    groupOf.set(event, group);
    open = level1 !== 'end';
  }
  const beamStart = groupOf.get(first);
  if (beamStart === undefined || beamStart !== groupOf.get(last)) return true;
  const inBeam = voice.filter((event) => groupOf.get(event) === beamStart);
  const startsBeam = inBeam[0] === first;
  const endsBeam = inBeam.at(-1) === last;
  if (startsBeam && endsBeam) return false;

  let count = -1;
  for (const event of members) {
    if (!isChord(event) || !groupOf.has(event)) return true;
    if (count === -1) count = beamCount(event);
    else if (count !== beamCount(event)) return true;
  }
  if (count < 1) return true;

  const position = voice.indexOf(first);
  const before = voice.slice(0, position).reverse().find(isChord);
  const after = voice.slice(voice.indexOf(last) + 1).find(isChord);
  // A sub-beam that restarts at the tuplet's edge marks it off too.
  const breaksAt = (event: BarEvent, type: string): boolean => count >= 2 && beamsOf(event).get(count) === type && ['continue', type === 'begin' ? 'end' : 'begin'].includes(beamsOf(event).get(1) ?? '');
  const startDefines = startsBeam || breaksAt(first, 'begin') || (!!before && beamCount(before) < count);
  const endDefines = endsBeam || breaksAt(last, 'end') || (!!after && beamCount(after) < count);
  return !(startDefines && endDefines);
}

/**
 * Rewrites the tuplet markup of one voice's events in a bar, after its beams. Tuplets
 * read from the file in a form input doesn't handle keep what they have.
 */
export function writeTuplets(voice: BarEvent[]): void {
  const groups = new Map<Tuplet, BarEvent[]>();
  for (const event of voice) {
    if (!event.tuplet || event.tuplet.foreign) continue;
    if (!groups.has(event.tuplet)) groups.set(event.tuplet, []);
    groups.get(event.tuplet)!.push(event);
  }

  for (const [tuplet, members] of groups) {
    const nominal = members.map((event) => typeOf(event));
    const mixed = nominal.some((type) => type !== nominal[0]) || members.some((event) => childrenOf(event.notes[0], 'dot').length !== childrenOf(members[0].notes[0], 'dot').length);
    // determineTupletNormalTicks: the normal type only when the elements differ or don't match the number.
    const withNormalType = mixed || members.length !== tuplet.actual;
    const bracket = hasBracket(members, voice);

    members.forEach((event, index) => {
      for (const note of event.notes) {
        removeMarkup(note);
        if (tuplet.actual === tuplet.normal) continue;
        const modification = note.ownerDocument.createElement('time-modification');
        append(modification, 'actual-notes', tuplet.actual);
        append(modification, 'normal-notes', tuplet.normal);
        if (withNormalType) {
          append(modification, 'normal-type', tuplet.base.type);
          for (let dot = 0; dot < tuplet.base.dots; dot++) append(modification, 'normal-dot');
        }
        note.insertBefore(modification, childrenOf(note).find((child) => NOTE_ORDER_AFTER_TIME_MODIFICATION.includes(child.localName)) ?? null);
      }
      const head = event.notes[0];
      if (index === 0) {
        const start = head.ownerDocument.createElement('tuplet');
        start.setAttribute('type', 'start');
        start.setAttribute('bracket', bracket ? 'yes' : 'no');
        if (tuplet.showNumber) start.setAttribute('show-number', tuplet.showNumber);
        addMark(head, start);
      }
      if (index === members.length - 1) {
        const stop = head.ownerDocument.createElement('tuplet');
        stop.setAttribute('type', 'stop');
        addMark(head, stop);
      }
    });
  }
}
