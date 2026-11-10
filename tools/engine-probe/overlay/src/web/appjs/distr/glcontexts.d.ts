// parity overlay: types for glcontexts.js, for the unit tests (tests/unit/glContexts.test.ts)
export const GONE_AFTER_MS: number;
export function installWebGLContexts(
  win: any,
  options?: { log?: (text: string) => void; onChange?: (state: 'lost' | 'restored' | 'gone') => void },
): { count(): number; stale(): number; waiting(): number };
