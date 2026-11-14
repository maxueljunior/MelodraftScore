// Item 2e5b2 of docs/PARIDADE.md: Edit > Preferences > Folders on the web, Scores and Styles: the folder button picks a
// folder of the computer with the browser's folder picker (Chrome, Edge), the page keeps it without reading it, and the
// browser's file pickers start there where the real app's dialogs start in that folder (keys/folders-start-real.ps1):
// File > Open (until a score is opened through it; then the last score's folder), the first save and Save as of a new
// score (the name "Untitled score.mscz"), its first Export, and Format > Load style and Save style (no name). Load
// style and Save style themselves are new on the web here: the score after MuseJazz.mss is loaded, and the style saved,
// against the real app's.
//
// In real Chrome at 1600×1000. The browser's pickers are stood in for by ones that answer with handles of the page's
// own private file system (OPFS) and keep what they were asked (window.__pickers: the kind, the id, the types, the
// suggested name, and startIn as "documents" or { handle: <name> }); a picker answers with window.__next[kind] (a path
// in OPFS) or cancels when that is null.
//   start     Preferences > Folders: Scores and Styles (the folder picker asked, the paths shown, OK: MuseScore4.ini, no
//             folder read); Ctrl+O and the page's Open button start in Scores; a new score (General > Treble Clef):
//             Ctrl+S, then Save as, start in Scores with "Untitled score.mscz"; File > Export > Export… starts in
//             Scores; Load style and Save style start in Styles; the page loaded again: Ctrl+O in Scores again; a score
//             opened through File > Open: Ctrl+O then starts where the browser remembers (Documents and the id), as the
//             real app starts in the last score's folder
//   style     real-keys.mscz: Format > Load style with MuseJazz.mss, Ctrl+S (the real app's score, file by file);
//             Format > Save style (the real app's .mss, byte by byte); both pickers start in Styles
//   nostart   no folder chosen: every picker starts as before (Documents), Load style and Save style work
//   nopicker  a browser without the folder picker (Firefox, Safari): the Scores and Styles buttons do nothing
// Usage: node tools/engine-probe/keys/folders-start-check.mjs <outDir> [real dir | - | explore] [case ...]
// Expects `npm run dev:wasm` on port 8091.
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';

const outDir = resolve(process.argv[2] ?? '.cache/2e5b2/web');
const arg3 = process.argv[3];
const explore = arg3 === 'explore';
const realDir = arg3 && arg3 !== '-' && !explore ? resolve(arg3) : null;
const ALL = ['start', 'style', 'nostart', 'nopicker'];
const cases = process.argv.length > 4 ? process.argv.slice(4) : ALL;
mkdirSync(outDir, { recursive: true });
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const ROOT = resolve(import.meta.dirname, '../../..');
const KEYS = join(ROOT, 'tests/fixtures/editor/real-keys.mscz');
const BASE_SCORE = join(ROOT, 'tests/fixtures/note-input/base.mscz');
const JAZZ = join(ROOT, 'tests/fixtures/import-options/MuseJazz.mss');
const INI_KEY = 'kept-file:/home/web_user/.config/MuseScore/MuseScore4.ini';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

// Places on the web, 1600×1000 (from the screenshots of explore, and folders-pref-check.mjs, export-formats.mjs and
// templates-check.mjs). Each can be given by an environment variable of the same name ("x,y").
const pos = (name, fallback) => (process.env[name] ?? fallback).split(',').map(Number);
const EDIT = [60, 55];
const PREFERENCES = [117, 509];
const FOLDERS_PAGE = pos('FOLDERS_PAGE', '437,681');
const ROW_BUTTON = pos('ROW_BUTTON', '1194,296,34');
const rowButton = (i) => [ROW_BUTTON[0], ROW_BUTTON[1] + ROW_BUTTON[2] * i];
const ROWS = { scores: 0, styles: 1 };
const OK = [1009, 824];
const FILE_MENU = [18, 55];
const EXPORT_ITEM = [70, 316];
const EXPORT_BUTTON = [991, 758];
const FORMAT_MENU = pos('FORMAT_MENU', '185,55');
const LOAD_STYLE = pos('LOAD_STYLE', '240,348');
const SAVE_STYLE = pos('SAVE_STYLE', '240,380');
const TEMPLATE_TAB = [887, 267];
const FIRST_CATEGORY = [400, 348];
const FIRST_TEMPLATE = [660, 394];
const DONE = [1229, 808];

// Two .mscz compared file by file, as compare.mjs does (element ids are random in both apps; the main file is named
// after the archive; the thumbnail is drawn by each)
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

// The page's stand-ins: the browser's pickers over OPFS, which keep what they were asked
function standIns() {
  return ({ noPicker }) => {
    window.__pickers = [];
    window.__next = { folder: null, open: null, save: null };
    const at = async (path, create = true) => {
      let where = await navigator.storage.getDirectory();
      for (const part of path.split('/').filter(Boolean)) where = await where.getDirectoryHandle(part, { create });
      return where;
    };
    const fileAt = async (path, create) => {
      const parts = path.split('/');
      return (await at(parts.slice(0, -1).join('/'))).getFileHandle(parts[parts.length - 1], { create });
    };
    window.__opfs = {
      async write(path, bytes) {
        const w = await (await fileAt(path, true)).createWritable();
        await w.write(new Uint8Array(bytes));
        await w.close();
      },
      async read(path) {
        try {
          return [...new Uint8Array(await (await (await fileAt(path, false)).getFile()).arrayBuffer())];
        } catch {
          return null;
        }
      },
    };
    const startIn = (s) => (s && typeof s === 'object' ? { handle: s.name, kind: s.kind } : s ?? null);
    const record = (kind, o) => window.__pickers.push({
      kind, id: o?.id, mode: o?.mode, startIn: startIn(o?.startIn), suggestedName: o?.suggestedName,
      types: o?.types?.map((t) => `${t.description} ${Object.values(t.accept)[0].join(' ')}`),
    });
    const answer = (kind) => {
      const next = window.__next[kind];
      if (next == null) throw new DOMException('cancelled', 'AbortError');
      return next;
    };
    if (noPicker) {
      window.showDirectoryPicker = undefined;
    } else {
      window.showDirectoryPicker = async (o) => {
        record('folder', o);
        return at(answer('folder'));
      };
    }
    window.showOpenFilePicker = async (o) => {
      record('open', o);
      return [await fileAt(answer('open'), false)];
    };
    window.showSaveFilePicker = async (o) => {
      record('save', o);
      return fileAt(answer('save'), true);
    };
  };
}

async function open(name, { noPicker = false } = {}) {
  const profile = join(outDir, name, 'profile');
  mkdirSync(join(outDir, name), { recursive: true });
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chrome',
    headless: process.env.HEADED !== '1',
    viewport: { width: 1600, height: 1000 },
    locale: 'en-US',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
  });
  await context.addInitScript(standIns(), { noPicker });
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
    async load() {
      await page.goto(BASE, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(4000);
    },
    async shot(s) {
      await page.screenshot({ path: join(out, `${s}.png`), scale: 'css' });
    },
    async click([x, y], wait = 700) {
      await page.mouse.click(x, y);
      await page.waitForTimeout(wait);
    },
    async key(k, wait = 400) {
      await page.keyboard.press(k);
      await page.waitForTimeout(wait);
    },
    next: (kind, path) => page.evaluate(([k, p]) => { window.__next[k] = p; }, [kind, path]),
    write: (path, file) => page.evaluate(([p, b]) => window.__opfs.write(p, b), [path, [...readFileSync(file)]]),
    async read(path, to) {
      const bytes = await page.evaluate((p) => window.__opfs.read(p), path);
      if (bytes && to) writeFileSync(to, Buffer.from(bytes));
      return bytes ? Buffer.from(bytes) : null;
    },
    pickers: () => page.evaluate(() => window.__pickers),
    async lastPicker(before) {
      const all = await t.pickers();
      return all.length > before ? all[all.length - 1] : null;
    },
    count: () => page.evaluate(() => window.__pickers.length),
    ini: () => page.evaluate((k) => localStorage.getItem(k) ?? '', INI_KEY),
    status: () => page.locator('#status').textContent(),
    action: (a) => page.evaluate((x) => window.muapi.Module.ccall('dispatchAction', null, ['string'], [x]), a),
    async waitStatus(re, timeout = 20_000) {
      await page.waitForFunction((s) => new RegExp(s).test(document.querySelector('#status').textContent), re.source, { timeout }).catch(() => {});
    },
    close: () => {
      writeFileSync(join(out, 'console.txt'), log.join('\n'));
      return context.close();
    },
  };
  return t;
}

// The picker a step asked for: kind, and where it started
async function asked(t, label, run) {
  const before = await t.count();
  await run();
  await t.page.waitForTimeout(1200);
  const p = await t.lastPicker(before);
  console.log(`      ${label}: ${JSON.stringify(p)}`);
  return p;
}
const startedIn = (p, name) => p?.startIn?.handle === name && p?.startIn?.kind === 'directory';

async function preferencesFolders(t) {
  await t.click(EDIT, 800);
  await t.click(PREFERENCES, 3000);
  await t.click(FOLDERS_PAGE, 1500);
}

async function newScore(t) {
  // File > New by the app's action (the page's Open button may have kept the keys)
  await t.action('file-new');
  await t.page.waitForFunction(() => [...document.querySelectorAll('.qt-decorated-window .window-name, .window-name')].some((e) => /New score/.test(e.textContent)), null, { timeout: 20_000 }).catch(() => {});
  await t.page.waitForTimeout(2500);
  await t.click(TEMPLATE_TAB, 2500);
  await t.click(FIRST_CATEGORY, 1500);
  await t.click(FIRST_TEMPLATE, 2000);
  await t.click(DONE, 6000);
}

async function openKeys(t, file = KEYS) {
  await t.page.locator('#file').setInputFiles(file);
  await t.page.waitForTimeout(6000);
  await t.key('Escape');
}

// Format > Load style and Save style, by the menu (VIA_ACTION=1: by the app's action, as a key would)
async function loadStyle(t) {
  if (process.env.VIA_ACTION === '1') return t.action('load-style');
  await t.click(FORMAT_MENU, 900);
  await t.click(LOAD_STYLE, 1500);
}
async function saveStyle(t) {
  if (process.env.VIA_ACTION === '1') return t.action('save-style');
  await t.click(FORMAT_MENU, 900);
  await t.click(SAVE_STYLE, 1500);
}

const realDialog = (c, step) => {
  const f = realDir ? join(realDir, c, `${step}.dialog.json`) : null;
  return f && existsSync(f) ? JSON.parse(readFileSync(f, 'utf8').replace(/^﻿/, '')) : null;
};
const lastFolderName = (p) => String(p ?? '').split(/[\\/]/).filter(Boolean).pop();
// The real app's dialog: started in its folder named so (the case's Scores or Styles), with this name in it
function realSays(label, c, step, folder, fileName) {
  const d = realDialog(c, step);
  if (!d) return;
  check(`${label}: (the real app's dialog: in ${folder}, name "${fileName}")`, lastFolderName(d.folder) === folder && (d.fileName ?? '') === fileName, JSON.stringify({ folder: d.folder, fileName: d.fileName }));
}

for (const name of cases) {
  console.log(`--- ${name}`);
  rmSync(join(outDir, name), { recursive: true, force: true });
  const t = await open(name, { noPicker: name === 'nopicker' });
  await t.load();

  if (explore) {
    for (const step of (process.env.START_EXPLORE ?? 'shot:00-home').split(/\s+/).filter(Boolean)) {
      const [kind, ...rest] = step.split(':');
      const arg = rest.join(':');
      if (kind === 'click') await t.click(arg.split(',').map(Number));
      else if (kind === 'key') await t.key(arg);
      else if (kind === 'wait') await t.page.waitForTimeout(Number(arg));
      else if (kind === 'shot') await t.shot(arg);
      else if (kind === 'open') await openKeys(t, arg === 'keys' ? KEYS : arg);
      else if (kind === 'new') await newScore(t);
      else if (kind === 'pageopen') await t.page.locator('#open').click();
      else throw new Error(`unknown step ${step}`);
    }
    console.log(JSON.stringify(await t.pickers()));
    await t.close();
    continue;
  }

  if (name === 'start') {
    await preferencesFolders(t);
    await t.next('folder', 'computer/Scores');
    const scoresAsk = await asked(t, 'Scores button', () => t.click(rowButton(ROWS.scores), 1500));
    await t.next('folder', 'computer/Styles');
    const stylesAsk = await asked(t, 'Styles button', () => t.click(rowButton(ROWS.styles), 1500));
    await t.shot('01-folders');
    check('start: the Scores and Styles buttons open the browser\'s folder picker, in Documents ("folders-scores", "folders-styles")',
      scoresAsk?.kind === 'folder' && scoresAsk.id === 'folders-scores' && scoresAsk.mode === 'read' && scoresAsk.startIn === 'documents'
      && stylesAsk?.id === 'folders-styles' && stylesAsk.startIn === 'documents', JSON.stringify([scoresAsk, stylesAsk]));
    const picked = t.log.filter((l) => l.startsWith('[js] folder picked'));
    check('start: the two folders are kept, not read (the real app doesn\'t read them either)',
      picked.some((l) => l.includes('for scores: /computer/scores/Scores, where the file dialogs start (not read)'))
      && picked.some((l) => l.includes('for styles: /computer/styles/Styles, where the file dialogs start (not read)')), picked.join(' | '));
    await t.click(OK, 2500);
    const ini = await t.ini();
    check('start: OK keeps the real app\'s keys with the paths (paths\\myScores, paths\\myStyles)',
      ini.includes('paths\\myScores=/computer/scores/Scores') && ini.includes('paths\\myStyles=/computer/styles/Styles'), ini.replace(/\n/g, ' '));

    // File > Open: no score opened through it yet, so the Scores folder (the real app: start/01-open)
    await t.next('open', null);
    const open1 = await asked(t, 'Ctrl+O', () => t.key('Control+o', 500));
    check('start: File > Open (Ctrl+O) starts in the Scores folder', open1?.kind === 'open' && open1.id === 'open-score' && startedIn(open1, 'Scores'), JSON.stringify(open1));
    realSays('start: File > Open', 'start', '01-open', 'Scores', '');
    const open2 = await asked(t, 'page Open', () => t.page.locator('#open').click());
    check('start: the page\'s Open button starts there too', startedIn(open2, 'Scores'), JSON.stringify(open2));

    // A new score: its first save, Save as and Export start in Scores, with the name the real app suggests
    await newScore(t);
    await t.shot('02-new');
    await t.next('save', null);
    const save1 = await asked(t, 'Ctrl+S', () => t.key('Control+s', 500));
    check('start: the first save of a new score starts in the Scores folder, "Untitled score.mscz"',
      save1?.kind === 'save' && startedIn(save1, 'Scores') && save1.suggestedName === 'Untitled score.mscz', JSON.stringify(save1));
    realSays('start: the first save of a new score', 'start', '03-save-new', 'Scores', 'Untitled score.mscz');
    const saveAs = await asked(t, 'Ctrl+Shift+S', () => t.key('Control+Shift+s', 500));
    check('start: Save as of the new score too', startedIn(saveAs, 'Scores') && saveAs.suggestedName === 'Untitled score.mscz', JSON.stringify(saveAs));
    realSays('start: Save as of the new score', 'start', '04-saveas-new', 'Scores', 'Untitled score.mscz');
    await t.click(FILE_MENU, 800);
    await t.click(EXPORT_ITEM, 2500);
    await t.shot('03-export');
    const exp = await asked(t, 'Export…', () => t.click(EXPORT_BUTTON, 1000));
    check('start: its first Export (PDF) starts in the Scores folder, "Untitled score.pdf"',
      exp?.kind === 'save' && startedIn(exp, 'Scores') && exp.suggestedName === 'Untitled score.pdf', JSON.stringify(exp));
    await t.key('Escape', 800);
    await t.shot('04-after-export');

    // Format > Load style and Save style start in the Styles folder, with no name (the real app: style/01, 03)
    const load = await asked(t, 'Load style', () => loadStyle(t));
    check('start: Format > Load style asks for a style file, starting in the Styles folder',
      load?.kind === 'open' && startedIn(load, 'Styles') && JSON.stringify(load.types) === JSON.stringify(['MuseScore style files .mss']), JSON.stringify(load));
    realSays('start: Format > Load style', 'style', '01-load-style', 'Styles', '');
    const save = await asked(t, 'Save style', () => saveStyle(t));
    check('start: Format > Save style asks where, starting in the Styles folder, with no name',
      save?.kind === 'save' && startedIn(save, 'Styles') && save.suggestedName === undefined && JSON.stringify(save.types) === JSON.stringify(['MuseScore style file .mss']), JSON.stringify(save));
    realSays('start: Format > Save style', 'style', '03-save-style', 'Styles', '');

    // The new score saved (into Scores): then Save as starts next to its file, as the real app's for a score from a file
    // (opened/01-saveas: its folder, its name)
    await t.next('save', 'computer/Scores/Untitled score.mscz');
    await t.page.evaluate(() => { document.querySelector('#status').textContent = ''; });
    await asked(t, 'Ctrl+S, saved', () => t.key('Control+s', 500));
    await t.waitStatus(/^Saved/);
    check('start: the new score saved into the Scores folder', (await t.read('computer/Scores/Untitled score.mscz'))?.length > 0, await t.status());
    await t.next('save', null);
    const saveAs2 = await asked(t, 'Ctrl+Shift+S, saved', () => t.key('Control+Shift+s', 500));
    check("start: then Save as starts next to its file (the file's handle), with its name",
      saveAs2?.startIn?.handle === 'Untitled score.mscz' && saveAs2.startIn.kind === 'file' && saveAs2.suggestedName === 'Untitled score.mscz', JSON.stringify(saveAs2));
    // Saved again (the cancelled Save as left it marked unsaved, as on the web a cancelled save does): no autosave, so
    // the next visit doesn't ask to restore the session
    await t.page.evaluate(() => { document.querySelector('#status').textContent = ''; });
    await t.key('Control+s', 500);
    await t.waitStatus(/^Saved/);
    await t.page.waitForTimeout(1500);
    const real = realDialog('opened', '01-saveas');
    if (real) check('start: (the real app, a score from a file: Save as in its folder, with its name)', lastFolderName(real.folder) === 'opened' && real.fileName === 'base.mscz', JSON.stringify({ folder: real.folder, fileName: real.fileName }));

    // The next visit: still in Scores; then a score opened through File > Open, and File > Open starts where the browser
    // remembers it (the page's own place, Documents, with the id), as the real app starts in the last score's folder.
    // The page left first and its autosave let go, so that the next visit doesn't ask to restore the session.
    await t.page.goto(`${BASE}THIRD-PARTY-NOTICES.txt`, { waitUntil: 'load' });
    await t.page.evaluate(() => new Promise((done) => { const r = indexedDB.deleteDatabase('kept-autosave'); r.onsuccess = r.onerror = r.onblocked = () => done(); }));
    await t.load();
    await t.next('open', null);
    const open3 = await asked(t, 'Ctrl+O, next visit', () => t.key('Control+o', 500));
    check('start: at the next visit File > Open starts in the Scores folder again', startedIn(open3, 'Scores'), JSON.stringify(open3));
    await t.write('other/base.mscz', BASE_SCORE);
    await t.next('open', 'other/base.mscz');
    await asked(t, 'Ctrl+O, a score opened', () => t.key('Control+o', 4000));
    await t.page.waitForTimeout(3000);
    // File > Close: with a score open, File > Open opens a new tab on the web (a new window on the desktop)
    await t.action('file-close');
    await t.page.waitForTimeout(2000);
    const ini2 = await t.ini();
    check('start: the app keeps the folder of the score opened (paths\\lastOpenedProjectsPath)', /paths\\lastOpenedProjectsPath=\S/.test(ini2), ini2.replace(/\n/g, ' ').slice(0, 400));
    await t.next('open', null);
    const open4 = await asked(t, 'Ctrl+O after one opened', () => t.key('Control+o', 500));
    check('start: then File > Open starts where the browser remembers the last score (Documents, "open-score"), not in Scores',
      open4?.kind === 'open' && open4.startIn === 'documents' && open4.id === 'open-score', JSON.stringify(open4));
    realSays('start: (the real app, last score\'s folder kept) File > Open', 'last', '01-open', 'Other', '');
  }

  if (name === 'style') {
    // The Styles folder chosen, with MuseJazz.mss in it
    await t.write('computer/Styles/MuseJazz.mss', JAZZ);
    await preferencesFolders(t);
    await t.next('folder', 'computer/Styles');
    await t.click(rowButton(ROWS.styles), 1500);
    await t.click(OK, 2500);
    await openKeys(t);
    await t.next('open', 'computer/Styles/MuseJazz.mss');
    const load = await asked(t, 'Load style', () => loadStyle(t));
    await t.page.waitForTimeout(3000);
    await t.shot('01-loaded');
    check('style: Format > Load style starts in the Styles folder', startedIn(load, 'Styles'), JSON.stringify(load));
    await t.next('save', 'saved/real-keys.mscz');
    const saved = await asked(t, 'Ctrl+S', () => t.key('Control+s', 500));
    await t.waitStatus(/^Saved/);
    const webScore = join(t.out, 'real-keys.mscz');
    const scoreBytes = await t.read('saved/real-keys.mscz', webScore);
    check('style: Ctrl+S saves the score with the style loaded', saved?.kind === 'save' && scoreBytes?.length > 0, `${await t.status()} ${JSON.stringify(saved)}`);
    const realScore = realDir ? join(realDir, 'style', 'real-keys.mscz') : null;
    if (realScore && existsSync(realScore) && scoreBytes) {
      const differ = compareScores(realScore, webScore);
      writeFileSync(join(t.out, 'compare-score.json'), JSON.stringify(differ, null, 1));
      check('style: the score is the real app\'s after Load style with MuseJazz.mss (file by file, but the thumbnail)', !differ.length, JSON.stringify(differ).slice(0, 700));
    }
    await t.next('save', 'computer/Styles/saved.mss');
    const save = await asked(t, 'Save style', () => saveStyle(t));
    await t.waitStatus(/^Saved/);
    const webStyle = join(t.out, 'saved.mss');
    const styleBytes = await t.read('computer/Styles/saved.mss', webStyle);
    check('style: Format > Save style writes the style where the user picked, starting in Styles', startedIn(save, 'Styles') && styleBytes?.length > 0, `${await t.status()} ${styleBytes?.length} bytes`);
    const realStyle = realDir ? join(realDir, 'style', 'Styles', 'saved.mss') : null;
    if (realStyle && existsSync(realStyle) && styleBytes) {
      const real = readFileSync(realStyle);
      check('style: the style saved is the real app\'s, byte by byte (MuseJazz loaded into real-keys.mscz)', real.equals(styleBytes), `${real.length} and ${styleBytes.length} bytes`);
      if (!real.equals(styleBytes)) {
        const a = real.toString('utf8').split('\n');
        const b = styleBytes.toString('utf8').split('\n');
        const lines = [];
        for (let i = 0; i < Math.max(a.length, b.length) && lines.length < 8; i++) if (a[i] !== b[i]) lines.push(`${i + 1}: ${a[i]?.trim()} | ${b[i]?.trim()}`);
        console.log('      ' + lines.join('\n      '));
      }
    }
  }

  if (name === 'nostart') {
    await t.next('open', null);
    const open1 = await asked(t, 'Ctrl+O', () => t.key('Control+o', 500));
    check('nostart: with no folder chosen, File > Open starts in Documents, as before', open1?.startIn === 'documents' && open1.id === 'open-score', JSON.stringify(open1));
    await openKeys(t);
    await t.write('elsewhere/MuseJazz.mss', JAZZ);
    await t.next('open', 'elsewhere/MuseJazz.mss');
    const load = await asked(t, 'Load style', () => loadStyle(t));
    await t.page.waitForTimeout(3000);
    check('nostart: Load style starts in Documents ("app-file"), and loads the style', load?.startIn === 'documents' && load.id === 'app-file', JSON.stringify(load));
    await t.next('save', 'elsewhere/style.mss');
    const save = await asked(t, 'Save style', () => saveStyle(t));
    await t.waitStatus(/^Saved/);
    const bytes = await t.read('elsewhere/style.mss', join(t.out, 'style.mss'));
    check('nostart: Save style starts in Documents ("app-file-save") and writes the style', save?.startIn === 'documents' && save.id === 'app-file-save' && bytes?.toString('utf8').includes('<museScore version=') &&bytes.toString('utf8').includes('MuseJazz'), `${save && JSON.stringify(save)} ${bytes?.length}`);
    await t.next('save', null);
    await t.page.evaluate(() => { document.querySelector('#status').textContent = ''; });
    const cancelled = await asked(t, 'Save style, cancelled', () => saveStyle(t));
    check('nostart: Save style cancelled writes nothing', cancelled?.kind === 'save' && !(await t.status()).startsWith('Saved style'), await t.status());
  }

  if (name === 'nopicker') {
    await preferencesFolders(t);
    const before = await t.count();
    await t.click(rowButton(ROWS.scores), 1500);
    await t.click(rowButton(ROWS.styles), 1500);
    check('nopicker: without the folder picker the Scores and Styles buttons ask nothing', (await t.count()) === before);
    await t.click(OK, 2500);
    const ini = await t.ini();
    check('nopicker: no path written', !ini.includes('/computer/'), ini.replace(/\n/g, ' '));
  }

  check(`${name}: no error in the page`, !t.errors.length, t.errors.join(' | '));
  await t.close();
}

writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
