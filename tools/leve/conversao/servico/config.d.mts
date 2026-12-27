// Types for config.mjs, for the unit tests (tests/unit/conversaoServico.test.ts).
export const MiB: number;
export const DEFAULT_ORIGINS: string[];
export const SOURCE_URL: string;
export const ENGINES: Record<'homr' | 'audiveris' | 'transkun' | 'mt3' | 'ymt3' | 'basicpitch' | 'game' | 'beats', { name: string; version: string; license: string; source: string; model?: string; reads: string[]; gives: string }>;
export interface Settings {
  port: number;
  host: string;
  workDir: string;
  requireCloudflare: boolean;
  tunnel: boolean;
  origins: string[];
  runner: string[];
  probe: string[];
  limits: Record<string, number>;
  /** item L28: the conversions at once in each lane, and how much later each file more of one person takes its turn */
  atOnce: { score: number; audio: number };
  fairS: number;
  speed: { startS: number; homrPageS: number; audiverisPageS: number; transkunFactor: number; mt3Factor: number; basicpitchFactor: number };
  /** item L23h2: the peak memory of each program and what they have together, in MB */
  memory: { budget: number; homr: number; audiveris: number; transkun: number; mt3: number; basicpitch: number };
  /** item L40b: GAME for a solo voice, and where its weights are kept and come from */
  voice: { game: boolean; dir: string; url: string; retryS: number; timeoutS: number };
  /** item L41: why YourMT3+ stays out of the other instruments (null: it doesn't), and where its weights are kept and come from */
  others: { off: 'off' | 'memory' | null; dir: string; url: string; retryS: number; timeoutS: number };
  /** item L34: the engines whose rhythm is on Beat This!'s beats, why it is out of all (null: it isn't), and where its weights are kept and come from */
  beats: { for: string[]; off: 'off' | null; dir: string; url: string; retryS: number; timeoutS: number };
  feedback: { dir: string; token: string; tokenSha256: string; perAddress: number; perDay: number; maxBytes: number; keepMonths: number; bodyMaxBytes: number;
    /** item L30: the file and the score of who chose to send them too */
    files: { dir: string; maxBytes: number; dayMaxBytes: number; bodyMaxBytes: number; scoreMaxBytes: number; keepDays: number; waitS: number; uploadsAtOnce: number; minFreeDiskBytes: number } };
  /** item L28b: the sums of each day */
  totals: { file: string; saveS: number; keepDays: number; refusalsPerAddress: number };
  timeoutFactor: number;
  timeoutMinS: number;
  probeTimeoutS: number;
  keepResultS: number;
  keepJobS: number;
  abandonS: number;
  sweepS: number;
}
export function settings(env?: Record<string, string | undefined>): Settings;
