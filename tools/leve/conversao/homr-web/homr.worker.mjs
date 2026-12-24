// Item L23a3: the whole of homr in the browser, in one worker: its Python code (with homr_patch.py, as on the service)
// in Pyodide, with numpy, OpenCV and Pillow, and its models in onnxruntime-web (onnxruntime.py is the bridge; Python
// waits for each model with run_sync, which needs JavaScript Promise Integration: Chrome and Edge 137 or newer).
// More than one thread for the models needs a page with crossOriginIsolated (COOP and COEP); Python itself runs on
// one. One conversion per worker:
//   in:  { images: [{ name, bytes }], threads, models: 'fp32' | 'int8' }
//   out: { type: 'log', line } ... then { type: 'done', xml, times } or { type: 'error', message }
import * as ort from './ort/ort.wasm.min.mjs';
import { loadPyodide } from './pyodide/pyodide.mjs';

const now = () => performance.now();
const here = (path) => new URL(path, import.meta.url).href;

self.onmessage = async ({ data }) => {
  const times = { models_ms: {}, model_calls: {}, model_load_ms: {} };
  const log = (line) => postMessage({ type: 'log', line });
  try {
    if (typeof WebAssembly.Suspending !== 'function') {
      throw new Error('Este navegador não tem JavaScript Promise Integration (Chrome ou Edge 137 ou mais novo).');
    }
    let t = now();
    ort.env.wasm.wasmPaths = here('./ort/');
    ort.env.wasm.numThreads = data.threads;
    const options = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
    const sessions = [];
    const byName = new Map();
    const types = {
      float32: Float32Array, float64: Float64Array, int64: BigInt64Array, int32: Int32Array, uint8: Uint8Array,
      bool: Uint8Array, int8: Int8Array,
    };
    // The module onnxruntime.py talks to.
    const bridge = {
      async create(file) {
        if (!byName.has(file)) {
          const start = now();
          log(`Preparando o modelo ${file}…`);
          const response = await fetch(here(`./models/${data.models}/${file}`));
          if (!response.ok) throw new Error(`${file}: ${response.status}`);
          const session = await ort.InferenceSession.create(new Uint8Array(await response.arrayBuffer()), options);
          sessions.push({ file, session });
          byName.set(file, sessions.length - 1);
          times.model_load_ms[file] = Math.round(now() - start);
        }
        const id = byName.get(file);
        const { session } = sessions[id];
        return [id, [...session.inputNames], [...session.outputNames]];
      },
      feeds: () => ({}),
      put(feeds, name, dtype, shape, bytes) {
        const Type = types[dtype];
        if (!Type) throw new Error(`dtype ${dtype}`);
        const copy = bytes.slice();
        feeds[name] = new ort.Tensor(dtype === 'bool' ? 'bool' : dtype, new Type(copy.buffer, 0, copy.byteLength / Type.BYTES_PER_ELEMENT), shape);
      },
      put_tensor(feeds, name, tensor) { feeds[name] = tensor; },
      async run(id, feeds, names) {
        const { file, session } = sessions[id];
        const start = now();
        const out = await session.run(feeds, names);
        times.models_ms[file] = (times.models_ms[file] ?? 0) + now() - start;
        times.model_calls[file] = (times.model_calls[file] ?? 0) + 1;
        return names.map((n) => out[n]);
      },
      read(tensor) {
        const d = tensor.data;
        return [tensor.type, [...tensor.dims], new Uint8Array(d.buffer, d.byteOffset, d.byteLength)];
      },
    };

    log('Baixando o Python (Pyodide)…');
    const py = await loadPyodide({ indexURL: here('./pyodide/'), stdout: log, stderr: log });
    py.registerJsModule('melodraft_ort', bridge);
    times.pyodide_ms = Math.round(now() - t);
    t = now();
    log('Baixando numpy, OpenCV e Pillow…');
    await py.loadPackage(['numpy', 'opencv-python', 'pillow', 'typing-extensions'], { messageCallback: () => {}, errorCallback: log });
    const code = await fetch(here('./homr.zip'));
    if (!code.ok) throw new Error(`homr.zip: ${code.status}`);
    py.unpackArchive(await code.arrayBuffer(), 'zip', { extractDir: '/homr' });
    py.runPython("import sys; sys.path.insert(0, '/homr')");
    times.packages_ms = Math.round(now() - t);

    py.FS.mkdirTree('/work');
    const paths = data.images.map(({ name, bytes }) => {
      py.FS.writeFile(`/work/${name}`, new Uint8Array(bytes));
      return `/work/${name}`;
    });
    t = now();
    const convert = py.pyimport('melodraft_homr').convert;
    const xml = await convert.callPromising(py.toPy(paths));
    times.homr_ms = Math.round(now() - t);
    times.models_ms_total = Math.round(Object.values(times.models_ms).reduce((a, b) => a + b, 0));
    times.models_ms = Object.fromEntries(Object.entries(times.models_ms).map(([k, v]) => [k, Math.round(v)]));
    times.python_ms = times.homr_ms - times.models_ms_total - Object.values(times.model_load_ms).reduce((a, b) => a + b, 0);
    for (const { session } of sessions) await session.release?.();
    postMessage({ type: 'done', xml, times });
  } catch (error) {
    postMessage({ type: 'error', message: String(error?.stack ?? error) });
  }
};
