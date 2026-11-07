// Measures the WebAssembly version as an outside user would see it: real Chrome, a cold cache,
// a throttled network and a slowed-down processor. Reports the time to download, start and open a
// score, the memory used, and how long each note-input key takes to show on screen.
// Expects the server running (npm run dev:wasm, or COMPRESS=gzip for a compressed host).
//
// Usage: node tools/engine-probe/measure-load.mjs --out <dir> [--score <file>] [--network fast4g|slow4g|none]
//        [--cpu <rate>] [--url <url>] [--mobile] [--warm] [--label <name>] [--block-sound] [--no-gesture]
// --warm measures a second visit: the app is loaded once in the same browser profile, with the
// browser cache on, and then measured again in a new tab. Without it the cache is off.
// The sound font (MS Basic.sf3) is followed too: when it was asked for, whether it came over the
// network or from the app's own copy in IndexedDB, when the app had it, and the memory before and
// after, in the page and in the audio engine's worklet. --block-sound refuses the sound font, to see
// what it costs. --no-gesture opens the score without a click or key and waits, so a sound font
// that waits for the user's first gesture is never asked for.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, arg, i, all) => {
  if (!arg.startsWith('--')) return pairs;
  const next = all[i + 1];
  pairs.push([arg.slice(2), next && !next.startsWith('--') ? next : true]);
  return pairs;
}, []));

const url = args.url ?? 'http://localhost:8091/';
const score = args.score ?? 'tests/fixtures/rich-fixture.mscz';
const cpu = Number(args.cpu ?? 1);
const network = args.network ?? 'none';
const warm = Boolean(args.warm);
const blockSound = Boolean(args['block-sound']);
const noGesture = Boolean(args['no-gesture']);
const label = args.label ?? `${network}-cpu${cpu}${args.mobile ? '-mobile' : ''}${warm ? '-warm' : ''}${blockSound ? '-nosound' : ''}${noGesture ? '-nogesture' : ''}`;
const outDir = join(args.out ?? '.cache/load', label);
mkdirSync(outDir, { recursive: true });

// Chrome DevTools' throttling presets: throughput in bytes per second, latency in milliseconds.
const NETWORKS = {
  fast4g: { latency: 60 * 2.75, downloadThroughput: (9 * 1000 * 1000) / 8 * 0.9, uploadThroughput: (1.5 * 1000 * 1000) / 8 * 0.9 },
  slow4g: { latency: 150 * 3.75, downloadThroughput: (1.6 * 1000 * 1000) / 8 * 0.9, uploadThroughput: (750 * 1000) / 8 * 0.9 },
};

const logFile = join(outDir, 'console.log');
writeFileSync(logFile, '');
const t0 = Date.now();
const log = (s) => appendFileSync(logFile, `${((Date.now() - t0) / 1000).toFixed(2)}s ${s}\n`);

const launchOptions = {
  channel: 'chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
};
const contextOptions = args.mobile
  ? { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true }
  : { viewport: { width: 1600, height: 1000 } };
// A context from newContext() is like an incognito window: its cache lives in memory and is too
// small to keep the .wasm, which then downloads again on every visit. An ordinary profile keeps its
// cache on disk, so the second visit uses a new profile folder on disk, removed at the end.
const profileDir = warm ? mkdtempSync(join(tmpdir(), 'measure-load-')) : null;
const context = warm
  ? await chromium.launchPersistentContext(profileDir, { ...launchOptions, ...contextOptions })
  : await (await chromium.launch(launchOptions)).newContext(contextOptions);
const browser = context.browser();

// Draw calls and key presses, timed in the page's own clock. The app draws in WebGL only, so a key
// has reached the screen once the frames it caused have been drawn.
await context.addInitScript(() => {
  // The default buffer holds 250 entries. Security software that injects its own polling script
  // into http pages (seen here with Kaspersky) fills it before a slow download of the .wasm ends.
  performance.setResourceTimingBufferSize(100_000);
  const draws = [];
  const keys = [];
  window.__measure = { draws, keys, events: [] };
  for (const proto of [window.WebGLRenderingContext?.prototype, window.WebGL2RenderingContext?.prototype]) {
    if (!proto) continue;
    for (const fn of ['drawArrays', 'drawElements']) {
      const original = proto[fn];
      proto[fn] = function (...rest) {
        const now = performance.now();
        if (draws.length === 0 || now - draws[draws.length - 1] > 1) draws.push(now);
        return original.apply(this, rest);
      };
    }
  }
  document.addEventListener('keydown', (e) => keys.push({ key: e.key, at: performance.now() }), true);
  // When the page asks for the sound font and has it. Before item 1e the app downloaded it and
  // logged "success download sf", also when the font came from its own copy in IndexedDB, with no
  // network request. Since then muimpl.js does, and logs "[js] sound font ready".
  for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
    const original = console[level];
    console[level] = function (...rest) {
      const text = String(rest[0] ?? '');
      if ((text.includes('success download sf') || text.includes('[js] sound font ready')) && window.__measure.soundFontAt === undefined) window.__measure.soundFontAt = performance.now();
      if ((text.includes('driver on inited add sound font') || text.includes('[js] add sound font')) && window.__measure.soundFontAskedAt === undefined) window.__measure.soundFontAskedAt = performance.now();
      return original.apply(this, rest);
    };
  }
  // The audio engine runs in an AudioWorklet, out of reach of page.evaluate. A few lines added to its
  // module answer a message with the size of the engine's WebAssembly memory.
  const worklets = [];
  window.__measure.worklets = worklets;
  if (window.AudioWorkletNode) {
    const Original = window.AudioWorkletNode;
    window.AudioWorkletNode = class extends Original {
      constructor(...rest) {
        super(...rest);
        worklets.push(this);
      }
    };
  }
  if (window.AudioWorklet) {
    const addModule = AudioWorklet.prototype.addModule;
    const tap = `;(() => {
      if (typeof MuseDriverProcessor === 'undefined') return;
      const original = MuseDriverProcessor.prototype.onMessageFromMain;
      MuseDriverProcessor.prototype.onMessageFromMain = function (event) {
        if (event.data && event.data.type === '__measureHeap') {
          this.port.postMessage({ type: '__measureHeap', bytes: typeof MuseAudio !== 'undefined' && MuseAudio.HEAPU8 ? MuseAudio.HEAPU8.length : null });
          return;
        }
        return original.call(this, event);
      };
    })();`;
    AudioWorklet.prototype.addModule = async function (moduleUrl, options) {
      try {
        const text = await (await fetch(moduleUrl)).text();
        moduleUrl = URL.createObjectURL(new Blob([text, tap], { type: 'application/javascript' }));
      } catch {
        // Measure without the engine's memory rather than break the app.
      }
      return addModule.call(this, moduleUrl, options);
    };
  }
  window.__measure.workletHeap = () => new Promise((resolve) => {
    const node = worklets[0];
    if (!node) {
      resolve(null);
      return;
    }
    const onMessage = (e) => {
      if (e.data?.type !== '__measureHeap') return;
      node.port.removeEventListener('message', onMessage);
      resolve(e.data.bytes);
    };
    node.port.addEventListener('message', onMessage);
    node.port.postMessage({ type: '__measureHeap' });
    setTimeout(() => resolve(null), 3000);
  });
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.name === 'keydown') window.__measure.events.push({ start: entry.startTime, duration: entry.duration });
      }
    }).observe({ type: 'event', durationThreshold: 16, buffered: true });
  } catch {
    // Event Timing is missing in some browsers; the draw times still work.
  }
});

async function openPage() {
  const tab = await context.newPage();
  tab.on('console', (m) => log(`[${m.type()}] ${m.text()}`));
  tab.on('pageerror', (e) => log(`[pageerror] ${e.message}`));
  tab.on('crash', () => log('[crash]'));
  const session = await context.newCDPSession(tab);
  await session.send('Network.enable');
  await session.send('Network.setCacheDisabled', { cacheDisabled: !warm });
  if (NETWORKS[network]) {
    await session.send('Network.emulateNetworkConditions', { offline: false, ...NETWORKS[network] });
  }
  if (cpu > 1) await session.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  if (blockSound) await tab.route((u) => u.pathname.endsWith('.sf3'), (route) => route.abort());
  return tab;
}

const report = { label, url, score: basename(score), network, networkConditions: NETWORKS[network] ?? null, cpu, mobile: Boolean(args.mobile), warm, blockSound, noGesture };

// The first visit, which fills the cache. The browser profile is new on every run, so it starts empty.
if (warm) {
  const first = await openPage();
  await first.goto(url, { waitUntil: 'commit', timeout: 0 });
  await first.locator('#open:not([disabled])').waitFor({ timeout: 30 * 60_000 });
  report.firstVisitReadyMs = await first.evaluate(() => performance.now());
  log(`[measure] first visit ready at ${report.firstVisitReadyMs.toFixed(0)} ms`);
  // A key is a user gesture, as on a real first visit, so the sound font is asked for. Then wait
  // until the app has it and has had time to keep its copy.
  await first.keyboard.press('Shift');
  if (!blockSound) {
    const waitStart = Date.now();
    while (Date.now() - waitStart < 30 * 60_000 && !(await first.evaluate(() => window.__measure.soundFontAt !== undefined))) await first.waitForTimeout(500);
    report.firstVisitSoundFontMs = await first.evaluate(() => window.__measure.soundFontAt ?? null);
  }
  // Chrome stores the compiled WebAssembly code some time after compiling the hot functions.
  await first.waitForTimeout(10_000);
  await first.close();
}

const page = await openPage();

// Waits until the app has drawn something after `since` and then stopped drawing for `quietMs`.
async function settled(since, quietMs = 800, timeoutMs = 120_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const { first, last, now } = await page.evaluate((s) => {
      const after = window.__measure.draws.filter((t) => t > s);
      return { first: after[0] ?? null, last: after[after.length - 1] ?? null, now: performance.now() };
    }, since);
    if (last !== null && now - last >= quietMs) return { first: first - since, last: last - since };
    await page.waitForTimeout(100);
  }
  return null;
}

const pageNow = () => page.evaluate(() => performance.now());

log(`[measure] ${JSON.stringify(report)}`);
await page.goto(url, { waitUntil: 'commit', timeout: 0 });
await page.locator('#open:not([disabled])').waitFor({ timeout: 30 * 60_000 });
report.appReadyMs = await pageNow();
log(`[measure] app ready at ${report.appReadyMs.toFixed(0)} ms`);

report.resources = await page.evaluate(() => performance.getEntriesByType('resource')
  .map((r) => ({ name: r.name.split('/').pop(), start: Math.round(r.startTime), end: Math.round(r.responseEnd), transferred: r.transferSize, encoded: r.encodedBodySize, decoded: r.decodedBodySize, encoding: r.contentEncoding ?? null }))
  .filter((r) => r.end - r.start > 50 || r.encoded > 100_000 || r.decoded > 100_000));
const wasm = report.resources.find((r) => r.name === 'MuseScoreStudio.wasm');
report.wasmDownloadedMs = wasm?.end ?? null;
report.downloadedBytes = report.resources.reduce((sum, r) => sum + (r.transferred ?? 0), 0);

// The start screen has to be drawn and quiet before the score opens, or its frames are counted.
await settled(0, 1500, 10 * 60_000);
await page.waitForTimeout(1000);
await page.screenshot({ path: join(outDir, '1-ready.png') });
const idleSince = await pageNow();
await page.waitForTimeout(3000);
report.idleDrawsIn3s = await page.evaluate((s) => window.__measure.draws.filter((t) => t > s).length, idleSince);

const openAt = await pageNow();
await page.locator('#file').setInputFiles(score);
await page.waitForFunction((name) => document.querySelector('#status').textContent === name, basename(score), { timeout: 10 * 60_000 });
report.openCallMs = (await pageNow()) - openAt;
const opened = await settled(openAt, 1500, 10 * 60_000);
report.scoreShownMs = opened?.last ?? null;
// A user who opens a score as soon as the app is ready waits for both. This leaves out the pauses
// above, which only keep the start screen's frames out of the count.
report.readyPlusScoreMs = report.scoreShownMs === null ? null : report.appReadyMs + report.scoreShownMs;
await page.screenshot({ path: join(outDir, '2-score.png') });

async function memory() {
  const wasmBytes = await page.evaluate(() => window.muapi?.Module?.HEAPU8?.length ?? null);
  const userAgent = await page.evaluate(async () => {
    if (!window.crossOriginIsolated || !performance.measureUserAgentSpecificMemory) return null;
    return (await performance.measureUserAgentSpecificMemory()).bytes;
  }).catch(() => null);
  // What Windows reports for the page's renderer process and for the GPU process.
  const processes = await (async () => {
    try {
      const session = await browser.newBrowserCDPSession();
      const { processInfo } = await session.send('SystemInfo.getProcessInfo');
      await session.detach();
      const ids = processInfo.filter((p) => ['renderer', 'GPU'].includes(p.type)).map((p) => ({ type: p.type, id: p.id }));
      const out = execFileSync('powershell.exe', ['-NoProfile', '-Command',
        `Get-Process -Id ${ids.map((p) => p.id).join(',')} -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Id) $($_.WorkingSet64) $($_.PrivateMemorySize64)" }`], { encoding: 'utf8' });
      return out.trim().split(/\r?\n/).filter(Boolean).map((line) => {
        const [id, workingSet, privateBytes] = line.trim().split(' ').map(Number);
        return { type: ids.find((p) => p.id === id)?.type, id, workingSetMb: Math.round(workingSet / 1e6), privateMb: Math.round(privateBytes / 1e6) };
      });
    } catch (e) {
      return String(e.message ?? e);
    }
  })();
  const workletBytes = await page.evaluate(() => window.__measure.workletHeap()).catch(() => null);
  // What the origin keeps on disk: the browser's HTTP cache is not counted, IndexedDB is.
  const storage = await page.evaluate(async () => {
    const estimate = await navigator.storage?.estimate?.();
    return estimate ? { usage: estimate.usage, indexedDB: estimate.usageDetails?.indexedDB ?? null } : null;
  }).catch(() => null);
  return {
    wasmMemoryMb: wasmBytes && Math.round(wasmBytes / 1e6),
    workletWasmMemoryMb: workletBytes && Math.round(workletBytes / 1e6),
    userAgentSpecificMb: userAgent && Math.round(userAgent / 1e6),
    storageMb: storage && { usage: Math.round(storage.usage / 1e6), indexedDB: storage.indexedDB === null ? null : Math.round(storage.indexedDB / 1e6) },
    processes,
  };
}

// When the app asked for the sound font and had it, in page time, and the request if it went over
// the network. With the font in the app's IndexedDB copy there is no request.
async function soundFont() {
  return page.evaluate(() => {
    const entry = performance.getEntriesByType('resource').find((r) => r.name.endsWith('.sf3'));
    return {
      askedMs: window.__measure.soundFontAskedAt ?? null,
      loadedMs: window.__measure.soundFontAt ?? null,
      request: entry ? { start: Math.round(entry.startTime), end: Math.round(entry.responseEnd), transferred: entry.transferSize, decoded: entry.decodedBodySize, initiator: entry.initiatorType } : null,
    };
  });
}

report.memoryAfterOpen = await memory();
report.soundFontAfterOpen = await soundFont();

// The note-input keys, one at a time, each given time to finish before the next.
const KEYS = ['Control+Home', 'n', '5', 'c', 'd', 'e', 'f', 'g', 'a', 'Escape'];
report.keys = [];
if (noGesture) {
  // No click and no key: the page has had no user gesture. Wait long enough for the sound font to be
  // asked for and to arrive if the app asks for it on its own.
  await page.waitForTimeout(Number(args.wait ?? 20_000));
  report.soundFontWithoutGesture = await soundFont();
} else if (!args.mobile) {
  for (const key of KEYS) {
    const before = await pageNow();
    await page.keyboard.press(key);
    const keyAt = await page.evaluate((s) => window.__measure.keys.find((k) => k.at > s)?.at ?? null, before);
    const result = keyAt === null ? null : await settled(keyAt, 600, 60_000);
    report.keys.push({ key, firstDrawMs: result && Math.round(result.first), lastDrawMs: result && Math.round(result.last) });
    log(`[measure] ${key}: ${JSON.stringify(report.keys.at(-1))}`);
  }
  report.keyEventTiming = await page.evaluate(() => window.__measure.events.map((e) => Math.round(e.duration)));
  await page.screenshot({ path: join(outDir, '3-typed.png') });
  report.memoryAfterTyping = await memory();
} else {
  // A phone has no keys to type: one tap on the score is the gesture that starts audio and asks for
  // the sound font (item 6). Without it the wait below never ended.
  const { width, height } = page.viewportSize();
  await page.touchscreen.tap(width - 20, height / 2);
  await page.waitForTimeout(2000);
  await page.screenshot({ path: join(outDir, '3-tapped.png') });
}

// Waits for the app to have the sound font, then for the engine to take it in, and measures again.
if (!blockSound && !noGesture) {
  const waitStart = Date.now();
  while (Date.now() - waitStart < 30 * 60_000 && (await soundFont()).loadedMs === null) await page.waitForTimeout(500);
  await page.waitForTimeout(5000);
}
report.soundFont = await soundFont();
log(`[measure] sound font: ${JSON.stringify(report.soundFont)}`);
report.memoryAfterSound = await memory();
if (report.soundFont.request) report.downloadedWithSoundBytes = report.downloadedBytes + (report.resources.some((r) => r.name.endsWith('.sf3')) ? 0 : report.soundFont.request.transferred ?? 0);

writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await context.close();
await browser?.close();
if (profileDir) rmSync(profileDir, { recursive: true, force: true });
