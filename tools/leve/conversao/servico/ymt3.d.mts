// Types for ymt3.mjs, for the unit tests (tests/unit/conversaoServico.test.ts).
import type { Settings } from './config.mjs';
import { FileWeights, type Weight } from './weights.mjs';

export const YMT3: Weight;
export class Ymt3Weights extends FileWeights {
  constructor(settings: Pick<Settings, 'others'>, options?: { log?: (...args: unknown[]) => void; what?: Weight });
  env(): { YMT3_MODEL: string };
  tell(): { by: 'both' } | { by: 'mt3'; why: string };
}
