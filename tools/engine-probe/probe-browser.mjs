// Loads the WebAssembly build of MuseScore in Chromium, opens a score and types into it.
// Everything is written as it happens, so a crash still leaves evidence.
// Usage: node tools/engine-probe/probe-browser.mjs <url> <score.mscz> <outDir>
import { chromium } from '@playwright/test';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [url, scorePath, outDir] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const logFile = join(outDir, 'console.log');
writeFileSync(logFile, '');

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });

const t0 = Date.now();
const write = (s) => appendFileSync(logFile, `${((Date.now() - t0) / 1000).toFixed(1)}s ${s}\n`);
page.on('console', (m) => write(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => write(`[pageerror] ${e.message}\n${e.stack}`));
page.on('crash', () => write('[crash]'));

const report = {};
const shot = (name) => page.screenshot({ path: join(outDir, name) });
const seen = (needle) => readFileSync(logFile, 'utf8').includes(needle);
async function until(needle, ms) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    if (seen(needle)) return Date.now() - start;
    await page.waitForTimeout(100);
  }
  return null;
}

await page.goto(url, { waitUntil: 'commit' });
await page.waitForFunction(() => window.muapi !== undefined, null, { timeout: 120_000 });
report.appReadyMs = Date.now() - t0;
await page.waitForTimeout(2000);
await shot('1-started.png');

const score = [...readFileSync(scorePath)];
write('[probe] loading score');
const t1 = Date.now();
await page.evaluate((data) => window.muapi.loadScoreData(new Uint8Array(data), 'score.mscz'), score);
report.loadCallMs = Date.now() - t1;
await page.waitForTimeout(8000);
await shot('2-score.png');

// Real input through the canvas: enter note input, type notes, leave.
await page.mouse.click(900, 500);
await page.waitForTimeout(500);
await shot('3-clicked.png');
for (const k of ['n', '5', 'c', 'd', 'e', 'f', 'Escape']) {
  await page.keyboard.press(k);
  await page.waitForTimeout(400);
}
await page.waitForTimeout(1500);
await shot('4-after-typing.png');

// Undo everything typed, to confirm the commands reached the score.
for (let i = 0; i < 4; i++) {
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(300);
}
await page.waitForTimeout(1000);
await shot('5-after-undo.png');

report.jsHeapMb = await page.evaluate(() => Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6));
report.wasmHeapMb = await page.evaluate(() => Math.round((window.muapi?.Module?.HEAPU8?.length ?? 0) / 1e6));
writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
void until;
