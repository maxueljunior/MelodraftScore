// parity overlay: types for qtlocale.js, for the unit tests (tests/unit/qtLocale.test.ts)
export interface QtLocaleId { language: number; script: number; territory: number }
export function idFromName(name: string): QtLocaleId;
export function idName(id: QtLocaleId, separator?: string): string;
export function withLikelySubtagsAdded(id: QtLocaleId): QtLocaleId;
export function withLikelySubtagsRemoved(id: QtLocaleId): QtLocaleId;
export function systemUiLanguages(systemLanguages: readonly string[] | null | undefined, separator?: string): string[];
