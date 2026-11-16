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
  /** `initiatorType` is "fetch" for a file downloaded ahead, "xmlhttprequest" for one the engine waited for. */
  resources: { name: string; initiatorType: string; transferSize: number; decodedBodySize: number }[];
}

/** What the engine writes (leve_export in tools/leve/engine/main.cpp): MuseScore's own files (an uncompressed
 *  "mscx" is a folder) and the export formats it has a writer for. */
export type WriteFormat = 'mscz' | 'mscx' | 'musicxml' | 'xml' | 'mxl' | 'mid';

/** A written file: `path` is its name, or for a folder its path inside the folder's parent ("Song/Song.mscx"). */
export interface WrittenFile {
  path: string;
  bytes: Uint8Array;
}

export type EngineRequest =
  | { id: number; type: 'init'; base: string }
  | { id: number; type: 'open'; name: string; bytes: ArrayBuffer }
  | { id: number; type: 'page'; index: number }
  | { id: number; type: 'close' }
  | { id: number; type: 'stats' }
  /** Writes the open score. `name` is the file's name without the suffix (and the folder's, for "mscx").
   *  `options` are the export dialog's, as leve_export takes them: for MusicXML [export the layout (1 or 0),
   *  breaks (0 all, 1 manual only, 2 none)], for MIDI [expand repeats, export RPNs]. */
  | { id: number; type: 'write'; format: WriteFormat; name: string; options?: [number, number] };

export type EngineResult = {
  init: { ready: true };
  open: OpenedScore;
  page: DrawnPage;
  close: { closed: true };
  stats: EngineStats;
  write: { files: WrittenFile[] };
};

export type EngineResponse = { id: number; ok: true; result: unknown } | { id: number; ok: false; error: string };

/** The file suffixes the engine opens: MuseScore's own files and the importers in tools/leve/engine/main.cpp
 *  (initReaders), with the suffixes each MuseScore module registers. */
export const OPEN_SUFFIXES = [
  'mscz', 'mscx', 'mscs', 'mscz~',
  'musicxml', 'xml', 'mxl',
  'gp', 'gpx', 'gp3', 'gp4', 'gp5', 'gtp', 'ptb',
  'mei',
  'tef',
];

/** What MuseScore Studio also opens and the engine does not yet (their importers still use Qt; docs/LEVE.md),
 *  with the format's name, so the page can say which format it is. */
export const NOT_YET_FORMATS: Record<string, string> = {
  mid: 'MIDI', midi: 'MIDI', kar: 'MIDI',
  cap: 'Capella', capx: 'Capella',
  mgu: 'Band-in-a-Box', sgu: 'Band-in-a-Box',
  ove: 'Overture', scw: 'Overture',
  bww: 'Bagpipe Music Writer', bmw: 'Bagpipe Music Writer',
  md: 'MuseData',
  mnx: 'MNX', json: 'MNX',
};

/** A file name's suffix, in lower case ("score.MXL" gives "mxl"; "score.mscz~" gives "mscz~"). */
export const suffixOf = (name: string): string => name.toLowerCase().match(/\.([a-z0-9]+~?)$/)?.[1] ?? '';

/** What the build puts at res/manifest.json (tools/leve/manifest.mjs). */
export interface ResManifest {
  engine: string;
  files: Record<string, [size: number, hash: string]>;
  start: string[];
}
