import type { TimemapEntry } from '../score/model';

export type LoadInput = { kind: 'text'; data: string } | { kind: 'zip'; data: ArrayBuffer };

export interface LoadedScore {
  pageCount: number;
  mei: string;
  /** Rendered measure id to zero-based page. */
  pageOfRenderId: [string, number][];
  timemap: TimemapEntry[];
}

export type EngineRequest =
  | { id: number; type: 'load'; input: LoadInput }
  | { id: number; type: 'render'; page: number };

export type EngineResponse =
  | { id: number; ok: true; result: LoadedScore | string }
  | { id: number; ok: false; error: string };
