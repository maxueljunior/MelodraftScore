// Item 2f7d: View > Master palette… (Shift+F9), the palette module's widget dialog, non-modal. What the real app does
// (play-real.ps1 with -workspaces empty, docs/EVIDENCE.md, "View > Master palette"): Shift+F9 opens it, 878 px wide,
// centred on the window, with the focus; while it has the focus, Parts and Mixer are greyed out (the UI context is
// a dialog's); a click on the score leaves it in front of the window (Windows keeps an owned window above its owner),
// and the View menu then opens over it with "Master palette…" checked; Shift+F9 from the score closes it; Esc in it
// closes it; a cell clicked applies its element to the selection and gives the main window the focus back, the
// dialog staying in front. Its place is kept in MuseScore4.ini (WidgetStateStore, key MasterPalette) and used again
// next time. Then the iPad of item 6 (at the touch scale of item 2f4 the dialog is wider than the page): the dialog
// is kept inside the page. The flow that edits the score (keys/editor/masterpalette-web.txt) runs with
// web-session.mjs and is compared with compare.mjs. Keeps screenshots and results.json in <outDir>.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/masterpalette-check.mjs <outDir> [explore [device]]
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/masterpalette-check');
mkdirSync(outDir, { recursive: true });
const SCORE = resolve('tests/fixtures/editor/real-wizard.mscz');
const BASE = 'http://localhost:8091/';
const SETTINGS = 'kept-file:/home/web_user/.config/MuseScore/MuseScore4.ini';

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
  tablet: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  'tablet-land': { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

async function profile(deviceName) {
  const context = await browser.newContext({ ...DEVICES[deviceName], locale: 'en-US' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const cdp = await context.newCDPSession(page);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: points.map(([x, y], id) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 })),
  });
  const size = DEVICES[deviceName].viewport;
  let shots = 0;
  return {
    page, errors, name: deviceName, size,
    async open(score = SCORE) {
      // Item 4a raised the tablet's scale to 1.5; the iPad's places here were read at 1.4, which ?scale=1.4 keeps
      await page.goto(deviceName.startsWith('tablet') ? `${BASE}?scale=1.4` : BASE, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(1500);
      await page.locator('#file').setInputFiles(score);
      await page.waitForFunction((n) => document.querySelector('#status').textContent === n, basename(score), { timeout: 60_000 });
      await page.waitForTimeout(2500);
    },
    async click([x, y], wait = 700) {
      if (DEVICES[deviceName].hasTouch) {
        await touch('touchStart', [[x, y]]);
        await page.waitForTimeout(60);
        await touch('touchEnd', []);
      } else {
        await page.mouse.click(x, y);
      }
      await page.waitForTimeout(wait);
    },
    async key(k, wait = 900) {
      await page.keyboard.press(k);
      await page.waitForTimeout(wait);
    },
    async dispatch(code, wait = 1500) {
      await page.evaluate((c) => window.muapi.Module.ccall('dispatchAction', null, ['string'], [c]), code);
      await page.waitForTimeout(wait);
    },
    async shot(file) {
      const png = await page.screenshot({ path: join(outDir, `${deviceName}-${String(++shots).padStart(2, '0')}-${file}.png`), scale: 'css' });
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
    // Qt's windows on the page (each a .qt-decorated-window in the shadow root: the title bar and the window), shown
    // ones only, with their stacking order (the z-index Qt for WebAssembly sets from its window stack) and the text
    // of their title bar (.window-name)
    windows: () => page.evaluate(() => {
      const found = [];
      const walk = (root) => {
        for (const e of root.querySelectorAll('*')) {
          if (typeof e.className === 'string' && e.className.split(' ').includes('qt-decorated-window')
              && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden') {
            const r = e.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) found.push({
              x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
              z: Number(e.style.zIndex) || 0,
              title: e.querySelector('.window-name')?.textContent ?? '',
            });
          }
          if (e.shadowRoot) walk(e.shadowRoot);
        }
      };
      walk(document);
      return found;
    }),
    settings: () => page.evaluate((k) => localStorage.getItem(k) ?? '', SETTINGS),
    close: () => context.close(),
  };
}

const px = (img, x, y) => {
  const i = (Math.round(y) * img.width + Math.round(x)) * 4;
  return [img.data[i], img.data[i + 1], img.data[i + 2]];
};
// The pixels darker than the page's background in a box (text, check marks)
const dark = (img, [x1, y1, x2, y2]) => {
  let n = 0;
  for (let y = y1; y < y2; y++) for (let x = x1; x < x2; x++) if (px(img, x, y).reduce((t, v) => t + v, 0) / 3 < 110) n++;
  return n;
};

const palette = (wins) => wins.find((w) => w.title.includes('Master palette'));
const mainWindow = (wins) => wins.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a), wins[0]);
const describe = (w) => (w ? `${w.x},${w.y} ${w.w}x${w.h} z ${w.z}` : 'none');

if (process.argv[3] === 'explore') {
  const p = await profile(process.argv[4] ?? 'desktop');
  await p.open();
  await p.shot('start');
  await p.dispatch('masterpalette', 2500);
  await p.shot('open');
  console.log(JSON.stringify(await p.windows()));
  console.log(p.errors);
  await p.close();
  await browser.close();
  process.exit(0);
}

// The web's places in 1600×1000 (from the explore screenshots)
const POS = {
  view: [97, 55],
  viewMasterPalette: [192, 153],
  note1: [710, 387],
  emptyPage: [1400, 900], // the page, right of the dialog and below the music
  mixerText: [455, 76, 500, 95],
  markBox: [84, 143, 106, 163], // the check mark of View > Master palette…
  treeClefs: [380, 224],
  treeArticulations: [400, 324],
  accent: [714, 226],
};

try {
  // 1. The desktop, with the mouse and the real app's keys
  const a = await profile('desktop');
  await a.open();
  await a.click(POS.note1, 500);
  const before = await a.shot('start');
  await a.click(POS.view);
  const viewBefore = await a.shot('view');
  await a.key('Escape');
  await a.click(POS.note1, 500);

  await a.key('Shift+F9', 2500);
  const opened = await a.shot('shift-f9');
  let wins = await a.windows();
  let mp = palette(wins);
  check('Shift+F9 opens the Master palette (real r1 01)', Boolean(mp), describe(mp));
  check('its size is the real app\'s in CSS pixels: 878 wide plus the frame, centred on the window (real r1 01: 878 logical px, centred)',
    mp && Math.abs(mp.w - 880) <= 12 && Math.abs(mp.x + mp.w / 2 - 800) <= 40, describe(mp));
  check('it is the front window', mp && wins.every((w) => w === mp || w.z < mp.z), wins.map(describe).join('; '));
  const mixerBefore = dark(before, POS.mixerText);
  const mixerOpen = dark(opened, POS.mixerText);
  check('while it has the focus, Parts and Mixer are greyed out (real r1 01)', mixerBefore > 20 && mixerOpen < mixerBefore / 3, `Mixer's dark pixels ${mixerBefore} before, ${mixerOpen} with the dialog`);

  // A click on the score: the dialog stays in front (real r2 02)
  await a.click(POS.emptyPage, 900);
  const clicked = await a.shot('score-clicked');
  wins = await a.windows();
  mp = palette(wins);
  const main = mainWindow(wins);
  check('a click on the score leaves the dialog shown, in front of the window (real r2 02)', mp && main && mp.z > main.z, `dialog ${describe(mp)}, window ${describe(main)}`);
  check('and Parts and Mixer are enabled again (real r2 02)', dark(clicked, POS.mixerText) > mixerBefore / 2, `${dark(clicked, POS.mixerText)}`);

  // The View menu opens over it, with Master palette… checked (real r2 03)
  await a.click(POS.view);
  const viewOpen = await a.shot('view-checked');
  wins = await a.windows();
  mp = palette(wins);
  const menu = wins.filter((w) => w !== mp && w !== mainWindow(wins)).sort((p, q) => q.z - p.z)[0];
  check('the View menu opens over the dialog (real r2 03)', mp && menu && menu.z > mp.z, `menu ${describe(menu)}, dialog ${describe(mp)}`);
  const mark = dark(viewOpen, POS.markBox) - dark(viewBefore, POS.markBox);
  check('View > Master palette… is checked (real r2 03)', mark > 10, `${mark} more dark pixels at the check mark`);
  await a.key('Escape');

  // A cell applied: the element goes to the selection, the main window gets the focus, the dialog stays in front
  await a.click(POS.note1, 500);
  await a.click(POS.treeArticulations, 900);
  await a.click(POS.accent, 900);
  await a.shot('accent');
  wins = await a.windows();
  mp = palette(wins);
  check('a cell clicked (an accent): the dialog stays in front of the window (real r4 01)', mp && mp.z > mainWindow(wins).z, describe(mp));

  // Shift+F9 from the score closes it (real r2 04); the View menu without the check mark (real r2 06)
  await a.key('Shift+F9', 1500);
  wins = await a.windows();
  check('Shift+F9 from the score (the main window has the focus after a cell) closes it (real r2 04)', !palette(wins), wins.map(describe).join('; '));
  await a.click(POS.view);
  const viewClosed = await a.shot('view-unchecked');
  const markClosed = dark(viewClosed, POS.markBox) - dark(viewBefore, POS.markBox);
  check('View > Master palette… unchecked again (real r2 06)', markClosed <= 5, `${markClosed}`);
  // View > Master palette… opens it (the menu item)
  await a.click(POS.viewMasterPalette, 2500);
  wins = await a.windows();
  mp = palette(wins);
  check('View > Master palette… opens it', Boolean(mp), describe(mp));
  const place = mp;

  // Esc in the dialog closes it (real r1: alt+v, esc, the dialog closed)
  await a.click(POS.treeClefs, 800);
  await a.key('Escape', 1500);
  wins = await a.windows();
  check('Esc in the dialog closes it (real r1 03)', !palette(wins), wins.map(describe).join('; '));
  const settings = await a.settings();
  check('its place is kept in MuseScore4.ini, as the real app keeps it (MasterPalette=@ByteArray)', /MasterPalette=@ByteArray/.test(settings), settings.match(/MasterPalette=.{0,20}/)?.[0] ?? 'missing');

  // After a reload it opens at the same place
  await a.open();
  await a.key('Shift+F9', 2500);
  await a.shot('reloaded');
  wins = await a.windows();
  mp = palette(wins);
  check('reload: Shift+F9 opens it at the same place', mp && place && mp.x === place.x && mp.y === place.y && mp.w === place.w && mp.h === place.h,
    `${describe(mp)}, before ${describe(place)}`);
  check('desktop: no page error', a.errors.length === 0, a.errors.join('; '));
  await a.close();

  // 2. The iPad by touch, upright and on its side: the dialog stays inside the page, and in front after a tap
  for (const device of ['tablet', 'tablet-land']) {
    const t = await profile(device);
    await t.open();
    await t.dispatch('masterpalette', 2500);
    await t.shot('open');
    wins = await t.windows();
    mp = palette(wins);
    const { width, height } = t.size;
    // (Qt's window element has a 4 px resize border outside the window's frame)
    check(`${device}: the dialog opens inside the page, its title bar and close button in reach`,
      mp && mp.x >= -4 && mp.y >= 0 && mp.x + mp.w <= width + 4 && mp.y + mp.h <= height + 4, `${describe(mp)} in ${width}x${height}`);
    await t.click([Math.round(width / 2), height - 60], 1000);
    await t.shot('tap-score');
    wins = await t.windows();
    mp = palette(wins);
    check(`${device}: a tap on the score below it leaves it in front`, mp && mp.z > mainWindow(wins).z, describe(mp));
    check(`${device}: no page error`, t.errors.length === 0, t.errors.join('; '));
    await t.close();
  }
} finally {
  await browser.close();
  writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
  const failed = results.filter((r) => !r.ok).length;
  console.log(`${results.length - failed} of ${results.length} passed`);
  process.exitCode = failed ? 1 : 0;
}
