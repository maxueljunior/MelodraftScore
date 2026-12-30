// File > Convert file…, a PDF or images converted on this computer (item L23a4 of docs/LEVE.md): homr 1.0.0 whole, as
// the conversion service runs it (with homr_patch.py, and RapidOCR for the title: L23m2), in the browser (item L23a3).
// Its Python code in Pyodide, with numpy, OpenCV and Pillow, and its models (in 8 bits) in onnxruntime-web, in this
// worker; Python waits for each model with run_sync (onnxruntime.py), which needs JavaScript Promise Integration (Chrome
// and Edge 137 or newer). A PDF is drawn here by PDFium, as homr draws it with pypdfium2 (300 dpi, white, with the
// annotations; at most 40 megapixels a page).
// The worker runs in homr.html, a page of its own that is cross-origin isolated, so that the models get more than one
// thread (homrFrame.ts). Everything it downloads (homr/, made by tools/leve/homr-files.mjs) is kept in Cache Storage
// after the first time, by the short hash of its content in homr/files.json: a file that changes is downloaded again,
// and what is no longer used is deleted.
//   in:  HomrRequest; out: HomrAnswer ... until 'done' or 'error'.

import { again, fetchAgain, fetchFirst, fetchOnce, NotArrived } from './fetchAgain';
import { HOMR_CACHE, pageScale, type HomrAnswer, type HomrRequest } from './homrTypes';

interface Manifest {
  bytes: number;
  files: Record<string, { bytes: number; hash: string }>;
}

const say = (answer: HomrAnswer) => (self as unknown as Worker).postMessage(answer);
const now = () => performance.now();
const base = new URL(/* @vite-ignore */ '../homr/', import.meta.url).href;
const realFetch = globalThis.fetch.bind(globalThis);

/** Each file's address with its hash, which is also the name it is kept under. */
const address = (manifest: Manifest, path: string) => `${base}${path}?v=${manifest.files[path].hash}`;

/** A script of homr/, which a browser asks for only once (item L29). */
async function script<T>(manifest: Manifest, path: string): Promise<T> {
  await fetchFirst([address(manifest, path)]);
  return (await import(/* @vite-ignore */ address(manifest, path))) as T;
}

/** The files of a path: the path itself, or its parts (<path>.0, <path>.1...: a model over 20 MiB). */
const partsOf = (manifest: Manifest, path: string): string[] => {
  if (manifest.files[path]) return [path];
  const parts: string[] = [];
  while (manifest.files[`${path}.${parts.length}`]) parts.push(`${path}.${parts.length}`);
  return parts;
};

/** The short hash of homr/files.json (tools/leve/homr-files.mjs). */
async function hashOf(bytes: Blob): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', await bytes.arrayBuffer()));
  return [...hash.subarray(0, 6)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Downloads what is not kept yet (four at a time), saying how far it is, and deletes what is kept and no longer used. */
async function keep(manifest: Manifest, cache: Cache): Promise<void> {
  const wanted = new Set(Object.keys(manifest.files).map((path) => address(manifest, path)));
  for (const request of await cache.keys()) if (!wanted.has(request.url)) await cache.delete(request);
  const missing: string[] = [];
  for (const path of Object.keys(manifest.files)) if (!(await cache.match(address(manifest, path)))) missing.push(path);
  const total = missing.reduce((sum, path) => sum + manifest.files[path].bytes, 0);
  if (!total) return;
  let done = 0;
  let told = 0;
  const tell = (force = false) => {
    if (!force && now() - told < 250) return;
    told = now();
    say({ type: 'download', done: Math.min(done, total), total });
  };
  tell(true);
  const one = async (path: string) => {
    let got = 0;
    try {
      const file = await fetchOnce(
        address(manifest, path),
        async (response) => {
          const reader = response.body!.getReader();
          const chunks: Uint8Array<ArrayBuffer>[] = [];
          for (;;) {
            const { done: end, value } = await reader.read();
            if (end) break;
            chunks.push(value);
            got += value.byteLength;
            done += value.byteLength;
            tell();
          }
          return new Blob(chunks, { type: response.headers.get('content-type') ?? 'application/octet-stream' });
        },
        { cache: 'no-store' },
      );
      // (item L29: the site does not look at the hash in the address, and while a new version is being published it may
      // still answer with the old file, which would be kept as the new one)
      if ((await hashOf(file)) !== manifest.files[path].hash) throw new NotArrived(path, 200);
      await cache.put(address(manifest, path), new Response(file, { headers: { 'content-type': file.type } }));
    } catch (error) {
      done -= got;
      throw error;
    }
  };
  const line = [...missing];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let path = line.shift(); path; path = line.shift()) await again(() => one(path!));
  }));
  tell(true);
}

/** The bytes of a path, from what is kept (joining its parts). */
async function bytesOf(manifest: Manifest, cache: Cache, path: string): Promise<Uint8Array> {
  const parts = partsOf(manifest, path);
  if (!parts.length) throw new Error(`${path} is not in files.json`);
  const buffers: Uint8Array[] = [];
  for (const part of parts) {
    const response = (await cache.match(address(manifest, part))) ?? (await realFetch(address(manifest, part)));
    if (!response.ok) throw new Error(`${part}: ${response.status}`);
    buffers.push(new Uint8Array(await response.arrayBuffer()));
  }
  if (buffers.length === 1) return buffers[0];
  const all = new Uint8Array(buffers.reduce((sum, b) => sum + b.byteLength, 0));
  let at = 0;
  for (const b of buffers) {
    all.set(b, at);
    at += b.byteLength;
  }
  return all;
}

// --- PDFium (pdfium.mjs: @embedpdf/pdfium's build), as homr's pdf_utils.render_pdf_to_image with pypdfium2's defaults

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
  FPDF_CloseDocument(doc: number): void;
}

/** The pages of a PDF as packed BGR pixels at 300 dpi (or less, a very large page: pageScale), as pypdfium2's
 *  page.render(scale): a bitmap of
 *  ceil(width × scale) by ceil(height × scale), filled white, drawn with the annotations (FPDF_ANNOT). */
async function drawPdf(manifest: Manifest, cache: Cache, pdf: ArrayBuffer, maxPages: number, page: (index: number, width: number, height: number, bgr: Uint8Array) => void): Promise<number> {
  const { init } = await script<{ init(options: { wasmBinary: ArrayBuffer }): Promise<Pdfium> }>(manifest, 'pdfium.mjs');
  const wasm = await bytesOf(manifest, cache, 'pdfium.wasm');
  const p = await init({ wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) as ArrayBuffer });
  p.FPDF_InitLibrary();
  const memory = p.pdfium.wasmExports;
  const data = memory.malloc(pdf.byteLength);
  p.pdfium.HEAPU8.set(new Uint8Array(pdf), data);
  const doc = p.FPDF_LoadMemDocument(data, pdf.byteLength, '');
  if (!doc) {
    memory.free(data);
    throw Object.assign(new Error('PDFium could not open the PDF'), { code: 'invalid_file' });
  }
  try {
    const count = p.FPDF_GetPageCount(doc);
    if (count < 1) throw Object.assign(new Error('a PDF without pages'), { code: 'invalid_file' });
    if (count > maxPages) throw Object.assign(new Error(`${count} pages`), { code: 'too_many_pages', pages: count });
    for (let i = 0; i < count; i += 1) {
      const handle = p.FPDF_LoadPage(doc, i);
      const points = [p.FPDF_GetPageWidthF(handle), p.FPDF_GetPageHeightF(handle)];
      const scale = pageScale(points[0], points[1]);
      const width = Math.ceil(points[0] * scale);
      const height = Math.ceil(points[1] * scale);
      const stride = width * 3;
      const buffer = memory.malloc(stride * height);
      // FPDFBitmap_BGR = 2; FPDF_ANNOT = 0x01; white as 0xAARRGGBB
      const bitmap = p.FPDFBitmap_CreateEx(width, height, 2, buffer, stride);
      p.FPDFBitmap_FillRect(bitmap, 0, 0, width, height, 0xffffffff);
      p.FPDF_RenderPageBitmap(bitmap, handle, 0, 0, width, height, 0, 0x01);
      page(i, width, height, p.pdfium.HEAPU8.slice(buffer, buffer + stride * height));
      p.FPDFBitmap_Destroy(bitmap);
      memory.free(buffer);
      p.FPDF_ClosePage(handle);
    }
    return count;
  } finally {
    p.FPDF_CloseDocument(doc);
    memory.free(data);
  }
}

// --- homr

interface OrtTensor {
  type: string;
  dims: readonly number[];
  data: ArrayBufferView;
}
interface OrtSession {
  inputNames: readonly string[];
  outputNames: readonly string[];
  run(feeds: Record<string, OrtTensor>, names: string[]): Promise<Record<string, OrtTensor>>;
  release(): Promise<void>;
}
interface Ort {
  env: { wasm: { wasmPaths: string; numThreads: number; wasmBinary?: ArrayBuffer } };
  InferenceSession: { create(bytes: Uint8Array, options: object): Promise<OrtSession> };
  Tensor: new (type: string, data: ArrayBufferView, dims: readonly number[]) => OrtTensor;
}
interface PyProxy {
  callPromising(...args: unknown[]): Promise<unknown>;
}
interface Pyodide {
  registerJsModule(name: string, module: object): void;
  loadPackage(names: string[], options: object): Promise<void>;
  unpackArchive(buffer: ArrayBuffer, format: string, options: object): void;
  runPython(code: string): unknown;
  pyimport(name: string): Record<string, PyProxy>;
  toPy(value: unknown): unknown;
  FS: { mkdirTree(path: string): void; writeFile(path: string, data: Uint8Array, options?: { canOwn?: boolean }): void };
}

/** RapidOCR's models (item L23m2): without onnxruntime's memory arena, as RapidOCR runs them on the service: what they
 *  used is free for homr's models after them. */
const TITLE_MODELS = /ocr/i;

const TYPES: Record<string, new (buffer: ArrayBuffer, offset: number, length: number) => ArrayBufferView> = {
  float32: Float32Array, float64: Float64Array, int64: BigInt64Array, int32: Int32Array, uint8: Uint8Array, bool: Uint8Array, int8: Int8Array,
};

async function convert(request: HomrRequest): Promise<void> {
  const ms: Record<string, number> = {};
  let t = now();
  const manifest = await fetchAgain(`${base}files.json`, (response) => response.json() as Promise<Manifest>, { cache: 'no-cache' });
  const cache = await caches.open(HOMR_CACHE);
  await keep(manifest, cache);
  ms.download = Math.round(now() - t);
  say({ type: 'start' });

  // Every download of Pyodide and onnxruntime-web from what is kept (homr/ without its hash: the hash is added).
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const full = new URL(url, base).href;
    if (full.startsWith(base)) {
      const path = full.slice(base.length).split('?')[0];
      if (manifest.files[path]) return (await cache.match(address(manifest, path))) ?? realFetch(address(manifest, path));
    }
    return realFetch(input, init);
  };

  // A PDF: its pages drawn here, then homr on them as on images
  t = now();
  const paths: string[] = [];
  const pages: [string, number, number][] = [];
  const raws: Uint8Array[] = [];
  if (request.kind === 'pdf') {
    await drawPdf(manifest, cache, request.files[0].bytes, request.maxPages, (i, width, height, bgr) => {
      pages.push([`/work/page${i}.bgr`, width, height]);
      raws.push(bgr);
    });
    ms.pdf = Math.round(now() - t);
  } else if (request.files.length > request.maxPages) {
    throw Object.assign(new Error(`${request.files.length} images`), { code: 'too_many_pages', pages: request.files.length });
  }

  t = now();
  const ort = await script<Ort>(manifest, 'ort/ort.wasm.min.mjs');
  ort.env.wasm.wasmPaths = `${base}ort/`;
  ort.env.wasm.numThreads = request.threads;
  const options = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
  const sessions: OrtSession[] = [];
  const byName = new Map<string, number>();
  const released = new Set<number>();
  // The module onnxruntime.py talks to
  const bridge = {
    async create(file: string) {
      if (!byName.has(file)) {
        const session = await ort.InferenceSession.create(await bytesOf(manifest, cache, `models/${file}`),
          TITLE_MODELS.test(file) ? { ...options, enableCpuMemArena: false, enableMemPattern: false } : options);
        sessions.push(session);
        byName.set(file, sessions.length - 1);
      }
      const id = byName.get(file)!;
      return [id, [...sessions[id].inputNames], [...sessions[id].outputNames]];
    },
    feeds: () => ({}),
    put(feeds: Record<string, OrtTensor>, name: string, dtype: string, shape: number[], bytes: Uint8Array) {
      const Type = TYPES[dtype];
      if (!Type) throw new Error(`dtype ${dtype}`);
      const copy = bytes.slice();
      const size = (Type as unknown as { BYTES_PER_ELEMENT: number }).BYTES_PER_ELEMENT;
      feeds[name] = new ort.Tensor(dtype, new Type(copy.buffer, 0, copy.byteLength / size), shape);
    },
    put_tensor(feeds: Record<string, OrtTensor>, name: string, tensor: OrtTensor) {
      feeds[name] = tensor;
    },
    async release(id: number) {
      await sessions[id].release();
      for (const [file, at] of byName) if (at === id) byName.delete(file);
      released.add(id);
    },
    async run(id: number, feeds: Record<string, OrtTensor>, names: string[]) {
      const out = await sessions[id].run(feeds, names);
      return names.map((n) => out[n]);
    },
    read(tensor: OrtTensor) {
      const d = tensor.data;
      return [tensor.type, [...tensor.dims], new Uint8Array(d.buffer, d.byteOffset, d.byteLength)];
    },
  };

  // homr says how far it is in lines of its own (homr_patch.py, item L27)
  const log = (line: string) => {
    if (line.startsWith('melodraft: ')) say({ type: 'progress', line });
  };
  const { loadPyodide } = await script<{ loadPyodide(options: object): Promise<Pyodide> }>(manifest, 'pyodide/pyodide.mjs');
  const py = await loadPyodide({ indexURL: `${base}pyodide/`, stdout: () => {}, stderr: log });
  py.registerJsModule('melodraft_ort', bridge);
  await py.loadPackage(['numpy', 'opencv-python', 'pillow', 'typing-extensions', 'pyclipper'], { messageCallback: () => {}, errorCallback: () => {} });
  const code = await bytesOf(manifest, cache, 'homr.zip');
  py.unpackArchive(code.buffer.slice(code.byteOffset, code.byteOffset + code.byteLength) as ArrayBuffer, 'zip', { extractDir: '/homr' });
  py.runPython("import sys; sys.path.insert(0, '/homr')");
  ms.start = Math.round(now() - t);

  t = now();
  py.FS.mkdirTree('/work');
  const module = py.pyimport('melodraft_homr');
  let xml: unknown;
  try {
    if (request.kind === 'pdf') {
      // (each page handed over, not copied: at 40 megapixels it is 120 MB)
      pages.forEach(([path], i) => py.FS.writeFile(path, raws[i], { canOwn: true }));
      raws.length = 0;
      xml = await module.convert_pdf.callPromising('/work/in0.pdf', py.toPy(pages), request.times ?? '', request.score ?? '');
    } else {
      for (const [i, { name, bytes }] of request.files.entries()) {
        const path = `/work/in${i}${/\.png$/i.test(name) ? '.png' : '.jpg'}`;
        py.FS.writeFile(path, new Uint8Array(bytes));
        paths.push(path);
      }
      xml = await module.convert.callPromising(py.toPy(paths), request.times ?? '', request.score ?? '');
    }
  } catch (error) {
    const text = String(error);
    if (/NoStaffDetectedError/.test(text)) throw Object.assign(new Error('no music found'), { code: 'dont_recognize_notes' });
    if (/cannot identify image file|Unsupported image|file format is not supported|Failed to read/i.test(text)) throw Object.assign(new Error('unreadable image'), { code: 'invalid_file' });
    throw error;
  } finally {
    for (const [id, session] of sessions.entries()) if (!released.has(id)) await session.release();
  }
  ms.homr = Math.round(now() - t);
  say({ type: 'done', xml: String(xml), ms });
}

self.onmessage = async (event: MessageEvent<HomrRequest>) => {
  try {
    if (typeof (WebAssembly as unknown as { Suspending?: unknown }).Suspending !== 'function') {
      throw new Error('no JavaScript Promise Integration in this browser');
    }
    await convert(event.data);
  } catch (error) {
    const e = error as Error & { code?: Extract<HomrAnswer, { type: 'error' }>['code']; pages?: number };
    say({ type: 'error', code: e.code ?? 'broke', message: String(e?.stack ?? e), pages: e.pages });
  }
};
