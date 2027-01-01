// File > Convert file… (item L80 of docs/LEVE.md): the pages of a PDF the converter gave no music of, looked at here to know
// which of them have staves (convertStaves.ts). Only those are worth a question: a cover, a list, a page of words or a blank
// one are as they should be. Drawn by PDFium in a worker of its own, one page at a time, which ends with the answer.
import type { PdfAnswer, PdfRequest } from './pdfPages.worker';

/** The longest wait for the PDF to open, and then for each page: the score waits for this. */
const WAIT_MS = 8_000;

/** Of each of those pages, from 0, whether it has staves; a page that is not there could not be looked at. */
export function stavesOn(file: File, pages: readonly number[]): Promise<Map<number, boolean>> {
  return new Promise((resolve) => {
    const seen = new Map<number, boolean>();
    const left = [...pages];
    const worker = new Worker(new URL('./pdfPages.worker.ts', import.meta.url), { type: 'module', name: 'pdf-look' });
    let waiting = 0;
    const end = () => {
      clearTimeout(waiting);
      worker.terminate();
      resolve(seen);
    };
    const next = () => {
      clearTimeout(waiting);
      const page = left.shift();
      if (page === undefined) return end();
      waiting = window.setTimeout(end, WAIT_MS);
      worker.postMessage({ type: 'look', id: page, page } satisfies PdfRequest);
    };
    worker.onerror = end;
    worker.onmessage = ({ data }: MessageEvent<PdfAnswer>) => {
      if (data.type === 'looked') seen.set(data.id, data.staves);
      else if (data.type === 'error' && data.id === undefined) return end();
      next();
    };
    waiting = window.setTimeout(end, WAIT_MS);
    worker.postMessage({ type: 'open', file } satisfies PdfRequest);
  });
}
