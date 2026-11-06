// parity overlay: types for keptfiles.js, for the unit tests (tests/unit/keptFiles.test.ts)
export const KEPT_DIRS: string[];
export const STORAGE_PREFIX: string;
export function keptPaths(storage: Storage): string[];
export function restoreKeptFiles(FS: any, storage: Storage, dirs?: string[]): string[];
export function saveKeptFiles(FS: any, storage: Storage, dirs?: string[]): { written: string[]; removed: string[] };
export function keepFiles(
  FS: any,
  storage: Storage,
  options?: { dirs?: string[]; schedule?: (fn: () => void) => void; win?: any },
): { flush: () => { written: string[]; removed: string[] } };
export function forgetOldFetchCopies(idb?: IDBFactory): Promise<string>;
