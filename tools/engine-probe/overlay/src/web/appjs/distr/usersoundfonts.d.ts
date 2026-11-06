// parity overlay: types for usersoundfonts.js, for the unit tests (tests/unit/userSoundFonts.test.ts)
export interface UserSoundFontStore {
  list(): Promise<string[]>;
  get(name: string): Promise<Blob | null>;
  put(name: string, blob: Blob): Promise<unknown>;
}
export const USER_SOUND_FONT_SCHEME: string;
export const OFFERED_DIR: string;
export const DB_NAME: string;
export function isSoundFontFileName(name: unknown): boolean;
export function userSoundFontUrl(name: string): string;
export function userSoundFontName(url: unknown): string | null;
export function offeredFilePath(name: string): string;
export function offeredFileUri(name: string): string;
export function openIndexedDbStore(idb?: IDBFactory): UserSoundFontStore;
export function createUserSoundFonts(options: { store: UserSoundFontStore; onInstalled?: (name: string) => void }): {
  ready: Promise<string[]>;
  names(): string[];
  has(name: string): boolean;
  offer(file: File): string;
  install(src: string, name: string): Promise<boolean>;
  load(name: string): Promise<ArrayBuffer | null>;
};
