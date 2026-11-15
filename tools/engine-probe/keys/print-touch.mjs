// Lote C of docs/TABLET.md: File > Print on a touch tablet, by print.mjs's method (headed Chrome, --kiosk-printing, "Save as PDF" in the
// profile): a tap on File, a screenshot of the menu, then a tap on Print… (y from the screenshot, PRINT_Y in CSS px)
// or, without PRINT_Y, the action. Usage: DEVICE=tab [PRINT_Y=562] node tools/engine-probe/keys/print-touch.mjs <outDir> <score.mscz>
import { chromium } from '@playwright/test';
import { appendFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
const [outArg, scoreArg] = process.argv.slice(2);
const outDir = resolve(outArg); const printed = join(outDir, 'printed'); const profile = join(outDir, 'profile');
rmSync(outDir, { recursive: true, force: true });
mkdirSync(printed, { recursive: true }); mkdirSync(join(profile, 'Default'), { recursive: true });
writeFileSync(join(profile, 'Default', 'Preferences'), JSON.stringify({
  printing: { print_preview_sticky_settings: { appState: JSON.stringify({ version: 2, recentDestinations: [{ id: 'Save as PDF', origin: 'local', account: '' }], selectedDestinationId: 'Save as PDF' }) } },
  savefile: { default_directory: printed }, download: { default_directory: printed, prompt_for_download: false },
}));
const DEVICES = { tablet: [820, 1180, 2], 'tablet-land': [1180, 820, 2], tab: [640, 1024, 2.5], 'tab-land': [1024, 640, 2.5] };
const [w, h, dpr] = DEVICES[process.env.DEVICE];
const context = await chromium.launchPersistentContext(profile, {
  channel: 'chrome', headless: false, viewport: { width: w, height: h }, deviceScaleFactor: dpr, isMobile: true, hasTouch: true,
  acceptDownloads: true, args: ['--kiosk-printing'],
});
await context.addInitScript(() => {
  const fileHandle = async (name) => (await navigator.storage.getDirectory()).getFileHandle(name, { create: true });
  window.__writeFile = async (name, bytes) => { const wr = await (await fileHandle(name)).createWritable(); await wr.write(new Uint8Array(bytes)); await wr.close(); };
  window.showOpenFilePicker = async () => [await fileHandle(window.__nextOpen)];
});
const page = await context.newPage();
const logFile = join(outDir, 'console.log'); writeFileSync(logFile, '');
let crashed = false;
page.on('console', (m) => appendFileSync(logFile, `[${m.type()}] ${m.text()}\n`));
page.on('pageerror', (e) => appendFileSync(logFile, `[pageerror] ${e.message}\n`));
page.on('crash', () => { crashed = true; appendFileSync(logFile, '[crash]\n'); });
await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
await page.waitForFunction(() => window.muapi && window.muapi.Module && window.muapi.Module.ccall, null, { timeout: 180000 });
await page.waitForTimeout(6000);
const name = basename(scoreArg);
await page.evaluate(([n, bytes]) => window.__writeFile(n, bytes), [name, [...readFileSync(resolve(scoreArg))]]);
await page.evaluate((n) => { window.__nextOpen = n; }, name);
await page.evaluate(() => window.muapi.Module.ccall('dispatchAction', null, ['string'], ['file-open']));
await page.waitForTimeout(6000);
await page.evaluate(() => {
  window.__prints = [];
  const M = window.muapi.Module; const p = M.printScorePdf;
  M.printScorePdf = (d, n, c) => { window.__prints.push({ n, c, len: d.length }); return p(d, n, c); };
});
await page.screenshot({ path: join(outDir, '1-score.png') });
await page.touchscreen.tap(25, 22);
await page.waitForTimeout(1200);
await page.screenshot({ path: join(outDir, '2-menu.png') });
if (process.env.PRINT_Y) await page.touchscreen.tap(80, Number(process.env.PRINT_Y));
else { await page.touchscreen.tap(w - 10, h / 2); await page.waitForTimeout(500); await page.evaluate(() => window.muapi.Module.ccall('dispatchAction', null, ['string'], ['print'])); }
let file = null;
for (let t = 0; t < 30000 && !file; t += 500) { await new Promise((r) => setTimeout(r, 500)); file = readdirSync(printed).find((f) => f.endsWith('.pdf')) ?? null; }
const prints = crashed ? null : await page.evaluate(() => window.__prints).catch(() => null);
console.log(JSON.stringify({ device: process.env.DEVICE, crashed, prints, printedFile: file }));
if (!crashed) await page.screenshot({ path: join(outDir, '3-after.png') }).catch(() => {});
await context.close();
