// parity overlay: types for keptscores.js, for the unit tests (tests/unit/keptScores.test.ts)
export interface KeptScoreStore {
  list(): Promise<{ path: string; handle: any }[]>;
  put(path: string, handle: any): Promise<unknown>;
  delete(path: string): Promise<unknown>;
}
export const DB_NAME: string;
export const KEPT_DIR: string;
export const RECENT_FILES_JSON: string;
export function baseName(path: unknown): string;
export function keptScorePath(id: string, name: string): string;
export function newKeptId(): string;
export function recentPathsFromJson(text: unknown): string[] | null;
export function openIndexedDbStore(idb?: IDBFactory): KeptScoreStore;
export function createKeptScores(options?: {
  store: KeptScoreStore;
  recentPaths?: string[] | null;
  newId?: () => string;
  log?: { warn?: (...args: unknown[]) => void };
}): {
  ready: Promise<string[]>;
  has(path: string): boolean;
  get(path: string): any;
  pathFor(handle: any, name: string): Promise<string>;
  remember(path: string, handle: any): Promise<string[]>;
  forget(path: string): void;
};
export function readKeptFile(handle: any, options: { ask: boolean }): Promise<{ file?: any; error?: 'needs-click' | 'denied' | 'missing' }>;
