// parity overlay: types for keptfiles.js, for the unit tests (tests/unit/keptFiles.test.ts)
export const KEPT_DIRS: string[];
export const STORAGE_PREFIX: string;
export const WORKSPACES_DIR: string;
export const MIDI_MAPPINGS_XML: string;
export const SHORTCUTS_XML: string;
export const EXTENSIONS_CONFIG_JSON: string;
export const BINARY_MARK: string;
export function keptText(FS: any, path: string): string;
export function fileContent(text: string): string | Uint8Array;
export function keptPaths(storage: Storage): string[];
export function restoreKeptFiles(FS: any, storage: Storage, dirs?: string[]): string[];
export function saveKeptFiles(FS: any, storage: Storage, dirs?: string[]): { written: string[]; removed: string[] };
export function keepFiles(
  FS: any,
  storage: Storage,
  options?: { dirs?: string[]; schedule?: (fn: () => void) => void; win?: any },
): { flush: () => { written: string[]; removed: string[] } };
export function forgetOldFetchCopies(idb?: IDBFactory): Promise<string>;
