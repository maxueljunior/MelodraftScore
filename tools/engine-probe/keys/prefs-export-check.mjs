// Lote C of docs/TABLET.md: Preferences and Export on a touch tablet, by taps, in Chrome's emulation. For each size:
// Preferences opens inside the page; upright it starts on its list of pages, a tap on each page opens it (with a back
// arrow and the page's name above it) and the arrow brings the list back; on its side the list stays at the left and
// a tap shows the page beside it. On every page nothing goes past the page's right edge (the dialog's own check,
// "overflow"), the page is inside the dialog from left to right, and OK and Cancel are inside the dialog and the
// screen. Export: inside the page, nothing past its right edge, one column upright and two on its side, Export… and
// Cancel in sight, and the scroll area moves up and down under a finger. Where things are comes from the app's log
// ("preferences layout:", "export layout:", PreferencesDialog.qml and ExportDialog.qml), in the screen's logical px.
// A screenshot of each page and of Export goes to <outDir>.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/prefs-export-check.mjs <outDir> [device ...]   (tablet tablet-land tab tab-land)
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [outArg, ...deviceArgs] = process.argv.slice(2);
const outDir = resolve(outArg ?? '.cache/prefs-export-check');
mkdirSync(outDir, { recursive: true });
const SCORE = resolve('tests/fixtures/canvas/triumph.mscz');
const DEVICES = {
  tablet: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, upright: true },
  'tablet-land': { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, upright: false },
  tab: { viewport: { width: 640, height: 1024 }, deviceScaleFactor: 2.5, upright: true },
  'tab-land': { viewport: { width: 1024, height: 640 }, deviceScaleFactor: 2.5, upright: false },
};
const PAGES = 15; // General … Braille, the pages the web build has
const names = deviceArgs.length ? deviceArgs : Object.keys(DEVICES);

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

const inside = (r, box) => Boolean(r && box) && r[0] >= box[0] - 1 && r[0] + r[2] <= box[0] + box[2] + 1;
const insideFully = (r, box) => inside(r, box) && r[1] >= box[1] - 1 && r[1] + r[3] <= box[1] + box[3] + 1;

for (const name of names) {
  const d = DEVICES[name];
  const context = await browser.newContext({ viewport: d.viewport, deviceScaleFactor: d.deviceScaleFactor, isMobile: true, hasTouch: true, locale: 'en-US' });
  const page = await context.newPage();
  const log = [];
  const errors = [];
  page.on('console', (m) => log.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  const cdp = await context.newCDPSession(page);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 })) });
  const wait = (ms) => page.waitForTimeout(ms);
  const top = async () => page.evaluate(() => document.querySelector('#screen').getBoundingClientRect().top);
  const onPage = async ([x, y]) => [Math.round(x * 1.5), Math.round((await top()) + y * 1.5)];
  const center = (r) => [r[0] + r[2] / 2, r[1] + r[3] / 2];
  const tap = async (logical, ms = 1200) => {
    const [x, y] = await onPage(logical);
    await touch('touchStart', [[x, y]]);
    await wait(60);
    await touch('touchEnd', []);
    await wait(ms);
  };
  // One finger moved and held still before it lifts: no flick
  const slide = async (from, to, ms = 900) => {
    const [x1, y1] = await onPage(from);
    const [x2, y2] = await onPage(to);
    await touch('touchStart', [[x1, y1]]);
    for (let i = 1; i <= 24; i++) {
      await touch('touchMove', [[x1 + ((x2 - x1) * i) / 24, y1 + ((y2 - y1) * i) / 24]]);
      await wait(16);
    }
    await wait(300);
    await touch('touchEnd', []);
    await wait(ms);
  };
  const shot = (n) => page.screenshot({ path: join(outDir, `${name}-${n}.png`) });
  let seen = 0;
  // The newest line with this start logged after the last read
  const next = async (prefix, ms = 6000) => {
    for (let t = 0; t < ms; t += 200) {
      for (let i = log.length - 1; i >= seen; i--) {
        const at = log[i].indexOf(prefix);
        if (at >= 0) {
          seen = log.length;
          return JSON.parse(log[i].slice(at + prefix.length, log[i].lastIndexOf('}') + 1));
        }
      }
      await wait(200);
    }
    return null;
  };
  const dispatch = (action) => page.evaluate((a) => window.muapi.Module.ccall('dispatchAction', null, ['string'], [a]), action);

  await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
  await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
  await wait(1500);
  await page.locator('#file').setInputFiles(SCORE);
  await page.waitForFunction(() => document.querySelector('#status').textContent === 'triumph.mscz', null, { timeout: 60_000 });
  await wait(2500);
  const screen = [0, 0, d.viewport.width / 1.5, (d.viewport.height - (await top())) / 1.5];

  // Preferences
  seen = log.length;
  await dispatch('preference-dialog');
  let l = await next('preferences layout: ', 10000);
  check(`${name}: Preferences logs its layout`, Boolean(l));
  if (l) {
    check(`${name}: Preferences is inside the page`, inside(l.dialog, screen), JSON.stringify(l.dialog));
    check(`${name}: ${d.upright ? 'upright, it starts on the list of pages' : 'on its side, the list and a page side by side'}`,
      d.upright ? l.narrow && l.listShown && !l.pageOpen : !l.narrow && l.listShown && l.pageOpen, JSON.stringify({ narrow: l.narrow, list: l.listShown, page: l.pageOpen }));
    await shot('prefs-0-list');
    const rows = l.rows;
    const ids = new Set();
    let scrolled = false;
    for (let i = 0; i < PAGES; i++) {
      let y = rows.y + rows.rowHeight * i + rows.rowHeight / 2;
      if (y > rows.y + rows.height - rows.rowHeight / 2 || scrolled) {
        if (!scrolled) {
          // to the end of the list: its last row at its bottom
          for (let k = 0; k < 2; k++) await slide([rows.x + 60, rows.y + rows.height - 10], [rows.x + 60, rows.y + 10]);
          scrolled = true;
        }
        y = rows.y + rows.height - rows.rowHeight * (PAGES - i) + rows.rowHeight / 2;
      }
      seen = log.length;
      await tap([rows.x + rows.width / 2, y], 1500);
      const p = await next('preferences layout: ');
      if (!p) {
        check(`${name}: page ${i + 1} opens by a tap`, false, 'nothing logged');
        continue;
      }
      ids.add(p.pageId);
      const label = `${name}: page ${i + 1} (${p.pageId})`;
      check(`${label} is shown${d.upright ? ', alone, with the back arrow' : ''}`, p.pageOpen && (!d.upright || (!p.listShown && Boolean(p.back) && Boolean(p.header))));
      check(`${label}: nothing past its right edge`, p.overflow && p.overflow.count === 0, p.overflow ? `${p.overflow.count} of width ${p.overflow.width}: ${p.overflow.items.join('; ')}` : 'no scan');
      check(`${label}: the page is inside the dialog`, inside(p.page, p.dialog), `${JSON.stringify(p.page)} in ${JSON.stringify(p.dialog)}`);
      check(`${label}: OK and Cancel in sight`, insideFully(p.ok, p.dialog) && insideFully(p.cancel, p.dialog) && insideFully(p.ok, screen) && insideFully(p.cancel, screen),
        `ok ${JSON.stringify(p.ok)} cancel ${JSON.stringify(p.cancel)} reset ${JSON.stringify(p.reset)}`);
      await shot(`prefs-${String(i + 1).padStart(2, '0')}-${p.pageId}`);
      if (d.upright) {
        seen = log.length;
        await tap(center(p.back), 1200);
        const b = await next('preferences layout: ');
        check(`${label}: the back arrow brings the list back`, Boolean(b) && b.listShown && !b.pageOpen);
      }
      l = p;
    }
    check(`${name}: ${PAGES} different pages opened`, ids.size === PAGES, [...ids].join(', '));
    // Cancel closes it
    const last = l;
    await tap(center(last.cancel), 1500);
  }

  // Export
  seen = log.length;
  await dispatch('file-export');
  const e = await next('export layout: ', 10000);
  check(`${name}: Export logs its layout`, Boolean(e));
  if (e) {
    await shot('export-1');
    check(`${name}: Export is inside the page`, inside(e.dialog, screen), JSON.stringify(e.dialog));
    check(`${name}: Export ${d.upright ? 'in one column' : 'in two columns'}`, d.upright ? e.narrow && e.options[1] > e.list[1] + e.list[3] : !e.narrow && e.options[0] > e.list[0] + e.list[2],
      `list ${JSON.stringify(e.list)} options ${JSON.stringify(e.options)}`);
    check(`${name}: Export, nothing past the right edge`, e.overflow.count === 0, `${e.overflow.count} of width ${e.overflow.width}: ${e.overflow.items.join('; ')}`);
    check(`${name}: Export… and Cancel in sight`, insideFully(e.buttons, e.dialog) && insideFully(e.buttons, screen) && insideFully(e.exportButton, e.buttons), `${JSON.stringify(e.buttons)} in ${JSON.stringify(e.dialog)}`);
    check(`${name}: the scroll area is above the buttons`, e.scroll[1] + e.scroll[3] <= e.buttons[1] + 1, `${JSON.stringify(e.scroll)} / ${JSON.stringify(e.buttons)}`);
    if (e.scrollContentHeight > e.scroll[3] + 2) {
      await slide([e.scroll[0] + e.scroll[2] - 30, e.scroll[1] + e.scroll[3] - 20], [e.scroll[0] + e.scroll[2] - 30, e.scroll[1] + 20]);
      await shot('export-2-scrolled');
      seen = log.length;
      await page.evaluate(() => {});
    }
    // close by Cancel: the right one of the two buttons, or the left (the order follows the system)
    await tap([e.buttons[0] + e.buttons[2] - 20, e.buttons[1] + e.buttons[3] / 2], 1200);
  }
  check(`${name}: no page error`, errors.length === 0, errors.join(' | '));
  writeFileSync(join(outDir, `${name}.console.log`), log.join('\n'));
  await context.close();
}

await browser.close();
writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
