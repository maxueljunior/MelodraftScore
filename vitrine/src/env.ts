// What the Worker has at hand, and the few types of Cloudflare it uses (no extra package just for them).

export interface Statement {
  bind(...values: unknown[]): Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}

export interface Database {
  prepare(sql: string): Statement;
  batch(statements: Statement[]): Promise<{ meta: { changes: number } }[]>;
}

export interface Env {
  DB: Database;
  /** The address the Vitrine answers at; also the one a passkey belongs to. */
  ORIGIN: string;
  /** Signs the decision links and hides the connection's address. */
  SECRET: string;
  /** "1" lets search engines in. */
  INDEX?: string;
  /** "1" keeps the public pages for 30 seconds at the edge. */
  EDGE_CACHE?: string;
  /** Where the font is, at Melodraft's own addresses, separated by spaces: the first that answers is used. */
  FONT_URLS?: string;
  /** Google Analytics of the site and the app, public: with it the page asks before counting (client/consent.ts). */
  GA_ID?: string;
  EMAIL?: { send(message: { from: { email: string; name: string }; to: string; subject: string; text: string }): Promise<unknown> };
  MAIL_FROM?: string;
  MAIL_TO?: string;
  TURNSTILE_SITE?: string;
  TURNSTILE_SECRET?: string;
  /** Google and Microsoft need only the public id: their answer is signed, and there is no key to keep. */
  GOOGLE_ID?: string;
  MICROSOFT_ID?: string;
  DISCORD_ID?: string;
  DISCORD_SECRET?: string;
  RESEND_KEY?: string;
}

export interface Context {
  waitUntil(promise: Promise<unknown>): void;
}

export const KINDS = ['musician', 'band', 'teacher', 'school', 'composer', 'luthier', 'studio', 'shop'] as const;
export type Kind = (typeof KINDS)[number];

export const SLEEVES = ['cobalt', 'wine', 'green', 'mustard', 'cream', 'sky', 'ink'] as const;
export type Sleeve = (typeof SLEEVES)[number];

export const ARTS = ['violin', 'guitar', 'piano', 'accordion', 'drum', 'mic', 'voices', 'trumpet', 'flute', 'pandeiro', 'score', 'luthier', 'studio', 'disc'] as const;
export type Art = (typeof ARTS)[number];

export const REASONS = ['scam', 'sexual', 'minor', 'hate', 'impersonation', 'copyright', 'spam', 'other'] as const;
export type Reason = (typeof REASONS)[number];
export const URGENT: readonly string[] = ['scam', 'sexual', 'minor'];

export const now = (): number => Math.floor(Date.now() / 1000);
export const DAY = 86400;
