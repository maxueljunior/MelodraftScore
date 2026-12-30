// "Play and write" (item L71): a measure's sounds as the figures that are written, each where a reader expects it: a note
// that goes over a beat it would hide is written in two, tied. Times in ticks, 480 to a quarter.
import { oneFigure, type Sound } from './liveRhythm';

export interface Meter {
  /** The measure's length */
  ticks: number;
  num: number;
  den: number;
}
export type Op =
  /** What was in this stretch of the first voice gives place */
  | { k: 'clear'; staff: number; at: number; to: number }
  /** A chord, or a rest without pitches; a figure of num/den, from the tick `at` of the score */
  | { k: 'put'; staff: number; at: number; num: number; den: number; pitches: number[] }
  /** Three in the time of two, `ticks` long, before what goes in it */
  | { k: 'three'; staff: number; at: number; ticks: number }
  | { k: 'tie'; staff: number; from: number; to: number; pitch: number };

/** The metronome's beat: a quarter in 4/4, a half in 2/2, a dotted quarter in 6/8 */
export function beatOf({ num, den }: Meter): number {
  return den === 8 && num % 3 === 0 && num > 3 ? 720 : 1920 / den;
}
/** The beat a rhythm is read by: never longer than a quarter, but a dotted one */
export const readBeat = (meter: Meter): number => {
  const beat = beatOf(meter);
  return beat === 720 ? 720 : Math.min(480, beat);
};

/** Whether a note (or a rest) from `at`, inside its measure, is written with one figure */
function whole(at: number, ticks: number, meter: Meter, rest: boolean): boolean {
  if (!oneFigure(ticks)) return false;
  const beat = readBeat(meter);
  const inside = at % beat;
  const left = beat - inside;
  if (beat === 720) {
    if (!inside) return ticks <= 480 ? !rest || ticks !== 360 : ticks === 720 || (ticks === 1440 && !rest);
    return ticks <= left && (!rest || ticks <= 240);
  }
  const middle = meter.den === 4 && meter.num === 4 ? 960 : 0;
  const over = middle > 0 && at < middle && at + ticks > middle;
  if (rest) return inside ? ticks <= left && at % ticks === 0 : ticks <= beat ? !dotted(ticks) : !dotted(ticks) && at % ticks === 0;
  if (!inside) return ticks <= beat || (ticks % beat === 0 ? true : !over);
  if (ticks <= left) return true;
  return inside === 240 && ticks === 480 && !over;
}
const dotted = (ticks: number): boolean => oneFigure(ticks / 1.5) && !Number.isInteger(Math.log2(ticks / 15));

/** A length in the pieces it is written in */
export function pieces(at: number, ticks: number, meter: Meter, rest: boolean, thirds: number[]): { at: number; ticks: number }[] {
  const out: { at: number; ticks: number }[] = [];
  const beat = readBeat(meter);
  const end = at + ticks;
  while (at < end) {
    const third = thirds.includes(Math.floor(at / beat));
    const next = (Math.floor(at / beat) + 1) * beat;
    // (up to the next beat in three)
    let to = end;
    if (third) to = Math.min(end, next);
    else for (let b = next; b < end; b += beat) if (thirds.includes(b / beat)) to = Math.min(to, b);
    let long = to - at;
    if (!third && !whole(at, long, meter, rest)) {
      long = 0;
      for (let t = Math.min(to - at, 1920 * 1.5); t >= 60; t -= 60) {
        // The longest that hides no beat; what is after it must be possible too
        if (whole(at, t, meter, rest)) {
          long = t;
          break;
        }
      }
      if (!long) long = to - at;
    }
    out.push({ at, ticks: long });
    at += long;
  }
  return out;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const fraction = (ticks: number): { num: number; den: number } => {
  const g = gcd(ticks, 1920);
  return { num: ticks / g, den: 1920 / g };
};

/** What one staff's measure at `start` takes, `until` where it was played to; `last` is the figure before it, to tie from */
export function figures(staff: number, start: number, sounds: Sound[], thirds: number[], meter: Meter, until: number, last: number | null): { ops: Op[]; last: number | null } {
  const ops: Op[] = [{ k: 'clear', staff, at: start, to: start + until }];
  const beat = readBeat(meter);
  const three = new Set<number>();
  const put = (at: number, ticks: number, pitches: number[]): number[] =>
    pieces(at, ticks, meter, !pitches.length, thirds).map((piece) => {
      const b = Math.floor(piece.at / beat);
      const third = thirds.includes(b);
      if (third && !three.has(b)) {
        three.add(b);
        ops.push({ k: 'three', staff, at: start + b * beat, ticks: beat });
      }
      ops.push({ k: 'put', staff, at: start + piece.at, ...fraction(third ? piece.ticks * 1.5 : piece.ticks), pitches });
      return start + piece.at;
    });
  let at = 0;
  for (const sound of sounds) {
    if (sound.at > at) put(at, sound.at - at, []);
    const ticks = put(sound.at, sound.ticks, sound.pitches);
    if (last !== null) for (const pitch of sound.from) ops.push({ k: 'tie', staff, from: last, to: ticks[0], pitch });
    ticks.slice(1).forEach((to, i) => sound.pitches.forEach((pitch) => ops.push({ k: 'tie', staff, from: ticks[i], to, pitch })));
    last = ticks[ticks.length - 1];
    at = sound.at + sound.ticks;
  }
  if (at < until) {
    put(at, until - at, []);
    last = null;
  }
  return { ops, last: at < meter.ticks ? null : last };
}
