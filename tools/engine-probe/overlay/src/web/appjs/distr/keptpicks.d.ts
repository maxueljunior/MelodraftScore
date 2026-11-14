// parity overlay: types for keptpicks.js, for the unit tests (tests/unit/keptPicks.test.ts)
export interface PickedRecord {
  path: string;
  blob: Blob | Uint8Array;
  name?: string;
  size?: number;
  keptAt: number;
}
export interface PickedStore {
  list(): Promise<PickedRecord[]>;
  put(record: PickedRecord): Promise<unknown>;
  delete(path: string): Promise<unknown>;
}
export interface PickerType {
  description: string;
  accept: Record<string, string[]>;
}
export interface MiniFS {
  mkdir(path: string): void;
  writeFile(path: string, data: Uint8Array): void;
}
export const DB_NAME: string;
export const PICKED_DIR: string;
export const LET_GO_AFTER_MS: number;
export function newPickId(now?: number, random?: () => number): string;
export function pickedPath(id: string, name: string): string;
export function pickedFolder(path: unknown): string | null;
export function isScoreFilter(filters: unknown): boolean;
export function isScoreFieldFilter(filters: unknown): boolean;
export function pickerTypesOf(filters: unknown): { types: PickerType[]; all: boolean; accept: string[] };
export function openPickedStore(idb?: IDBFactory): PickedStore;
export function sortKept(records: PickedRecord[], settingsText: unknown, now?: number): { keep: PickedRecord[]; letGo: PickedRecord[] };
export function writePicked(FS: MiniFS, files: { path: string; data: Uint8Array }[]): string[];
export function createPickedFiles(options?: {
  store: PickedStore;
  settingsText?: () => string;
  now?: () => number;
  log?: { warn?: (...args: unknown[]) => void; log?: (...args: unknown[]) => void };
}): {
  load(): Promise<{ path: string; data: Uint8Array }[]>;
  keep(file: Blob & { name: string }, id?: string): Promise<string>;
};
export function pickFile(options: {
  win?: unknown;
  filters: unknown;
  pickWithInput: (accept: string[]) => Promise<File | null>;
  id?: string;
  startIn?: unknown;
}): Promise<{ file: File } | null>;
