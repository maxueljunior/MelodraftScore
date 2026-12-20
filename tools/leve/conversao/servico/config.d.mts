// Types for config.mjs, for the unit tests (tests/unit/conversaoServico.test.ts).
export const MiB: number;
export const DEFAULT_ORIGINS: string[];
export const SOURCE_URL: string;
export const ENGINES: Record<'homr' | 'audiveris' | 'transkun', { name: string; version: string; license: string; source: string; reads: string[]; gives: string }>;
export interface Settings {
  port: number;
  host: string;
  workDir: string;
  requireCloudflare: boolean;
  origins: string[];
  runner: string[];
  probe: string[];
  limits: Record<string, number>;
  speed: { startS: number; homrPageS: number; audiverisPageS: number; transkunFactor: number };
  feedback: { dir: string; token: string; perAddress: number; perDay: number; maxBytes: number; keepMonths: number; bodyMaxBytes: number };
  timeoutFactor: number;
  timeoutMinS: number;
  probeTimeoutS: number;
  keepResultS: number;
  keepJobS: number;
  abandonS: number;
  sweepS: number;
}
export function settings(env?: Record<string, string | undefined>): Settings;
