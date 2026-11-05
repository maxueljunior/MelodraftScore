/**
 * Duration rules, ported from MuseScore's durationtype.cpp and sig.cpp (v4.7.6).
 * All times are in ticks at 480 per quarter, like the original's Constants::DIVISION.
 */

export const TICKS_PER_QUARTER = 480;

/** Longest first. The index is the original's DurationType order, so a larger index is a shorter value. */
const TYPES = ['long', 'breve', 'whole', 'half', 'quarter', 'eighth', '16th', '32nd', '64th', '128th', '256th', '512th', '1024th'] as const;
export type DurationName = (typeof TYPES)[number];

const WHOLE = TICKS_PER_QUARTER * 4;
const typeTicks = (index: number): number => (WHOLE * 4) / 2 ** index;

export interface Duration {
  type: DurationName;
  dots: number;
  /** A rest that fills its bar, whatever the bar's length. */
  measure?: boolean;
}

export function typeRank(type: DurationName): number {
  return TYPES.indexOf(type);
}

export function isDurationName(name: string): name is DurationName {
  return (TYPES as readonly string[]).includes(name);
}

export function durationTicks(duration: Pick<Duration, 'type' | 'dots'>): number {
  const base = typeTicks(typeRank(duration.type));
  return base * (2 - 1 / 2 ** duration.dots);
}

/** How many beams or flags a value has. */
export function hooksOf(type: DurationName): number {
  return Math.max(0, typeRank(type) - typeRank('quarter'));
}

/** TDuration(l, truncate = true, maxDots, maxType): the longest value that fits. */
function longestFitting(length: number, maxDots: number, maxTypeIndex = 0): Duration | null {
  for (let index = maxTypeIndex; index < TYPES.length; index++) {
    for (let dots = maxDots; dots >= 0; dots--) {
      const duration: Duration = { type: TYPES[index], dots };
      if (durationTicks(duration) <= length) return duration;
    }
  }
  return null;
}

export function toDurationList(length: number, useDots: boolean, maxDots = 4): Duration[] {
  const dots = useDots ? maxDots : 0;
  const list: Duration[] = [];
  let remaining = length;
  let from = 0;
  while (remaining > 0) {
    const next = longestFitting(remaining, dots, from);
    if (!next) break;
    list.push(next);
    remaining -= durationTicks(next);
    from = typeRank(next.type);
  }
  return list;
}

/** Same order as the original's enum, so "<=" means "at least this strong". */
export enum BeatType {
  Downbeat,
  CompoundStressed,
  SimpleStressed,
  CompoundUnstressed,
  SimpleUnstressed,
  CompoundSubbeat,
  Subbeat,
}

/** TimeSigFrac. */
export class TimeSignature {
  constructor(
    readonly numerator: number,
    readonly denominator: number,
  ) {}

  /** 3/8 and 3/16 are not compound. */
  get isCompound(): boolean {
    return this.numerator > 3 && this.numerator % 3 === 0;
  }

  get dUnitTicks(): number {
    return WHOLE / this.denominator;
  }

  get ticksPerMeasure(): number {
    return this.numerator * this.dUnitTicks;
  }

  get dUnitsPerBeat(): number {
    return this.isCompound ? 3 : 1;
  }

  get beatTicks(): number {
    return this.dUnitTicks * this.dUnitsPerBeat;
  }

  get beatsPerMeasure(): number {
    return Math.floor(this.numerator / this.dUnitsPerBeat);
  }

  get isTriple(): boolean {
    return this.beatsPerMeasure % 3 === 0;
  }

  get isDuple(): boolean {
    return this.beatsPerMeasure % 2 === 0;
  }

  ticksPastBeat(rtick: number): number {
    return rtick % this.beatTicks;
  }

  ticksToNextBeat(rtick: number): number {
    return this.beatTicks - this.ticksPastBeat(rtick);
  }

  private ticksToNextDUnit(rtick: number): number {
    return this.dUnitTicks - rtick % this.dUnitTicks;
  }

  subbeatTicks(level: number): number {
    return this.dUnitTicks / 2 ** level;
  }

  beatType(rtick: number): BeatType {
    if (rtick === 0) return BeatType.Downbeat; // Not for the end of the bar.
    if (rtick % this.dUnitTicks !== 0) return BeatType.Subbeat;
    if (this.isCompound && rtick % this.beatTicks !== 0) return BeatType.CompoundSubbeat;

    const beat = Math.floor(rtick / this.beatTicks);
    let stressBeat: number;
    if (this.isTriple) stressBeat = 3;
    else if (this.isDuple) stressBeat = 2;
    else stressBeat = Math.floor((this.numerator + 1) / 2); // 5/4 is taken as (3+2)/4.

    if (stressBeat && beat % stressBeat === 0) return this.isCompound ? BeatType.CompoundStressed : BeatType.SimpleStressed;
    return this.isCompound ? BeatType.CompoundUnstressed : BeatType.SimpleUnstressed;
  }

  /** The range excludes both ends. With saveLast, a tie goes to the later tick. */
  strongestBeatInRange(rtick1: number, rtick2: number, saveLast: boolean): { type: BeatType; dUnitsCrossed: number; tick: number | null } {
    let type = BeatType.Subbeat;
    let dUnitsCrossed = 0;
    let tick: number | null = null;
    for (let rtick = rtick1 + this.ticksToNextDUnit(rtick1); rtick < rtick2; rtick += this.dUnitTicks) {
      dUnitsCrossed++;
      const current = this.beatType(rtick);
      if (current < type + (saveLast ? 1 : 0)) {
        type = current;
        tick = rtick;
      }
    }
    return { type, dUnitsCrossed, tick };
  }

  /** 0 on a beat or denominator unit, 1 halfway between, and so on. Negative past the last clean division. */
  subbeatLevel(rtick: number): number {
    let level = 0;
    let ticks = this.dUnitTicks;
    let remainder = rtick % ticks;
    while (remainder !== 0) {
      level++;
      if (ticks % 2 !== 0) return -level;
      ticks /= 2;
      remainder %= ticks;
    }
    return level;
  }

  strongestSubbeatLevelInRange(rtick1: number, rtick2: number): { level: number; tick: number | null } {
    for (let level = 0, ticks = this.dUnitTicks; ; ) {
      const first = Math.floor(rtick1 / ticks);
      const last = Math.floor((rtick2 - 1) / ticks); // -1 keeps the end out of the range.
      if (last > first) return { level, tick: last * ticks };
      level++;
      if (ticks % 2 !== 0) return { level: -level, tick: null };
      ticks /= 2;
    }
  }
}

function forceSplitSimple(isRest: boolean, start: BeatType, end: BeatType, beatsCrossed: number, strongest: BeatType): boolean {
  if (strongest === BeatType.SimpleStressed) {
    if (isRest) return true;
    if (start <= BeatType.SimpleStressed || end <= BeatType.SimpleStressed) return false;
    return !(start <= BeatType.SimpleUnstressed && end <= BeatType.SimpleUnstressed);
  }
  if (strongest === BeatType.SimpleUnstressed) {
    if (start <= BeatType.SimpleStressed && end <= BeatType.SimpleStressed) return false;
    if (start === BeatType.Subbeat || end === BeatType.Subbeat) return isRest || beatsCrossed > 1;
    return false;
  }
  return false;
}

function forceSplitCompound(isRest: boolean, start: BeatType, end: BeatType, dUnitsCrossed: number, strongest: BeatType): boolean {
  if (strongest === BeatType.CompoundStressed) {
    return forceSplitSimple(isRest, start, end, Math.floor(dUnitsCrossed / 3), BeatType.SimpleStressed);
  }
  if (strongest === BeatType.CompoundUnstressed) return false;
  if (strongest === BeatType.CompoundSubbeat) {
    if (start <= BeatType.CompoundUnstressed && end <= BeatType.CompoundUnstressed) return false;
    if (isRest && start > BeatType.CompoundUnstressed) return true;
    return forceSplitSimple(isRest, start, end, dUnitsCrossed, BeatType.SimpleUnstressed);
  }
  return forceSplitSimple(isRest, start, end, dUnitsCrossed, strongest);
}

function forceRhythmicSplit(isRest: boolean, start: BeatType, end: BeatType, dUnitsCrossed: number, strongest: BeatType, nominal: TimeSignature): boolean {
  // Nothing crosses a stressed beat in an irregular meter.
  if (strongest <= BeatType.SimpleStressed && !nominal.isTriple && !nominal.isDuple) return true;
  if (isRest && strongest <= BeatType.SimpleUnstressed && (nominal.numerator === 2 || nominal.isTriple)) return true;
  return nominal.isCompound
    ? forceSplitCompound(isRest, start, end, dUnitsCrossed, strongest)
    : forceSplitSimple(isRest, start, end, dUnitsCrossed, strongest);
}

function populateRhythmicList(list: Duration[], length: number, isRest: boolean, rtickStart: number, nominal: TimeSignature, maxDots: number): void {
  const rtickEnd = rtickStart + length;
  const startLevel = nominal.subbeatLevel(rtickStart);
  const endLevel = nominal.subbeatLevel(rtickEnd);
  const crossed = nominal.strongestSubbeatLevelInRange(rtickStart, rtickEnd);
  let rtickSplit = crossed.tick ?? 0;

  if (startLevel < 0 || endLevel < 0 || crossed.level < 0) {
    list.push(...toDurationList(length, maxDots > 0, maxDots));
    return;
  }

  let needToSplit = crossed.level < startLevel && crossed.level < endLevel;
  // Eighth, quarter, quarter... may cross unstressed beats.
  if (startLevel === endLevel && crossed.level === startLevel - 1) needToSplit = false;
  // So may sixteenth, eighth, eighth..., but not sixteenth, quarter, quarter...
  if (startLevel === endLevel && crossed.level === startLevel - 2) {
    const ticks = nominal.subbeatTicks(startLevel - 1);
    const past = rtickStart % ticks;
    needToSplit = ticks - past !== past;
  }

  if (!needToSplit && crossed.level === 0) {
    const startBeat = nominal.beatType(rtickStart);
    const endBeat = nominal.beatType(rtickEnd);
    const strongest = nominal.strongestBeatInRange(rtickStart, rtickEnd, startBeat <= BeatType.SimpleUnstressed);
    if (strongest.tick !== null) rtickSplit = strongest.tick;
    needToSplit = forceRhythmicSplit(isRest, startBeat, endBeat, strongest.dUnitsCrossed, strongest.type, nominal);
  }

  if (!needToSplit) {
    const single = longestFitting(length, maxDots);
    if (single && durationTicks(single) === length) {
      list.push(single);
      return;
    }
  }

  if (!(rtickStart < rtickSplit && rtickSplit < rtickEnd)) {
    list.push(...toDurationList(length, maxDots > 0, maxDots));
    return;
  }
  populateRhythmicList(list, rtickSplit - rtickStart, isRest, rtickStart, nominal, maxDots);
  populateRhythmicList(list, rtickEnd - rtickSplit, isRest, rtickSplit, nominal, maxDots);
}

function splitCompoundBeats(list: Duration[], length: number, isRest: boolean, rtickStart: number, nominal: TimeSignature, maxDots: number): void {
  const rtickEnd = rtickStart + length;
  const startBeat = nominal.beatType(rtickStart);
  const endBeat = nominal.beatType(rtickEnd);

  if (startBeat > BeatType.CompoundUnstressed) {
    // Starting off a compound beat, it must not run into the next one.
    const split = nominal.ticksToNextBeat(rtickStart);
    if (length > split) {
      populateRhythmicList(list, split, isRest, rtickStart, nominal, maxDots);
      splitCompoundBeats(list, length - split, isRest, rtickStart + split, nominal, maxDots);
      return;
    }
  }
  if (endBeat > BeatType.CompoundUnstressed) {
    // Ending off a compound beat, it must not reach back into the previous one.
    const split = nominal.ticksPastBeat(rtickEnd);
    if (length > split) {
      populateRhythmicList(list, length - split, isRest, rtickStart, nominal, maxDots);
      populateRhythmicList(list, split, isRest, rtickEnd - split, nominal, maxDots);
      return;
    }
  }
  populateRhythmicList(list, length, isRest, rtickStart, nominal, maxDots);
}

export interface BarInfo {
  /** The bar's real length, which a pickup makes shorter than the time signature. */
  ticks: number;
  nominal: TimeSignature;
}

/** toRhythmicDurationList, for one bar with no time stretch. */
export function toRhythmicDurationList(length: number, isRest: boolean, rtickStart: number, bar: BarInfo, maxDots: number): Duration[] {
  if (length <= 0) return [];
  const anacrusis = bar.ticks < bar.nominal.ticksPerMeasure;
  let start = rtickStart;
  if (anacrusis) {
    start += bar.nominal.ticksPerMeasure - bar.ticks;
  } else if (isRest && length === bar.ticks) {
    return [{ type: 'whole', dots: 0, measure: true }];
  }
  const list: Duration[] = [];
  if (bar.nominal.isCompound) splitCompoundBeats(list, length, isRest, start, bar.nominal, maxDots);
  else populateRhythmicList(list, length, isRest, start, bar.nominal, maxDots);
  return list;
}
