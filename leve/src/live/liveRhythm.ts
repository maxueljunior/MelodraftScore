// "Play and write" (item L71 of docs/LEVE.md): what was played in a measure, with the metronome, as notes with their
// durations. Nobody plays exactly on time, so each beat is read as the simplest rhythm that explains when its keys went
// down: a rhythm hardly ever written has to fit much better than a common one. How early or late the player is goes on
// from note to note, so a hand that drags is still read right. Times are in ticks (480 to a quarter), 0 at the measure's
// start; nothing here knows about the page or the score.

/** A key as it was played */
export interface Key {
  pitch: number;
  /** When it went down, and up again (null while it is held), in ticks from the start of the measure being read */
  on: number;
  off: number | null;
  /** 0, or 1 for the lower staff of two */
  staff: number;
}
export interface Bar {
  /** Its length, and the metronome's beat: a quarter in 4/4 (480), a dotted one in 6/8 (720) */
  ticks: number;
  beat: number;
  /** The milliseconds a tick takes at the speed played */
  ms: number;
}
export interface Choices {
  /** The shortest note written: 4 a quarter, 8 an eighth, 16, 32 */
  least: number;
  triplets: boolean;
}
/** What goes in a staff: a chord, for `ticks` from `at`. `from` are its pitches held from the chord before it, which are tied */
export interface Sound {
  at: number;
  ticks: number;
  pitches: number[];
  from: number[];
}
export interface Read {
  /** Each staff's sounds in order, with nothing (a rest) between them */
  staves: Sound[][];
  /** The beats of each staff divided in three */
  thirds: number[][];
  /** The keys that belong to the next measure: pressed a little before its first beat, or still held into it */
  next: Key[];
}

const QUARTER = 480;
/** The numbers the reading goes by, tuned on the pieces of tools/leve/tocar/pecas.mjs kept for that */
export const TUNE = {
  /** How far from its time a key is expected, in milliseconds */
  spread: 28,
  /** How much further away one is thought of as an accident, not as another rhythm */
  tail: 6.75,
  /** The keys of a chord come this close together */
  chord: 44,
  /** And two keys this close are hardly two notes one after the other */
  apart: 61,
  /** How fast how early or late the player is follows what is heard */
  follow: 0.25,
  /** How much a rhythm's rarity counts */
  rare: 1.63,
  /** How likely the first beat of a measure is to have a note */
  first: 0.6,
  /** What letting go before a note's end costs, and what each rest does */
  early: 5.2,
  rest: 1.35,
};
/** After the barline, the reading waits this long (in milliseconds) for what tells whose the last key is */
export const WAIT_MS = 140;

/** What each rhythm of a quarter costs, by the sixteenths that have a note (1 the first, 2 the second, 4, 8) */
const FOURS = [0, 0, 3.2, 2.6, 0.9, 0.15, 3.2, 1.5, 2.4, 1.1, 3, 2.4, 2, 1.1, 2.6, 0.7];
/** And divided in three (1 the first, 2 the second, 4 the third) */
const THREES = [0, 0, 5, 3.4, 4, 2.6, 3.4, 1.9];

interface Path {
  cost: number;
  drift: number;
  /** The drift at the barline */
  now: number;
  at: number[];
  /** Of the beat it is in: which, its division, and the parts of it that have a note */
  beat: number;
  thirds: boolean;
  mask: number;
  /** Beats in three so far, and the last beat's */
  three: number[];
  first: number;
}

/** Whether a note of this many ticks is written with one figure: 0, 1 or 2 dots */
export function oneFigure(ticks: number, least = 32): boolean {
  for (let base = 4 * QUARTER; base >= (4 * QUARTER) / least; base /= 2) {
    if (ticks === base || ticks === base * 1.5) return true;
  }
  return false;
}

export class Rhythm {
  /** How late the player is, in milliseconds, as last heard */
  drift = 0;
  /** How much of what was played is in three: a beat in three is likelier after one */
  private three = 0;
  readonly choices: Choices;
  constructor(choices: Choices) {
    this.choices = choices;
  }

  /** What the beat's rhythm costs */
  private price(path: Path, bar: Bar): number {
    if (path.thirds) return THREES[path.mask] + (path.three.includes(path.beat - 1) ? -1.6 : 0) - 0.8 * this.three;
    if (bar.beat === 720) {
      // (three eighths: their sixteenths are rarer)
      let cost = 0;
      for (let i = 0; i < 12; i += 1) if (path.mask & (1 << i)) cost += i % 4 === 0 ? 0.1 : i % 2 === 0 ? (path.mask & (1 << (i - 2)) ? 0.7 : 1.8) : 2.6;
      return cost;
    }
    let cost = 0;
    const parts = bar.beat / (QUARTER / 8);
    // (each quarter of the beat, and its thirty-seconds)
    for (let q = 0; q < parts / 8; q += 1) {
      let four = 0;
      for (let i = 0; i < 4; i += 1) {
        if (path.mask & (1 << (q * 8 + 2 * i))) four |= 1 << i;
        if (path.mask & (1 << (q * 8 + 2 * i + 1))) cost += path.mask & (1 << (q * 8 + 2 * i)) ? 1.6 : 3.5;
      }
      cost += FOURS[four];
    }
    return cost;
  }

  /** Where each key of a measure belongs, the last ones maybe in the next measure (at `bar.ticks`) */
  private places(keys: Key[], bar: Bar): Path {
    const { least, triplets } = this.choices;
    const fine = Math.max(QUARTER / 8, (4 * QUARTER) / least);
    const third = bar.beat === 720 || bar.beat < QUARTER ? 0 : bar.beat / 3;
    let paths: Path[] = [{ cost: 0, drift: this.drift, now: this.drift, at: [], beat: -1, thirds: false, mask: 0, three: [], first: 0 }];
    keys.forEach((key, k) => {
      const time = key.on * bar.ms;
      const grown = new Map<string, Path>();
      for (const path of paths) {
        const heard = time - path.drift;
        const last = k ? path.at[k - 1] : -1;
        // (the places around it, on either division)
        const near = new Set<number>();
        const about = heard / bar.ms;
        for (let i = -2; i <= 2; i += 1) near.add((Math.round(about / fine) + i) * fine);
        if (triplets && third) for (let i = -1; i <= 1; i += 1) near.add((Math.round(about / third) + i) * third);
        if (last >= 0) near.add(last);
        for (const at of near) {
          // (past the barline only to tell whose the last keys of the measure are)
          if (at < 0 || at > bar.ticks + bar.beat || at < last) continue;
          const off = heard - at * bar.ms;
          let cost = path.cost + (TUNE.tail * Math.log(1 + (off * off) / (2 * TUNE.spread ** 2 * TUNE.tail)));
          let { first } = path;
          if (at === last) {
            // A chord: its keys close together, and never the same key twice
            const gap = (key.on - keys[first].on) * bar.ms;
            if (sameKey(keys, first, k)) continue;
            cost += (gap * gap) / (2 * TUNE.chord ** 2) - (gap < 12 ? 0.4 : 0);
          } else {
            first = k;
            // (two keys at once in different places: a chord cut in two)
            const gap = k ? (key.on - keys[k - 1].on) * bar.ms : 99;
            if (k && gap < TUNE.apart) cost += ((TUNE.apart - gap) / 18) ** 2;
          }
          const next: Path = { ...path, cost, first, at: [...path.at, at], drift: path.drift + TUNE.follow * clamp(off, 60) };
          if (at < bar.ticks) next.now = next.drift;
          if (at === 0 || at === bar.ticks) next.cost -= at === last ? 0 : TUNE.first;
          {
            const beat = Math.floor(at / bar.beat);
            const inside = at - beat * bar.beat;
            const onFine = inside % fine === 0;
            const onThird = !!third && triplets && inside % third === 0;
            if (beat !== path.beat) {
              if (path.beat >= 0) next.cost += TUNE.rare * this.price(path, bar);
              next.three = path.thirds ? [...path.three, path.beat] : path.three;
              for (const thirds of onFine && onThird ? [false, true] : [onThird]) keep(grown, { ...next, beat, thirds, mask: bit(inside, thirds, third) });
              continue;
            }
            if (path.thirds ? !onThird : !onFine) continue;
            next.mask |= bit(inside, path.thirds, third);
          }
          keep(grown, next);
        }
      }
      paths = [...grown.values()].sort((a, b) => a.cost - b.cost).slice(0, 120);
    });
    for (const path of paths) {
      if (path.beat >= 0) path.cost += TUNE.rare * this.price(path, bar);
      if (path.thirds) path.three = [...path.three, path.beat];
    }
    return paths.sort((a, b) => a.cost - b.cost)[0];
  }

  /** Reads a measure from what was played until a little after its end (WAIT_MS) */
  read(played: Key[], bar: Bar, staves: number): Read {
    // (what was held into this measure has its place already: its start)
    const held = played.filter((key) => key.on === -Infinity);
    const keys = played.filter((key) => key.on > -Infinity).sort((a, b) => a.on - b.on);
    const path = this.places(keys, bar);
    this.drift = path.now;
    const beats = new Set(path.at.filter((at) => at < bar.ticks).map((at) => Math.floor(at / bar.beat))).size;
    if (beats) this.three += 0.3 * (path.three.filter((beat) => beat * bar.beat < bar.ticks).length / beats - this.three);
    const late = this.drift / bar.ms;
    const next: Key[] = [];
    const out: Read = { staves: [], thirds: [], next };
    for (let staff = 0; staff < staves; staff += 1) {
      const chords: { at: number; keys: Key[] }[] = [];
      // Held over the barline: tied, but not for a finger that let go a little late
      const fresh = keys.map((key, k) => (key.staff === staff ? path.at[k] : -1)).filter((at) => at >= 0);
      const first = fresh[0] ?? bar.ticks;
      const room = first ? first : (fresh.find((at) => at > 0) ?? bar.ticks);
      const least = Math.max(110 / bar.ms, first ? 0.4 * Math.min(first, bar.beat) : Math.max(0.6 * room, 0.45 * QUARTER));
      const ties = held.filter((key) => key.staff === staff && (key.off === null || key.off - late >= least) && !keys.some((k, i) => path.at[i] === 0 && k.staff === staff && k.pitch === key.pitch));
      if (ties.length) chords.push({ at: 0, keys: ties });
      keys.forEach((key, k) => {
        if (key.staff !== staff) return;
        if (path.at[k] >= bar.ticks) return void next.push({ ...key, on: key.on - bar.ticks, off: key.off === null ? null : key.off - bar.ticks });
        const same = chords[chords.length - 1];
        if (same?.at === path.at[k]) same.keys.push(key);
        else chords.push({ at: path.at[k], keys: [key] });
      });
      const three = path.three.filter((beat) => chords.some((c) => c.at >= beat * bar.beat && c.at < (beat + 1) * bar.beat && c.at % (bar.beat / 3) === 0 && c.at % fineOf(this.choices) !== 0));
      out.thirds.push(three.filter((beat) => beat * bar.beat < bar.ticks));
      out.staves.push(this.lengths(chords, bar, three, late, next));
    }
    return out;
  }

  /** How long each chord is written: up to the next one, but where the keys were clearly let go before */
  private lengths(chords: { at: number; keys: Key[] }[], bar: Bar, three: number[], late: number, next: Key[]): Sound[] {
    const sounds: Sound[] = [];
    let over: Key[] = [];
    chords.forEach((chord, i) => {
      const to = chords[i + 1]?.at ?? bar.ticks;
      const room = to - chord.at;
      const from = over.map((key) => key.pitch);
      const all = [...chord.keys.filter((key) => !from.includes(key.pitch)), ...over];
      // When its keys went up: against when they went down, or against the beat for the ones held from before
      const ups = all.map((key) => {
        if (key.off === null) return Infinity;
        return key.on === -Infinity || over.includes(key) ? key.off - late : chord.at + (key.off - key.on);
      });
      const up = middle(ups);
      let ticks = room;
      if (up < to) ticks = this.length(chord.at, up - chord.at, room, bar, three);
      sounds.push({ at: chord.at, ticks, pitches: all.map((key) => key.pitch).sort((a, b) => a - b), from: [...from, ...chord.keys.filter((key) => key.on === -Infinity).map((key) => key.pitch)] });
      // Held on under what comes next: tied to it, when it is more than a finger that lets go late
      const after = chords[i + 1];
      const nextRoom = after ? (chords[i + 2]?.at ?? bar.ticks) - after.at : 0;
      over = after ? all.filter((key, j) => ups[j] - to >= Math.max(0.6 * nextRoom, 0.45 * QUARTER, 130 / bar.ms) && !after.keys.some((k) => k.pitch === key.pitch)) : [];
      if (!after && chord.at + ticks === bar.ticks) {
        all.forEach((key, j) => {
          // (still held at the barline: how long it goes on is known in the next measure)
          if (ups[j] === Infinity || ups[j] - bar.ticks > Math.max(0.4 * QUARTER, 130 / bar.ms)) next.push({ ...key, on: -Infinity, off: key.off === null ? null : key.off - bar.ticks });
        });
      }
    });
    return sounds;
  }

  /** The length written for keys held `held` ticks, with `room` until the next ones */
  private length(at: number, held: number, room: number, bar: Bar, three: number[]): number {
    const inThree = three.includes(Math.floor(at / bar.beat));
    const unit = inThree ? bar.beat / 3 : fineOf(this.choices);
    let best = room;
    let least = Infinity;
    for (let ticks = unit; ticks <= room; ticks += unit) {
      const rest = room - ticks;
      const end = at + ticks;
      const ratio = Math.max(0.02, held / ticks);
      let cost = ratio < 0.8 ? TUNE.early * Math.log(0.8 / ratio) ** 2 : ratio > 1.1 ? 14 * Math.log(ratio / 1.1) ** 2 : 0;
      if (rest) {
        // A rest is written when it is plain: a short one, or one that starts off the beat, needs a key that was clearly up
        const inside = end % bar.beat;
        const part = bar.beat === 720 ? QUARTER / 2 : bar.beat;
        cost += TUNE.rest * (rest < QUARTER / 2 ? 3.2 : rest < QUARTER ? 1 : 0.6);
        if (inside % part) cost += inside % (QUARTER / 2) ? 1.6 : inThree ? 0.8 : 0.4;
        if (rest * bar.ms < 140) cost += 2;
        if (!oneFigure(ticks, this.choices.least) && !inThree) cost += 1.2;
        else if (ticks % QUARTER && ticks > QUARTER) cost += 0.5;
      }
      if (cost < least) [best, least] = [ticks, cost];
    }
    return best;
  }
}

const fineOf = ({ least }: Choices): number => Math.max(QUARTER / 8, (4 * QUARTER) / least);
const clamp = (v: number, most: number): number => Math.max(-most, Math.min(most, v));
const bit = (inside: number, thirds: boolean, third: number): number => 1 << Math.round(thirds ? inside / third : inside / (QUARTER / 8));
const sameKey = (keys: Key[], first: number, k: number): boolean => {
  for (let i = first; i < k; i += 1) if (keys[i].pitch === keys[k].pitch && keys[i].staff === keys[k].staff) return true;
  return false;
};
const middle = (values: number[]): number => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
/** The cheapest of the paths that are at the same place */
function keep(paths: Map<string, Path>, path: Path): void {
  const id = `${path.at[path.at.length - 1]} ${path.thirds} ${path.mask} ${path.three.length ? path.three[path.three.length - 1] : ''} ${Math.round(path.drift / 8)}`;
  const known = paths.get(id);
  if (!known || known.cost > path.cost) paths.set(id, path);
}
