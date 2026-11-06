// parity overlay: types for keybase.js, for the unit tests (tests/unit/keyBase.test.ts)
export const US_BASE: Record<string, string>;
export function baseCharFor(code: string, layoutMap?: { get(code: string): string | undefined } | null): string;
export function installKeyBase(target: any, keyboard?: any): () => string;
