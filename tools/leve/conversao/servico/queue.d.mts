// Types for queue.mjs, for the unit tests (tests/unit/conversaoServico.test.ts).
import type { Settings } from './config.mjs';

export const LANES: Record<string, 'score' | 'audio'>;
export interface Job {
  id: string;
  /** the device, or the address of who sends none; and the address (item L28) */
  key: string;
  from?: string;
  engine: string;
  category: string;
  pages?: number;
  seconds?: number;
  units?: number;
  state?: string;
  [more: string]: unknown;
}
export interface Lane { queued: number; running: number; wait_s: number }
export class Jobs {
  constructor(settings: Settings, now?: () => number);
  line: Job[];
  running: Job[];
  estimate(job: Job): number;
  static units(job: Pick<Job, 'engine' | 'pages' | 'seconds'>): number;
  add<T extends Job>(job: T): T;
  takeNext(): Job[];
  dropForgotten(): number;
  stop(job: Job): void;
  left(job: Job): number;
  admit(key: string, from?: string, sending?: number): void;
  checkUnits(key: string, units: number, from?: string): void;
  status(job: Job): Record<string, unknown>;
  active(key: string): number;
  finish(job: Job, state: string, extra?: Record<string, unknown>): Job;
  wait(job: Job): { ahead: number; wait_s: number };
  lanes(): { score: Lane; audio: Lane };
}
