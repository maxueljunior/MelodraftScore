// The pages of the PDF a score was converted from, drawn for the original's pane (original.ts, item L23n of
// docs/LEVE.md) by the PDFium the converter in the browser has (homr/pdfium.mjs and .wasm), one page at a time and at
// the size it shows.
//   in: {type: 'open', bytes}, then {type: 'draw', id, page, width}; out: PdfAnswer.
import { fetchAgain, fetchFirst } from './fetchAgain';
import { HOMR_CACHE } from './homrTypes';

export type PdfRequest = { type: 'open'; bytes: ArrayBuffer } | { type: 'draw'; id: number; page: number; width: number };
export type PdfAnswer =
  | { type: 'pages'; sizes: [width: number, height: number][] }
  | { type: 'drawn'; id: number; width: number; height: number; rgba: ArrayBuffer }
  | { type: 'error'; message: string };

interface Pdfium {
  pdfium: { wasmExports: { malloc(size: number): number; free(at: number): void }; HEAPU8: Uint8Array };
  FPDF_InitLibrary(): void;
  FPDF_LoadMemDocument(data: number, size: number, password: string): number;
  FPDF_GetPageCount(doc: number): number;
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

async function open(bytes: ArrayBuffer): Promise<void> {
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
  // (PDFium reads from these bytes as long as the document is open)
  const data = library.pdfium.wasmExports.malloc(bytes.byteLength);
  library.pdfium.HEAPU8.set(new Uint8Array(bytes), data);
  doc = library.FPDF_LoadMemDocument(data, bytes.byteLength, '');
  if (!doc) throw new Error('PDFium could not open the PDF');
  sizes = Array.from({ length: library.FPDF_GetPageCount(doc) }, (_, i) => {
    const page = library.FPDF_LoadPage(doc, i);
    const size: [number, number] = [library.FPDF_GetPageWidthF(page), library.FPDF_GetPageHeightF(page)];
    library.FPDF_ClosePage(page);
    return size;
  });
  say({ type: 'pages', sizes });
}

function draw(id: number, index: number, wanted: number): void {
  const [w, h] = sizes[index];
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

self.onmessage = async ({ data }: MessageEvent<PdfRequest>) => {
  try {
    if (data.type === 'open') await open(data.bytes);
    else draw(data.id, data.page, data.width);
  } catch (error) {
    say({ type: 'error', message: error instanceof Error ? error.message : String(error) });
  }
};
