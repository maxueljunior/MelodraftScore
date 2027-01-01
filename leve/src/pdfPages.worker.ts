// The pages of the PDF a score was converted from, drawn for the original's pane (original.ts, item L23n of
// docs/LEVE.md) by the PDFium the converter in the browser has (homr/pdfium.mjs and .wasm), one page at a time and at
// the size it shows.
//   in: {type: 'open', bytes}, then {type: 'draw', id, page, width}; out: PdfAnswer.
// Item L43: for the choice of a long PDF's pages (convertPages.ts) the file is opened without being read whole ({type:
// 'open', file}: PDFium asks for the pieces it needs, so a phone never holds a big PDF), and `take` gives a new PDF with
// only the pages chosen, which is what goes to be converted. Item L80: `look` says whether a page has staves.
import { fetchAgain, fetchFirst } from './fetchAgain';
import { LOOK_WIDE, hasStaves } from './convertStaves';
import { HOMR_CACHE } from './homrTypes';

export type PdfRequest =
  | { type: 'open'; bytes: ArrayBuffer }
  | { type: 'open'; file: File }
  /** `height`: the page is made to fit in the two */
  | { type: 'draw'; id: number; page: number; width: number; height?: number }
  | { type: 'look'; id: number; page: number }
  | { type: 'take'; pages: number[] };
export type PdfAnswer =
  | { type: 'pages'; sizes: [width: number, height: number][] }
  | { type: 'count'; count: number }
  | { type: 'drawn'; id: number; width: number; height: number; rgba: ArrayBuffer }
  | { type: 'looked'; id: number; staves: boolean }
  | { type: 'taken'; bytes: ArrayBuffer }
  /** `id`: of the page that could not be drawn; `locked`: the PDF opens only with a password */
  | { type: 'error'; message: string; id?: number; locked?: boolean };

interface Pdfium {
  pdfium: {
    wasmExports: { malloc(size: number): number; free(at: number): void };
    HEAPU8: Uint8Array;
    addFunction(run: (...args: number[]) => number, signature: string): number;
    setValue(at: number, value: number, type: 'i32'): void;
  };
  FPDF_InitLibrary(): void;
  FPDF_LoadMemDocument(data: number, size: number, password: string): number;
  /** `access`: FPDF_FILEACCESS (the length, the function that gives a piece, its argument) */
  FPDF_LoadCustomDocument(access: number, password: string): number;
  FPDF_GetLastError(): number;
  FPDF_GetPageCount(doc: number): number;
  FPDF_CreateNewDocument(): number;
  FPDF_ImportPagesByIndex(to: number, from: number, pages: number, count: number, at: number): boolean;
  FPDF_CloseDocument(doc: number): void;
  PDFiumExt_OpenFileWriter(): number;
  PDFiumExt_SaveAsCopy(doc: number, writer: number): number;
  PDFiumExt_GetFileWriterSize(writer: number): number;
  PDFiumExt_GetFileWriterData(writer: number, at: number, size: number): number;
  PDFiumExt_CloseFileWriter(writer: number): void;
  FPDF_LoadPage(doc: number, index: number): number;
  FPDF_GetPageWidthF(page: number): number;
  FPDF_GetPageHeightF(page: number): number;
  FPDFBitmap_CreateEx(width: number, height: number, format: number, buffer: number, stride: number): number;
  FPDFBitmap_FillRect(bitmap: number, left: number, top: number, width: number, height: number, color: number): void;
  FPDF_RenderPageBitmap(bitmap: number, page: number, x: number, y: number, width: number, height: number, rotate: number, flags: number): void;
  FPDFBitmap_Destroy(bitmap: number): void;
  FPDF_ClosePage(page: number): void;
}

/** The most pixels of a page drawn (zoomed in further, it is stretched from there). */
const MOST = 12e6;

const say = (answer: PdfAnswer, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(answer, transfer);
const base = new URL(/* @vite-ignore */ '../homr/', import.meta.url).href;

let library: Pdfium;
let doc = 0;
let sizes: [number, number][] = [];

async function load(): Promise<void> {
  const manifest = await fetchAgain(`${base}files.json`, (response) => response.json() as Promise<{ files: Record<string, { hash: string }> }>, { cache: 'no-cache' });
  // (the same address the converter keeps it under)
  const address = (path: string) => `${base}${path}?v=${manifest.files[path].hash}`;
  const kept = await caches
    .open(HOMR_CACHE)
    .then((cache) => cache.match(address('pdfium.wasm')))
    .catch(() => undefined);
  const wasmBinary = await (kept ? kept.arrayBuffer() : fetchAgain(address('pdfium.wasm'), (response) => response.arrayBuffer()));
  await fetchFirst([address('pdfium.mjs')]);
  const { init } = (await import(/* @vite-ignore */ address('pdfium.mjs'))) as { init(options: { wasmBinary: ArrayBuffer }): Promise<Pdfium> };
  library = await init({ wasmBinary });
  library.FPDF_InitLibrary();
}

async function open(bytes: ArrayBuffer): Promise<void> {
  await load();
  // (PDFium reads from these bytes as long as the document is open)
  const data = library.pdfium.wasmExports.malloc(bytes.byteLength);
  library.pdfium.HEAPU8.set(new Uint8Array(bytes), data);
  doc = library.FPDF_LoadMemDocument(data, bytes.byteLength, '');
  if (!doc) throw new Error('PDFium could not open the PDF');
  sizes = Array.from({ length: library.FPDF_GetPageCount(doc) }, (_, i) => sizeOf(i));
  say({ type: 'pages', sizes });
}

function sizeOf(index: number): [number, number] {
  const page = library.FPDF_LoadPage(doc, index);
  const size: [number, number] = [library.FPDF_GetPageWidthF(page), library.FPDF_GetPageHeightF(page)];
  library.FPDF_ClosePage(page);
  return size;
}

// --- A file read in pieces, as PDFium asks for them

const PIECE = 64 * 1024;
/** The pieces read last, by their number: PDFium asks for a few hundred bytes at a time, often of the same place. */
const pieces = new Map<number, Uint8Array>();
const PIECES_KEPT = 32;
/** A piece that could not be read: PDFium goes on with nothing there, and what it gives then is not the file. */
let unread = false;

async function openFile(file: File): Promise<void> {
  await load();
  const reader = new FileReaderSync();
  const piece = (n: number): Uint8Array => {
    let bytes = pieces.get(n);
    if (bytes) pieces.delete(n);
    else bytes = new Uint8Array(reader.readAsArrayBuffer(file.slice(n * PIECE, (n + 1) * PIECE)));
    pieces.set(n, bytes);
    if (pieces.size > PIECES_KEPT) pieces.delete(pieces.keys().next().value!);
    return bytes;
  };
  const { pdfium } = library;
  const give = pdfium.addFunction((_, at, to, size) => {
    try {
      for (let done = 0; done < size; ) {
        const from = (at + done) % PIECE;
        const part = piece(Math.floor((at + done) / PIECE)).subarray(from, from + size - done);
        if (!part.length) return 0;
        pdfium.HEAPU8.set(part, to + done);
        done += part.length;
      }
      return 1;
    } catch {
      unread = true;
      return 0;
    }
  }, 'iiiii');
  const access = pdfium.wasmExports.malloc(12);
  [file.size, give, 0].forEach((value, i) => pdfium.setValue(access + i * 4, value, 'i32'));
  doc = library.FPDF_LoadCustomDocument(access, '');
  // FPDF_ERR_PASSWORD = 4
  if (!doc) {
    say({ type: 'error', message: 'PDFium could not open the PDF', locked: !unread && library.FPDF_GetLastError() === 4 });
    return;
  }
  say({ type: 'count', count: library.FPDF_GetPageCount(doc) });
}

/** A new PDF of the pages given, which PDFium draws as it draws them here (their fonts and pictures go with them). */
function take(pages: number[]): void {
  const { pdfium } = library;
  const memory = pdfium.wasmExports;
  const to = library.FPDF_CreateNewDocument();
  const list = memory.malloc(pages.length * 4);
  pages.forEach((page, i) => pdfium.setValue(list + i * 4, page, 'i32'));
  const writer = library.PDFiumExt_OpenFileWriter();
  try {
    if (!library.FPDF_ImportPagesByIndex(to, doc, list, pages.length, 0) || !library.PDFiumExt_SaveAsCopy(to, writer) || unread) throw new Error('the pages could not be taken');
    const size = library.PDFiumExt_GetFileWriterSize(writer);
    const at = memory.malloc(size);
    if (!size || !at) throw new Error('no memory for the pages');
    library.PDFiumExt_GetFileWriterData(writer, at, size);
    const bytes = pdfium.HEAPU8.slice(at, at + size).buffer as ArrayBuffer;
    memory.free(at);
    say({ type: 'taken', bytes }, [bytes]);
  } finally {
    library.PDFiumExt_CloseFileWriter(writer);
    library.FPDF_CloseDocument(to);
    memory.free(list);
  }
}

function draw(id: number, index: number, most: number, tall = Infinity): void {
  const [w, h] = sizes[index] ?? sizeOf(index);
  if (!(w > 0 && h > 0)) throw new Error('a page without a size');
  const wanted = Math.min(most, (tall * w) / h);
  const width = Math.max(1, Math.round(Math.min(wanted, Math.sqrt((MOST * w) / h))));
  const height = Math.max(1, Math.round((width * h) / w));
  const memory = library.pdfium.wasmExports;
  const size = width * height * 4;
  const buffer = memory.malloc(size);
  if (!buffer) throw new Error('no memory for the page');
  const page = library.FPDF_LoadPage(doc, index);
  // FPDFBitmap_BGRx = 3; FPDF_ANNOT = 0x01, FPDF_REVERSE_BYTE_ORDER = 0x10 (RGB, as a canvas has it)
  const bitmap = library.FPDFBitmap_CreateEx(width, height, 3, buffer, width * 4);
  library.FPDFBitmap_FillRect(bitmap, 0, 0, width, height, 0xffffffff);
  library.FPDF_RenderPageBitmap(bitmap, page, 0, 0, width, height, 0, 0x11);
  const rgba = library.pdfium.HEAPU8.slice(buffer, buffer + size);
  library.FPDFBitmap_Destroy(bitmap);
  library.FPDF_ClosePage(page);
  memory.free(buffer);
  for (let i = 3; i < size; i += 4) rgba[i] = 255;
  say({ type: 'drawn', id, width, height, rgba: rgba.buffer as ArrayBuffer }, [rgba.buffer]);
}

/** Whether a page has staves, by a gray drawing of it: as wide as a page is looked at, and a wide sheet as two of them. */
function look(id: number, index: number): void {
  const [w, h] = sizeOf(index);
  if (!(w > 0 && h > 0)) throw new Error('a page without a size');
  const width = Math.round(Math.min(LOOK_WIDE * Math.min(2, Math.max(1, w / h)), Math.sqrt((MOST * w) / h)));
  const height = Math.max(1, Math.round((width * h) / w));
  const memory = library.pdfium.wasmExports;
  const buffer = memory.malloc(width * height);
  if (!buffer) throw new Error('no memory for the page');
  const page = library.FPDF_LoadPage(doc, index);
  // FPDFBitmap_Gray = 1
  const bitmap = library.FPDFBitmap_CreateEx(width, height, 1, buffer, width);
  library.FPDFBitmap_FillRect(bitmap, 0, 0, width, height, 0xffffffff);
  library.FPDF_RenderPageBitmap(bitmap, page, 0, 0, width, height, 0, 0x01);
  const data = library.pdfium.HEAPU8.slice(buffer, buffer + width * height);
  library.FPDFBitmap_Destroy(bitmap);
  library.FPDF_ClosePage(page);
  memory.free(buffer);
  if (!page || !bitmap || unread) throw new Error('the page could not be drawn');
  say({ type: 'looked', id, staves: hasStaves({ width, height, data }) });
}

self.onmessage = async ({ data }: MessageEvent<PdfRequest>) => {
  try {
    if (data.type === 'open') await ('file' in data ? openFile(data.file) : open(data.bytes));
    else if (data.type === 'take') take(data.pages);
    else if (data.type === 'look') look(data.id, data.page);
    else draw(data.id, data.page, data.width, data.height);
  } catch (error) {
    say({ type: 'error', message: error instanceof Error ? error.message : String(error), id: data.type === 'draw' || data.type === 'look' ? data.id : undefined });
  }
};
