// Item L23a: runs the models of homr (and of Transkun, when prepared) in this browser with onnxruntime-web, on the inputs
// recorded by homr_record.py (transkun_record.py), and compares what they give with what they gave outside the browser.
// The page is put together by web-prepare.mjs in .cache/conversao/web/; web-measure.mjs drives it in Chrome, and on an
// iPhone it is opened by hand (L23a2). The address carries the choice: ?test=<id>&ep=wasm-1|wasm-4|webgpu&run=1.
// The result is in window.measured (and on the page, to copy).

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const status = (text, error = false) => {
  $('status').textContent = text;
  $('status').classList.toggle('error', error);
};
const now = () => performance.now();
const round = (x, digits = 0) => Number(x.toFixed(digits));

async function json(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

async function array(base, entry) {
  const response = await fetch(`${base}/${entry.file}`);
  if (!response.ok) throw new Error(`${entry.file}: ${response.status}`);
  const bytes = await response.arrayBuffer();
  const types = {
    uint8: Uint8Array, int32: Int32Array, int64: BigInt64Array, float32: Float32Array, float64: Float64Array,
    bool: Uint8Array,
  };
  const Type = types[entry.dtype];
  if (!Type) throw new Error(`${entry.file}: dtype ${entry.dtype}`);
  return new Type(bytes);
}

const ortType = { uint8: 'uint8', int32: 'int32', int64: 'int64', float32: 'float32', float64: 'float64', bool: 'bool' };

/** The time of each model, its calls, and the time spent creating the sessions. */
class Clock {
  constructor() { this.models = {}; this.calls = {}; }
  async run(name, session, feeds) {
    const t = now();
    const out = await session.run(feeds);
    this.models[name] = (this.models[name] ?? 0) + now() - t;
    this.calls[name] = (this.calls[name] ?? 0) + 1;
    return out;
  }
}

function argmaxLast(data, size) {
  const offset = data.length - size;
  let best = 0;
  for (let i = 1; i < size; i++) if (data[offset + i] > data[offset + best]) best = i;
  return best;
}

// homr/segmentation/inference_segnet.py, inference(): tiles of win x win (white past the edge), batches of 8, argmax over
// the classes, and merge_patches() (the mean of the labels where tiles overlap, cut to an integer).
async function segnet(ort, session, clock, image, h, w, win, step) {
  const batchSize = 8;
  const tiles = [];
  for (let yl = 0; yl < Math.max(h, win); yl += step) {
    const y = Math.min(yl, h - win);
    for (let xl = 0; xl < Math.max(w, win); xl += step) tiles.push([y, Math.min(xl, w - win)]);
  }
  const patches = [];
  const plane = win * win;
  for (let i = 0; i < tiles.length; i += batchSize) {
    const n = Math.min(batchSize, tiles.length - i);
    const data = new Float32Array(n * 3 * plane).fill(255);
    for (let b = 0; b < n; b++) {
      const [y, x] = tiles[i + b];
      const y0 = Math.max(y, 0), x0 = Math.max(x, 0), y1 = Math.min(y + win, h), x1 = Math.min(x + win, w);
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const v = image[yy * w + xx];
          const at = b * 3 * plane + (yy - y0) * win + (xx - x0);
          data[at] = v;
          data[at + plane] = v;
          data[at + 2 * plane] = v;
        }
      }
    }
    const out = await clock.run('segnet', session, { input: new ort.Tensor('float32', data, [n, 3, win, win]) });
    const result = out.output;
    const classes = result.dims[1];
    const values = result.data;
    for (let b = 0; b < n; b++) {
      const labels = new Uint8Array(plane);
      const base = b * classes * plane;
      for (let p = 0; p < plane; p++) {
        let best = 0;
        let bestValue = values[base + p];
        for (let c = 1; c < classes; c++) {
          const v = values[base + c * plane + p];
          if (v > bestValue) { bestValue = v; best = c; }
        }
        labels[p] = best;
      }
      patches.push(labels);
    }
    result.dispose?.();
  }
  const sum = new Float32Array(h * w);
  const weight = new Float32Array(h * w);
  let index = 0;
  for (let iy = 0; iy < h; iy += step) {
    const y = Math.min(iy, h - win), y0 = Math.max(y, 0), y1 = Math.min(y + win, h);
    for (let ix = 0; ix < w; ix += step) {
      const x = Math.min(ix, w - win), x0 = Math.max(x, 0), x1 = Math.min(x + win, w);
      const patch = patches[index++];
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          sum[yy * w + xx] += patch[(yy - y0) * win + (xx - x0)];
          weight[yy * w + xx] += 1;
        }
      }
    }
  }
  const labels = new Uint8Array(h * w);
  for (let i = 0; i < labels.length; i++) labels[i] = Math.trunc(Math.fround(sum[i] / (weight[i] || 1)));
  return labels;
}

// homr/transformer/staff2score.py and decoder_inference.py: the image normalized, the encoder, and the greedy decoder
// with its key-value cache, token by token until the end token.
async function staff(ort, sessions, clock, decoder, image, dims, dtype) {
  const [h, w] = dims;
  const x = new Float32Array(h * w);
  for (let i = 0; i < x.length; i++) x[i] = (image[i] / 255 - 0.7931) / 0.1738;
  const { output: context } = await clock.run('encoder', sessions.encoder, { input: new ort.Tensor('float32', x, [1, 1, h, w]) });
  const dim = context.dims[2];
  const reduced = new ort.Tensor('float32', context.data.slice(0, dim), [1, 1, dim]);
  const headDim = decoder.dim / decoder.heads;
  let cache = [];
  for (let i = 0; i < decoder.depth * 4; i++) cache.push(new ort.Tensor('float32', new Float32Array(0), [1, decoder.heads, 0, headDim]));
  const token = (v) => new ort.Tensor('int64', BigInt64Array.of(BigInt(v)), [1, 1]);
  let last = { rhythm: 1, pitch: 0, lift: 0, articulation: 0, slur: 0 };
  const symbols = [];
  const names = ['rhythm', 'pitch', 'lift', 'position', 'articulation', 'slur'];
  for (let step = 0; step < decoder.max_seq_len; step++) {
    const feeds = {
      rhythms: token(last.rhythm), pitchs: token(last.pitch), lifts: token(last.lift),
      articulations: token(last.articulation), slurs: token(last.slur),
      context: step === 0 ? context : reduced,
      cache_len: new ort.Tensor('int64', BigInt64Array.of(BigInt(step)), [1]),
    };
    cache.forEach((tensor, i) => { feeds[`cache_in${i}`] = tensor; });
    const out = await clock.run('decoder', sessions.decoder, feeds);
    const picked = {};
    for (const name of names) {
      const tensor = out[`out_${name}s`];
      picked[name] = argmaxLast(tensor.data, tensor.dims[tensor.dims.length - 1]);
    }
    const next = [];
    for (let i = 0; i < decoder.depth * 4; i++) next.push(out[`cache_out${i}`]);
    if (step > 0) cache.forEach((tensor) => tensor.dispose?.());
    cache = next;
    if (picked.rhythm === decoder.eos_token) break;
    const v = decoder.vocab;
    symbols.push([v.rhythm[picked.rhythm], v.pitch[picked.pitch], v.lift[picked.lift], v.articulation[picked.articulation],
      v.slur[picked.slur], v.position[picked.position]]);
    last = picked;
  }
  return symbols;
}

const sameSymbol = (a, b) => a.length === b.length && a.every((s, i) => s === b[i]);

async function homr(ort, test, options) {
  const base = `data/homr/${test.doc}`;
  const manifest = await json(`${base}/manifest.json`);
  const decoder = await json('data/homr/decoder.json');
  const t0 = now();
  const sessions = {};
  const load = {};
  const wanted = ['segnet', 'encoder', 'decoder', ...new Set(manifest.small.map((s) => s.model))];
  for (const name of wanted) {
    status(`Baixando e preparando o modelo ${name}…`);
    const t = now();
    sessions[name] = await ort.InferenceSession.create(`models/homr/${name}.onnx`, options);
    load[name] = round(now() - t);
  }
  const loadMs = now() - t0;
  const clock = new Clock();
  const result = { pages: manifest.segnet.length, staffs: manifest.staffs.length };

  let differentPixels = 0;
  let pixels = 0;
  for (const [k, page] of manifest.segnet.entries()) {
    status(`Página ${k + 1} de ${manifest.segnet.length}: segmentação…`);
    const image = await array(base, page.image);
    const expected = await array(base, page.labels);
    const [h, w] = page.image.shape;
    const step = page.step > 0 ? page.step : Math.floor(page.win / 2);
    const labels = await segnet(ort, sessions.segnet, clock, image, h, w, page.win, step);
    for (let i = 0; i < labels.length; i++) if (labels[i] !== expected[i]) differentPixels++;
    pixels += labels.length;
  }
  result.segnet_pixels_different = differentPixels;
  result.segnet_pixels_different_share = pixels ? round(differentPixels / pixels, 6) : 0;

  let sameStaffs = 0;
  let symbolsTotal = 0;
  let symbolsDifferent = 0;
  const firstDifferences = [];
  const browserSymbols = {};
  for (const [k, entry] of manifest.staffs.entries()) {
    status(`Pauta ${k + 1} de ${manifest.staffs.length}: leitura das notas…`);
    const image = await array(base, entry.image);
    const symbols = await staff(ort, sessions, clock, decoder, image, entry.image.shape, entry.image.dtype);
    const expected = entry.symbols;
    let different = Math.abs(symbols.length - expected.length);
    for (let i = 0; i < Math.min(symbols.length, expected.length); i++) if (!sameSymbol(symbols[i], expected[i])) different++;
    if (different === 0) sameStaffs++;
    else browserSymbols[k] = symbols; // for homr_replay.py: what the score would be with these
    if (different > 0 && firstDifferences.length < 3) {
      const i = symbols.findIndex((s, j) => !expected[j] || !sameSymbol(s, expected[j]));
      firstDifferences.push({ staff: k, at: i, browser: symbols[i] ?? null, python: expected[i] ?? null });
    }
    symbolsTotal += expected.length;
    symbolsDifferent += different;
  }
  Object.assign(result, {
    staffs_same: sameStaffs, symbols: symbolsTotal, symbols_different: symbolsDifferent, first_differences: firstDifferences,
    browser_symbols: browserSymbols,
  });

  const small = [];
  for (const [k, entry] of manifest.small.entries()) {
    status(`Modelo pequeno ${k + 1} de ${manifest.small.length}…`);
    const feeds = {};
    for (const [name, input] of Object.entries(entry.inputs)) {
      feeds[name] = new ort.Tensor(ortType[input.dtype], await array(base, input), input.shape);
    }
    const out = await clock.run(entry.model, sessions[entry.model], feeds);
    const names = sessions[entry.model].outputNames;
    let maxDiff = 0;
    let argmaxSame = true;
    for (const [i, expectedEntry] of entry.outputs.entries()) {
      const got = out[names[i]].data;
      const expected = await array(base, expectedEntry);
      for (let j = 0; j < expected.length; j++) maxDiff = Math.max(maxDiff, Math.abs(Number(got[j]) - Number(expected[j])));
      const last = expectedEntry.shape[expectedEntry.shape.length - 1];
      for (let j = 0; j + last <= expected.length; j += last) {
        if (argmaxLast(got.subarray(0, j + last), last) !== argmaxLast(expected.subarray(0, j + last), last)) argmaxSame = false;
      }
    }
    small.push({ model: entry.model, max_abs_diff: Number(maxDiff.toPrecision(3)), argmax_same: argmaxSame });
  }
  result.small = small;
  result.load_ms = round(loadMs);
  result.load_ms_by_model = load;
  result.model_ms = Object.fromEntries(Object.entries(clock.models).map(([k, v]) => [k, round(v)]));
  result.calls = clock.calls;
  result.models_ms_total = round(Object.values(clock.models).reduce((a, b) => a + b, 0));
  result.python_seconds = {
    total: manifest.seconds_total, models: manifest.seconds_models, rest: manifest.seconds_rest, calls: manifest.calls,
  };
  result.same_as_python = differentPixels === 0 && symbolsDifferent === 0 && small.every((s) => s.argmax_same);
  for (const session of Object.values(sessions)) await session.release?.();
  return result;
}

function downloaded() {
  let transfer = 0;
  let encoded = 0;
  let decoded = 0;
  for (const entry of performance.getEntriesByType('resource')) {
    transfer += entry.transferSize ?? 0;
    encoded += entry.encodedBodySize ?? 0;
    decoded += entry.decodedBodySize ?? 0;
  }
  return { transfer_bytes: transfer, encoded_bytes: encoded, decoded_bytes: decoded };
}

async function memory() {
  if (!globalThis.crossOriginIsolated || !performance.measureUserAgentSpecificMemory) return null;
  try {
    const m = await performance.measureUserAgentSpecificMemory();
    return m.bytes;
  } catch {
    return null;
  }
}

async function gpuName() {
  try {
    const adapter = await navigator.gpu.requestAdapter();
    const info = adapter?.info ?? {};
    return [info.vendor, info.architecture, info.device, info.description].filter(Boolean).join(' ') || 'desconhecida';
  } catch {
    return null;
  }
}

function show(result) {
  const number = (x, digits = 1) => x.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const partial = result.total_segments && result.segments < result.total_segments;
  const where = { 'wasm-1': 'processador, 1 núcleo', 'wasm-4': 'processador, 4 núcleos', webgpu: `placa de vídeo${result.gpu ? ` (${result.gpu})` : ''}` };
  const python = !result.python_seconds ? '—'
    : partial ? `${number((result.python_seconds.total / result.total_segments) * result.segments)} s (a parte de ${result.segments} trechos)`
      : `${number(result.python_seconds.total)} s no total`;
  const rows = [
    ['Igual ao de fora do navegador', partial ? `não comparado (só ${result.segments} de ${result.total_segments} trechos)`
      : result.same_as_python === undefined ? '—' : result.same_as_python ? 'sim' : 'não'],
    ['Onde rodou', where[result.ep] ?? result.ep],
    ['Preparar os modelos (baixar e abrir)', `${number(result.load_ms / 1000)} s`],
    ['Rodar os modelos', `${number(result.models_ms_total / 1000)} s`],
    ['Fora do navegador, neste teste', python],
    ['Baixado (comprimido)', `${number(result.downloaded.transfer_bytes / 1e6)} MB`],
    ['Memória', result.memory_bytes ? `${number(result.memory_bytes / 1e6, 0)} MB` : 'o navegador não diz'],
  ];
  const body = $('table').tBodies[0];
  body.replaceChildren(...rows.map(([k, v]) => {
    const tr = document.createElement('tr');
    const th = document.createElement('th');
    th.scope = 'row';
    th.textContent = k;
    const td = document.createElement('td');
    td.textContent = v;
    tr.append(th, td);
    return tr;
  }));
  $('json').textContent = JSON.stringify(result, null, 1);
  $('out').hidden = false;
}

async function main() {
  const tests = await json('tests.json');
  for (const test of tests) $('doc').append(new Option(test.label, test.id));
  if (params.get('test')) $('doc').value = params.get('test');
  if (params.get('ep')) $('ep').value = params.get('ep');
  $('form').addEventListener('submit', (event) => {
    event.preventDefault();
    location.search = `?test=${encodeURIComponent($('doc').value)}&ep=${$('ep').value}&run=1`;
  });
  $('copy').addEventListener('click', () => navigator.clipboard?.writeText($('json').textContent));
  if (params.get('run') !== '1') return;

  $('go').disabled = true;
  const test = tests.find((t) => t.id === $('doc').value);
  const ep = $('ep').value;
  const webgpu = ep === 'webgpu';
  try {
    if (webgpu && !navigator.gpu) throw new Error('Este navegador não tem WebGPU.');
    status('Baixando o onnxruntime-web…');
    const ort = webgpu ? await import('./ort/ort.webgpu.min.mjs') : await import('./ort/ort.wasm.min.mjs');
    ort.env.wasm.wasmPaths = new URL('ort/', location.href).href;
    const threads = webgpu ? 0 : Number(ep.split('-')[1]);
    if (!webgpu) ort.env.wasm.numThreads = threads;
    const options = { executionProviders: webgpu ? ['webgpu'] : ['wasm'], graphOptimizationLevel: 'all' };
    const started = now();
    const result = test.kind === 'homr' ? await homr(ort, test, options) : await (await import('./transkun.mjs')).transkun(ort, test, options, status);
    Object.assign(result, {
      test: test.id, ep, threads: webgpu ? null : threads, wall_ms: round(now() - started),
      cross_origin_isolated: globalThis.crossOriginIsolated, hardware_concurrency: navigator.hardwareConcurrency,
      user_agent: navigator.userAgent, ort_version: ort.env.versions?.web ?? null,
      downloaded: downloaded(), memory_bytes: await memory(), gpu: webgpu ? await gpuName() : null,
    });
    window.measured = result;
    show(result);
    status(result.same_as_python === false ? 'Pronto, mas o resultado saiu diferente do de fora do navegador.' : 'Pronto.');
  } catch (error) {
    window.measured = { error: String(error?.stack ?? error) };
    status(`Não deu: ${error?.message ?? error}`, true);
  } finally {
    $('go').disabled = false;
  }
}

main();
