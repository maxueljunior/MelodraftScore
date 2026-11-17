// Lote D of docs/TABLET.md: Style, Page settings and the Master palette on a touch tablet, by taps, in Chrome's
// emulation. For each size: Style opens inside the page; upright (narrower than 600 logical px) it starts on its list
// of pages alone, on its side the list and a page side by side; the list's rows are at least 44 CSS px; a slide on the
// list moves it and doesn't change the page, until its end ("Text styles"); a tap on a page opens it (upright alone,
// under a bar with a back arrow and its name, which brings the list back), and every page is opened so, with how far
// it still moves sideways; OK and Cancel stay in sight. Page settings: inside the page, nothing past its right edge,
// upright the margins under the page size, its buttons in sight. The Master palette: its rows, a slide on its list, and
// its key and time signature editors opened by a tap, with nothing past the right edge. Where things are comes from
// the app's log ("widget dialog layout:", src/web/appshell/internal/webdialogfit.cpp, asked for with
// parityDumpTargets(2)), in the screen's logical px. Screenshots go to <outDir>.
// Lote J: Style's list and page also take turns on the Android tablet on its side (the log's "alone"); the note lists
// the pages that still move sideways; STYLE_SHOTS=1 takes a screenshot of every page (else one in nine, upright).
// ONLY=style,page,master,staff,measure picks the parts.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/widget-dialogs-check.mjs <outDir> [device ...]   (tablet tablet-land tab tab-land)
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [outArg, ...deviceArgs] = process.argv.slice(2);
const outDir = resolve(outArg ?? '.cache/widget-dialogs-check');
mkdirSync(outDir, { recursive: true });
const SCORE = resolve('tests/fixtures/canvas/triumph.mscz');
const DEVICES = {
  tablet: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, upright: true },
  'tablet-land': { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, upright: false },
  tab: { viewport: { width: 640, height: 1024 }, deviceScaleFactor: 2.5, upright: true },
  'tab-land': { viewport: { width: 1024, height: 640 }, deviceScaleFactor: 2.5, upright: false },
};
const SCALE = 1.5;
const names = deviceArgs.length ? deviceArgs : Object.keys(DEVICES);

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};
const notes = [];
const note = (text) => {
  notes.push(text);
  console.log(`NOTE  ${text}`);
};

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

const insideX = (r, box) => Boolean(r && box) && r[0] >= box[0] - 1 && r[0] + r[2] <= box[0] + box[2] + 1;
const insideFully = (r, box) => insideX(r, box) && r[1] >= box[1] - 1 && r[1] + r[3] <= box[1] + box[3] + 1;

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
  const onPage = async ([x, y]) => [Math.round(x * SCALE), Math.round((await top()) + y * SCALE)];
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
  const dispatch = (action) => page.evaluate((a) => window.muapi.Module.ccall('dispatchAction', null, ['string'], [a]), action);
  const PREFIX = 'widget dialog layout: ';
  // The dialog's layout now (the newest line logged after asking)
  const layout = async (dialogName) => {
    const seen = log.length;
    await page.evaluate(() => window.muapi.Module.ccall('parityDumpTargets', null, ['number'], [2]));
    for (let t = 0; t < 3000; t += 100) {
      for (let i = log.length - 1; i >= seen; i--) {
        const at = log[i].indexOf(PREFIX);
        if (at >= 0) {
          const l = JSON.parse(log[i].slice(at + PREFIX.length, log[i].lastIndexOf('}') + 1));
          if (!dialogName || l.name === dialogName || (l.dialog ?? '').endsWith(dialogName)) return l;
        }
      }
      await wait(100);
    }
    return null;
  };
  const button = (l, text) => l.buttons.find((b) => b.text.replace(/&/g, '') === text);

  await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
  await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
  await wait(1500);
  await page.locator('#file').setInputFiles(SCORE);
  await page.waitForFunction(() => document.querySelector('#status').textContent === 'triumph.mscz', null, { timeout: 60_000 });
  await wait(2500);
  const screen = [0, 0, d.viewport.width / SCALE, (d.viewport.height - (await top())) / SCALE];

  // The part of the list in sight: inside the dialog, above its buttons (on its side a tall page makes the dialog's
  // content, the list with it, taller than the dialog: the content then scrolls up and down)
  const listInSight = (l) => {
    const L = l.list;
    const buttonsTop = Math.min(...l.buttons.map((b) => b.rect[1]), l.rect[1] + l.rect[3]);
    const topY = Math.max(L.rect[1], l.rect[1]);
    const bottomY = Math.min(L.rect[1] + L.rect[3], buttonsTop - 4, l.rect[1] + l.rect[3]);
    return [L.rect[0], topY, L.rect[2], Math.max(0, bottomY - topY)];
  };
  const close = async (l) => {
    const cancel = l && button(l, 'Cancel');
    if (cancel) await tap(center(cancel.rect), 1500);
    if (!cancel || (await layout(l.name))) {
      await page.keyboard.press('Escape');
      await wait(1500);
    }
  };
  // A button of a window by its label, from the app's targets (parityDumpTargets, webtouchtargets.cpp)
  const tapTarget = async (title, label) => {
    const seen = log.length;
    await page.evaluate(() => window.muapi.Module.ccall('parityDumpTargets', null, ['number'], [0]));
    await wait(500);
    for (let i = log.length - 1; i >= seen; i--) {
      const at = log[i].indexOf('parity targets: ');
      if (at < 0) continue;
      const t = JSON.parse(log[i].slice(at + 16, log[i].lastIndexOf('}') + 1));
      const w = t.windows.find((x) => x.title === title);
      const b = w && w.items.find((x) => x.label.replace(/&/g, '') === label);
      if (b) {
        await tap(center(b.rect), 1500);
        return true;
      }
    }
    await page.keyboard.press('Escape');
    await wait(1500);
    return false;
  };
  // A row of the list in sight, by slides on it; returns its middle, or null
  const rowInSight = async (dialogName, row) => {
    for (let k = 0; k < 12; k++) {
      const l = await layout(dialogName);
      const L = { ...l.list, rect: listInSight(l) };
      const y = L.first[1] + row * L.pitch + L.first[3] / 2;
      const lo = L.rect[1] + L.first[3] / 2 + 2;
      const hi = L.rect[1] + L.rect[3] - L.first[3] / 2 - 2;
      if (y >= lo && y <= hi) return [L.rect[0] + Math.min(L.rect[2] / 2, 120), y];
      const x = L.rect[0] + Math.min(L.rect[2] / 2, 120);
      const by = Math.max(-(L.rect[3] - 60), Math.min(L.rect[3] - 60, y > hi ? -(y - hi + L.pitch) : lo - y + L.pitch));
      const from = by < 0 ? L.rect[1] + L.rect[3] - 20 : L.rect[1] + 20;
      await slide([x, from], [x, from + by], 600);
    }
    return null;
  };

  // The windows' targets now (parityDumpTargets(0), webtouchtargets.cpp): each window's geometry and its buttons,
  // fields and boxes with their rects, in the screen's logical px
  const targets = async () => {
    const seen = log.length;
    await page.evaluate(() => window.muapi.Module.ccall('parityDumpTargets', null, ['number'], [0]));
    for (let t = 0; t < 3000; t += 100) {
      for (let i = log.length - 1; i >= seen; i--) {
        const at = log[i].indexOf('parity targets: ');
        if (at >= 0) return JSON.parse(log[i].slice(at + 16, log[i].lastIndexOf('}') + 1));
      }
      await wait(100);
    }
    return null;
  };
  const only = (process.env.ONLY ?? '').split(',').filter(Boolean);
  const wanted = (section) => !only.length || only.includes(section);

  let l = null;
  // ---------------------------------------------------------------- Staff/Part properties, Measure properties (lote I)
  // With the first note selected: inside the page, nothing past its right edge (every button, field and box of the
  // dialog left of the dialog's right edge), OK, Cancel, Apply and the previous/next arrows in sight; where the content
  // scrolls up and down, the dialog as high as the page
  for (const [section, action, widgetClass, logName] of [
    ['staff', 'staff-properties', 'EditStaff', '::EditStaff'],
    ['measure', 'measure-properties', 'MeasureProperties', '::MeasurePropertiesDialog'],
  ]) {
    if (!wanted(section)) continue;
    await page.keyboard.press('Escape');
    await wait(300);
    await dispatch('first-element');
    await wait(500);
    await dispatch('notation-move-right');
    await wait(800);
    await dispatch(action);
    await wait(3500);
    const t = await targets();
    const w = t && t.windows.find((x) => (x.widget ?? '').includes(widgetClass));
    check(`${name}: ${section} dialog opens`, Boolean(w), t ? t.windows.map((x) => x.widget ?? x.title).join(', ') : 'no targets');
    if (!w) continue;
    const [gx, gy, gw, gh] = w.geometry;
    check(`${name}: ${section} dialog is inside the page`, gx >= -1 && gx + gw <= screen[2] + 1 && gy >= -1 && gy + gh <= screen[3] + 1,
      `${JSON.stringify(w.geometry)} in ${JSON.stringify(screen.map(Math.round))}`);
    const past = w.items.filter((i) => i.rect[0] + i.rect[2] > gx + gw + 1);
    check(`${name}: ${section} dialog, nothing past its right edge`, past.length === 0,
      past.slice(0, 6).map((i) => `${i.name || i.label} ${Math.round(i.rect[0] + i.rect[2] - gx - gw)}`).join('; '));
    const inSight = (i) => i && i.rect[0] >= gx - 1 && i.rect[1] >= gy - 1 && i.rect[0] + i.rect[2] <= gx + gw + 1 && i.rect[1] + i.rect[3] <= gy + gh + 1
      && i.rect[0] + i.rect[2] <= screen[2] + 1 && i.rect[1] + i.rect[3] <= screen[3] + 1;
    for (const label of ['OK', 'Cancel', 'Apply']) {
      const b = w.items.find((i) => i.kind === 'button' && i.label.replace(/&/g, '') === label);
      check(`${name}: ${section} dialog's "${label}" in sight`, inSight(b), b ? JSON.stringify(b.rect) : 'none');
    }
    for (const arrow of ['previousButton', 'nextButton']) {
      const b = w.items.find((i) => i.name === arrow);
      check(`${name}: ${section} dialog's ${arrow} in sight`, inSight(b), b ? JSON.stringify(b.rect) : 'none');
    }
    const l = await layout(logName);
    if (!l) {
      note(`${name}: ${section} dialog fits the page, laid out as before (${JSON.stringify(w.geometry)})`);
    } else {
      check(`${name}: ${section} dialog's content doesn't move sideways`, l.sideways === 0, `sideways ${l.sideways}, up and down ${l.upAndDown}`);
      check(`${name}: ${section} dialog as high as the page where its content scrolls up and down`, l.upAndDown === 0 || l.rect[3] >= screen[3] - 50,
        `height ${l.rect[3]} of ${Math.round(screen[3])}, up and down ${l.upAndDown}`);
    }
    await shot(`${section}-0`);
    if (l && l.upAndDown > 0) {
      const xm = l.rect[0] + l.rect[2] / 2;
      await slide([xm, l.rect[1] + l.rect[3] * 0.6], [xm, l.rect[1] + 20]);
      await shot(`${section}-1-slid`);
    }
    const cancel = w.items.find((i) => i.kind === 'button' && i.label.replace(/&/g, '') === 'Cancel');
    if (cancel && inSight(cancel)) await tap(center(cancel.rect), 1500);
    const after = await targets();
    const open = after && after.windows.some((x) => (x.widget ?? '').includes(widgetClass));
    check(`${name}: ${section} dialog closes by a tap on Cancel`, Boolean(cancel) && !open);
    if (open) {
      await page.keyboard.press('Escape');
      await wait(1500);
    }
  }

  // ---------------------------------------------------------------- Page settings
  if (wanted('page')) {
  await dispatch('page-settings');
  await wait(3000);
  l = await layout('PageSettings');
  if (!l) {
    // it fits this page: laid out as on a desktop screen (WebDialogFit changes only a dialog larger than the page)
    note(`${name}: Page settings fits the page, laid out as before`);
    await shot('page-0-fits');
    await tapTarget('Page settings', 'Cancel');
  }
  if (l) {
    check(`${name}: Page settings is inside the page`, insideX(l.rect, screen), JSON.stringify(l.rect));
    check(`${name}: Page settings, nothing past the right edge`, l.sideways === 0, `sideways ${l.sideways}, up and down ${l.upAndDown}`);
    if (d.upright) {
      check(`${name}: Page settings upright, the margins under the page size`,
        l.marginsGroup[1] >= l.sizeGroup[1] + l.sizeGroup[3] - 1 && Math.abs(l.marginsGroup[0] - l.sizeGroup[0]) <= 2,
        `size ${JSON.stringify(l.sizeGroup)} margins ${JSON.stringify(l.marginsGroup)}`);
    }
    for (const t of ['OK', 'Cancel', 'Apply to all parts', 'Reset all page settings to default']) {
      const b = button(l, t);
      check(`${name}: Page settings' "${t}" in sight`, Boolean(b) && insideFully(b.rect, l.rect) && insideFully(b.rect, screen), b ? JSON.stringify(b.rect) : 'none');
    }
    await shot('page-0');
    if (l.upAndDown > 0) {
      const xm = l.rect[0] + l.rect[2] / 2;
      await slide([xm, l.rect[1] + l.rect[3] * 0.6], [xm, l.rect[1] + 20]);
      await shot('page-1-slid');
    }
    await close(await layout('PageSettings'));
  }
  }

  // ---------------------------------------------------------------- Master palette
  if (wanted('master')) {
  await dispatch('masterpalette');
  await wait(3500);
  l = await layout('MasterPalette');
  check(`${name}: the Master palette logs its layout`, Boolean(l));
  if (l) {
    check(`${name}: the Master palette is inside the page`, insideX(l.rect, screen), JSON.stringify(l.rect));
    check(`${name}: the Master palette ${d.upright ? 'upright starts on its list alone' : 'on its side has the list and a palette side by side'}`,
      d.upright ? l.narrow && l.list.shown && !l.page.shown : !l.narrow && l.list.shown && l.page.shown,
      JSON.stringify({ narrow: l.narrow, list: l.list.shown, page: l.page.shown }));
    check(`${name}: the Master palette's rows at least 44 CSS px`, l.list.first[3] * SCALE >= 44 - 0.5, `${l.list.first[3]} logical`);
    check(`${name}: the Master palette, nothing past the right edge`, l.sideways === 0, `sideways ${l.sideways}`);
    await shot('master-0');
    const L = l.list;
    const x = L.rect[0] + Math.min(L.rect[2] / 2, 120);
    if (L.scrollMax > 0) {
      await slide([x, L.rect[1] + L.rect[3] - 20], [x, L.rect[1] + 30]);
      const m = await layout('MasterPalette');
      check(`${name}: a slide moves the Master palette's list and doesn't change its palette`, m.list.scroll > L.scroll && m.list.currentRow === L.currentRow,
        `${L.scroll} -> ${m.list.scroll}, ${L.current} -> ${m.list.current}`);
    } else {
      note(`${name}: the Master palette's list fits, nothing to slide`);
    }
    for (const [row, label] of [[1, 'key'], [2, 'time']]) {
      const at = await rowInSight('MasterPalette', row);
      if (!at) {
        check(`${name}: the Master palette's ${label} signature row in sight`, false);
        continue;
      }
      await tap(at, 1800);
      const p = await layout('MasterPalette');
      check(`${name}: a tap opens the ${label} signature editor`, p.list.currentRow === row && p.page.shown && (!d.upright || (!p.list.shown && p.bar.shown)), `${p.list.current}`);
      check(`${name}: the ${label} signature editor, nothing past the right edge`, p.sideways === 0, `sideways ${p.sideways}, up and down ${p.upAndDown}, page min ${JSON.stringify(p.page.min)}, splitters ${JSON.stringify(p.splitters)}`);
      await shot(`master-${label}`);
      if (p.upAndDown > 0) {
        const xm = p.rect[0] + p.rect[2] / 2;
        await slide([xm, p.rect[1] + p.rect[3] * 0.7], [xm, p.rect[1] + 40]);
        await shot(`master-${label}-slid`);
        await slide([xm, p.rect[1] + 60], [xm, p.rect[1] + p.rect[3] - 20]);
      }
      if (d.upright && p.bar.shown) await tap(center(p.bar.back), 1300);
    }
    await page.keyboard.press('Escape');
    await wait(1200);
  }
  }

  // Style last: opening each of its pages makes its Qt Quick views, one WebGL context each, and in this emulation
  // the oldest context (the main window's) is then lost (Chrome keeps 16), the same as on a desktop screen
  // ---------------------------------------------------------------- Style
  if (wanted('style')) {
  await dispatch('edit-style');
  await wait(3500);
  l = await layout('EditStyle');
  check(`${name}: Style logs its layout`, Boolean(l));
  if (l) {
    // lote J: the list and the page take turns upright and on the Android tablet on its side (the log's "alone")
    const alone = l.alone ?? l.narrow;
    const alonePlanned = d.upright || name === 'tab-land';
    check(`${name}: Style's list and page ${alonePlanned ? 'take turns' : 'side by side'}`, alone === alonePlanned, JSON.stringify({ alone, narrow: l.narrow }));
    check(`${name}: Style is inside the page`, insideX(l.rect, screen), JSON.stringify(l.rect));
    check(`${name}: Style ${alone ? 'starts on its list of pages alone' : 'on its side has the list and a page side by side'}`,
      alone ? l.list.shown && !l.page.shown : l.list.shown && l.page.shown,
      JSON.stringify({ narrow: l.narrow, list: l.list.shown, page: l.page.shown }));
    check(`${name}: Style, nothing past the right edge on the list`, l.sideways === 0, `sideways ${l.sideways}`);
    check(`${name}: Style's rows at least 44 CSS px`, l.list.first[3] * SCALE >= 44 - 0.5, `${l.list.first[3]} logical, pitch ${l.list.pitch}`);
    for (const t of ['OK', 'Cancel']) {
      const b = button(l, t);
      check(`${name}: Style's ${t} in sight`, Boolean(b) && insideFully(b.rect, l.rect) && insideFully(b.rect, screen), b ? JSON.stringify(b.rect) : 'none');
    }
    await shot('style-0');

    // a slide on the list moves it and doesn't change the page
    const L = l.list;
    const x = L.rect[0] + Math.min(L.rect[2] / 2, 120);
    await slide([x, L.rect[1] + L.rect[3] - 20], [x, L.rect[1] + 30]);
    let m = await layout('EditStyle');
    check(`${name}: a slide moves Style's list`, m.list.scroll > L.scroll, `${L.scroll} -> ${m.list.scroll} of ${m.list.scrollMax}`);
    check(`${name}: a slide doesn't change Style's page`, m.list.currentRow === L.currentRow && (!alone || !m.page.shown),
      `${L.current} -> ${m.list.current}, page shown ${m.page.shown}`);
    await shot('style-1-slid');
    for (let k = 0; k < 8 && m.list.scroll < m.list.scrollMax; k++) {
      await slide([x, L.rect[1] + L.rect[3] - 20], [x, L.rect[1] + 30], 600);
      m = await layout('EditStyle');
    }
    check(`${name}: Style's list reaches its end ("${m.list.last}") by slides`, m.list.scroll === m.list.scrollMax, `${m.list.scroll} of ${m.list.scrollMax}`);
    check(`${name}: Style's page still the same after the slides`, m.list.currentRow === L.currentRow, m.list.current);

    // the last page by a tap
    const lastY = m.list.first[1] + (m.list.rows - 1) * m.list.pitch + m.list.first[3] / 2;
    await tap([x, lastY], 1800);
    m = await layout('EditStyle');
    check(`${name}: a tap opens "${m.list.last}"`, m.list.current === m.list.last && m.page.shown && (!alone || (!m.list.shown && m.bar.shown && m.bar.title === m.list.last)),
      JSON.stringify({ current: m.list.current, page: m.page.shown, list: m.list.shown, bar: m.bar }));
    await shot('style-2-last');
    if (alone) {
      check(`${name}: the back arrow is a finger's size and named`, m.bar.back[2] * SCALE >= 44 && m.bar.back[3] * SCALE >= 44 && m.bar.backName === 'Back', JSON.stringify(m.bar));
      await tap(center(m.bar.back), 1500);
      const b = await layout('EditStyle');
      check(`${name}: the back arrow brings Style's list back`, b.list.shown && !b.page.shown && !b.bar.shown, JSON.stringify({ list: b.list.shown, page: b.page.shown }));
    }

    // every page by a tap
    const sideways = [];
    let opened = 0;
    let shotMissing = false;
    for (let row = 0; row < m.list.rows; row++) {
      const at = await rowInSight('EditStyle', row);
      if (!at) {
        const last = await layout('EditStyle');
        check(`${name}: Style's row ${row} in sight`, false, last ? JSON.stringify({ list: last.list.rect, first: last.list.first, scroll: last.list.scroll, upAndDown: last.upAndDown, sideways: last.sideways }) : '');
        if (!shotMissing) {
          shotMissing = true;
          await shot(`style-row-${row}-missing`);
        }
        continue;
      }
      await tap(at, 1300);
      const p = await layout('EditStyle');
      if (p.list.currentRow === row && p.page.shown) opened++;
      if (p.sideways > 0 || p.page.innerSideways > 0) sideways.push(`${p.list.current} ${p.sideways}${p.page.innerSideways ? `+${p.page.innerSideways}` : ''}`);
      const okB = button(p, 'OK');
      if (!okB || !insideFully(okB.rect, screen)) check(`${name}: OK in sight on "${p.list.current}"`, false, okB ? JSON.stringify(okB.rect) : 'none');
      // STYLE_SHOTS=1: every page (lote J), else one in nine
      if (!alone && process.env.STYLE_SHOTS) await shot(`style-page-${row}`);
      if (alone && p.bar.shown) {
        if (row % 9 === 0 || process.env.STYLE_SHOTS) await shot(`style-page-${row}`);
        await tap(center(p.bar.back), 1100);
      }
    }
    check(`${name}: each of Style's ${m.list.rows} pages opens by a tap`, opened === m.list.rows, `${opened} of ${m.list.rows}`);
    note(`${name}: Style's pages that still move sideways (logical px, + inside the page): ${sideways.length ? sideways.join('; ') : 'none'}`);
    await close(await layout('EditStyle'));
  }
  }

  check(`${name}: no page error`, errors.length === 0, errors.join(' | '));
  writeFileSync(join(outDir, `${name}-console.log`), log.join('\n'));
  await context.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok);
writeFileSync(join(outDir, 'results.json'), JSON.stringify({ results, notes }, null, 2));
console.log(`\n${results.length - failed.length} of ${results.length} passed`);
process.exit(failed.length ? 1 : 0);
