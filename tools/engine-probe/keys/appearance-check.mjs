// Item 2e2b of docs/PARIDADE.md: Preferences > Appearance, the effect of each option, against the real app.
//
// The real app is run by keys/appearance-real.ps1, once per case, with the option set in its MuseScore4.ini for
// that run only (the keys and values the web's dialog writes, checked here in "dialog"; for an accent color and the
// page's and background's colors, the very lines the web wrote, in <real>/extra.txt), the same score
// (tests/fixtures/canvas/triumph.mscz) and the same steps: the score, then Edit > Preferences > Appearance, and the
// page scrolled to its end. This script does the same on the web, in real Chrome at 1600×1000, one browser profile
// per case with the same lines in the kept MuseScore4.ini, and reads both apps' screenshots the same way: the most
// common color in places that are the same thing in both windows (the menu bar, the note input toolbar, the
// palettes panel, the grey around the pages, the page, the status bar, the dialog's OK button and its selected
// page), and the width of the widest palette name (the app's text size).
//   light dark hcwhite hcblack   the four themes (application\currentThemeCode)
//   accent      an accent color, chosen in the web's dialog (application\themes, the theme's values as JSON)
//   fontsize    theme\fontSize=16 (12 by default)
//   invert, invertonlydark, invertdark   scoreColorInversion, alone, with "only in dark theme" in the light theme,
//               and in the dark theme
//   colors      the page's and the background's colors, chosen in the web's color dialog
//   follow      application\followSystemTheme=true: the theme follows the system's (the browser's
//               prefers-color-scheme), also when it changes while the app is open
//   reset       Reset appearance to default from the dark theme, inverted colors and an accent color: what it
//               writes, against the real app's settings.after.ini
//   dialog      the options changed in the dialog: OK writes the real app's keys, Cancel nothing, and "Reset
//               appearance to default" puts back the defaults
// Usage: node tools/engine-probe/keys/appearance-check.mjs <outDir> [real screenshots dir | -] [case ...]
// Expects `npm run dev:wasm` on port 8091.
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/appearance-check');
const realDir = process.argv[3] && process.argv[3] !== '-' ? resolve(process.argv[3]) : null;
const ALL = ['dialog', 'light', 'dark', 'hcwhite', 'hcblack', 'accent', 'fontsize', 'invert', 'invertonlydark', 'invertdark', 'colors', 'follow', 'reset'];
const cases = process.argv.length > 4 ? process.argv.slice(4) : ALL;
mkdirSync(outDir, { recursive: true });
const SCORE = resolve('tests/fixtures/canvas/triumph.mscz');
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const INI_KEY = 'kept-file:/home/web_user/.config/MuseScore/MuseScore4.ini';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

// The same lines appearance-real.ps1 gives the real app. The ones the web's dialog writes (an accent, colors) are
// added by the cases that make them, and written to <outDir>/extra.txt for appearance-real.ps1 -extra.
const INI = {
  light: [],
  dark: ['[ui]', 'application\\currentThemeCode=dark'],
  hcwhite: ['[ui]', 'application\\currentThemeCode=high_contrast_white'],
  hcblack: ['[ui]', 'application\\currentThemeCode=high_contrast_black'],
  fontsize: ['[ui]', 'theme\\fontSize=16'],
  invert: ['[engraving]', 'scoreColorInversion=true'],
  invertonlydark: ['[engraving]', 'scoreColorInversion=true', '[ui]', 'canvas\\onlyInvertInDarkTheme=true'],
  invertdark: ['[engraving]', 'scoreColorInversion=true', '[ui]', 'application\\currentThemeCode=dark', 'canvas\\onlyInvertInDarkTheme=true'],
  follow: ['[ui]', 'application\\followSystemTheme=true', 'application\\currentThemeCode=light'],
};
const EXTRA_FILE = join(outDir, 'extra.txt');
const extra = {};
const readExtra = (file) => {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const parts = line.replace(/\r$/, '').split('\t');
    if (parts.length > 1) extra[parts[0]] = parts.slice(1);
  }
};
readExtra(EXTRA_FILE);
const saveExtra = () => writeFileSync(EXTRA_FILE, Object.entries(extra).map(([k, v]) => [k, ...v].join('\t')).join('\n') + '\n');

// Places that are the same thing in both windows: the web's in CSS pixels at 1600×1000, the real app's (maximized,
// the screen at 125 %) in physical pixels. [x0, y0, x1, y1]
const PLACES = {
  menubar: { web: [300, 44, 1000, 66], real: [500, 14, 900, 40], shot: '01-score' },
  toolbar: { web: [1100, 112, 1590, 148], real: [1400, 100, 1900, 140], shot: '01-score' },
  panel: { web: [20, 650, 280, 940], real: [60, 800, 360, 980], shot: '01-score' },
  around: { web: [1166, 300, 1176, 900], real: [1610, 300, 1624, 900], shot: '01-score' },
  page: { web: [500, 196, 1100, 222], real: [600, 205, 1500, 245], shot: '01-score' },
  statusbar: { web: [300, 975, 1000, 996], real: [300, 1000, 1200, 1022], shot: '01-score' },
  ok: { web: [952, 814, 1066, 834], real: [1160, 888, 1300, 912], shot: '02-appearance' },
  selected: { web: [500, 274, 570, 298], real: [600, 212, 690, 242], shot: '02-appearance' },
};
// The palette names in the panel (the widest is the app's text size)
const NAMES = { web: [36, 240, 298, 630], real: [50, 260, 380, 745] };

// Places on the web, 1600×1000: Edit, Preferences…, the Appearance page, OK and Cancel
const EDIT = [60, 55];
const PREFERENCES = [117, 509];
const APPEARANCE = [440, 285];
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
const at = (img, x, y) => {
  const i = (y * img.width + x) * 4;
  return [img.data[i], img.data[i + 1], img.data[i + 2]];
};
// The most common color in a rectangle
function mode(img, [x0, y0, x1, y1]) {
  const count = new Map();
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const k = at(img, x, y).join(',');
    count.set(k, (count.get(k) ?? 0) + 1);
  }
  let best = null;
  for (const [k, n] of count) if (!best || n > best[1]) best = [k, n];
  return best[0].split(',').map(Number);
}
const hex = (c) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
const same = (a, b, tol = 3) => a && b && a.every((v, i) => Math.abs(v - b[i]) <= tol);
// The widest run of text in the palette names: from the left of the rectangle to the last pixel far from the panel's
// color, on any row
function namesWidth(img, [x0, y0, x1, y1]) {
  const bg = mode(img, [x0, y0, x1, y1]);
  let first = x1;
  let last = x0;
  for (let y = y0; y < y1; y++) for (let x = x0 + 12; x < x1; x++) {
    const c = at(img, x, y);
    if (Math.abs(c[0] - bg[0]) + Math.abs(c[1] - bg[1]) + Math.abs(c[2] - bg[2]) > 240) {
      first = Math.min(first, x);
      last = Math.max(last, x);
    }
  }
  return last - first;
}

async function readShots(app, dir, shots) {
  const out = {};
  for (const s of shots) {
    const file = join(dir, `${s}.png`);
    if (existsSync(file)) out[s] = await pixels(readFileSync(file));
  }
  return out;
}
function colorsOf(app, shots) {
  const out = {};
  for (const [name, p] of Object.entries(PLACES)) if (shots[p.shot]) out[name] = mode(shots[p.shot], p[app]);
  if (shots['01-score']) out.names = namesWidth(shots['01-score'], NAMES[app]);
  return out;
}

// One browser profile with these lines in the kept MuseScore4.ini, the page loaded and the score open
async function open(name, lines, contextOptions = {}) {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, locale: 'en-US', ...contextOptions });
  const text = lines.length ? `${lines.join('\n')}\n` : '';
  await context.addInitScript(({ key, text }) => {
    try {
      if (text && !localStorage.getItem(key)) localStorage.setItem(key, text);
    } catch (e) {
      // no storage
    }
  }, { key: INI_KEY, text });
  const page = await context.newPage();
  const errors = [];
  const log = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => log.push(m.text()));
  await page.goto(BASE, { waitUntil: 'commit' });
  await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
  await page.waitForTimeout(1500);
  await page.locator('#file').setInputFiles(SCORE);
  await page.waitForFunction(() => document.querySelector('#status').textContent === 'triumph.mscz', null, { timeout: 60_000 });
  await page.waitForTimeout(3000);
  const t = {
    page, errors, log, context,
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
    async preferences() {
      await t.click(EDIT, 800);
      await t.click(PREFERENCES, 3000);
      await t.click(APPEARANCE, 1500);
    },
    keptIni: () => page.evaluate((key) => localStorage.getItem(key) ?? '', INI_KEY),
    close: () => context.close(),
  };
  mkdirSync(join(outDir, name), { recursive: true });
  return t;
}

// The three screenshots appearance-real.ps1 takes: the score, Preferences > Appearance, and the page at its end
async function threeShots(t) {
  await t.shot('01-score');
  await t.preferences();
  await t.shot('02-appearance');
  await t.wheel([900, 600], -12);
  await t.shot('03-appearance-end');
  await t.click(CANCEL, 1200);
}

const reference = {};
async function compareColors(name, expect) {
  const web = colorsOf('web', await readShots('web', join(outDir, name), ['01-score', '02-appearance']));
  const real = realDir ? colorsOf('real', await readShots('real', join(realDir, name), ['01-score', '02-appearance'])) : null;
  reference[name] = { web, real };
  const fmt = (o) => Object.entries(o).map(([k, v]) => `${k} ${Array.isArray(v) ? hex(v) : v}`).join(', ');
  console.log(`      web:  ${fmt(web)}`);
  if (real && Object.keys(real).length) console.log(`      real: ${fmt(real)}`);
  if (real && Object.keys(real).length) {
    const differ = Object.keys(PLACES).filter((k) => web[k] && real[k] && !same(web[k], real[k]));
    check(`${name}: the same colors as the real app in ${Object.keys(PLACES).filter((k) => web[k] && real[k]).length} places`, !differ.length,
      differ.map((k) => `${k}: web ${hex(web[k])}, real ${hex(real[k])}`).join('; '));
  }
  if (expect) expect(web, real);
}

for (const name of cases) {
  console.log(`--- ${name}`);
  if (['dialog', 'colors', 'follow', 'reset'].includes(name)) {
    const mod = await import('./appearance-dialog.mjs').catch(() => null);
    if (!mod) {
      console.log(`      (${name}: not written yet)`);
      continue;
    }
    await mod.run(name, { open, check, threeShots, compareColors, extra, saveExtra, INI, CANCEL, OK, pixels, mode, hex, same, PLACES, outDir, realDir });
    continue;
  }
  const lines = INI[name] ?? extra[name];
  if (!lines) {
    console.log(`      (${name}: no lines yet; the "dialog" case writes them)`);
    continue;
  }
  const t = await open(name, lines);
  await threeShots(t);
  check(`${name}: no error in the page`, !t.errors.length, t.errors.join(' | '));
  await t.close();
  const light = reference.light?.web;
  await compareColors(name, (web, real) => {
    if (name === 'fontsize' && reference.light) {
      const rw = web.names / reference.light.web.names;
      const rr = real && reference.light.real?.names ? real.names / reference.light.real.names : null;
      check('fontsize: 16 pt makes the palette names wider by the same share as in the real app', rw > 1.2 && (rr === null || Math.abs(rw - rr) < 0.08),
        `web ${reference.light.web.names} → ${web.names} px (×${rw.toFixed(2)}); real ${rr === null ? 'none' : `${reference.light.real.names} → ${real.names} px (×${rr.toFixed(2)})`}`);
    }
    if (name === 'invert' && light) {
      check('invert: the page is dark (inverted)', web.page.every((v) => v < 60), hex(web.page));
    }
    if (name === 'invertonlydark' && light) {
      check('invertonlydark: in the light theme the page stays as it was', same(web.page, light.page), `${hex(web.page)} (light ${hex(light.page)})`);
    }
    if (name === 'invertdark') {
      check('invertdark: in the dark theme the page is inverted', web.page.every((v) => v < 60), hex(web.page));
    }
    if (name === 'accent' && light) {
      check('accent: the OK button and the selected page take the accent color (not the default\'s)', !same(web.ok, light.ok, 6) && !same(web.selected, light.selected, 6),
        `ok ${hex(web.ok)} (default ${hex(light.ok)}), selected ${hex(web.selected)} (default ${hex(light.selected)})`);
    }
  });
}

writeFileSync(join(outDir, 'colors.json'), JSON.stringify(reference, null, 1));
writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
