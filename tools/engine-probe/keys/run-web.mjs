// Types scenarios.json into the WebAssembly version, in a real browser, and keeps what Ctrl+S saves.
// Each scenario starts from a fresh page. With no save picker in the page, Ctrl+S ends in a download.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/run-web.mjs <base.mscz> <outDir> [scenario name]
import { chromium } from '@playwright/test';
import { appendFileSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [base, outDir, only] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });

const scenarios = JSON.parse(readFileSync(fileURLToPath(new URL('./scenarios.json', import.meta.url)), 'utf8'))
  .filter((s) => !only || s.name === only);

const KEY_NAMES = { ctrl: 'Control', shift: 'Shift', alt: 'Alt', esc: 'Escape', delete: 'Delete', left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', home: 'Home', end: 'End', enter: 'Enter' };
const toPlaywright = (token) => token.split('+').map((part) => KEY_NAMES[part] ?? part).join('+');

// Real Chrome, not Playwright's headless shell. Qt picks its clipboard path from window.chrome, and
// the shell has none, so Ctrl+V never reaches the app there. Copying uses the system clipboard.
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8091' });
await context.addInitScript(() => {
  delete window.showSaveFilePicker;
  window.showSaveFilePicker = undefined;
});

const report = [];
for (const scenario of scenarios) {
  const page = await context.newPage();
  const logFile = join(outDir, `${scenario.name}.console.log`);
  writeFileSync(logFile, '');
  const errors = [];
  page.on('console', (m) => appendFileSync(logFile, `[${m.type()}] ${m.text()}\n`));
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
  await page.locator('#open:not([disabled])').waitFor({ timeout: 120_000 });
  await page.waitForTimeout(1000);
  await page.locator('#file').setInputFiles(base);
  await page.waitForFunction((name) => document.querySelector('#status').textContent === name, basename(base));
  await page.waitForTimeout(3000);

  for (const token of scenario.keys.split(' ').filter(Boolean)) {
    await page.keyboard.press(toPlaywright(token));
    await page.waitForTimeout(300);
  }
  await page.screenshot({ path: join(outDir, `${scenario.name}.png`) });

  const downloadPromise = page.waitForEvent('download', { timeout: 15_000 }).catch(() => null);
  await page.keyboard.press('Control+s');
  const download = await downloadPromise;
  const entry = { name: scenario.name, errors, saved: false, status: await page.locator('#status').textContent() };
  if (download) {
    const path = await download.path();
    copyFileSync(path, join(outDir, `${scenario.name}.mscz`));
    entry.saved = true;
    entry.suggested = download.suggestedFilename();
  }
  report.push(entry);
  console.log(JSON.stringify(entry));
  await page.close();
}

await browser.close();
writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
