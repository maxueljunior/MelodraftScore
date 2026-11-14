// Types for languagesproxy.mjs, for the unit tests (tests/unit/languageUpdates.test.ts)
export const LANGUAGES_UPSTREAM: string;
export const LANGUAGE_FILE_NAME: RegExp;
export function languageFileName(path: string): string | null;
export function contentTypeOf(name: string): string;
export interface LanguagesProxyAnswer { status: number; body: Buffer; error: string }
export function createLanguagesProxy(options?: {
  fetch?: (url: string, init?: any) => Promise<{ ok: boolean; status: number; arrayBuffer: () => Promise<ArrayBuffer> }>;
  now?: () => number;
  ttlMs?: number;
  timeoutMs?: number;
  upstream?: string;
  maxKept?: number;
}): { get: (name: string) => Promise<LanguagesProxyAnswer> };
