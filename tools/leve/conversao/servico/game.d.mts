// Types for game.mjs, for the unit tests (tests/unit/conversaoServico.test.ts).
import type { Settings } from './config.mjs';

export interface Weights { name: string; url: string; bytes: number; sha256: string; files: Record<string, string> }
export const GAME: Weights;
export function unzip(zip: Buffer): Map<string, Buffer>;
export class GameWeights {
  constructor(settings: Pick<Settings, 'voice'>, options?: { log?: (...args: unknown[]) => void; what?: Weights });
  open(): Promise<void>;
  env(): { GAME_MODEL: string };
  tell(): { by: 'game' } | { by: 'basicpitch'; why: string };
  close(): Promise<void>;
}
