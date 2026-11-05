// Opens the same score in both versions of the app, in a real browser, and saves what each one shows.
// Expects `npm run dev` on port 5173 and `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/check-versions.mjs <score.mscz> <outDir>
import { chromium } from '@playwright/test';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [score, outDir] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const report = {};

// The version with Verovio.
{
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:5173/');
  await page.locator('input[type=file]').first().setInputFiles(score);
  await page.locator('svg').first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: join(outDir, 'verovio.png') });
  report.verovio = { errors, svgCount: await page.locator('svg').count() };
  await page.close();
}

// The WebAssembly version, through the page's own file picker.
{
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const logFile = join(outDir, 'wasm-console.log');
  writeFileSync(logFile, '');
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => appendFileSync(logFile, `[${m.type()}] ${m.text()}\n`));
  const t = Date.now();
  await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
  await page.locator('#file:not([disabled])').waitFor({ timeout: 120_000 });
  const readyMs = Date.now() - t;
  await page.waitForTimeout(2000);
  await page.locator('#file').setInputFiles(score);
  await page.waitForTimeout(5000);
  await page.screenshot({ path: join(outDir, 'wasm-score.png') });
  const status = await page.locator('#status').textContent();

  await page.mouse.click(700, 500);
  await page.waitForTimeout(500);
  for (const key of ['n', '5', 'c', 'd']) {
    await page.keyboard.press(key);
    await page.waitForTimeout(400);
  }
  await page.waitForTimeout(1000);
  await page.screenshot({ path: join(outDir, 'wasm-typed.png') });
  const log = readFileSync(logFile, 'utf8');
  report.wasm = {
    errors,
    readyMs,
    status,
    title: await page.title(),
    fileOpened: log.includes('Try open project'),
    noteInputReached: log.includes('note-input-by-note-name') || log.includes('note-input'),
    noteTyped: log.includes('note-c'),
  };
  await page.close();
}

await browser.close();
writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
