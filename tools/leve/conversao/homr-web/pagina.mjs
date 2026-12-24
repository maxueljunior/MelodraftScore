// Item L23a3: the page of homr in the browser (homr-web-prepare.mjs puts it in .cache/conversao/homr-web/). It sends
// the images to homr.worker.mjs, and for a test compares the MusicXML with what homr gave outside the browser.
// homr-web-measure.mjs drives it in Chrome: ?test=<id>&threads=1|4&models=fp32|int8&run=1; the result is in
// window.measured (and on the page, to copy).
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const now = () => performance.now();
const status = (text, error = false) => {
  $('status').textContent = text;
  $('status').classList.toggle('error', error);
};

async function fetchOk(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response;
}

function downloaded() {
  let transfer = 0;
  let decoded = 0;
  for (const entry of performance.getEntriesByType('resource')) {
    transfer += entry.transferSize ?? 0;
    decoded += entry.decodedBodySize ?? 0;
  }
  return { transfer_bytes: transfer, decoded_bytes: decoded };
}

async function memory() {
  if (!globalThis.crossOriginIsolated || !performance.measureUserAgentSpecificMemory) return null;
  try {
    return (await performance.measureUserAgentSpecificMemory()).bytes;
  } catch {
    return null;
  }
}

// The music of a MusicXML of homr: without the comments with each note's position in the image (<!-- imgpos: x, y -->,
// which no reader uses and which move a pixel or more with OpenCV's version) and with one kind of line end.
const music = (xml) => xml.replace(/<!-- imgpos: -?\d+, -?\d+ -->/g, '').replace(/\r\n/g, '\n');

function convert(images, threads, models) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('homr.worker.mjs', import.meta.url), { type: 'module' });
    const lines = [];
    worker.onmessage = ({ data }) => {
      if (data.type === 'log') {
        lines.push(data.line);
        status(data.line.length > 120 ? `${data.line.slice(0, 117)}…` : data.line);
      } else {
        worker.terminate();
        if (data.type === 'done') resolve({ ...data, log: lines });
        else reject(new Error(data.message));
      }
    };
    worker.onerror = (event) => { worker.terminate(); reject(new Error(event.message || 'o worker parou')); };
    worker.postMessage({ images, threads, models }, images.map((i) => i.bytes));
  });
}

function show(result) {
  const number = (x, digits = 1) => x.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const seconds = (ms) => `${number(ms / 1000)} s`;
  const rows = [
    ['Igual ao de fora do navegador', result.same_as_python === null ? 'sem referência' : result.same_as_python ? 'sim (as mesmas notas, fora a posição de cada uma na imagem)' : 'não'],
    ['Páginas', String(result.pages)],
    ['Núcleos para os modelos', `${result.threads}${result.cross_origin_isolated ? '' : ' (a página não está isolada: só 1)'}`],
    ['Modelos', result.models === 'int8' ? 'reduzidos (8 bits)' : 'originais (32 bits)'],
    ['Baixar e abrir o Python', seconds(result.times.pyodide_ms + result.times.packages_ms)],
    ['Preparar os modelos', seconds(Object.values(result.times.model_load_ms).reduce((a, b) => a + b, 0))],
    ['Rodar os modelos', seconds(result.times.models_ms_total)],
    ['O resto do homr (Python)', seconds(result.times.python_ms)],
    ['Total', seconds(result.wall_ms)],
    ['Baixado (comprimido)', `${number(result.downloaded.transfer_bytes / 1e6)} MB`],
    ['Memória', result.memory_bytes ? `${number(result.memory_bytes / 1e6, 0)} MB` : 'o navegador não diz'],
  ];
  $('table').tBodies[0].replaceChildren(...rows.map(([k, v]) => {
    const tr = document.createElement('tr');
    const th = document.createElement('th');
    th.scope = 'row';
    th.textContent = k;
    const td = document.createElement('td');
    td.textContent = v;
    tr.append(th, td);
    return tr;
  }));
  $('download').href = URL.createObjectURL(new Blob([result.xml], { type: 'application/vnd.recordare.musicxml+xml' }));
  const { xml, log, ...brief } = result;
  $('json').textContent = JSON.stringify(brief, null, 1);
  $('out').hidden = false;
}

async function run(test, files) {
  $('go').disabled = true;
  const threads = Number($('threads').value);
  const models = $('models').value;
  try {
    let images;
    let python = null;
    if (files?.length) {
      images = await Promise.all([...files].map(async (f, k) => ({ name: `in${k}${f.type === 'image/png' ? '.png' : '.jpg'}`, bytes: await f.arrayBuffer() })));
    } else {
      status('Baixando as imagens do teste…');
      images = await Promise.all(test.images.map(async (name) => ({ name, bytes: await (await fetchOk(`tests/${test.id}/${name}`)).arrayBuffer() })));
      python = await (await fetchOk(`tests/${test.id}/python.musicxml`)).text();
    }
    const started = now();
    const done = await convert(images, threads, models);
    const result = {
      test: files?.length ? null : test.id, pages: images.length, threads, models, wall_ms: Math.round(now() - started),
      same_as_python: python === null ? null : music(done.xml) === music(python), times: done.times,
      cross_origin_isolated: globalThis.crossOriginIsolated, hardware_concurrency: navigator.hardwareConcurrency,
      user_agent: navigator.userAgent, downloaded: downloaded(), memory_bytes: await memory(), xml: done.xml, log: done.log,
    };
    window.measured = result;
    show(result);
    status(result.same_as_python === false ? 'Pronto, mas o MusicXML saiu diferente do de fora do navegador.' : 'Pronto.');
  } catch (error) {
    window.measured = { error: String(error?.stack ?? error) };
    status(`Não deu: ${error?.message ?? error}`, true);
  } finally {
    $('go').disabled = false;
  }
}

async function main() {
  const tests = await (await fetchOk('tests.json')).json();
  for (const test of tests) $('doc').append(new Option(test.label, test.id));
  for (const name of ['test', 'threads', 'models']) {
    const value = params.get(name);
    if (value) $(name === 'test' ? 'doc' : name).value = value;
  }
  $('form').addEventListener('submit', (event) => {
    event.preventDefault();
    const files = $('file').files;
    if (files.length) run(null, files);
    else location.search = `?test=${encodeURIComponent($('doc').value)}&threads=${$('threads').value}&models=${$('models').value}&run=1`;
  });
  $('copy').addEventListener('click', () => navigator.clipboard?.writeText($('json').textContent));
  if (params.get('run') === '1') run(tests.find((t) => t.id === $('doc').value));
}

main();
