// Types for feedback.mjs, for the unit tests (tests/unit/conversaoServico.test.ts).
export const MAX_TEXT: number;
export const KINDS: string[];
export const CONVERTERS: string[];
export const FAILURES: string[];
export const LANGS: string[];
export function feedbackRecord(body: Buffer, now?: number): { dia: string; tipo: string; motor: string; lingua: string; falha?: string; texto: string };
export function asksToSendFiles(body: Buffer): boolean;
