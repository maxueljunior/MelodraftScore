// Item L10q18: a date read from a text by a format, as Qt reads it for Date.fromLocaleString, fromLocaleDateString and
// fromLocaleTimeString of a user's plugin: QDateTimeParser (qtbase 6.10.2 src/corelib/time/qdatetimeparser.cpp) as
// QLocale::toDateTime, toDate and toTime use it: the whole text in the format, nothing left to complete (a field that Qt
// would call "intermediate", as one digit for "dd", is an error here as there).
import { qtLocalTime, qtUtcOffset } from './qmlValues';

/** What the parser needs of a locale */
export interface DateNames {
  am: string;
  pm: string;
  /** The names of the months (January first) and the days (Monday first), long and short */
  months: [string[], string[]];
  days: [string[], string[]];
  /** A number written with the locale's digits or 0 to 9; null when it is not one */
  integer: (digits: string) => number | null;
  /** The names of the local time zone, as the dates' texts write them ("UTC-0300") */
  zones: string[];
}
/** The kinds of the format's fields, by their letters (QDateTimeParser::Section); `count`: how many letters, or for
 *  "ap" whether the text is as the locale has it (0), in lower (1) or in upper case (2) */
type Kind = 'ap' | 'z' | 's' | 'm' | 'h' | 'H' | 't' | 'd' | 'M' | 'yyyy' | 'yy' | 'ddd' | 'dddd';
interface Field { kind: Kind; count: number }
type Known = Set<Kind>;

// --- Qt's calendar: no year 0 (the year before 1 is -1), the week from Monday (1) to Sunday (7)

const DAY = 86_400_000;
const jsYear = (year: number): number => (year < 0 ? year + 1 : year);
const utcDay = (year: number, month: number, day: number): number => new Date(0).setUTCFullYear(jsYear(year), month - 1, day);
const isLeap = (year: number): boolean => new Date(utcDay(year, 2, 29)).getUTCMonth() === 1;
const daysIn = (month: number, year: number): number => (!year || month < 1 || month > 12 ? 0 : month === 2 ? (isLeap(year) ? 29 : 28) : 30 | ((month & 1) ^ (month >> 3)));
const isDate = (year: number, month: number, day: number): boolean => day > 0 && day <= daysIn(month, year);
/** 0 for a date that is not one */
const weekDayOf = (year: number, month: number, day: number): number => (isDate(year, month, day) ? new Date(utcDay(year, month, day)).getUTCDay() || 7 : 0);
const mod = (n: number, by: number): number => ((n % by) + by) % by;
const nearest = (sought: number, held: number): number => {
  const diff = sought - held;
  return diff < -3 ? diff + 7 : diff > 3 ? diff - 7 : diff;
};
function weekDayWithinMonth(year: number, month: number, day: number, weekDay: number): number {
  const last = daysIn(month, year);
  const near = last > 1 ? Math.min(Math.max(1, day), last) : Math.max(1, day);
  const d = near + nearest(weekDay, weekDayOf(year, month, near));
  return d <= 0 ? d + 7 : last > 0 && d > last ? d - 7 : d;
}
/** QGregorianCalendar::matchCenturyToWeekday: the year of another century, with the same last two digits, where the day
 *  falls on `weekDay`; 0 for none */
function matchCentury(year: number, month: number, day: number, weekDay: number): number {
  if (isDate(year, month, day)) {
    const diff = mod(weekDayOf(year, month, day) - weekDay, 7);
    if (!diff) return year;
    const century = mod(Math.floor((year - (month < 3 ? 1 : 0)) / 100), 4);
    if (mod(diff * 4 + century, 7) < 4) {
      const other = year + ((Math.floor((diff + 3) / 2) % 4) - 1) * 100;
      if (weekDayOf(other, month, day) === weekDay) return other;
    }
  } else if (month === 2 && day === 29 && year % 100 === 0) {
    const century = mod(year / 100, 4);
    const other = year + (century === 1 ? -100 : (4 - century) * 100);
    if (weekDayOf(other, month, day) === weekDay) return other;
  }
  return 0;
}

/** actualDate: the date of what is known so far, its other parts changed so that they agree; null when it is not one.
 *  Two digits of a year are of 1900 to 1999 (QLocale::DefaultTwoDigitBaseYear), unless the day of the week says another
 *  century */
function actualDate(known: Known, year: number, yy: number, month: number, day: number, weekDay: number): [number, number, number] | null {
  const date = (y: number, m: number, d: number): [number, number, number] | null => (isDate(y, m, d) ? [y, m, d] : null);
  if (isDate(year, month, day) && year % 100 === yy && weekDayOf(year, month, day) === weekDay) return [year, month, day];
  const has = { yyyy: known.has('yyyy'), yy: known.has('yy'), M: known.has('M'), d: known.has('d'), week: known.has('ddd') || known.has('dddd') };
  const given = isDate(year, month, day);
  if (year % 100 !== yy && has.yy) {
    year = 1900 + yy;
    has.yyyy = false;
  }
  if (!given && !has.yyyy && !has.yy && has.d && has.M && !isLeap(year) && day > daysIn(month, year)) {
    let leap = year + 1;
    while (!isLeap(leap) && leap < year + 47) leap++;
    if (day <= daysIn(month, leap)) year = leap;
  }
  let last = has.M ? daysIn(month, has.yyyy || has.yy ? year : 2000) : 0;
  if (last && has.yyyy && has.week) last += (weekDay - weekDayOf(year, month, 1) - last) % 7;
  if (last && day > last && !has.d) day = last;
  const at = weekDayOf(year, month, day);
  if (!at || (has.d && has.M && has.yyyy) || at === weekDay || !has.week) return date(year, month, day);
  if (!has.d) return date(year, month, weekDayWithinMonth(year, month, day, weekDay));
  if (!has.M) {
    for (let m = 1; m < 12; m++) {
      for (const other of [month - m, month + m]) if (weekDayOf(year, other, day) === weekDay) return [year, other, day];
    }
  }
  if (!has.yyyy) {
    if (has.yy) return date(matchCentury(year, month, day, weekDay) || year, month, day);
    for (let y = 1; y < 12; y++) for (const other of [year - y, year + y]) if (weekDayOf(other, month, day) === weekDay) return [other, month, day];
  }
  return date(year, month, day);
}

// --- The format

/** unquote: a separator without its quotes ("\'" between quotes is a quote) */
function unquote(text: string): string {
  let out = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== "'") out += text[i];
    else if (!quoted) quoted = true;
    else if (out && text[i - 1] === '\\') out = `${out.slice(0, -1)}'`;
    else quoted = false;
  }
  return out;
}
/** parseFormat: the fields, and the texts before each one and after the last */
function fieldsOf(format: string, day: boolean, time: boolean): { fields: Field[]; between: string[] } {
  const fields: Field[] = [];
  const between: string[] = [];
  let quoted = false;
  let from = 0;
  for (let i = 0; i < format.length; i++) {
    const c = format[i];
    if (c === "'") {
      if (!quoted) quoted = true;
      else if (format[i - 1] !== '\\') quoted = false;
      continue;
    }
    if (quoted) continue;
    const run = (most: number): number => {
      let n = 1;
      while (n < most && format[i + n] === c) n++;
      return n;
    };
    let field: Field | null = null;
    let used = 0;
    if (time && 'Hhms'.includes(c)) field = { kind: c as Kind, count: (used = run(2)) };
    else if (time && c === 'z') {
      used = run(3);
      field = { kind: 'z', count: used < 3 ? 1 : 3 };
    } else if (time && (c === 'a' || c === 'A')) {
      const p = format[i + 1];
      used = p === 'p' || p === 'P' ? 2 : 1;
      field = { kind: 'ap', count: used === 2 && (c === 'A') !== (p === 'P') ? 0 : c === 'A' ? 2 : 1 };
    } else if (day && c === 'y') {
      used = run(4);
      if (used === 3) used = 2;
      if (used > 1) field = { kind: used === 4 ? 'yyyy' : 'yy', count: used };
    } else if (day && (c === 'M' || c === 'd')) {
      used = run(4);
      field = { kind: c === 'M' ? 'M' : used === 4 ? 'dddd' : used === 3 ? 'ddd' : 'd', count: used };
    } else if (day && time && c === 't') field = { kind: 't', count: (used = run(4)) };
    if (!field) continue;
    fields.push(field);
    between.push(unquote(format.slice(from, i)));
    i += used - 1;
    from = i + 1;
  }
  between.push(unquote(format.slice(from)));
  // ("h" without AM or PM is of 24 hours)
  if (!fields.some((f) => f.kind === 'ap')) for (const f of fields) if (f.kind === 'h') f.kind = 'H';
  return { fields, between };
}
/** matchesSeparator: how much of the text's start `separator` takes (a space stands for any other space); -1 for none */
function separated(text: string, separator: string): number {
  if (text.startsWith(separator)) return separator.length;
  const space = (c: string): boolean => /^[ \x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]$/.test(c);
  const given = [...text];
  let used = 0;
  for (const [i, c] of [...separator].entries()) {
    const g = given[i];
    if (g === undefined || (g !== c && !(space(c) && space(g)))) return -1;
    used += g.length;
  }
  return used;
}

// --- The fields

type Read = { value: number; used: number } | null;
/** QChar::toLower, one letter for one (İ is i) */
const lower = (text: string): string => [...text].map((c) => (c === 'İ' ? 'i' : c.toLowerCase())).join('');
/** findTextEntry: the name that starts as the text does for longest, all of it */
function readName(text: string, names: string[], first: number): Read {
  const given = lower(text.slice(0, Math.max(...names.map((n) => n.length))));
  if (!given) return null;
  let best = -1;
  let used = 0;
  for (const [n, name] of names.entries()) {
    const low = lower(name);
    let i = 0;
    while (i < given.length && i < low.length && given[i] === low[i]) i++;
    if (i > used || (i === used && i === name.length)) [best, used] = [n, i];
    if (i === name.length && i === given.length) break;
  }
  return best >= 0 && used === names[best].length ? { value: best + first, used } : null;
}
const MOST: Partial<Record<Kind, number>> = { z: 999, s: 59, m: 59, h: 12, H: 23, d: 31, M: 12, yyyy: 9999, yy: 99 };
function readNumber(text: string, { kind, count }: Field, names: DateNames): Read {
  const size = kind === 'yyyy' ? 4 : kind === 'z' ? 3 : 2;
  const minus = kind === 'yyyy' && text[0] === '-' ? 1 : 0;
  const given = text.slice(minus, minus + size);
  // (the digits of any script count, each one as one unit of the text)
  let digits = given.slice(0, [.../^\p{Nd}*/u.exec(given)![0]].length);
  let value: number | null = null;
  for (; digits; digits = digits.slice(0, -1)) {
    value = names.integer(digits);
    if (value !== null && value <= MOST[kind]!) break;
    value = null;
  }
  if (value === null) return null;
  const unfilled = digits.length < size;
  // ("2" in "z" is 200 milliseconds; "2" in "zzz", as any number short of its letters, is not whole)
  if (unfilled && count !== 1) return null;
  if (kind === 'z') value *= 10 ** (3 - digits.length);
  if (kind === 'h') value %= 12;
  if (((kind === 'M' || kind === 'd') && !value) || (kind === 'yyyy' && !value)) return null;
  return { value: minus ? -value : value, used: digits.length + minus };
}
/** findUtcOffset: "+05:30", "+0530", "-03", "UTC+2"… in seconds; `mode`: how many "t" */
function readOffset(text: string, mode: number): Read | 'wrong' {
  const utc = text.startsWith('UTC');
  if (utc && mode !== 1) return null;
  let rest = utc ? text.slice(3) : text;
  if (utc && !rest) return { value: 0, used: 3 };
  const sign = rest[0];
  if (sign !== '-' && sign !== '+') return null;
  rest = rest.slice(1);
  const at = rest.indexOf(':');
  let colon = at >= 0 && at < 3;
  const digits = colon ? at + 3 : 4;
  let i = 0;
  while (i < Math.min(digits, rest.length) && (i === at || /\d/.test(rest[i]))) i++;
  const hourLength = Math.min(i, colon ? at : 2);
  if (hourLength < 1) return null;
  if (i < digits) {
    if (!utc && hourLength !== 2) return null;
    i = hourLength;
    colon = false;
  }
  if (mode === (colon ? 2 : 3)) return null;
  rest = rest.slice(0, i);
  const hours = Number(rest.slice(0, hourLength));
  const minutes = rest.slice(colon ? at + 1 : 2, colon ? at + 3 : 4);
  if (hours > 14 || Number(minutes) > 59 || (hours === 14 && Number(minutes) > 0)) return 'wrong';
  const value = (hours * 60 + Number(minutes)) * 60;
  return { value: sign === '-' ? -value : value, used: (utc ? 3 : 0) + 1 + hourLength + (colon ? 1 : 0) + minutes.length };
}
/** findTimeZone: `local`, the local offset at the time read so far, for the local zone's own name */
function readZone(text: string, mode: number, names: DateNames, local: () => number): Read {
  if (mode === 1 && text === 'Z') return { value: 0, used: 1 };
  const offset = mode === 4 ? null : readOffset(text, mode);
  if (offset) return offset === 'wrong' ? null : offset;
  if (mode === 2 || mode === 3) return null;
  const used = Math.max(0, ...names.zones.filter((z) => text.startsWith(z)).map((z) => z.length));
  if (used) return { value: local(), used };
  if (mode !== 1) return null;
  return text.startsWith('UTC') ? { value: 0, used: 3 } : text.startsWith('Z') ? { value: 0, used: 1 } : null;
}
function readAmPm(text: string, letters: number, names: DateNames): Read {
  const cased = (t: string): string => (letters === 2 ? t.toUpperCase() : letters === 1 ? t.toLowerCase() : t);
  const both = [cased(names.am), cased(names.pm)];
  const given = text.slice(0, Math.max(both[0].length, both[1].length));
  if (!given.trim()) return null;
  const value = both.findIndex((t) => lower(given).startsWith(lower(t)));
  return value < 0 ? null : { value, used: given.length };
}

/** The date and the time `text` has by `format`, in milliseconds: from 1970 in UTC for both (the local time, unless the
 *  text has an offset), the day's start in UTC for a day alone, and from midnight for a time alone; NaN when it has not
 *  (scanString, and QDateTimeParser::fromString) */
export function parseByFormat(text: string, format: string, names: DateNames, hasDay: boolean, hasTime: boolean): number {
  const { fields, between } = fieldsOf(format, hasDay, hasTime);
  const known: Known = new Set();
  const at: Record<'yyyy' | 'yy' | 'M' | 'd' | 'week' | 'H' | 'h' | 'm' | 's' | 'z' | 'ap' | 't', number> = { yyyy: 1900, yy: 0, M: 1, d: 1, week: 1, H: 0, h: -1, m: 0, s: 0, z: 0, ap: -1, t: NaN };
  const clock = (hour: number): number => ((hour * 60 + at.m) * 60 + at.s) * 1000 + at.z;
  const instant = (wall: number): number => (Number.isNaN(at.t) ? qtLocalTime(wall) : wall - at.t * 1000);
  /** (actualTime) */
  const localOffset = (): number => {
    const date = actualDate(known, at.yyyy, at.yy, at.M, at.d, at.week);
    if (!date) return 0;
    const hour = known.has('h') && !known.has('H') ? at.h + (at.ap > 0 ? 12 : 0) : at.H;
    return qtUtcOffset(instant(utcDay(...date) + clock(hour))) / 1000;
  };
  let pos = 0;
  for (const [i, field] of fields.entries()) {
    const { kind, count } = field;
    const step = separated(text.slice(pos), between[i]);
    if (step < 0) return NaN;
    pos += step;
    const rest = text.slice(pos);
    let read: Read;
    if (kind === 't') read = readZone(rest, count, names, localOffset);
    else if (kind === 'ap') read = readAmPm(rest, count, names);
    else if (kind === 'M' && count > 2) read = readName(rest, names.months[count === 4 ? 0 : 1], 1);
    else if (kind === 'ddd' || kind === 'dddd') read = readName(rest, names.days[count === 4 ? 0 : 1], 1);
    else read = readNumber(rest, field, names);
    if (!read) return NaN;
    pos += read.used;
    const part = kind === 'ddd' || kind === 'dddd' ? 'week' : kind;
    // (the same field twice, with another value)
    if (known.has(kind) && at[part] !== read.value) return NaN;
    at[part] = read.value;
    known.add(kind);
  }
  const step = separated(text.slice(pos), between[fields.length]);
  if (step < 0 || step + pos < text.length) return NaN;

  let wall = 0;
  if (hasDay) {
    if (at.yyyy % 100 !== at.yy && known.has('yy')) {
      const date = actualDate(known, at.yyyy, at.yy, at.M, at.d, at.week);
      if (!date || known.has('yyyy')) return NaN;
      at.yyyy = date[0];
    }
    if ((known.has('ddd') || known.has('dddd')) && at.week !== weekDayOf(at.yyyy, at.M, at.d)) {
      if (known.has('d')) return NaN;
      at.d = weekDayWithinMonth(at.yyyy, at.M, at.d, at.week);
    }
    if (!isDate(at.yyyy, at.M, at.d)) return NaN;
    wall = utcDay(at.yyyy, at.M, at.d);
    if (!hasTime) return wall;
  }
  if (known.has('h')) {
    const hour = at.h + (at.ap < 0 ? (known.has('H') && at.H >= 12 ? 12 : 0) : at.ap * 12);
    if (known.has('H') && at.H !== hour) return NaN;
    at.H = hour;
  } else if (at.ap >= 0) {
    if (!known.has('H')) at.H = 12 * at.ap;
    else if ((at.ap === 0) !== at.H < 12) return NaN;
  }
  const time = clock(at.H);
  return hasDay ? instant(wall + time) : time % DAY;
}
