// Item L10q16: the texts of dates in the language, as QML's JavaScript writes them in a user's plugin:
// Date.prototype.toLocaleString, toLocaleDateString and toLocaleTimeString (QQmlDateExtension, qtdeclarative 6.10.2
// src/qml/qml/qqmllocale.cpp), Qt.formatDate, Qt.formatTime and Qt.formatDateTime (QtObject, qqmlbuiltinfunctions.cpp)
// and Qt.locale()'s names and formats (QQmlLocaleValueType), over Qt's own locale data (qmlLocale.data.ts) and not the
// browser's Intl, whose texts are others. The language is the app's, as the desktop's QLocale::setDefault
// (LanguagesService::setCurrentLanguage).
import { BASE_LOCALES } from './qmlLocale.data';
import { QmlDate, qtUtcOffset } from './qmlValues';

/** The columns of a locale's row (tools/leve/qt-locales.mjs): the long and short format of a date and of a time, AM,
 *  PM, the zero, the minus, and the names by FormatType (long, short, narrow) */
const DATE = 2, TIME = 4, AM = 6, PM = 7, ZERO = 8, MINUS = 9, MONTHS = 10, DAYS = 13, OWN_MONTHS = 16, OWN_DAYS = 19;
/** QLocale::FormatType, and Locale's days (Sunday is 0, as in JavaScript) */
export const QML_LOCALE_ENUMS = Object.freeze({ LongFormat: 0, ShortFormat: 1, NarrowFormat: 2, Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 });

// --- A date and a time as Qt has them

interface Day { year: number; month: number; day: number; weekDay: number }
interface Time { hour: number; minute: number; second: number; ms: number }
/** A QDateTime's zone: its offset from UTC in seconds, and its abbreviation ("UTC-0300" the local one) */
interface Zone { spec: 'local' | 'utc' | 'offset'; offset: number; name: string }
/** A QDateTime (all three), a QDate or a QTime */
interface Stamp { day?: Day; time?: Time; zone?: Zone }

const pad = (n: number, width = 2): string => (n < 0 ? `-${String(-n).padStart(width - 1, '0')}` : String(n).padStart(width, '0'));
const msOf = (d: Date): number => Date.prototype.getTime.call(d);
/** The date and the time of a wall clock (milliseconds, as if UTC). QDate has no year 0: the year before 1 is -1 */
function wallOf(wall: number): { day: Day; time: Time } {
  const f = new Date(wall);
  const year = f.getUTCFullYear();
  return {
    day: { year: year <= 0 ? year - 1 : year, month: f.getUTCMonth() + 1, day: f.getUTCDate(), weekDay: f.getUTCDay() },
    time: { hour: f.getUTCHours(), minute: f.getUTCMinutes(), second: f.getUTCSeconds(), ms: f.getUTCMilliseconds() },
  };
}

/** The local zone's abbreviation at a time: tzname as Emscripten makes it in the prototype (__tzset_js): the offsets of
 *  this year's January and July, and of the two the one of tm_isdst at that time (São Paulo's summer time of 1990 is
 *  "UTC-0300", as this year has none) */
function zoneName(utc: number): string {
  const year = new Date().getFullYear();
  const name = (offset: number) => `UTC${offset >= 0 ? '-' : '+'}${pad(Math.floor(Math.abs(offset) / 60))}${pad(Math.abs(offset) % 60)}`;
  const january = new Date(year, 0, 1).getTimezoneOffset();
  const july = new Date(year, 6, 1).getTimezoneOffset();
  // (tm_isdst, __localtime_js: the smaller of the offsets of that year's January and July, when they differ. The year
  // from the offset as Qt reads it: before the year 1, the one of a year with the same calendar)
  const at = Math.round(-qtUtcOffset(utc) / 60_000);
  const there = new Date(utc + qtUtcOffset(utc)).getUTCFullYear();
  const half = (month: number): number => {
    const d = new Date(Date.UTC(2000, month, 1, 12));
    d.setUTCFullYear(there);
    return Math.round(-qtUtcOffset(d.getTime()) / 60_000);
  };
  const [winter, summer] = [half(0), half(6)];
  const dst = winter !== summer && at === Math.min(winter, summer);
  return name(dst ? (july < january ? july : january) : july < january ? january : july);
}

const stampOf = (d: Date): Stamp => {
  const utc = msOf(d);
  if (Number.isNaN(utc)) return {};
  const offset = qtUtcOffset(utc);
  return { ...wallOf(utc + offset), zone: { spec: 'local', offset: offset / 1000, name: zoneName(utc) } };
};
/** DateObject::dateTimeToDate: the date, but a date made of a text without a time (the start of a UTC day, to the
 *  second) is that day, also where it is still the day before */
const dateOf = (d: Date): Stamp => {
  const utc = msOf(d);
  const { day } = stampOf(d);
  if (!day) return {};
  const same = (a: Day, b: Day) => a.year === b.year && a.month === b.month && a.day === b.day;
  const there = wallOf(utc).day;
  return { day: !same(there, day) && same(wallOf(utc - 1000).day, day) ? there : day };
};
const timeOf = (d: Date): Stamp => ({ time: stampOf(d).time });

// --- QCalendarBackend::dateTimeToString (qlocale.cpp): a format's texts in a locale

const list = (row: string[], column: number, index: number): string => row[column].split(';')[index] ?? '';
/** An integer with the locale's digits and minus, with zeros to `width` (the minus counts, with its marks of
 *  direction: -45 in Arabic, whose minus has two characters, is four zeros short) */
function number(row: string[], n: number, width = 1): string {
  const minus = n < 0 ? row[MINUS] : '';
  const zero = row[ZERO].codePointAt(0)!;
  return minus + [...String(Math.abs(n)).padStart(width - minus.length, '0')].map((c) => String.fromCodePoint(zero + Number(c))).join('');
}
/** qt_readEscapedFormatString: the text between quotes from `i`, and where it ends */
function quoted(format: string, i: number): [string, number] {
  i++;
  if (format[i] === "'") return ["'", i + 1];
  let out = '';
  while (i < format.length) {
    if (format[i] !== "'") out += format[i++];
    else if (format[i + 1] === "'") {
      out += "'";
      i += 2;
    } else break;
  }
  return [out, i < format.length ? i + 1 : i];
}
/** timeFormatContainsAP: an "a" out of the quotes, so that "h" goes to 12 */
function twelveHours(format: string): boolean {
  for (let i = 0; i < format.length; ) {
    if (format[i] === "'") [, i] = quoted(format, i);
    else if (format[i++].toLowerCase() === 'a') return true;
  }
  return false;
}
/** toOffsetString: "+05:30" */
const offsetText = (seconds: number, colon = ':'): string => {
  const minutes = Math.trunc(Math.abs(seconds) / 60);
  return `${seconds >= 0 ? '+' : '-'}${pad(Math.trunc(minutes / 60))}${colon}${pad(minutes % 60)}`;
};

function formatted(row: string[], { day, time, zone }: Stamp, format: string): string {
  if (!day && !time) return '';
  let out = '';
  for (let i = 0; i < format.length; ) {
    const c = format[i];
    if (c === "'") {
      const [text, next] = quoted(format, i);
      out += text;
      i = next;
      continue;
    }
    let repeat = 1;
    while (format[i + repeat] === c) repeat++;
    let text: string | null = null;
    if (day && c === 'y') {
      repeat = repeat >= 4 ? 4 : repeat >= 2 ? 2 : 1;
      text = repeat === 4 ? number(row, day.year, day.year < 0 ? 5 : 4) : repeat === 2 ? number(row, day.year % 100, 2) : c;
    } else if (day && (c === 'M' || c === 'd')) {
      repeat = Math.min(repeat, 4);
      const names = repeat === 3 ? 1 : 0;
      text = repeat <= 2 ? number(row, c === 'M' ? day.month : day.day, repeat) : c === 'M' ? list(row, MONTHS + names, day.month - 1) : list(row, DAYS + names, day.weekDay);
    } else if (time && 'hHms'.includes(c)) {
      repeat = Math.min(repeat, 2);
      const hour = c === 'h' && twelveHours(format) ? time.hour % 12 || 12 : time.hour;
      text = number(row, c === 'm' ? time.minute : c === 's' ? time.second : hour, repeat);
    } else if (time && (c === 'a' || c === 'A')) {
      const p = format[i + 1];
      repeat = p === 'p' || p === 'P' ? 2 : 1;
      text = row[time.hour < 12 ? AM : PM];
      // ("Ap" and "aP": the locale's text as it is)
      if (c === 'A' && p !== 'p') text = text.toUpperCase();
      else if (c === 'a' && p !== 'P') text = text.toLowerCase();
    } else if (time && c === 'z') {
      repeat = Math.min(repeat, 3);
      // (read as the decimals of the seconds: without their last zeros, at most two, unless "zzz")
      text = number(row, time.ms, 3);
      if (repeat !== 3) for (let n = 0; n < 2; n++) if (text.endsWith(row[ZERO])) text = text.slice(0, -row[ZERO].length);
    } else if (time && c === 't') {
      repeat = Math.min(repeat, 4);
      // (a time without a date: the zone now)
      const when = day && zone ? zone : stampOf(new Date()).zone!;
      text = repeat === 2 ? offsetText(when.offset, '') : repeat === 3 ? offsetText(when.offset) : when.name;
    }
    out += text ?? c.repeat(repeat);
    i += repeat;
  }
  return out;
}
const formatOf = (row: string[], stamp: Stamp, type: number): string => {
  // (another number than LongFormat's is the short one)
  const short = type === 0 ? 0 : 1;
  return [...(stamp.day ? [row[DATE + short]] : []), ...(stamp.time ? [row[TIME + short]] : [])].join(' ');
};

// --- Qt::DateFormat: QDate's, QTime's and QDateTime's toString(Qt::DateFormat)

const DATE_FORMATS = { TextDate: 0, ISODate: 1, RFC2822Date: 8, ISODateWithMs: 9 };
const C = BASE_LOCALES.C;
function standard(stamp: Stamp, format: number): string {
  const { day, time, zone } = stamp;
  if ((!day && !time) || !Object.values(DATE_FORMATS).includes(format)) return '';
  const clock = time ? formatted(C, { time }, format === DATE_FORMATS.ISODateWithMs ? 'HH:mm:ss.zzz' : 'HH:mm:ss') : '';
  if (!day) return clock;
  if (format === DATE_FORMATS.RFC2822Date) return `${formatted(C, { day }, 'dd MMM yyyy')}${time ? ` ${clock} ${offsetText(zone!.offset, '')}` : ''}`;
  if (format === DATE_FORMATS.TextDate) {
    const spec = zone && zone.spec !== 'local' ? ` GMT${zone.spec === 'offset' ? offsetText(zone.offset, '') : ''}` : '';
    return `${formatted(C, { day }, 'ddd MMM d')}${time ? ` ${clock}` : ''} ${pad(day.year, 4)}${spec}`;
  }
  // (ISO 8601 has the years 0 to 9999)
  if (day.year < 0 || day.year > 9999) return '';
  const spec = !zone || zone.spec === 'local' ? '' : zone.spec === 'utc' ? 'Z' : offsetText(zone.offset);
  return `${pad(day.year, 4)}-${pad(day.month)}-${pad(day.day)}${time ? `T${clock}${spec}` : ''}`;
}

// --- Qt.locale()

/** Every locale of Qt (qmlLocales.data.ts), downloaded only for a plugin that names one (namesLocale) */
interface Tables { LOCALE_NAMES: Map<string, string>; LANGUAGE_CODES: Map<string, string>; localeRow: (row: string) => string[] }
let tables: Tables | null = null;
export const setLocaleTables = (all: Tables): void => void (tables = all);
export const localeTables = (): Promise<Tables> => import('./qmlLocales.data');
/** Whether a plugin's code names a locale: Qt.locale(…) with something in the parentheses */
export const namesLocale = (source: string): boolean => /\blocale\s*\(\s*[^\s)]/.test(source);

/** QLocale(name): the row of "it", "pt-PT", "sr_Latn_RS", "en_US.UTF-8"… (QLocaleId::fromName, then
 *  QLocaleData::findLocaleIndex, whose answers qt-locales.mjs wrote down); C for a name Qt has not */
function rowOf(name: string): string[] {
  // (up to a "." or an "@": a character set or a variant)
  const tags = /^([A-Za-z0-9]+)(?:[-_]([A-Za-z0-9]+))?(?:[-_]([A-Za-z0-9]+))?/.exec(name);
  if (!tags || !tables) return Object.entries(BASE_LOCALES).find(([code, row]) => code === name || row[0] === name)?.[1] ?? C;
  const script = /^[A-Z][a-z]{3}$/.test(tags[2] ?? '') ? tags[2] : '';
  const country = ((script ? tags[3] : tags[2]) ?? '').toUpperCase();
  if (country === 'POSIX') return C;
  const code = tags[1].toLowerCase();
  const language = tables.LANGUAGE_CODES.get(code) ?? code;
  const names = tables.LOCALE_NAMES;
  const full = country && names.get(`${language}_${country}`);
  if (script) {
    const exact = names.get(`${language}_${script}_${country}`);
    if (exact !== undefined) return tables.localeRow(exact);
    // (the country's own when it is written in that script, else the script's)
    const own = names.get(`${language}_${script}`);
    if (own !== undefined) {
      const scriptOf = (row: string) => tables!.localeRow(row)[1].split(', ')[1];
      return tables.localeRow(full && scriptOf(full) === scriptOf(own) ? full : own);
    }
  }
  const at = full || names.get(language);
  return at === undefined ? C : tables.localeRow(at);
}

/** A locale, as Qt.locale() gives one: its names and formats, and its dates' texts. What it has of numbers is not here
 *  (item L10q18). */
export class QmlLocale {
  readonly #row: string[];
  private constructor(row: string[]) {
    this.#row = row;
  }
  static readonly #made = new Map<string, QmlLocale>();
  /** The locale of a row: one object for each, as QML compares two of the same as equal */
  static of(row: string[]): QmlLocale {
    const key = row.slice(0, 2).join();
    let made = QmlLocale.#made.get(key);
    if (!made) QmlLocale.#made.set(key, (made = new QmlLocale(row)));
    return made;
  }
  static row(locale: QmlLocale): string[] {
    return locale.#row;
  }
  get name(): string { return this.#row[0]; }
  get amText(): string { return this.#row[AM]; }
  get pmText(): string { return this.#row[PM]; }
  get zeroDigit(): string { return this.#row[ZERO]; }
  get negativeSign(): string { return this.#row[MINUS]; }
  dateFormat(type = 0): string { return this.#row[DATE + (type === 0 ? 0 : 1)]; }
  timeFormat(type = 0): string { return this.#row[TIME + (type === 0 ? 0 : 1)]; }
  dateTimeFormat(type = 0): string { return `${this.dateFormat(type)} ${this.timeFormat(type)}`; }
  /** `index` from 0 (January); none for another month */
  monthName(index: number, type = 0): string { return this.#name(MONTHS, type, index); }
  standaloneMonthName(index: number, type = 0): string { return this.#name(OWN_MONTHS, type, index) || this.monthName(index, type); }
  /** `index` from 0 (Sunday, also 7) */
  dayName(index: number, type = 0): string { return this.#name(DAYS, type, index === 7 ? 0 : index); }
  standaloneDayName(index: number, type = 0): string { return this.#name(OWN_DAYS, type, index === 7 ? 0 : index) || this.dayName(index, type); }
  #name(column: number, type: number, index: number): string {
    return type >= 0 && type <= 2 ? list(this.#row, column + type, index) : '';
  }
  toString(...args: unknown[]): string {
    if (!args.length) return `QLocale(${this.#row[1]})`;
    const [date, format = 0] = args;
    if (!(date instanceof Date)) throw new Error('Locale: toString() expects either an int, double, or Date as its first argument');
    if (args.length > 2) throw new Error(`Locale: the toString() overload that takes a Date as its first argument expects 1 or 2 arguments, but received ${args.length}`);
    if (typeof format !== 'string' && typeof format !== 'number') {
      throw new Error('Locale: the second argument to the toString overloads whose first argument is a Date should be a string or FormatType');
    }
    return inLocale(this.#row, stampOf(date), format);
  }
}
const inLocale = (row: string[], stamp: Stamp, format: string | number): string =>
  formatted(row, stamp, typeof format === 'string' ? format : formatOf(row, stamp, format));

/** The app's language (QLocale()), by MuseScore's code; and whether the script is a QML plugin's: an extension's
 *  JavaScript runs in a QJSEngine, without QQmlDateExtension, and QV4's own toLocaleString gives the short texts */
let current: string[] = BASE_LOCALES.en_US;
let extended = true;
export function setQmlLanguage(code: string | undefined, qml = true): void {
  current = BASE_LOCALES[code ?? ''] ?? BASE_LOCALES.en_US;
  extended = qml;
}

/** Qt.locale() and Qt.locale(name) */
export const qmlLocale = (...args: unknown[]): QmlLocale => QmlLocale.of(!args.length || args[0] === undefined ? current : rowOf(String(args[0])));

// --- Date.prototype.toLocaleString, toLocaleDateString and toLocaleTimeString

const LOCALE_TEXTS: [string, (d: Date) => Stamp, string][] = [
  ['toLocaleString', stampOf, 'Locale: Date.toLocaleString(): Invalid datetime format'],
  // (Qt's message, with its typing error)
  ['toLocaleDateString', (d) => ({ day: stampOf(d).day }), 'Locale: Date.loLocaleDateString(): Invalid date format'],
  ['toLocaleTimeString', timeOf, 'Locale: Date.toLocaleTimeString(): Invalid time format'],
];
for (const [name, read, message] of LOCALE_TEXTS) {
  const value = function (this: unknown, ...args: unknown[]): string {
    if (!(this instanceof Date)) throw new TypeError('Type error');
    const stamp = read(this);
    if (extended && !args.length) return inLocale(current, stamp, 0);
    // (QV4's own: the short text in the app's language, whatever the arguments)
    if (!extended || args.length > 2 || !(args[0] instanceof QmlLocale)) return inLocale(current, stamp, 1);
    const format = args.length === 2 ? args[1] : 0;
    if (typeof format !== 'string' && typeof format !== 'number') throw new Error(message);
    return inLocale(QmlLocale.row(args[0]), stamp, format);
  };
  Object.defineProperty(value, 'name', { value: name });
  Object.defineProperty(QmlDate.prototype, name, { value, writable: true, configurable: true });
}

// --- Qt.formatDate, Qt.formatTime and Qt.formatDateTime

/** QDate::fromString(Qt::ISODate): a date, and then anything but a digit */
function isoDay(text: string): Day | undefined {
  const m = /^(\d{4})[^\w\s](\d\d)[^\w\s](\d\d)(?!\d)/.exec(text);
  if (!m) return undefined;
  const [year, month, day] = m.slice(1).map(Number);
  const d = new Date(Date.UTC(2000, month - 1, day));
  d.setUTCFullYear(year, month - 1, day);
  if (!year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return undefined;
  return { year, month, day, weekDay: d.getUTCDay() };
}
/** fromIsoTimeString: "HH[:mm[:ss]][.zzz]", the decimals of the last one; `late` when it is 24:00, the next day's start.
 *  `whole`: a time alone, whose milliseconds do not round up to the next day */
function isoTime(text: string, whole: boolean): { time: Time; late: boolean } | undefined {
  const m = /^(\d\d)(?::(\d\d)(?::(\d\d))?)?(?:[.,](\d+))?$/.exec(text);
  if (!m || Number(m[1]) > 24 || Number(m[2] ?? 0) > 59 || Number(m[3] ?? 0) > 59) return undefined;
  const unit = m[3] !== undefined ? 1000 : m[2] !== undefined ? 60_000 : 3_600_000;
  const before = Number(m[1]) * 3_600_000 + Number(m[2] ?? 0) * 60_000 + Number(m[3] ?? 0) * 1000;
  let ms = before + Math.round(Number(`0.${m[4] ?? 0}`) * unit);
  if (whole && before < 86_400_000) ms = Math.min(ms, 86_399_999);
  if (ms > 86_400_000) return undefined;
  return { time: wallOf(ms % 86_400_000).time, late: ms === 86_400_000 };
}
/** QDateTime::fromString(Qt::ISODate): without a "Z" or an offset, the local time */
function isoStamp(text: string): Stamp | undefined {
  const day = isoDay(text.slice(0, 10));
  if (!day) return undefined;
  const rest = text.slice(10);
  const m = rest ? /^[Tt ](.*?)([Zz]|([+-])(\d{1,2}):?(\d\d)?)?$/.exec(rest) : null;
  if (rest && !m) return undefined;
  const read = m ? isoTime(m[1], false) : { time: { hour: 0, minute: 0, second: 0, ms: 0 }, late: false };
  if (!read || Number(m?.[4] ?? 0) > 23 || Number(m?.[5] ?? 0) > 59) return undefined;
  const { hour, minute, second, ms } = read.time;
  const start = new Date(Date.UTC(2000, 0, 1, hour, minute, second, ms));
  start.setUTCFullYear(day.year, day.month - 1, day.day + (read.late ? 1 : 0));
  if (!m?.[2]) {
    const local = new QmlDate(2000, 0, 1, hour, minute, second, ms);
    local.setFullYear(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
    return stampOf(local);
  }
  const offset = m[4] ? (m[3] === '-' ? -60 : 60) * (Number(m[4]) * 60 + Number(m[5] ?? 0)) : 0;
  return { ...wallOf(start.getTime()), zone: offset ? { spec: 'offset', offset, name: `UTC${offsetText(offset)}` } : { spec: 'utc', offset: 0, name: 'UTC' } };
}

/** One of the three: `read` a Date, `parse` a text (else read as JavaScript's Date reads it) */
function formatter(name: string, read: (d: Date) => Stamp, parse: (text: string) => Stamp | undefined) {
  return (...args: unknown[]): string => {
    if (!args.length) throw new Error('Unable to determine callable overload.  Candidates are:');
    const [value, format, type] = args;
    const incompatible = () => new Error('Passing incompatible arguments to C++ functions from JavaScript is not allowed.');
    const known = format === undefined || typeof format === 'string' || typeof format === 'number' || typeof format === 'boolean' || format instanceof QmlLocale;
    if (!known || (args.length > 2 && format !== undefined && !(format instanceof QmlLocale))) throw incompatible();
    let stamp: Stamp | undefined;
    if (value instanceof Date) stamp = read(value);
    else {
      // (any other value as its text: null and undefined, an empty one)
      const text = value === undefined || value === null ? '' : String(value);
      stamp = parse(text);
      if (!stamp && (typeof value === 'string' || /^\d{4}$/.test(text))) {
        const d = new QmlDate(text);
        if (!Number.isNaN(msOf(d))) stamp = read(d);
      }
      if (!stamp) throw new Error(`Invalid argument passed to ${name}(): ${text}`);
    }
    // (a format in a text is in English: QDateTime::toString(format) is the C locale's)
    if (typeof format === 'string') return formatted(C, stamp, format);
    if (typeof format === 'number' || typeof format === 'boolean') return standard(stamp, Math.trunc(Number(format)));
    const row = format instanceof QmlLocale ? QmlLocale.row(format) : current;
    return inLocale(row, stamp, type === undefined ? 1 : Math.trunc(Number(type)) || 0);
  };
}
const dayIn = (text: string): Stamp | undefined => {
  const day = isoDay(text) ?? isoStamp(text)?.day;
  return day && { day };
};
const timeIn = (text: string): Stamp | undefined => {
  const alone = isoTime(text, true)?.time ?? isoStamp(text)?.time;
  return alone && { time: alone };
};
/** What Qt has of dates, in a plugin's script and in its window's bindings */
export const QT_DATES = {
  ...DATE_FORMATS,
  locale: qmlLocale,
  formatDate: formatter('formatDate', dateOf, dayIn),
  formatTime: formatter('formatTime', timeOf, timeIn),
  formatDateTime: formatter('formatDateTime', stampOf, isoStamp),
};
