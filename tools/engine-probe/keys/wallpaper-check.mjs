// Item 2e2b2 of docs/PARIDADE.md: Preferences > Appearance, the images (wallpapers) of the page and of the background,
// against the real app (keys/wallpaper-real.ps1).
//
// On the web, in real Chrome at 1600×1000, one browser profile per case, with tests/fixtures/canvas/triumph.mscz:
//   picker    the folder button next to the page's "Image" asks Chrome's picker (showOpenFilePicker, stood in for here)
//             with the field's filter; Cancel leaves the field empty
//   dialog    the page's and the background's images picked by the folder buttons (through a file input: the
//             page's way where there is no showOpenFilePicker, which Playwright can fill), then OK: what is written,
//             what is kept in IndexedDB, the screen; then the page loaded again in the same profile, and the score
//             opened again: the images are still there (kept between visits)
//   paper     the app's own paper5.png and background1.png, picked the same way
// The screenshots of both apps are read the same way: the mean color of a strip of the page's top margin and of a
// strip of the background above the pages, and the width of one stripe of the test image in the background strip.
// Usage: node tools/engine-probe/keys/wallpaper-check.mjs <outDir> [real screenshots dir | -] [case ...]
// Expects `npm run dev:wasm` on port 8091.
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/wallpaper-check');
const realDir = process.argv[3] && process.argv[3] !== '-' ? resolve(process.argv[3]) : null;
const ALL = ['picker', 'dialog', 'paper'];
const cases = process.argv.length > 4 ? process.argv.slice(4) : ALL;
mkdirSync(outDir, { recursive: true });
const SCORE = resolve('tests/fixtures/canvas/triumph.mscz');
const PAGE_IMAGE = resolve('tests/fixtures/wallpapers/page-stripes.png');
const BACKGROUND_IMAGE = resolve('tests/fixtures/wallpapers/background-stripes.png');
const WALLPAPERS = 'C:/Program Files/MuseScore 4/wallpapers';
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const INI_KEY = 'kept-file:/home/web_user/.config/MuseScore/MuseScore4.ini';

const PAGE_STRIPES = [[0xf0, 0xd0, 0xd0], [0xd0, 0xf0, 0xd0], [0xd0, 0xd0, 0xf0], [0xf0, 0xf0, 0xc0]];
const BACKGROUND_STRIPES = [[0x80, 0x30, 0x30], [0x30, 0x80, 0x30], [0x30, 0x30, 0x80], [0x80, 0x80, 0x30]];
const meanOf = (colors) => [0, 1, 2].map((i) => colors.reduce((s, c) => s + c[i], 0) / colors.length);

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

// Places that are the same thing in both windows: the web's in CSS pixels at 1600×1000, the real app's (maximized,
// the screen at 125 %) in physical pixels. [x0, y0, x1, y1]
const PLACES = {
  page: { web: [500, 196, 1100, 222], real: [600, 205, 1500, 245] }, // the page's top margin, above the title
  background: { web: [320, 179, 1590, 188], real: [420, 184, 1900, 197] }, // the background above the pages
};
const SCALE = { web: 1, real: 1.25 }; // physical pixels per logical pixel

// Places on the web, 1600×1000: Edit, Preferences…, the Appearance page, OK and Cancel; on the Appearance page
// scrolled to its end (12 notches down at 900,600), the page's Image and its folder button, the background's
const EDIT = [60, 55];
const PREFERENCES = [117, 509];
const APPEARANCE = [440, 285];
const OK = [1009, 824];
const CANCEL = [1153, 824];
const PAGE_IMAGE_RADIO = [621, 358];
const PAGE_FOLDER = [1066, 358];
const BACKGROUND_IMAGE_RADIO = [621, 511];
const BACKGROUND_FOLDER = [1066, 511];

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
const at = (img, x, y) => {
  const i = (y * img.width + x) * 4;
  return [img.data[i], img.data[i + 1], img.data[i + 2]];
};
function mean(img, [x0, y0, x1, y1]) {
  const s = [0, 0, 0];
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const c = at(img, x, y);
    for (let i = 0; i < 3; i++) s[i] += c[i];
    n++;
  }
  return s.map((v) => v / n);
}
// The runs of one color along the middle row of a strip: the widths of the stripes drawn (the inner ones)
function stripeWidths(img, [x0, y0, x1, y1], palette) {
  const y = Math.floor((y0 + y1) / 2);
  const nearest = (c) => {
    let best = -1;
    let bestD = 60;
    palette.forEach((p, i) => {
      const d = Math.abs(c[0] - p[0]) + Math.abs(c[1] - p[1]) + Math.abs(c[2] - p[2]);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    return best;
  };
  const runs = [];
  let cur = null;
  let len = 0;
  for (let x = x0; x < x1; x++) {
    const k = nearest(at(img, x, y));
    if (k === cur) {
      len++;
    } else {
      if (cur !== null) runs.push({ k: cur, len });
      cur = k;
      len = 1;
    }
  }
  if (cur !== null) runs.push({ k: cur, len });
  const inner = runs.slice(1, -1).filter((r) => r.k >= 0);
  const widths = inner.map((r) => r.len).sort((a, b) => a - b);
  const order = inner.slice(0, 8).map((r) => r.k).join('');
  return { median: widths.length ? widths[Math.floor(widths.length / 2)] : 0, order, count: inner.length };
}
const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const near = (a, b, tol) => a && b && a.every((v, i) => Math.abs(v - b[i]) <= tol);

async function readShot(file) {
  return existsSync(file) ? pixels(readFileSync(file)) : null;
}
function measure(app, img, palette) {
  if (!img) return null;
  const out = { page: mean(img, PLACES.page[app]), background: mean(img, PLACES.background[app]) };
  if (palette) {
    const s = stripeWidths(img, PLACES.background[app], palette);
    out.stripe = s.median / SCALE[app];
    out.order = s.order;
  }
  return out;
}
const fmt = (m) => (m ? `page ${hex(m.page)}, background ${hex(m.background)}${m.stripe !== undefined ? `, a stripe ${m.stripe} logical px, order ${m.order}` : ''}` : 'none');

// One browser profile (a persistent one, so a reload is a second visit with the same storage), the page loaded and
// the score open. `picker`: 'input' takes Chrome's showOpenFilePicker away (the page then uses a file input, which
// Playwright fills); 'record' stands in for it, keeps the options and answers as a cancel.
async function open(name, { picker = 'input', profile = join(outDir, name, 'profile') } = {}) {
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chrome',
    headless: process.env.HEADED !== '1',
    viewport: { width: 1600, height: 1000 },
    locale: 'en-US',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
  });
  await context.addInitScript((mode) => {
    if (mode === 'input') {
      delete window.showOpenFilePicker;
      window.showOpenFilePicker = undefined;
    } else if (mode === 'record') {
      window.parityPickerCalls = [];
      window.showOpenFilePicker = async (options) => {
        window.parityPickerCalls.push(JSON.parse(JSON.stringify(options)));
        throw new DOMException('The user aborted a request.', 'AbortError');
      };
    }
  }, picker);
  const page = context.pages()[0] ?? await context.newPage();
  const errors = [];
  const log = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => log.push(m.text()));
  const t = {
    page, errors, log, context,
    async load() {
      await page.goto(BASE, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(1500);
      await page.locator('#file').setInputFiles(SCORE);
      await page.waitForFunction(() => document.querySelector('#status').textContent === 'triumph.mscz', null, { timeout: 60_000 });
      await page.waitForTimeout(3000);
    },
    shot: (shot) => page.screenshot({ path: join(outDir, name, `${shot}.png`), scale: 'css' }),
    async click([x, y], wait = 600) {
      await page.mouse.click(x, y);
      await page.waitForTimeout(wait);
    },
    async wheel([x, y], notches) {
      await page.mouse.move(x, y);
      for (let i = 0; i < Math.abs(notches); i++) {
        await page.mouse.wheel(0, notches > 0 ? -100 : 100);
        await page.waitForTimeout(80);
      }
      await page.waitForTimeout(800);
    },
    async appearanceEnd() {
      await t.click(EDIT, 800);
      await t.click(PREFERENCES, 3000);
      await t.click(APPEARANCE, 1500);
      await t.wheel([900, 600], -12);
    },
    // A click on a folder button, answered by the file input with this file; the accept the page gave it
    async pick(folder, file) {
      const chooser = page.waitForEvent('filechooser', { timeout: 10_000 });
      await page.mouse.click(folder[0], folder[1]);
      const fc = await chooser;
      const accept = await fc.element().getAttribute('accept');
      await fc.setFiles(file);
      await page.waitForTimeout(2500);
      return accept;
    },
    keptIni: () => page.evaluate((key) => localStorage.getItem(key) ?? '', INI_KEY),
    keptPicks: () => page.evaluate(() => new Promise((resolve) => {
      const r = indexedDB.open('kept-picked-files');
      r.onerror = () => resolve(null);
      r.onsuccess = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains('files')) {
          resolve([]);
          return;
        }
        const g = db.transaction('files').objectStore('files').getAll();
        g.onsuccess = () => resolve(g.result.map((x) => ({ path: x.path, size: x.size, name: x.name })));
        g.onerror = () => resolve(null);
      };
    })),
    close: () => context.close(),
  };
  mkdirSync(join(outDir, name), { recursive: true });
  return t;
}

const wallpaperLines = (ini) => ini.split('\n').map((l) => l.trim()).filter((l) => /^canvas\\(foreground|background)\\(useColor|wallpaper)=/.test(l));

async function compare(name, webShot, realShots, palettes) {
  const web = measure('web', await readShot(join(outDir, name, `${webShot}.png`)), palettes?.background);
  console.log(`      web:  ${fmt(web)}`);
  const out = { web };
  for (const [label, file] of realShots) {
    const real = realDir ? measure('real', await readShot(join(realDir, file)), palettes?.background) : null;
    if (!real) continue;
    out[label] = real;
    console.log(`      real (${label}): ${fmt(real)}`);
    check(`${name}: the page's and the background's mean colors as in the real app (${label})`,
      near(web.page, real.page, 5) && near(web.background, real.background, 5),
      `page web ${hex(web.page)}, real ${hex(real.page)}; background web ${hex(web.background)}, real ${hex(real.background)}`);
    if (palettes) {
      check(`${name}: the background's stripes as wide (in logical pixels) and in the same order as in the real app (${label})`,
        Math.abs(web.stripe - real.stripe) <= 1 && web.order === real.order, `web ${web.stripe} px ${web.order}, real ${real.stripe} px ${real.order}`);
    }
  }
  return out;
}

const report = {};
for (const name of cases) {
  console.log(`--- ${name}`);
  if (name === 'picker') {
    const t = await open(name, { picker: 'record' });
    await t.load();
    await t.appearanceEnd();
    await t.click(PAGE_IMAGE_RADIO, 800);
    await t.click(PAGE_FOLDER, 2000);
    const calls = await t.page.evaluate(() => window.parityPickerCalls);
    await t.shot('01-cancelled');
    const want = { types: [{ description: 'Images', accept: { 'image/*': ['.jpg', '.jpeg', '.png', '.bmp', '.tif', '.tiff'] } }], excludeAcceptAllOption: false, id: 'app-file', startIn: 'pictures' };
    check('picker: the folder button asks Chrome\'s picker with the field\'s filter ("Images", the six suffixes, and All files)',
      calls?.length === 1 && JSON.stringify(calls[0]) === JSON.stringify(want), JSON.stringify(calls));
    await t.click(OK, 1500);
    const lines = wallpaperLines(await t.keptIni());
    check('picker: after Cancel in the picker, no image is written (Image chosen, no path)', !lines.some((l) => l.includes('wallpaper=') && !l.endsWith('=')),
      JSON.stringify(lines));
    check('picker: no error in the page', !t.errors.length, t.errors.join(' | '));
    await t.close();
    continue;
  }
  const files = name === 'paper' ? [`${WALLPAPERS}/paper5.png`, `${WALLPAPERS}/background1.png`] : [PAGE_IMAGE, BACKGROUND_IMAGE];
  const t = await open(name);
  await t.load();
  await t.shot('01-score');
  await t.appearanceEnd();
  await t.click(PAGE_IMAGE_RADIO, 800);
  const accept = await t.pick(PAGE_FOLDER, files[0]);
  await t.shot('03-page-picked');
  await t.click(BACKGROUND_IMAGE_RADIO, 800);
  await t.pick(BACKGROUND_FOLDER, files[1]);
  await t.shot('05-both-picked');
  await t.click(OK, 2500);
  await t.shot('06-score');
  check(`${name}: the file input asks for the field's images`, accept === '.jpg,.jpeg,.png,.bmp,.tif,.tiff', accept);
  const lines = wallpaperLines(await t.keptIni());
  const base = (p) => p.replace(/^.*[\\/]/, '');
  const pageLine = lines.find((l) => l.startsWith('canvas\\foreground\\wallpaper='));
  const bgLine = lines.find((l) => l.startsWith('canvas\\background\\wallpaper='));
  check(`${name}: OK writes the real app's keys: Image (useColor=false) and the picked file's path, for the page and the background`,
    lines.includes('canvas\\foreground\\useColor=false') && lines.includes('canvas\\background\\useColor=false')
    && pageLine?.endsWith(`/${base(files[0])}`) && bgLine?.endsWith(`/${base(files[1])}`), JSON.stringify(lines));
  const kept = await t.keptPicks();
  check(`${name}: the two images are kept in the browser (IndexedDB), under the paths written`,
    kept?.length === 2 && kept.every((k) => lines.some((l) => l.endsWith(`=${k.path}`))), JSON.stringify(kept));
  check(`${name}: no error in the page`, !t.errors.length, t.errors.join(' | '));

  // A second visit: the page loaded again in the same profile, and the score opened again
  t.log.length = 0;
  await t.load();
  await t.shot('07-next-visit');
  const putBack = t.log.find((l) => l.startsWith('[js] picked files put back:')) ?? '';
  check(`${name}: at the next visit the images are put back before the app starts`, kept?.every((k) => putBack.includes(k.path)), putBack);
  const a = measure('web', await readShot(join(outDir, name, '06-score.png')));
  const b = measure('web', await readShot(join(outDir, name, '07-next-visit.png')));
  check(`${name}: the next visit shows the same page and background`, near(a.page, b.page, 1) && near(a.background, b.background, 1), `${fmt(a)} / ${fmt(b)}`);
  await t.close();

  const palettes = name === 'dialog' ? { background: BACKGROUND_STRIPES } : null;
  const realShots = name === 'paper' ? [['paper', 'paper/01-score.png']] : [['dialog', 'dialog/06-score.png'], ['ini', 'stripes/01-score.png']];
  report[name] = await compare(name, '06-score', realShots, palettes);
  if (name === 'dialog') {
    const w = report[name].web;
    check('dialog: the page\'s mean color is the test image\'s mean, and the background shows its stripes 16 px wide',
      near(w.page, meanOf(PAGE_STRIPES), 6) && w.stripe === 16 && near(w.background, meanOf(BACKGROUND_STRIPES), 4), fmt(w));
  }
}

writeFileSync(join(outDir, 'measures.json'), JSON.stringify(report, null, 1));
writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
