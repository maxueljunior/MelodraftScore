// Measures the WebAssembly version as an outside user would see it: real Chrome, a cold cache,
// a throttled network and a slowed-down processor. Reports the time to download, start and open a
// score, the memory used, and how long each note-input key takes to show on screen.
// Expects the server running (npm run dev:wasm, or COMPRESS=gzip for a compressed host).
//
// Usage: node tools/engine-probe/measure-load.mjs --out <dir> [--score <file>] [--network fast4g|slow4g|none]
//        [--cpu <rate>] [--url <url>] [--mobile] [--label <name>]
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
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
const label = args.label ?? `${network}-cpu${cpu}${args.mobile ? '-mobile' : ''}`;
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

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const context = await browser.newContext(args.mobile
  ? { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true }
  : { viewport: { width: 1600, height: 1000 } });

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

const page = await context.newPage();
page.on('console', (m) => log(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => log(`[pageerror] ${e.message}`));
page.on('crash', () => log('[crash]'));

const cdp = await context.newCDPSession(page);
await cdp.send('Network.enable');
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
if (NETWORKS[network]) {
  await cdp.send('Network.emulateNetworkConditions', { offline: false, ...NETWORKS[network] });
}
if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });

const report = { label, url, score: basename(score), network, networkConditions: NETWORKS[network] ?? null, cpu, mobile: Boolean(args.mobile) };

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
  .map((r) => ({ name: r.name.split('/').pop(), start: Math.round(r.startTime), end: Math.round(r.responseEnd), transferred: r.transferSize, encoded: r.encodedBodySize, decoded: r.decodedBodySize }))
  .filter((r) => r.end - r.start > 50 || r.encoded > 100_000));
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
  return { wasmMemoryMb: wasmBytes && Math.round(wasmBytes / 1e6), userAgentSpecificMb: userAgent && Math.round(userAgent / 1e6), processes };
}

report.memoryAfterOpen = await memory();

// The note-input keys, one at a time, each given time to finish before the next.
const KEYS = ['Control+Home', 'n', '5', 'c', 'd', 'e', 'f', 'g', 'a', 'Escape'];
report.keys = [];
if (!args.mobile) {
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
}

writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
