// Item 2e3d of docs/PARIDADE.md: Preferences > Import, and the default styles of Preferences > Score, against the
// real app (keys/import-real.ps1).
//
// The cases are those of keys/import-cases.json: the files of tests/fixtures/import-options each case imports, and the
// lines it adds to MuseScore4.ini. On the web, in real Chrome at 1600×1000, one browser context per case: the lines go
// into the kept MuseScore4.ini (and a style file into the page's kept picked files, where the page puts a file picked
// in Preferences, keptpicks.js) through a plain page of the same site, before the app starts; then each file is opened
// by the page's Open button and saved with Ctrl+S (the save picker taken away, so the save ends in a download), and the
// .mscz is compared with the real app's, file by file (as compare.mjs: the element ids, which are random, left out;
// the thumbnail left out). A file the real app doesn't import (it writes nothing) must not be saved on the web either.
// Other cases:
//   explore    screenshots of Preferences > Score and Import (top and end)
//   explore-lists  the Overture list and the shortest note's list, opened
//   partstyle  "Style for parts" set (the style file kept as above): real-wizard.mscz, Parts > Open all, Ctrl+S (item
//              5d's steps), against the real app's run of keys/import-dialog-real.ps1 (partstyle)
//   dialog     Preferences > Score and Import: each option changed in the dialog (the style files picked with the
//              folder buttons, through a file input) and OK; the kept MuseScore4.ini has the real app's keys with the
//              values of import-cases.json's "dialog" case, and the picked files are kept; Cancel writes nothing; then
//              the page loaded again (the next visits) imports that case's files, compared with the real app given the
//              same lines, and makes the parts of real-wizard.mscz, compared with the real app's partstyle run
// Usage: node tools/engine-probe/keys/import-check.mjs <outDir> [<real dir> | -] [case ...]
// Expects `npm run dev:wasm` on port 8091.
import { chromium } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const outDir = resolve(process.argv[2] ?? '.cache/import-check');
const realDir = process.argv[3] && process.argv[3] !== '-' ? resolve(process.argv[3]) : null;
const CASES = JSON.parse(readFileSync(fileURLToPath(new URL('./import-cases.json', import.meta.url)), 'utf8')).cases;
const ALL = [...Object.keys(CASES).filter((c) => c !== 'dialog'), 'partstyle', 'dialog'];
const cases = process.argv.length > 4 ? process.argv.slice(4) : ALL;
mkdirSync(outDir, { recursive: true });
const FIXTURES = resolve('tests/fixtures/import-options');
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const INI_KEY = 'kept-file:/home/web_user/.config/MuseScore/MuseScore4.ini';
// Where the page keeps a picked style file (keptpicks.js: /files/data/picked/<id>/<name>); the id is any letters
const STYLE_ID = 'parity2e3d';
const webStylePath = (name) => `/files/data/picked/${STYLE_ID}/${name}`;

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

// Places on the web, 1600×1000: Edit, Preferences…, the pages Score and Import, OK and Cancel
const EDIT = [60, 55];
const PREFERENCES = [117, 509];
const SCORE_PAGE = [440, 429];
const IMPORT_PAGE = [440, 609]; // since item 2e4c (MIDI mappings, after Audio & MIDI), 36 px lower
const OK = [1009, 824];
const CANCEL = [1153, 824];
// On the Score page: the folder buttons of "Style for full score" and "Style for parts"
const FULL_SCORE_FOLDER = [1194, 297];
const PARTS_FOLDER = [1194, 331];
// On the Import page, at its top: "Use style file" and its folder button, the Overture list, the four MusicXML boxes,
// the shortest note's list; at its end (12 notches of the wheel down at 900,600): "Round tempos…", MEI, MNX
const USE_STYLE_FILE = [621, 329];
const IMPORT_STYLE_FOLDER = [1066, 329];
const OVERTURE_LIST = [935, 440];
const IMPORT_LAYOUT = [621, 546];
const IMPORT_BREAKS = [621, 578];
const EDWIN = [621, 610];
const INFER_TEXT = [621, 642];
const SHORTEST_NOTE_LIST = [935, 748];
const SHORTEST_32ND = [900, 785]; // in the opened list (Quarter at 695, then 30 px each)
const ROUND_TEMPO_END = [621, 547];
const MEI_LAYOUT_END = [621, 648];
const MNX_EXACT_END = [621, 749];
// Parts (item 5d): the Parts button and the dialog's Open all
const PARTS_BUTTON = [375, 85];
const OPEN_ALL = [897, 779];

const browser = await chromium.launch({
  channel: 'chrome',
  headless: process.env.HEADED !== '1',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

// The case's lines as the kept MuseScore4.ini's text; {fixtures}/<name> (a style file) is the page's kept path
const iniText = (ini) => Object.entries(ini).map(([section, lines]) => `[${section}]\n${lines
  .map((l) => l.replace(/\{fixtures\}\/([^/]+)$/, (m, name) => webStylePath(name))).join('\n')}\n`).join('\n');
const styleFilesOf = (ini) => Object.values(ini).flat().map((l) => /\{fixtures\}\/([^/]+)$/.exec(l)?.[1]).filter(Boolean);

async function session(name, { ini = {}, input = false } = {}) {
  const dir = join(outDir, name);
  mkdirSync(dir, { recursive: true });
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, locale: 'en-US', acceptDownloads: true });
  await context.addInitScript((takeOpen) => {
    delete window.showSaveFilePicker;
    window.showSaveFilePicker = undefined;
    if (takeOpen) {
      delete window.showOpenFilePicker;
      window.showOpenFilePicker = undefined;
    }
  }, input);
  // The settings and the style files, before the app's first start, by a plain page of the same site
  const first = await context.newPage();
  await first.goto(`${BASE}THIRD-PARTY-NOTICES.txt`, { waitUntil: 'load' });
  const styles = [...new Set(styleFilesOf(ini))].map((f) => ({ path: webStylePath(f), name: f, data: [...readFileSync(join(FIXTURES, f))] }));
  await first.evaluate(async ({ key, text, styles }) => {
    if (text) localStorage.setItem(key, text);
    if (!styles.length) return;
    await new Promise((resolve, reject) => {
      const r = indexedDB.open('kept-picked-files', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'path' });
      r.onerror = () => reject(r.error);
      r.onsuccess = () => {
        const tx = r.result.transaction('files', 'readwrite');
        for (const s of styles) {
          const blob = new Uint8Array(s.data);
          tx.objectStore('files').put({ path: s.path, blob, name: s.name, size: blob.length, keptAt: Date.now() });
        }
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
      };
    });
  }, { key: INI_KEY, text: iniText(ini), styles });
  await first.close();

  const t = {
    context, dir, errors: [], log: [],
    async open() {
      const page = await context.newPage();
      page.on('pageerror', (e) => t.errors.push(e.message));
      page.on('console', (m) => t.log.push(m.text()));
      await page.goto(BASE, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(1500);
      t.page = page;
      return page;
    },
    shot: (shot) => t.page.screenshot({ path: join(dir, `${shot}.png`), scale: 'css' }),
    async click([x, y], wait = 600) {
      await t.page.mouse.click(x, y);
      await t.page.waitForTimeout(wait);
    },
    async wheel([x, y], notches) {
      await t.page.mouse.move(x, y);
      for (let i = 0; i < Math.abs(notches); i++) {
        await t.page.mouse.wheel(0, notches > 0 ? -100 : 100);
        await t.page.waitForTimeout(150);
      }
      await t.page.waitForTimeout(800);
    },
    // Opens a file of the fixtures by the page's Open button and saves it; the .mscz, or null when nothing was saved
    async importAndSave(file) {
      const page = await t.open();
      const stem = file.replace(/\.[^.]+$/, '');
      await page.locator('#file').setInputFiles(join(FIXTURES, file));
      await page.waitForTimeout(6000);
      await t.shot(`${stem}-opened`);
      const status = await page.locator('#status').textContent();
      const download = page.waitForEvent('download', { timeout: 15_000 }).catch(() => null);
      await page.keyboard.press('Control+s');
      const d = await download;
      let saved = null;
      if (d) {
        saved = join(dir, `${stem}.mscz`);
        copyFileSync(await d.path(), saved);
      } else {
        await t.shot(`${stem}-not-saved`);
      }
      await page.close();
      return { saved, status };
    },
    keptIni: () => t.page.evaluate((key) => localStorage.getItem(key) ?? '', INI_KEY),
    keptPicks: () => t.page.evaluate(() => new Promise((resolve) => {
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
  return t;
}

// The .mscz's files, as compare.mjs reads them: the score named score.mscx, the random element ids left out
function load(path) {
  const out = {};
  for (const [file, data] of Object.entries(unzipSync(readFileSync(path)))) {
    if (file.startsWith('Thumbnails/')) continue;
    if (file.endsWith('.mscx')) {
      out[file.includes('/') ? file : 'score.mscx'] = strFromU8(data)
        .replace(/<eid>[^<]*<\/eid>/g, '<eid/>')
        .replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>');
    } else if (file === 'META-INF/container.xml') {
      out[file] = strFromU8(data).replace(/full-path="[^"/]*\.mscx"/, 'full-path="score.mscx"');
    } else {
      out[file] = strFromU8(data);
    }
  }
  return out;
}
function differences(realPath, webPath) {
  const real = load(realPath);
  const web = load(webPath);
  const out = [];
  for (const file of new Set([...Object.keys(real), ...Object.keys(web)])) {
    if (real[file] === web[file]) continue;
    if (real[file] === undefined || web[file] === undefined) {
      out.push(`${file}: ${real[file] === undefined ? 'only on the web' : 'only in the real app'}`);
      continue;
    }
    const a = real[file].split(/\r?\n/);
    const b = web[file].split(/\r?\n/);
    const lines = [];
    for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) lines.push(`${i + 1}: real ${a[i]?.trim()} | web ${b[i]?.trim()}`);
    out.push(`${file}: ${lines.length} lines differ (${lines.slice(0, 3).join(' ; ')})`);
  }
  return out;
}

async function importCase(name, t) {
  const c = CASES[name];
  for (const file of c.files) {
    const stem = file.replace(/\.[^.]+$/, '');
    const { saved, status } = await t.importAndSave(file);
    const realPath = realDir ? join(realDir, name, `${stem}.mscz`) : null;
    if (!realDir) {
      check(`${name}: ${file} opened and saved`, saved, status);
      continue;
    }
    if (!existsSync(realPath)) {
      check(`${name}: ${file} is not imported, as in the real app (which writes nothing)`, !saved, `status "${status}"`);
      continue;
    }
    if (!saved) {
      check(`${name}: ${file} saved as in the real app`, false, `nothing saved; status "${status}"`);
      continue;
    }
    const diff = differences(realPath, saved);
    check(`${name}: ${file}, the saved score is the real app's (every file but the thumbnail)`, !diff.length, diff.join(' || '));
  }
}

// real-wizard.mscz opened, Parts > Open all, Ctrl+S: the saved .mscz, or null
async function partsOpenAll(t, stem) {
  const page = await t.open();
  await page.locator('#file').setInputFiles(resolve('tests/fixtures/editor/real-wizard.mscz'));
  await page.waitForTimeout(6000);
  await t.click(PARTS_BUTTON, 2500);
  await t.click(OPEN_ALL, 3000);
  await t.shot('openall');
  const download = page.waitForEvent('download', { timeout: 15_000 }).catch(() => null);
  await page.keyboard.press('Control+s');
  const d = await download;
  const saved = d ? join(t.dir, `${stem}.mscz`) : null;
  if (d) copyFileSync(await d.path(), saved);
  await page.close();
  return saved;
}

// The parts saved with a style for parts: the real app's, file by file; and their styles are not those of the parts
// made without it (item 5d's real-parts-openall.mscz), that is, the style was used
function comparePartStyle(name, saved, realPath) {
  check(`${name}: the score with its parts saved`, saved);
  if (!saved) return;
  const parts = Object.keys(load(saved)).filter((f) => /^Excerpts\/.*\.mss$/.test(f));
  const without = load(resolve('tests/fixtures/editor/real-parts-openall.mscz'));
  const web = load(saved);
  check(`${name}: the parts' styles are not those of parts made without a style for parts (item 5d)`,
    parts.length && parts.every((f) => web[f] !== without[f]), parts.join(', '));
  if (realPath && existsSync(realPath)) {
    const diff = differences(realPath, saved);
    check(`${name}: the score and its parts are the real app's, with the same style for parts (every file but the thumbnail)`,
      !diff.length, diff.join(' || '));
  }
}

// Preferences > Score and Import, every option changed in the dialog; what OK writes; Cancel; the next visit
async function dialogCase(name) {
  const t = await session(name, { input: true });
  const page = await t.open();
  const pick = async (folder) => {
    const chooser = page.waitForEvent('filechooser', { timeout: 10_000 });
    await page.mouse.click(folder[0], folder[1]);
    const fc = await chooser;
    const accept = await fc.element().getAttribute('accept');
    await fc.setFiles(join(FIXTURES, 'MuseJazz.mss'));
    await page.waitForTimeout(2500);
    return accept;
  };
  await t.click(EDIT, 800);
  await t.click(PREFERENCES, 3000);
  await t.click(SCORE_PAGE, 1500);
  const accepts = [await pick(FULL_SCORE_FOLDER), await pick(PARTS_FOLDER)];
  await t.shot('01-score-picked');
  await t.click(IMPORT_PAGE, 1500);
  await t.click(USE_STYLE_FILE, 800);
  accepts.push(await pick(IMPORT_STYLE_FOLDER));
  for (const box of [IMPORT_LAYOUT, IMPORT_BREAKS, EDWIN, INFER_TEXT]) await t.click(box, 500);
  await t.click(SHORTEST_NOTE_LIST, 1500);
  await t.shot('02-shortest-note-list');
  await t.click(SHORTEST_32ND, 1000);
  await t.shot('03-import-top');
  await t.wheel([900, 600], -12);
  for (const box of [ROUND_TEMPO_END, MEI_LAYOUT_END, MNX_EXACT_END]) await t.click(box, 500);
  await t.shot('04-import-end');
  check(`${name}: the folder buttons ask for a style file (.mss) only, as the real app's dialog`,
    accepts.every((a) => a === '.mss'), JSON.stringify(accepts));
  await t.click(OK, 2500);

  const ini = await t.keptIni();
  const picked = (key) => new RegExp(`^${key.replace(/\\/g, '\\\\')}=(/files/data/picked/[a-z0-9]+/MuseJazz\\.mss)$`, 'm').exec(ini)?.[1];
  const want = CASES.dialog.ini;
  const section = (s) => (new RegExp(`^\\[${s}\\]\\n((?:[^\\[\\n][^\\n]*\\n?)*)`, 'm').exec(ini)?.[1] ?? '').split('\n').filter(Boolean);
  const missing = [];
  for (const [s, lines] of Object.entries(want)) {
    const have = section(s);
    for (const l of lines) {
      const ok = l.includes('{fixtures}') ? picked(l.slice(0, l.indexOf('='))) : have.includes(l);
      if (!ok) missing.push(`[${s}] ${l}`);
    }
  }
  check(`${name}: OK writes the real app's keys with the values chosen (${Object.values(want).flat().length} lines)`, !missing.length,
    missing.length ? `missing: ${missing.join('; ')}; kept: ${JSON.stringify(ini)}` : '');
  const kept = await t.keptPicks();
  const paths = ['style\\defaultStyleFile', 'style\\partStyleFile', 'style\\styleFile'].map(picked);
  check(`${name}: the three picked style files are kept in the browser (IndexedDB), under the paths written`,
    paths.every((p) => p && kept?.some((k) => k.path === p)), JSON.stringify(kept));

  // Cancel writes nothing
  await t.click(EDIT, 800);
  await t.click(PREFERENCES, 3000);
  await t.click(IMPORT_PAGE, 1500);
  await t.click(IMPORT_LAYOUT, 500);
  await t.click(CANCEL, 1500);
  check(`${name}: Cancel writes nothing`, (await t.keptIni()) === ini);
  check(`${name}: no error in the page`, !t.errors.length, t.errors.join(' | '));
  await page.close();

  // The next visits: each file imported with these settings, and the parts made with the style for parts
  t.errors.length = 0;
  await importCase(name, t);
  const saved = await partsOpenAll(t, 'real-wizard');
  comparePartStyle(`${name} (Parts > Open all)`, saved, realDir && join(realDir, 'partstyle', 'real-wizard.mscz'));
  check(`${name}: no error in the page at the next visits`, !t.errors.length, t.errors.join(' | '));
  writeFileSync(join(t.dir, 'console.log'), t.log.join('\n'));
  await t.close();
}

for (const name of cases) {
  console.log(`--- ${name}`);
  if (name === 'explore') {
    const t = await session(name);
    await t.open();
    await t.click(EDIT, 800);
    await t.click(PREFERENCES, 3000);
    await t.click(SCORE_PAGE, 1500);
    await t.shot('01-score');
    await t.click(IMPORT_PAGE, 1500);
    await t.shot('02-import');
    await t.wheel([900, 600], -12);
    await t.shot('03-import-end');
    await t.click(CANCEL, 1000);
    console.log('errors:', t.errors.join(' | ') || 'none');
    await t.close();
    continue;
  }
  if (name === 'explore-lists') {
    // The lists of the page: Overture's character sets and MIDI's shortest notes, opened
    const t = await session(name);
    await t.open();
    await t.click(EDIT, 800);
    await t.click(PREFERENCES, 3000);
    await t.click(IMPORT_PAGE, 1500);
    await t.click(OVERTURE_LIST, 1500);
    await t.shot('01-overture-list');
    await t.click(OVERTURE_LIST, 1000);
    await t.click(SHORTEST_NOTE_LIST, 1500);
    await t.shot('02-shortest-note-list');
    await t.click(SHORTEST_NOTE_LIST, 1000);
    await t.shot('03-closed');
    await t.click(CANCEL, 1000);
    console.log('errors:', t.errors.join(' | ') || 'none');
    await t.close();
    continue;
  }
  if (name === 'dialog') {
    await dialogCase(name);
    continue;
  }
  if (name === 'partstyle') {
    // Parts > Open all (item 5d's steps) with a style for parts: the parts are made with it
    const t = await session(name, { ini: { engraving: ['style\\partStyleFile={fixtures}/MuseJazz.mss'] } });
    const saved = await partsOpenAll(t, 'real-wizard');
    comparePartStyle(name, saved, realDir && join(realDir, 'partstyle', 'real-wizard.mscz'));
    check(`${name}: no error in the page`, !t.errors.length, t.errors.join(' | '));
    await t.close();
    continue;
  }
  if (!CASES[name]) throw new Error(`no case ${name}`);
  const t = await session(name, { ini: CASES[name].ini });
  await importCase(name, t);
  check(`${name}: no error in the page`, !t.errors.length, t.errors.join(' | '));
  writeFileSync(join(t.dir, 'console.log'), t.log.join('\n'));
  await t.close();
}

await browser.close();
writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
