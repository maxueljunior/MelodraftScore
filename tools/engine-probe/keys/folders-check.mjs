// Item 2g of docs/PARIDADE.md: uncompressed score folders (.mscx), opened and saved in the WebAssembly version, against
// what the real app reads and writes.
//
// In real Chrome at 1600×1000, one browser profile per case. Chrome's pickers are stood in for by ones that answer with
// handles of the page's own private file system (OPFS), into which the case puts the folders: real handles, which the
// page reads, writes, resolves (FileSystemDirectoryHandle.resolve) and keeps in IndexedDB as it would ones of the
// computer. As Chrome does, the save picker makes the file picked at once, empty. The stood-in folder picker can answer
// once as Chrome does when the user's click is too long ago (SecurityError), so that the page's button is used.
//   open     File > Open (the page's Open button) of parts/parts.mscx, the real app's folder (MuseScore4.exe -o
//            parts/parts.mscx real-parts-openall.mscz: the score and its two parts); the folder picker; then File > Save
//            as .mscz: the real app's .mscz of the same folder (MuseScore4.exe -o x.mscz parts/parts.mscx), file by file
//   cancel   the folder picker cancelled: nothing opens
//   notin    a folder without the file picked: nothing opens
//   saveas   real-parts-openall.mscz opened, File > Save as with the folder type, "parts": the folder the real app
//            makes (tests/fixtures/folders/parts), file by file; then Ctrl+A, Delete, Ctrl+S writes the folder again
//   save     wizard/wizard.mscx opened (the real app's folder of real-wizard.mscz), the keys of keys/editor/keys-web.txt,
//            Ctrl+S: the folder the real app saved with the same keys (keys/editor/keys-real.txt on the folder, by
//            play-real.ps1), file by file
//   recent   parts/parts.mscx opened, the page loaded again, File > Open recent: it opens again from its folder
//   copy     real-parts-openall.mscz opened, File > Save a copy with the folder type: the folder written, the score
//            still the .mscz
//   input    a browser without Chrome's pickers (Firefox, Safari): the file input, then the page's button and an
//            <input webkitdirectory>; File > Save downloads the folder as one .mscz
// Usage: node tools/engine-probe/keys/folders-check.mjs <outDir> [<the real app's saved folder for "save"> | -] [case ...]
// Expects `npm run dev:wasm` on port 8091.
import { chromium } from '@playwright/test';
import { strFromU8, strToU8, unzipSync } from 'fflate';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/folders-check');
const realSaved = process.argv[3] && process.argv[3] !== '-' ? resolve(process.argv[3]) : null;
const ALL = ['open', 'cancel', 'notin', 'saveas', 'save', 'recent', 'copy', 'input'];
const cases = process.argv.length > 4 ? process.argv.slice(4) : ALL;
mkdirSync(outDir, { recursive: true });
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const FOLDERS = resolve('tests/fixtures/folders');
const PARTS_MSCZ = resolve('tests/fixtures/editor/real-parts-openall.mscz');

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

// The files of a folder on disk: { "<path in it>": bytes }
function filesOf(dir) {
  const out = {};
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else out[relative(dir, p).split('\\').join('/')] = new Uint8Array(readFileSync(p));
    }
  };
  walk(dir);
  return out;
}

// As compare.mjs: element ids are random in both apps (<eid>, <linkedTo>), and the thumbnail is drawn by each
const sameBytes = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
function normalized(name, data) {
  if (name.endsWith('.mscx')) {
    return strToU8(strFromU8(data).replace(/<eid>[^<]*<\/eid>/g, '<eid/>').replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>'));
  }
  return data;
}
// In a .mscz the main file is named after the archive: as compare.mjs, it is score.mscx in both
function asArchive(files) {
  const out = {};
  for (const [n, d] of Object.entries(files)) {
    if (!n.includes('/') && n.endsWith('.mscx')) out['score.mscx'] = d;
    else if (n === 'META-INF/container.xml') out[n] = strToU8(strFromU8(d).replace(/full-path="[^"/]*.mscx"/, 'full-path="score.mscx"'));
    else out[n] = d;
  }
  return out;
}
function compareFiles(real, web, { skip = ['Thumbnails/thumbnail.png'] } = {}) {
  const out = {};
  for (const name of new Set([...Object.keys(real), ...Object.keys(web)])) {
    if (!real[name] || !web[name]) {
      out[name] = real[name] ? 'only in the real app' : 'only on the web';
    } else if (sameBytes(real[name], web[name])) {
      out[name] = 'identical';
    } else if (skip.includes(name)) {
      out[name] = 'differs (not compared)';
    } else if (sameBytes(normalized(name, real[name]), normalized(name, web[name]))) {
      out[name] = 'identical but for element ids';
    } else {
      const a = strFromU8(normalized(name, real[name])).split('\n');
      const b = strFromU8(normalized(name, web[name])).split('\n');
      const lines = [];
      for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) lines.push({ line: i + 1, real: a[i]?.trim(), web: b[i]?.trim() });
      out[name] = { linesThatDiffer: lines.length, first: lines.slice(0, 6) };
    }
  }
  return out;
}
const allSame = (report) => Object.values(report).every((r) => r === 'identical' || r === 'identical but for element ids' || r === 'differs (not compared)');
const short = (report) => Object.entries(report).filter(([, r]) => r !== 'identical').map(([n, r]) => `${n}: ${typeof r === 'string' ? r : JSON.stringify(r)}`).join('; ') || 'all identical';
const unzipped = (bytes) => asArchive(unzipSync(bytes));

// The page's stand-ins for Chrome's pickers, over OPFS paths
function pickers({ noPickers = false } = {}) {
  return ({ noPickers: none }) => {
    window.__pickers = [];
    window.__downloads = [];
    if (none) {
      delete window.showOpenFilePicker;
      delete window.showSaveFilePicker;
      delete window.showDirectoryPicker;
      return;
    }
    const at = async (path, { dir = false, create = false } = {}) => {
      let where = await navigator.storage.getDirectory();
      const parts = path.split('/').filter(Boolean);
      for (let i = 0; i < parts.length - 1; i++) where = await where.getDirectoryHandle(parts[i], { create });
      const last = parts[parts.length - 1];
      if (!last) return where;
      return dir ? where.getDirectoryHandle(last, { create }) : where.getFileHandle(last, { create });
    };
    const startIn = (s) => (s && typeof s === 'object' ? { kind: s.kind, name: s.name } : s ?? null);
    window.__opfs = {
      async write(path, bytes) {
        const h = await at(path, { create: true });
        const w = await h.createWritable();
        await w.write(new Uint8Array(bytes));
        await w.close();
      },
      async read(path) {
        try {
          return [...new Uint8Array(await (await (await at(path)).getFile()).arrayBuffer())];
        } catch (e) {
          return null;
        }
      },
      async list(path) {
        const out = {};
        const walk = async (dir, prefix) => {
          for await (const [name, entry] of dir.entries()) {
            if (entry.kind === 'directory') await walk(entry, `${prefix}${name}/`);
            else out[prefix + name] = [...new Uint8Array(await (await entry.getFile()).arrayBuffer())];
          }
        };
        try {
          await walk(await at(path, { dir: true }), '');
        } catch (e) {
          return null;
        }
        return out;
      },
    };
    window.showOpenFilePicker = async (options) => {
      window.__pickers.push({ kind: 'open', types: options.types?.map((t) => t.description), startIn: startIn(options.startIn) });
      return [await at(window.__nextOpen)];
    };
    window.showSaveFilePicker = async (options) => {
      window.__pickers.push({ kind: 'save', suggestedName: options.suggestedName, types: options.types?.map((t) => `${t.description} ${Object.values(t.accept)[0].join(' ')}`), startIn: startIn(options.startIn) });
      if (window.__cancelSave) throw new DOMException('cancelled', 'AbortError');
      // As Chrome: the file picked is made at once, empty
      return at(window.__nextSave, { create: true });
    };
    window.showDirectoryPicker = async (options) => {
      window.__pickers.push({ kind: 'folder', id: options.id, mode: options.mode, startIn: startIn(options.startIn) });
      if (window.__noGestureOnce) {
        window.__noGestureOnce = false;
        throw new DOMException('Must be handling a user gesture to show a file picker.', 'SecurityError');
      }
      if (window.__cancelFolder) throw new DOMException('cancelled', 'AbortError');
      return at(window.__nextFolder, { dir: true, create: true });
    };
  };
}

async function open(name, { noPickers = false } = {}) {
  const profile = join(outDir, name, 'profile');
  rmSync(join(outDir, name), { recursive: true, force: true });
  mkdirSync(join(outDir, name), { recursive: true });
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chrome',
    headless: process.env.HEADED !== '1',
    viewport: { width: 1600, height: 1000 },
    locale: 'en-US',
    acceptDownloads: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
  });
  await context.addInitScript(pickers(), { noPickers });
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
      await page.waitForTimeout(3000);
    },
    async putFolder(from, to) {
      for (const [rel, data] of Object.entries(filesOf(from))) await page.evaluate(([p, b]) => window.__opfs.write(p, b), [`${to}/${rel}`, [...data]]);
    },
    putFile: (path, from) => page.evaluate(([p, b]) => window.__opfs.write(p, b), [path, [...readFileSync(from)]]),
    set: (values) => page.evaluate((v) => Object.assign(window, v), values),
    pickersAsked: () => page.evaluate(() => window.__pickers),
    async readFolder(path) {
      const files = await page.evaluate((p) => window.__opfs.list(p), path);
      return files ? Object.fromEntries(Object.entries(files).map(([n, b]) => [n, new Uint8Array(b)])) : null;
    },
    async readFile(path) {
      const b = await page.evaluate((p) => window.__opfs.read(p), path);
      return b ? new Uint8Array(b) : null;
    },
    state: () => page.evaluate(() => ({
      status: document.querySelector('#status').textContent,
      title: document.title,
      openKept: document.querySelector('#open-kept')?.hidden === false ? document.querySelector('#open-kept').textContent : null,
      place: document.querySelector('#export-place')?.hidden === false ? document.querySelector('#export-place').textContent : null,
      project: window.muapi?.Module?._hasOpenProject?.() === 1,
      unsaved: window.muapi?.Module?._hasUnsavedChanges?.() === 1,
    })),
    waitStatus: (re, timeout = 60_000) => page.waitForFunction((s) => new RegExp(s).test(document.querySelector('#status').textContent), re.source, { timeout }).catch(() => {}),
    keptHandles: () => page.evaluate(() => new Promise((done) => {
      const r = indexedDB.open('kept-scores');
      r.onerror = () => done(null);
      r.onsuccess = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains('handles')) return done([]);
        const g = db.transaction('handles').objectStore('handles').getAll();
        g.onsuccess = () => done(g.result.map((x) => ({ path: x.path, kind: x.handle?.kind, name: x.handle?.name })));
        g.onerror = () => done(null);
      };
    })),
    keptRecent: () => page.evaluate(() => localStorage.getItem('kept-file:/files/data/recent_files.json')),
    shot: (s) => page.screenshot({ path: join(outDir, name, `${s}.png`) }),
    async keys(...keys) {
      for (const k of keys) {
        await page.keyboard.press(k);
        await page.waitForTimeout(250);
      }
    },
    close: () => context.close(),
  };
  return t;
}

// The real app's title is the main file's name with its suffix for any file but a .mscz (NotationProject::displayName)
const opened = (s, name) => s.project && s.title === `${name} - Notavia`;
const FIXTURE_COUNT = (dir) => Object.keys(filesOf(join(FOLDERS, dir))).length;

// The folder parts/parts.mscx opened by the page's Open button and the folder picker
async function openParts(t, { noGestureOnce = false } = {}) {
  await t.putFolder(join(FOLDERS, 'parts'), 'parts');
  await t.page.evaluate(() => window.__opfs.write('parts/notes.txt', [104, 105]));
  await t.set({ __nextOpen: 'parts/parts.mscx', __nextFolder: 'parts', __noGestureOnce: noGestureOnce });
  await t.page.locator('#open').click();
  await t.page.waitForTimeout(1500);
}

for (const name of cases) {
  console.log(`--- ${name}`);
  const t = await open(name, { noPickers: name === 'input' });
  await t.load();

  if (name === 'open' || name === 'recent') {
    await openParts(t, { noGestureOnce: name === 'open' });
    if (name === 'open') {
      const before = await t.state();
      check('open: when Chrome wants a click, the page\'s button asks for it ("Open the folder of parts.mscx")', before.openKept === 'Open the folder of parts.mscx' && !before.project, JSON.stringify(before));
      await t.page.locator('#open-kept').click();
    }
    await t.waitStatus(/^parts\.mscx$/);
    await t.page.waitForTimeout(3000);
    await t.shot('01-opened');
    const s = await t.state();
    check(`${name}: the score opens from its folder (title "parts.mscx", as in the real app)`, opened(s, 'parts.mscx') && s.status === 'parts.mscx', JSON.stringify(s));
    const asked = (await t.pickersAsked()).filter((p) => p.kind === 'folder').pop();
    check(`${name}: the folder picker starts where the file is, to read ("open-score", mode read)`,
      asked?.id === 'open-score' && asked?.mode === 'read' && asked?.startIn?.kind === 'file' && asked?.startIn?.name === 'parts.mscx', JSON.stringify(asked));
    const given = t.log.find((l) => l.includes('[js] score folder parts:')) ?? '';
    check(`${name}: the page gives the app what the real app reads of the folder (${FIXTURE_COUNT('parts')} files, not notes.txt)`,
      given.includes(`${FIXTURE_COUNT('parts')} files`), given);
    const handles = await t.keptHandles();
    const kept = handles?.find((h) => /\/parts\/parts\.mscx$/.test(h.path));
    check(`${name}: kept for Open recent by a handle to the folder, as ".../parts/parts.mscx"`, kept?.kind === 'directory' && kept?.name === 'parts', JSON.stringify(handles));
  }

  if (name === 'open') {
    // File > Save as .mscz: the real app's .mscz of the same folder (MuseScore4.exe -o)
    await t.set({ __nextSave: 'out/parts-from-folder.mscz' });
    await t.keys('Control+Shift+S');
    await t.waitStatus(/^Saved /, 60_000);
    await t.page.waitForTimeout(1500);
    const save = (await t.pickersAsked()).filter((p) => p.kind === 'save').pop();
    check('open: Save as offers the real app\'s two types, the folder\'s name suggested ("parts.mscz")',
      save?.suggestedName === 'parts.mscz' && JSON.stringify(save?.types) === JSON.stringify(['MuseScore file .mscz', 'Uncompressed MuseScore folder (experimental) .mscx']), JSON.stringify(save));
    const mscz = await t.readFile('out/parts-from-folder.mscz');
    if (mscz) writeFileSync(join(outDir, name, 'parts-from-folder.mscz'), mscz);
    const report = mscz ? compareFiles(unzipped(readFileSync(join(FOLDERS, 'real', 'parts-from-folder.mscz'))), unzipped(mscz)) : null;
    if (report) writeFileSync(join(outDir, name, 'compare.json'), JSON.stringify(report, null, 1));
    check('open: saved as .mscz, it is the real app\'s .mscz of the same folder, file by file (the two parts in it)',
      report && allSame(report) && Object.keys(report).some((n) => n.startsWith('Excerpts/1_Piano/')), report ? short(report) : 'nothing saved');
  }

  if (name === 'cancel' || name === 'notin') {
    await t.putFolder(join(FOLDERS, 'parts'), 'parts');
    await t.page.evaluate(() => window.__opfs.write('other/x.txt', [1]));
    await t.set({ __nextOpen: 'parts/parts.mscx', __nextFolder: 'other', __cancelFolder: name === 'cancel' });
    await t.page.locator('#open').click();
    await t.page.waitForTimeout(4000);
    const s = await t.state();
    const want = name === 'cancel' ? 'Not opened: parts.mscx needs its folder' : 'parts.mscx is not in the folder other';
    check(`${name}: nothing opens, and the page says why ("${want}")`, !s.project && s.status === want, JSON.stringify(s));
  }

  if (name === 'saveas' || name === 'copy') {
    await t.putFile('real-parts-openall.mscz', PARTS_MSCZ);
    await t.set({ __nextOpen: 'real-parts-openall.mscz' });
    await t.page.locator('#open').click();
    await t.waitStatus(/^real-parts-openall\.mscz$/);
    await t.page.waitForTimeout(3000);
    await t.set({ __nextSave: 'out/parts.mscx', __nextFolder: 'out', __noGestureOnce: name === 'saveas' });
    if (name === 'saveas') await t.keys('Control+Shift+S');
    else await t.page.evaluate(() => window.muapi.Module.ccall('dispatchAction', null, ['string'], ['file-save-a-copy']));
    await t.page.waitForTimeout(2500);
    if (name === 'saveas') {
      const mid = await t.state();
      check('saveas: when Chrome wants a click, the page\'s button asks where the folder goes', mid.place === 'Choose where the folder parts goes', JSON.stringify(mid));
      await t.page.locator('#export-place').click();
    }
    await t.waitStatus(/^Saved parts$/);
    await t.page.waitForTimeout(1500);
    await t.shot('01-saved');
    const asked = (await t.pickersAsked()).filter((p) => p.kind === 'folder').pop();
    check(`${name}: the folder picker starts where the save picker was, to write ("save-score", mode readwrite)`,
      asked?.id === 'save-score' && asked?.mode === 'readwrite' && asked?.startIn?.name === 'parts.mscx', JSON.stringify(asked));
    const empty = await t.readFile('out/parts.mscx');
    check(`${name}: the empty file the save picker made ("parts.mscx") is gone`, empty === null, empty ? `${empty.length} bytes` : '');
    const folder = await t.readFolder('out/parts');
    const report = folder ? compareFiles(filesOf(join(FOLDERS, 'parts')), folder) : null;
    if (report) writeFileSync(join(outDir, name, 'compare.json'), JSON.stringify(report, null, 1));
    check(`${name}: the folder "parts" is the real app's folder of the same score, file by file`, report && allSame(report), report ? short(report) : 'no folder');
    const s = await t.state();
    if (name === 'saveas') {
      check('saveas: the score is the folder\'s now (title "parts.mscx", as in the real app), saved', opened(s, 'parts.mscx') && !s.unsaved, JSON.stringify(s));
      const recent = await t.keptRecent();
      const list = JSON.parse(recent ?? '[]').map((x) => (typeof x === 'string' ? x : x.path));
      check('saveas: Open recent lists the folder\'s main file first, and not the file saved first',
        /\/parts\/parts\.mscx$/.test(list[0] ?? '') && !list.some((x) => x.startsWith('/interactive/save/')), JSON.stringify(list));
      const handles = await t.keptHandles();
      check('saveas: kept by a handle to the folder', handles?.some((h) => /\/parts\/parts\.mscx$/.test(h.path) && h.kind === 'directory' && h.name === 'parts'), JSON.stringify(handles));
      // An edit, and File > Save: the folder is written again
      const first = folder?.['parts.mscx'];
      // The Flute's first rest, N, 5, C D, Esc: two notes
      await t.page.mouse.click(721, 375);
      await t.page.waitForTimeout(300);
      await t.keys('n');
      await t.page.keyboard.type('5cd', { delay: 120 });
      await t.keys('Escape');
      await t.page.waitForTimeout(800);
      await t.shot('02-edited');
      const pickersBefore = (await t.pickersAsked()).length;
      await t.keys('Control+s');
      await t.waitStatus(/^Saved parts$/);
      await t.page.waitForTimeout(2000);
      const again = await t.readFolder('out/parts');
      check('saveas: the keys reach the app after the button of the page, and File > Save writes the folder again, without a picker (the score changed, the parts still there)',
        again && first && !sameBytes(again['parts.mscx'], first) && again['Excerpts/1_Piano/1_Piano.mscx'] && (await t.pickersAsked()).length === pickersBefore && !(await t.state()).unsaved,
        again ? `${Object.keys(again).length} files` : 'no folder');
    } else {
      check('copy: the score stays the .mscz (title), as a copy leaves it', opened(s, 'real-parts-openall'), JSON.stringify(s));
    }
  }

  if (name === 'save') {
    await t.putFolder(join(FOLDERS, 'wizard'), 'wizard');
    await t.set({ __nextOpen: 'wizard/wizard.mscx', __nextFolder: 'wizard' });
    await t.page.locator('#open').click();
    await t.waitStatus(/^wizard\.mscx$/);
    await t.page.waitForTimeout(3000);
    // keys/editor/keys-web.txt, without its open and save
    await t.page.mouse.click(721, 375);
    await t.page.waitForTimeout(300);
    await t.keys('n');
    await t.page.keyboard.type('5gabcde', { delay: 120 });
    await t.keys('Escape');
    await t.page.waitForTimeout(500);
    await t.keys('ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'Shift+S', 'ArrowRight', 'Shift+V', 'ArrowRight', 'Shift+N', 'ArrowRight', 'Shift+O', 'ArrowRight', 'Control+d');
    await t.page.waitForTimeout(800);
    await t.page.keyboard.type('f', { delay: 120 });
    await t.keys('Escape', 'Escape');
    await t.page.waitForTimeout(500);
    await t.shot('01-keys');
    await t.keys('Control+s');
    await t.waitStatus(/^Saved wizard$/);
    await t.page.waitForTimeout(2000);
    const s = await t.state();
    check('save: File > Save writes the folder it came from (no picker), saved', s.status === 'Saved wizard' && !s.unsaved && !(await t.pickersAsked()).some((p) => p.kind === 'save'), JSON.stringify(s));
    const folder = await t.readFolder('wizard');
    if (folder) {
      for (const [n, d] of Object.entries(folder)) {
        mkdirSync(join(outDir, name, 'wizard', n, '..'), { recursive: true });
        writeFileSync(join(outDir, name, 'wizard', n), d);
      }
    }
    if (realSaved && folder) {
      const report = compareFiles(filesOf(realSaved), folder);
      writeFileSync(join(outDir, name, 'compare.json'), JSON.stringify(report, null, 1));
      check('save: the folder is the one the real app saved with the same keys, file by file', allSame(report), short(report));
    } else {
      check('save: the folder changed (the real app\'s folder not given: not compared)', folder && !sameBytes(folder['wizard.mscx'], readFileSync(join(FOLDERS, 'wizard', 'wizard.mscx'))), '');
    }
  }

  if (name === 'recent') {
    // The next visit: the page loaded again; File > Open recent, its first file
    await t.load();
    await t.page.mouse.click(18, 55);
    await t.page.waitForTimeout(800);
    await t.page.mouse.move(80, 154, { steps: 5 });
    await t.page.waitForTimeout(800);
    await t.page.mouse.move(360, 154, { steps: 5 });
    await t.page.waitForTimeout(300);
    await t.shot('02-recent-menu');
    await t.page.mouse.click(360, 154);
    await t.waitStatus(/^parts\.mscx$/);
    await t.page.waitForTimeout(3000);
    await t.shot('03-reopened');
    const s = await t.state();
    check('recent: after a reload, File > Open recent opens the folder again from its kept handle', opened(s, 'parts.mscx'), JSON.stringify(s));
  }

  if (name === 'input') {
    // A browser without Chrome's pickers: the page's file input, then the button and a folder input
    const chooser = t.page.waitForEvent('filechooser');
    await t.page.locator('#open').click();
    await (await chooser).setFiles(join(FOLDERS, 'parts', 'parts.mscx'));
    await t.page.waitForTimeout(1500);
    const mid = await t.state();
    check('input: the page\'s button asks for the folder ("Open the folder of parts.mscx")', mid.openKept === 'Open the folder of parts.mscx' && !mid.project, JSON.stringify(mid));
    const folderChooser = t.page.waitForEvent('filechooser');
    await t.page.locator('#open-kept').click();
    await (await folderChooser).setFiles(join(FOLDERS, 'parts'));
    await t.waitStatus(/^parts\.mscx$/);
    await t.page.waitForTimeout(3000);
    const s = await t.state();
    check('input: the score opens from the folder picked', opened(s, 'parts.mscx'), JSON.stringify(s));
    const download = t.page.waitForEvent('download', { timeout: 60_000 }).catch(() => null);
    await t.page.mouse.click(800, 500);
    await t.keys('Control+a', 'Control+s');
    const got = await download;
    const path = got ? join(outDir, name, got.suggestedFilename()) : null;
    if (got) await got.saveAs(path);
    await t.page.waitForTimeout(1500);
    const zip = path && existsSync(path) ? unzipped(readFileSync(path)) : null;
    const report = zip ? compareFiles(asArchive(filesOf(join(FOLDERS, 'parts'))), zip) : null;
    check('input: File > Save downloads the folder as one .mscz ("parts.mscz"), its files the real app\'s folder',
      got?.suggestedFilename() === 'parts.mscz' && report && allSame(report), report ? short(report) : 'no download');
    check('input: the page says so', /Downloaded parts\.mscz: this browser can't write a folder/.test((await t.state()).status), (await t.state()).status);
  }

  check(`${name}: no error in the page`, !t.errors.length, t.errors.join(' | '));
  writeFileSync(join(outDir, name, 'console.log'), t.log.join('\n'));
  await t.close();
}

writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
