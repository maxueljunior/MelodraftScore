// File > Convert file…, a PDF or images on this computer (item L23a4 of docs/LEVE.md): what the app, the frame
// (homrFrame.ts) and homr.worker.ts say to each other, apart from the worker so that the app does not load it.

export interface HomrRequest {
  files: { name: string; bytes: ArrayBuffer }[];
  kind: 'pdf' | 'image';
  threads: number;
  /** the most pages it converts (the service's limit for homr) */
  maxPages: number;
}

export type HomrAnswer =
  /** what is still to download, in bytes as stored (the first time: about 130 MB, 85 MB with Brotli) */
  | { type: 'download'; done: number; total: number }
  /** Python and the models are getting ready */
  | { type: 'start' }
  /** homr began the page `page` (from 1) of `pages` */
  | { type: 'page'; page: number; pages: number }
  | { type: 'done'; xml: string; ms: Record<string, number> }
  | { type: 'error'; code: 'too_many_pages' | 'invalid_file' | 'dont_recognize_notes' | 'broke'; message: string; pages?: number };

/** The name of the place in Cache Storage. A new name only if what is kept changes shape. */
export const HOMR_CACHE = 'melodraft-homr-v1';
