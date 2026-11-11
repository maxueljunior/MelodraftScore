// parity overlay: types for keptautosave.js, for the unit tests (tests/unit/keptAutoSave.test.ts)
export interface AutoSaveRecord {
  id: string;
  path: string;
  projectPath: string;
  name: string;
  data: Uint8Array;
  savedAt: number;
}
export interface AutoSaveStore {
  list(): Promise<AutoSaveRecord[]>;
  put(record: AutoSaveRecord): Promise<unknown>;
  delete(id: string): Promise<unknown>;
}
export interface TabLocks {
  request(name: string, work: () => unknown): Promise<unknown>;
  query(): Promise<{ held?: { name: string }[] }>;
}
export const DB_NAME: string;
export const LOCK_PREFIX: string;
export const CLAIM_LOCK: string;
export function newTabId(): string;
export function openAutoSaveStore(idb?: IDBFactory): AutoSaveStore;
export function createAutoSaves(options?: {
  store: AutoSaveStore;
  locks?: TabLocks | null;
  tabId?: string;
  now?: () => number;
  log?: { warn?: (...args: unknown[]) => void };
}): {
  tabId: string;
  claim(): Promise<AutoSaveRecord | null>;
  keep(data: Uint8Array, path: string, projectPath: string, name: string): Promise<unknown>;
  drop(): Promise<unknown>;
  discard(): Promise<unknown>;
};
