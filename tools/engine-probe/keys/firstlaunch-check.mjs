// Item 7d of docs/PARIDADE.md: "Getting started", the dialog the desktop app shows at its first start
// (FirstLaunchSetupDialog, while [application] hasCompletedFirstLaunchSetup is not true in MuseScore4.ini), at the web's
// first visit. Against the real app (play-real.ps1 with -ini '[application]','hasCompletedFirstLaunchSetup=false'):
// the dialog over the score's page, empty; the theme page (Follow system theme, Light and Dark, the accent colors,
// Enable high contrast, Next); Dark applied at once; Next to the last page with Home > Learn behind the dialog; Back;
// Finish leaves Home > Learn and writes hasCompletedFirstLaunchSetup=true; the close button closes it early and writes
// the same (the real app first asks about MuseHub: Visit MuseHub, Keep going, Cancel; not on the web, see
// view/firstlaunchsetupmodel.cpp). In real Chrome, a persistent profile per case, the next visit a reload:
//   desktop  1600×1000 with a mouse: the pages, Dark, Back, Finish, the kept MuseScore4.ini, and no dialog at the next visit
//   close    the close button on the first page: closed, nothing asked, the setting written, the score's page left
//   auto     a browser driven by a script, without "?firstlaunch=1": no dialog and nothing written (the other scripts)
//   ipad     the iPad upright (touch, the touch scale 1.5): the dialog inside the page and as wide as the room it has (the
//            web's change: not narrowed by item 4a with Next half out of sight), Next and Finish by taps
// The YouTube thumbnails of Learn are stopped, and counted: they are asked for only while Learn is shown.
// Keeps screenshots and results.json in <outDir>. Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/firstlaunch-check.mjs <outDir> [case ...]
import { chromium } from '@playwright/test';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/firstlaunch-check');
const ALL = ['desktop', 'close', 'auto', 'ipad'];
const cases = process.argv.length > 3 ? process.argv.slice(3) : ALL;
mkdirSync(outDir, { recursive: true });
const BASE = process.env.BASE ?? 'http://localhost:8091/';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const DEVICES = {
  desktop: { viewport: { width: 1600, height: 1000 } },
  ipad: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

// Places inside the dialog, from the real app's (at 125 %: the window 770 px wide, Next 143 px from its right edge and
// 44 from its bottom, Back 142 from its left, Dark 427 from its left and 209 from its bottom), in the app's logical px
const NEXT = { fromRight: 114, fromBottom: 35 };
const BACK = { fromLeft: 114, fromBottom: 35 };
const DARK = { fromLeft: 342, fromBottom: 167 };

async function open(name, device, query) {
  const profile = join(outDir, name, 'profile');
  rmSync(profile, { recursive: true, force: true });
  mkdirSync(join(outDir, name), { recursive: true });
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chrome',
    headless: process.env.HEADED !== '1',
    ...DEVICES[device],
    locale: 'en-US',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
  });
  const thumbnails = [];
  await context.route('https://i.ytimg.com/**', (route) => {
    thumbnails.push(route.request().url());
    return route.abort();
  });
  const page = context.pages()[0] ?? await context.newPage();
  const errors = [];
  const log = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => log.push(m.text()));
  const scale = device === 'ipad' ? 1.5 : 1;
  const t = {
    page, errors, log, thumbnails, scale,
    async load() {
      log.length = 0;
      await page.goto(`${BASE}${query}`, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(6000);
    },
    keptIni: () => page.evaluate(() => Object.keys(localStorage)
      .filter((k) => k.endsWith('MuseScore4.ini')).map((k) => localStorage.getItem(k)).join('')),
    // Qt's windows in the page, with their titles (each a .qt-decorated-window, the title in .window-name)
    windows: () => page.evaluate(() => {
      const found = [];
      const walk = (root) => {
        for (const e of root.querySelectorAll('*')) {
          if (typeof e.className === 'string' && e.className.split(' ').includes('qt-decorated-window') && e.offsetParent !== null) {
            const r = e.getBoundingClientRect();
            const close = [...e.querySelectorAll('.title-bar .image-button')].filter((b) => b.offsetParent !== null).pop();
            const c = close?.getBoundingClientRect();
            found.push({
              title: e.querySelector('.window-name')?.textContent ?? '',
              rect: [r.x, r.y, r.width, r.height].map(Math.round),
              close: c ? [Math.round(c.x + c.width / 2), Math.round(c.y + c.height / 2)] : null,
            });
          }
          if (e.shadowRoot) walk(e.shadowRoot);
        }
      };
      walk(document);
      return found;
    }),
    async dialog() {
      return (await t.windows()).find((w) => w.title === 'Getting started') ?? null;
    },
    // A place in the dialog, from its edges
    async at({ fromLeft, fromRight, fromBottom }) {
      const d = await t.dialog();
      const [x, y, w, h] = d.rect;
      return [fromLeft !== undefined ? x + fromLeft * scale : x + w - fromRight * scale, y + h - fromBottom * scale];
    },
    async press([x, y], wait = 1500) {
      if (device === 'ipad') await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
      await page.waitForTimeout(wait);
    },
    shot: (file) => page.screenshot({ path: join(outDir, name, `${file}.png`), scale: 'css' }),
    // The mean of a region of the page, as RGB
    async mean([x, y, w, h]) {
      const png = await page.screenshot({ clip: { x, y, width: w, height: h }, scale: 'css' });
      return page.evaluate(async (src) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        const sum = [0, 0, 0];
        for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += d[i + k];
        return sum.map((s) => Math.round(s / (d.length / 4)));
      }, `data:image/png;base64,${png.toString('base64')}`);
    },
    close: async () => {
      writeFileSync(join(outDir, name, 'console.log'), log.join('\n'));
      await context.close();
    },
  };
  return t;
}

const opened = (t) => t.log.some((l) => l.includes('[first launch] Getting started'));
const completed = (ini) => /\[application\][^[]*hasCompletedFirstLaunchSetup=true/.test(ini);
const brightness = ([r, g, b]) => (r + g + b) / 3;

try {
  if (cases.includes('desktop')) {
    const t = await open('desktop', 'desktop', '?firstlaunch=1');
    await t.load();
    const d = await t.dialog();
    await t.shot('01-themes');
    check('desktop: "Getting started" opens at the first visit', opened(t) && d, JSON.stringify(await t.windows()));
    check('desktop: the dialog is the desktop\'s size (576×384 and margins of 20, with the title bar)',
      d && d.rect[2] >= 610 && d.rect[2] <= 626 && d.rect[3] >= 424 && d.rect[3] <= 460, JSON.stringify(d?.rect));
    // The real app's (maximized, at 125 %) is 20 logical px right of the screen's middle: its window from 600 to 1370 of 1920
    check('desktop: where the real app puts it, 20 px right of the middle', d && Math.abs(d.rect[0] + d.rect[2] / 2 - 820) <= 4, JSON.stringify(d?.rect));
    const behind = await t.mean([1300, 400, 200, 200]);
    check('desktop: the score\'s page, empty, behind the first page (its light background, no Learn thumbnails)',
      brightness(behind) > 150 && t.thumbnails.length === 0, `${behind}, ${t.thumbnails.length} thumbnails`);

    await t.press(await t.at(DARK));
    await t.shot('02-dark');
    const dark = await t.mean([1300, 400, 200, 200]);
    check('desktop: Dark is applied at once', brightness(dark) < 80, `${dark}`);

    await t.press(await t.at(NEXT), 3000);
    await t.shot('03-tutorials');
    check('desktop: Next shows the last page, with Home > Learn behind (its YouTube thumbnails asked for)',
      t.thumbnails.length > 0 && Boolean(await t.dialog()), `${t.thumbnails.length} thumbnails`);
    await t.press(await t.at(BACK), 2000);
    await t.shot('04-back');
    const backBehind = await t.mean([1300, 400, 200, 200]);
    check('desktop: Back shows the theme page again, with the score\'s page behind it', Boolean(await t.dialog()) && brightness(backBehind) < 80, `${backBehind}`);
    await t.press(await t.at(NEXT), 2500);
    const beforeFinish = await t.keptIni();
    check('desktop: nothing is written before Finish', !/hasCompletedFirstLaunchSetup/.test(beforeFinish), JSON.stringify(beforeFinish));
    await t.press(await t.at(NEXT), 2500);
    await t.shot('05-finished');
    const ini = await t.keptIni();
    check('desktop: Finish closes the dialog and leaves Home > Learn', !(await t.dialog()) && t.log.some((l) => l.includes('[first launch] finished')),
      JSON.stringify(await t.windows()));
    check('desktop: Finish writes [application] hasCompletedFirstLaunchSetup=true, as the real app', completed(ini), JSON.stringify(ini));
    check('desktop: the theme chosen is kept ([ui] application\\currentThemeCode=dark)', /currentThemeCode=dark/.test(ini), JSON.stringify(ini));

    await t.load();
    await t.shot('06-next-visit');
    check('desktop: no dialog at the next visit', !opened(t) && !(await t.dialog()), JSON.stringify(await t.windows()));
    check('desktop: no page error', t.errors.length === 0, t.errors.join('; '));
    await t.close();
  }

  if (cases.includes('close')) {
    const t = await open('close', 'desktop', '?firstlaunch=1');
    await t.load();
    const d = await t.dialog();
    check('close: the dialog is open', Boolean(d) && Boolean(d.close), JSON.stringify(d));
    await t.press(d.close, 2500);
    await t.shot('01-closed');
    const windows = await t.windows();
    const ini = await t.keptIni();
    check('close: the close button closes it, with no question (the web has no MuseHub)',
      windows.length === 1 && t.log.some((l) => l.includes('[first launch] closed early')), JSON.stringify(windows));
    check('close: the setting is written, as by the real app\'s Cancel', completed(ini), JSON.stringify(ini));
    const behind = await t.mean([1300, 400, 200, 200]);
    check('close: the score\'s page is left, empty, as in the real app', brightness(behind) > 150 && t.thumbnails.length === 0, `${behind}`);
    await t.load();
    check('close: no dialog at the next visit', !opened(t) && !(await t.dialog()));
    check('close: no page error', t.errors.length === 0, t.errors.join('; '));
    await t.close();
  }

  if (cases.includes('auto')) {
    const t = await open('auto', 'desktop', '');
    await t.load();
    const ini = await t.keptIni();
    check('auto: a browser driven by a script has no dialog', !opened(t) && !(await t.dialog()), JSON.stringify(await t.windows()));
    check('auto: and nothing is written', !/hasCompletedFirstLaunchSetup/.test(ini), JSON.stringify(ini));
    await t.close();
  }

  if (cases.includes('ipad')) {
    const t = await open('ipad', 'ipad', '?firstlaunch=1');
    await t.load();
    const d = await t.dialog();
    await t.shot('01-themes');
    check('ipad: "Getting started" opens', opened(t) && Boolean(d), JSON.stringify(await t.windows()));
    check('ipad: the dialog is inside the page (820×1180)', d && d.rect[0] >= 0 && d.rect[1] >= 0 && d.rect[0] + d.rect[2] <= 820 && d.rect[1] + d.rect[3] <= 1180,
      JSON.stringify(d?.rect));
    // Item 4a narrows a dialog wider than the room DialogView leaves (the page less 20 logical px on each side, 760 CSS
    // px here) and moves its content sideways under a finger, with a scroll bar over the buttons; this one fits instead
    check('ipad: the dialog fits the room, not narrowed (its content is not moved sideways)', d && d.rect[2] <= 760, JSON.stringify(d?.rect));
    await t.press(await t.at(NEXT), 3000);
    await t.shot('02-tutorials');
    check('ipad: a tap on Next shows the last page, with Learn behind', t.thumbnails.length > 0 && Boolean(await t.dialog()), `${t.thumbnails.length} thumbnails`);
    await t.press(await t.at(NEXT), 2500);
    await t.shot('03-finished');
    check('ipad: a tap on Finish closes it and writes the setting', !(await t.dialog()) && completed(await t.keptIni()));
    check('ipad: no page error', t.errors.length === 0, t.errors.join('; '));
    await t.close();
  }
} finally {
  writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
  const failed = results.filter((r) => !r.ok).length;
  console.log(`${results.length - failed} of ${results.length} passed`);
  process.exitCode = failed ? 1 : 0;
}
