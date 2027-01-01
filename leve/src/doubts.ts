// The notes a converter was least sure of (item L23o of docs/LEVE.md), for the person to check them first. The converters
// say how sure they were of each note: homr in its MusicXML, <!-- sure: 0 to 1000 --> in each note (homr_patch.py), and
// the ones of audio in their MIDI, a sequencer-specific event before each note (confidence.py), both in
// tools/leve/conversao/servico. Here: which notes are under the limit, which notes of the score they are, and whether
// they are still there as the converter wrote them after the score is edited. Nothing here touches the page nor the
// engine: tests/unit/leveDoubts.test.ts.
import { badlyRead } from './badlyRead';
import type { Links } from './followed';

/** Under it a note is marked, by converter: chosen on one set of files with their truth and confirmed on another
 *  (docs/LEVE-REGISTRO.md, L23o, has the numbers). A converter whose confidence does not tell its errors is not here. */
export const LIMITS: Readonly<Record<string, number>> = { homr: 800, transkun: 980 };
/** Item L23o3: a page can be hard to read and still come out right, with a ring on every fourth note, and then the rings
 *  tell nothing apart. Where more than this part of a page's notes is under homr's limit, only the ones under the lower
 *  limit are marked; but not in a page read badly (BADLY_READ), where most of them are wrong, nor with a handful. */
export const CROWDED = { share: 0.15, more: 5, limit: 500 } as const;

/** A note as the converter wrote it. */
interface Written {
  /** Its measure and staff, from 0; -1 in a MIDI, which has none. */
  measure: number;
  staff: number;
  /** From the start of the measure (of the file, in a MIDI), in quarters. */
  at: number;
  pitch: number;
  /** As the file calls it; none in a MIDI. */
  voice: string;
  grace: boolean;
  doubtful: boolean;
}
/** A note of the score: its place in the music, then in the page (the units of the page's draw commands). */
export interface ScoreNote {
  measure: number;
  staff: number;
  /** From the start of the measure, and of the score, in quarters. */
  at: number;
  time: number;
  pitch: number;
  /** Its voice in the staff, from 0. */
  voice: number;
  grace: boolean;
  /** Which one it is, from 0, of the notes with all of this the same: a chord may have two in unison. */
  nth: number;
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** A line space of its staff there. */
  space: number;
}
/** A note to check: where it was in the score as converted. */
export type Doubt = Pick<ScoreNote, 'measure' | 'staff' | 'at' | 'pitch' | 'voice' | 'grace' | 'nth'> & {
  /** Another note of its staff had its pitch at its time (item L81): then it is only the one of its own voice. */
  unison: boolean;
};

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const inside = (xml: string, name: string): string | undefined => xml.match(new RegExp(`<${name}>\\s*([^<]*?)\\s*</${name}>`))?.[1];

function readXml(xml: string): Written[] {
  const notes: Written[] = [];
  /** By page of the original: how sure homr was of each symbol, and its notes. */
  const pages = new Map<number, { sures: number[]; notes: [note: Written, sure: number][] }>();
  let page = 0;
  let base = 0;
  let staves = 0;
  let measure = -1;
  let divisions = 1;
  let at = 0;
  let chord = 0;
  for (const m of xml.matchAll(/<part\s|<measure[\s>]|<divisions>\s*(\d+)|<staves>\s*(\d+)|<(note|backup|forward)\b[^>]*>([\s\S]*?)<\/\3>|<!--\s*imgpage:\s*(\d+) /g)) {
    const [token, division, staffCount, name, body = '', imgpage] = m;
    if (token.startsWith('<part')) {
      base += staves;
      staves = 1;
      measure = -1;
    } else if (token.startsWith('<measure')) {
      measure += 1;
      at = 0;
    } else if (imgpage) page = Number(imgpage);
    else if (division) divisions = Number(division);
    else if (staffCount) staves = Math.max(staves, Number(staffCount));
    else {
      const long = Number(inside(body, 'duration') ?? 0) / divisions;
      if (name !== 'note') {
        at += name === 'backup' ? -long : long;
        continue;
      }
      const start = /<chord\s*\/>/.test(body) ? chord : at;
      chord = start;
      at = Math.max(at, start + long);
      const sure = body.match(/<!--\s*sure:\s*(\d+)\s*-->/)?.[1];
      const of = pages.get(page) ?? { sures: [], notes: [] };
      pages.set(page, of);
      if (sure !== undefined) of.sures.push(Number(sure));
      const step = inside(body, 'step');
      if (!step || /<tie\b[^>]*type="stop"/.test(body)) continue;
      const pitch = 12 * (Number(inside(body, 'octave')) + 1) + STEPS[step] + Math.round(Number(inside(body, 'alter') ?? 0));
      const note = { measure, staff: base + Number(inside(body, 'staff') ?? 1) - 1, at: start, pitch, voice: inside(body, 'voice') ?? '1', grace: /<grace\b/.test(body), doubtful: false };
      notes.push(note);
      if (sure !== undefined) of.notes.push([note, Number(sure)]);
    }
  }
  for (const { sures, notes: all } of pages.values()) {
    const low = all.filter(([, sure]) => sure < LIMITS.homr).length;
    const crowded = low > CROWDED.more && low > CROWDED.share * all.length && !badlyRead(sures);
    for (const [note, sure] of all) note.doubtful = sure < (crowded ? CROWDED.limit : LIMITS.homr);
  }
  return notes;
}

/** The event before a note's: FF 7F, its length, "MDcf", the converter's letter and the confidence in two 7-bit bytes. */
const MARK = [0x4d, 0x44, 0x63, 0x66];
const LETTERS: Record<string, string> = { t: 'transkun' };

function readMidi(bytes: Uint8Array): Written[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const quarter = view.getUint16(12);
  const notes: Written[] = [];
  for (let p = 8 + view.getUint32(4); p + 8 <= bytes.length; ) {
    const end = Math.min(bytes.length, p + 8 + view.getUint32(p + 4));
    let i = p + 8;
    p = end;
    let time = 0;
    let running = 0;
    let doubtful = false;
    const number = () => {
      let value = 0;
      while (i < end) {
        const byte = bytes[i++];
        value = value * 128 + (byte & 127);
        if (byte < 128) break;
      }
      return value;
    };
    while (i < end) {
      time += number();
      const status = bytes[i] >= 128 ? bytes[i++] : running;
      if (status >= 0xf0) {
        const kind = status === 0xff ? bytes[i++] : -1;
        const size = number();
        if (kind === 0x7f && size === 7 && MARK.every((b, k) => bytes[i + k] === b)) {
          const limit = LIMITS[LETTERS[String.fromCharCode(bytes[i + 4])]] ?? 0;
          doubtful = bytes[i + 5] * 128 + bytes[i + 6] < limit;
        }
        i += size;
        continue;
      }
      // (a file that is not a MIDI after all)
      if (status < 128) break;
      running = status;
      const type = status >> 4;
      if (type === 9 && bytes[i + 1] > 0) {
        notes.push({ measure: -1, staff: -1, at: time / quarter, pitch: bytes[i], voice: '', grace: false, doubtful });
        doubtful = false;
      }
      i += type === 0xc || type === 0xd ? 1 : 2;
    }
  }
  return notes;
}

/** The notes of a converted file, or null when it has none to check. */
export function readWritten(file: ArrayBuffer): Written[] | null {
  const bytes = new Uint8Array(file);
  const midi = bytes.length > 14 && String.fromCharCode(...bytes.subarray(0, 4)) === 'MThd';
  const notes = midi ? readMidi(bytes) : readXml(new TextDecoder().decode(bytes));
  return notes.some((n) => n.doubtful) ? notes : null;
}

/** The notes of the score, just opened, that are the doubtful ones written. */
export function locate(written: Written[], score: ScoreNote[]): Doubt[] {
  const found = written[0]?.measure === -1 ? byOrder(written, score) : byPlace(written, score);
  const together = new Map<string, number>();
  const place = (n: ScoreNote) => `${n.measure} ${n.staff} ${Math.round(n.at * 480)} ${n.pitch}`;
  for (const note of score) together.set(place(note), (together.get(place(note)) ?? 0) + 1);
  return found
    .map((n) => ({ measure: n.measure, staff: n.staff, at: n.at, pitch: n.pitch, voice: n.voice, grace: n.grace, nth: n.nth, unison: together.get(place(n))! > 1 }))
    .sort(inOrder);
}
type Place = Pick<ScoreNote, 'measure' | 'staff' | 'at' | 'pitch'>;
export const inOrder = (a: Place, b: Place): number => a.measure - b.measure || a.at - b.at || a.staff - b.staff || b.pitch - a.pitch;

/** A MusicXML's: in their measure and staff, each the nearest of its pitch no other took (all are looked for, the sure
 *  ones too, so a doubtful one does not take the place of its neighbour). Of two in unison, the one of its voice (item
 *  L81): the import numbers the voices in its own way, told by the notes that are alone in their place. */
function byPlace(written: Written[], score: ScoreNote[]): ScoreNote[] {
  const free = new Map<string, ScoreNote[]>();
  for (const note of score) {
    const key = `${note.measure} ${note.pitch}`;
    if (!free.has(key)) free.set(key, []);
    free.get(key)!.push(note);
  }
  const voices = voicesOf(written, free);
  /** How much a note of the score looks like the one written, of several as near. */
  const alike = (note: Written, n: ScoreNote): number => {
    const own = voices.get(note.staff);
    const known = own?.get(note.voice);
    const voice = known === undefined ? (own && [...own.values()].includes(n.voice) ? 0 : 1) : known === n.voice ? 2 : 0;
    return voice * 2 + (n.grace === note.grace ? 3 : 0);
  };
  const found: ScoreNote[] = [];
  let left = written;
  // (in their own place first; then moved by the import, which fits a measure's notes in its time)
  for (const [away, anyStaff] of [[0.01, false], [Infinity, false], [Infinity, true]] as const) {
    left = left.filter((note) => {
      const notes = free.get(`${note.measure} ${note.pitch}`) ?? [];
      let best = -1;
      notes.forEach((n, i) => {
        if ((!anyStaff && n.staff !== note.staff) || Math.abs(n.at - note.at) > away) return;
        const nearer = best < 0 ? 1 : Math.abs(notes[best].at - note.at) - Math.abs(n.at - note.at);
        if (nearer > 0.01 || (nearer > -0.01 && alike(note, n) > alike(note, notes[best]))) best = i;
      });
      if (best < 0) return true;
      const [taken] = notes.splice(best, 1);
      if (note.doubtful) found.push(taken);
      return false;
    });
  }
  return found;
}

/** By staff, the voice of the score that each voice written became, as most of its notes that are alone in their place say. */
function voicesOf(written: Written[], free: Map<string, ScoreNote[]>): Map<number, Map<string, number>> {
  const here = new Map<string, number>();
  const place = (n: Written) => `${n.measure} ${n.staff} ${Math.round(n.at * 480)} ${n.pitch}`;
  for (const note of written) here.set(place(note), (here.get(place(note)) ?? 0) + 1);
  const votes = new Map<number, Map<string, number[]>>();
  for (const note of written) {
    if (here.get(place(note))! > 1) continue;
    const there = free.get(`${note.measure} ${note.pitch}`)?.filter((n) => n.staff === note.staff && Math.abs(n.at - note.at) <= 0.01) ?? [];
    if (there.length !== 1) continue;
    if (!votes.has(note.staff)) votes.set(note.staff, new Map());
    const of = votes.get(note.staff)!;
    if (!of.has(note.voice)) of.set(note.voice, []);
    const count = of.get(note.voice)!;
    count[there[0].voice] = (count[there[0].voice] ?? 0) + 1;
  }
  const most = (count: number[]) => count.reduce((best, n, voice) => (n > (count[best] ?? 0) ? voice : best), 0);
  return new Map([...votes].map(([staff, of]) => [staff, new Map([...of].map(([voice, count]) => [voice, most(count)]))]));
}

/** A MIDI's: the import puts its notes in measures and may stretch its time (a recording played by hand), but keeps the
 *  order of the notes of a pitch. Where it kept all of them, one is the other; from those, the time the import gave each
 *  moment of the file; and by it, which notes of the other pitches it left out. */
function byOrder(written: Written[], score: ScoreNote[]): ScoreNote[] {
  const pitches = new Map<number, [Written[], ScoreNote[]]>();
  const of = (pitch: number) => {
    if (!pitches.has(pitch)) pitches.set(pitch, [[], []]);
    return pitches.get(pitch)!;
  };
  for (const note of [...written].sort((a, b) => a.at - b.at)) of(note.pitch)[0].push(note);
  for (const note of [...score].sort((a, b) => a.time - b.time)) of(note.pitch)[1].push(note);
  const whole = [...pitches.values()].filter(([a, b]) => a.length === b.length);
  const times = whole.flatMap(([a, b]) => a.map((note, i) => [note.at, b[i].time])).sort((a, b) => a[0] - b[0]);
  const timeOf = (at: number): number => {
    let low = 0;
    let high = times.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (times[middle][0] < at) low = middle + 1;
      else high = middle;
    }
    const near = [times[low - 1], times[low]].filter(Boolean).sort((a, b) => Math.abs(a[0] - at) - Math.abs(b[0] - at))[0];
    return near ? near[1] + at - near[0] : at;
  };
  const found: ScoreNote[] = [];
  for (const [a, b] of pitches.values()) {
    if (!a.some((n) => n.doubtful) || !b.length) continue;
    const pairs = a.length === b.length ? a.map((_, i) => [i, i]) : pair(a.map((n) => timeOf(n.at)), b.map((n) => n.time));
    for (const [i, j] of pairs) if (a[i].doubtful) found.push(b[j]);
  }
  return found;
}

/** The pairs of two rows of times, in order, that leave the fewest alone and are nearest. */
function pair(a: number[], b: number[]): [number, number][] {
  /** (what a time left alone costs, in quarters) */
  const ALONE = 2;
  const cost = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (__, j) => (i && j ? 0 : (i + j) * ALONE)));
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      cost[i][j] = Math.min(cost[i - 1][j - 1] + Math.abs(a[i - 1] - b[j - 1]), cost[i - 1][j] + ALONE, cost[i][j - 1] + ALONE);
    }
  }
  const pairs: [number, number][] = [];
  for (let i = a.length, j = b.length; i && j; ) {
    if (cost[i][j] === cost[i - 1][j] + ALONE) i -= 1;
    else if (cost[i][j] === cost[i][j - 1] + ALONE) j -= 1;
    else pairs.push([(i -= 1), (j -= 1)]);
  }
  return pairs;
}

/** With instruments added, taken or moved: which staff of the score each staff as converted is, by the notes they share
 *  (`before`, all there were; `now`, all there are; `links`, as in `present`). Of staves with the same notes, in order. */
export function matchStaves(before: ScoreNote[], now: ScoreNote[], links: Links): Map<number, number> {
  const key = (measure: number, n: ScoreNote) => `${measure} ${Math.round(n.at * 480)} ${n.pitch}`;
  const then = new Map<string, number[]>();
  for (const note of before) {
    const at = key(note.measure, note);
    if (!then.has(at)) then.set(at, []);
    if (!then.get(at)!.includes(note.staff)) then.get(at)!.push(note.staff);
  }
  const shared = new Map<string, [was: number, is: number, notes: number]>();
  for (const note of now) {
    const measure = links[note.measure];
    if (measure === null || measure === undefined) continue;
    for (const was of then.get(key(measure, note)) ?? []) {
      const pair = `${was} ${note.staff}`;
      if (!shared.has(pair)) shared.set(pair, [was, note.staff, 0]);
      shared.get(pair)![2] += 1;
    }
  }
  const staves = new Map<number, number>();
  const taken = new Set<number>();
  for (const [was, is] of [...shared.values()].sort((a, b) => b[2] - a[2] || a[0] - b[0] || a[1] - b[1])) {
    if (staves.has(was) || taken.has(is)) continue;
    staves.set(was, is);
    taken.add(is);
  }
  return staves;
}

/** The note of the score each doubt is now, or null when it is no longer there as written (corrected, or its measure
 *  removed): `links` says which measure of the score as converted each one is; `staves`, which staff each staff is now,
 *  when they are not as they were (matchStaves). */
export function present(doubts: Doubt[], links: Links, notes: ScoreNote[], staves?: Map<number, number>): (ScoreNote | null)[] {
  const by = new Map<string, ScoreNote[]>();
  const key = (measure: number, staff: number | undefined, at: number, pitch: number) => `${measure} ${staff} ${Math.round(at * 480)} ${pitch}`;
  for (const note of notes) {
    const measure = links[note.measure];
    if (measure === null || measure === undefined) continue;
    const at = key(measure, note.staff, note.at, note.pitch);
    by.set(at, [...(by.get(at) ?? []), note]);
  }
  const all = (d: Doubt) => by.get(key(d.measure, staves ? staves.get(d.staff) : d.staff, d.at, d.pitch)) ?? [];
  const take = (d: Doubt, own: boolean) => {
    const fit = all(d).filter((n) => !own || (n.voice === d.voice && n.grace === d.grace));
    const note = fit.find((n) => n.nth === d.nth) ?? fit[0];
    // (two in unison are two notes)
    return note ? all(d).splice(all(d).indexOf(note), 1)[0] : null;
  };
  const found = doubts.map((d) => take(d, true));
  // (one that was alone there may have gone to another voice)
  return doubts.map((d, i) => found[i] ?? (d.unison ? null : take(d, false)));
}
