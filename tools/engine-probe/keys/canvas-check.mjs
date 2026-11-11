// Item 2e2 of docs/PARIDADE.md: Preferences > Canvas, the effect of each option, against the real app.
//
// The real app is run by keys/canvas-real.ps1, once per option, with the option set in its MuseScore4.ini for that
// run only (the keys and values the web's dialog writes, checked here in "dialog"), the same score
// (tests/fixtures/canvas/triumph.mscz, the Triumph demo of MuseScore, three pages, saved by 4.7.6) and the same
// wheel turns; it leaves screenshots in <real>/<case>. This script does the same on the web, in real Chrome at
// 1600×1000 with a mouse, one browser profile per case with the same lines in the kept MuseScore4.ini, and reads
// both apps' screenshots the same way: where the pages are in the score's view (the page's near-white against
// the grey around it), so that the arrangement can be compared between two windows of different sizes.
// The zoom is read on the web from what the app reports for each Ctrl+wheel turn (globalThis.parityWheel.last,
// item 5g: a = the scaling before, b = after), and in the real app from its zoom field (the numbers below, read
// from the screenshots).
//   dialog     Preferences > Canvas: each option changed in the dialog and OK; the kept MuseScore4.ini has the
//              real app's keys with these values; Cancel writes nothing
//   defaults   100 %; one Ctrl+wheel notch out is 2^(-1/6) (89 %), 12 notches 25 %; 60 notches down go past the
//              last page (grey below it)
//   zoom150    zoomDefaultLevel=150 and zoomPrecisionMouse=3: the score opens at 150 %, a notch is 2^(1/3) (119 %)
//   vertical   verticalOrientation=true: at 25 % the pages are one under the other (side by side by default)
//   limit      limitScrollArea=true: 60 notches down stop at the page's bottom, and at 25 % the pages sit in the
//              middle of the view
//   pagewidth, wholepage, twopages, twopagesv   zoomDefaultType=1, 2, 3, and 3 with the vertical orientation:
//              the page as wide as the view, as high, two pages as high (two pages one under the other as high)
//   proximity  selectionProximity: a click a few pixels right of a note head selects it with a large proximity
//              and not with the default (2)
// Usage: node tools/engine-probe/keys/canvas-check.mjs <outDir> [real screenshots dir] [case ...]
// Expects `npm run dev:wasm` on port 8091.
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/canvas-check');
const realDir = process.argv[3] && process.argv[3] !== '-' ? resolve(process.argv[3]) : null;
const ALL = ['dialog', 'defaults', 'zoom150', 'vertical', 'limit', 'pagewidth', 'wholepage', 'twopages', 'twopagesv', 'proximity'];
const cases = process.argv.length > 4 ? process.argv.slice(4) : ALL;
// The zoom's percentages need the scaling of 100 %, which "defaults" measures first
if (!cases.includes('defaults') && cases.some((c) => !['dialog', 'proximity'].includes(c))) cases.unshift('defaults');
mkdirSync(outDir, { recursive: true });
const SCORE = resolve('tests/fixtures/canvas/triumph.mscz');
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const INI_KEY = 'kept-file:/home/web_user/.config/MuseScore/MuseScore4.ini';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

// The same lines canvas-real.ps1 gives the real app
const INI = {
  defaults: [],
  zoom150: ['canvas\\zoomDefaultLevel=150', 'canvas\\zoomPrecisionMouse=3'],
  vertical: ['canvas\\scroll\\verticalOrientation=true'],
  limit: ['canvas\\scroll\\limitScrollArea=true'],
  pagewidth: ['canvas\\zoomDefaultType=1'],
  wholepage: ['canvas\\zoomDefaultType=2'],
  twopages: ['canvas\\zoomDefaultType=3'],
  twopagesv: ['canvas\\zoomDefaultType=3', 'canvas\\scroll\\verticalOrientation=true'],
};
const iniText = (lines) => (lines.length ? `[ui]\n${lines.join('\n')}\n` : '');

// The score's view: on the web in 1600×1000 (CSS pixels); in the real app's window, maximized (physical pixels)
const VIEW = { web: { x0: 302, y0: 180, x1: 1598, y1: 968 }, real: { x0: 388, y0: 183, x1: 1926, y1: 990 } };
const AT = [950, 575]; // the web's view, its middle

// Places on the web, 1600×1000: Edit, Preferences…, the dialog's Canvas page and its fields, OK and Cancel
const EDIT = [60, 55];
const PREFERENCES = [117, 509];
const CANVAS_PAGE = [440, 321];
const ZOOM_TYPE = [934, 296];
const ZOOM_LEVEL = [1075, 296];
const PRECISION = [850, 338];
const VERTICAL = [621, 476];
const HORIZONTAL = [621, 444];
const LIMIT = [621, 508];
const PROXIMITY = [850, 614];
const OK = [1009, 824];
const CANCEL = [1153, 824];

const browser = await chromium.launch({
  channel: 'chrome',
  headless: process.env.HEADED !== '1',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

// A page that only decodes PNGs (both apps' screenshots) into pixels
const decoder = await (await browser.newContext()).newPage();
async function pixels(png) {
  return decoder.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    return { width: img.width, height: img.height, data: Array.from(g.getImageData(0, 0, img.width, img.height).data) };
  }, `data:image/png;base64,${png.toString('base64')}`);
}

// Where the pages are in the view: the columns and rows that are mostly page (anything but the grey around the
// pages, 188,193,204 in both apps), as runs, in fractions of the view (0 the left or top edge, 1 the right or
// bottom one)
function pageRuns(img, v) {
  const isPage = (x, y) => {
    const i = (y * img.width + x) * 4;
    const [r, g, b] = [img.data[i], img.data[i + 1], img.data[i + 2]];
    return !(Math.abs(r - 188) < 6 && Math.abs(g - 193) < 6 && Math.abs(b - 204) < 6);
  };
  // Lines k of n (columns or rows) with more than share of the other direction's [from, to) being page
  const runs = (n, from, to, at, share) => {
    const out = [];
    let start = -1;
    for (let k = 0; k <= n; k++) {
      let count = 0;
      let all = 0;
      if (k < n) for (let j = from; j < to; j += 2, all++) if (at(k, j)) count++;
      const on = k < n && count > all * share;
      if (on && start < 0) start = k;
      if (!on && start >= 0) {
        if (k - start > 3) out.push([start / n, k / n]);
        start = -1;
      }
    }
    return out;
  };
  const w = v.x1 - v.x0;
  const h = v.y1 - v.y0;
  const col = (k, j) => isPage(v.x0 + k, v.y0 + j);
  const row = (k, j) => isPage(v.x0 + j, v.y0 + k);
  const extent = (r, n) => (r.length ? [Math.floor(r[0][0] * n), Math.ceil(r[r.length - 1][1] * n)] : [0, n]);
  // Where anything is (columns with a little page), then the rows that are page across that, then the columns
  // that are page down those rows
  // (not the thin things at the view's edges: a scroll bar)
  const anyX = extent(runs(w, 0, h, col, 0.05).filter(([a, b]) => b - a > 0.02), w);
  const y = runs(h, anyX[0], anyX[1], row, 0.5);
  const yExt = extent(y, h);
  const x = runs(w, yExt[0], yExt[1], col, 0.5);
  return { x, y };
}
const fmt = (r) => r.map(([a, b]) => `${a.toFixed(3)}–${b.toFixed(3)}`).join(', ');
const span = (runs) => (runs.length ? runs[runs.length - 1][1] - runs[0][0] : 0);
const near = (a, b, tol) => Math.abs(a - b) <= tol;
// One column of pages, taller than one page (a page is 1.29 times as high as wide; the gap between two pages one
// under the other is a pixel or two at these zooms, too thin to count)
const column = (r, v) => r.x.length === 1 && (span(r.y) * (v.y1 - v.y0)) / (span(r.x) * (v.x1 - v.x0)) > 1.5;

async function realRuns(name, shot) {
  if (!realDir) return null;
  const file = join(realDir, name, `${shot}.png`);
  if (!existsSync(file)) return null;
  return pageRuns(await pixels(readFileSync(file)), VIEW.real);
}

// One browser profile with these lines in the kept MuseScore4.ini, the page loaded and the score open
async function open(name, lines) {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, locale: 'en-US' });
  await context.addInitScript(({ key, text }) => {
    try {
      if (text && !localStorage.getItem(key)) localStorage.setItem(key, text);
    } catch (e) {
      // no storage
    }
  }, { key: INI_KEY, text: iniText(lines) });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE, { waitUntil: 'commit' });
  await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
  await page.waitForTimeout(1500);
  await page.locator('#file').setInputFiles(SCORE);
  await page.waitForFunction(() => document.querySelector('#status').textContent === 'triumph.mscz', null, { timeout: 60_000 });
  await page.waitForTimeout(3000);
  const t = {
    page, errors, context,
    async shot(shot) {
      const png = await page.screenshot({ path: join(outDir, `${name}-${shot}.png`), scale: 'css' });
      return pageRuns(await pixels(png), VIEW.web);
    },
    // Notches of the wheel at the view's middle, one event each (deltaY 100, which the page reads as the system's
    // 120 per notch: wheelDeltaY), with Ctrl or Shift held; what the app did with the first and the last
    async wheel(notches, mod = null, wait = 900) {
      await page.mouse.move(...AT);
      if (mod) await page.keyboard.down(mod);
      let first = null;
      for (let i = 0; i < Math.abs(notches); i++) {
        await page.evaluate(() => { if (globalThis.parityWheel) globalThis.parityWheel.last = null; });
        await page.mouse.wheel(0, notches > 0 ? -100 : 100);
        await page.waitForTimeout(120);
        if (!i) first = await page.evaluate(() => globalThis.parityWheel?.last ?? null);
      }
      if (mod) await page.keyboard.up(mod);
      await page.waitForTimeout(wait);
      const last = await page.evaluate(() => globalThis.parityWheel?.last ?? null);
      return first && last ? { ...last, a: first.a } : last;
    },
    async click([x, y], wait = 600) {
      await page.mouse.click(x, y);
      await page.waitForTimeout(wait);
    },
    keptIni: () => page.evaluate((key) => localStorage.getItem(key) ?? '', INI_KEY),
    close: () => context.close(),
  };
  return t;
}

let s100 = null; // the scaling of 100 %, from "defaults"
const pct = (s) => (s100 ? Math.round((s / s100) * 100) : null);

for (const name of cases) {
  console.log(`--- ${name}`);
  if (name === 'dialog') {
    const t = await open(name, []);
    // Cancel: nothing written
    await t.click(EDIT, 800);
    await t.click(PREFERENCES, 3000);
    await t.click(CANVAS_PAGE, 1200);
    await t.click(VERTICAL);
    await t.click(CANCEL, 1500);
    check('dialog: Cancel writes nothing', !(await t.keptIni()).includes('canvas'), JSON.stringify(await t.keptIni()));
    // Each option changed, then OK
    await t.click(EDIT, 800);
    await t.click(PREFERENCES, 3000);
    await t.click(CANVAS_PAGE, 1200);
    await t.page.screenshot({ path: join(outDir, 'dialog-before.png'), scale: 'css' });
    await t.click(VERTICAL);
    await t.click(LIMIT);
    for (const [field, value] of [[PROXIMITY, '6'], [PRECISION, '3'], [ZOOM_LEVEL, '150']]) {
      await t.click(field, 300);
      await t.page.keyboard.press('Control+a');
      await t.page.keyboard.type(value, { delay: 40 });
      await t.page.keyboard.press('Tab');
      await t.page.waitForTimeout(400);
    }
    await t.page.screenshot({ path: join(outDir, 'dialog-set.png'), scale: 'css' });
    await t.click(OK, 1500);
    const ini = await t.keptIni();
    const want = ['canvas\\misc\\selectionProximity=6', 'canvas\\scroll\\limitScrollArea=true', 'canvas\\scroll\\verticalOrientation=true',
      'canvas\\zoomDefaultLevel=150', 'canvas\\zoomPrecisionMouse=3'];
    check('dialog: OK writes the real app\'s keys under [ui]', ini.startsWith('[ui]') && want.every((l) => ini.includes(l)), JSON.stringify(ini));
    // The zoom type: Page width, from the list
    await t.click(EDIT, 800);
    await t.click(PREFERENCES, 3000);
    await t.click(CANVAS_PAGE, 1200);
    await t.click(ZOOM_TYPE, 800);
    await t.page.screenshot({ path: join(outDir, 'dialog-zoomtypes.png'), scale: 'css' });
    await t.page.keyboard.press('ArrowDown');
    await t.page.keyboard.press('Enter');
    await t.page.waitForTimeout(500);
    await t.click(HORIZONTAL);
    await t.click(OK, 1500);
    const ini2 = await t.keptIni();
    check('dialog: Page width writes zoomDefaultType=1, Horizontal verticalOrientation=false',
      ini2.includes('canvas\\zoomDefaultType=1') && ini2.includes('canvas\\scroll\\verticalOrientation=false'), JSON.stringify(ini2));
    check('dialog: no error in the page', !t.errors.length, t.errors.join(' | '));
    await t.close();
    continue;
  }

  if (name === 'proximity') {
    // A click 8 logical pixels right of the first chord symbol's ink (FMA7#5: on the web at 100 %, x 414 to 462,
    // y 343 to 360; in the real app at 100 %, physical pixels, x 547 to 615, y 415 to 440): with the default
    // proximity (2 px: a hit margin of 1) it selects nothing, with 20 (a margin of 10) the chord symbol, which
    // turns the selection's blue. Real app: canvas-real.ps1 prox2 and prox20.
    const blue = (img, [x0, y0, x1, y1]) => {
      let n = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const i = (y * img.width + x) * 4;
        if (img.data[i + 2] > 150 && img.data[i] < 100 && img.data[i + 2] - img.data[i] > 80) n++;
      }
      return n;
    };
    for (const [proximity, selects] of [[2, false], [20, true]]) {
      const t = await open(`${name}${proximity}`, proximity === 2 ? [] : [`canvas\\misc\\selectionProximity=${proximity}`]);
      await t.click([470, 351], 1000);
      const png = await t.page.screenshot({ path: join(outDir, `${name}${proximity}-02-click.png`), scale: 'css' });
      const web = blue(await pixels(png), [405, 338, 470, 365]);
      const realFile = realDir && join(realDir, `prox${proximity}`, '02-click.png');
      const real = realFile && existsSync(realFile) ? blue(await pixels(readFileSync(realFile)), [540, 410, 625, 445]) : null;
      check(`proximity ${proximity}: a click 8 px right of a chord symbol ${selects ? 'selects it' : 'selects nothing'} (real app: the same)`,
        (web > 30) === selects && (real === null || (real > 30) === selects), `blue pixels: web ${web}, real ${real ?? 'none'}`);
      check(`proximity ${proximity}: no error in the page`, !t.errors.length, t.errors.join(' | '));
      await t.close();
    }
    continue;
  }

  const t = await open(name, INI[name]);
  const open1 = await t.shot('01-open');
  const real1 = await realRuns(name, '01-open');
  if (name === 'defaults') {
    const out1 = await t.wheel(-1, 'Control');
    s100 = out1?.a ?? null;
    check('defaults: one Ctrl+wheel notch out is 2^(-1/6), 100 → 89 % (real app: 100 → 89 %)',
      out1 && near(out1.b / out1.a, 2 ** (-1 / 6), 0.002), JSON.stringify(out1));
    await t.wheel(1, 'Control');
    const out12 = await t.wheel(-12, 'Control', 1500);
    check('defaults: 12 notches out, 25 % (real app: 25 %)', out12 && pct(out12.b) === 25, `${pct(out12?.b)} %`);
    const web12 = await t.shot('03-out12');
    const realOut = await realRuns(name, '03-out12');
    check('defaults: at 25 % the pages are side by side, in one row', web12.x.length >= 2 && web12.y.length === 1
      && (!realOut || (realOut.x.length >= 2 && realOut.y.length === 1)), `web x ${fmt(web12.x)} y ${fmt(web12.y)}; real ${realOut ? `x ${fmt(realOut.x)} y ${fmt(realOut.y)}` : 'none'}`);
    await t.wheel(12, 'Control', 1500);
    await t.wheel(-60, null, 1500);
    const down = await t.shot('04-down60');
    const realDown = await realRuns(name, '04-down60');
    // Without the limit, the view goes on past the last page: grey under it
    check('defaults: 60 notches down go past the page (grey under it)', down.y.length && down.y[down.y.length - 1][1] < 0.9
      && (!realDown || (realDown.y.length && realDown.y[realDown.y.length - 1][1] < 0.9)),
    `web y ${fmt(down.y)}; real ${realDown ? `y ${fmt(realDown.y)}` : 'none'}`);
  } else if (name === 'zoom150') {
    const out1 = await t.wheel(-1, 'Control');
    check('zoom150: opens at 150 % (real app: 150 %)', out1 && pct(out1.a) === 150, `${pct(out1?.a)} %`);
    check('zoom150: a notch at precision 3 is 2^(-1/3), 150 → 119 % (real app: 119 %)', out1 && pct(out1.b) === 119 && near(out1.b / out1.a, 2 ** (-1 / 3), 0.002), `${pct(out1?.b)} %`);
    const in1 = await t.wheel(1, 'Control');
    check('zoom150: and back, 150 % (real app: 150 %)', in1 && pct(in1.b) === 150, `${pct(in1?.b)} %`);
  } else if (name === 'vertical') {
    const out12 = await t.wheel(-12, 'Control', 1500);
    check('vertical: 12 notches out, 25 %', out12 && pct(out12.b) === 25, `${pct(out12?.b)} %`);
    const web12 = await t.shot('03-out12');
    const realOut = await realRuns(name, '03-out12');
    check('vertical: at 25 % the pages are one under the other, in one column taller than a page (real app: the same)', column(web12, VIEW.web)
      && (!realOut || column(realOut, VIEW.real)), `web x ${fmt(web12.x)} y ${fmt(web12.y)}; real ${realOut ? `x ${fmt(realOut.x)} y ${fmt(realOut.y)}` : 'none'}`);
  } else if (name === 'limit') {
    await t.wheel(-60, null, 1500);
    const down = await t.shot('04-down60');
    const realDown = await realRuns(name, '04-down60');
    check('limit: 60 notches down stop with the page down to the view\'s bottom (no grey under it)',
      down.y.length === 1 && down.y[0][1] > 0.99 && (!realDown || (realDown.y.length === 1 && realDown.y[0][1] > 0.99)),
      `web y ${fmt(down.y)}; real ${realDown ? `y ${fmt(realDown.y)}` : 'none'}`);
    await t.wheel(120, null, 1500);
    await t.wheel(-12, 'Control', 1500);
    const out = await t.shot('06-out12');
    const realOut = await realRuns(name, '06-out12');
    const middle = (r) => ({ x: (r.x[0][0] + r.x[r.x.length - 1][1]) / 2, y: (r.y[0][0] + r.y[r.y.length - 1][1]) / 2 });
    const mw = out.x.length && out.y.length ? middle(out) : null;
    const mr = realOut && realOut.x.length && realOut.y.length ? middle(realOut) : null;
    check('limit: at 25 % the pages sit in the middle of the view', mw && near(mw.x, 0.5, 0.02) && near(mw.y, 0.5, 0.02)
      && (!realOut || (mr && near(mr.x, 0.5, 0.02) && near(mr.y, 0.5, 0.02))),
    `web ${mw ? `${mw.x.toFixed(3)}, ${mw.y.toFixed(3)}` : '-'}; real ${mr ? `${mr.x.toFixed(3)}, ${mr.y.toFixed(3)}` : 'none'}`);
  } else {
    // The default zoom types: the page as wide as the view (page width), the page as high (whole page, two
    // pages: the height is what limits it in both windows), two pages one under the other as high (vertical)
    const what = {
      pagewidth: (r) => ({ value: r.x.length ? r.x[0][1] - r.x[0][0] : 0, label: 'the page\'s width in the view' }),
      wholepage: (r) => ({ value: r.y.length ? r.y[0][1] - r.y[0][0] : 0, label: 'the page\'s height in the view' }),
      twopages: (r) => ({ value: r.y.length ? r.y[0][1] - r.y[0][0] : 0, label: 'the page\'s height in the view' }),
      twopagesv: (r) => ({ value: span(r.y), label: 'the two pages\' height in the view' }),
    }[name](open1);
    const real = real1 ? { pagewidth: (r) => (r.x.length ? r.x[0][1] - r.x[0][0] : 0), wholepage: (r) => (r.y.length ? r.y[0][1] - r.y[0][0] : 0),
      twopages: (r) => (r.y.length ? r.y[0][1] - r.y[0][0] : 0), twopagesv: (r) => span(r.y) }[name](real1) : null;
    check(`${name}: ${what.label} as in the real app`, what.value > 0.9 && (real === null || near(what.value, real, 0.015)),
      `web ${what.value.toFixed(3)} (x ${fmt(open1.x)} y ${fmt(open1.y)}); real ${real === null ? 'none' : `${real.toFixed(3)} (x ${fmt(real1.x)} y ${fmt(real1.y)})`}`);
    if (name === 'twopagesv') {
      check('twopagesv: the pages one under the other', column(open1, VIEW.web) && (!real1 || column(real1, VIEW.real)),
        `web x ${fmt(open1.x)} y ${fmt(open1.y)}; real ${real1 ? `x ${fmt(real1.x)} y ${fmt(real1.y)}` : 'none'}`);
    }
    if (name === 'twopages') {
      check('twopages: two pages side by side', open1.x.length >= 2 && (!real1 || real1.x.length >= 2), `web x ${fmt(open1.x)}`);
    }
    const z = await t.wheel(-1, 'Control');
    console.log(`      ${name}: opened at ${pct(z?.a)} %`);
  }
  check(`${name}: no error in the page`, !t.errors.length, t.errors.join(' | '));
  await t.close();
}

writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
