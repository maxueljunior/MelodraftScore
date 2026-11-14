// Item 2i1 of docs/PARIDADE.md: the Home page (Scores), against the real app (keys/home-real.ps1).
//
// On the web, in real Chrome at 1600×1000, one persistent browser profile per case (a reload is the next visit, with the
// same storage). For the cases with recent files, a first visit opens testHello.mxl, real-lyrics.mscz and triumph.mscz
// (in that order, so triumph is the most recent, as in the real app's list) with the page's picker, closing each
// (File > Close, which shows the Home page), and the next visit starts on the Home page with them:
//   start    a first visit, Start empty: the Home page with "New score" only (the real app: home-real.ps1 start)
//   views    the grid with the three thumbnails (each compared with the real app's, scaled to the same size), the menu of
//            a recent score (Open and Remove from recent files list: no "Show in File Manager" since item 7g), the list view (kept in the settings, as the real app keeps it), the grid, a search ("lyr")
//   remove   "Remove from recent files list": the list kept for Open recent loses the file (as the real app's)
//   open     a click on a recent score opens it (the Score tab, the score's page), File > Close shows the Home page again
//   buttons  "New" opens the New score dialog (Cancel: the Home page stays), "Open other…" the browser's picker; the Score
//            tab shows the score's page with no score, and the Home tab the Home page again
//   modes    Start with new score: the New score dialog over the Home page (as the real app); Continue last session with
//            the recent files: the score's page with triumph.mscz
//   tablet   the iPad upright (touch): the Home page with the menu as icons only (the window is narrower than its minimum
//            width plus 184, as on the desktop), and a tap on a recent score opens it
// Chrome's showOpenFilePicker is stood in for by one that answers with a file of the page's private file system (OPFS),
// which IndexedDB keeps as it keeps a handle to a file of the computer.
// Usage: node tools/engine-probe/keys/home-check.mjs <outDir> [real screenshots dir | - | explore] [case ...]
// Expects `npm run dev:wasm` on port 8091.
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/home-check');
const arg3 = process.argv[3];
const explore = arg3 === 'explore';
const realDir = arg3 && arg3 !== '-' && !explore ? resolve(arg3) : null;
const ALL = ['start', 'views', 'remove', 'open', 'buttons', 'modes', 'tablet'];
const cases = process.argv.length > 4 ? process.argv.slice(4) : ALL;
mkdirSync(outDir, { recursive: true });
const FILES = ['tests/fixtures/open-formats/testHello.mxl', 'tests/fixtures/editor/real-lyrics.mscz', 'tests/fixtures/canvas/triumph.mscz'].map((f) => resolve(f));
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const INI_KEY = 'kept-file:/home/web_user/.config/MuseScore/MuseScore4.ini';
const RECENT_KEY = 'kept-file:/files/data/recent_files.json';
const READY_TEXT = 'Ready. Open a score, or drop one here.';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

// Places on the web, 1600×1000 (from the screenshots of explore). The Scores page: the cards of the grid (172×224, one
// every 232 px), the first one "New score"; a card's menu button 8 px in from its top right corner; the grid and list
// buttons; the search field; "New" and "Open other…" at the bottom right. The main toolbar: Home and Score.
const DESKTOP = JSON.parse(process.env.HOME_PLACES ?? 'null') ?? {
  card0: [307, 304],          // top left of the "New score" card
  cardStep: 232,
  cardSize: [172, 224],
  gridButton: [1505, 256],
  listButton: [1539, 256],
  search: [1443, 174],
  newButton: [1343, 950],
  openOther: [1487, 950],
  homeTab: [48, 86],
  scoreTab: [112, 86],
  newScoreCancel: [941, 808],
  restoreNo: [887, 589],
  menuOpen: [711, 352],       // the menu of the first recent score: Open and Remove from recent files list (since item 7g;
  menuRemove: [781, 417],     // before, Show in File Manager at 759,384 and Remove at 781,417)
};
// The iPad upright (820×1180, the touch scale 1.5): one column of cards, the menu as icons only
const TABLET = { newButton: [435, 1105], restoreNo: [541, 716], card1: [313, 990] };
let P = DESKTOP;
// The real app (maximized, 125 %): the first card at 393,344, one every 290 px (232 × 1.25), 215×280
const R = { card0: [393, 344], cardStep: 290, cardSize: [215, 280] };

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const decoder = await (await browser.newContext()).newPage();

// A card's thumbnail, scaled to 43×56 and to gray, from a screenshot (both apps: the real one at 125 %)
async function cardGray(png, [x, y], [w, h]) {
  return decoder.evaluate(async ({ src, x, y, w, h }) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 43;
    c.height = 56;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, x, y, w, h, 0, 0, 43, 56);
    const d = g.getImageData(0, 0, 43, 56).data;
    const out = [];
    for (let i = 0; i < d.length; i += 4) out.push(Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]));
    return out;
  }, { src: `data:image/png;base64,${png.toString('base64')}`, x, y, w, h });
}
// Pixels of a rectangle of a screenshot, as [r, g, b] each
async function region(png, [x, y, w, h]) {
  return decoder.evaluate(async ({ src, x, y, w, h }) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const d = g.getImageData(x, y, w, h).data;
    const out = [];
    for (let i = 0; i < d.length; i += 4) out.push([d[i], d[i + 1], d[i + 2]]);
    return out;
  }, { src: `data:image/png;base64,${png.toString('base64')}`, x, y, w, h });
}
const meanDiff = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
const dark = (px) => px.filter(([r, g, b]) => r + g + b < 300).length;

async function open(name, { device = null } = {}) {
  const profile = join(outDir, name, 'profile');
  rmSync(profile, { recursive: true, force: true });
  mkdirSync(join(outDir, name), { recursive: true });
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chrome',
    headless: process.env.HEADED !== '1',
    // The iPad of keys/tablet-check.mjs (10th generation, upright), with Chrome's touch emulation
    ...(device ? { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1600, height: 1000 } }),
    locale: 'en-US',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
  });
  await context.addInitScript(() => {
    window.parityPickerCalls = [];
    window.showOpenFilePicker = async (options) => {
      window.parityPickerCalls.push(JSON.parse(JSON.stringify(options)));
      const name = window.parityNextPick;
      if (!name) throw new DOMException('The user aborted a request.', 'AbortError');
      const root = await navigator.storage.getDirectory();
      return [await root.getFileHandle(name)];
    };
  });
  const page = context.pages()[0] ?? await context.newPage();
  const errors = [];
  const log = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => log.push(m.text()));
  const dir = join(outDir, name);
  const t = {
    page, errors, log, context, dir,
    async load() {
      log.length = 0;
      await page.goto(BASE, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(5000);
      // An imported file left open at the end of a visit leaves an autosave, and the next visit asks whether to
      // restore it ("The previous session quit unexpectedly", over the Home page, as the real app's Recovery): No
      const restoring = log.some((l) => l.includes('[js] autosave left by an earlier visit:') && !l.endsWith(': none'));
      for (let i = 0; restoring && i < 30 && !(await t.windows()).includes('Notavia'); ++i) await page.waitForTimeout(500);
      if ((await t.windows()).includes('Notavia')) {
        await t.shot('00-restore-question');
        if (device) {
          await page.touchscreen.tap(...P.restoreNo);
          await page.waitForTimeout(1500);
        } else {
          await t.click(P.restoreNo, 1500);
        }
      }
    },
    // The files in the page's private file system, where the stood-in picker takes them from
    async putFiles() {
      for (const file of FILES) {
        const b64 = readFileSync(file).toString('base64');
        await page.evaluate(async ({ data, name }) => {
          const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
          const root = await navigator.storage.getDirectory();
          const fh = await root.getFileHandle(name, { create: true });
          const w = await fh.createWritable();
          await w.write(bytes);
          await w.close();
        }, { data: b64, name: basename(file) });
      }
    },
    // Earlier visits: each file opened by the page's Open button, one visit each (an imported file can't be closed
    // without the question about saving it), so that Open recent has the three, the last opened first
    async openAndCloseAll() {
      await page.goto(`${BASE}THIRD-PARTY-NOTICES.txt`, { waitUntil: 'load' });
      await t.putFiles();
      for (const file of FILES) {
        const name = basename(file);
        await t.load();
        await page.evaluate((n) => { window.parityNextPick = n; }, name);
        await page.locator('#open').click();
        try {
          await page.waitForFunction((n) => document.querySelector('#status').textContent === n, name, { timeout: 60_000 });
        } catch (e) {
          await t.shot(`00-not-opened-${name}`);
          throw new Error(`${name} did not open: ${JSON.stringify(await t.state())} ${errors.join(' | ')}`);
        }
        await page.waitForTimeout(3000);
      }
      await page.evaluate(() => { window.parityNextPick = null; });
    },
    action: (code) => page.evaluate((c) => window.muapi.Module.ccall('dispatchAction', null, ['string'], [c]), code),
    // Item 7g: the texts of the app's popups and dialogs shown (a menu's items), top to bottom, each with its place in
    // the app's logical px (_parityDumpTargets with the texts, src/web/appshell/internal/webtouchtargets.cpp)
    async popupTexts() {
      const before = log.length;
      await page.evaluate(() => window.muapi.Module.ccall('parityDumpTargets', null, ['number'], [1]));
      await page.waitForTimeout(300);
      const line = log.slice(before).find((l) => l.includes('parity targets: '));
      if (!line) return [];
      const json = line.slice(line.indexOf('parity targets: ') + 16);
      const data = JSON.parse(json.slice(0, json.lastIndexOf('}') + 1));
      return data.windows.filter((w) => !w.main).flatMap((w) => w.items.filter((i) => (i.kind === 'text' || i.type === 'StyledTextLabel') && i.label))
        .sort((a, b) => a.rect[1] - b.rect[1]).map((i) => ({ label: i.label, x: i.rect[0] + i.rect[2] / 2, y: i.rect[1] + i.rect[3] / 2 }));
    },
    // Written while the app is not running (a plain page of the same site), so that the app can't write over it
    async setIni(lines) {
      await page.goto(`${BASE}THIRD-PARTY-NOTICES.txt`, { waitUntil: 'load' });
      await page.evaluate(({ key, lines }) => {
        const text = localStorage.getItem(key) ?? '';
        localStorage.setItem(key, `${text}\n${lines.join('\n')}\n`);
      }, { key: INI_KEY, lines });
    },
    async shot(shot) {
      const file = join(dir, `${shot}.png`);
      await page.screenshot({ path: file, scale: 'css' });
      return readFileSync(file);
    },
    async click([x, y], wait = 700) {
      await page.mouse.click(x, y);
      await page.waitForTimeout(wait);
    },
    async move([x, y], wait = 700) {
      await page.mouse.move(x, y);
      await page.waitForTimeout(wait);
    },
    state: () => page.evaluate(() => ({
      status: document.querySelector('#status').textContent,
      title: document.title,
    })),
    windows: () => page.evaluate(() => {
      const found = [];
      const walk = (root) => {
        for (const e of root.querySelectorAll('*')) {
          if (typeof e.className === 'string' && e.className.split(' ').includes('qt-decorated-window')
              && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden') {
            const r = e.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) found.push(e.querySelector('.window-name')?.textContent ?? '');
          }
          if (e.shadowRoot) walk(e.shadowRoot);
        }
      };
      walk(document);
      return found;
    }),
    keptIni: () => page.evaluate((key) => localStorage.getItem(key) ?? '', INI_KEY),
    keptRecent: () => page.evaluate((key) => {
      try {
        return JSON.parse(localStorage.getItem(key) ?? '[]');
      } catch (e) {
        return null;
      }
    }, RECENT_KEY),
    close: () => context.close(),
  };
  return t;
}

const cardAt = (base, step, i) => [base.card0[0] + i * step, base.card0[1]];
const realShot = (c, f) => (realDir && existsSync(join(realDir, c, f)) ? readFileSync(join(realDir, c, f)) : null);
const nameOf = (p) => String(p).slice(String(p).lastIndexOf('/') + 1);

// Whether the Home page shows: the "New" button, the only accent-colored (blue) button there, at the bottom right
async function homeShown(png) {
  const px = await region(png, [P.newButton[0] - 40, P.newButton[1] - 8, 80, 16]);
  return px.filter(([r, g, b]) => b > 200 && b - r > 40).length > px.length / 2;
}

for (const name of cases) {
  console.log(`--- ${name}`);
  const device = name === 'tablet' ? 'ipad' : null;
  P = device ? { ...DESKTOP, ...TABLET } : DESKTOP;
  const t = await open(name, { device });

  if (name === 'start') {
    await t.load();
    const png = await t.shot('01-start');
    check('start: the app starts on the Home page (Start empty)', await homeShown(png));
    check('start: no recent file, the page shows nothing open', (await t.state()).status === READY_TEXT);
    const real = realShot('start', '01-start.png');
    if (real) {
      const web = await cardGray(png, P.card0, P.cardSize);
      const ref = await cardGray(real, R.card0, R.cardSize);
      const d = meanDiff(web, ref);
      check('start: the "New score" card looks as the real app\'s', d < 12, `mean gray difference ${d.toFixed(1)}`);
    }
    check('start: no error in the page', !t.errors.length, t.errors.join(' | '));
    await t.close();
    continue;
  }

  await t.openAndCloseAll();
  const recent = await t.keptRecent();
  check(`${name}: Open recent has the three files, the last opened first`,
    JSON.stringify((recent ?? []).map(nameOf)) === JSON.stringify(['triumph.mscz', 'real-lyrics.mscz', 'testHello.mxl']), JSON.stringify((recent ?? []).map(nameOf)));

  if (name === 'modes') {
    await t.setIni(['[application]', 'startup\\modeStart=2']);
    await t.load();
    await t.page.waitForTimeout(2000);
    const png = await t.shot('01-new');
    check('modes: Start with new score: the New score dialog', (await t.windows()).some((w) => /New score/i.test(w)), JSON.stringify(await t.windows()));
    await t.click(P.newScoreCancel, 1500);
    check('modes: Start with new score: the Home page under it', await homeShown(await t.shot('02-new-cancelled')));
    void png;
    await t.setIni(['[application]', 'startup\\modeStart=1']);
    await t.load();
    await t.page.waitForTimeout(3000);
    const s = await t.state();
    check('modes: Continue last session: triumph.mscz opens on the score\'s page', s.title === 'triumph - Notavia' && !(await homeShown(await t.shot('03-continue'))), JSON.stringify(s));
    check('modes: no error in the page', !t.errors.length, t.errors.join(' | '));
    await t.close();
    continue;
  }

  // The next visit: the Home page with the recent files
  await t.load();
  const grid = await t.shot('01-grid');
  check(`${name}: the next visit starts on the Home page`, await homeShown(grid));

  if (name === 'views') {
    const real = realShot('views', '01-grid.png');
    const labels = ['New score', 'triumph.mscz', 'real-lyrics.mscz', 'testHello.mxl'];
    for (let i = 0; i < 4; ++i) {
      const web = await cardGray(grid, cardAt(P, P.cardStep, i), P.cardSize);
      // cells darker than the white of an empty card (thin staff lines turn light gray once scaled down)
      const inked = web.filter((v) => v < 230).length;
      if (i === 1 || i === 2) check(`views: ${labels[i]}: a thumbnail of the score`, inked > 40, `${inked} dark cells of 2408`);
      if (real) {
        const ref = await cardGray(real, cardAt(R, R.cardStep, i), R.cardSize);
        const d = meanDiff(web, ref);
        check(`views: ${labels[i]}: the card looks as the real app's`, d < 14, `mean gray difference ${d.toFixed(1)}`);
      }
    }
    if (explore) {
      await t.close();
      continue;
    }
    // The pointer on the first recent score: its menu button; the menu
    const first = cardAt(P, P.cardStep, 1);
    await t.move([first[0] + 86, first[1] + 112]);
    await t.shot('02-hover');
    await t.click([first[0] + P.cardSize[0] - 18, first[1] + 18], 1000);
    await t.shot('03-menu');
    // Item 7g (the user's decision of 2026-11-13): no "Show in File Manager" on the web (a page can't show a file in the
    // computer's file manager; it did nothing): the menu has Open and Remove from recent files list
    const items = (await t.popupTexts()).map((i) => i.label);
    check('views: the menu of a recent score has Open and Remove from recent files list, without "Show in File Manager" (item 7g)',
      JSON.stringify(items) === JSON.stringify(['Open', 'Remove from recent files list']), JSON.stringify(items));
    await t.page.keyboard.press('Escape');
    await t.page.waitForTimeout(600);
    await t.click(P.listButton, 1500);
    await t.shot('04-list');
    check('views: the list view is kept in the settings, as the real app keeps it', /homeScoresPageViewType=1/.test(await t.keptIni()), (await t.keptIni()).split('\n').filter((l) => /homeScores/.test(l)).join(' '));
    await t.click(P.gridButton, 1500);
    await t.click(P.search, 400);
    await t.page.keyboard.type('lyr');
    await t.page.waitForTimeout(1500);
    const search = await t.shot('05-search');
    const lyrics = await cardGray(search, cardAt(P, P.cardStep, 1), P.cardSize);
    const lyricsBefore = await cardGray(grid, cardAt(P, P.cardStep, 2), P.cardSize);
    check('views: the search "lyr" leaves real-lyrics.mscz first', meanDiff(lyrics, lyricsBefore) < 3, `difference ${meanDiff(lyrics, lyricsBefore).toFixed(1)}`);
  }

  if (name === 'remove') {
    const first = cardAt(P, P.cardStep, 1);
    await t.move([first[0] + 86, first[1] + 112]);
    await t.click([first[0] + P.cardSize[0] - 18, first[1] + 18], 1000);
    await t.shot('02-menu');
    // Since item 7g the menu has no "Show in File Manager": Remove is the second item, found by its place in the menu
    // below Open (both in the app's logical px, which are CSS px on the desktop)
    const texts = await t.popupTexts();
    const open = texts.find((i) => i.label === 'Open');
    const remove = texts.find((i) => i.label === 'Remove from recent files list');
    const at = open && remove ? [P.menuRemove[0], Math.round(P.menuOpen[1] + remove.y - open.y)] : P.menuRemove;
    {
      await t.click(at, 1500);
      await t.shot('03-removed');
      const after = (await t.keptRecent()).map(nameOf);
      check('remove: "Remove from recent files list" takes triumph.mscz out of Open recent', JSON.stringify(after) === JSON.stringify(['real-lyrics.mscz', 'testHello.mxl']), JSON.stringify(after));
      if (realDir && existsSync(join(realDir, 'remove', 'recent.after.json'))) {
        const real = JSON.parse(readFileSync(join(realDir, 'remove', 'recent.after.json'), 'utf8').replace(/^﻿/, ''));
        check('remove: the same list as the real app\'s after the same', JSON.stringify(real.map(nameOf)) === JSON.stringify(after), JSON.stringify(real.map(nameOf)));
      }
    }
  }

  if (name === 'open' || name === 'tablet') {
    const first = cardAt(P, P.cardStep, 1);
    const at = name === 'tablet' ? P.card1 : [first[0] + 86, first[1] + 112];
    if (name === 'tablet') {
      await t.page.touchscreen.tap(at[0], at[1]);
      await t.page.waitForTimeout(500);
    } else {
      await t.click(at, 500);
    }
    await t.page.waitForFunction(() => document.title === 'triumph - Notavia', null, { timeout: 60_000 }).catch(() => {});
    await t.page.waitForTimeout(3000);
    const s = await t.state();
    check(`${name}: a ${name === 'tablet' ? 'tap' : 'click'} on a recent score opens it`, s.title === 'triumph - Notavia', JSON.stringify(s));
    const opened = await t.shot('02-opened');
    if (name === 'open') {
      check('open: the score\'s page shows', !(await homeShown(opened)));
      await t.action('file-close');
      await t.page.waitForTimeout(2500);
      check('open: File > Close shows the Home page again', await homeShown(await t.shot('03-closed')));
    }
  }

  if (name === 'buttons') {
    await t.click(P.newButton, 2000);
    check('buttons: "New" opens the New score dialog', (await t.windows()).some((w) => /New score/i.test(w)), JSON.stringify(await t.windows()));
    await t.shot('02-new');
    await t.click(P.newScoreCancel, 1500);
    check('buttons: Cancel: the Home page stays', await homeShown(await t.shot('03-cancelled')));
    const before = await t.page.evaluate(() => window.parityPickerCalls.length);
    await t.click(P.openOther, 1500);
    const calls = await t.page.evaluate(() => window.parityPickerCalls);
    check('buttons: "Open other…" asks the browser\'s picker for a score', calls.length === before + 1, JSON.stringify(calls.at(-1)?.types?.[0]?.description ?? null));
    await t.click(P.scoreTab, 1500);
    check('buttons: the Score tab shows the score\'s page (no score)', !(await homeShown(await t.shot('04-score-tab'))));
    await t.click(P.homeTab, 1500);
    check('buttons: the Home tab shows the Home page again', await homeShown(await t.shot('05-home-tab')));
  }

  check(`${name}: no error in the page`, !t.errors.length, t.errors.join(' | '));
  await t.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok);
writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 2));
console.log(`${results.length - failed.length} of ${results.length} passed`);
process.exit(failed.length ? 1 : 0);
