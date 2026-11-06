// Keeps one page of the WebAssembly version open in real Chrome and runs steps sent to it, so that a
// long flow can be explored a few steps at a time without loading the app again (item 5).
// Steps go in <dir>/cmd.txt, one batch at a time; the session runs them, writes <dir>/done.txt with the
// batch number, and writes screenshots to <dir>. The same steps as probe-playback.mjs:
//   key:<key>  type:<text>  click:<x>,<y>  dblclick:<x>,<y>  rclick:<x>,<y>  sclick:<x>,<y> (Shift+click)  move:<x>,<y>
//   drag:<x1>,<y1>:<x2>,<y2>  wait:<ms>  shot:<name>  open:<file>  save:<name>  eval:<js>  quit
// With no save picker, Ctrl+S ends in a download, which save: keeps as <name>.mscz.
// Expects `npm run dev:wasm` on port 8091.
// With <steps file>, runs the steps in it once (one per line) and ends: a scripted run of the same steps.
// Usage: node tools/engine-probe/keys/web-session.mjs <dir> [steps file]
import { chromium } from '@playwright/test';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const dir = resolve(process.argv[2] ?? '.cache/web-session');
const stepsFile = process.argv[3] && resolve(process.argv[3]);
mkdirSync(dir, { recursive: true });
const cmdFile = join(dir, 'cmd.txt');
const doneFile = join(dir, 'done.txt');
const logFile = join(dir, 'console.log');
writeFileSync(logFile, '');
writeFileSync(doneFile, 'starting');

const browser = await chromium.launch({
  channel: 'chrome',
  headless: process.env.HEADED !== '1',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8091' });
await context.addInitScript(() => {
  delete window.showSaveFilePicker;
  window.showSaveFilePicker = undefined;
});
const page = await context.newPage();
page.on('console', (m) => appendFileSync(logFile, `[${m.type()}] ${m.text()}\n`));
page.on('pageerror', (e) => appendFileSync(logFile, `[pageerror] ${e.message}\n`));
await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
await page.waitForTimeout(1500);
writeFileSync(doneFile, '0');

let batch = 0;
let last = '';
for (;;) {
  await page.waitForTimeout(250);
  const source = stepsFile && batch === 0 ? stepsFile : cmdFile;
  if (stepsFile && batch > 0) break;
  if (!existsSync(source)) continue;
  const text = readFileSync(source, 'utf8');
  if (text === last || !text.trim()) continue;
  last = text;
  batch++;
  const results = [];
  let quit = false;
  for (const step of text.split('\n').map((s) => s.trim()).filter((s) => s && !s.startsWith('#'))) {
    const [kind, ...rest] = step.split(':');
    const arg = rest.join(':');
    try {
      if (kind === 'key') await page.keyboard.press(arg);
      else if (kind === 'type') await page.keyboard.type(arg, { delay: 40 });
      else if (kind === 'click') await page.mouse.click(...arg.split(',').map(Number));
      else if (kind === 'dblclick') await page.mouse.dblclick(...arg.split(',').map(Number));
      else if (kind === 'rclick') await page.mouse.click(...arg.split(',').map(Number), { button: 'right' });
      else if (kind === 'sclick') {
        await page.keyboard.down('Shift');
        await page.mouse.click(...arg.split(',').map(Number));
        await page.keyboard.up('Shift');
      }
      else if (kind === 'move') await page.mouse.move(...arg.split(',').map(Number), { steps: 5 });
      else if (kind === 'drag') {
        const [a, b] = arg.split(':').map((p) => p.split(',').map(Number));
        await page.mouse.move(...a);
        await page.mouse.down();
        await page.mouse.move(...b, { steps: 12 });
        await page.mouse.up();
      } else if (kind === 'wait') await page.waitForTimeout(Number(arg));
      else if (kind === 'shot') await page.screenshot({ path: join(dir, `${arg}.png`) });
      else if (kind === 'open') {
        await page.locator('#file').setInputFiles(arg);
        await page.waitForFunction((n) => document.querySelector('#status').textContent === n, basename(arg), { timeout: 60_000 });
        await page.waitForTimeout(2500);
      } else if (kind === 'save') {
        const dl = page.waitForEvent('download', { timeout: 15_000 }).catch(() => null);
        await page.keyboard.press('Control+s');
        const d = await dl;
        if (d) copyFileSync(await d.path(), join(dir, `${arg}.mscz`));
        results.push({ step, saved: Boolean(d) });
        continue;
      } else if (kind === 'eval') {
        results.push({ step, value: await page.evaluate(arg) });
        continue;
      } else if (kind === 'quit') quit = true;
      else throw new Error(`unknown step ${step}`);
      if (!['wait', 'shot', 'eval'].includes(kind)) await page.waitForTimeout(250);
      results.push({ step });
    } catch (e) {
      results.push({ step, error: e.message });
    }
  }
  results.push({ status: await page.locator('#status').textContent().catch(() => null) });
  writeFileSync(join(dir, 'result.json'), JSON.stringify(results, null, 1));
  writeFileSync(doneFile, String(batch));
  if (quit) break;
}
await browser.close();
