// parity overlay: types for computerfolders.js, for the unit tests (tests/unit/computerFolders.test.ts)
export interface FolderEntry {
  kind: 'file' | 'directory';
  name: string;
}
export interface FolderFileHandle extends FolderEntry {
  kind: 'file';
  getFile(): Promise<{ size: number; lastModified?: number; arrayBuffer(): Promise<ArrayBuffer> }>;
}
export interface FolderHandle extends FolderEntry {
  kind: 'directory';
  values(): AsyncIterable<FolderHandle | FolderFileHandle>;
  queryPermission?(options: { mode: string }): Promise<string>;
  requestPermission?(options: { mode: string }): Promise<string>;
}
export interface FolderRecord {
  path: string;
  kind: string;
  name?: string;
  handle: FolderHandle;
  keptAt: number;
}
export interface FolderStore {
  list(): Promise<FolderRecord[]>;
  put(record: FolderRecord): Promise<unknown>;
  delete(path: string): Promise<unknown>;
}
export interface FolderFS {
  mkdir(path: string): void;
  writeFile(path: string, data: Uint8Array): void;
  stat(path: string): { mode: number };
  isDir(mode: number): boolean;
  readdir(path: string): string[];
  unlink(path: string): void;
  rmdir(path: string): void;
}
export interface Limits {
  files: number;
  bytes: number;
  depth: number;
}
export const COMPUTER_DIR: string;
export const DB_NAME: string;
export const LET_GO_AFTER_MS: number;
export const READ_KINDS: Set<string>;
export const START_KINDS: Set<string>;
export function canPickKind(kind: string): boolean;
export function settingOf(settingsText: unknown, section: string, key: string): string;
export function openProjectsDir(settingsText: unknown): string;
export const LIMITS: Limits;
export function safeName(name: unknown): string;
export function computerFolderPath(kind: string, name: unknown): string;
export function kindOfPath(path: unknown): string | null;
export function canPickFolders(win: unknown): boolean;
export function unescapeIni(text: unknown): string;
export function namedInSettings(path: string, settingsText: unknown): boolean;
export function sortKeptFolders(records: FolderRecord[], settingsText: unknown, now?: number): { keep: FolderRecord[]; letGo: FolderRecord[] };
export interface FolderFile {
  path: string;
  data: Uint8Array | null;
  size: number;
  lastModified?: number;
}
export function readFolder(handle: FolderHandle, limits?: Limits, options?: { contents?: boolean }): Promise<{ files: FolderFile[]; bytes: number; skipped: number }>;
export function signatureOf(files: { path: string; size: number; lastModified?: number }[]): string;
export function writeFolder(FS: FolderFS, path: string, files: { path: string; data: Uint8Array | null }[]): number;
export function openFolderStore(idb?: IDBFactory): FolderStore;
export function createComputerFolders(options?: {
  store: FolderStore;
  win?: unknown;
  fs?: () => FolderFS | null;
  settingsText?: () => string;
  now?: () => number;
  log?: { warn?: (...args: unknown[]) => void; log?: (...args: unknown[]) => void };
  limits?: Limits;
}): {
  load(): Promise<{ loaded: string[]; pending: string[] }>;
  writeLoaded(FS: FolderFS): string[];
  pending(): string[];
  allow(): Promise<{ read: string[]; refused: string[]; waiting: string[] }>;
  pick(kind: string): Promise<string>;
  refresh(): Promise<string[]>;
  startInFor(dir: unknown): FolderHandle | null;
  openStartIn(): FolderHandle | null;
};
