// parity overlay (item 2i3): types for learnplaylists.js, for the unit tests (tests/unit/learnPlaylists.test.ts)
export const LEARN_UPSTREAM: string;
export const LEARN_SITE_DIR: string;
export const PLAYLIST_NAME: RegExp;
export function siteUrlOf(url: unknown): string | null;
export interface LearnPlaylistLoad { ok: boolean; bytes: number; error: string }
export function createLearnPlaylists(options: {
  fetch: (url: string, init?: any) => Promise<{ ok: boolean; status: number; text?: () => Promise<string>; arrayBuffer?: () => Promise<ArrayBuffer> }>;
  fs: () => any;
}): {
  load: (url: string, path: string) => Promise<LearnPlaylistLoad>;
  loadThumbnail: (url: string, path: string) => Promise<LearnPlaylistLoad>;
};
