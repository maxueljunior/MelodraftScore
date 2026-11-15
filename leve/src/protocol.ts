// Messages between the page and the engine's worker (engine.worker.ts). Each request has a number, and the
// worker answers it with the same number, in the order the requests came.
import type { DrawPage } from './draw';

/** Engine units: 1/360 inch, as in the draw commands (without their factor of 1000). */
export interface PageSize {
  width: number;
  height: number;
}

/** A font file a page is drawn with. `bytes` comes the first time the worker sends this font, and never again. */
export interface PageFont {
  key: string;
  family: string;
  bold: boolean;
  italic: boolean;
  bytes?: Uint8Array;
}

export interface OpenedScore {
  pageCount: number;
  /** One per page. MuseScore gives every page of a score the same size (the style's page size). */
  pageSizes: PageSize[];
}

export interface DrawnPage {
  page: DrawPage;
  fonts: PageFont[];
}

export interface EngineStats {
  /** The engine's memory (its WebAssembly heap). */
  wasmHeapBytes: number;
  /** Data files the worker has downloaded so far, and how many there are. */
  dataFilesLoaded: number;
  dataFiles: number;
  /** What the worker downloaded, from the browser's own record. */
  resources: { name: string; transferSize: number; decodedBodySize: number }[];
}

export type EngineRequest =
  | { id: number; type: 'init'; base: string }
  | { id: number; type: 'open'; name: string; bytes: ArrayBuffer }
  | { id: number; type: 'page'; index: number }
  | { id: number; type: 'close' }
  | { id: number; type: 'stats' };

export type EngineResult = {
  init: { ready: true };
  open: OpenedScore;
  page: DrawnPage;
  close: { closed: true };
  stats: EngineStats;
};

export type EngineResponse = { id: number; ok: true; result: unknown } | { id: number; ok: false; error: string };

/** What the build puts at res/manifest.json (tools/leve/manifest.mjs). */
export interface ResManifest {
  engine: string;
  files: Record<string, [size: number, hash: string]>;
  start: string[];
}
