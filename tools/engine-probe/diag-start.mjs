// Opens the build in Chromium and writes the console to a file as it happens,
// so a hang or crash during startup still leaves evidence.
// Usage: node tools/engine-probe/diag-start.mjs <outDir> <url> [seconds]
import { chromium } from '@playwright/test';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';

const [out, url, seconds = '120'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const log = `${out}/console.log`;
writeFileSync(log, '');

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
const t0 = Date.now();
const write = (s) => appendFileSync(log, `${((Date.now() - t0) / 1000).toFixed(1)}s ${s}\n`);

page.on('console', (m) => write(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => write(`[pageerror] ${e.message}\n${e.stack}`));
page.on('requestfailed', (r) => write(`[reqfail] ${r.url()} ${r.failure()?.errorText}`));
page.on('response', (r) => { if (r.status() >= 400) write(`[http ${r.status()}] ${r.url()}`); });
page.on('crash', () => write('[crash]'));

await page.goto(url, { waitUntil: 'commit' });
for (let elapsed = 0; elapsed < Number(seconds); elapsed += 10) {
  await page.waitForTimeout(10_000);
  const state = await page
    .evaluate(() => ({ muapi: !!window.muapi, status: document.querySelector('#status')?.innerText, canvases: document.querySelectorAll('canvas').length }))
    .catch((e) => ({ err: String(e) }));
  write(`[state] ${JSON.stringify(state)}`);
  if (state.muapi) break;
}
await page.waitForTimeout(3000);
await page.screenshot({ path: `${out}/s.png` }).catch((e) => write(`screenshot failed: ${e}`));
await browser.close();
