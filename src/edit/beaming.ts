/**
 * Automatic beams, ported from MuseScore's groups.cpp (v4.7.6). New notes need them
 * written out, since MusicXML readers draw what `<beam>` elements say.
 */
import { isRestEvent, type BarEvent } from './barTimeline';
import { hooksOf, isDurationName, toDurationList, typeRank, type BarInfo, type DurationName } from './rhythm';
import { nominalLength } from './tuplets';

type BeamMode = 'auto' | 'begin' | 'begin16' | 'begin32' | 'mid' | 'none';

/** Position in 60-tick units -> action. The nibbles are for 8ths, 16ths and 32nds. */
const GROUPS: Record<string, [number, number][]> = {
  '2/2': [[4, 0x200], [8, 0x110], [12, 0x200], [16, 0x111], [20, 0x200], [24, 0x110], [28, 0x200]],
  '3/2': [[4, 0x200], [8, 0x110], [12, 0x200], [16, 0x111], [20, 0x200], [24, 0x110], [28, 0x200], [32, 0x111], [36, 0x200], [40, 0x110], [44, 0x200]],
  '4/2': [[4, 0x200], [8, 0x110], [12, 0x200], [16, 0x111], [20, 0x200], [24, 0x110], [28, 0x200], [32, 0x111], [36, 0x200], [40, 0x110], [44, 0x200], [48, 0x111], [52, 0x200], [56, 0x110], [60, 0x200]],
  '2/4': [[4, 0x200], [8, 0x111], [12, 0x200]],
  '3/4': [[4, 0x200], [8, 0x111], [12, 0x200], [16, 0x111], [20, 0x200]],
  '4/4': [[4, 0x200], [8, 0x110], [12, 0x200], [16, 0x111], [20, 0x200], [24, 0x110], [28, 0x200]],
  '5/4': [[4, 0x200], [8, 0x110], [12, 0x200], [16, 0x110], [20, 0x200], [24, 0x111], [28, 0x200], [32, 0x110], [36, 0x200]],
  '6/4': [[4, 0x200], [8, 0x110], [12, 0x200], [16, 0x110], [20, 0x200], [24, 0x111], [28, 0x200], [32, 0x110], [36, 0x200], [40, 0x110], [44, 0x200]],
  '3/8': [[4, 0x200], [8, 0x200]],
  '5/8': [[4, 0x200], [8, 0x200], [12, 0x111], [16, 0x200]],
  '6/8': [[4, 0x200], [8, 0x200], [12, 0x111], [16, 0x200], [20, 0x200]],
  '7/8': [[4, 0x200], [8, 0x200], [12, 0x111], [16, 0x200], [20, 0x111], [24, 0x200]],
  '9/8': [[4, 0x200], [8, 0x200], [12, 0x111], [16, 0x200], [20, 0x200], [24, 0x111], [28, 0x200], [32, 0x200]],
  '12/8': [[4, 0x200], [8, 0x200], [12, 0x111], [16, 0x200], [20, 0x200], [24, 0x111], [28, 0x200], [32, 0x200], [36, 0x111], [40, 0x200], [44, 0x200]],
};

const UNITS_BY_DENOMINATOR: Record<number, number> = { 2: 16, 4: 8, 8: 4, 16: 2, 32: 1 };

function groupsFor(numerator: number, denominator: number): [number, number][] {
  const known = GROUPS[`${numerator}/${denominator}`];
  if (known) return known;
  const unit = UNITS_BY_DENOMINATOR[denominator] ?? 0;
  return Array.from({ length: numerator - 1 }, (_, index): [number, number] => [unit * (index + 1), 0x111]);
}

function modeAt(groups: [number, number][], tick: number, type: DurationName | null): BeamMode {
  const rank = type ? typeRank(type) : -1;
  let shift: number;
  if (rank === typeRank('eighth')) shift = 0;
  else if (rank === typeRank('16th')) shift = 4;
  else if (rank >= typeRank('32nd')) shift = 8;
  else return 'auto';
  const node = groups.find(([position]) => position * 60 === tick);
  const action = node ? (node[1] >> shift) & 0xf : 0;
  return (['auto', 'begin', 'begin16', 'begin32'] as const)[action] ?? 'auto';
}

interface Item {
  event: BarEvent;
  /** In 480-per-quarter ticks. Inside a tuplet this can be fractional. */
  rtick: number;
  /** The written value, ChordRest::ticks(): inside a tuplet, not what it plays. */
  ticks: number;
  type: DurationName;
  dots: number;
}

function baseMode(item: Item, prev: Item | null, groups: [number, number][], offset: number, inFirstVoice: boolean, typeOverride?: DurationName | null): BeamMode {
  const maxLength = Math.max(item.ticks, prev?.ticks ?? 0);
  let smallest = 240;
  while (smallest > maxLength || item.rtick % smallest !== 0) {
    smallest /= 2;
    if (smallest < 60) {
      smallest = item.ticks;
      break;
    }
  }
  const bigBeat = toDurationList(smallest, true)[0]?.type ?? item.type;
  const tick = item.rtick + offset;
  const own = typeOverride === undefined ? item.type : typeOverride;
  const byType = modeAt(groups, tick, own);
  let mode = byType === 'auto' ? modeAt(groups, tick, bigBeat) : byType;

  if (mode === 'auto' && tick !== 0) {
    // Next to a tuplet it isn't part of, a value of the same length beams like the next shorter one.
    if (prev && item.event.tuplet !== prev.event.tuplet && item.type === prev.type && item.dots === prev.dots) {
      const rank = typeRank(item.type);
      mode = modeAt(groups, tick, rank <= typeRank('eighth') ? '16th' : rank === typeRank('16th') ? '32nd' : '64th');
    }
    if (!inFirstVoice && prev && !prev.event.tuplet && prev.rtick + prev.ticks < item.rtick) {
      mode = 'begin'; // A hole in the voice breaks the beam.
    }
  }
  return mode;
}

function actualMode(item: Item, prev: Item | null, items: Item[], bar: BarInfo, groups: [number, number][], inFirstVoice: boolean): BeamMode {
  if (isRestEvent(item.event) || hooksOf(item.type) === 0) return 'none';
  const offset = bar.ticks < bar.nominal.ticksPerMeasure ? bar.nominal.ticksPerMeasure - bar.ticks : 0;
  let mode = baseMode(item, prev, groups, offset, inFirstVoice);
  if (mode !== 'auto') return mode;
  if (item.rtick === 0) return 'begin';

  // On a beat, use the shortest value in this beat and the one before.
  if (bar.nominal.denominator === 4 && item.rtick % 480 === 0) {
    const beat = item.rtick / 480;
    const shortestIn = (wanted: number): DurationName | null => {
      const inBeat = items.filter((other) => Math.floor(other.rtick / 480) === wanted);
      if (inBeat.length === 0) return null;
      return inBeat.reduce((a, b) => (typeRank(b.type) > typeRank(a.type) ? b : a)).type;
    };
    const current = shortestIn(beat);
    const previous = shortestIn(beat - 1);
    // A beat with nothing starting in it counts as invalid, which compares as shortest.
    const shortest = !current || !previous ? null : typeRank(current) > typeRank(previous) ? current : previous;
    mode = baseMode(item, prev, groups, offset, inFirstVoice, shortest);
  }
  return mode === 'auto' ? 'mid' : mode;
}

function setBeam(note: Element, level: number, value: string): void {
  const beam = note.ownerDocument.createElement('beam');
  beam.setAttribute('number', String(level));
  beam.textContent = value;
  // Levels arrive in order, so each goes after the one before.
  const later = Array.from(note.children).find((child) => ['notations', 'lyric', 'play', 'listen'].includes(child.localName)) ?? null;
  note.insertBefore(beam, later);
}

/**
 * Rewrites the beams of one voice in one bar. Events are in time order, in `unit`
 * score divisions per 480-based tick. Tuplets input doesn't handle keep what they have and end a beam.
 */
export function applyBeams(events: BarEvent[], bar: BarInfo, unit: number, inFirstVoice: boolean): void {
  const groups = groupsFor(bar.nominal.numerator, bar.nominal.denominator);
  const items: Item[] = [];
  const sequence: (Item | null)[] = [];

  for (const event of events) {
    if (event.tuplet?.foreign) {
      sequence.push(null);
      continue;
    }
    event.notes.forEach((note) => Array.from(note.children).filter((child) => child.localName === 'beam').forEach((beam) => beam.remove()));
    const typeName = Array.from(event.notes[0].children).find((child) => child.localName === 'type')?.textContent?.trim() ?? '';
    const dots = Array.from(event.notes[0].children).filter((child) => child.localName === 'dot').length;
    const item: Item = {
      event,
      rtick: event.start / unit,
      ticks: nominalLength(event.duration / unit, event.tuplet),
      type: isDurationName(typeName) ? typeName : 'whole',
      dots,
    };
    items.push(item);
    sequence.push(item);
  }

  let prev: Item | null = null;
  let current: Item[] | null = null;
  const beamed: Item[][] = [];
  for (const item of sequence) {
    if (!item) {
      current = null;
      prev = null;
      continue;
    }
    const mode = actualMode(item, prev, items, bar, groups, inFirstVoice);
    prev = item;
    if (mode === 'none') {
      current = null;
      continue;
    }
    if (mode === 'begin' || !current) {
      current = [];
      beamed.push(current);
    }
    current.push(item);
  }

  // Levels as the real export writes them: only the neighbours' beam counts matter.
  for (const group of beamed) {
    if (group.length < 2) continue;
    group.forEach((item, index) => {
      const head = item.event.notes[0];
      const before = index > 0 ? hooksOf(group[index - 1].type) : -1;
      const after = index + 1 < group.length ? hooksOf(group[index + 1].type) : -1;
      for (let level = 1; level <= hooksOf(item.type); level++) {
        if (before >= level && after >= level) setBeam(head, level, 'continue');
        else if (after >= level) setBeam(head, level, 'begin');
        else if (before >= level) setBeam(head, level, 'end');
        else setBeam(head, level, after > 0 ? 'forward hook' : 'backward hook');
      }
    });
  }
}
