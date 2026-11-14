// parity overlay: types for languageupdates.js, for the unit tests (tests/unit/languageUpdates.test.ts)
export const LANGUAGES_UPSTREAM: string;
export const LANGUAGES_SITE_DIR: string;
export const LANGUAGE_FILE_NAME: RegExp;
export const USER_LOCALE_DIR: string;
export const DB_NAME: string;
export function siteUrlOf(url: unknown): string | null;
export function appFileUrlOf(path: unknown): string | null;
export function setModified(FS: any, path: string, modified: number): void;
export interface KeptLanguageFile { path: string; data: Uint8Array; modified: number }
export interface LanguageStore {
  list: () => Promise<KeptLanguageFile[]>;
  put: (record: KeptLanguageFile) => Promise<unknown>;
}
export function openLanguageStore(idb?: IDBFactory): LanguageStore;
export function createLanguageUpdates(options: {
  fetch: (url: string, init?: any) => Promise<any>;
  fs: () => any;
  store: LanguageStore;
  log?: { warn?: (...args: any[]) => void };
}): {
  load: (url: string, path: string, onProgress?: ((current: number, total: number) => void) | null) => Promise<{ ok: boolean; bytes: number; error: string }>;
  keep: (paths: string[]) => Promise<string[]>;
  restore: () => Promise<KeptLanguageFile[]>;
};
export function writeKeptLanguageFiles(FS: any, files: KeptLanguageFile[]): string[];
