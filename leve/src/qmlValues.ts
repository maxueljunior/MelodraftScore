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
/** A number as C's "%0<width>d" writes it (the sign counts in the width: -45 is "-045") */
const padded = (n: number, width: number): string => (n < 0 ? `-${String(-n).padStart(width - 1, '0')}` : String(n).padStart(width, '0'));
/** A date's fields, in the local time or in UTC */
const fieldsOf = (d: Date, utc: boolean) => {
  const p = BaseDate.prototype;
  const at = (local: () => number, inUtc: () => number) => (utc ? inUtc : local).call(d);
  const year = at(p.getFullYear, p.getUTCFullYear);
  return {
    // (QDate has no year 0: the year before 1 is -1, so the JavaScript year 0 is Qt's -1, and -44 is -45)
    year: year <= 0 ? year - 1 : year,
    month: at(p.getMonth, p.getUTCMonth),
    day: at(p.getDate, p.getUTCDate),
    weekDay: at(p.getDay, p.getUTCDay),
    time: [at(p.getHours, p.getUTCHours), at(p.getMinutes, p.getUTCMinutes), at(p.getSeconds, p.getUTCSeconds)].map((n) => padded(n, 2)).join(':'),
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
  const offset = -BaseDate.prototype.getTimezoneOffset.call(d);
  const hours = Math.trunc(Math.abs(offset) / 60);
  const minutes = Math.trunc(Math.abs(offset)) % 60;
  return `${textDateTime(d, false)} GMT${offset ? `${offset > 0 ? '+' : '-'}${padded(hours, 2)}${padded(minutes, 2)}` : ''}`;
}

/** Date as a plugin's script and its window's bindings have it: the browser's Date, with QML's texts (toString,
 *  toDateString, toTimeString, toUTCString and toGMTString; an invalid date's date and time texts are empty, as an
 *  invalid QDate's and QTime's), and Date() called as a function giving the text of now. The app's Date stays as it is. */
class QtDate extends BaseDate {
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
// (toGMTString is the same function as toUTCString, in QV4 as in the standard)
Object.defineProperty(QtDate.prototype, 'toGMTString', { value: QtDate.prototype.toUTCString, writable: true, configurable: true });
Object.defineProperty(QtDate, 'name', { value: 'Date' });
export const QmlDate = new Proxy(QtDate, { apply: () => qtDateString(new BaseDate()) }) as DateConstructor;

const DATE = '__leveDate';
const URL_ = '__leveUrl';

/** `value` as JSON can carry it: each date and address marked, to come back as one (unpackValues) */
export function packValues(value: unknown): unknown {
  if (value === undefined) return undefined;
  return JSON.parse(
    JSON.stringify(value, function (this: Record<string, unknown>, key: string, v: unknown) {
      const own = this[key];
      if (own instanceof Date) return { [DATE]: own.getTime() };
      if (own instanceof QmlUrl || (typeof URL === 'function' && own instanceof URL)) return { [URL_]: String(own) };
      return v;
    }),
  ) as unknown;
}

/** `value` with the dates and addresses packValues marked made again (a copy) */
export function unpackValues(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(unpackValues);
  if (typeof value !== 'object' || value === null || value instanceof Date || value instanceof QmlUrl) return value;
  const o = value as Record<string, unknown>;
  const keys = Object.keys(o);
  if (keys.length === 1 && keys[0] === DATE) return new QmlDate(typeof o[DATE] === 'number' ? o[DATE] : NaN);
  if (keys.length === 1 && keys[0] === URL_) return new QmlUrl(o[URL_]);
  return Object.fromEntries(keys.map((k) => [k, unpackValues(o[k])]));
}
