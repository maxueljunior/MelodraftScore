// Types for make-braille-tables.mjs, for the unit tests (tests/unit/brailleTables.test.ts)
export function installedNames(cmakeText: string): string[];
export function decodeTable(bytes: Uint8Array): string;
export function includesOf(text: string): string[];
