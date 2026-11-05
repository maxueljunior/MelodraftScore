// Phone emulation in Chrome: does a tap reach the app? Opens a score, taps a palette and the score,
// and keeps a screenshot after each tap. This is emulation on a computer, not a real phone: the
// on-screen keyboard, the phone's memory limits and Safari are not covered.
// Also reports whether the page counts as a secure context, which matters when a phone opens it at
// this computer's network address over plain http.
// Usage: node tools/engine-probe/probe-touch.mjs <url> <score> <outDir>
import { chromium } from '@playwright/test';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const [url = 'http://localhost:8091/', score = 'tests/fixtures/rich-fixture.mscz', outDir = '.cache/load/touch'] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const logFile = join(outDir, 'console.log');
writeFileSync(logFile, '');

const browser = await chromium.launch({
  channel: 'chrome',
  // http://phone.test:<port>/ reaches this computer's server the way a phone on the network would
  // see it: plain http at an address that is not localhost, so not a secure context.
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader',
    '--host-resolver-rules=MAP phone.test 127.0.0.1'],
});
const context = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true });
const page = await context.newPage();
page.on('console', (m) => appendFileSync(logFile, `[${m.type()}] ${m.text()}\n`));
page.on('pageerror', (e) => appendFileSync(logFile, `[pageerror] ${e.message}\n`));

const report = { url };
await page.goto(url, { waitUntil: 'commit' });
report.secureContext = await page.evaluate(() => window.isSecureContext);
report.crossOriginIsolated = await page.evaluate(() => window.crossOriginIsolated);
report.saveFilePicker = await page.evaluate(() => typeof window.showSaveFilePicker === 'function');
report.clipboardApi = await page.evaluate(() => Boolean(navigator.clipboard));

await page.locator('#open:not([disabled])').waitFor({ timeout: 10 * 60_000 });
await page.waitForTimeout(2000);
await page.locator('#file').setInputFiles(score);
await page.waitForFunction((name) => document.querySelector('#status').textContent === name, basename(score));
await page.waitForTimeout(3000);
await page.screenshot({ path: join(outDir, '1-score.png') });

// Positions in CSS pixels, read from 1-score.png at this viewport.
const TAPS = [
  { name: '2-tap-add-palettes', x: 40, y: 206 },
  { name: '3-tap-outside-the-popup', x: 330, y: 655 },
  { name: '4-tap-clefs-palette', x: 55, y: 246 },
  { name: '5-tap-staff', x: 395, y: 790 },
];
for (const tap of TAPS) {
  await page.touchscreen.tap(tap.x, tap.y);
  await page.waitForTimeout(2000);
  await page.screenshot({ path: join(outDir, `${tap.name}.png`) });
}
report.log = 'console.log';
writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
