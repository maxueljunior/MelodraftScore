// Item 2i4 of docs/PARIDADE.md: the Home page's Plugins section and the Plugins menu, against the real app
// (keys/plugins-real.ps1).
//
// On the web, in real Chrome at 1600×1000, a persistent profile per case (a reload is a later visit):
//   page     no plugin enabled: Plugins in the Home menu shows the seven plugins the desktop installs, "Disabled", each
//            with its picture (downloaded from the site, compared with the real app's); a plugin clicked (its panel);
//            Enable moves it to "Enabled"; the search "note"; the category "Lyrics"; Plugins > Manage plugins…
//   enable   every plugin enabled from the page, one by one; the config.json kept by the page is the real app's
//            (extensions-config.after.json of plugins-real.ps1's case enable), and after a reload the plugins are still
//            enabled and in the Plugins menu
//   run      real-keys.mscz with every plugin enabled: Ctrl+A, the plugins that change the score without asking (from the
//            Plugins menu), Ctrl+S; the saved score is the real app's (compare.mjs, file by file)
//   dialogs  the plugins with a dialog open from the Plugins menu, as in the real app (screenshots)
//   disabled a disabled plugin's action asks "The plugin … is currently disabled. Do you want to enable it now?"
//   tablet   the iPad upright: Plugins in the Home menu (icons only), the pictures, a tap on a plugin, Enable
// Usage: node tools/engine-probe/keys/plugins-check.mjs <outDir> [real dir | - | explore] [case ...]
// Expects `npm run dev:wasm` on port 8091.
import { chromium } from '@playwright/test';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/plugins-check');
const arg3 = process.argv[3];
const explore = arg3 === 'explore';
const realDir = arg3 && arg3 !== '-' && !explore ? resolve(arg3) : null;
const ALL = ['page', 'enable', 'run', 'dialogs', 'disabled', 'tablet'];
const cases = process.argv.length > 4 ? process.argv.slice(4) : ALL;
mkdirSync(outDir, { recursive: true });
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const ROOT = resolve(import.meta.dirname, '../../..');
const KEYS = join(ROOT, 'tests/fixtures/editor/real-keys.mscz');
const ALL_ENABLED = join(ROOT, 'tests/fixtures/plugins/all-enabled.json');

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

// Places on the web, 1600×1000 (from the screenshots of explore): the Home menu, the plugins' cards (256×144, four to
// a row, 306 px apart, rows 200 px apart), the panel's Enable, the search, the category list, the menu bar's Plugins and
// its "Manage plugins…"
const P = JSON.parse(process.env.PLUGINS_PLACES ?? 'null') ?? {
  scoresMenu: [95, 211],
  pluginsMenu: [95, 255],
  learnMenu: [95, 299],
  card0: [307, 323],
  enable: [1465, 940],
  search: [1211, 174],
  category: [1443, 174],
  menuPlugins: [292, 55],
  manage: [328, 89],
};
// The real app (maximized, 125 %), from plugins-real.ps1's screenshots: the first card (320×180), the same grid at 125 %
const R = { card0: [393, 370] };
const SCALE = 1.25;
// A web rectangle (x, y, w, h) and the real app's same place
const toReal = ([x, y, w, h]) => [Math.round(R.card0[0] + (x - P.card0[0]) * SCALE), Math.round(R.card0[1] + (y - P.card0[1]) * SCALE),
  Math.round(w * SCALE), Math.round(h * SCALE)];
// The card of slot i (0-based, four to a row) of a list whose first card is at rowY (web)
const cardRect = (i, rowY = P.card0[1]) => [P.card0[0] + (i % 4) * 306, rowY + Math.floor(i / 4) * 200, 256, 144];
const cardCenter = (i, rowY) => {
  const [x, y, w, h] = cardRect(i, rowY);
  return [x + w / 2, y + h / 2];
};
// The page's content (the lists, under the search), compared whole between the two apps
const CONTENT = [300, 280, 1260, 560];

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const decoder = await (await browser.newContext()).newPage();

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
// A rectangle scaled to a small size and to gray, to compare the two apps (the real one at 125 %)
async function gray(png, [x, y, w, h], size = [64, 36]) {
  return decoder.evaluate(async ({ src, x, y, w, h, W, H }) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, x, y, w, h, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data;
    const out = [];
    for (let i = 0; i < d.length; i += 4) out.push(Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]));
    return out;
  }, { src: `data:image/png;base64,${png.toString('base64')}`, x, y, w, h, W: size[0], H: size[1] });
}
const meanDiff = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
const colourful = (px) => px.filter(([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b) > 40).length;
const hasPicture = async (png, rect) => {
  const px = await region(png, rect);
  return colourful(px) > px.length * 0.3;
};
// Which of the first n card slots show a picture
const slots = async (png, n = 12, rowY) => {
  const out = [];
  for (let i = 0; i < n; i++) out.push(await hasPicture(png, cardRect(i, rowY)));
  return out;
};
// The web screenshot and the real one compared at the same place (gray, mean difference of 255)
const versus = async (web, real, rect, size) => meanDiff(await gray(web, rect, size), await gray(real, toReal(rect), size));
const realShot = (c, f) => (realDir && existsSync(join(realDir, c, f)) ? readFileSync(join(realDir, c, f)) : null);
const realFile = (c, f) => (realDir && existsSync(join(realDir, c, f)) ? readFileSync(join(realDir, c, f), 'utf8') : null);
// The whole content of a web screenshot against the real one's (both cut to the same place)
async function sameAsReal(label, web, c, f, limit = 12) {
  const real = realShot(c, f);
  if (!real) return;
  const d = await versus(web, real, CONTENT, [126, 70]);
  check(`${label} (the page's content compared with the real app's, in gray)`, d < limit, `mean gray difference ${d.toFixed(1)} of 255`);
}

async function open(name, { device = null, config = null, shortcuts = null } = {}) {
  const profile = join(outDir, name, 'profile');
  rmSync(profile, { recursive: true, force: true });
  mkdirSync(join(outDir, name), { recursive: true });
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chrome',
    headless: process.env.HEADED !== '1',
    acceptDownloads: true,
    ...(device === 'ipad' ? { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
      : { viewport: { width: 1600, height: 1000 } }),
    locale: 'en-US',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
  });
  await context.addInitScript(() => {
    delete window.showSaveFilePicker;
    window.showSaveFilePicker = undefined;
  });
  if (config) {
    // The plugins' configuration the app starts with, as the page keeps it (distr/keptfiles.js)
    const text = readFileSync(config, 'utf8');
    await context.addInitScript((t) => {
      if (!sessionStorage.getItem('plugins-check-config')) {
        localStorage.setItem('kept-file:/files/data/extensions/config.json', t);
        sessionStorage.setItem('plugins-check-config', '1');
      }
    }, text);
  }
  if (shortcuts) {
    // The user's shortcuts the app starts with (item 2e5a: kept by the page as /files/data/shortcuts.xml)
    const text = readFileSync(shortcuts, 'utf8');
    await context.addInitScript((t) => {
      if (!sessionStorage.getItem('plugins-check-shortcuts')) {
        localStorage.setItem('kept-file:/files/data/shortcuts.xml', t);
        sessionStorage.setItem('plugins-check-shortcuts', '1');
      }
    }, text);
  }
  const page = context.pages()[0] ?? await context.newPage();
  const errors = [];
  const log = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
    log.push(`[pageerror] ${e.message}`);
  });
  page.on('console', (m) => log.push(m.text()));
  const dir = join(outDir, name);
  const t = {
    page, errors, log, context, dir, device,
    async load() {
      await page.goto(BASE, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(4000);
    },
    async reload() {
      await page.reload({ waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(4000);
    },
    async shot(shot) {
      const file = join(dir, `${shot}.png`);
      await page.screenshot({ path: file, scale: 'css' });
      return readFileSync(file);
    },
    async click([x, y], wait = 700) {
      if (device === 'ipad') await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
      await page.waitForTimeout(wait);
    },
    async move([x, y], wait = 700) {
      await page.mouse.move(x, y, { steps: 4 });
      await page.waitForTimeout(wait);
    },
    async key(k, wait = 400) {
      await page.keyboard.press(k);
      await page.waitForTimeout(wait);
    },
    async openScore(file) {
      await page.locator('#file').setInputFiles(file);
      await page.waitForFunction((n) => document.querySelector('#status').textContent === n, basename(file), { timeout: 60_000 });
      await page.waitForTimeout(2500);
    },
    async save(to) {
      const dl = page.waitForEvent('download', { timeout: 20_000 }).catch(() => null);
      await page.keyboard.press('Control+s');
      const d = await dl;
      if (d) copyFileSync(await d.path(), to);
      return Boolean(d);
    },
    kept: () => page.evaluate(() => localStorage.getItem('kept-file:/files/data/extensions/config.json')),
    pictureLog: () => log.filter((l) => l.startsWith('[js] app data file')),
    close: () => {
      writeFileSync(join(dir, 'console.txt'), log.join('\n'));
      return context.close();
    },
  };
  return t;
}

const steps = (t, text) => runSteps(t, text);
async function runSteps(t, text) {
  for (const step of text.split(/\s+/).filter(Boolean)) {
    const [kind, ...rest] = step.split(':');
    const arg = rest.join(':');
    const xy = () => arg.split(',').map(Number);
    if (kind === 'click') await t.click(xy());
    else if (kind === 'move') await t.move(xy());
    else if (kind === 'key') await t.key(arg);
    else if (kind === 'type') await t.page.keyboard.type(arg.replace(/%20/g, ' '), { delay: 40 });
    else if (kind === 'wait') await t.page.waitForTimeout(Number(arg));
    else if (kind === 'shot') await t.shot(arg);
    else if (kind === 'open') await t.openScore(arg === 'keys' ? KEYS : arg);
    else if (kind === 'save') console.log('saved', await t.save(join(t.dir, `${arg}.mscz`)));
    else if (kind === 'action') await t.page.evaluate((c) => window.muapi.Module.ccall('dispatchAction', null, ['string'], [c]), arg);
    else throw new Error(`unknown step ${step}`);
  }
}

for (const name of cases) {
  console.log(`--- ${name}`);
  const device = name === 'tablet' ? 'ipad' : null;
  const config = ['run', 'dialogs'].includes(name) ? ALL_ENABLED : null;
  const shortcuts = name === 'disabled' ? join(ROOT, 'tests/fixtures/plugins/notenames-shortcut.xml') : null;
  const t = await open(name, { device, config, shortcuts });
  await t.load();

  if (explore) {
    await steps(t, process.env.PLUGINS_EXPLORE ?? 'shot:00-home');
    await t.close();
    continue;
  }

  // Plugins in the Home menu, and the pictures once the page has them (the log says when; a later visit has them)
  const showPlugins = async (at = P.pluginsMenu) => {
    await t.click(at, 1000);
    for (let i = 0; i < 30 && t.pictureLog().length < 7; i++) await t.page.waitForTimeout(500);
    await t.page.waitForTimeout(1500);
  };
  const search = async (text) => {
    await t.click(P.search, 300);
    await t.key('Control+A', 100);
    if (text) await t.page.keyboard.type(text, { delay: 40 });
    else await t.key('Backspace', 100);
    await t.page.waitForTimeout(1200);
  };
  // Disabled's first row when Enabled has one row (the real app's 677, at 125 %)
  const DISABLED_AFTER_ONE = P.card0[1] + Math.round((677 - R.card0[1]) / SCALE);

  if (name === 'page') {
    const home = await t.shot('00-home');
    check('page: the app starts on the Home page, Scores (no plugin there)', !(await hasPicture(home, cardRect(0))));
    await showPlugins();
    const list = await t.shot('01-plugins');
    const pics = t.pictureLog();
    check('page: the seven pictures come from the site (appshare/), each once', pics.length === 7 && pics.every((l) => /: \d+ bytes/.test(l)), pics.join(' | '));
    const shown = await slots(list, 8);
    check('page: the seven plugins the desktop installs, in one list, four to a row (the eighth place empty)',
      shown.slice(0, 7).every(Boolean) && !shown[7], JSON.stringify(shown));
    const real = realShot('page', '01-plugins.png');
    if (real) {
      const diffs = [];
      for (let i = 0; i < 7; i++) diffs.push((await versus(list, real, cardRect(i))).toFixed(1));
      check('page: each picture is the real app\'s, in its place (Color Notes, Courtesy Accidentals, Lilypond Lyrics, Mirror Intervals, Note Names, Retrograde, Tuning and temperaments)',
        diffs.every((d) => Number(d) < 10), `mean gray difference ${diffs.join(', ')} of 255`);
      await sameAsReal('page: the section "Disabled" with the names', list, 'page', '01-plugins.png');
    }
    await t.move(cardCenter(4), 900);
    const hover = await t.shot('02-hover');
    const change = meanDiff(await gray(list, cardRect(4)), await gray(hover, cardRect(4)));
    check('page: the pointer on a plugin makes its picture lighter (opacity 0.7, as the tag\'s ExtensionItem)', change > 5, `mean change ${change.toFixed(1)}`);
    const realHover = realShot('page', '02-hover.png');
    if (realHover) {
      const d = await versus(hover, realHover, cardRect(4));
      check('page: (as in the real app)', d < 10, `mean gray difference ${d.toFixed(1)}`);
    }
    await t.click(cardCenter(0), 1500);
    const panel = await t.shot('03-panel');
    const button = await region(panel, [P.enable[0] - 50, P.enable[1] - 10, 100, 20]);
    check('page: a click on a plugin opens its panel, with Enable (the button\'s gray)', button.filter(([r, g, b]) => r > 200 && r < 240 && Math.abs(r - b) < 12).length > button.length / 2);
    check('page: the panel covers the lower plugins', !(await hasPicture(panel, [P.card0[0], 700, 256, 100])));
    await t.click(P.enable, 1500);
    const enabled = await t.shot('04-enabled');
    check('page: Enable puts the plugin in "Enabled", above the others, and closes the panel',
      (await hasPicture(enabled, cardRect(0))) && !(await hasPicture(enabled, cardRect(1))) && (await slots(enabled, 6, DISABLED_AFTER_ONE)).every(Boolean));
    await sameAsReal('page: Color Notes enabled', enabled, 'page', '04-enabled.png');
    const kept = await t.kept();
    const realKept = realFile('page', 'extensions-config.after.json');
    check('page: the page keeps the plugins\' configuration (config.json) as the app wrote it', kept && JSON.parse(kept).length === 7, kept?.slice(0, 80));
    if (realKept) check('page: the config.json is the real app\'s, byte by byte', kept === realKept);
    await search('note');
    const found = await t.shot('05-search');
    check('page: the search "note" leaves Color Notes (enabled) and Note Names (disabled)',
      (await hasPicture(found, cardRect(0))) && !(await hasPicture(found, cardRect(1))) && (await hasPicture(found, cardRect(0, DISABLED_AFTER_ONE)))
      && !(await hasPicture(found, cardRect(1, DISABLED_AFTER_ONE))));
    await sameAsReal('page: the search "note"', found, 'page', '05-search.png');
    await search('');
    const cleared = await t.shot('06-cleared');
    check('page: the search cleared brings the others back', (await slots(cleared, 6, DISABLED_AFTER_ONE)).every(Boolean));
    await t.click(P.category, 1200);
    const categories = await t.shot('07-categories');
    await sameAsReal('page: the category list (All, Color notes, Composing/arranging tools, Lyrics, Playback)', categories, 'page', '07-categories.png');
    await t.click(P.lyrics ?? [P.category[0], P.category[1] + 97], 1500);
    const lyrics = await t.shot('07b-lyrics');
    // The real app's list doesn't change either (plugins-real.ps1's 07b-lyrics.png): the dropdown shows "Category: Lyrics"
    // and every plugin stays, Color Notes in "Enabled" and the six others in "Disabled"
    check('page: the category "Lyrics" chosen: the list stays as it was, as in the real app (the tag\'s filter lets every plugin through)',
      (await hasPicture(lyrics, cardRect(0))) && !(await hasPicture(lyrics, cardRect(1))) && (await slots(lyrics, 6, DISABLED_AFTER_ONE)).every(Boolean));
    await sameAsReal('page: the category "Lyrics"', lyrics, 'page', '07b-lyrics.png');
    await t.click(P.scoresMenu, 2000);
    await t.shot('08-scores');
    await t.click(P.menuPlugins, 1000);
    const menu = await t.shot('08b-menu');
    await t.click(P.manage, 2500);
    const manage = await t.shot('09-manage');
    check('page: Plugins > Manage plugins… shows the Plugins section again', await hasPicture(manage, cardRect(0)));
    await sameAsReal('page: Manage plugins… (no item of the Home menu marked, as the desktop\'s "plugins" section)', manage, 'page', '09-manage.png');
    void menu;
  }

  if (name === 'enable') {
    await showPlugins();
    for (const [i, word] of ['Color', 'Courtesy', 'Lilypond', 'Mirror', 'Note Names', 'Retrograde', 'Tuning'].entries()) {
      await search(word);
      await t.click(cardCenter(0), 1200);
      await t.click(P.enable, 1500);
      await t.shot(`0${i + 1}-${word.split(' ')[0].toLowerCase()}`);
    }
    await search('');
    const all = await t.shot('10-all');
    check('enable: all seven in "Enabled", none in "Disabled"', (await slots(all, 8)).slice(0, 7).every(Boolean) && !(await hasPicture(all, cardRect(7))));
    await sameAsReal('enable: all enabled', all, 'enable', '10-all.png');
    const kept = await t.kept();
    const realKept = readFileSync(ALL_ENABLED, 'utf8');
    check('enable: the config.json is the real app\'s with all enabled, byte by byte (tests/fixtures/plugins/all-enabled.json)', kept === realKept, kept?.slice(0, 120));
    await t.click(P.menuPlugins, 1200);
    const menu = await t.shot('11-menu');
    const real = realShot('enable', '11-menu.png');
    if (real) {
      const rect = [P.menuPlugins[0] - 30, 70, 230, 150];
      const d = meanDiff(await gray(menu, rect, [92, 60]), await gray(real, [316, 48, 268, 210], [92, 60]));
      check('enable: the Plugins menu: Manage plugins…, then the categories Color notes, Composing/arranging tools, Lyrics, Playback (as the real app\'s)', d < 25, `mean gray difference ${d.toFixed(1)}`);
    }
    await t.key('Escape', 500);
    await t.reload();
    await showPlugins();
    const again = await t.shot('12-after-reload');
    check('enable: a later visit: the seven still enabled (the kept config.json read at start)', (await slots(again, 8)).slice(0, 7).every(Boolean) && !(await hasPicture(again, cardRect(7))));
    check('enable: a later visit reads the pictures from the site again (not kept)', t.pictureLog().length >= 14, `${t.pictureLog().length} downloads`);
  }

  if (name === 'tablet') {
    // The iPad upright (820×1180, the app at 1.5): the Home menu with icons only (Scores 57,301, Plugins 57,368, Learn
    // 57,435), one card to a row (384×216 from 185,469), the panel's Enable at 618,1091
    await showPlugins([57, 368]);
    const list = await t.shot('01-plugins');
    check('tablet: a tap on Plugins (icons only) shows the plugins, with their pictures', await hasPicture(list, [185, 469, 384, 216]), t.pictureLog().length + ' pictures');
    await t.click([376, 577], 1500);
    await t.shot('02-panel');
    await t.click([618, 1091], 1500);
    await t.shot('03-enabled');
    const kept = await t.kept();
    const color = kept ? JSON.parse(kept).find((m) => m.uri === 'musescore://extensions/colornotes') : null;
    check('tablet: a tap on a plugin and on Enable enables it (config.json written)', color?.actions?.[0]?.exec_point === 'manually', JSON.stringify(color));
  }

  if (name === 'disabled') {
    // No plugin enabled, and Ctrl+Alt+K as Note Names' shortcut (tests/fixtures/plugins/notenames-shortcut.xml, kept by
    // the page as the user's shortcuts file); the real app with the same files (plugins-real.ps1's case disabled)
    await t.openScore(KEYS);
    await t.key('Control+a', 500);
    await t.key('Control+Alt+k', 2000);
    const question = await t.shot('01-question');
    const realQuestion = realShot('disabled', '01-question.png');
    const text = await region(question, [640, 500, 400, 60]);
    check('disabled: the shortcut of a disabled plugin asks "The plugin “Note Names” is currently disabled. Do you want to enable it now?" (its text, and Yes)',
      text.filter(([r, g, b]) => r + g + b < 300).length > 300);
    if (realQuestion) {
      const d = meanDiff(await gray(question, [552, 485, 528, 145], [88, 24]), await gray(realQuestion, [660, 465, 658, 192], [88, 24]));
      check('disabled: the question is the real app\'s (warning icon, the two texts, Yes and No; compared in gray)', d < 20, `mean gray difference ${d.toFixed(1)}`);
    }
    await t.click(P.yes ?? [852, 597], 3000);
    await t.shot('02-ran');
    const kept = await t.kept();
    const realKept = realFile('disabled', 'extensions-config.after.json');
    check('disabled: Yes enables it (config.json written)', kept && /notenames\.qml/.test(kept) && /manually/.test(kept), kept?.slice(0, 80));
    if (realKept) check('disabled: the config.json is the real app\'s after Yes, byte by byte', kept === realKept);
    const saved = join(t.dir, 'real-keys.mscz');
    check('disabled: Yes also runs it (the note names are in the score), and Ctrl+S saves', await t.save(saved));
    if (realDir && existsSync(join(realDir, 'disabled', 'real-keys.mscz'))) {
      const { execFileSync } = await import('node:child_process');
      const report = join(t.dir, 'compare.json');
      execFileSync('node', [join(ROOT, 'tools/engine-probe/keys/compare.mjs'), join(realDir, 'disabled'), t.dir, report, '--all'], { encoding: 'utf8' });
      const files = JSON.parse(readFileSync(report, 'utf8'))[0]?.files ?? {};
      const differ = Object.entries(files).filter(([f, r]) => r !== 'identical' && f !== 'Thumbnails/thumbnail.png');
      check('disabled: the saved score is the real app\'s (compare.mjs, file by file, but the thumbnail)', Object.keys(files).length && !differ.length, JSON.stringify(differ).slice(0, 600));
    }
  }

  if (name === 'dialogs') {
    // The Qt windows open on the page (each a .qt-decorated-window in the shadow root, its title in .window-name)
    const windows = () => t.page.evaluate(() => {
      const out = [];
      const walk = (root) => {
        for (const e of root.querySelectorAll('*')) {
          if (e.classList?.contains('qt-decorated-window') && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0) {
            out.push(e.querySelector('.window-name')?.textContent ?? '');
          }
          if (e.shadowRoot) walk(e.shadowRoot);
        }
      };
      walk(document);
      return out;
    });
    await t.openScore(KEYS);
    const before = await windows();
    const dialogs = [
      ['01-mirror', 'Mirror Intervals', [155, 187]],
      ['02-lilyrics', 'Lilypond Lyrics', [187, 187]],
      ['03-tuning', 'Tuning and temperaments', [219, 219]],
    ];
    for (const [shot, title, [category, item]] of dialogs) {
      await t.click(P.menuPlugins, 900);
      await t.move([380, category], 900);
      await t.click([544, item], 3500);
      await t.shot(shot);
      const open = (await windows()).filter((w) => !before.includes(w));
      check(`dialogs: Plugins > … > ${title} opens its dialog, "${title}", as in the real app`, open.includes(title), JSON.stringify(open));
      await t.key('Escape', 1000);
      await t.shot(`${shot}-after`);
      const left = (await windows()).filter((w) => !before.includes(w));
      check(`dialogs: Esc closes "${title}", as in the real app`, !left.includes(title), JSON.stringify(left));
    }
    await t.click(P.menuPlugins, 900);
    await t.move([380, 155], 900);
    await t.move([570, 155], 900);
    await t.click([760, 155], 3500);
    await t.shot('04-courtesy-configure');
    const open = (await windows()).filter((w) => !before.includes(w));
    check('dialogs: Courtesy Accidentals > Configure opens its dialog, "Configure" (the extension\'s own QML, API 1), as in the real app', open.includes('Configure'), JSON.stringify(open));
    await t.key('Escape', 1000);
    await t.shot('04-courtesy-configure-after');
    check('dialogs: Esc closes it', !(await windows()).filter((w) => !before.includes(w)).includes('Configure'));
  }

  if (name === 'run') {
    // The menu bar's Plugins menu (web, 1600×1000): the categories at x 380 (Color notes 123, Composing/arranging tools
    // 155, Lyrics 187, Playback 219), their plugins at x 544 from the category's row, 32 px apart (Courtesy Accidentals,
    // Mirror Intervals, Retrograde, Note Names), and Courtesy Accidentals' actions at x 760 (Configure, Add, Remove)
    const plugin = async (category, item) => {
      await t.click(P.menuPlugins, 900);
      await t.move([380, category], 900);
      await t.click([544, item], 3000);
    };
    await t.openScore(KEYS);
    await t.key('Control+a', 500);
    await plugin(155, 251); // Note Names
    await t.shot('01-notenames');
    await plugin(123, 123); // Color Notes
    await t.shot('02-colornotes');
    await plugin(155, 219); // Retrograde
    await t.shot('03-retrograde');
    await t.key('Control+a', 500);
    await t.click(P.menuPlugins, 900);
    await t.move([380, 155], 900);
    await t.move([570, 155], 900);
    await t.shot('04-courtesy-menu');
    await t.click([760, 187], 3000); // Courtesy Accidentals > Add
    await t.shot('04-courtesy');
    await t.key('Escape', 500);
    const saved = join(t.dir, 'real-keys.mscz');
    check('run: Note Names, Color Notes, Retrograde and Courtesy Accidentals > Add from the Plugins menu, then Ctrl+S saves the score',
      await t.save(saved));
    const real = realDir && join(realDir, 'run', 'real-keys.mscz');
    if (real && existsSync(real)) {
      const { execFileSync } = await import('node:child_process');
      const report = join(t.dir, 'compare.json');
      execFileSync('node', [join(ROOT, 'tools/engine-probe/keys/compare.mjs'), join(realDir, 'run'), t.dir, report, '--all'], { encoding: 'utf8' });
      const files = JSON.parse(readFileSync(report, 'utf8'))[0]?.files ?? {};
      const differ = Object.entries(files).filter(([f, r]) => r !== 'identical' && f !== 'Thumbnails/thumbnail.png');
      check('run: the saved score is the real app\'s after the same plugins (compare.mjs, file by file, but the thumbnail)',
        Object.keys(files).length && !differ.length, JSON.stringify(differ).slice(0, 600));
    }
  }

  check(`${name}: no error in the page`, !t.errors.length, t.errors.join(' | '));
  await t.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok);
writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 2));
console.log(`${results.length - failed.length} of ${results.length} passed`);
process.exit(failed.length ? 1 : 0);
