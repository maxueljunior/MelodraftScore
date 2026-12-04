// Presses the steps of a scenario file (as tests/fixtures/note-input/slurs.json, item L9e of docs/LEVE.md) one after
// another into the prototype (the whole MuseScore Studio 4.7.6 in WebAssembly, with Qt), on one score, in a real
// browser, and keeps what Ctrl+S saves: the score the light version's tools/leve/check-note-input.mjs compares its own
// with. As tools/engine-probe/keys/run-web.mjs (which takes its own scenarios), by the keyboard only: `bar:N` is Esc,
// Esc, Ctrl+Home and Ctrl+Right N-1 times. Expects `npm run dev:wasm` on port 8091.
//   node tools/leve/run-prototype-keys.mjs <scenarios.json> <base.mscz> <out.mscz>
import { chromium } from '@playwright/test';
import { copyFileSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';

const [scenarioFile, base, out] = process.argv.slice(2);
const steps = JSON.parse(readFileSync(scenarioFile, 'utf8'));

const KEY_NAMES = { ctrl: 'Control', shift: 'Shift', alt: 'Alt', esc: 'Escape', delete: 'Delete', left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', home: 'Home', end: 'End' };
const toPlaywright = (token) => token.split('+').map((part) => KEY_NAMES[part] ?? part).join('+');

// Real Chrome, as run-web.mjs
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
await context.addInitScript(() => {
  delete window.showSaveFilePicker;
  window.showSaveFilePicker = undefined;
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
await page.waitForTimeout(1000);
await page.locator('#file').setInputFiles(base);
await page.waitForFunction((name) => document.querySelector('#status').textContent === name, basename(base));
await page.waitForTimeout(3000);

const press = async (token) => {
  await page.keyboard.press(toPlaywright(token));
  await page.waitForTimeout(300);
};
for (const step of steps) {
  for (const token of step.keys.split(' ').filter(Boolean)) {
    if (token.startsWith('bar:')) {
      await press('esc');
      await press('esc');
      await press('ctrl+home');
      for (let k = 1; k < Number(token.slice(4)); k += 1) await press('ctrl+right');
    } else {
      await press(token);
    }
  }
  console.log(step.name);
}
await page.screenshot({ path: `${out}.png` });
const downloadPromise = page.waitForEvent('download', { timeout: 30_000 }).catch(() => null);
await page.keyboard.press('Control+s');
const download = await downloadPromise;
if (download) {
  copyFileSync(await download.path(), out);
  console.log(`saved ${out}`);
} else {
  console.log('nothing saved');
}
if (errors.length) console.log(`page errors: ${errors.join(' | ')}`);
await browser.close();
process.exit(download ? 0 : 1);
