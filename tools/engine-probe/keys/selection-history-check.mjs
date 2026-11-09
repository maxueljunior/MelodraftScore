// Items 2f7a and 2f7b: View > Selection filter and View > History (and Edit > History), and View > Navigator and
// View > Braille (Alt+F11), as the real app shows them (2f7b: keys/editor/navigator-braille-real.txt), as
// (keys/editor/selfilter-real.txt and history-real.txt with play-real.ps1, on real-keys.mscz and real-wizard.mscz):
// the Selection filter as a fourth tab of the left frame, made current; History alone at the right of the score,
// with its title bar and menu (Close); the check marks in the View and Edit menus; both kept in the workspace and
// back after a reload (item 2f6); Restore the default layout closes them. The filter's "Select all" is off with
// everything selected. The Navigator under the score, kept as the real app keeps it (showNavigator in the
// workspace's ui_settings), and the Braille panel under it (braille\status in MuseScore4.ini), both back after a reload. Then the iPad of item 6 by touch:
// upright (narrow, at 1.4) History is a drawer from the right over the score that a tap outside closes, and one
// kept open in the workspace is not opened over the score at the start; on its side it sits at the right.
// The flows that edit the score (the filter, the history list) are keys/editor/selfilter-web.txt and
// history-web.txt with web-session.mjs, compared with compare.mjs. Keeps screenshots and results.json in <outDir>.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/selection-history-check.mjs <outDir> [explore [device]]
import { chromium } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/selection-history-check');
mkdirSync(outDir, { recursive: true });
const SCORE = resolve('tests/fixtures/editor/real-keys.mscz');
const BASE = 'http://localhost:8091/';
const KEPT = 'kept-file:/files/data/workspaces/';
const MARK = '\u0000base64:';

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

async function profile(deviceName, query = '') {
  const context = await browser.newContext({ ...DEVICES[deviceName], locale: 'en-US' });
  const page = await context.newPage();
  const errors = [];
  let log = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => log.push(m.text()));
  const cdp = await context.newCDPSession(page);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: points.map(([x, y], id) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 })),
  });
  const size = DEVICES[deviceName].viewport;
  let shots = 0;
  return {
    page, errors, name: deviceName,
    log: () => log,
    async open() {
      log = [];
      // Item 4a raised the tablet's scale to 1.5; the iPad's places here were read at 1.4, which ?scale=1.4 keeps
      const atScale = [query, deviceName.startsWith('tablet') && !/scale=/.test(query) ? 'scale=1.4' : ''].filter(Boolean).join('&');
      await page.goto(`${BASE}${atScale ? `?${atScale}` : ''}`, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(1500);
      await page.locator('#file').setInputFiles(SCORE);
      await page.waitForFunction(() => document.querySelector('#status').textContent === 'real-keys.mscz', null, { timeout: 60_000 });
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
    async key(k, wait = 700) {
      await page.keyboard.press(k);
      await page.waitForTimeout(wait);
    },
    async dispatch(code, wait = 900) {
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
    settings: () => page.evaluate(() => localStorage.getItem('kept-file:/home/web_user/.config/MuseScore/MuseScore4.ini') ?? ''),
    // The ui_settings of the Default workspace the page keeps (where the real app keeps showNavigator)
    async uiSettings() {
      const value = await page.evaluate((k) => localStorage.getItem(k), `${KEPT}Default.mws`);
      if (!value) return {};
      const bytes = value.startsWith(MARK) ? Buffer.from(value.slice(MARK.length), 'base64') : Buffer.from(value);
      const file = unzipSync(new Uint8Array(bytes)).ui_settings;
      return file ? JSON.parse(strFromU8(file)) : {};
    },
    // The web's layout of the notation page in the Default workspace the page keeps ('empty' or 'none' if none)
    async layout() {
      const value = await page.evaluate((k) => localStorage.getItem(k), `${KEPT}Default.mws`);
      if (!value) return 'none';
      const bytes = value.startsWith(MARK) ? Buffer.from(value.slice(MARK.length), 'base64') : Buffer.from(value);
      const states = JSON.parse(strFromU8(unzipSync(new Uint8Array(bytes)).ui_states ?? new Uint8Array()) || '{}');
      if (states.Notation === '') return 'empty';
      return states.Notation ? (JSON.parse(states.Notation).webPanels ?? 'not the web form') : 'none';
    },
    shownLayout() {
      const line = [...log].reverse().find((l) => l.includes("the workspace's layout: "));
      return line ? JSON.parse(line.slice(line.indexOf('{'), line.lastIndexOf('}') + 1)).webPanels : null;
    },
    close: () => context.close(),
  };
}

const px = (img, x, y) => {
  const i = (Math.round(y) * img.width + Math.round(x)) * 4;
  return [img.data[i], img.data[i + 1], img.data[i + 2]];
};
// How many pixels differ between two screenshots in a box
function differs(a, b, [x1, y1, x2, y2]) {
  let n = 0;
  for (let y = y1; y < y2; y++) {
    for (let x = x1; x < x2; x++) {
      const p = px(a, x, y);
      const q = px(b, x, y);
      if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) > 60) n++;
    }
  }
  return n;
}
// The pixels darker than the page's background in a box (text, check marks)
const dark = (img, [x1, y1, x2, y2]) => {
  let n = 0;
  for (let y = y1; y < y2; y++) for (let x = x1; x < x2; x++) if (px(img, x, y).reduce((t, v) => t + v, 0) / 3 < 110) n++;
  return n;
};

if (process.argv[3] === 'explore') {
  const p = await profile(process.argv[4] ?? 'desktop');
  await p.open();
  await p.shot('start');
  await p.click([97, 55]);
  await p.shot('view');
  await p.key('Escape');
  await p.dispatch('toggle-selection-filter');
  await p.shot('selfilter');
  await p.dispatch('toggle-undo-history-panel');
  await p.shot('history');
  await p.click([97, 55]);
  await p.shot('view-after');
  await p.key('Escape');
  await p.click([60, 55]);
  await p.shot('edit-after');
  await p.key('Escape');
  console.log(JSON.stringify(await p.layout()));
  console.log(p.errors);
  await p.close();
  await browser.close();
  process.exit(0);
}

const PALETTES = 'palettesPanel';
const LAYOUT = 'instrumentsPanel';
const PROPERTIES = 'inspectorPanel';
const SELECTION = 'selectionFiltersPanel';
const HISTORY = 'undoHistoryPanel';
const BARS = ['noteInputBar', 'playbackToolBar', 'notationStatusBar'];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// The web's places in 1600×1000 (from the explore screenshots)
const POS = {
  view: [97, 55],
  edit: [60, 55],
  viewSelection: [186, 249],
  viewHistory: [164, 281],
  viewNavigator: [172, 313],
  viewBraille: [161, 345],
  editHistory: [97, 153],
  historyMenu: [1573, 167],
  historyClose: [1450, 201],
  restore: [221, 636],
};

try {
  // 1. The desktop, with a mouse
  const a = await profile('desktop');
  await a.open();
  const start = await a.shot('start');
  await a.click(POS.view);
  const viewBefore = await a.shot('view');
  await a.click(POS.viewSelection, 1000);
  const filter = await a.shot('selection-filter');
  const clearAll = dark(filter, [20, 932, 140, 956]);
  const selectAll = dark(filter, [160, 932, 280, 956]);
  check('the Selection filter: "Select all" is off with everything selected, "Clear all" on (as the real app, 01-selfilter)',
    clearAll > 20 && selectAll * 3 < clearAll, `dark pixels: Clear all ${clearAll}, Select all ${selectAll}`);
  let layout = await a.layout();
  check('View > Selection filter: a fourth tab of the left frame, made current, as in the real app (selfilter-real.txt, 01)',
    same(layout?.leftTabs, [PALETTES, LAYOUT, PROPERTIES, SELECTION]) && layout?.leftCurrent === SELECTION, JSON.stringify(layout));

  await a.click(POS.view);
  await a.click(POS.viewHistory, 1000);
  const history = await a.shot('history');
  layout = await a.layout();
  check('View > History: open, at the right of the score (the left tabs unchanged)', layout?.open?.includes(HISTORY) && layout?.leftCurrent === SELECTION, JSON.stringify(layout));
  const right = differs(start, history, [1310, 160, 1590, 900]);
  check('History is drawn at the right, 300 px wide', right > 2000, `${right} pixels changed at the right`);

  await a.click(POS.view);
  const viewAfter = await a.shot('view-checked');
  const markBox = (y) => [84, y - 10, 106, y + 10];
  check('the View menu checks Selection filter and History',
    dark(viewAfter, markBox(POS.viewSelection[1])) > dark(viewBefore, markBox(POS.viewSelection[1])) + 10
    && dark(viewAfter, markBox(POS.viewHistory[1])) > dark(viewBefore, markBox(POS.viewHistory[1])) + 10);
  await a.key('Escape');
  await a.key('Escape');
  await a.click(POS.edit);
  await a.shot('edit-checked');
  await a.key('Escape');
  await a.key('Escape');

  // The title bar's menu: Close
  await a.click(POS.historyMenu, 900);
  await a.shot('history-menu');
  await a.click(POS.historyClose, 1000);
  await a.shot('history-closed');
  layout = await a.layout();
  check('History\'s menu > Close closes it', !layout?.open?.includes(HISTORY), JSON.stringify(layout));

  // Edit > History opens it again
  await a.click(POS.edit);
  await a.click(POS.editHistory, 1000);
  await a.shot('edit-history');
  layout = await a.layout();
  check('Edit > History opens it again', layout?.open?.includes(HISTORY), JSON.stringify(layout));

  // Kept in the workspace: a reload shows both again
  const keptLayout = layout;
  await a.open();
  await a.shot('reloaded');
  check('reload: the Selection filter tab and History come back from the workspace', same(a.shownLayout(), keptLayout), JSON.stringify(a.shownLayout()));

  // 2f7b: View > Navigator, under the score; kept in the workspace's ui_settings as the real app keeps it
  const beforeNav = await a.shot('before-navigator');
  await a.click(POS.view);
  await a.click(POS.viewNavigator, 1500);
  const nav = await a.shot('navigator');
  const navPixels = differs(beforeNav, nav, [310, 880, 1290, 960]);
  check('View > Navigator: the navigator under the score (as the real app, navigator-braille 01)', navPixels > 1000, `${navPixels} pixels changed under the score`);
  check('the Navigator kept as the real app keeps it: showNavigator "1" in the ui_settings of the workspace', (await a.uiSettings()).showNavigator === '1', JSON.stringify(await a.uiSettings()));
  await a.key('Alt+F11', 2000);
  const braille = await a.shot('braille');
  const braillePixels = differs(nav, braille, [310, 925, 1290, 965]);
  check('Alt+F11: the Braille panel under the navigator (as the real app, navigator-braille 03)', braillePixels > 500, `${braillePixels} pixels changed`);
  check('Braille kept as the real app keeps it: braille\\status=true in [score] of MuseScore4.ini', /\[score\][^[]*braille\\status=true/.test(await a.settings()));
  await a.click(POS.view);
  const viewNav = await a.shot('view-navigator-braille');
  check('the View menu checks Navigator and Braille',
    dark(viewNav, markBox(POS.viewNavigator[1])) > dark(viewBefore, markBox(POS.viewNavigator[1])) + 10
    && dark(viewNav, markBox(POS.viewBraille[1])) > dark(viewBefore, markBox(POS.viewBraille[1])) + 10);
  await a.key('Escape');
  await a.key('Escape');
  await a.open();
  const navReloaded = await a.shot('navigator-braille-reloaded');
  check('reload: the Navigator and the Braille panel come back', differs(braille, navReloaded, [310, 880, 1290, 965]) < 4000 && differs(beforeNav, navReloaded, [310, 880, 1290, 965]) > 1000);
  await a.click(POS.view);
  await a.click(POS.viewNavigator, 1200);
  await a.click(POS.view);
  await a.click(POS.viewBraille, 1500);
  const navOff = await a.shot('navigator-braille-off');
  check('View > Navigator and View > Braille close them again', differs(beforeNav, navOff, [310, 880, 1290, 965]) < 1500 && (await a.uiSettings()).showNavigator !== '1'
    && /braille\\status=false/.test(await a.settings()), JSON.stringify(await a.uiSettings()));

  // View > Restore the default layout closes both
  await a.click(POS.view);
  await a.click(POS.restore, 1500);
  await a.shot('restored');
  layout = await a.layout();
  check('View > Restore the default layout: no Selection filter, no History', layout === 'empty', JSON.stringify(layout));
  check('desktop: no page error', a.errors.length === 0, a.errors.join('; '));
  await a.close();

  // 2. The iPad by touch. Upright (narrow at 1.4): History is a drawer over the score from the right; a tap on
  // the score outside it closes it and does nothing else. Kept open in the workspace, it isn't opened over the
  // score at the start. On its side (also narrow at 1.4, item 2f3) the same.
  for (const device of ['tablet', 'tablet-land']) {
    const t = await profile(device);
    await t.open();
    const before = await t.shot('start');
    const w = DEVICES[device].viewport.width;
    // The score only: not the touch bar and the status bar, where a first touch shows "Loading audio samples" (item 1e)
    const scoreBottom = Math.min(900, DEVICES[device].viewport.height - 100);
    await t.dispatch('toggle-undo-history-panel', 1200);
    const opened = await t.shot('history');
    const covered = differs(before, opened, [w - 300, 300, w - 10, 700]);
    const left = differs(before, opened, [20, 300, w - 440, 700]);
    check(`${device}: History opens over the score from the right (the score under the scrim, not moved)`, covered > 3000 && left > 1000, `${covered} pixels at the right, ${left} under the scrim`);
    const kept = await t.layout();
    await t.click([Math.round((w - 300) / 2), 600], 1000);
    const closed = await t.shot('tap-outside');
    const back = differs(before, closed, [0, 260, w, scoreBottom]);
    check(`${device}: a tap outside closes it, and the score is as before (nothing selected)`, back < 1500 && !(await t.layout())?.open?.includes(HISTORY), `${back} pixels differ from the start`);
    check(`${device}: the workspace kept it open while it was open`, kept?.open?.includes(HISTORY), JSON.stringify(kept));

    await t.dispatch('toggle-undo-history-panel', 1200);
    await t.open();
    const reloaded = await t.shot('reloaded');
    const changed = differs(before, reloaded, [0, 260, w, scoreBottom]);
    check(`${device}: a History kept open isn't opened over the score after a reload, and the workspace still keeps it`,
      changed < 1500 && (await t.layout())?.open?.includes(HISTORY), `${changed} pixels differ; ${JSON.stringify(await t.layout())}`);

    // The Selection filter in the left drawer, with the other tabs
    await t.dispatch('toggle-selection-filter', 1200);
    await t.shot('selection-filter');
    const l = await t.layout();
    check(`${device}: the Selection filter opens in the left drawer as its fourth tab, current`, l?.leftCurrent === SELECTION && l?.leftTabs?.length === 4, JSON.stringify(l));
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
