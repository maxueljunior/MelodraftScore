// Item 2e3 (found in item 4c): the status bar on a narrow screen while the sound has not loaded. The sound's
// loading bar takes the room of the selection's description, which was then drawn in full over Workspace and
// Concert pitch (a text given no width is not elided). Here the sound font is held back, so the loading bar
// stays, on the iPad upright and on the Android tablet upright (Chrome's touch emulation), and the part of the
// status bar where Workspace and Concert pitch are must look the same with nothing selected and with the
// whole score selected (a long description). On a desktop-wide window the description must still be shown.
// Keeps the screenshots and results.json in <outDir>. Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/statusbar-loading-check.mjs <outDir>
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/statusbar-loading');
mkdirSync(outDir, { recursive: true });
const SCORE = resolve('tests/fixtures/editor/real-keys.mscz');
const BASE = process.env.BASE ?? 'http://localhost:8091/';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

// The status bar is the last 45 px of a touch screen at 1.5 (30 at a desktop's 1). `from` is where the loading
// bar and its separator end: to the right of it are Workspace, Concert pitch and what follows.
const DEVICES = {
  ipad: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, bar: 45, from: 300 },
  tab: { viewport: { width: 640, height: 1024 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true, bar: 45, from: 300 },
  desktop: { viewport: { width: 1600, height: 1000 }, bar: 30, from: 200 },
};

async function pixels(page, file, { width, height }) {
  const png = await page.screenshot({ path: join(outDir, file), scale: 'css' });
  return page.evaluate(async ({ src, w, h }) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    return Array.from(g.getImageData(0, 0, w, h).data);
  }, { src: `data:image/png;base64,${png.toString('base64')}`, w: width, h: height });
}

function differs(a, b, width, [x1, y1, x2, y2]) {
  let n = 0;
  for (let y = y1; y < y2; y++) {
    for (let x = x1; x < x2; x++) {
      const i = (y * width + x) * 4;
      if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) n++;
    }
  }
  return n;
}

try {
  for (const [name, device] of Object.entries(DEVICES)) {
    const { bar, from, ...screen } = device;
    const context = await browser.newContext({ ...screen, locale: 'en-US' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // The sound font never arrives during this run: the loading bar stays in the status bar
    let asked = 0;
    await page.route(/\.sf3(\?|$)/, async (route) => {
      asked++;
      await new Promise((done) => setTimeout(done, 120_000));
      await route.abort().catch(() => {});
    });
    await page.goto(`${BASE}?touchbar=0`, { waitUntil: 'commit' });
    await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
    await page.waitForTimeout(1500);
    await page.locator('#file').setInputFiles(SCORE);
    await page.waitForFunction(() => document.querySelector('#status').textContent === 'real-keys.mscz', null, { timeout: 60_000 });
    await page.waitForTimeout(2500);
    // A key starts the sound (and so the loading bar); Esc changes nothing in the score
    await page.keyboard.press('Escape');
    await page.waitForTimeout(2500);
    const { width, height } = screen.viewport;
    const none = await pixels(page, `${name}-1-nothing-selected.png`, screen.viewport);
    await page.keyboard.press('Control+a');
    await page.waitForTimeout(1500);
    const all = await pixels(page, `${name}-2-all-selected.png`, screen.viewport);
    const right = differs(none, all, width, [from, height - bar + 2, width, height - 2]);
    const left = differs(none, all, width, [0, height - bar + 2, from, height - 2]);
    if (name === 'desktop') {
      check('desktop: the selection\'s description is shown in the status bar, as before', asked > 0 && left + right > 200 && errors.length === 0, `${left + right} pixels changed in the bar; font asked ${asked} times; ${errors.join('; ')}`);
    } else {
      check(`${name} upright, sound still loading: the selection's description is not drawn over Workspace and Concert pitch`,
        asked > 0 && right === 0 && errors.length === 0, `${right} pixels changed to the right of the loading bar, ${left} at its place; font asked ${asked} times; ${errors.join('; ')}`);
    }
    await context.close();
  }
} finally {
  await browser.close();
  writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
  const failed = results.filter((r) => !r.ok).length;
  console.log(`${results.length - failed} of ${results.length} passed`);
  process.exitCode = failed ? 1 : 0;
}
