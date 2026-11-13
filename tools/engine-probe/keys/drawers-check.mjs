// Item 2f3 (touch): the drawers and the bars that scroll, in real Chrome with the screens of item 6
// (iPhone 15 and iPad, with touch, as web-session.mjs emulates them) and a desktop window. Checks by the
// pixels of screenshots at known places, and keeps the screenshots in <outDir>:
//   - 1600×1000: the left frame docked, no drawer button, no scrim; the note input bar ends with Voice 1,
//     Voice 2 and Add before the cog, as the real app's (before, the web left those three out); the page's
//     bar on one line;
//   - a desktop window made narrow (900 px) closes the frame into the drawer, and made wide again gets the
//     same tabs back;
//   - iPhone in portrait: the score takes the width at the start; the drawer button opens the frame over
//     the score with the scrim; a tap on the score closes it and selects nothing; the button opens it again
//     with the same tabs and current tab; the note input bar, the top row and the status bar scroll
//     sideways with a finger; the page's bar is one line that scrolls; the mixer (F10) opens over the score
//     and a tap above it closes it;
//   - iPad in portrait (820 px): narrow too; iPad in landscape (1180 px): the frame docked, as on a desktop.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/drawers-check.mjs <outDir>
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/drawers-check');
mkdirSync(outDir, { recursive: true });
const SCORE = resolve('tests/fixtures/editor/real-keys.mscz');
// Since item 2f4 a touch screen draws the app larger (touchinput.js); the places below are for the desktop
// size, so the page is opened with ?scale=1. The larger size is checked by touch-check.mjs. Since item 2f5 a
// touch screen also has the touch bar under the score; it is left out here (touchbar-check.mjs checks it).
const BASE = 'http://localhost:8091/?scale=1&touchbar=0';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

const DEVICES = {
  desktop: { viewport: { width: 1600, height: 1000 } },
  phone: { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  tablet: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  'tablet-land': { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

// Places, in CSS pixels, the same on every screen (the app lays out from the top left)
const LAYOUT_TAB = [100, 158, 145, 176]; // "Layout" in the left frame's tab bar (empty with the frame closed)
const DRAWER_BUTTON = [50, 204]; // the drawer's button at the score's left edge (Palettes', the first, since item 7e)
const DRAWER_LAYOUT_BUTTON = [120, 204]; // item 7e: the Layout tab's button, after Palettes', with Layout current
const LEFT_TABS = [0, 150, 300, 190]; // the left frame's tab bar
const NOTE_INPUT_ROW = [0, 112, 0, 148]; // x2 is the screen's width
const TOP_ROW = [0, 72, 0, 100];

async function session(deviceName) {
  const context = await browser.newContext({ ...DEVICES[deviceName], locale: 'en-US' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const cdp = await context.newCDPSession(page);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: points.map(([x, y], id) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 })),
  });
  let size = DEVICES[deviceName].viewport;
  return {
    page, errors,
    async open() {
      await page.goto(BASE, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(1500);
      await page.locator('#file').setInputFiles(SCORE);
      await page.waitForFunction(() => document.querySelector('#status').textContent === 'real-keys.mscz', null, { timeout: 60_000 });
      await page.waitForTimeout(2500);
    },
    async tap([x, y], wait = 900) {
      await touch('touchStart', [[x, y]]);
      await page.waitForTimeout(60);
      await touch('touchEnd', []);
      await page.waitForTimeout(wait);
    },
    async swipe([x1, y1], [x2, y2], wait = 900) {
      await touch('touchStart', [[x1, y1]]);
      for (let i = 1; i <= 12; i++) {
        await touch('touchMove', [[x1 + ((x2 - x1) * i) / 12, y1 + ((y2 - y1) * i) / 12]]);
        await page.waitForTimeout(16);
      }
      await touch('touchEnd', []);
      await page.waitForTimeout(wait);
    },
    async key(k, wait = 2000) {
      await page.keyboard.press(k);
      await page.waitForTimeout(wait);
    },
    async resize(width, height, wait = 2500) {
      size = { width, height };
      await page.setViewportSize(size);
      await page.waitForTimeout(wait);
    },
    // A screenshot, kept, and its pixels (RGBA, CSS pixels) for the checks
    async shot(name) {
      const png = await page.screenshot({ path: join(outDir, `${deviceName}-${name}.png`), scale: 'css' });
      const data = await page.evaluate(async ({ src, width, height }) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = width;
        c.height = height;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        return Array.from(g.getImageData(0, 0, width, height).data);
      }, { src: `data:image/png;base64,${png.toString('base64')}`, ...size });
      return { width: size.width, height: size.height, data };
    },
    close: () => context.close(),
  };
}

const px = (img, x, y) => {
  const i = (Math.round(y) * img.width + Math.round(x)) * 4;
  return [img.data[i], img.data[i + 1], img.data[i + 2]];
};
const brightness = (img, x, y) => px(img, x, y).reduce((a, b) => a + b, 0) / 3;
const box = (img, [x1, y1, x2, y2]) => [x1, y1, x2 || img.width, y2];
function count(img, area, test) {
  const [x1, y1, x2, y2] = box(img, area);
  let n = 0;
  for (let y = y1; y < y2; y++) for (let x = x1; x < x2; x++) if (test(px(img, x, y))) n++;
  return n;
}
const dark = (img, area) => count(img, area, ([r, g, b]) => (r + g + b) / 3 < 110);
// The selection's blue and the mixer's "MS Basic" buttons
const blue = (img, area) => count(img, area, ([r, g, b]) => b > r + 50 && b > 150);
function same(a, b, area) {
  const [x1, y1, x2, y2] = box(a, area);
  for (let y = y1; y < y2; y++) {
    for (let x = x1; x < x2; x++) {
      const p = px(a, x, y);
      const q = px(b, x, y);
      if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) > 30) return false;
    }
  }
  return true;
}
const frameOpen = (img) => dark(img, LAYOUT_TAB) > 20;
const pageBar = (page) => page.evaluate(() => {
  const bar = document.querySelector('#bar');
  return { height: bar.offsetHeight, scrollWidth: bar.scrollWidth, clientWidth: bar.clientWidth, scrollLeft: bar.scrollLeft };
});

try {
  // 1. A desktop window, then narrow and wide again
  {
    const s = await session('desktop');
    await s.open();
    const start = await s.shot('01-start');
    check('desktop: the left frame is docked', frameOpen(start) && brightness(start, 1450, 600) > 150);
    // Voice 1, Voice 2 and Add sit between the flip button (about x 880) and the cog
    const voices = dark(start, [905, 115, 1015, 145]);
    check('desktop: the note input bar has Voice 1, Voice 2 and Add', voices > 80, `${voices} dark pixels`);
    const bar = await pageBar(s.page);
    check('desktop: the page bar is one line of 40 px that does not scroll', bar.height === 40 && bar.scrollWidth <= bar.clientWidth, JSON.stringify(bar));
    await s.resize(900, 1000);
    const narrow = await s.shot('02-narrow');
    check('desktop made narrow (900 px): the frame closes into the drawer', !frameOpen(narrow) && dark(narrow, [20, 196, 95, 212]) > 20);
    await s.resize(1600, 1000);
    const wide = await s.shot('03-wide-again');
    check('desktop made wide again: the same tabs, the same current tab', same(start, wide, LEFT_TABS));
    check('desktop: no page error', s.errors.length === 0, s.errors.join('; '));
    await s.close();
  }

  // 2. iPhone in portrait
  {
    const s = await session('phone');
    await s.open();
    const start = await s.shot('01-start');
    check('phone: the frame is closed at the start, the score takes the width', !frameOpen(start) && dark(start, [70, 360, 120, 400]) > 20);
    const bar = await pageBar(s.page);
    check('phone: the page bar is one line of 40 px, wider than the screen', bar.height === 40 && bar.scrollWidth > bar.clientWidth, JSON.stringify(bar));
    await s.tap(DRAWER_BUTTON);
    const opened = await s.shot('02-drawer-open');
    check('phone: the drawer button opens the frame over the score, with the scrim', frameOpen(opened) && brightness(opened, 350, 600) < brightness(start, 350, 600) - 25,
      `${brightness(start, 350, 600)} -> ${brightness(opened, 350, 600)}`);
    await s.tap([120, 166]); // the Layout tab
    const layout = await s.shot('03-layout-current');
    await s.tap([350, 500]); // the score, on an empty measure of the piano
    const closed = await s.shot('04-closed-by-tap');
    check('phone: a tap on the score closes the drawer', !frameOpen(closed) && Math.abs(brightness(closed, 350, 600) - brightness(start, 350, 600)) < 10);
    check('phone: that tap selected nothing', blue(closed, [100, 340, 393, 800]) === 0, `${blue(closed, [100, 340, 393, 800])} blue pixels`);
    // Since item 7e the drawer has a button for each of its tabs; Layout's, with the arrow, after Palettes'
    await s.tap(DRAWER_LAYOUT_BUTTON);
    const reopened = await s.shot('05-reopened');
    check('phone: the button opens the same tabs again, Layout current', same(layout, reopened, LEFT_TABS));
    await s.tap([350, 500]);
    const before = await s.shot('06-before-swipes');
    await s.swipe([350, 130], [30, 130]);
    const noteInput = await s.shot('07-note-input-scrolled');
    check('phone: the note input bar scrolls with a finger', !same(before, noteInput, NOTE_INPUT_ROW) && same(before, noteInput, TOP_ROW));
    await s.swipe([350, 85], [30, 85]);
    const topRow = await s.shot('08-top-row-scrolled');
    check('phone: the top row (Parts, Mixer, playback) scrolls with a finger', !same(noteInput, topRow, TOP_ROW));
    await s.swipe([350, 837], [30, 837]);
    const statusBar = await s.shot('09-status-bar-scrolled');
    check('phone: the status bar scrolls with a finger, to the zoom', !same(topRow, statusBar, [0, 826, 0, 850]) && dark(statusBar, [250, 826, 393, 850]) > 40);
    await s.swipe([300, 20], [20, 20], 500);
    const scrolled = await pageBar(s.page);
    check('phone: the page bar scrolls with a finger', scrolled.scrollLeft > 0, JSON.stringify(scrolled));
    await s.key('F10', 2500);
    const mixer = await s.shot('10-mixer');
    check('phone: the mixer opens over the score', blue(mixer, [100, 440, 393, 480]) > 500 && brightness(mixer, 350, 300) < brightness(start, 350, 300) - 25);
    await s.tap([200, 230]);
    const mixerClosed = await s.shot('11-mixer-closed');
    check('phone: a tap above the mixer closes it', blue(mixerClosed, [100, 440, 393, 480]) === 0 && Math.abs(brightness(mixerClosed, 350, 300) - brightness(start, 350, 300)) < 10);
    check('phone: no page error', s.errors.length === 0, s.errors.join('; '));
    await s.close();
  }

  // 3. iPad, in portrait (narrow) and in landscape (as a desktop)
  {
    const s = await session('tablet');
    await s.open();
    const start = await s.shot('01-start');
    check('iPad portrait (820 px): the frame is closed, the drawer button is there', !frameOpen(start) && dark(start, [20, 196, 95, 212]) > 20);
    await s.close();
    const t = await session('tablet-land');
    await t.open();
    const land = await t.shot('01-start');
    check('iPad landscape (1180 px): the frame is docked', frameOpen(land) && dark(land, [20, 196, 90, 212]) < 20);
    check('iPad: no page error', s.errors.length === 0 && t.errors.length === 0, [...s.errors, ...t.errors].join('; '));
    await t.close();
  }
} finally {
  await browser.close();
  writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
  const failed = results.filter((r) => !r.ok).length;
  console.log(`${results.length - failed} of ${results.length} passed`);
  process.exitCode = failed ? 1 : 0;
}
