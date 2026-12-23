// Types for serve.mjs, for the unit test that serves the app with a conversion service (tests/unit/leveServeConverter.test.ts).
export function serve(dir: string, options?: { port?: number; compress?: boolean; https?: boolean; converter?: string }): Promise<{
  url: string;
  certificateUrl?: string;
  addresses?: string[];
  /** what was sent, in order, as it went over the network */
  sent: { path: string; bytes: number; encoding: string }[];
  close: () => Promise<unknown>;
}>;
