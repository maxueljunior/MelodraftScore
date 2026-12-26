// Types for beats.mjs, for the unit tests (tests/unit/conversaoServico.test.ts).
import type { Settings } from './config.mjs';
import { FileWeights, type Weight } from './weights.mjs';

export const BEATS: Weight;
export class BeatsWeights extends FileWeights {
  constructor(settings: Pick<Settings, 'beats'>, options?: { log?: (...args: unknown[]) => void; what?: Weight });
  env(engine: string): { BEATS_WEIGHTS: string };
  tell(): { by: 'beat_this'; for: string[] } | { by: 'before'; why: string };
}
