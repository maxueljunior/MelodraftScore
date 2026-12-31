// HTML by template: everything put in is escaped, except what another template made.

export class Raw {
  constructor(readonly text: string) {}
  toString(): string {
    return this.text;
  }
}
export const raw = (text: string): Raw => new Raw(text);

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escape = (text: string): string => text.replace(/[&<>"']/g, (c) => ESCAPES[c]!);

type Part = Raw | string | number | false | null | undefined | Part[];

const show = (part: Part): string =>
  part instanceof Raw ? part.text : Array.isArray(part) ? part.map(show).join('') : part === false || part == null ? '' : escape(String(part));

export function html(strings: TemplateStringsArray, ...parts: Part[]): Raw {
  let out = strings[0]!;
  parts.forEach((part, i) => (out += show(part) + strings[i + 1]!));
  return raw(out);
}

/** Data for the page's script: "<" cannot close the element it is in. */
export const data = (value: unknown): Raw => raw(JSON.stringify(value).replaceAll('<', '\\u003c'));
