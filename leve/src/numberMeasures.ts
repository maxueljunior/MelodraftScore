// "Number every measure" of a converted score (item L49 of docs/LEVE.md), asked for while it is converted (convertFile.ts)
// or in the band under it (numberBar.ts): the style of Format > Style > Measure numbers, from 1 to the last measure, as
// one step to undo, by scripts of the plugins' interface (pluginRuntime.ts). The style is the score's: it is saved,
// printed and exported with it. A pickup is out of the count, as MuseScore's own (Measure::irregular): number 1 is the
// first whole measure; and so is the second half of a measure that a barline cuts in two (item L49b). Plain text in and out: tests/unit/leveNumberMeasures.test.ts.

/** The style's four values, in this order. */
const KEYS = ['showMeasureNumber', 'showMeasureNumberOne', 'measureNumberInterval', 'measureNumberSystem'] as const;
export type NumberStyle = [shown: boolean, one: boolean, every: number, bySystem: boolean];
/** On every measure, the first too; and as a score begins (styledef.cpp): at the start of each line but the first. */
const EVERY: NumberStyle = [true, true, 1, false];
export const AS_BEGUN: NumberStyle = [true, false, 5, true];

export const NUMBERS = `out.value = ${JSON.stringify(KEYS)}.map((key) => curScore.style.value(key));`;
export function readNumbers(answer: unknown): NumberStyle | null {
  if (!Array.isArray(answer) || answer.length !== KEYS.length) return null;
  const [shown, one, every, bySystem] = answer;
  return [!!shown, !!one, Number(every), !!bySystem];
}
export const onEvery = (style: NumberStyle): boolean => style.every((value, i) => value === EVERY[i]);

/** Numbers every measure, or puts the style back to `before`. */
export const setNumbers = (on: boolean, before: NumberStyle = AS_BEGUN): string => `
curScore.startCmd('Edit style');
${(on ? EVERY : before).map((value, i) => `curScore.style.setValue('${KEYS[i]}', ${value});`).join('\n')}
curScore.endCmd();
${NUMBERS}`;

const PART = /<part\s[^>]*>[\s\S]*?<\/part>/g;
// (not <measure-style>, of a rest of many measures)
const MEASURE = /<measure(?=[\s>/])[^>]*(?:\/>|(?<!\/)>[\s\S]*?<\/measure>)/g;
const number = (xml: string, name: string): number => Number(new RegExp(`<${name}>\\s*(\\d+)`).exec(xml)?.[1] ?? 0);

interface Bar {
  /** What its time signature asks for, and how long its music lasts, in quarters. */
  asked: number;
  has: number;
  /** The same for each staff; 0 with nothing, or with the rest of a whole measure, which lasts any time. */
  staves: number[];
  /** It has a note or a rest of a quarter or more: its notes were not read twice as short, by a beam too many (as in
   *  oddMeasures.ts). */
  slow: boolean;
  /** The music repeats, ends or begins another part of it there: a repeat, a double or a final barline. */
  opens: boolean;
  closes: boolean;
  /** Its barline sends the music back; and a volta begins in it. */
  back: boolean;
  volta: boolean;
  /** It is the first of a line of the original. */
  line: boolean;
  /** Item L78: it ends with the final barline; and it begins with a tempo. */
  ends: boolean;
  tempo: boolean;
}

function barsOf(part: string): Bar[] {
  let [divisions, asked, count] = [1, 0, 1];
  return [...part.matchAll(MEASURE)].map(([measure]) => {
    divisions = number(measure, 'divisions') || divisions;
    count = Math.max(count, number(measure, 'staves'));
    const beat = number(measure, 'beat-type');
    if (beat) asked = (number(measure, 'beats') * 4) / beat;
    const staves = Array<number>(count).fill(0);
    let [at, end, slow] = [0, 0, false];
    for (const [, name, body] of measure.matchAll(/<(note|backup|forward)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
      if (name === 'backup') at -= number(body, 'duration');
      else if (!/<chord\s*\/>/.test(body)) at += number(body, 'duration');
      end = Math.max(end, at);
      if (name !== 'note' || /<rest[^>]*\bmeasure="yes"/.test(body)) continue;
      slow ||= number(body, 'duration') >= divisions;
      const staff = (number(body, 'staff') || 1) - 1;
      staves[staff] = Math.max(staves[staff] ?? 0, at / divisions);
    }
    const barlines = [...measure.matchAll(/<barline\b([^>]*)>([\s\S]*?)<\/barline>/g)];
    const marked = (left: boolean): boolean =>
      barlines.some(([, where, bar]) => /location="left"/.test(where) === left && /<repeat\b|<bar-style>\s*(?:light|heavy)-(?:light|heavy)/.test(bar));
    return {
      asked,
      has: end / divisions,
      staves,
      slow,
      opens: marked(true),
      closes: marked(false),
      back: /<repeat\b[^>]*direction="backward"/.test(measure),
      volta: /<ending\b[^>]*type="start"/.test(measure),
      line: /<print\b[^>]*\bnew-(?:system|page)="yes"/.test(measure),
      ends: barlines.some(([, where, bar]) => !/location="left"/.test(where) && /<bar-style>\s*light-heavy/.test(bar) && !/<repeat\b/.test(bar)),
      tempo: /<metronome[\s>]|<sound\s[^>]*\btempo=/.test(measure.slice(0, measure.search(/<note[\s>]|$/))),
    };
  });
}

/** Of the measures with music under one time signature, the least part that fills it for the short ones to be told: with
 *  less, it is the signature that was read wrong (as in oddMeasures.ts). */
const ENOUGH = 0.5;
const same = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;

/** The measures that are not counted, by their place. The converter does not say any:
 *  - the first one, when it is a pickup: shorter than its time signature in every part, before one that is not. (Two short
 *    ones are a page read badly: the first is counted, and measureBar.ts asks about both.)
 *  - item L49b, the second half of a measure cut in two by a repeat, a double barline or the end of a line;
 *  - and a pickup further on, after one of those barlines, which the end of its part completes;
 *  - item L78, the pickup of a movement after the first, which begins with a tempo after a final barline: as the first one's,
 *    its end does not have to complete it.
 *  A measure is also short when a note of it was not read, and out of the count it would make every number after it wrong:
 *  so the two halves have to be as long on every staff with music, and to fill the time signature exactly. */
function uncounted(parts: Bar[][]): Set<number> {
  const all = Array.from({ length: Math.max(0, ...parts.map((part) => part.length)) }, (_, m) => {
    const here = parts.flatMap((part) => part[m] ?? []);
    const asked = Math.max(...here.map((bar) => bar.asked));
    const lengths = here.flatMap((bar) => bar.staves).filter((long) => long > 0);
    return {
      asked,
      short: here.some(({ has }) => has > 0) && here.every(({ has }) => has < asked),
      music: lengths.length > 0,
      full: lengths.some((long) => long > asked - 1e-6),
      /** How long it is where all its staves agree and it is short; else 0. */
      half: lengths.length && lengths[0] < asked - 1e-6 && lengths.every((long) => same(long, lengths[0])) ? lengths[0] : 0,
      slow: here.some((bar) => bar.slow),
      opens: here.some((bar) => bar.opens),
      closes: here.some((bar) => bar.closes),
      back: here.some((bar) => bar.back),
      volta: here.some((bar) => bar.volta),
      line: here.some((bar) => bar.line),
      ends: here.some((bar) => bar.ends),
      tempo: here.some((bar) => bar.tempo),
    };
  });
  const partial = (m: number): boolean => !!all[m]?.music && !all[m].full;
  const begins = (m: number): boolean => all[m].opens || all[m - 1].closes;
  const fills = (a: number, b: number): boolean =>
    all[a].half > 0 && all[b].half > 0 && all[a].asked === all[b].asked && same(all[a].half + all[b].half, all[a].asked);
  /** Two measures read twice as short fill one too, always: halves as long as each other have to show they are not that.
   *  And a measure repeated all alone is no half of another. */
  const alone = (m: number): boolean => all[m].opens && all[m].back;
  const complete = (a: number, b: number): boolean =>
    fills(a, b) && !alone(a) && !alone(b) && (!same(all[a].half, all[b].half) || all[a].slow || all[b].slow);
  /** Two halves that are not one measure: the last ones of two voltas, after a pickup of half a measure, are as long and
   *  fill it too. (The voltas may not have been read: then it is the pickup that tells.) */
  const voltas = (m: number): boolean => {
    if (all[m].volta) return true;
    if (!all[m - 1].back || all[m].opens) return false;
    let from = m - 1;
    while (from > 0 && !all[from].opens && !all[from - 1].closes) from -= 1;
    return from < m - 1 && fills(from, m - 1);
  };
  /** One measure in two, with a barline between that says so. */
  const cut = (m: number): boolean => m > 0 && m < all.length && begins(m) && complete(m - 1, m);
  const trusted = all.map(() => false);
  for (let from = 0, to = 0; from < all.length; from = to) {
    while (to < all.length && all[to].asked === all[from].asked) to += 1;
    const played = all.slice(from, to).flatMap((bar, i) => (bar.music ? [from + i] : []));
    if (played.filter((m) => all[m].full || cut(m) || cut(m + 1)).length >= ENOUGH * played.length) trusted.fill(true, from, to);
  }

  const out = new Set<number>();
  if (all[0]?.short && !all[1]?.short) out.add(0);
  for (let m = 1; m < all.length; m += 1) {
    if (!all[m].half || !trusted[m]) continue;
    if (all[m - 1].ends && all[m].tempo && !all[m + 1]?.short) {
      out.add(m);
      continue;
    }
    // (a half completes one measure only: the one before it, when that is not a half already used)
    if (fills(m - 1, m)) {
      if (complete(m - 1, m) && !out.has(m - 1) && (begins(m) || all[m].line) && !voltas(m)) out.add(m);
    } else if (begins(m) && !partial(m - 1) && !partial(m + 1)) {
      let end = m + 1;
      while (end < all.length - 1 && !all[end].closes && !all[end + 1].opens) end += 1;
      if (end < all.length && complete(m, end) && !partial(end - 1)) out.add(m);
    }
  }
  return out;
}

/** The converter's MusicXML with its measures counted from 1 to the last (MusicXmlParserPass2::measure takes their numbers
 *  as they are written). One out of the count has the number of the one before it, which that parser expects. */
export function countMeasures(xml: string): string {
  const out = uncounted((xml.match(PART) ?? []).map(barsOf));
  return xml.replace(PART, (part) => {
    let [place, count] = [0, 0];
    return part.replace(/<measure(?=[\s>/])([^>]*?)(\/?)>/g, (_tag, given: string, end: string) => {
      const others = given.replace(/\s(?:number|implicit)="[^"]*"/g, '');
      const skip = out.has(place);
      if (!skip) count += 1;
      place += 1;
      return `<measure number="${count}"${skip ? ' implicit="yes"' : ''}${others}${end}>`;
    });
  });
}
