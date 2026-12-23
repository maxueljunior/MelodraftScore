// Item L5w: the page's memory as a user's browser has it, open and after the audio engine is let go (item L5v).
//   node tools/leve/measure-release.mjs [score.mscz] [--also=<score>,...] [--cycles=N] [--idle=S] [--network] [--bare=N] [--all] [--snap=<prefix>] [--xhr=N,<file>] [--fetch=N,<file>]
// `--also` (item L7e) opens more scores, each in its tab, after the first, and shows the first one again before measuring.
// measure-app.mjs drives the page with Playwright, which turns on the DevTools Network domain in the page and in every
// worker; that domain's agent then keeps the body of each response the page fetches (in PartitionAlloc's "buffer"
// partition), which a user's browser never does: with triumph, about 5 MB open and 19 MB more after Play (the sound
// font's pieces and MuseAudio.js), and less when the pieces come from Cache Storage. This script opens the same page
// (dist-leve/, served with Brotli) in Playwright's Chromium, headless, but drives it through the Chrome DevTools
// Protocol itself, with no Network domain. It prints one JSON line per measure, each after the garbage collection of the
// page and its workers: the page process's private bytes (Windows' or Linux's) and Chromium's memory-infra allocators.
//   open, then after S seconds left idle (`--idle`, 45 by default: the allocators give back free memory by themselves);
//   N times (`--cycles`, 1) Play, 5 s of music, pause, let the audio engine go (window.leveReleaseAudio); then again
//   after S seconds idle. Compare "open-idle" with "released-idle": the measures right after a collection carry free
//   memory the allocators have not given back yet (malloc ±10 MB).
// `--network` turns the Network domain on, as Playwright does (to see what it keeps). `--bare=N` first plays N times
// through an AudioContext with a worklet of one line and closes it: what playing costs the browser itself. `--all` adds
// every allocator of 0.25 MB or more; `--snap=<prefix>` writes heap snapshots of the page and its workers, open and let
// go (`<prefix>-open.heapsnapshot`...).
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const root = resolve(fileURLToPath(import.meta.url), '../../..');
const args = process.argv.slice(2);
const option = (name, fallback) => args.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1) ?? fallback;
const score = args.find((a) => !a.startsWith('--')) ?? join(root, 'tests/fixtures/canvas/triumph.mscz');
const withNetwork = args.includes('--network');
const cycles = Number(option('--cycles', 1));
const idleSeconds = Number(option('--idle', 45));
const bare = Number(option('--bare', 0));
const snap = option('--snap');
const dist = process.env.LEVE_DIST ? resolve(process.env.LEVE_DIST) : join(root, 'dist-leve');
if (!existsSync(join(dist, 'index.html'))) {
  console.error('no dist-leve/: run npm run build:leve first');
  process.exit(1);
}
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const server = await serve(dist, { compress: true });
const { chromium } = await import('playwright');
const profile = mkdtempSync(join(tmpdir(), 'leve-release-'));
const chrome = spawn(
  process.env.CHROMIUM_PATH || chromium.executablePath(),
  [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--enable-precise-memory-info',
    '--mute-audio',
    // (the clicks below are real input events; this only spares the bare AudioContexts a gesture)
    '--autoplay-policy=no-user-gesture-required',
    '--no-first-run',
    '--no-default-browser-check',
    '--window-size=1280,900',
    'about:blank',
  ],
  { stdio: 'ignore' },
);
const portFile = join(profile, 'DevToolsActivePort');
for (let i = 0; i < 200 && !existsSync(portFile); i += 1) await sleep(100);
await sleep(200);
const [port, path] = readFileSync(portFile, 'utf8').trim().split('\n');
const socket = new WebSocket(`ws://127.0.0.1:${port}${path}`);
await new Promise((done) => socket.addEventListener('open', done, { once: true }));

let lastId = 0;
const pending = new Map();
const listeners = new Set();
socket.addEventListener('message', ({ data }) => {
  const message = JSON.parse(data);
  if (message.id && pending.has(message.id)) {
    const { ok, fail } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) fail(new Error(JSON.stringify(message.error)));
    else ok(message.result);
  } else if (message.method) {
    for (const listener of listeners) listener(message);
  }
});
const send = (method, params = {}, sessionId) =>
  new Promise((ok, fail) => {
    lastId += 1;
    pending.set(lastId, { ok, fail });
    socket.send(JSON.stringify({ id: lastId, method, params, ...(sessionId ? { sessionId } : {}) }));
  });

const { targetInfos } = await send('Target.getTargets');
const { sessionId: pageSession } = await send('Target.attachToTarget', { targetId: targetInfos.find((t) => t.type === 'page').targetId, flatten: true });
/** The page's workers (the engine's), by session. */
const workers = new Map();
listeners.add((message) => {
  if (message.method === 'Target.attachedToTarget') {
    const { sessionId, targetInfo } = message.params;
    workers.set(sessionId, targetInfo.type);
    if (withNetwork && targetInfo.type === 'worker') void send('Network.enable', {}, sessionId).catch(() => {});
    void send('Runtime.runIfWaitingForDebugger', {}, sessionId).catch(() => {});
  } else if (message.method === 'Target.detachedFromTarget') {
    workers.delete(message.params.sessionId);
  }
});
await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, pageSession);
if (withNetwork) await send('Network.enable', {}, pageSession);

const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, pageSession)).result.value;
async function waitFor(expression, timeout = 300000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await evaluate(expression)) return;
    await sleep(50);
  }
  throw new Error(`waited too long for ${expression}`);
}
async function click(selector) {
  const { x, y } = await evaluate(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }, pageSession);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }, pageSession);
}

/** Private bytes, as measure-app.mjs counts them. */
const privateMB = (pid) => {
  if (process.platform === 'win32') {
    return Math.round(Number(execFileSync('powershell', ['-NoProfile', '-Command', `(Get-Process -Id ${pid}).PrivateMemorySize64`], { encoding: 'utf8' })) / 1048576);
  }
  const rollup = readFileSync(`/proc/${pid}/smaps_rollup`, 'utf8');
  return Math.round([...rollup.matchAll(/^Private_(?:Clean|Dirty):\s+(\d+) kB/gm)].reduce((sum, m) => sum + Number(m[1]), 0) / 1024);
};
const ALLOCATORS = {
  malloc: 'malloc',
  mallocObjects: 'malloc/allocated_objects',
  partitionAlloc: 'partition_alloc',
  arrayBuffers: 'partition_alloc/allocated_objects/partitions/array_buffer',
  buffer: 'partition_alloc/allocated_objects/partitions/buffer',
  v8: 'v8',
  blinkGC: 'blink_gc',
  discardable: 'discardable',
  skia: 'skia',
};
async function measure(label) {
  await send('HeapProfiler.collectGarbage', {}, pageSession);
  for (const [sessionId, type] of workers) if (type === 'worker') await send('HeapProfiler.collectGarbage', {}, sessionId).catch(() => {});
  await sleep(1000);
  const { processInfo } = await send('SystemInfo.getProcessInfo');
  const renderers = processInfo.filter((p) => p.type === 'renderer').map((p) => p.id);
  const events = [];
  const collect = (message) => message.method === 'Tracing.dataCollected' && events.push(...message.params.value);
  listeners.add(collect);
  const complete = new Promise((done) => {
    const end = (message) => {
      if (message.method !== 'Tracing.tracingComplete') return;
      listeners.delete(end);
      done();
    };
    listeners.add(end);
  });
  await send('Tracing.start', { traceConfig: { includedCategories: ['disabled-by-default-memory-infra'], memoryDumpConfig: { triggers: [] } }, transferMode: 'ReportEvents' });
  await send('Tracing.requestMemoryDump', { levelOfDetail: 'detailed' });
  await send('Tracing.end');
  await complete;
  listeners.delete(collect);
  const sizes = new Map();
  for (const event of events) {
    if (event.ph !== 'v' || !renderers.includes(event.pid)) continue;
    const of = sizes.get(event.pid) ?? {};
    for (const [name, dump] of Object.entries(event.args?.dumps?.allocators ?? {})) if (dump.attrs?.size) of[name] = parseInt(dump.attrs.size.value, 16);
    sizes.set(event.pid, of);
  }
  // (the page's process is the renderer with the most malloc)
  const [pid, of] = [...sizes].sort((a, b) => (b[1].malloc ?? 0) - (a[1].malloc ?? 0))[0];
  const toMB = (bytes) => Number(((bytes ?? 0) / 1048576).toFixed(1));
  const line = { label, privateMB: privateMB(pid), ...Object.fromEntries(Object.entries(ALLOCATORS).map(([key, name]) => [key, toMB(of[name])])) };
  // The engine's WebAssembly memory (it never shrinks: its peak)
  line.engineHeapMB = toMB(await evaluate('window.leveStats().then((stats) => stats.wasmHeapBytes)'));
  if (args.includes('--all')) line.all = Object.fromEntries(Object.entries(of).filter(([, size]) => size >= 262144).map(([name, size]) => [name, toMB(size)]));
  console.log(JSON.stringify(line));
}
async function heapSnapshots(prefix) {
  for (const [sessionId, name] of [[pageSession, 'page'], ...[...workers].filter(([, type]) => type === 'worker').map(([id], i) => [id, `worker${i + 1}`])]) {
    const chunks = [];
    const collect = (message) => message.method === 'HeapProfiler.addHeapSnapshotChunk' && message.sessionId === sessionId && chunks.push(message.params.chunk);
    listeners.add(collect);
    await send('HeapProfiler.takeHeapSnapshot', { reportProgress: false }, sessionId);
    listeners.delete(collect);
    writeFileSync(`${prefix}-${name}.heapsnapshot`, chunks.join(''));
  }
}

await send('Page.navigate', { url: server.url }, pageSession);
await waitFor(`!!document.querySelector('body[data-engine="ready"]')`, 120000);
const { root: documentNode } = await send('DOM.getDocument', {}, pageSession);
const { nodeId } = await send('DOM.querySelector', { nodeId: documentNode.nodeId, selector: '#file' }, pageSession);
await send('DOM.setFileInputFiles', { nodeId, files: [resolve(score)] }, pageSession);
await waitFor(`!!document.querySelector('canvas.page[data-drawn]')`);
// Item L7e: `--also=<score>,<score>...` opens these too, each in its tab, and shows the first one again
const also = option('--also', '').split(',').filter(Boolean);
for (const [i, other] of also.entries()) {
  await send('DOM.setFileInputFiles', { nodeId, files: [resolve(other)] }, pageSession);
  await waitFor(`document.querySelectorAll('.tablist [role="tab"]').length === ${i + 2} && document.querySelector('#score').dataset.state === 'shown'`);
}
if (also.length) {
  await click('.tablist [role="tab"]');
  await waitFor(`document.querySelector('.tablist [role="tab"]').getAttribute('aria-selected') === 'true' && document.querySelector('#score').dataset.state === 'shown'`);
}
await sleep(1500);
await measure('open');
await sleep(idleSeconds * 1000);
await measure('open-idle');
if (snap) await heapSnapshots(`${snap}-open`);
// Item L3q: what the engine's worker downloaded while the engine waited (a synchronous XMLHttpRequest: the worker's
// loadNow and the parts' placeholders)
console.log(JSON.stringify({ waitedFor: await evaluate(`window.leveStats().then((s) => s.resources.filter((r) => r.initiatorType === 'xmlhttprequest').map((r) => [r.name.replace(/^.*\\/(res|engine)\\//, '$1/').replace(/\\?.*/, ''), r.decodedBodySize]))`) }));
// `--xhr=N,<file>` / `--fetch=N,<file>` (item L3q): the engine's worker downloads the data file <file> (fonts/FreeSerif.ttf
// by default, 3.3 MB) N times, as loadNow does (a synchronous XMLHttpRequest) or as loadAhead does (fetch), and lets the
// bytes go; then the page is measured again, and after S seconds idle.
for (const how of ['xhr', 'fetch']) {
  const [times, file = 'fonts/FreeSerif.ttf'] = option(`--${how}`, '').split(',');
  if (!Number(times)) continue;
  const engineWorker = [...workers].find(([, type]) => type === 'worker')?.[0];
  const { result } = await send('Runtime.evaluate', {
    awaitPromise: true,
    returnByValue: true,
    expression: `(async () => {
      const base = new URL('../', location.href.replace(/\\/assets\\/.*$/, '/assets/')).href;
      // (the list's own address has its hash, item L29: the worker has downloaded it)
      const list = performance.getEntriesByType('resource').find((r) => r.name.endsWith('/res/manifest.json')).name;
      const manifest = await (await fetch(list)).json();
      const url = base + 'v/' + manifest.files['${file}'][1] + '/res/${file}';
      let bytes = 0;
      for (let i = 0; i < ${Number(times)}; i += 1) {
        if ('${how}' === 'xhr') {
          const request = new XMLHttpRequest();
          request.open('GET', url, false);
          request.responseType = 'arraybuffer';
          request.send();
          bytes += new Uint8Array(request.response).length;
        } else {
          bytes += new Uint8Array(await (await fetch(url)).arrayBuffer()).length;
        }
      }
      return bytes;
    })()`,
  }, engineWorker);
  console.log(JSON.stringify({ [how]: Number(times), file, bytes: result.value }));
  await measure(`${how}${times}`);
  await sleep(idleSeconds * 1000);
  await measure(`${how}${times}-idle`);
}
const BARE = "class Bare extends AudioWorkletProcessor { process(i, o) { for (const c of o[0]) for (let k = 0; k < c.length; k += 1) c[k] = 0.01 * Math.sin(currentFrame + k); return true; } } registerProcessor('bare', Bare);";
for (let i = 1; i <= bare; i += 1) {
  await evaluate(`(async () => {
    const url = URL.createObjectURL(new Blob([${JSON.stringify(BARE)}], { type: 'application/javascript' }));
    const context = new AudioContext();
    await context.audioWorklet.addModule(url);
    new AudioWorkletNode(context, 'bare', { numberOfInputs: 0, outputChannelCount: [2] }).connect(context.destination);
    await context.resume();
    await new Promise((done) => setTimeout(done, 5000));
    await context.close();
    URL.revokeObjectURL(url);
    return true;
  })()`);
  await sleep(idleSeconds * 1000);
  await measure(`bare${i}-idle`);
}
for (let i = 1; i <= cycles; i += 1) {
  await click('#play');
  await waitFor(`document.body.dataset.play === 'running'`, 600000);
  await sleep(5000);
  await click('#play');
  await waitFor(`document.body.dataset.play === 'paused'`, 60000);
  await evaluate('window.leveReleaseAudio()');
  await sleep(1000);
  await measure(`released${i}`);
}
await sleep(idleSeconds * 1000);
await measure('released-idle');
if (snap) await heapSnapshots(`${snap}-released`);
socket.close();
chrome.kill();
await server.close();
await sleep(500);
try {
  rmSync(profile, { recursive: true, force: true });
} catch {
  // (Chromium may still hold a file of it for a moment)
}
process.exit(0);
