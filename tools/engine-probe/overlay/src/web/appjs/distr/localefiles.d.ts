// parity overlay: types for localefiles.js, for the unit tests (tests/unit/localeFiles.test.ts)
export const LOCALE_DIR: string;
export const LANGUAGE_RESOURCE_NAMES: string[];
export const SYSTEM_LANGUAGE_CODE: string;
export const PLACEHOLDER_LANGUAGE_CODE: string;
export const SETTINGS_INI: string;
export function iniLanguage(iniText: string | null | undefined): string;
export function effectiveLanguageCode(languageCode: string, languages: Set<string>, systemLanguages: readonly string[]): string;
export function languageFileNames(code: string, folderFiles: unknown): string[];
export interface LocaleFile { path: string; data: Uint8Array; modified?: number }
export function lastModifiedOf(response: unknown): number;
export function fetchLocaleFiles(options: {
  fetch: (url: string) => Promise<{ ok: boolean; status: number; arrayBuffer: () => Promise<ArrayBuffer>; headers?: { get: (name: string) => string | null } }>;
  storage: Storage | null;
  systemLanguages: readonly string[];
  baseUrl?: string;
}): Promise<{ code: string; files: LocaleFile[]; errors: string[] }>;
export function writeLocaleFiles(FS: any, files: LocaleFile[]): string[];
