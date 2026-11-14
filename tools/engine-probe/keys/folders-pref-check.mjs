// Item 2e5b1 of docs/PARIDADE.md: Edit > Preferences > Folders on the web, Templates and Plugins: the folder button
// picks a folder of the computer with the browser's folder picker (Chrome, Edge), the page reads it into the app at
// /computer/<kind>/<name>, keeps it and reads it again at each visit; against the real app with the same folders
// (keys/folders-pref-real.ps1, tests/fixtures/folders-pref).
//
// In real Chrome at 1600×1000. Chrome's folder picker is stood in for by one that answers with a handle of the page's
// own private file system (OPFS), into which the case copies tests/fixtures/folders-pref: a real handle, which the page
// reads and keeps in IndexedDB as it would one of the computer. The permission a kept handle has at a later visit is
// what the case says (FileSystemHandle.prototype.queryPermission and requestPermission stood in for): "granted" (the
// user allowed the site "on every visit"), "prompt" then "granted" or "denied" (Chrome asks).
//   flow      Preferences > Folders: the Templates and Plugins buttons (the picker asked for, the paths shown), the
//             Scores button (item 2e5b2: the picker asked for, cancelled), OK (MuseScore4.ini); the page loaded again; Home > Plugins: the
//             seven and My Note Names, as the real app's; its panel, Enable (config.json the real app's); real-keys.mscz,
//             Ctrl+A, Plugins > Composing/arranging tools > My Note Names, Ctrl+S (the real app's score); New score >
//             Create from template > My templates, its template, Done, Ctrl+S (the real app's score)
//   ask       the kept folders, the page loaded again with Chrome asking: the page's button and text; Home > Plugins
//             without My Note Names; the button, "granted": My Note Names listed, the templates there
//   denied    the same, "denied": nothing read, the button gone
//   nopicker  a browser without the folder picker (Firefox, Safari): the folder buttons do nothing, as before
//   refresh   the folders picked, then changed in the "file manager" (OPFS) while the page is in the back: when the page
//             comes back (focus) the changed folders are read again; Home > Plugins changes only on "Reload plugins",
//             as on the desktop; a template added is there for New score
// Item 2e5b3a (Instruments and score orders, Musical symbol fonts), against keys/folders-pref-real.ps1 -cases
// newscore,musicfont (the real dir's newscore/ and musicfont/):
//   instruments  Preferences > Folders: the two buttons, OK (MuseScore4.ini); File > New in the same visit: "My genre",
//             "My instruments" (My Whistle) and "My order", as the real app's; My Whistle with My order, Done, Ctrl+S (the
//             real app's score); the page loaded again: both folders read again before the app starts; New score has them
//   musicfont the Musical symbol fonts folder picked, OK; real-keys.mscz, Format > Style: the list of musical symbols fonts
//             with Leipzig, as the real app's; Leipzig, OK: the score drawn with it; Ctrl+S (the real app's score)
//   ask3      the two folders kept, the page loaded again with Chrome asking: nothing read before the start; the page's
//             button, "granted": the app loads the instruments and scans the fonts again; New score has My instruments
// Usage: node tools/engine-probe/keys/folders-pref-check.mjs <outDir> [real dir | - | explore] [case ...]
// Expects `npm run dev:wasm` on port 8091.
import { chromium } from '@playwright/test';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';

const outDir = resolve(process.argv[2] ?? '.cache/2e5b/web');
const arg3 = process.argv[3];
const explore = arg3 === 'explore';
const realDir = arg3 && arg3 !== '-' && !explore ? resolve(arg3) : null;
const ALL = ['flow', 'ask', 'denied', 'nopicker', 'refresh', 'instruments', 'musicfont', 'ask3'];
const cases = process.argv.length > 4 ? process.argv.slice(4) : ALL;
mkdirSync(outDir, { recursive: true });
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const ROOT = resolve(import.meta.dirname, '../../..');
// EngravingFontsController::scanDirectory logs the font's name as a QString, in quotes
const LEIPZIG_ADDED = /Adding custom SMuFL font: "?Leipzig/;
const KEYS = join(ROOT, 'tests/fixtures/editor/real-keys.mscz');
const FIXTURE = join(ROOT, 'tests/fixtures/folders-pref');
const INI_KEY = 'kept-file:/home/web_user/.config/MuseScore/MuseScore4.ini';
const CONFIG_KEY = 'kept-file:/files/data/extensions/config.json';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

// Places on the web, 1600×1000 (from the screenshots of explore). Preferences: Edit, Preferences…, the Folders page in
// the list, each row's folder button (Scores first, 38 px apart), OK. Home > Plugins as in plugins-check.mjs. New score
// as in templates-check.mjs, "My templates" the ninth category.
const pos = (name, fallback) => (process.env[name] ?? fallback).split(',').map(Number);
const EDIT = [60, 55];
const PREFERENCES = [117, 509];
const FOLDERS_PAGE = pos('FOLDERS_PAGE', '437,681');
const ROW_BUTTON = pos('ROW_BUTTON', '1194,296,34');
const rowButton = (i) => [ROW_BUTTON[0], ROW_BUTTON[1] + ROW_BUTTON[2] * i];
const ROWS = { scores: 0, styles: 1, instruments: 2, templates: 3, plugins: 4, soundfonts: 5, musicfonts: 6 };
const OK = [1009, 824];
// A place inside the Preferences dialog with nothing under it (no hover)
const AWAY = [900, 700];
const RELOAD = [1486, 233];
// The label of the fifth card of Home > Plugins: "My Note Names" while the user's plugin is listed, "Note Names" after
const CARD4_LABEL = { x: 307, y: 678, width: 256, height: 24 };
const PLUGINS_MENU_HOME = [95, 255];
const SEARCH = [1211, 174];
const CARD0 = [435, 395];
const ENABLE = [1465, 940];
const MENU_PLUGINS = [292, 55];
const MENU_COMPOSING = pos('MENU_COMPOSING', '360,121');
const MENU_MINE = pos('MENU_MINE', '600,121');
const TEMPLATE_TAB = [887, 267];
const CATEGORIES = [400, 348, 30];
const TEMPLATES = [660, 394, 30];
const DONE = [1229, 808];
const categoryAt = (i) => [CATEGORIES[0], CATEGORIES[1] + CATEGORIES[2] * i];
const templateAt = (i) => [TEMPLATES[0], TEMPLATES[1] + TEMPLATES[2] * i];
// The real app (maximized, 125 %): the plugins' first card, as plugins-check.mjs maps the two
const R = { card0: [393, 370] };
const P0 = [307, 323];
const SCALE = 1.25;
const toReal = ([x, y, w, h]) => [Math.round(R.card0[0] + (x - P0[0]) * SCALE), Math.round(R.card0[1] + (y - P0[1]) * SCALE), Math.round(w * SCALE), Math.round(h * SCALE)];
const CONTENT = [300, 280, 1260, 560];
// Item 2e5b3a. New score (the instruments tab), 1600×1000: the real app's places (maximized, 125 %) less 166 and 7, as
// the places of keys/editor/wizard-web.txt are those of wizard-real.txt (the dialog is drawn at the same size)
const NS = {
  genres: pos('NS_GENRES', '394,348'),
  myGenre: pos('NS_MY_GENRE', '339,716'),
  myGroup: pos('NS_MY_GROUP', '355,686'),
  first: pos('NS_FIRST', '574,386'),
  add: pos('NS_ADD', '840,538'),
  orders: pos('NS_ORDERS', '1044,348'),
  myOrder: pos('NS_MY_ORDER', '919,686'),
  done: DONE,
};
// The New score dialog's content (the three columns), in the page and in the real app's screenshot
const NS_AREA = [300, 300, 1000, 470];
const NS_AREA_REAL = [466, 307, 1000, 470];
// Format > Style (a widget dialog), 1600×1000: the "Musical symbols font" box and, in its open list, the ninth row
// (Leipzig, after the eight fonts of the app); OK
const STYLE_FONT = pos('STYLE_FONT', '823,157');
const STYLE_LEIPZIG = pos('STYLE_LEIPZIG', '823,368');
const STYLE_OK = pos('STYLE_OK', '924,909');
// The open list of fonts, in the page and in the real app's screenshot (902,122 to 1038,390), nine rows each
const STYLE_LIST = pos('STYLE_LIST', '748,113,155,270');
const STYLE_LIST_REAL = [902, 122, 136, 268];
// The first system of real-keys.mscz in the page
const SCORE_AREA = pos('SCORE_AREA', '600,250,700,250');

function filesOf(dir) {
  const out = {};
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else out[relative(dir, p).split('\\').join('/')] = [...readFileSync(p)];
    }
  };
  walk(dir);
  return out;
}

// Two .mscz compared file by file, as compare.mjs does (element ids are random in both apps; the main file is named
// after the archive; the thumbnail is drawn by each): the files that differ, with their first lines that do
function compareScores(realPath, webPath) {
  const load = (p) => {
    const out = {};
    for (const [file, data] of Object.entries(unzipSync(readFileSync(p)))) {
      if (file === 'Thumbnails/thumbnail.png') continue;
      if (file.endsWith('.mscx')) out[file.includes('/') ? file : 'score.mscx'] = strFromU8(data).replace(/<eid>[^<]*<\/eid>/g, '<eid/>').replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>');
      else if (file === 'META-INF/container.xml') out[file] = strFromU8(data).replace(/full-path="[^"/]*\.mscx"/, 'full-path="score.mscx"');
      else out[file] = Buffer.from(data).toString('base64');
    }
    return out;
  };
  const real = load(realPath);
  const web = load(webPath);
  const differ = [];
  for (const file of new Set([...Object.keys(real), ...Object.keys(web)])) {
    if (real[file] === web[file]) continue;
    if (real[file] === undefined || web[file] === undefined) {
      differ.push({ file, only: real[file] === undefined ? 'web' : 'real' });
      continue;
    }
    const a = real[file].split('\n');
    const b = web[file].split('\n');
    const lines = [];
    for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) lines.push({ line: i + 1, real: a[i]?.trim().slice(0, 120), web: b[i]?.trim().slice(0, 120) });
    differ.push({ file, lines: lines.length, first: lines.slice(0, 5) });
  }
  return differ;
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const decoder = await (await browser.newContext()).newPage();
async function gray(png, [x, y, w, h], size = [126, 70]) {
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
const realShot = (c, f) => (realDir && existsSync(join(realDir, c, f)) ? readFileSync(join(realDir, c, f)) : null);
async function sameAsReal(label, web, c, f, limit = 12) {
  const real = realShot(c, f);
  if (!real) return;
  const d = meanDiff(await gray(web, CONTENT), await gray(real, toReal(CONTENT)));
  check(`${label} (the page's content compared with the real app's, in gray)`, d < limit, `mean gray difference ${d.toFixed(1)} of 255`);
}
// Item 2e5b3a: an area of the page against an area of the real app's screenshot, both reduced to the same size
async function sameAreaAsReal(label, web, webArea, c, f, realArea, limit = 12) {
  const real = realShot(c, f);
  if (!real) return;
  const size = [Math.round(webArea[2] / 4), Math.round(webArea[3] / 4)];
  const d = meanDiff(await gray(web, webArea, size), await gray(real, realArea, size));
  check(`${label} (compared with the real app's, in gray)`, d < limit, `mean gray difference ${d.toFixed(1)} of 255`);
}

// The page's stand-ins: the folder picker over OPFS, and the permission of a kept handle (sessionStorage 'perm':
// "granted", or "prompt:granted" / "prompt:denied", the answer requestPermission gives)
function standIns({ noPicker = false } = {}) {
  return ({ noPicker: none }) => {
    window.__pickers = [];
    if (none) {
      delete window.showDirectoryPicker;
      window.showDirectoryPicker = undefined;
      return;
    }
    const at = async (path) => {
      let where = await navigator.storage.getDirectory();
      for (const part of path.split('/').filter(Boolean)) where = await where.getDirectoryHandle(part, { create: true });
      return where;
    };
    window.__opfs = {
      async write(path, bytes) {
        const parts = path.split('/');
        const dir = await at(parts.slice(0, -1).join('/'));
        const h = await dir.getFileHandle(parts[parts.length - 1], { create: true });
        const w = await h.createWritable();
        await w.write(new Uint8Array(bytes));
        await w.close();
      },
    };
    window.showDirectoryPicker = async (options) => {
      window.__pickers.push({ id: options?.id, mode: options?.mode, startIn: options?.startIn && typeof options.startIn === 'object' ? { name: options.startIn.name } : options?.startIn ?? null });
      if (window.__cancelFolder) throw new DOMException('cancelled', 'AbortError');
      return at(window.__nextFolder);
    };
    const proto = globalThis.FileSystemHandle?.prototype;
    if (proto) {
      proto.queryPermission = async function () {
        const perm = sessionStorage.getItem('perm') ?? 'granted';
        return perm.startsWith('prompt') && !window.__allowed ? 'prompt' : 'granted';
      };
      proto.requestPermission = async function () {
        window.__asked = (window.__asked ?? 0) + 1;
        const perm = sessionStorage.getItem('perm') ?? 'granted';
        const answer = perm.startsWith('prompt:') ? perm.slice(7) : 'granted';
        if (answer === 'granted') window.__allowed = true;
        return answer;
      };
    }
  };
}

async function open(name, { noPicker = false, dir = name } = {}) {
  const profile = join(outDir, dir, 'profile');
  mkdirSync(join(outDir, name), { recursive: true });
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chrome',
    headless: process.env.HEADED !== '1',
    viewport: { width: 1600, height: 1000 },
    locale: 'en-US',
    acceptDownloads: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
  });
  await context.addInitScript(standIns(), { noPicker });
  // No save picker: Ctrl+S downloads the score, which the case keeps
  await context.addInitScript(() => {
    delete window.showSaveFilePicker;
    window.showSaveFilePicker = undefined;
  });
  const page = context.pages()[0] ?? await context.newPage();
  const errors = [];
  const log = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
    log.push(`[pageerror] ${e.message}`);
  });
  page.on('console', (m) => log.push(m.text()));
  const out = join(outDir, name);
  const t = {
    page, errors, log, context, out,
    async load(perm = null) {
      await page.goto(`${BASE}THIRD-PARTY-NOTICES.txt`, { waitUntil: 'load' });
      await page.evaluate((p) => (p ? sessionStorage.setItem('perm', p) : sessionStorage.removeItem('perm')), perm);
      await page.goto(BASE, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(4000);
    },
    async shot(s) {
      const file = join(out, `${s}.png`);
      await page.screenshot({ path: file, scale: 'css' });
      return readFileSync(file);
    },
    async click([x, y], wait = 700) {
      await page.mouse.click(x, y);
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
    async putFolders(subs = ['Plugins', 'Templates']) {
      for (const sub of subs) {
        for (const [rel, data] of Object.entries(filesOf(join(FIXTURE, sub)))) await page.evaluate(([p, b]) => window.__opfs.write(p, b), [`pref/${sub}/${rel}`, data]);
      }
    },
    set: (values) => page.evaluate((v) => Object.assign(window, v), values),
    label: () => page.screenshot({ clip: CARD4_LABEL }),
    pickers: () => page.evaluate(() => window.__pickers),
    ini: () => page.evaluate((k) => localStorage.getItem(k) ?? '', INI_KEY),
    config: () => page.evaluate((k) => localStorage.getItem(k), CONFIG_KEY),
    state: () => page.evaluate(() => ({
      status: document.querySelector('#status').textContent,
      allow: document.querySelector('#allow-folders').hidden ? null : document.querySelector('#allow-folders').textContent,
      asked: window.__asked ?? 0,
    })),
    async openScore(file) {
      await page.locator('#file').setInputFiles(file);
      await page.waitForFunction((n) => document.querySelector('#status').textContent === n, basename(file), { timeout: 60_000 });
      await page.waitForTimeout(2500);
    },
    async save(to) {
      const dl = page.waitForEvent('download', { timeout: 30_000 }).catch(() => null);
      await page.keyboard.press('Control+s');
      const d = await dl;
      if (d) copyFileSync(await d.path(), to);
      return Boolean(d);
    },
    close: () => {
      writeFileSync(join(out, 'console.txt'), log.join('\n'));
      return context.close();
    },
  };
  return t;
}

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
    else if (kind === 'folder') await t.set({ __nextFolder: arg });
    else if (kind === 'action') await action(t, arg, 2500);
    else throw new Error(`unknown step ${step}`);
  }
}

// Preferences > Folders, the two buttons, OK: the folders picked and kept, as a user does
async function pickBoth(t) {
  await t.putFolders();
  await t.click(EDIT, 800);
  await t.click(PREFERENCES, 3000);
  await t.click(FOLDERS_PAGE, 1500);
  await t.set({ __nextFolder: 'pref/Templates' });
  await t.click(rowButton(ROWS.templates), 2500);
  await t.set({ __nextFolder: 'pref/Plugins' });
  await t.click(rowButton(ROWS.plugins), 2500);
}

// Item 2e5b3a: an action of the app, as its menu item or key would run it
async function action(t, code, wait = 1500) {
  await t.page.evaluate((c) => window.muapi.Module.ccall('dispatchAction', null, ['string'], [c]), code);
  await t.page.waitForTimeout(wait);
}

// Item 2e5b3a: Preferences > Folders, the buttons of these rows (instruments, musicfonts), OK; with checks, what the
// picker was asked, what the page read and what MuseScore4.ini keeps
const THIRD = {
  instruments: { folder: 'pref/Instruments', path: '/computer/instruments/Instruments', files: 1, key: 'paths\\userInstruments' },
  musicfonts: { folder: 'pref/MusicFonts', path: '/computer/musicfonts/MusicFonts', files: 3, key: 'paths\\myMusicFonts' },
};
async function pickThird(t, kinds, checks) {
  await t.click(EDIT, 800);
  await t.click(PREFERENCES, 3000);
  await t.click(FOLDERS_PAGE, 1500);
  await t.move(AWAY, 500);
  const before = await t.shot('01-folders');
  for (const kind of kinds) {
    await t.set({ __nextFolder: THIRD[kind].folder });
    await t.click(rowButton(ROWS[kind]), 2500);
  }
  await t.move(AWAY, 500);
  const after = await t.shot('02-picked');
  if (checks) {
    const asked = await t.pickers();
    const want = kinds.map((k) => ({ id: `folders-${k}`, mode: 'read', startIn: 'documents' }));
    check(`${kinds.join(', ')}: the rows' buttons open the browser's folder picker, to read, in Documents`, JSON.stringify(asked) === JSON.stringify(want), JSON.stringify(asked));
    const picked = t.log.filter((l) => l.startsWith('[js] folder picked'));
    check(`${kinds.join(', ')}: the page read the folders into the app`, kinds.every((k) => picked.some((l) => l.includes(`${THIRD[k].path}, ${THIRD[k].files} files`))), picked.join(' | '));
    check(`${kinds.join(', ')}: the rows show the new paths`, Buffer.compare(before, after) !== 0);
  }
  await t.click(OK, 2500);
  if (checks) {
    const ini = await t.ini();
    check(`${kinds.join(', ')}: OK keeps the real app's keys with the paths`, kinds.every((k) => ini.includes(`${THIRD[k].key}=${THIRD[k].path}`)), ini.replace(/\n/g, ' ').slice(0, 400));
  }
}

const pluginsLogged = (t) => t.log.filter((l) => l.includes('[js] kept folders') || l.includes('[js] folder')).join(' | ');
async function showPlugins(t) {
  await t.click(PLUGINS_MENU_HOME, 1500);
  await t.page.waitForTimeout(4000);
}

for (const name of cases) {
  console.log(`--- ${name}`);
  rmSync(join(outDir, name), { recursive: true, force: true });
  const t = await open(name, { noPicker: name === 'nopicker' });
  await t.load();

  if (explore) {
    await t.putFolders(['Plugins', 'Templates', 'Instruments', 'MusicFonts']);
    await runSteps(t, process.env.FOLDERS_EXPLORE ?? 'shot:00-home');
    console.log(JSON.stringify(await t.pickers()), await t.ini());
    await t.close();
    continue;
  }

  if (name === 'flow') {
    await t.putFolders();
    await t.click(EDIT, 800);
    await t.click(PREFERENCES, 3000);
    await t.click(FOLDERS_PAGE, 1500);
    const before = await t.shot('01-folders');
    await t.set({ __nextFolder: 'pref/Templates' });
    await t.click(rowButton(ROWS.templates), 2500);
    await t.set({ __nextFolder: 'pref/Plugins' });
    await t.click(rowButton(ROWS.plugins), 2500);
    // Item 2e5b2: the Scores button asks too (keys/folders-start-check.mjs); cancelled here
    await t.set({ __cancelFolder: true });
    await t.click(rowButton(ROWS.scores), 1500);
    await t.set({ __cancelFolder: false });
    const after = await t.shot('02-picked');
    const asked = await t.pickers();
    check('flow: Templates and Plugins open the browser\'s folder picker, to read, in Documents ("folders-templates", "folders-plugins")',
      JSON.stringify(asked.slice(0, 2)) === JSON.stringify([{ id: 'folders-templates', mode: 'read', startIn: 'documents' }, { id: 'folders-plugins', mode: 'read', startIn: 'documents' }]), JSON.stringify(asked));
    check('flow: the Scores button asks too (item 2e5b2), and cancelled changes nothing', asked.length === 3 && asked[2].id === 'folders-scores', `${asked.length} pickers`);
    const picked = t.log.filter((l) => l.startsWith('[js] folder picked'));
    check('flow: the page read the two folders (My Wizard.mscz; the plugin\'s QML and picture)',
      picked.some((l) => l.includes('/computer/templates/Templates, 1 files')) && picked.some((l) => l.includes('/computer/plugins/Plugins, 2 files')), picked.join(' | '));
    check('flow: the rows show the new paths (the page changed where the two rows are)', Buffer.compare(before, after) !== 0);
    await t.click(OK, 2500);
    const ini = await t.ini();
    check('flow: OK keeps the real app\'s keys with the paths (paths\\myTemplates, paths\\myPlugins)',
      ini.includes('paths\\myTemplates=/computer/templates/Templates') && ini.includes('paths\\myPlugins=/computer/plugins/Plugins'), ini.replace(/\n/g, ' '));

    // The next visit: the folders read again before the app starts (Chrome allowed them "on every visit")
    await t.load();
    const readAgain = t.log.findLast((l) => l.startsWith('[js] kept folders put back')) ?? '';
    check('flow: at the next visit the two folders are read again before the app starts',
      readAgain.includes('/computer/templates/Templates (1 files)') && readAgain.includes('/computer/plugins/Plugins (2 files)'), readAgain);
    const st = await t.state();
    check('flow: no button when the browser doesn\'t ask', st.allow === null, JSON.stringify(st));
    await showPlugins(t);
    const list = await t.shot('03-plugins');
    await sameAsReal('flow: Home > Plugins lists the seven and My Note Names, with its picture, all Disabled, as the real app', list, 'plugins', '01-plugins.png');
    await t.click(SEARCH, 300);
    await t.key('Control+A', 100);
    await t.page.keyboard.type('My', { delay: 40 });
    await t.page.waitForTimeout(1500);
    const search = await t.shot('04-search');
    await sameAsReal('flow: the search "My" leaves My Note Names', search, 'plugins', '02-search.png');
    await t.click(CARD0, 1500);
    const panel = await t.shot('05-panel');
    await sameAsReal('flow: its panel (version 1.0, "Not defined", Enable)', panel, 'plugins', '03-panel.png', 15);
    await t.click(ENABLE, 1500);
    await t.shot('06-enabled');
    const config = await t.config();
    const realConfig = realDir && existsSync(join(realDir, 'plugins', 'extensions-config.after.json')) ? readFileSync(join(realDir, 'plugins', 'extensions-config.after.json'), 'utf8') : null;
    if (realConfig) check('flow: Enable writes the real app\'s config.json, byte by byte (the user\'s plugin by its address)', config === realConfig.replace(/^\uFEFF/, ''), config?.slice(0, 200));
    else check('flow: Enable writes config.json with the user\'s plugin', config?.includes('mynotenames'), config?.slice(0, 200));

    // The plugin run on a score, from the Plugins menu
    await t.openScore(KEYS);
    await t.key('Escape');
    await t.key('Control+a', 500);
    await t.click(MENU_PLUGINS, 900);
    await t.move(MENU_COMPOSING, 900);
    await t.shot('07-menu');
    await t.click(MENU_MINE, 2500);
    await t.shot('08-ran');
    const savedRun = join(t.out, 'run.mscz');
    check('flow: Ctrl+S saves the score after My Note Names', await t.save(savedRun));
    const realRun = realDir ? join(realDir, 'run', 'real-keys.mscz') : null;
    if (realRun && existsSync(realRun) && existsSync(savedRun)) {
      const differ = compareScores(realRun, savedRun);
      writeFileSync(join(t.out, 'compare-run.json'), JSON.stringify(differ, null, 1));
      check('flow: the score is the real app\'s after the same plugin (file by file, but the thumbnail)', !differ.length, JSON.stringify(differ).slice(0, 600));
    }

    // A score from the user's template, in this tab: File > Close first (with a score open, File > New opens a new tab)
    await t.page.evaluate(() => window.muapi.Module.ccall('dispatchAction', null, ['string'], ['file-close']));
    await t.page.waitForTimeout(2500);
    await t.key('Control+n', 3500);
    await t.click(TEMPLATE_TAB, 2500);
    const tab = await t.shot('09-templates');
    await t.click(categoryAt(8), 1800);
    await t.shot('10-mytemplates');
    await t.click(templateAt(0), 2500);
    await t.shot('11-chosen');
    await t.click(DONE, 6000);
    await t.shot('12-score');
    const savedTpl = join(t.out, 'mywizard.mscz');
    check('flow: a score from My templates > My Wizard, saved', await t.save(savedTpl));
    const realTpl = realDir ? join(realDir, 'templates', 'mywizard.mscz') : null;
    if (realTpl && existsSync(realTpl) && existsSync(savedTpl)) {
      const differ = compareScores(realTpl, savedTpl);
      writeFileSync(join(t.out, 'compare-template.json'), JSON.stringify(differ, null, 1));
      check('flow: the score from the user\'s template is the real app\'s (file by file, but the thumbnail)', !differ.length, JSON.stringify(differ).slice(0, 600));
    }
    const realTab = realShot('templates', '02-mytemplates.png');
    if (realTab) check('flow: (the real app\'s "My templates" screenshot is there to look at)', true);
    void tab;
  }

  if (name === 'ask' || name === 'denied') {
    await pickBoth(t);
    await t.click(OK, 2500);
    await t.load(name === 'ask' ? 'prompt:granted' : 'prompt:denied');
    const st = await t.state();
    await t.shot('01-start');
    check(`${name}: the browser asks first: the page's button "Allow your folders" and its text`,
      st.allow === 'Allow your folders' && st.status === 'The browser asks before the page reads your chosen folders again.', JSON.stringify(st));
    const waiting = t.log.findLast((l) => l.startsWith('[js] kept folders read')) ?? '';
    check(`${name}: nothing read before the start; both folders waiting`, waiting.includes('none') && waiting.includes('/computer/templates/Templates') && waiting.includes('/computer/plugins/Plugins'), waiting);
    await showPlugins(t);
    await t.shot('02-plugins-before');
    const before = await t.page.evaluate(() => window.muapi.Module.FS.analyzePath('/computer/plugins/Plugins').exists);
    check(`${name}: until then the app has no files at the plugins' path`, !before);
    await t.page.locator('#allow-folders').click();
    await t.page.waitForTimeout(3000);
    const after = await t.state();
    const allowed = t.log.find((l) => l.startsWith('[js] folders allowed')) ?? '';
    await showPlugins(t);
    const list = await t.shot('03-plugins-after');
    const exists = await t.page.evaluate(() => ['/computer/plugins/Plugins/My Note Names/mynotenames.qml', '/computer/templates/Templates/My Wizard.mscz'].map((p) => window.muapi.Module.FS.analyzePath(p).exists));
    if (name === 'ask') {
      check('ask: the button asks the browser for both, and both are read into the app', after.asked === 2 && exists.every(Boolean) && allowed.includes('/computer/plugins/Plugins (2 files)'), `${JSON.stringify(after)} ${allowed} ${JSON.stringify(exists)}`);
      check('ask: the button is gone, the status is "Ready"', after.allow === null && after.status.startsWith('Ready'), JSON.stringify(after));
      check('ask: the app listed the plugins again ("[folders] the page read the folders")', t.log.some((l) => l.includes('the page read the folders of Preferences > Folders again')));
      await sameAsReal('ask: Home > Plugins now lists My Note Names, as the real app', list, 'plugins', '01-plugins.png');
    } else {
      check('denied: nothing read; the button is gone for this visit', !exists.some(Boolean) && after.allow === null && allowed.includes('refused'), `${JSON.stringify(after)} ${allowed}`);
    }
  }

  if (name === 'refresh') {
    await pickBoth(t);
    await t.click(OK, 2500);
    // As on the desktop, a plugins folder chosen in Preferences is listed at "Reload plugins" (or the next start): the
    // tag reloads nothing when the path changes
    await showPlugins(t);
    await t.move(AWAY, 500);
    const unlisted = await t.label();
    await t.shot('00-plugins-picked');
    await t.click(RELOAD, 3000);
    await t.move(AWAY, 500);
    const listed = await t.label();
    await t.shot('01-plugins');
    check('refresh: the folder just chosen: "Reload plugins" lists My Note Names', Buffer.compare(unlisted, listed) !== 0);
    // In the "file manager": the plugin's folder removed, a second template added (a copy of the first)
    await t.page.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const pref = await root.getDirectoryHandle('pref');
      await (await pref.getDirectoryHandle('Plugins')).removeEntry('My Note Names', { recursive: true });
    });
    const tpl = [...readFileSync(join(FIXTURE, 'Templates', 'My Wizard.mscz'))];
    await t.page.evaluate((b) => window.__opfs.write('pref/Templates/Second.mscz', b), tpl);
    const unchanged = t.log.filter((l) => l.startsWith('[js] folders read again')).length;
    check('refresh: nothing read again while the page stays in front', unchanged === 0, `${unchanged} lines`);
    await t.page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await t.page.waitForTimeout(2000);
    const again = t.log.findLast((l) => l.startsWith('[js] folders read again')) ?? '';
    check('refresh: when the page comes back, the two changed folders are read again',
      again.includes('/computer/plugins/Plugins (0 files)') && again.includes('/computer/templates/Templates (2 files)'), again);
    const fsNow = await t.page.evaluate(() => ['/computer/plugins/Plugins/My Note Names/mynotenames.qml', '/computer/templates/Templates/Second.mscz'].map((p) => window.muapi.Module.FS.analyzePath(p).exists));
    check("refresh: the app's file system has the folders as they are now", !fsNow[0] && fsNow[1], JSON.stringify(fsNow));
    const stillListed = await t.label();
    await t.shot('02-before-reload');
    check('refresh: Home > Plugins still lists My Note Names until "Reload plugins", as on the desktop', Buffer.compare(listed, stillListed) === 0);
    await t.click(RELOAD, 3000);
    await t.move(AWAY, 500);
    const reloaded = await t.label();
    await t.shot('03-reloaded');
    check('refresh: "Reload plugins" lists the plugins as the folder is now (My Note Names gone)', Buffer.compare(listed, reloaded) !== 0);
    // Focus again with nothing changed: nothing read
    const lines = t.log.filter((l) => l.startsWith('[js] folders read again')).length;
    await t.page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await t.page.waitForTimeout(1500);
    check('refresh: back again with nothing changed, nothing read again', t.log.filter((l) => l.startsWith('[js] folders read again')).length === lines);
  }

  if (name === 'instruments') {
    await t.putFolders(['Instruments', 'MusicFonts']);
    await pickThird(t, ['instruments', 'musicfonts'], true);
    // File > New in the same visit: the desktop app loads the instruments again when the row's path changes
    await action(t, 'file-new', 4000);
    await t.move(AWAY, 300);
    await sameAreaAsReal('instruments: New score in the same visit lists the family "My instruments"', await t.shot('03-newscore'), NS_AREA, 'newscore', '01-newscore.png', NS_AREA_REAL);
    await t.click(NS.genres, 1200);
    await sameAreaAsReal('instruments: the list of genres ends with "My genre"', await t.shot('04-genres'), NS_AREA, 'newscore', '02-genres.png', NS_AREA_REAL);
    await t.click(NS.myGenre, 1500);
    await sameAreaAsReal('instruments: "My genre": My instruments > My Whistle', await t.shot('05-mygenre'), NS_AREA, 'newscore', '03-mygenre.png', NS_AREA_REAL);
    await t.click(NS.first, 500);
    await t.click(NS.add, 1200);
    await sameAreaAsReal('instruments: My Whistle added, with its description', await t.shot('06-added'), NS_AREA, 'newscore', '04-added.png', NS_AREA_REAL);
    await t.click(NS.orders, 1200);
    await sameAreaAsReal('instruments: the list of score orders has "My order" before Custom', await t.shot('07-orders'), NS_AREA, 'newscore', '05-orders.png', NS_AREA_REAL);
    await t.click(NS.myOrder, 1500);
    await sameAreaAsReal('instruments: "Order: My order"', await t.shot('08-myorder'), NS_AREA, 'newscore', '06-myorder.png', NS_AREA_REAL);
    await t.click(NS.done, 6000);
    await t.shot('09-score');
    const saved = join(t.out, 'mywhistle.mscz');
    check('instruments: Done, Ctrl+S saves the score with My Whistle', await t.save(saved));
    const real = realDir ? join(realDir, 'newscore', 'mywhistle.mscz') : null;
    if (real && existsSync(real) && existsSync(saved)) {
      const differ = compareScores(real, saved);
      writeFileSync(join(t.out, 'compare-newscore.json'), JSON.stringify(differ, null, 1));
      check('instruments: the score with the user\'s instrument and order is the real app\'s (file by file, but the thumbnail)', !differ.length, JSON.stringify(differ).slice(0, 600));
    }
    // The next visit: both folders read again before the app starts
    await t.load();
    const readAgain = t.log.findLast((l) => l.startsWith('[js] kept folders put back')) ?? '';
    check('instruments: at the next visit both folders are read again before the app starts',
      readAgain.includes('/computer/instruments/Instruments (1 files)') && readAgain.includes('/computer/musicfonts/MusicFonts (3 files)'), readAgain);
    await action(t, 'file-new', 4000);
    await t.move(AWAY, 300);
    await sameAreaAsReal('instruments: at the next visit New score lists "My instruments" again', await t.shot('10-next-visit'), NS_AREA, 'newscore', '01-newscore.png', NS_AREA_REAL);
  }

  if (name === 'musicfont') {
    await t.putFolders(['MusicFonts']);
    await pickThird(t, ['musicfonts'], true);
    await t.openScore(KEYS);
    await t.key('Escape');
    const leland = await t.shot('03-score');
    await action(t, 'edit-style', 3500);
    await t.shot('04-style');
    await t.click(STYLE_FONT, 1500);
    const list = await t.shot('05-fonts');
    await sameAreaAsReal('musicfont: Format > Style > Score: the musical symbols fonts end with Leipzig, the user\'s', list, STYLE_LIST, 'musicfont', '02-fonts.png', STYLE_LIST_REAL, 20);
    await t.click(STYLE_LEIPZIG, 2500);
    await t.shot('06-leipzig');
    await t.click(STYLE_OK, 3500);
    await t.key('Escape');
    const leipzig = await t.shot('07-score');
    check('musicfont: Leipzig, OK: the score is drawn with another font', meanDiff(await gray(leland, SCORE_AREA), await gray(leipzig, SCORE_AREA)) > 0.3,
      `mean gray difference ${meanDiff(await gray(leland, SCORE_AREA), await gray(leipzig, SCORE_AREA)).toFixed(2)}`);
    const fontsLogged = t.log.filter((l) => l.includes('Adding custom SMuFL font') || l.includes('not found')).join(' | ');
    // The app logs the name as a QString, in quotes: Adding custom SMuFL font: "Leipzig"
    check('musicfont: the app added the user\'s font from its folder ("Adding custom SMuFL font: Leipzig")', LEIPZIG_ADDED.test(fontsLogged), fontsLogged.slice(0, 300));
    const saved = join(t.out, 'real-keys.mscz');
    check('musicfont: Ctrl+S saves the score', await t.save(saved));
    const real = realDir ? join(realDir, 'musicfont', 'real-keys.mscz') : null;
    if (real && existsSync(real) && existsSync(saved)) {
      const differ = compareScores(real, saved);
      writeFileSync(join(t.out, 'compare-musicfont.json'), JSON.stringify(differ, null, 1));
      check('musicfont: the score with Leipzig is the real app\'s (file by file, but the thumbnail: the style loaded from its metadata too)', !differ.length, JSON.stringify(differ).slice(0, 600));
    }
  }

  if (name === 'ask3') {
    await t.putFolders(['Instruments', 'MusicFonts']);
    await pickThird(t, ['instruments', 'musicfonts'], false);
    await t.load('prompt:granted');
    const st = await t.state();
    const waiting = t.log.findLast((l) => l.startsWith('[js] kept folders read')) ?? '';
    check('ask3: the browser asks first: the page\'s button, nothing read before the start, both folders waiting',
      st.allow === 'Allow your folders' && waiting.includes('none') && waiting.includes('/computer/instruments/Instruments') && waiting.includes('/computer/musicfonts/MusicFonts'), `${JSON.stringify(st)} ${waiting}`);
    const before = await t.page.evaluate(() => window.muapi.Module.FS.analyzePath('/computer/instruments/Instruments/My Instruments.xml').exists);
    check('ask3: until then the app has no files at the instruments\' path', !before);
    await t.page.locator('#allow-folders').click();
    await t.page.waitForTimeout(3500);
    const allowed = t.log.find((l) => l.startsWith('[js] folders allowed')) ?? '';
    check('ask3: the button reads both folders', allowed.includes('/computer/instruments/Instruments (1 files)') && allowed.includes('/computer/musicfonts/MusicFonts (3 files)'), allowed);
    check('ask3: the app loads the instruments and score orders again', t.log.some((l) => l.includes('[folders] the instruments and score orders loaded again: /computer/instruments/Instruments')));
    const scannedAt = t.log.findIndex((l) => l.includes('[folders] the musical symbol fonts scanned again: /computer/musicfonts/MusicFonts'));
    check('ask3: the app scans the musical symbol fonts again (Leipzig added)', scannedAt >= 0 && t.log.slice(scannedAt).some((l) => LEIPZIG_ADDED.test(l)));
    await action(t, 'file-new', 4000);
    await t.move(AWAY, 300);
    await sameAreaAsReal('ask3: New score now lists "My instruments", as the real app', await t.shot('02-newscore'), NS_AREA, 'newscore', '01-newscore.png', NS_AREA_REAL);
  }

  if (name === 'nopicker') {
    await t.click(EDIT, 800);
    await t.click(PREFERENCES, 3000);
    await t.click(FOLDERS_PAGE, 1500);
    await t.move(AWAY, 1000);
    const before = await t.shot('01-folders');
    await t.click(rowButton(ROWS.templates), 1500);
    await t.click(rowButton(ROWS.plugins), 1500);
    await t.move(AWAY, 1000);
    const after = await t.shot('02-after');
    check('nopicker: without the folder picker the buttons do nothing (the page as before)', Buffer.compare(before, after) === 0);
    await t.click(OK, 2500);
    const ini = await t.ini();
    check('nopicker: no path written', !ini.includes('/computer/'), ini.replace(/\n/g, ' '));
  }

  check(`${name}: no error in the page`, !t.errors.length, t.errors.join(' | '));
  console.log('      ' + pluginsLogged(t).slice(0, 600));
  await t.close();
}

writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
