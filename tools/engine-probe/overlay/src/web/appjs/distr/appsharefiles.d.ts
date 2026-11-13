// parity overlay: types for appsharefiles.js, for the unit tests (tests/unit/appShareFiles.test.ts)
export const APP_SHARE_DIR: string;
export const SITE_SHARE_DIR: string;
export function siteUrlOf(path: string): string | null;
export function createAppShareFiles(options: { fetch: (url: string, init?: any) => Promise<any>; fs: () => any }): {
  load: (path: string) => Promise<{ ok: boolean; bytes: number; error: string }>;
};
