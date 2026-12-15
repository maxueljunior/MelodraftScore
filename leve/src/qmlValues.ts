// Item L10q13: the values of a user's plugin's ListModel that JSON would change, as they go between the page (the
// window) and the worker (the script): a date stays a date and an address (a role of type Url) stays an address.

/** An address as a ListModel's Url role reads it in QML (a QUrl, given to JavaScript as the `url` value type): an
 *  object whose text is the address, also in JSON, with no other property (not a JavaScript URL) */
export class QmlUrl {
  readonly #href: string;
  constructor(href: unknown) {
    this.#href = String(href ?? '');
  }
  toString(): string {
    return this.#href;
  }
  toJSON(): string {
    return this.#href;
  }
}

// Item L10q14: a date's texts as QML's JavaScript writes them (QV4's DatePrototype, qtdeclarative 6.10.2
// src/qml/jsruntime/qv4dateobject.cpp: ToString, ToDateString, ToTimeString and ToUTCString, which take QDateTime's and
// QDate's Qt::TextDate), and not as the browser does: "Tue Dec 15 09:30:00 2026 GMT-0300"
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const BaseDate = globalThis.Date;
const P = BaseDate.prototype;
const MAX_TIME = 8.64e15;

// Item L10q15: the local time of a date as QML's JavaScript has it. QV4 takes the offset from UTC at each time from
// QDateTimePrivate::expressUtcAsLocal (qtbase 6.10.2 src/corelib/time/qdatetime.cpp). From the start of the year 1 in
// UTC on, the system's localtime() gives it, which in WebAssembly is the browser's own (also the old local mean time,
// -03:06:28 in São Paulo); before it, out of the system's range, Qt uses the offset at the same day and time of a year
// from 1970 to 1996 that starts on the same weekday and is a leap year if this one is (systemTimeYearMatching, the
// lists for Q_OS_WASM), with that year's daylight saving time.
/** The first time the system's time functions handle in the prototype (computeSystemMillisRange): 0001-01-01 UTC */
const SYSTEM_START = -62_135_596_800_000;
const LEAP_EARLY = [1984, 1996, 1980, 1992, 1976, 1988, 1972];
const REGULAR_EARLY = [1978, 1973, 1974, 1975, 1970, 1971, 1977];
const isLeap = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
/** The browser's offset from UTC at a time, in milliseconds, from its local fields (as localtime() reads them in
 *  WebAssembly: getTimezoneOffset can drop the seconds of a local mean time, -03:06:28) */
const browserOffset = (utc: number): number => {
  const d = new BaseDate(utc);
  const wall = new BaseDate(0);
  P.setUTCFullYear.call(wall, P.getFullYear.call(d), P.getMonth.call(d), P.getDate.call(d));
  P.setUTCHours.call(wall, P.getHours.call(d), P.getMinutes.call(d), P.getSeconds.call(d), P.getMilliseconds.call(d));
  return P.getTime.call(wall) - utc;
};

/** The year from 1970 to 1996 that stands for an early `year` (systemTimeYearMatching) */
const matchingYear = (year: number): number => {
  const start = new BaseDate(0);
  P.setUTCFullYear.call(start, year, 0, 1);
  return (isLeap(year) ? LEAP_EARLY : REGULAR_EARLY)[P.getUTCDay.call(start)];
};
/** Local time's offset from UTC (milliseconds) at the UTC time `utc`, as QV4 has it (QLocalTime::getUtcOffset) */
export function qtUtcOffset(utc: number): number {
  if (Number.isNaN(utc)) return NaN;
  if (utc >= SYSTEM_START) return browserOffset(utc);
  const fake = new BaseDate(utc);
  P.setUTCFullYear.call(fake, matchingYear(P.getUTCFullYear.call(fake)));
  return browserOffset(P.getTime.call(fake));
}
/** The time of a local date and time (`wall`, milliseconds as if UTC) that Qt made without JavaScript: a QDateTime read
 *  from a text (item L10q18; QDateTimePrivate::localStateAtMillis). The system's mktime() in WebAssembly is the browser's
 *  Date(year, …), which takes 0 to 99 as 1900 to 1999: Qt keeps the years 70 to 99 so changed, and reads the ones before
 *  (which would be a time before 1970) by a year with the same calendar, as the ones before the year 1 */
export function qtLocalTime(wall: number): number {
  const f = new BaseDate(wall);
  const year = P.getUTCFullYear.call(f);
  if (year >= 100) return utcOf(wall);
  P.setUTCFullYear.call(f, year >= 70 ? year + 1900 : matchingYear(year));
  const near = P.getTime.call(f);
  return utcOf(near) + (year >= 70 ? 0 : wall - near);
}
/** QV4's LocalTZA: the standard offset in effect now (QLocalTime::getCurrentStandardUtcOffset, whose mktime() in
 *  WebAssembly takes the larger of this year's January and July offsets behind UTC) */
const standardOffset = (): number => {
  const year = new BaseDate().getFullYear();
  return -Math.max(new BaseDate(year, 0, 1).getTimezoneOffset(), new BaseDate(year, 6, 1).getTimezoneOffset()) * 60_000;
};
/** The local time of a date (milliseconds, as if UTC) */
const wallOf = (d: Date): number => {
  const t = P.getTime.call(d);
  return t + qtUtcOffset(t);
};
/** The UTC time of a local time `wall`. Where QV4's UTC() reads the offset inside the system's range, the browser's
 *  own conversion (the same offsets); before it, QV4's: wall - LocalTZA - DaylightSavingTA(wall - LocalTZA) */
function utcOf(wall: number): number {
  if (!Number.isFinite(wall)) return NaN;
  const at = wall - standardOffset();
  if (at < SYSTEM_START) return wall - qtUtcOffset(at);
  const f = new BaseDate(wall);
  const fields = [P.getUTCMonth, P.getUTCDate, P.getUTCHours, P.getUTCMinutes, P.getUTCSeconds, P.getUTCMilliseconds].map((g) => g.call(f)) as [number, number, number, number, number, number];
  const year = P.getUTCFullYear.call(f);
  // (the Date constructor reads 0 to 99 as 1900 to 1999: those years go through one 400 years later, in the same
  // calendar and, before time zones, with the same offset)
  if (year < 0 || year > 99) return P.getTime.call(new BaseDate(year, ...fields));
  const d = new BaseDate(year + 400, ...fields);
  return P.setFullYear.call(d, year);
}
const timeClip = (t: number): number => (Math.abs(t) <= MAX_TIME ? Math.trunc(t) + 0 : NaN);
/** An ISO text QV4 reads as a local time (ParseString: a date and a time, without an offset) */
const LOCAL_ISO = /^(?:[+-]\d{6}|\d{4})(?:-\d\d){0,2}T\d\d:\d\d(?::\d\d(?:\.\d{3})?)?$/;
/** Date.parse as QV4 has it: a local ISO time through utcOf, the rest as the browser reads it */
function qtParse(text: unknown): number {
  const s = String(text);
  if (LOCAL_ISO.test(s)) {
    const wall = BaseDate.parse(`${s}Z`);
    if (!Number.isNaN(wall)) return timeClip(utcOf(wall));
  }
  return BaseDate.parse(s);
}

/** A number as C's "%0<width>d" writes it (the sign counts in the width: -45 is "-045") */
const padded = (n: number, width: number): string => (n < 0 ? `-${String(-n).padStart(width - 1, '0')}` : String(n).padStart(width, '0'));
/** A date's fields, in the local time or in UTC */
const fieldsOf = (d: Date, utc: boolean) => {
  const f = utc ? d : new BaseDate(wallOf(d));
  const year = P.getUTCFullYear.call(f);
  return {
    // (QDate has no year 0: the year before 1 is -1, so the JavaScript year 0 is Qt's -1, and -44 is -45)
    year: year <= 0 ? year - 1 : year,
    month: P.getUTCMonth.call(f),
    day: P.getUTCDate.call(f),
    weekDay: P.getUTCDay.call(f),
    time: [P.getUTCHours.call(f), P.getUTCMinutes.call(f), P.getUTCSeconds.call(f)].map((n) => padded(n, 2)).join(':'),
  };
};
/** QDate::toString(Qt::TextDate): "Tue Dec 15 2026" (the day not padded, the year to four digits) */
const textDate = (d: Date, utc: boolean): string => {
  const f = fieldsOf(d, utc);
  return `${DAYS[f.weekDay]} ${MONTHS[f.month]} ${f.day} ${padded(f.year, 4)}`;
};
/** QDateTime::toString(Qt::TextDate): the time between the day and the year, "Tue Dec 15 09:30:00 2026" */
const textDateTime = (d: Date, utc: boolean): string => {
  const f = fieldsOf(d, utc);
  return `${DAYS[f.weekDay]} ${MONTHS[f.month]} ${f.day} ${f.time} ${padded(f.year, 4)}`;
};
const valid = (d: Date): boolean => !Number.isNaN(BaseDate.prototype.getTime.call(d));

/** The text of a date in QML's JavaScript (Date.prototype.toString, and a date put in a text): the local time, then
 *  "GMT" and the offset from UTC at that time (none when it is 0), as hours and minutes cut, not rounded */
export function qtDateString(d: Date): string {
  if (!valid(d)) return 'Invalid Date';
  const offset = qtUtcOffset(P.getTime.call(d)) / 60_000;
  const hours = Math.trunc(Math.abs(offset) / 60);
  const minutes = Math.trunc(Math.abs(offset)) % 60;
  return `${textDateTime(d, false)} GMT${offset ? `${offset > 0 ? '+' : '-'}${padded(hours, 2)}${padded(minutes, 2)}` : ''}`;
}

/** Date as a plugin's script and its window's bindings have it: the browser's Date, with QML's texts (toString,
 *  toDateString, toTimeString, toUTCString and toGMTString; an invalid date's date and time texts are empty, as an
 *  invalid QDate's and QTime's), and Date() called as a function giving the text of now. The local time (the
 *  constructor with fields, parse, and the local getters and setters) is QV4's (L10q15). The app's Date stays as it is. */
class QtDate extends BaseDate {
  constructor(...args: unknown[]) {
    // (with two or more fields, QV4's DateCtor makes the local time and takes UTC() of it)
    const value =
      args.length >= 2 ? [timeClip(utcOf((BaseDate.UTC as (...a: unknown[]) => number)(...args)))]
      : args.length === 1 && typeof args[0] === 'string' ? [qtParse(args[0])]
      : args;
    super(...(value as []));
  }
  static override parse(text: string): number {
    return qtParse(text);
  }
  override toString(): string {
    return qtDateString(this);
  }
  override toDateString(): string {
    return valid(this) ? textDate(this, false) : '';
  }
  override toTimeString(): string {
    return valid(this) ? fieldsOf(this, false).time : '';
  }
  override toUTCString(): string {
    return valid(this) ? `${textDateTime(this, true)} GMT` : 'Invalid Date';
  }
}
// The local getters and setters: QV4's LocalTime() of the time, read or changed as UTC, and UTC() of the result
const method = (name: string, value: (this: Date, ...a: number[]) => number) =>
  Object.defineProperty(QtDate.prototype, name, { value, writable: true, configurable: true });
const UTC_GETTERS = { FullYear: P.getUTCFullYear, Month: P.getUTCMonth, Date: P.getUTCDate, Day: P.getUTCDay, Hours: P.getUTCHours, Minutes: P.getUTCMinutes, Seconds: P.getUTCSeconds, Milliseconds: P.getUTCMilliseconds };
for (const [name, get] of Object.entries(UTC_GETTERS)) method(`get${name}`, function () { return get.call(new BaseDate(wallOf(this))); });
method('getYear', function () { return P.getUTCFullYear.call(new BaseDate(wallOf(this))) - 1900; });
method('getTimezoneOffset', function () { return (P.getTime.call(this) - wallOf(this)) / 60_000; });
const UTC_SETTERS = { FullYear: P.setUTCFullYear, Month: P.setUTCMonth, Date: P.setUTCDate, Hours: P.setUTCHours, Minutes: P.setUTCMinutes, Seconds: P.setUTCSeconds, Milliseconds: P.setUTCMilliseconds };
for (const [name, set] of Object.entries(UTC_SETTERS)) {
  method(`set${name}`, function (...a: number[]) {
    const t = P.getTime.call(this);
    // (setFullYear of an invalid date starts from +0, the others stay invalid)
    const local = new BaseDate(Number.isNaN(t) ? (name === 'FullYear' ? 0 : NaN) : wallOf(this));
    (set as (...v: number[]) => number).apply(local, a);
    return P.setTime.call(this, timeClip(utcOf(P.getTime.call(local))));
  });
}
method('setYear', function (year: number) {
  const y = Number(year);
  if (Number.isNaN(y)) return P.setTime.call(this, NaN);
  const whole = Math.trunc(y);
  return this.setFullYear(whole >= 0 && whole <= 99 ? y + 1900 : y);
});
// (toGMTString is the same function as toUTCString, in QV4 as in the standard)
Object.defineProperty(QtDate.prototype, 'toGMTString', { value: QtDate.prototype.toUTCString, writable: true, configurable: true });
Object.defineProperty(QtDate, 'name', { value: 'Date' });
// Item L10q19: the setters a script calls on a date just read from a property (qmlLive.ts's writeBackDates): a date's
// own, unless it is a `property date`'s, which is then written back to the property
Object.defineProperty(QtDate.prototype, '__live', {
  value(this: Record<string, (...a: unknown[]) => unknown>, name: string) {
    return (...a: unknown[]) => this[name](...a);
  },
  writable: true,
  configurable: true,
});
/** A copy of a `property date`'s date, which `back` gets when the script changes it in the statement that read it */
export function liveDate(d: Date, back: (changed: Date) => void): Date {
  const copy = new QmlDate(d.getTime()) as Date & Record<string, (...a: unknown[]) => unknown>;
  Object.defineProperty(copy, '__live', {
    value: (name: string) => (...a: unknown[]) => {
      const given = copy[name](...a);
      back(copy);
      return given;
    },
  });
  return copy;
}
export const QmlDate = new Proxy(QtDate, { apply: () => qtDateString(new BaseDate()) }) as DateConstructor;

/** Item L10q13: a text as a date, as QVariant converts a QString to a QDateTime (QDateTime::fromString with
 *  Qt::ISODate; without an offset, the local time); another text is an invalid date */
export const isoDate = (text: string): Date => {
  const s = text.trim();
  if (!/^\d{4}-\d\d-\d\d(T\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d(:?\d\d)?)?)?$/.test(s)) return new QmlDate(NaN);
  return new QmlDate(s.length === 10 ? `${s}T00:00:00` : s);
};

// Item L10q17: the properties a QML declares (property var, string, date...), as its JavaScript reads and sets them
/** What a declared property without a value is, by its type; only the types listed here are kept by their type */
const EMPTY: Record<string, () => unknown> = {
  var: () => undefined, variant: () => undefined, string: () => '', date: () => new QmlDate(NaN), int: () => 0, real: () => 0, double: () => 0, bool: () => false,
};
export const isTyped = (type: string): boolean => Object.hasOwn(EMPTY, type);
export const emptyProperty = (type: string): unknown => (isTyped(type) ? EMPTY[type]() : undefined);
const cannot = (v: unknown, to: string): Error => {
  if (typeof v === 'function') return new Error(`Cannot assign JavaScript function to ${to}`);
  const from = v === undefined ? '[undefined]' : v === null ? 'std::nullptr_t' : typeof v === 'string' ? 'QString' : typeof v === 'boolean' ? 'bool' : typeof v === 'number' ? (Number.isInteger(v) ? 'int' : 'double') : 'QJSValue';
  return new Error(`Cannot assign ${from} to ${to}`);
};
/** A number kept in an int: cut (a text's, rounded: QString::toInt, then QVariant's double to int) */
const asInt = (value: unknown): number => {
  if (typeof value === 'number') return Number.isFinite(value) ? Math.trunc(value) + 0 : 0;
  if (typeof value === 'boolean') return Number(value);
  const n = typeof value === 'string' && value.trim() ? Number(value) : NaN;
  if (!Number.isFinite(n)) throw cannot(value, 'int');
  return Math.sign(n) * Math.round(Math.abs(n)) + 0;
};
/** `value` as a declared property of `type` keeps it, or QML's error (the prototype). A date given to a string is its
 *  text; a text given to a date is read as ISO; a date is kept as a copy (a QDateTime), also by a var: what the script
 *  changes later in the date it gave does not change the property's, but what it changes in the date it reads from a
 *  var does. Item L10q19: the numbers and bool, as the prototype converts them */
export function asProperty(type: string, value: unknown): unknown {
  if (type === 'string') {
    if (typeof value === 'string') return value;
    if (typeof value === 'number') return qtNumberText(value);
    if (value === null) return '';
    if (value instanceof Date) return qtDateString(value);
    const address = value instanceof QmlUrl || (typeof URL === 'function' && value instanceof URL);
    if (value === undefined || typeof value === 'function' || (typeof value === 'object' && !address && !Array.isArray(value))) throw cannot(value, 'QString');
    return String(value);
  }
  if (type === 'date') {
    const d = value instanceof Date ? new QmlDate(value.getTime()) : typeof value === 'string' ? isoDate(value) : null;
    if (!d || (typeof value === 'string' && !valid(d))) throw cannot(value, 'QDateTime');
    return d;
  }
  if (type === 'int') return asInt(value);
  if (type === 'real' || type === 'double') {
    if (value === undefined || typeof value === 'function') throw cannot(value, 'double');
    return value instanceof Date ? value.getTime() : typeof value === 'object' && value !== null ? NaN : Number(value);
  }
  if (type === 'bool') {
    if (value === undefined || typeof value === 'function') throw cannot(value, 'bool');
    return !!value;
  }
  return value instanceof Date ? new QmlDate(value.getTime()) : value;
}

/** Item L10q20: a number given to a text property: Qt's text (QLocaleData::doubleToString, the shortest form, an exponent
 *  of two digits), not JavaScript's: "nan", "1e-07", "1e+15" */
export function qtNumberText(n: number): string {
  if (Number.isNaN(n)) return 'nan';
  if (!Number.isFinite(n)) return n < 0 ? '-inf' : 'inf';
  if (Number.isInteger(n) && Math.abs(n) < 2 ** 31) return String(n);
  const [, sign, head, rest, exp] = /^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(n.toExponential())!;
  const digits = head + (rest ?? '');
  const point = Number(exp) + 1;
  const room = 4 + (digits.length <= point && digits.length > 1 ? 1 : digits.length === 1 && point <= 0 ? -1 : 0);
  if (point <= 0 ? 1 - point > room : point > digits.length + room) return `${sign}${head}${rest ? `.${rest}` : ''}e${exp[0]}${exp.slice(1).padStart(2, '0')}`;
  if (point <= 0) return `${sign}0.${'0'.repeat(-point)}${digits}`;
  return sign + (point >= digits.length ? digits.padEnd(point, '0') : `${digits.slice(0, point)}.${digits.slice(point)}`);
}

/** The same for a control's own property, whose type may be a number kept between the control's from and to ("range int") */
export function asKept(type: string, value: unknown, of: Record<string, unknown>): unknown {
  if (!type.startsWith('range ')) return asProperty(type, value);
  const [n, from, to] = [asProperty(type.slice(6), value), of.from, of.to].map(Number);
  return Math.min(Math.max(from, to), Math.max(from, n));
}

/** A ListModel (pluginRuntime.ts's), as a control's model */
export const isListModel = (v: unknown): v is { count: number; toJSON(): unknown[] } =>
  typeof v === 'object' && v !== null && 'setProperty' in v && 'toJSON' in v;
/** A list's or a ComboBox's items: its model's (a list, a number, a ListModel; item L10q20: a text's characters,
 *  and a number rounded, as QQmlListAccessor has them) */
export const listItems = (m: unknown): unknown[] =>
  Array.isArray(m) ? m : isListModel(m) ? m.toJSON() : typeof m === 'string' ? [...m] : typeof m === 'number' && m >= 0 ? Array.from({ length: Math.min(1000, Math.round(m)) }, (_, i) => i) : [];
const isRow = (item: unknown): item is Record<string, unknown> => typeof item === 'object' && item !== null && !(item instanceof Date);
/** A ComboBox's text and value of an item, by its textRole and its valueRole */
export const itemText = (item: unknown, role: unknown): string =>
  isRow(item) ? String(item[typeof role === 'string' && role ? role : 'text'] ?? item.modelData ?? '') : String(item);
export const itemValue = (item: unknown, role: unknown): unknown => (isRow(item) ? item[typeof role === 'string' && role ? role : 'value'] : item);

/** Item L10q18: a locale of Qt.locale() (qmlLocale.ts's QmlLocale) in a property: its data and its numberOptions, and
 *  what makes it again */
export abstract class QmlLocaleValue {
  abstract pack(): [string[], number];
  static unpack: ((row: string[], options: number) => QmlLocaleValue) | null = null;
}

const DATE = '__leveDate';
const URL_ = '__leveUrl';
const LOCALE = '__leveLocale';
/** undefined, NaN and the infinities, which JSON has not */
const RAW = '__leveRaw';
const RAWS: Record<string, unknown> = { undefined: undefined, NaN: NaN, Infinity: Infinity, '-Infinity': -Infinity };

/** A value JSON would change, marked: a date, an address and, with `raw`, undefined and the numbers JSON has not */
export function packOne(value: unknown, raw: boolean): Record<string, unknown> | null {
  if (value instanceof Date) return { [DATE]: value.getTime() };
  if (value instanceof QmlUrl || (typeof URL === 'function' && value instanceof URL)) return { [URL_]: String(value) };
  if (value instanceof QmlLocaleValue) return { [LOCALE]: value.pack() };
  if (raw && (value === undefined || (typeof value === 'number' && !Number.isFinite(value)))) return { [RAW]: String(value) };
  return null;
}

/** `value` as JSON can carry it: each date and address marked, to come back as one (unpackValues) */
export function packValues(value: unknown, raw = false): unknown {
  const text = JSON.stringify(value, function (this: Record<string, unknown>, key: string, v: unknown) {
    return packOne(this[key], raw) ?? v;
  }) as string | undefined;
  return text === undefined ? undefined : (JSON.parse(text) as unknown);
}
// Item L10q19: an object, a list or a date that is in two places (two properties, or inside another value) stays one:
// after its first place it is a mark that names it, in a table that goes with the values (also one that holds itself)
const REF = '__leveRef';
const SKIP = Symbol('skip');
/** Packs several values that go together; `skip`: the objects that are not plain data (a score's element), whose value is
 *  left out whole */
export class Packer {
  readonly refs: unknown[] = [];
  private readonly seen = new Map<object, { made: unknown; into: Record<string, unknown>; key: string | number; ref: number; skip: boolean }>();
  private readonly skip: (o: object) => boolean;
  constructor(skip: (o: object) => boolean = () => false) {
    this.skip = skip;
  }
  private loose = false;
  /** Puts `value`, as JSON can carry it, in `into`, unless it is not plain data; `loose`: without the parts of it that
   *  are not, as JSON leaves them out */
  put(into: Record<string, unknown>, key: string, value: unknown, loose = false): void {
    this.loose = loose;
    const v = this.copy(value, into, key, 0);
    if (v !== SKIP) into[key] = v;
  }
  private copy(value: unknown, into: Record<string, unknown>, key: string | number, depth: number): unknown {
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
    const one = value instanceof Date ? null : packOne(value, true);
    if (one || typeof value === 'number') return one ?? value;
    if (typeof value !== 'object' || depth > 500 || this.skip(value)) return SKIP;
    const before = this.seen.get(value);
    if (before) {
      if (before.skip) return SKIP;
      if (before.ref < 0) {
        before.ref = this.refs.push(before.made) - 1;
        before.into[before.key] = { [REF]: before.ref };
      }
      return { [REF]: before.ref };
    }
    if (isListModel(value)) return this.copy(value.toJSON(), into, key, depth);
    const list = Array.isArray(value);
    const proto = Object.getPrototypeOf(value) as unknown;
    if (!list && !(value instanceof Date) && proto !== Object.prototype && proto !== null) return SKIP;
    const made = (value instanceof Date ? packOne(value, true) : list ? [] : {}) as Record<string, unknown>;
    const at = { made, into, key, ref: -1, skip: false };
    this.seen.set(value, at);
    for (const k of value instanceof Date ? [] : list ? value.keys() : Object.keys(value)) {
      const v = this.copy((value as Record<string | number, unknown>)[k], made, k, depth + 1);
      if (v === SKIP && this.loose) {
        if (list) made[k] = null;
        continue;
      }
      if (v === SKIP) {
        at.skip = true;
        return SKIP;
      }
      made[k] = v;
    }
    return at.ref < 0 ? made : { [REF]: at.ref };
  }
}

/** A value as JSON, to tell whether it changed (an invalid date is not null, and not another date's text) */
export const packedText = (value: unknown): string => {
  const packer = new Packer();
  const into: Record<string, unknown> = {};
  packer.put(into, 'v', value);
  return JSON.stringify(packer.refs.length ? [into, packer.refs] : into);
};

/** `value` with the dates and addresses packValues marked made again (a copy) */
export const unpackValues = (value: unknown): unknown => unpacker([])(value);
/** The same for values a Packer packed, with its table: what was one is one again */
export function unpacker(refs: unknown[]): (value: unknown) => unknown {
  const made: unknown[] = [];
  const open = (value: unknown, ref = -1): unknown => {
    if (Array.isArray(value)) {
      const out: unknown[] = [];
      if (ref >= 0) made[ref] = out;
      for (const v of value) out.push(open(v));
      return out;
    }
    if (typeof value !== 'object' || value === null || value instanceof Date || value instanceof QmlUrl || value instanceof QmlLocaleValue) return value;
    const o = value as Record<string, unknown>;
    const keys = Object.keys(o);
    if (keys.length === 1) {
      const at = Number(o[REF]);
      if (keys[0] === REF) return at in made ? made[at] : (made[at] = open(refs[at], at));
      if (keys[0] === DATE) return new QmlDate(typeof o[DATE] === 'number' ? o[DATE] : NaN);
      if (keys[0] === URL_) return new QmlUrl(o[URL_]);
      if (keys[0] === LOCALE) return QmlLocaleValue.unpack!(...(o[LOCALE] as [string[], number]));
      if (keys[0] === RAW) return RAWS[String(o[RAW])];
    }
    const out: Record<string, unknown> = {};
    if (ref >= 0) made[ref] = out;
    // (what the page keeps for itself, as a canvas's pixels, has no marks: not copied)
    for (const k of keys) out[k] = k.startsWith('__') ? o[k] : open(o[k]);
    return out;
  };
  return (value) => open(value);
}
