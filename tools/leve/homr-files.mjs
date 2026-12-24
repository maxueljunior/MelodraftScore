// Item L23a4: what File > Convert file… downloads to convert a PDF or images on this computer (homr in the browser, item
// L23a3), put together in .cache/leve/homr/ (outside Git); the app's build copies it next to the page as homr/.
//   node tools/leve/homr-files.mjs
// - pyodide/: Pyodide 314.0.8 (npm), with numpy, OpenCV, Pillow, typing-extensions and pyclipper from its own distribution
//   (cdn.jsdelivr.net/pyodide), each checked against the sha256 of its pyodide-lock.json;
// - ort/: onnxruntime-web 1.31.1 (npm), the build with threads;
// - pdfium.mjs and pdfium.wasm: PDFium from @embedpdf/pdfium 2.15.1 (npm), which draws the pages of a PDF;
// - homr.zip: homr 1.0.0's Python code (its wheel from PyPI, checked by its sha256), with homr_patch.py as on the
//   service, the three modules of the browser (conversao/homr-web/onnxruntime.py, melodraft_homr.py and melodraft_ocr.py),
//   and the code of RapidOCR 3.10.1 that reads the title (item L23m2; its wheel from PyPI, checked by its sha256);
// - models/: homr's models (its GitHub release, checked by their sha256) and RapidOCR's (in its wheel) in 8 bits (conversao/homr_int8.py, which needs
//   Python with onnx 1.24.0 and numpy 2.5.5: HOMR_PYTHON, or .cache/conversao/pyt, or python3), checked against the sha256
//   the item measured with; a file over 20 MiB goes in parts (Cloudflare Pages takes up to 25 MiB a file);
// - files.json: every file with its size and a short hash of its content, which the page puts in the address of each
//   download and in the name it keeps it under (homrHere.ts, homr.worker.ts).
// Downloads are kept in .cache/leve/homr-dl/: a second run downloads nothing.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync, zipSync } from 'fflate';

const repo = fileURLToPath(new URL('../../', import.meta.url));
export const homrDir = join(repo, '.cache/leve/homr');
const downloads = join(repo, '.cache/leve/homr-dl');
const modules = join(repo, 'node_modules');
const conversao = join(repo, 'tools/leve/conversao');

const PYODIDE = '314.0.8';
const PACKAGES = ['numpy', 'opencv-python', 'pillow', 'typing-extensions', 'pyclipper'];
const HOMR_WHEEL = {
  url: 'https://files.pythonhosted.org/packages/d1/64/327b2a0b985822796d187ed743c6bf34cbbedbb84d972f61153b0b9f351e/homr-1.0.0-py3-none-any.whl',
  sha256: '99085af8454d4e5dcc942feb6b1dbb937b79a0f133f478d12e81ae226548d54b',
};
/** The same version as on the service (conversao/servico/homr.txt). */
const OCR_WHEEL = {
  url: 'https://files.pythonhosted.org/packages/95/6b/9867b4316ef83931a631470c9a79145a4f1206866085363b012b7bf58c75/rapidocr-3.10.1-py3-none-any.whl',
  sha256: '2ee479ab844a802aaffb22b8dd3ae05b5a5f73094578cfdd533c16bf8431a31d',
};
/** RapidOCR's models in 8 bits (its third, 0.6 MB, has nothing to make smaller), and the letters its reader knows. */
const OCR_MODELS = {
  'PP-OCRv6_det_small.onnx': '25c3e1c3783821cb8c70cfd524d13c76d47a20365e9365f3aa30282739d3f522',
  'PP-OCRv6_rec_small.onnx': '7822c04579eefd9d1a3c52bef544d3eaf314da6d4e0dab006b23997a8388b1e7',
  'ch_ppocr_mobile_v2.0_cls_mobile.onnx': 'e47acedf663230f8863ff1ab0e64dd2d82b838fceb5957146dab185a89d6215c',
};
const OCR_LETTERS = 'PP-OCRv6_rec_small.onnx.character.txt';
const OCR_LETTERS_SHA256 = 'f7aa897ca828a4c7c9e2739c30f9161a33306d532f020bcdb91dcfb664a5507e';
const MODELS_URL = 'https://github.com/liebharc/homr/releases/download/onnx_checkpoints/';
/** homr's models as it runs them on the processor (fp32; the decoder is already in 8 bits), and the sha256 of each one in
 *  8 bits as homr_int8.py made them for the item's measure (L23a3). */
const MODELS = {
  'segnet_308-3296ccd40960f90ca6ab9c035cca945675d30a0f.onnx': ['6ed36640db4ef5d223098b6d5efe4eda97c66b24a2c72faab8a018c749003a8d', '1b7e8bf7e73a94436e7ecc307d7fe534a9e3e9e98af349678a2ebe806c926ff9'],
  'encoder_pytorch_model_617-b37c78a93962ecd3b4d64c17c1e4e9452e695497.onnx': ['5d3e126bf82659119f043d02e175049fb6caee258d10722655baa2e5dbbc0101', 'ae5d944496ea46a100065ee66892620b652b44fdddb4d10b6c2ced8d5bf39f6c'],
  'decoder_pytorch_model_617-b37c78a93962ecd3b4d64c17c1e4e9452e695497.onnx': ['a9ec701ded132e720807b1d0910bc6ee0677cba1c2807a4d4c82cdf5ba48c691', 'a9ec701ded132e720807b1d0910bc6ee0677cba1c2807a4d4c82cdf5ba48c691'],
  'staff_relations_pdmx2-cc40992a36690003f7ed2bebe197016f19242fa6.onnx': ['893336b40287303b335b3c9ff9c678316e6f00d95e87973fe12cd0e4d0b2a582', '3463c2ba3fef903b3b51cd2e02b92b6e3e024ba1d1033f42ce5cc658aef0913d'],
  'staff_pieces_h1-165e413e0edb2d8d2486e2bface8f345e6641ec9.onnx': ['24c77f647cb0f8f01480089c2f43648c7aead76e75d0ab26667445f3e2fd3f65', 'b03c7928cc5fbe79958445f6c4c3be78ebe26c23cb7ce51377da2fb282d19481'],
  'numbers_v1.onnx': ['9631b7de3c1300f1388d1580d1ed455a9bf19bf4c65be68c16da93ee5b4f8f48', '772bae6665b5416e8a1e1ce1f9c11bfb0cc93bf432ac2a3eabea22357e08c18e'],
};
const PART_BYTES = 20 * 1024 * 1024;

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** A download, kept in .cache/leve/homr-dl/ under `name`, checked by its sha256 (when `expected` is not null). */
async function download(url, name, expected) {
  const kept = join(downloads, name);
  if (!existsSync(kept)) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    mkdirSync(downloads, { recursive: true });
    writeFileSync(kept, Buffer.from(await response.arrayBuffer()));
  }
  const bytes = readFileSync(kept);
  const got = sha256(bytes);
  if (expected !== null && got !== expected) throw new Error(`${name}: sha256 ${got}, expected ${expected} (delete ${kept} to download it again)`);
  return bytes;
}

function python() {
  if (process.env.HOMR_PYTHON) return process.env.HOMR_PYTHON;
  const local = join(repo, '.cache/conversao', process.platform === 'win32' ? 'pyt/Scripts/python.exe' : 'pyt/bin/python');
  if (existsSync(local)) return local;
  return process.platform === 'win32' ? 'python' : 'python3';
}

/** A zip whose bytes depend only on the files (sorted, with one date), so the same code gives the same hash. */
function zipOf(files) {
  const entries = {};
  for (const name of Object.keys(files).sort()) entries[name] = [files[name], { mtime: new Date('2026-01-01T00:00:00Z'), level: 9 }];
  return zipSync(entries);
}

/** A script without the line that points to its source map (not published: tools/exposed/check.mjs). */
function script(file, bytes) {
  if (!/\.(m?js)$/.test(file)) return bytes;
  return Buffer.from(bytes.toString('utf8').replace(/\n?\/\/# sourceMappingURL=[^\n]*\s*$/, '\n'));
}

export async function prepareHomr() {
  for (const need of ['pyodide/pyodide.mjs', 'onnxruntime-web/dist/ort.wasm.min.mjs', '@embedpdf/pdfium/dist/pdfium.wasm']) {
    if (!existsSync(join(modules, need))) throw new Error(`missing node_modules/${need}: npm ci`);
  }
  const pyodideVersion = JSON.parse(readFileSync(join(modules, 'pyodide/package.json'), 'utf8')).version;
  if (pyodideVersion !== PYODIDE) throw new Error(`pyodide ${pyodideVersion}, expected ${PYODIDE}`);

  rmSync(homrDir, { recursive: true, force: true });
  const put = (path, bytes) => {
    mkdirSync(dirname(join(homrDir, path)), { recursive: true });
    writeFileSync(join(homrDir, path), bytes);
  };

  // Pyodide, and the packages homr needs
  for (const file of ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json']) {
    put(`pyodide/${file}`, script(file, readFileSync(join(modules, 'pyodide', file))));
  }
  const lock = JSON.parse(readFileSync(join(modules, 'pyodide/pyodide-lock.json'), 'utf8'));
  const wanted = new Set();
  const add = (name) => {
    if (wanted.has(name)) return;
    wanted.add(name);
    for (const dep of lock.packages[name].depends) add(dep);
  };
  PACKAGES.forEach(add);
  for (const name of [...wanted].sort()) {
    const { file_name: file, sha256: expected } = lock.packages[name];
    put(`pyodide/${file}`, await download(`https://cdn.jsdelivr.net/pyodide/v${PYODIDE}/full/${file}`, file, expected));
  }

  // onnxruntime-web with threads, and PDFium
  for (const file of ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
    put(`ort/${file}`, script(file, readFileSync(join(modules, 'onnxruntime-web/dist', file))));
  }
  put('pdfium.wasm', readFileSync(join(modules, '@embedpdf/pdfium/dist/pdfium.wasm')));
  put('pdfium.mjs', script('pdfium.mjs', readFileSync(join(modules, '@embedpdf/pdfium/dist/index.browser.js'))));

  // RapidOCR's models in 8 bits (checked below, as homr's)
  const ocrWheel = unzipSync(await download(OCR_WHEEL.url, 'rapidocr-3.10.1-py3-none-any.whl', OCR_WHEEL.sha256));
  const ocr8 = join(downloads, 'ocr-int8');
  const ocrFresh = () => Object.entries({ ...OCR_MODELS, [OCR_LETTERS]: OCR_LETTERS_SHA256 }).every(([name, expected]) => existsSync(join(ocr8, name)) && sha256(readFileSync(join(ocr8, name))) === expected);
  if (!ocrFresh()) {
    const ocr32 = join(downloads, 'ocr-fp32');
    for (const dir of [ocr8, ocr32]) rmSync(dir, { recursive: true, force: true });
    mkdirSync(ocr32, { recursive: true });
    for (const name of Object.keys(OCR_MODELS)) writeFileSync(join(ocr32, name), ocrWheel[`rapidocr/models/${name}`]);
    execFileSync(python(), ['-I', join(conversao, 'homr_int8.py'), ocr32, ocr8], { stdio: ['ignore', 'ignore', 'inherit'] });
    if (!ocrFresh()) throw new Error("RapidOCR's models in 8 bits are not the ones the item measured with (onnx 1.24.0 and numpy 2.5.5?)");
  }
  for (const name of Object.keys(OCR_MODELS)) put(`models/${name}`, readFileSync(join(ocr8, name)));

  // homr's code, patched as on the service, with the browser's modules
  const stage = join(repo, '.cache/leve/homr-stage');
  rmSync(stage, { recursive: true, force: true });
  const wheel = unzipSync(await download(HOMR_WHEEL.url, 'homr-1.0.0-py3-none-any.whl', HOMR_WHEEL.sha256));
  for (const [name, bytes] of Object.entries(wheel)) {
    if (!name.startsWith('homr/') || !/\.(py|json)$/.test(name)) continue;
    mkdirSync(dirname(join(stage, name)), { recursive: true });
    writeFileSync(join(stage, name), bytes);
  }
  execFileSync(python(), ['-I', join(conversao, 'servico/homr_patch.py'), join(stage, 'homr')], { stdio: ['ignore', 'ignore', 'inherit'] });
  for (const file of ['onnxruntime.py', 'melodraft_homr.py', 'melodraft_ocr.py']) cpSync(join(conversao, 'homr-web', file), join(stage, file));
  // RapidOCR's code, without its other engines
  for (const [name, bytes] of Object.entries(ocrWheel)) {
    if (!/^rapidocr\/.*\.py$|^rapidocr\/config\.yaml$/.test(name) || /\/inference_engine\/(?!onnxruntime\/)[^/]+\//.test(name)) continue;
    mkdirSync(dirname(join(stage, name)), { recursive: true });
    writeFileSync(join(stage, name), bytes);
  }
  cpSync(join(ocr8, OCR_LETTERS), join(stage, OCR_LETTERS));
  const code = {};
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else code[path.slice(stage.length + 1).replaceAll('\\', '/')] = readFileSync(path);
    }
  };
  walk(stage);
  put('homr.zip', zipOf(code));
  rmSync(stage, { recursive: true, force: true });

  // The models in 8 bits
  const fp32 = join(downloads, 'fp32');
  mkdirSync(fp32, { recursive: true });
  for (const [name, [expected]] of Object.entries(MODELS)) {
    const at = join(fp32, name);
    if (existsSync(at) && sha256(readFileSync(at)) === expected) continue;
    const zipName = `${name.split('.')[0]}.zip`;
    // (the zip's own sha256 is not known: the model inside is checked)
    const files = unzipSync(await download(MODELS_URL + zipName, zipName, null));
    const inside = Object.entries(files).find(([n]) => n.split('/').pop() === name);
    if (!inside) throw new Error(`${zipName} has no ${name}`);
    if (sha256(inside[1]) !== expected) throw new Error(`${name}: not the model homr 1.0.0 runs`);
    writeFileSync(at, inside[1]);
  }
  const int8 = join(downloads, 'int8');
  const fresh = () => Object.entries(MODELS).every(([name, [, expected]]) => existsSync(join(int8, name)) && sha256(readFileSync(join(int8, name))) === expected);
  if (!fresh()) {
    rmSync(int8, { recursive: true, force: true });
    execFileSync(python(), ['-I', join(conversao, 'homr_int8.py'), fp32, int8], { stdio: ['ignore', 'ignore', 'inherit'] });
    if (!fresh()) throw new Error('the models in 8 bits are not the ones the item measured with (onnx 1.24.0 and numpy 2.5.5?)');
  }
  for (const name of Object.keys(MODELS)) {
    const bytes = readFileSync(join(int8, name));
    if (bytes.length <= PART_BYTES) put(`models/${name}`, bytes);
    else for (let k = 0; k * PART_BYTES < bytes.length; k += 1) put(`models/${name}.${k}`, bytes.subarray(k * PART_BYTES, (k + 1) * PART_BYTES));
  }

  // files.json
  const files = {};
  let total = 0;
  const list = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) { list(path); continue; }
      const bytes = readFileSync(path);
      files[path.slice(homrDir.length + 1).replaceAll('\\', '/')] = { bytes: bytes.length, hash: sha256(bytes).slice(0, 12) };
      total += bytes.length;
    }
  };
  list(homrDir);
  writeFileSync(join(homrDir, 'files.json'), JSON.stringify({ bytes: total, files }, null, 1));
  return { files: Object.keys(files).length, bytes: total };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { files, bytes } = await prepareHomr();
  console.log(`${homrDir}: ${files} files, ${(bytes / 1e6).toFixed(1)} MB`);
}
