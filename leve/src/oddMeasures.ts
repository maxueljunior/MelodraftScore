// The measures of a converted score that do not fill their time (item L42b of docs/LEVE.md): which they are, by the
// lengths the engine has, so it holds for every converter; which of them are short or long on purpose, as far as that
// can be told; and where twice as long notes would fill them (an eighth read as a sixteenth, all along the measure).
// Nothing here touches the page nor the engine: tests/unit/leveOddMeasures.test.ts.

/** A staff in a measure: how long its music lasts, in ticks (480 to a quarter), or null with none that says it: no note
 *  nor rest, or a rest alone, which lasts any time. */
type Lasts = number | null;
export interface MeasureTime {
  /** What its time signature asks for, and what the measure has. */
  asked: number;
  has: number;
  /** The time signature's lower number. */
  beat: number;
  startsRepeat: boolean;
  endsRepeat: boolean;
  /** Said to be out of the count (a pickup, by the converter or the person). */
  irregular: boolean;
  /** After it the music ends or another part of it begins: a double or final barline, or a section break. */
  closes: boolean;
  staves: Lasts[];
  /** The staves whose notes are not offered twice as long: with a note or a rest of a quarter or more, since it is a
   *  beam too many that makes a measure half as long (on the 423 pages measured, 17 offers without this, none of them
   *  right; 5 with it), or with a clef in the middle, which would stay where it is. */
  fixed: boolean[];
}
export interface OddMeasure {
  measure: number;
  asked: number;
  beat: number;
  /** How long the music of the staff the furthest from it lasts. */
  has: number;
  staff: number;
  /** The staves, from the first to before the last, whose notes twice as long would fill it; none when that is not all it
   *  needs. */
  double: [first: number, last: number][];
  /** Item L44b: it adds up, but it is a rest of many measures whose number could not be read. */
  rest?: true;
}
/** A rest of many measures which has one measure in the score, since the converter could not read its number. */
export interface UnreadRest {
  measure: number;
  staff: number;
}

/** Item L44b: the converter says so in its MusicXML, <!-- rest: unread --> in the rest (homr_patch.py). */
export function unreadRests(xml: string): UnreadRest[] {
  const found = new Map<number, UnreadRest>();
  let base = 0;
  let staves = 0;
  let measure = -1;
  for (const [token, count] of xml.matchAll(/<part\s|<measure[\s>]|<staves>\s*(\d+)|<!--\s*rest: unread\s*-->/g)) {
    if (token.startsWith('<part')) {
      base += staves;
      staves = 1;
      measure = -1;
    } else if (token.startsWith('<measure')) measure += 1;
    else if (count) staves = Math.max(staves, Number(count));
    else if (!found.has(measure)) found.set(measure, { measure, staff: base });
  }
  return [...found.values()].sort((a, b) => a.measure - b.measure);
}
/** That measure as one to look at. */
export const restToCheck = ({ asked, beat }: MeasureTime, measure: number, staff: number): OddMeasure => ({
  measure,
  asked,
  beat,
  has: asked,
  staff,
  double: [],
  rest: true,
});

/** The plugins' interface's script (pluginRuntime.ts) that reads all the measures, or only these: six numbers a measure
 *  and two for each staff. */
export const measureTimes = (only?: number[]): string => `
const out_ = [], only = ${only ? `new Set(${JSON.stringify(only)})` : 'null'};
let at_ = -1;
const staves = curScore.nstaves;
for (let m = curScore.firstMeasure; m; m = m.nextMeasure) {
  at_ += 1;
  if (only && !only.has(at_)) continue;
  const start = m.tick.ticks, has = m.timesigActual.ticks;
  const lines = Array.from({ length: staves }, () => []), alone = Array(staves).fill(true), fixed = Array(staves).fill(0);
  let closes = 0;
  for (let s = m.firstSegment; s; s = s.nextInMeasure) {
    const type = s.segmentType, at = s.tick - start;
    if (type === Segment.EndBarLine) {
      const bar = s.elementAt(0);
      if (bar && [2, 32].includes(bar.barlineType)) closes = 1;
    } else if (type === Segment.Clef && at > 0 && at < has) {
      for (let staff = 0; staff < staves; staff += 1) if (s.elementAt(staff * 4)) fixed[staff] = 1;
    } else if (type === Segment.ChordRest) {
      for (let track = 0; track < staves * 4; track += 1) {
        const e = s.elementAt(track);
        // (a rest the import put where nothing was read is not seen)
        if (!e || !e.visible) continue;
        const staff = track >> 2;
        if (e.type === Element.CHORD || lines[staff].length) alone[staff] = false;
        if (e.duration.ticks >= 480) fixed[staff] = 1;
        lines[staff].push([at, at + e.actualDuration.ticks]);
      }
    }
  }
  out_.push(m.timesigNominal.ticks, has, m.timesigNominal.denominator, m.repeatStart ? 1 : 0, m.repeatEnd ? 1 : 0, (m.irregular ? 1 : 0) + 2 * closes);
  for (let staff = 0; staff < staves; staff += 1) {
    let long = 0, end = 0;
    for (const [a, b] of lines[staff].sort((x, y) => x[0] - y[0])) {
      if (b > end) long += b - Math.max(a, end);
      end = Math.max(end, b);
    }
    out_.push(alone[staff] ? -1 : long, fixed[staff]);
  }
}
out.value = [staves, ...out_];`;

export function readTimes(answer: unknown): MeasureTime[] | null {
  if (!Array.isArray(answer) || !answer.length) return null;
  const [staves, ...n] = answer as number[];
  const size = 6 + 2 * staves;
  return Array.from({ length: Math.floor(n.length / size) }, (_, m) => {
    const [asked, has, beat, starts, ends, flags, ...rest] = n.slice(m * size, (m + 1) * size);
    return {
      asked,
      has,
      beat,
      startsRepeat: !!starts,
      endsRepeat: !!ends,
      irregular: !!(flags & 1),
      closes: !!(flags & 2),
      staves: rest.filter((_v, i) => i % 2 === 0).map((long) => (long < 0 ? null : long)),
      fixed: rest.filter((_v, i) => i % 2 === 1).map(Boolean),
    };
  });
}

/** Of the measures with music under one time signature, the least part that fills it for the others to be told: with
 *  less, it is the signature that was read wrong (homr's converter asks for the same, ENOUGH in homr_patch.py). */
const ENOUGH = 0.5;
const fits = (lasts: Lasts, asked: number): boolean => lasts === null || lasts === asked;

/** The measures to look at. Left out are the ones that music has short on purpose: a pickup, the last measure, a measure
 *  cut in two (by a repeat, a double barline or the end of a line), and one before a repeat that a pickup completes. A
 *  short measure repeated all alone is none of them. */
export function oddMeasures(all: MeasureTime[]): OddMeasure[] {
  /** How long a measure is where all its staves agree; 0 where they don't, or it has no music. */
  const lengths = all.map(({ staves }) => {
    const said = staves.filter((lasts) => lasts !== null);
    return said.every((lasts) => lasts === said[0]) ? (said[0] ?? 0) : 0;
  });
  const short = (m: number) => lengths[m] > 0 && lengths[m] < all[m].asked;
  const endsAt = (m: number) => m === all.length - 1 || all[m].endsRepeat || all[m].closes || all[m + 1].startsRepeat;
  const beginsAt = (m: number) => m === 0 || endsAt(m - 1);
  const complete = (a: number, b: number) => short(a) && short(b) && lengths[a] + lengths[b] === all[a].asked;
  const begins = all.flatMap((_, m) => (short(m) && beginsAt(m) ? [m] : []));
  const ends = all.flatMap((_, m) => (short(m) && endsAt(m) ? [m] : []));
  const onPurpose = (m: number): boolean => {
    if (all[m].irregular) return true;
    if (!short(m)) return false;
    if (all[m].endsRepeat && (m === 0 || all[m].startsRepeat || all[m - 1].endsRepeat)) return false;
    if (m === 0 || m === all.length - 1 || complete(m - 1, m) || complete(m, m + 1)) return true;
    return (endsAt(m) && begins.some((b) => b !== m && complete(b, m))) || (beginsAt(m) && ends.some((e) => e !== m && complete(m, e)));
  };

  const found: OddMeasure[] = [];
  for (let from = 0, to = 0; from < all.length; from = to) {
    while (to < all.length && all[to].asked === all[from].asked) to += 1;
    const played = all.slice(from, to).flatMap(({ staves }, i) => (staves.some((lasts) => lasts !== null) ? [from + i] : []));
    const odd = played.filter((m) => all[m].staves.some((lasts) => !fits(lasts, all[m].asked)));
    if (played.length - odd.length < ENOUGH * played.length) continue;
    found.push(...odd.filter((m) => !onPurpose(m)).map((m) => about(all[m], m)));
  }
  return found;
}

/** A measure told before, as it is now; null when it fills its time. */
export const stillOdd = (time: MeasureTime, measure: number): OddMeasure | null =>
  time.staves.some((lasts) => !fits(lasts, time.asked)) ? about(time, measure) : null;

function about({ asked, beat, staves, fixed }: MeasureTime, measure: number): OddMeasure {
  const away = staves.map((lasts) => (lasts === null ? 0 : Math.abs(lasts - asked)));
  const staff = away.indexOf(Math.max(...away));
  const halves = staves.map((lasts, s) => lasts !== null && lasts * 2 === asked && !fixed[s]);
  const double: [number, number][] = [];
  // (all the time of the measure has to be one figure, dotted or not, for the notes to be pasted twice as long)
  if (figure(asked) && staves.every((lasts, s) => fits(lasts, asked) || halves[s])) {
    halves.forEach((half, s) => {
      if (!half) return;
      if (halves[s - 1]) double[double.length - 1][1] = s + 1;
      else double.push([s, s + 1]);
    });
  }
  return { measure, asked, beat, has: staves[staff]!, staff, double };
}

/** A time as a time signature with that lower number, or a finer one ("7/8" in a 4/4); null when none has it (a tuplet
 *  left halfway). */
export function timeText(ticks: number, beat: number): string | null {
  for (let of = beat; of <= 32; of *= 2) if (Number.isInteger((ticks * of) / 1920)) return `${(ticks * of) / 1920}/${of}`;
  return null;
}

/** Whether a time is that of a figure with up to three dots (TDuration of mu::engraving): 5/4 is not, nor 9/8. */
function figure(ticks: number): boolean {
  let n = ticks;
  while (n % 2 === 0) n /= 2;
  // (a quarter is 480 ticks, 15 times a power of two: 1, 1 1/2, 1 3/4 and 1 7/8 of it)
  return [15, 45, 105, 225].includes(n);
}

/** The engine's action that makes the notes of these measures twice as long, in one step to undo (leveedit.cpp's
 *  doubleMeasures), and its arguments. */
export const DOUBLE_MEASURES = 'double-measures';
export const doubleArgs = (measures: Pick<OddMeasure, 'measure' | 'double'>[]): string =>
  measures.flatMap(({ measure, double }) => double.map(([first, last]) => `${measure} ${first} ${last}`)).join(' ');
