// Types for server.mjs, for the unit tests (tests/unit/conversaoServico.test.ts).
import type { Server } from 'node:http';
import type { Settings } from './config.mjs';
export function whatFailed(stderr: string): string;
export function createService(settings?: Settings, options?: { log?: (...args: unknown[]) => void }): {
  server: Server;
  jobs: { line: unknown[]; running: unknown; all: Map<string, unknown>; now: () => number };
  close: () => Promise<void>;
};
