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
  if (keys.length === 1 && keys[0] === DATE) return new Date(typeof o[DATE] === 'number' ? o[DATE] : NaN);
  if (keys.length === 1 && keys[0] === URL_) return new QmlUrl(o[URL_]);
  return Object.fromEntries(keys.map((k) => [k, unpackValues(o[k])]));
}
