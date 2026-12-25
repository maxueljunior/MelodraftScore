// Types for game.mjs, for the unit tests (tests/unit/conversaoServico.test.ts).
import type { Settings } from './config.mjs';
import { Weights as Common, type Weight } from './weights.mjs';

export interface Weights extends Weight { files: Record<string, string> }
export const GAME: Weights;
export function unzip(zip: Buffer): Map<string, Buffer>;
export class GameWeights extends Common {
  constructor(settings: Pick<Settings, 'voice'>, options?: { log?: (...args: unknown[]) => void; what?: Weights });
  env(): { GAME_MODEL: string };
  tell(): { by: 'game' } | { by: 'basicpitch'; why: string };
}
