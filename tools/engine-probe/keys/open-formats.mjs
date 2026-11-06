// Opens every file of a folder in the WebAssembly version, in real Chrome, and keeps what Ctrl+S saves.
// An import has no place on the computer yet, so Ctrl+S asks for one; with the save picker removed,
// that ends in a download, as in a browser without file handles. Compare with the real app's
// conversion of the same files (real-open-formats.ps1) using compare.mjs.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/open-formats.mjs <fixturesDir> <outDir> [file name]
import { chromium } from '@playwright/test';
import { appendFileSync, copyFileSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [fixtures, outDir, only] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const files = readdirSync(fixtures).filter((f) => !only || f === only);

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
await context.addInitScript(() => {
  delete window.showSaveFilePicker;
  window.showSaveFilePicker = undefined;
});

const report = [];
for (const file of files) {
  const name = file.replace(/\.[^.]+$/, '');
  const page = await context.newPage();
  const logFile = join(outDir, `${name}.console.log`);
  writeFileSync(logFile, '');
  const errors = [];
  page.on('console', (m) => appendFileSync(logFile, `[${m.type()}] ${m.text()}\n`));
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
  await page.locator('#open:not([disabled])').waitFor({ timeout: 120_000 });
  await page.waitForTimeout(1000);
  await page.locator('#file').setInputFiles(resolve(fixtures, file));
  await page.waitForFunction((n) => document.querySelector('#status').textContent === n, file);
  await page.waitForTimeout(4000);
  await page.screenshot({ path: join(outDir, `${name}.png`) });

  const downloadPromise = page.waitForEvent('download', { timeout: 15_000 }).catch(() => null);
  await page.keyboard.press('Control+s');
  const download = await downloadPromise;
  const entry = { file, errors, saved: false, status: await page.locator('#status').textContent() };
  if (download) {
    copyFileSync(await download.path(), join(outDir, `${name}.mscz`));
    entry.saved = true;
    entry.suggested = download.suggestedFilename();
  } else {
    await page.screenshot({ path: join(outDir, `${name}.not-saved.png`) });
  }
  report.push(entry);
  console.log(JSON.stringify(entry));
  await page.close();
}

await browser.close();
writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
