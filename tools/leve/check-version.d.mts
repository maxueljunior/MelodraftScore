// Types for check-version.mjs, for its unit test (tests/unit/checkVersion.test.ts).
export const MARK: string;
export function checkVersion(onAir: string | undefined, cwd?: string): { ok: boolean; message: string };
