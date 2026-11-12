// parity overlay (item 2e3e): types for brailletables.js, for the unit tests (tests/unit/brailleTables.test.ts)
export const TABLES_DIR: string;
export const TABLES_URL: string;
export const EMBEDDED_TABLES: Set<string>;
export function tableFileOf(entry: unknown): string;
export function isTableName(name: unknown): boolean;
export function tableClosure(name: string, includes: Record<string, string[]> | null | undefined): string[];
export interface BrailleTableLoad { ok: boolean; written: string[]; error: string }
export function createBrailleTables(options: {
  fetch: (url: string) => Promise<{ ok: boolean; status: number; json: () => Promise<any>; arrayBuffer: () => Promise<ArrayBuffer> }>;
  fs: () => any;
  baseUrl?: string;
  dir?: string;
}): { manifest: () => Promise<{ files: string[]; includes: Record<string, string[]> }>; load: (name: string) => Promise<BrailleTableLoad> };
