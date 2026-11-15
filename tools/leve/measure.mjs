// Measures what the light engine costs: what a page would download, how long it takes and how much memory it uses.
//   node tools/leve/measure.mjs <score.mscz>... [--cpu N] [--no-browser]
// For each score: once in Node, then in headless Chromium (with the processor slowed down N times, as
// DevTools does), from a local server. Prints one JSON line per run. The numbers are compared with the
// prototype's in docs/EVIDENCE.md, "9. The light version".
import { createServer } from 'node:http';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { cacheDir, startEngine } from './engine.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i < 0 ? fallback : args.splice(i, 2)[1];
};
const cpu = Number(flag('--cpu', '1'));
const withBrowser = !args.includes('--no-browser');
const scores = args.filter((a) => !a.startsWith('--'));
if (!scores.length) {
  console.error('usage: node measure.mjs <score.mscz>... [--cpu N] [--no-browser]');
  process.exit(1);
}

const engineDir = join(cacheDir, 'engine');
const resDir = join(cacheDir, 'res');
const brotli = (buffer) =>
  brotliCompressSync(buffer, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: buffer.length } }).length;
const MB = (bytes) => Number((bytes / 1e6).toFixed(2));

function listFiles(dir, base = dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full, base) : [relative(base, full).split('\\').join('/')];
  });
}
const resFiles = listFiles(resDir);

// 1. What is downloaded, as a web server with Brotli (or gzip) would send it.
const wasm = readFileSync(join(engineDir, 'leve_engine.wasm'));
const loader = readFileSync(join(engineDir, 'leve_engine.js'));
const compressed = new Map();
const resBrotli = (file) => {
  if (!compressed.has(file)) compressed.set(file, brotli(readFileSync(join(resDir, file))));
  return compressed.get(file);
};
console.log(
  JSON.stringify({
    what: 'download',
    wasmMB: MB(wasm.length),
    wasmBrotliMB: MB(brotli(wasm)),
    wasmGzipMB: MB(gzipSync(wasm, { level: 9 }).length),
    loaderBrotliKB: Number((brotli(loader) / 1e3).toFixed(1)),
    dataFolderMB: MB(resFiles.reduce((sum, file) => sum + statSync(join(resDir, file)).size, 0)),
    dataFolderBrotliMB: MB(resFiles.reduce((sum, file) => sum + resBrotli(file), 0)),
  }),
);

// 2. In Node: the engine alone. Which data files it opens says what a page has to download for this score.
for (const score of scores) {
  const started = performance.now();
  const leve = await startEngine({ quiet: true });
  const atStart = new Set(leve.openedDataFiles);
  const ready = performance.now();
  leve.open(score);
  const laidOut = performance.now();
  const pages = leve.pageCount();
  const fonts = new Set();
  for (let i = 0; i < pages; i += 1) {
    const page = JSON.parse(leve.pageJson(i));
    for (const { font } of Object.values(page.states)) {
      fonts.add(leve.fontFile({ family: font.family, bold: font.weight >= 75, italic: font.italic, type: font.type }).file);
    }
  }
  const drawn = performance.now();
  const sizeOf = (files) => MB([...files].filter((file) => existsSync(join(resDir, file))).reduce((sum, file) => sum + resBrotli(file), 0));
  const forScore = new Set([...leve.openedDataFiles, ...fonts].filter((file) => !atStart.has(file)));
  console.log(
    JSON.stringify({
      what: 'node',
      score: basename(score),
      pages,
      startMs: Math.round(ready - started),
      openAndLayoutMs: Math.round(laidOut - ready),
      allDrawCommandsMs: Math.round(drawn - laidOut),
      wasmHeapMB: leve.heapMB(),
      dataFilesReadAtStart: atStart.size,
      atStartBrotliMB: sizeOf(atStart),
      dataFilesReadForThisScore: [...forScore].map((file) => basename(file)),
      forThisScoreBrotliMB: sizeOf(forScore),
    }),
  );
}

// 3. In Chromium: a page that downloads the engine and the whole data folder, opens the score and draws page 1.
if (withBrowser) {
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json' };
  const roots = { '/engine/': engineDir, '/res/': resDir, '/web/': join(here, 'web') };
  let scoreBytes = null;
  const html = `<!doctype html><canvas id="c"></canvas><script type="module">
    import createLeveEngine from '/engine/leve_engine.js';
    import { drawPage, fontStylesOf } from '/web/draw.js';
    import { registerFont } from '/web/fonts.js';
    const files = ${JSON.stringify(resFiles)};
    const t = { };
    const engine = await createLeveEngine({ print() {}, printErr() {} });
    t.engineCompiled = performance.now();
    await Promise.all(files.map(async (file) => {
      const bytes = new Uint8Array(await (await fetch('/res/' + file)).arrayBuffer());
      engine.FS.mkdirTree('/res/' + file.slice(0, file.lastIndexOf('/') + 1));
      engine.FS.writeFile('/res/' + file, bytes);
    }));
    const call = (name, ret, types = [], values = []) => engine.ccall(name, ret, types, values);
    const text = (pointer) => { const value = engine.UTF8ToString(pointer); call('leve_free', null, ['number'], [pointer]); return value; };
    if (call('leve_init', 'number') !== 1) throw new Error('the engine did not start');
    t.ready = performance.now();

    const score = new Uint8Array(await (await fetch('/score')).arrayBuffer());
    t.scoreFetched = performance.now();
    engine.FS.mkdirTree('/work');
    engine.FS.writeFile('/work/score.mscz', score);
    if (call('leve_open', 'number', ['string'], ['/work/score.mscz']) !== 1) throw new Error('could not open the score');
    t.laidOut = performance.now();
    const pages = call('leve_page_count', 'number');
    const first = JSON.parse(text(call('leve_page_json', 'number', ['number'], [0])));
    const seen = new Set();
    for (const style of fontStylesOf(first)) {
      const used = JSON.parse(text(call('leve_font_file', 'number', ['string', 'number', 'number', 'number'],
        [style.family, style.bold ? 1 : 0, style.italic ? 1 : 0, style.type])));
      if (seen.has(style.family + used.file)) continue;
      seen.add(style.family + used.file);
      await registerFont({ family: style.family, bold: used.bold, italic: used.italic }, engine.FS.readFile('/res/' + used.file));
    }
    const canvas = document.getElementById('c');
    const [, , w, h] = first.a_viewport;
    const scale = 1 / 3;
    canvas.width = Math.round((w / 1000) * scale);
    canvas.height = Math.round((h / 1000) * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawPage(ctx, first, scale);
    ctx.getImageData(0, 0, 1, 1); // waits for the drawing to be done
    t.firstPageDrawn = performance.now();
    for (let i = 1; i < pages; i += 1) text(call('leve_page_json', 'number', ['number'], [i]));
    t.allDrawCommands = performance.now();
    window.result = { pages, t, wasmHeapMB: Math.round(engine.HEAPU8.length / 1e6),
      jsHeapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null };
  </script>`;
  const server = createServer((request, response) => {
    const url = decodeURIComponent(request.url.split('?')[0]);
    if (url === '/') return response.writeHead(200, { 'content-type': 'text/html' }).end(html);
    if (url === '/score') return response.writeHead(200).end(scoreBytes);
    for (const [prefix, root] of Object.entries(roots)) {
      const file = join(root, url.slice(prefix.length));
      if (url.startsWith(prefix) && file.startsWith(root) && existsSync(file)) {
        return response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
      }
    }
    response.writeHead(404).end();
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const address = `http://127.0.0.1:${server.address().port}/`;

  /** Memory only this process holds, as Windows' "private bytes" in the prototype's table. */
  const privateMB = (pid) => {
    const rollup = readFileSync(`/proc/${pid}/smaps_rollup`, 'utf8');
    const kb = [...rollup.matchAll(/^Private_(?:Clean|Dirty):\s+(\d+) kB/gm)].reduce((sum, m) => sum + Number(m[1]), 0);
    return Math.round(kb / 1024);
  };

  const { chromium } = await import('playwright');
  const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
  const pageProcessMB = async (browser) => {
    if (process.platform !== 'linux') return null;
    const system = await browser.newBrowserCDPSession();
    const { processInfo } = await system.send('SystemInfo.getProcessInfo');
    return Math.max(...processInfo.filter((p) => p.type === 'renderer').map((p) => privateMB(p.id)));
  };
  {
    // What an empty page costs in this browser, to read the other numbers against.
    const browser = await chromium.launch({ executablePath });
    const page = await browser.newPage();
    await page.setContent('<!doctype html><canvas width="1000" height="1300"></canvas>');
    console.log(JSON.stringify({ what: 'chromium, empty page', pageProcessPrivateMB: await pageProcessMB(browser) }));
    await browser.close();
  }
  for (const score of scores) {
    scoreBytes = readFileSync(score);
    // A new browser each time: nothing compiled or cached from the run before.
    const browser = await chromium.launch({ executablePath, args: ['--enable-precise-memory-info'] });
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.error('[page error]', e.message));
    const session = await page.context().newCDPSession(page);
    if (cpu > 1) await session.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    await page.goto(address);
    await page.waitForFunction('window.result', null, { timeout: 600000 });
    const result = await page.evaluate('window.result');
    const processMB = await pageProcessMB(browser);
    // And once the browser has thrown away what the loading left behind (the downloaded copies of the files).
    await session.send('HeapProfiler.collectGarbage');
    await page.waitForTimeout(1000);
    const settledMB = await pageProcessMB(browser);
    const s = (ms) => Number((ms / 1000).toFixed(2));
    console.log(
      JSON.stringify({
        what: `chromium, CPU x${cpu}`,
        score: basename(score),
        pages: result.pages,
        engineCompiledS: s(result.t.engineCompiled),
        readyS: s(result.t.ready),
        layoutS: s(result.t.laidOut - result.t.scoreFetched),
        firstPageDrawnAfterOpeningS: s(result.t.firstPageDrawn - result.t.scoreFetched),
        allDrawCommandsAfterOpeningS: s(result.t.allDrawCommands - result.t.scoreFetched),
        readyPlusFirstPageS: s(result.t.firstPageDrawn),
        wasmHeapMB: result.wasmHeapMB,
        jsHeapMB: result.jsHeapMB,
        pageProcessPrivateMB: processMB,
        afterGarbageCollectionMB: settledMB,
      }),
    );
    await browser.close();
  }
  server.close();
}
