// Item 4d: the browser loses the app's graphics, in desktop Chrome (the tablet's side of this is `android-check.mjs
// gpu`). Chrome's GPU process is ended through DevTools (Browser.crashGpuProcess), with a score open: every WebGL
// context of the page is lost at once. Once: the app must draw again by itself (glcontexts.js). Again, until Chrome
// gives the page no context back: the page's bar must say so and offer to save the score, and the save must give
// the score (a download here: the save picker is taken away, as in touch-check.mjs).
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/graphics-lost-check.mjs <outDir> [score]
import { chromium } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/graphics-lost');
const score = process.argv[3] ?? 'tests/fixtures/editor/real-keys.mscz';
mkdirSync(outDir, { recursive: true });

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${typeof detail === 'string' ? detail : JSON.stringify(detail)})` : ''}`);
};

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, locale: 'en-US', acceptDownloads: true });
await context.addInitScript(() => {
  delete window.showSaveFilePicker;
  window.showSaveFilePicker = undefined;
});
const page = await context.newPage();
const log = [];
const errors = [];
page.on('console', (m) => log.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));
const count = (text) => log.join('\n').split(text).length - 1;
const crash = async () => {
  const cdp = await browser.newBrowserCDPSession();
  // Chrome may close the DevTools answer with the process: the crash is what matters
  await cdp.send('Browser.crashGpuProcess').catch(() => {});
  await cdp.detach().catch(() => {});
};
const shot = async (name) => {
  const png = await page.screenshot({ path: join(outDir, `${name}.png`) });
  return PNG.sync.read(png);
};
// The part of the pixels under the page's bar that differ between two screenshots
const differing = (a, b) => {
  let n = 0;
  for (let y = 50; y < a.height; y++) for (let x = 0; x < a.width; x++) {
    const i = (y * a.width + x) * 4;
    if (Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]) > 40) n++;
  }
  return n / (a.width * (a.height - 50));
};

try {
  await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
  await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
  await page.waitForTimeout(1500);
  await page.locator('#file').setInputFiles(score);
  await page.waitForFunction((name) => document.querySelector('#status').textContent === name, basename(score), { timeout: 60_000 });
  await page.waitForTimeout(4000);
  // A click into the score, so that the app has the focus as in use (and the sound has started)
  await page.mouse.click(1400, 700);
  await page.waitForTimeout(8000);
  const before = await shot('g0-score');

  // 1. The GPU process ends once
  await crash();
  await page.waitForTimeout(7000);
  const after = await shot('g1-after-one-crash');
  const lost = count('[js] WebGL context lost: asked back');
  check('every WebGL context is lost, asked back and restored', lost >= 1 && count('[js] WebGL context restored') === lost, `${lost} lost, ${count('[js] WebGL context restored')} restored`);
  check('Qt sees the lost device and makes its graphics again', log.join('\n').includes('Graphics device lost, cleaning up scenegraph') && count('[js] WebGL context: the window draws again') >= 1);
  check('the app is drawn again as it was, by itself (no click or key since the crash)', differing(before, after) < 0.02, `${Math.round(differing(before, after) * 1000) / 10}% of the pixels differ`);
  check('no page error', errors.length === 0, errors.join('; '));
  // The app still works: the File menu opens (a new window of Qt's) and Esc closes it
  const windows = () => page.evaluate(() => {
    let n = 0;
    const walk = (root) => {
      for (const e of root.querySelectorAll('*')) {
        if (typeof e.className === 'string' && e.className.split(' ').includes('qt-window') && e.offsetParent !== null) n++;
        if (e.shadowRoot) walk(e.shadowRoot);
      }
    };
    walk(document);
    return n;
  });
  await page.mouse.click(27, 55);
  await page.waitForTimeout(1200);
  const withMenu = await windows();
  await shot('g2-menu');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
  check('a click opens the File menu, and Esc closes it', withMenu === 2 && (await windows()) === 1, `${withMenu} windows with the menu`);

  // 2. Again, until Chrome gives the page no context back
  let gone = false;
  let crashes = 1;
  for (; crashes < 8 && !gone; crashes++) {
    await crash();
    await page.waitForTimeout(8000);
    gone = await page.evaluate(() => document.querySelector('#bar').classList.contains('graphics-gone'));
  }
  await shot('g3-gone');
  if (!gone) {
    check('repeated crashes: Chrome went on giving the contexts back, and the app went on drawing', differing(before, await shot('g3-still-drawn')) < 0.02 && errors.length === 0,
      `${crashes} crashes, ${count('[js] WebGL context restored')} contexts restored`);
  } else {
    const shown = await page.evaluate(() => [...document.querySelectorAll('#bar > *')].filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim()));
    check('after repeated crashes Chrome gives no context back, and the bar says so and offers to save and to load again',
      shown.join('|') === 'Notavia|The browser stopped drawing the app.|Save the score|Load the page again', { crashes, shown });
    const download = page.waitForEvent('download', { timeout: 30_000 }).catch(() => null);
    await page.locator('#rescue-save').click();
    const file = await download;
    let notes = '';
    if (file) {
      const path = join(outDir, 'saved.mscz');
      await file.saveAs(path);
      notes = Object.entries(unzipSync(readFileSync(path))).filter(([f]) => f.endsWith('.mscx')).map(([, b]) => strFromU8(b)).join('\n');
    }
    const original = Object.entries(unzipSync(readFileSync(score))).filter(([f]) => f.endsWith('.mscx')).map(([, b]) => strFromU8(b)).join('\n');
    const pitches = (text) => [...text.matchAll(/<pitch>(\d+)<\/pitch>/g)].map((m) => m[1]).join();
    check('Save the score saves it (the app runs on without its graphics), with the notes of the one opened', Boolean(file) && pitches(notes) === pitches(original) && pitches(original).length > 0,
      file ? `${file.suggestedFilename()}, ${pitches(notes).split(',').length} notes` : 'no download');
  }
  check('no page error to the end', errors.length === 0, errors.join('; '));
} catch (e) {
  check('the check ran to its end', false, e.stack);
} finally {
  writeFileSync(join(outDir, 'console.log'), log.join('\n'));
  writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
  await browser.close().catch(() => {});
}
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} passed`);
process.exitCode = failed ? 1 : 0;
