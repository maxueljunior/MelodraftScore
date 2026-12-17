/** The rules of a _headers file, in its order: the address and what each line does (null: the header is dropped). */
export type HeaderRules = { address: RegExp; lines: [string, string | null][] }[];
export function readRules(text: string): HeaderRules;
export function headersFor(rules: HeaderRules, path: string): Record<string, string>;
export function localHeaders(file: string): (path: string) => Record<string, string>;
