// Item L10q16: the texts of dates in the language, as QML's JavaScript writes them in a user's plugin:
// Date.prototype.toLocaleString, toLocaleDateString and toLocaleTimeString (QQmlDateExtension, qtdeclarative 6.10.2
// src/qml/qml/qqmllocale.cpp), Qt.formatDate, Qt.formatTime and Qt.formatDateTime (QtObject, qqmlbuiltinfunctions.cpp)
// and Qt.locale()'s names and formats (QQmlLocaleValueType), over Qt's own locale data (qmlLocale.data.ts) and not the
// browser's Intl, whose texts are others. The language is the app's, as the desktop's QLocale::setDefault
// (LanguagesService::setCurrentLanguage).
// Item L10q18: and the rest of Qt.locale(): numbers and money written and read (QLocaleData's doubleToString,
// numberToCLocale and the others, qlocale.cpp), Number's toLocaleString, toLocaleCurrencyString and fromLocaleString
// (QQmlNumberExtension), the locale's other properties, and Date's fromLocaleString, fromLocaleDateString and
// fromLocaleTimeString (qmlDateParser.ts).
import { parseByFormat } from './qmlDateParser';
import { BASE_LOCALES } from './qmlLocale.data';
import { QmlDate, QmlLocaleValue, qtLocalTime, qtUtcOffset } from './qmlValues';

/** The columns of a locale's row (tools/leve/qt-locales.mjs): the long and short format of a date and of a time, AM,
 *  PM, the zero, the minus, and the names by FormatType (long, short, narrow) */
const DATE = 2, TIME = 4, AM = 6, PM = 7, ZERO = 8, MINUS = 9, MONTHS = 10, DAYS = 13, OWN_MONTHS = 16, OWN_DAYS = 19;
/** (item L10q18: the numbers', the currency's, the digits DIGITS lists, the own names, the lists' patterns, the sizes'
 *  units, and the script) */
const DECIMAL = 22, GROUP = 23, PERCENT = 24, PLUS = 25, EXPONENT = 26, SYMBOL = 27, MONEY_NAME = 28, MONEY = 29, NEGATIVE_MONEY = 30, MONEY_CODE = 31;
const DIGITS = 32, LANGUAGE = 33, TERRITORY = 34, LISTS = 35, BYTES = 39, SCRIPT = 42;
/** The places in a row's DIGITS */
const FIRST_GROUP = 0, GROUPS = 1, LAST_GROUP = 2, MONEY_DECIMALS = 3, FIRST_DAY = 4, WEEKEND = 5, WEEKEND_END = 6, RIGHT_TO_LEFT = 7, MEASURES = 8;
/** QLocale::NumberOption, and FloatingPointShortest: a precision that writes the fewest digits that read back the same */
const OMIT_GROUPS = 1, REJECT_GROUPS = 2, OMIT_EXPONENT_ZERO = 4, REJECT_EXPONENT_ZERO = 8, INCLUDE_ZEROS = 16, REJECT_ZEROS = 32, SHORTEST = -128;
/** QLocale's enums: FormatType, Locale's days (Sunday is 0, as in JavaScript), and the numbers', sizes' and money's */
export const QML_LOCALE_ENUMS = Object.freeze({
  LongFormat: 0, ShortFormat: 1, NarrowFormat: 2, Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6,
  MetricSystem: 0, ImperialUSSystem: 1, ImperialUKSystem: 2, ImperialSystem: 1,
  DefaultNumberOptions: 0, OmitGroupSeparator: OMIT_GROUPS, RejectGroupSeparator: REJECT_GROUPS, OmitLeadingZeroInExponent: OMIT_EXPONENT_ZERO,
  RejectLeadingZeroInExponent: REJECT_EXPONENT_ZERO, IncludeTrailingZeroesAfterDot: INCLUDE_ZEROS, RejectTrailingZeroesAfterDot: REJECT_ZEROS,
  CurrencyIsoCode: 0, CurrencySymbol: 1, CurrencyDisplayName: 2,
  DataSizeBase1000: 1, DataSizeSIQuantifiers: 2, DataSizeIecFormat: 0, DataSizeTraditionalFormat: 2, DataSizeSIFormat: 3,
  StandardQuotation: 0, AlternateQuotation: 1,
});

// --- A date and a time as Qt has them

interface Day { year: number; month: number; day: number; weekDay: number }
interface Time { hour: number; minute: number; second: number; ms: number }
/** A QDateTime's zone: its offset from UTC in seconds, and its abbreviation ("UTC-0300" the local one) */
interface Zone { spec: 'local' | 'utc' | 'offset'; offset: number; name: string }
/** A QDateTime (all three), a QDate or a QTime */
interface Stamp { day?: Day; time?: Time; zone?: Zone }

const DAY = 86_400_000;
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

/** An offset from UTC (minutes behind it) as Emscripten names a zone: "UTC-0300" */
const offsetName = (offset: number): string => `UTC${offset >= 0 ? '-' : '+'}${pad(Math.floor(Math.abs(offset) / 60))}${pad(Math.abs(offset) % 60)}`;

/** The local zone's abbreviation at a time: tzname as Emscripten makes it in the prototype (__tzset_js): the offsets of
 *  this year's January and July, and of the two the one of tm_isdst at that time (São Paulo's summer time of 1990 is
 *  "UTC-0300", as this year has none) */
function zoneName(utc: number): string {
  const year = new Date().getFullYear();
  const name = offsetName;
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
/** 0 to 9 as the locale's digits */
const localDigits = (row: string[], digits: string): string => {
  const zero = row[ZERO].codePointAt(0)!;
  return zero === 48 ? digits : digits.replace(/\d/g, (c) => String.fromCodePoint(zero + Number(c)));
};
/** An integer with the locale's digits and minus, with zeros to `width` (the minus counts, with its marks of
 *  direction: -45 in Arabic, whose minus has two characters, is four zeros short) */
function number(row: string[], n: number, width = 1): string {
  const minus = n < 0 ? row[MINUS] : '';
  return minus + localDigits(row, String(Math.abs(n)).padStart(width - minus.length, '0'));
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

// --- Item L10q18: the numbers (QLocaleData)

const digitAt = (row: string[], place: number): number => Number(row[DIGITS][place]);
/** The digits of a whole number in the locale's groups ("12,34,567" in Hindi) */
function grouped(row: string[], digits: string, options: number): string {
  let i = digits.length - digitAt(row, LAST_GROUP);
  if (options & OMIT_GROUPS || i < digitAt(row, FIRST_GROUP)) return localDigits(row, digits);
  const parts = [digits.slice(i)];
  const size = digitAt(row, GROUPS);
  for (; i > size; i -= size) parts.unshift(digits.slice(i - size, i));
  parts.unshift(digits.slice(0, i));
  return parts.map((p) => localDigits(row, p)).join(row[GROUP]);
}
/** QLocale::toString(int) */
const integerText = (row: string[], n: number, options: number): string => (n < 0 ? row[MINUS] : '') + grouped(row, String(Math.abs(n)), options);

/** qt_doubleToAscii: the digits of `d` (0 or more), and where the point goes in them; as exact as the double is, which
 *  toFixed and toExponential stop being past 100 digits or 1e21 */
function digitsOf(d: number, form: string, precision: number): [string, number] {
  if (precision === SHORTEST) {
    const [digits, exponent] = d.toExponential().split('e');
    return [digits.replace('.', ''), Number(exponent) + 1];
  }
  if (!d) return ['0', 1];
  let halves = 0;
  let whole = d;
  for (; !Number.isInteger(whole); whole *= 2) halves++;
  let digits = String(BigInt(whole) * 5n ** BigInt(halves));
  let point = digits.length - halves;
  const keep = form === 'f' ? point + precision : form === 'e' ? precision + 1 : precision || 1;
  if (digits.length > keep) {
    const kept = keep < 0 ? 0n : BigInt(digits.slice(0, keep) || 0) + (digits[keep] >= '5' ? 1n : 0n);
    if (!kept) return ['', -precision];
    digits = String(kept);
    point += digits.length - keep;
  }
  return [digits.replace(/(?!^)0+$/, ''), point];
}
/** QLocale::toString(double, format, precision): "f", "e", "g" or any other letter, which is "f"; in upper case, "E+05"
 *  and "INF" */
function numberText(row: string[], d: number, format: string, precision: number, options: number): string {
  const upper = /^[A-Z]/.test(format);
  const letter = format.charAt(0).toLowerCase();
  const form = letter === 'e' || letter === 'g' ? letter : 'f';
  const most = precision < 0 && precision !== SHORTEST ? 6 : precision;
  const cased = (text: string): string => (d < 0 ? row[MINUS] : '') + (upper ? text.toUpperCase() : text.toLowerCase());
  if (!Number.isFinite(d)) return cased(Number.isNaN(d) ? 'nan' : 'inf');
  let [digits, point] = digitsOf(Math.abs(d), form, most);
  const exponentDigits = options & OMIT_EXPONENT_ZERO ? 1 : 2;
  const zeros = form === 'g' && options & INCLUDE_ZEROS ? most : 0;
  let decimal = form === 'f';
  if (form === 'g' && most !== SHORTEST) decimal = point > -4 && point <= (most || 1);
  else if (form === 'g') {
    // (the shorter of the two texts)
    let bias = 2 + exponentDigits;
    const last = digitAt(row, LAST_GROUP);
    if (!(options & OMIT_GROUPS) && point >= digitAt(row, FIRST_GROUP) + last) bias -= Math.trunc((point - last) / digitAt(row, GROUPS)) + 1;
    if (point > 10 && exponentDigits === 1) bias++;
    if (digits.length <= point && digits.length > 1) bias++;
    else if (digits.length === 1 && point <= 0) bias--;
    decimal = point <= 0 ? 1 - point <= bias : point <= digits.length ? bias >= 0 : point <= digits.length + bias;
  }
  if (decimal) {
    // (decimalForm)
    digits = point < 0 ? '0'.repeat(-point) + digits : digits.padEnd(point, '0');
    point = Math.max(point, 0);
    digits = digits.padEnd(form === 'f' ? point + most : zeros, '0');
    const rest = digits.slice(point);
    return cased((point ? grouped(row, digits.slice(0, point), options) : row[ZERO]) + (rest && row[DECIMAL] + localDigits(row, rest)));
  }
  // (exponentForm; a digit of two units of text is not padded: Qt's count of them)
  digits = digits.padEnd(form === 'e' ? most + 1 : zeros, '0');
  const power = String(Math.abs(point - 1)).padStart(row[ZERO].length > 1 ? 1 : exponentDigits, '0');
  return cased(localDigits(row, digits[0]) + (digits.length > 1 ? row[DECIMAL] + localDigits(row, digits.slice(1)) : '') + row[EXPONENT] + row[point < 1 ? MINUS : PLUS] + localDigits(row, power));
}

/** A pattern's %1 and %2 */
const fill = (pattern: string, ...texts: string[]): string => pattern.replace(/%([12])/g, (_, n: string) => texts[Number(n) - 1]);
/** QLocale::toCurrencyString; without a symbol, the locale's own */
function moneyText(row: string[], value: number, symbol: string | undefined, options: number): string {
  const negative = row[NEGATIVE_MONEY] && !(value >= 0);
  const text = numberText(row, negative ? -value : value, 'f', digitAt(row, MONEY_DECIMALS), options);
  return fill(row[negative ? NEGATIVE_MONEY : MONEY], text, (symbol ?? row[SYMBOL]) || row[MONEY_CODE]);
}

/** NumericTokenizer: the text's next sign, digit, separator or letter, as C writes it, and its size; none for another */
function token(row: string[], text: string): [string, number] | null {
  const c = text[0];
  if (c === '\u2212') return ['-', 1];
  const low = c.toLowerCase();
  if (row === C) return /[-+,.\dafine]/.test(low) && c < '\x80' ? [low, 1] : null;
  if (/[-+\dafin]/.test(low) && c < '\x80') return [low, 1];
  for (const [column, out] of [[MINUS, '-'], [PLUS, '+'], [GROUP, ','], [DECIMAL, '.'], [EXPONENT, 'e']] as const) {
    const mark = row[column];
    if (mark && (text.startsWith(mark) || (out === 'e' && text.slice(0, mark.length).toLowerCase() === mark.toLowerCase()))) return [out, mark.length];
  }
  const digit = text.codePointAt(0)! - row[ZERO].codePointAt(0)!;
  if (digit >= 0 && digit < 10) return [String(digit), row[ZERO].length];
  // (a space for a group's space that does not break; and the Cyrillic Е as well as E)
  if (c === ' ' && /[\xa0\u202f]/.test(row[GROUP])) return [',', 1];
  return /[eе]/.test(low) && row[SCRIPT].startsWith('Cyrl') ? ['e', 1] : null;
}
/** QLocale::toDouble (numberToCLocale, then qt_asciiToDouble): null for a text that is not a number in the locale */
function readNumber(row: string[], text: string, options: number): number | null {
  let rest = text.trim();
  let out = '';
  while (rest) {
    const next = token(row, rest);
    if (!next) return null;
    out += next[0];
    rest = rest.slice(next[1]);
  }
  if (/^([-+]?inf|nan)$/.test(out)) return Number(out.replace('inf', 'Infinity'));
  const m = /^[-+]?([\d,]*)(?:\.(\d*))?(?:e[-+]?(\d+))?$/.exec(out);
  if (!m || !(m[1] || m[2])) return null;
  const [, whole, fraction, exponent] = m;
  // (the groups: the first one short only when there is another after it, the others whole)
  const groups = whole.split(',');
  if (groups.length > 1) {
    const [first, size, last] = [FIRST_GROUP, GROUPS, LAST_GROUP].map((place) => digitAt(row, place));
    const start = groups[0].length;
    if (options & REJECT_GROUPS || !start || start > Math.max(first, size) || (groups.length === 2 && start < first)) return null;
    if (groups.at(-1)!.length !== last || groups.slice(1, -1).some((g) => g.length !== size)) return null;
  }
  if ((options & REJECT_EXPONENT_ZERO && /^0./.test(exponent ?? '')) || (options & REJECT_ZEROS && fraction?.endsWith('0'))) return null;
  const value = Number(out.replaceAll(',', ''));
  return Number.isFinite(value) ? value : null;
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

/** The arguments given to a function of Qt: the last ones undefined are as not given */
const givenOf = (args: unknown[]): unknown[] => {
  let n = args.length;
  while (n && args[n - 1] === undefined) n--;
  return args.slice(0, n);
};
/** QJSValue's conversion to a whole number */
const whole = (value: unknown): number => Math.trunc(Number(value)) || 0;

/** A locale, as Qt.locale() gives one: its names and formats, and the texts of its dates and numbers */
export class QmlLocale extends QmlLocaleValue {
  readonly #row: string[];
  #options: number;
  private constructor(row: string[], options = row === C ? OMIT_GROUPS : 0) {
    super();
    this.#row = row;
    this.#options = options;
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
  /** A locale that was in a property (packValues) */
  static override unpack = (row: string[], options: number): QmlLocale => {
    const own = row[0] === 'C' ? C : row;
    const made = QmlLocale.of(own);
    return made.#options === options ? made : new QmlLocale(own, options);
  };
  override pack(): [string[], number] {
    return [this.#row, this.#options];
  }
  get numberOptions(): number { return this.#options; }
  /** (a locale with other options is not one that Qt.locale() gives any more) */
  set numberOptions(options: unknown) {
    const key = this.#row.slice(0, 2).join();
    if (QmlLocale.#made.get(key) === this) QmlLocale.#made.delete(key);
    this.#options = whole(options);
  }
  get name(): string { return this.#row[0]; }
  get amText(): string { return this.#row[AM]; }
  get pmText(): string { return this.#row[PM]; }
  get zeroDigit(): string { return this.#row[ZERO]; }
  get negativeSign(): string { return this.#row[MINUS]; }
  get positiveSign(): string { return this.#row[PLUS]; }
  get decimalPoint(): string { return this.#row[DECIMAL]; }
  get groupSeparator(): string { return this.#row[GROUP]; }
  get percent(): string { return this.#row[PERCENT]; }
  get exponential(): string { return this.#row[EXPONENT]; }
  get nativeLanguageName(): string { return this.#row[LANGUAGE]; }
  get nativeTerritoryName(): string { return this.#row[TERRITORY]; }
  get nativeCountryName(): string { return this.#row[TERRITORY]; }
  /** Locale.MetricSystem, Locale.ImperialUSSystem or Locale.ImperialUKSystem */
  get measurementSystem(): number { return digitAt(this.#row, MEASURES); }
  /** Qt.LeftToRight or Qt.RightToLeft */
  get textDirection(): number { return digitAt(this.#row, RIGHT_TO_LEFT); }
  /** Sunday is 0 */
  get firstDayOfWeek(): number { return digitAt(this.#row, FIRST_DAY) % 7; }
  /** The days out of the weekend, from Monday */
  get weekDays(): number[] {
    const [start, end] = [digitAt(this.#row, WEEKEND), digitAt(this.#row, WEEKEND_END)];
    return [1, 2, 3, 4, 5, 6, 7].filter((day) => (end >= start ? day < start || day > end : day > end && day < start)).map((day) => day % 7);
  }
  /** "pt-Latn-BR", "pt-BR", "pt-Latn", "pt" */
  get uiLanguages(): string[] {
    const [language, territory] = this.#row[0].split('_');
    if (!territory) return [language];
    const script = `${language}-${this.#row[SCRIPT].slice(0, 4)}`;
    return [`${script}-${territory}`, ...(this.#row[SCRIPT].endsWith('+') ? [`${language}-${territory}`] : []), script, language];
  }
  /** Locale.CurrencySymbol, Locale.CurrencyIsoCode or Locale.CurrencyDisplayName */
  currencySymbol(format: unknown = 1): string {
    return this.#row[[MONEY_CODE, SYMBOL, MONEY_NAME][whole(format)]] ?? '';
  }
  createSeparatedList(...args: unknown[]): string {
    if (!args.length) throw new Error('Insufficient arguments');
    const texts = (Array.isArray(args[0]) ? args[0] : [args[0]]).map(String);
    if (texts.length < 2) return texts[0] ?? '';
    const [start, middle, end, pair] = this.#row.slice(LISTS, LISTS + 4);
    if (texts.length === 2) return fill(pair, ...texts);
    return fill(end, texts.slice(2, -1).reduce((all, text) => fill(middle, all, text), fill(start, ...texts)), texts.at(-1)!);
  }
  /** "1.18 MiB" */
  formattedDataSize(...all: unknown[]): string {
    const args = givenOf(all);
    const [bytes, precision = 2, format = 0] = args;
    if (args.length < 1 || args.length > 3) throw new Error(`Locale: formattedDataSize(): Expected 1-3 arguments, but received ${args.length}`);
    if (typeof precision !== 'number') throw new Error("Locale: formattedDataSize(): Invalid argument ('precision' must be an int)");
    if (typeof format !== 'number') throw new Error("Locale: formattedDataSize(): Invalid argument ('format' must be DataSizeFormat)");
    const size = whole(bytes);
    const base = format & 1 ? 1000 : 1024;
    let power = 0;
    for (let left = Math.abs(size); left >= base && power < 6; left /= base) power++;
    if (!power) return `${integerText(this.#row, size, this.#options)} ${this.#row[BYTES]}`;
    return `${numberText(this.#row, size / base ** power, 'f', Math.min(whole(precision), 3 * power), this.#options)} ${list(this.#row, BYTES + (format & 2 ? 1 : 2), power - 1)}`;
  }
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
  toString(...all: unknown[]): string {
    const args = givenOf(all);
    if (!args.length) return `QLocale(${this.#row[1]})`;
    const [date, format = 0] = args;
    if (typeof date === 'string') throw new Error('Passing incompatible arguments to C++ functions from JavaScript is not allowed.');
    if (typeof date === 'number' || typeof date === 'boolean') return this.#number(Number(date), args);
    if (!(date instanceof Date)) throw new Error('Locale: toString() expects either an int, double, or Date as its first argument');
    if (args.length > 2) throw new Error(`Locale: the toString() overload that takes a Date as its first argument expects 1 or 2 arguments, but received ${args.length}`);
    if (typeof format !== 'string' && typeof format !== 'number') {
      throw new Error('Locale: the second argument to the toString overloads whose first argument is a Date should be a string or FormatType');
    }
    return inLocale(this.#row, stampOf(date), format);
  }
  /** toString(int), toString(double) and toString(double, format, precision) */
  #number(n: number, args: unknown[]): string {
    const [, format, precision = 6] = args;
    if (args.length > 3) throw new Error(`Locale: toString(): Expected 1-3 arguments, but received ${args.length}`);
    if (args.length === 1) return n === (n | 0) ? integerText(this.#row, n, this.#options) : numberText(this.#row, n, 'g', 6, this.#options);
    if (typeof format !== 'string' && typeof format !== 'number') throw new Error('Locale: the second argument to the toString overload whose first argument is a double should be a char');
    if (typeof precision !== 'number') throw new Error('Locale: the third argument to the toString overload whose first argument is a double should be an int');
    return format === '' ? '' : numberText(this.#row, n, String(format), whole(precision), this.#options);
  }
}
QmlLocaleValue.unpack = QmlLocale.unpack;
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

// --- Item L10q18: Date.fromLocaleString, fromLocaleDateString and fromLocaleTimeString

/** A text read by a locale's format (parseByFormat) */
function readStamp(row: string[], text: string, format: string | number, day: boolean, time: boolean): number {
  const short = format === 0 ? 0 : 1;
  const wanted = typeof format === 'string' ? format : [...(day ? [row[DATE + short]] : []), ...(time ? [row[TIME + short]] : [])].join(' ');
  const names = (column: number): string[] => row[column].split(';');
  const week = (column: number): string[] => [...names(column).slice(1), names(column)[0]];
  const year = new Date().getFullYear();
  const integer = (digits: string): number | null => {
    const all = [...digits].map((c) => token(row, c)?.[0] ?? '');
    return all.every((c) => /^\d$/.test(c)) ? Number(all.join('')) : null;
  };
  const zones = [0, 6].map((month) => offsetName(new Date(year, month, 1).getTimezoneOffset()));
  return parseByFormat(text, wanted, { am: row[AM], pm: row[PM], months: [names(MONTHS), names(MONTHS + 1)], days: [week(DAYS), week(DAYS + 1)], integer, zones }, day, time);
}
/** A function that only QML's engine has: not there in an extension's JavaScript */
const inQmlOnly = (on: object, name: string, value: unknown, when = () => true): unknown => Object.defineProperty(on, name, { get: () => (extended && when() ? value : undefined), configurable: true });
const READERS: [string, boolean, boolean][] = [['fromLocaleString', true, true], ['fromLocaleDateString', true, false], ['fromLocaleTimeString', false, true]];
for (const [name, day, time] of READERS) {
  const value = (...args: unknown[]): Date => {
    const alone = args.length === 1 && typeof args[0] === 'string';
    if (!alone && (args.length < 1 || args.length > 3 || !(args[0] instanceof QmlLocale))) throw new Error(`Locale: Date.${name}(): Invalid arguments`);
    const format = args.length === 3 ? args[2] : 0;
    if (typeof format !== 'string' && typeof format !== 'number') throw new Error(`Locale: Date.${name}(): Invalid datetime format`);
    const read = alone ? readStamp(current, args[0] as string, 0, day, time) : readStamp(QmlLocale.row(args[0] as QmlLocale), String(args[1]), format, day, time);
    if (day) return new QmlDate(read);
    // (a time is today's; the app's language's alone, when it is not one, is midnight: QDateTime::setTime)
    const now = Date.now();
    const today = now + qtUtcOffset(now);
    return new QmlDate(Number.isNaN(read) && !alone ? NaN : qtLocalTime(today - (((today % DAY) + DAY) % DAY) + (read || 0)));
  };
  Object.defineProperty(value, 'name', { value: name });
  inQmlOnly(QmlDate, name, value);
}
inQmlOnly(QmlDate, 'timeZoneUpdated', (...args: unknown[]): void => {
  if (args.length) throw new Error('Locale: Date.timeZoneUpdated(): Invalid arguments');
});

// --- Item L10q18: Number.prototype.toLocaleString and toLocaleCurrencyString, Number.fromLocaleString, and
// String.prototype.localeCompare. A number written in the code (5).toLocaleString() has the page's own Number, so its
// functions are Qt's only while a plugin's code runs (inQml)

const OWN = { number: Number.prototype.toLocaleString, compare: String.prototype.localeCompare };
let running = 0;
let installed = false;
/** Runs a plugin's code */
export function inQml<T>(run: () => T): T {
  if (!installed) install();
  running++;
  try {
    return run();
  } finally {
    running--;
  }
}
function install(): void {
  installed = true;
  const define = (on: object, name: string, value: unknown): unknown => Object.defineProperty(on, name, { value, writable: true, configurable: true });
  const inPlugin = (): boolean => running > 0;
  const invalid = (name: string): Error => new Error(`Locale: Number.${name}(): Invalid arguments`);
  define(Number.prototype, 'toLocaleString', function toLocaleString(this: unknown, ...args: unknown[]): string {
    if (!running) return OWN.number.apply(this as number, args as []);
    if (extended && args.length > 3) throw invalid('toLocaleString');
    if (extended && !args.length) return numberText(current, Number(this), 'g', 6, 0);
    const [locale, format = 'f', precision = 2] = args;
    if (!extended || !(locale instanceof QmlLocale)) {
      // (QV4's own: the number's text)
      if (typeof this !== 'number' && !(this instanceof Number)) throw new TypeError('Type error');
      return String(this);
    }
    if ((args.length > 1 && typeof args[1] !== 'string') || typeof precision !== 'number') throw invalid('toLocaleString');
    // (the letter as C++'s char)
    const letter = String.fromCharCode(((format as string) || 'f').charCodeAt(0) & 255);
    return numberText(QmlLocale.row(locale), Number(this), letter, whole(precision), locale.numberOptions);
  });
  inQmlOnly(Number.prototype, 'toLocaleCurrencyString', function toLocaleCurrencyString(this: unknown, ...args: unknown[]): string {
    if (args.length > 2) throw invalid('toLocaleCurrencyString');
    if (!args.length) return numberText(current, Number(this), 'g', 6, 0);
    const [locale, symbol] = args;
    if (!(locale instanceof QmlLocale)) throw invalid('toLocaleCurrencyString');
    // (Qt's message, of the other function)
    if (args.length > 1 && typeof symbol !== 'string') throw invalid('toLocaleString');
    return moneyText(QmlLocale.row(locale), Number(this), symbol as string | undefined, locale.numberOptions);
  }, inPlugin);
  inQmlOnly(Number, 'fromLocaleString', function fromLocaleString(...args: unknown[]): number {
    const locale = args.length === 2 ? args[0] : null;
    if (args.length < 1 || args.length > 2 || (locale !== null && !(locale instanceof QmlLocale))) throw invalid('fromLocaleString');
    const text = String(args[args.length - 1]);
    if (!text) return NaN;
    const value = locale ? readNumber(QmlLocale.row(locale), text, locale.numberOptions) : readNumber(current, text, 0);
    if (value === null) throw new Error('Locale: Number.fromLocaleString(): Invalid format');
    return value;
  }, inPlugin);
  // (QString::localeAwareCompare in WebAssembly is C's strcoll, which is strcmp: the difference of the first bytes that
  // are others, so "B" comes before "a")
  define(String.prototype, 'localeCompare', function localeCompare(this: unknown, ...args: unknown[]): number {
    if (!running) return OWN.compare.apply(String(this), args as [string]);
    const [a, b] = [this, args[0]].map((text) => new TextEncoder().encode(String(text)));
    const at = a.findIndex((byte, i) => byte !== b[i]);
    return at < 0 ? -(b[a.length] ?? 0) : a[at] - (b[at] ?? 0);
  });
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
  if (!m?.[2]) return stampOf(new Date(qtLocalTime(start.getTime())));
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
