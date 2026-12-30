// File > Convert file…, a PDF or images on this computer (item L23a4 of docs/LEVE.md): what the app, the frame
// (homrFrame.ts) and homr.worker.ts say to each other, apart from the worker so that the app does not load it.

export interface HomrRequest {
  files: { name: string; bytes: ArrayBuffer }[];
  kind: 'pdf' | 'image';
  threads: number;
  /** the most pages it converts (the service's limit for homr) */
  maxPages: number;
  /** The meter each part was in at the end of the conversion before this one, of the same long PDF (item L43c). */
  times?: string;
  /** What it goes on from to leave out the parts of the instruments that come after their score (item L59). */
  score?: string;
}

export type HomrAnswer =
  /** what is still to download, in bytes as stored (the first time: about 130 MB, 85 MB with Brotli) */
  | { type: 'download'; done: number; total: number }
  /** Python and the models are getting ready */
  | { type: 'start' }
  /** a line in which homr says how far it is, for progress.mjs (item L27) */
  | { type: 'progress'; line: string }
  | { type: 'done'; xml: string; ms: Record<string, number> }
  | { type: 'error'; code: 'too_many_pages' | 'invalid_file' | 'dont_recognize_notes' | 'broke'; message: string; pages?: number };

/** How much a page of a PDF is enlarged from its points: to 300 dpi, or to 40 megapixels when that is more, as the
 *  service draws it (homr_patch.py, item L23t). */
export const PAGE_PIXELS = 40e6;
export const pageScale = (width: number, height: number): number => Math.min(300 / 72, Math.sqrt(PAGE_PIXELS / Math.max(1, width * height)));

/** The name of the place in Cache Storage. A new name only if what is kept changes shape. */
export const HOMR_CACHE = 'melodraft-homr-v1';
