// What a user on a slow network hears: the sound font (MS Basic.sf3, 51 MB) arrives some time after
// the app is ready. This holds the font back by --delay ms, opens a score, clicks (audio starts and
// the score's instruments get their tracks), plays before the font is there, waits for it, and plays
// again. Reports the level of each play. Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/probe-late-sound.mjs --out <dir> [--score <file>] [--delay <ms>] [--url <url>]
import { chromium } from '@playwright/test';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { installAudioTap, installRpcTrace } from './audio-taps.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, arg, i, all) => {
  if (!arg.startsWith('--')) return pairs;
  const next = all[i + 1];
  pairs.push([arg.slice(2), next && !next.startsWith('--') ? next : true]);
  return pairs;
}, []));
const outDir = args.out ?? '.cache/late-sound';
const score = args.score ?? 'tests/fixtures/rich-fixture.mscz';
const delay = Number(args.delay ?? 20_000);
const url = args.url ?? 'http://localhost:8091/';
mkdirSync(outDir, { recursive: true });
const logFile = join(outDir, 'console.log');
writeFileSync(logFile, '');
const t0 = Date.now();
const log = (s) => appendFileSync(logFile, `${((Date.now() - t0) / 1000).toFixed(2)}s ${s}\n`);

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
await installAudioTap(context);
await installRpcTrace(context);
await context.addInitScript(() => {
  window.__late = {};
  for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
    const original = console[level];
    console[level] = function (...rest) {
      const text = String(rest[0] ?? '');
      if ((text.includes('success download sf') || text.includes('sound font ready')) && window.__late.fontAt === undefined) window.__late.fontAt = performance.now();
      return original.apply(this, rest);
    };
  }
});

const page = await context.newPage();
const errors = [];
page.on('console', (m) => log(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => errors.push(e.message));

// The font is fetched from the server at once and handed to the page only after the delay, as a
// slow download would: the request is open for the whole time.
let fontRequestedAt = null;
await page.route((u) => u.pathname.endsWith('.sf3'), async (route) => {
  fontRequestedAt = Date.now();
  log('[probe] sound font requested');
  const response = await route.fetch();
  const body = await response.body();
  await new Promise((resolve) => setTimeout(resolve, delay));
  log('[probe] sound font handed over');
  await route.fulfill({ status: response.status(), headers: response.headers(), body });
});

async function play(name, ms = 4000) {
  await page.keyboard.press('Escape');
  const from = await page.evaluate(() => window.__audioProbe.samples.length);
  await page.keyboard.press('Space');
  await page.waitForTimeout(ms);
  await page.screenshot({ path: join(outDir, `${name.replace(/ /g, '-')}.png`) });
  await page.keyboard.press('Space');
  await page.waitForTimeout(500);
  const samples = await page.evaluate((f) => window.__audioProbe.samples.slice(f), from);
  const result = {
    name,
    fontArrived: await page.evaluate(() => window.__late.fontAt !== undefined),
    audioNodes: await page.evaluate(() => window.__audioProbe.nodes),
    samples: samples.length,
    maxPeak: Math.max(0, ...samples.map((s) => s.peak)),
    soundingShare: samples.length ? samples.filter((s) => s.peak > 0.001).length / samples.length : 0,
  };
  log(`[probe] ${JSON.stringify(result)}`);
  return result;
}

await page.goto(url, { waitUntil: 'commit' });
await page.locator('#open:not([disabled])').waitFor({ timeout: 300_000 });
await page.waitForTimeout(1000);
await page.locator('#file').setInputFiles(score);
await page.waitForFunction((name) => document.querySelector('#status').textContent === name, basename(score));
await page.waitForTimeout(2000);
await page.mouse.click(800, 600);
// No waiting for the audio node: since item 1e the app's audio starts only once the engine has the
// font, so the first play really comes before it. The level tap starts with the node, so a play
// before it has no samples.
await page.waitForTimeout(2000);

const report = { score: basename(score), delayMs: delay, plays: [] };
report.plays.push(await play('before the font'));
const waitStart = Date.now();
while (Date.now() - waitStart < delay + 120_000 && !(await page.evaluate(() => window.__late.fontAt !== undefined))) await page.waitForTimeout(500);
await page.waitForTimeout(3000);
report.plays.push(await play('after the font'));
report.fontRequested = fontRequestedAt !== null;
report.fontArrivedAtPageMs = await page.evaluate(() => window.__late.fontAt ?? null);
// The audio RPC between the app and the engine, in page time, to see when tracks were added.
writeFileSync(join(outDir, 'rpc.json'), JSON.stringify(await page.evaluate(() => window.__rpcTrace), null, 1));
report.pageErrors = errors;
await page.screenshot({ path: join(outDir, 'end.png') });
writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
