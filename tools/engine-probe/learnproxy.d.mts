// Types for learnproxy.mjs, for the unit tests (tests/unit/learnPlaylists.test.ts)
export const LEARN_UPSTREAM: string;
export const PLAYLIST_NAME: RegExp;
export function learnPlaylistName(path: string): string | null;
export interface LearnProxyAnswer { status: number; body: Buffer; error: string }
export function createLearnProxy(options?: {
  fetch?: (url: string, init?: any) => Promise<{ ok: boolean; status: number; arrayBuffer: () => Promise<ArrayBuffer> }>;
  now?: () => number;
  ttlMs?: number;
  timeoutMs?: number;
  upstream?: string;
}): { get: (name: string) => Promise<LearnProxyAnswer> };
