// Item 2e3 (autosave): the app's autosave, kept by the page between visits (distr/keptautosave.js), and the
// question the app asks at the next visit, "The previous session quit unexpectedly. Do you want to restore
// the session?", as the real app asks after it was ended by force (play-real.ps1 -kill, then -sessionFrom).
// In real Chrome, 1600×1000 with a mouse, one browser profile per part, the page loaded again as a user
// would. The autosave's interval is set to 1 minute in the kept MuseScore4.ini ([project] autoSaveInterval),
// the smallest Preferences > Save & publish allows, so that the timer is seen at work.
// Keeps screenshots, the files (autosave.mscz, restored.mscz, restored-file.mscz, new-restored.mscz) and
// results.json in <outDir>. Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/autosave-check.mjs <outDir> [explore | part ...]
//   parts: timer no new tabs file off tablet (all of them when none is given)
import { chromium } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/autosave-check');
mkdirSync(outDir, { recursive: true });
const SCORE = resolve('tests/fixtures/editor/real-wizard.mscz');
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const INI_KEY = 'kept-file:/home/web_user/.config/MuseScore/MuseScore4.ini';
const args = process.argv.slice(3);
const explore = args[0] === 'explore';
const parts = explore || !args.length ? ['timer', 'no', 'new', 'tabs', 'file', 'off', 'tablet'] : args;

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

const DEVICES = {
  desktop: { viewport: { width: 1600, height: 1000 } },
  tablet: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

// The web's places in 1600×1000: the first rest of the Flute in real-wizard.mscz (keys/editor/keys-web.txt),
// the question's buttons (No, Yes: the order of Windows), and File > New with a Flute (wizard-web.txt).
const FIRST_REST = [721, 375];
const QUESTION = { desktop: { yes: [742, 589], no: [887, 589] }, tablet: { yes: [323, 716], no: [541, 716] } };
// "Don't save" in "Do you want to save changes to the score … before closing?" (Save, Don't save, Cancel)
const DONT_SAVE = [852, 598];
const NEW_SCORE =[[18, 55, 800], [70, 90, 3000], [552, 416, 400], [840, 538, 600], [1229, 808, 6000]];

// One browser profile (a context): its IndexedDB and localStorage last across the page's reloads
async function profile(deviceName, { ini = '[project]\nautoSaveInterval=1\n', filePicker = false } = {}) {
  const context = await browser.newContext({ ...DEVICES[deviceName], locale: 'en-US', acceptDownloads: true });
  await context.addInitScript(({ key, text }) => {
    delete window.showSaveFilePicker;
    window.showSaveFilePicker = undefined;
    try {
      if (text && !localStorage.getItem(key)) localStorage.setItem(key, text);
    } catch (e) {
      // no storage
    }
  }, { key: INI_KEY, text: ini });
  if (filePicker) {
    // A file opened through the browser's picker comes with a handle, which the page keeps (keptscores.js) and
    // saves to. Here the picker gives a file of the origin's private file system: a real handle, kept in
    // IndexedDB as any other, that asks for no permission.
    await context.addInitScript(({ base64 }) => {
      window.showOpenFilePicker = async () => {
        const root = await navigator.storage.getDirectory();
        let handle;
        try {
          handle = await root.getFileHandle('real-wizard.mscz');
        } catch (e) {
          handle = await root.getFileHandle('real-wizard.mscz', { create: true });
          const writable = await handle.createWritable();
          await writable.write(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)));
          await writable.close();
        }
        return [handle];
      };
    }, { base64: readFileSync(SCORE).toString('base64') });
  }
  const size = DEVICES[deviceName].viewport;
  const touchScreen = Boolean(DEVICES[deviceName].hasTouch);

  async function tab(label = deviceName) {
    const page = await context.newPage();
    const errors = [];
    let log = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => log.push(m.text()));
    page.on('dialog', (d) => d.accept().catch(() => {})); // "Leave site?"
    const cdp = await context.newCDPSession(page);
    const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', {
      type, touchPoints: points.map(([x, y], id) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 })),
    });
    let shots = 0;
    const t = {
      page, errors,
      log: () => log,
      // The page, loaded or loaded again; the app ready. What the page found of an earlier visit is in its log.
      async load(query = '') {
        log = [];
        await page.goto(`${BASE}${query ? `?${query}` : ''}`, { waitUntil: 'commit' });
        await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
        await page.waitForTimeout(2500);
      },
      async openScore() {
        await page.locator('#file').setInputFiles(SCORE);
        await page.waitForFunction(() => document.querySelector('#status').textContent === 'real-wizard.mscz', null, { timeout: 60_000 });
        await page.waitForTimeout(2500);
      },
      async openWithPicker() {
        await page.locator('#open').click();
        await page.waitForFunction(() => document.querySelector('#status').textContent === 'real-wizard.mscz', null, { timeout: 60_000 });
        await page.waitForTimeout(2500);
      },
      async click([x, y], wait = 700) {
        if (touchScreen) {
          await touch('touchStart', [[x, y]]);
          await page.waitForTimeout(60);
          await touch('touchEnd', []);
        } else {
          await page.mouse.click(x, y);
        }
        await page.waitForTimeout(wait);
      },
      async key(k, wait = 300) {
        await page.keyboard.press(k);
        await page.waitForTimeout(wait);
      },
      // Six notes in the Flute's first measures, as keys/editor/keys-web.txt begins
      async writeNotes() {
        await t.click(FIRST_REST, 300);
        await t.key('n');
        for (const k of '5gabcde') await t.key(k);
        await t.key('Escape', 500);
      },
      async shot(file) {
        await page.screenshot({ path: join(outDir, `${label}-${String(++shots).padStart(2, '0')}-${file}.png`), scale: 'css' });
      },
      // The page is hidden, as when the user goes to another tab or another app
      async hide() {
        await page.evaluate(() => {
          Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
          document.dispatchEvent(new Event('visibilitychange'));
          delete document.visibilityState;
        });
        await page.waitForTimeout(1200);
      },
      // The autosaves the page keeps (keptautosave.js), without their bytes
      kept: () => page.evaluate(() => new Promise((done) => {
        const request = indexedDB.open('kept-autosave');
        request.onupgradeneeded = () => request.transaction.abort();
        request.onerror = () => done([]);
        request.onsuccess = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains('files')) {
            db.close();
            done([]);
            return;
          }
          const all = db.transaction('files', 'readonly').objectStore('files').getAll();
          all.onsuccess = () => {
            db.close();
            done(all.result.map((r) => ({ id: r.id, path: r.path, projectPath: r.projectPath, name: r.name, size: r.data.length })));
          };
          all.onerror = () => done([]);
        };
      })),
      keptBytes: async () => Buffer.from(await page.evaluate(() => new Promise((done) => {
        const request = indexedDB.open('kept-autosave');
        request.onsuccess = () => {
          const all = request.result.transaction('files', 'readonly').objectStore('files').getAll();
          all.onsuccess = () => {
            const data = all.result[0]?.data ?? new Uint8Array();
            let binary = '';
            for (let i = 0; i < data.length; i += 0x8000) binary += String.fromCharCode.apply(null, data.subarray(i, i + 0x8000));
            done(btoa(binary));
          };
        };
      })), 'base64'),
      fileBytes: async () => Buffer.from(await page.evaluate(async () => {
        const root = await navigator.storage.getDirectory();
        const data = new Uint8Array(await (await (await root.getFileHandle('real-wizard.mscz')).getFile()).arrayBuffer());
        let binary = '';
        for (let i = 0; i < data.length; i += 0x8000) binary += String.fromCharCode.apply(null, data.subarray(i, i + 0x8000));
        return btoa(binary);
      }), 'base64'),
      state: () => page.evaluate(() => ({
        project: window.muapi.Module._hasOpenProject(),
        unsaved: window.muapi.Module._hasUnsavedChanges(),
        title: document.title,
        status: document.querySelector('#status').textContent,
      })),
      // What the page said of an earlier visit's autosave when it loaded
      left() {
        const line = log.find((l) => l.includes('[js] autosave left by an earlier visit: '));
        return line ? line.slice(line.indexOf('visit: ') + 7) : 'not said';
      },
      asked: () => log.some((l) => l.includes('The previous session quit unexpectedly')) || null,
      async waitLog(pattern, timeout) {
        const end = Date.now() + timeout;
        while (Date.now() < end) {
          if (log.some((l) => pattern.test(l))) return true;
          await page.waitForTimeout(500);
        }
        return false;
      },
      // Ctrl+S with no save picker ends in a download
      async save(name) {
        const downloadPromise = page.waitForEvent('download', { timeout: 20_000 }).catch(() => null);
        await page.keyboard.press('Control+s');
        const download = await downloadPromise;
        if (!download) return null;
        const bytes = readFileSync(await download.path());
        writeFileSync(join(outDir, name), bytes);
        await page.waitForTimeout(1500);
        return bytes;
      },
      close: () => page.close(),
    };
    return t;
  }
  return { tab, size, close: () => context.close() };
}

const mscx = (bytes) => {
  try {
    const zip = unzipSync(new Uint8Array(bytes));
    return strFromU8(zip[Object.keys(zip).find((f) => f.endsWith('.mscx') && !f.includes('/'))]);
  } catch (e) {
    return '';
  }
};
const chords = (bytes) => (mscx(bytes).match(/<Chord>/g) ?? []).length;
const files = (bytes) => {
  try {
    return Object.keys(unzipSync(new Uint8Array(bytes))).sort().join(' ');
  } catch (e) {
    return 'not a zip';
  }
};
const AUTOSAVE = '/mu/temp/real-wizard.mscz.autosave';
const NEW_PROJECT = '/files/data/new_project.mscz';

if (explore) {
  // Leaves an autosave, loads the page again and takes a picture of the question, for the buttons' places
  const device = args[1] ?? 'desktop';
  const p = await profile(device);
  const t = await p.tab(`explore-${device}`);
  await t.load(device === 'tablet' ? 'touchbar=0' : '');
  await t.openScore();
  await t.shot('opened');
  if (device === 'desktop') await t.writeNotes();
  else await t.page.evaluate(() => window.muapi.Module._markProjectUnsaved());
  await t.hide();
  console.log(JSON.stringify(await t.kept()));
  await t.load(device === 'tablet' ? 'touchbar=0' : '');
  await t.page.waitForTimeout(2000);
  await t.shot('question');
  console.log(t.left());
  await t.click(QUESTION[device][args[2] === 'no' ? 'no' : 'yes'], 4000);
  await t.shot('answered');
  console.log(JSON.stringify(await t.state()), JSON.stringify(await t.kept()));
  console.log(t.log().filter((l) => /autosave|session|error|warn/i.test(l)).join('\n'));
  console.log(t.errors);
  await p.close();
  await browser.close();
  process.exit(0);
}

try {
  if (parts.includes('timer')) {
    // 1. The timer: a score opened and changed is autosaved within the interval, next to its file, as the
    // real app writes "<file>.autosave"; the page keeps it
    const p = await profile('desktop');
    const a = await p.tab('timer');
    await a.load();
    check('first visit: nothing left by an earlier visit, no question, no page error', a.left() === 'none' && a.errors.length === 0, a.left());
    await a.openScore();
    check('a score opened and not changed: no autosave', (await a.kept()).length === 0, JSON.stringify(await a.kept()));
    await a.writeNotes();
    await a.shot('notes');
    const started = Date.now();
    const written = await a.waitLog(/\[js\] autosave kept: /, 100_000);
    let kept = await a.kept();
    check('six notes written: the app autosaves by its timer (1 minute here), and the page keeps the file',
      written && kept.length === 1 && kept[0].path === AUTOSAVE && kept[0].projectPath === '/mu/temp/real-wizard.mscz',
      `${Math.round((Date.now() - started) / 1000)} s after the notes; ${JSON.stringify(kept)}`);
    const autosave = await a.keptBytes();
    writeFileSync(join(outDir, 'autosave.mscz'), autosave);
    check('the autosave is the score with the six notes, without a thumbnail, as the real app\'s', chords(autosave) === 6 && !files(autosave).includes('thumbnail'), `${chords(autosave)} chords; ${files(autosave)}`);

    // 2. The page loaded again without a save: the app asks the real app's question; Yes restores the score, unsaved
    await a.load();
    await a.page.waitForTimeout(1500);
    await a.shot('question');
    check('the page loaded again: the autosave left behind is found, and the score is not open yet',
      a.left().startsWith(AUTOSAVE) && (await a.state()).project === 0, `${a.left()}; ${JSON.stringify(await a.state())}`);
    await a.click(QUESTION.desktop.yes, 4000);
    await a.shot('restored');
    let state = await a.state();
    check('Yes: the score is open again under its name, with unsaved changes', state.project === 1 && state.unsaved === 1 && state.title === 'real-wizard - Notavia', JSON.stringify(state));
    kept = await a.kept();
    check('the autosave stays kept while the restored score is not saved', kept.length === 1 && kept[0].path === AUTOSAVE, JSON.stringify(kept));
    const restored = await a.save('restored.mscz');
    check('Ctrl+S saves the restored score, with the six notes', restored && chords(restored) === 6, restored ? `${chords(restored)} chords` : 'no download');
    kept = await a.kept();
    check('saved: the app removes its autosave, and the page lets its copy go', kept.length === 0 && (await a.state()).unsaved === 0, JSON.stringify(kept));

    // 3. Loaded again after the save: nothing to restore
    await a.load();
    await a.page.waitForTimeout(1500);
    await a.shot('after-save');
    check('loaded again after the save: no question, no score, no page error', a.left() === 'none' && (await a.state()).project === 0 && a.errors.length === 0, `${a.left()}; ${a.errors.join('; ')}`);
    await p.close();
  }

  if (parts.includes('no')) {
    // 4. The page hidden: autosaved at once, without waiting for the timer. Then No: the autosave is let go
    const p = await profile('desktop');
    const a = await p.tab('no');
    await a.load();
    await a.openScore();
    await a.writeNotes();
    check('before the timer, nothing is kept', (await a.kept()).length === 0, JSON.stringify(await a.kept()));
    await a.hide();
    let kept = await a.kept();
    check('the page hidden (another tab, another app): the app autosaves at once', kept.length === 1 && kept[0].path === AUTOSAVE, JSON.stringify(kept));
    await a.hide();
    check('hidden again with nothing new: not written again', a.log().filter((l) => l.includes('[js] autosave kept: ')).length === 1, `${a.log().filter((l) => l.includes('[js] autosave kept: ')).length} times`);
    await a.load();
    await a.page.waitForTimeout(1500);
    check('loaded again: the autosave is found', a.left().startsWith(AUTOSAVE), a.left());
    await a.click(QUESTION.desktop.no, 2500);
    await a.shot('answered-no');
    check('No: no score is opened, and the autosave is let go', (await a.state()).project === 0 && (await a.kept()).length === 0, `${JSON.stringify(await a.state())} ${JSON.stringify(await a.kept())}`);
    await a.load();
    check('loaded again after No: no question', a.left() === 'none' && a.errors.length === 0, `${a.left()}; ${a.errors.join('; ')}`);

    // 5. File > Close with "Don't save" removes the autosave, as on the desktop
    await a.openScore();
    await a.writeNotes();
    await a.hide();
    check('a changed score, autosaved', (await a.kept()).length === 1, JSON.stringify(await a.kept()));
    await a.page.evaluate(() => window.muapi.Module.ccall('dispatchAction', null, ['string'], ['file-close']));
    await a.page.waitForTimeout(1500);
    await a.shot('close-question');
    await a.click(DONT_SAVE, 2000);
    check('File > Close, "Don\'t save": the score is closed and its autosave is let go, as the real app removes it',
      (await a.state()).project === 0 && (await a.kept()).length === 0, `${JSON.stringify(await a.state())} ${JSON.stringify(await a.kept())}`);
    await a.load();
    check('loaded again after that: no question', a.left() === 'none' && a.errors.length === 0, `${a.left()}; ${a.errors.join('; ')}`);
    await p.close();
  }

  if (parts.includes('new')) {
    // 6. A new score has no file: the app autosaves it as it is made, as "new_project.mscz" in its data folder
    const p = await profile('desktop');
    const a = await p.tab('new');
    await a.load();
    for (const [x, y, wait] of NEW_SCORE) await a.click([x, y], wait);
    await a.shot('new-score');
    let kept = await a.kept();
    check('File > New with a Flute: autosaved at once, as the real app does for a score with no file', kept.length === 1 && kept[0].path === NEW_PROJECT && kept[0].projectPath === NEW_PROJECT, JSON.stringify(kept));
    await a.load();
    await a.page.waitForTimeout(1500);
    check('loaded again: the new score\'s autosave is found', a.left().startsWith(NEW_PROJECT), a.left());
    await a.click(QUESTION.desktop.yes, 4000);
    await a.shot('new-restored');
    const state = await a.state();
    check('Yes: the new score is back, still without a file ("Untitled score") and unsaved', state.project === 1 && state.unsaved === 1 && /^Untitled score/.test(state.title), JSON.stringify(state));
    const saved = await a.save('new-restored.mscz');
    check('Ctrl+S asks where to save it, as a new score (a download here), with its Flute', saved && /<trackName>Flute<\/trackName>/.test(mscx(saved)), saved ? files(saved) : 'no download');
    await p.close();
  }

  if (parts.includes('tabs')) {
    // 7. Two tabs: the autosave of a tab that is still open is not offered to another; once it is closed, it is
    const p = await profile('desktop');
    const a = await p.tab('tabs-a');
    await a.load();
    await a.openScore();
    await a.writeNotes();
    await a.hide();
    check('tab 1: a changed score, autosaved', (await a.kept()).length === 1, JSON.stringify(await a.kept()));
    const b = await p.tab('tabs-b');
    await b.load();
    await b.page.waitForTimeout(1500);
    await b.shot('second-tab');
    check('tab 2, opened while tab 1 lives: tab 1\'s autosave is not offered', b.left() === 'none' && (await b.kept()).length === 1, b.left());
    await a.close();
    const c = await p.tab('tabs-c');
    await c.load();
    await c.page.waitForTimeout(1500);
    await c.shot('third-tab');
    check('tab 1 closed without a save; a tab opened after that is offered its autosave', c.left().startsWith(AUTOSAVE), c.left());
    await b.load();
    check('and only that one tab: tab 2, loaded again, is offered nothing', b.left() === 'none', b.left());
    await c.click(QUESTION.desktop.yes, 4000);
    check('Yes in it: the score is back', (await c.state()).project === 1 && (await c.state()).unsaved === 1, JSON.stringify(await c.state()));
    const viaNew = await p.tab('tabs-d');
    await c.close();
    await viaNew.load('new=1');
    await viaNew.page.waitForTimeout(1500);
    await viaNew.shot('new-tab');
    check('a tab opened for File > New asks nothing (the desktop asks only in its first window), and the autosave stays for the next visit',
      viaNew.left() === 'none' && (await viaNew.kept()).some((r) => r.path === AUTOSAVE), `${viaNew.left()} ${JSON.stringify(await viaNew.kept())}`);
    await p.close();
  }

  if (parts.includes('file')) {
    // 8. A file opened with the browser's picker: restored under its own path, and Ctrl+S writes to the file itself
    const p = await profile('desktop', { filePicker: true });
    const a = await p.tab('file');
    await a.load();
    await a.openWithPicker();
    await a.writeNotes();
    await a.hide();
    let kept = await a.kept();
    check('a file opened through the picker, changed: autosaved next to the app\'s path for it',
      kept.length === 1 && /^\/mu\/files\/[^/]+\/real-wizard\.mscz\.autosave$/.test(kept[0].path), JSON.stringify(kept));
    const before = await a.fileBytes();
    await a.load();
    await a.page.waitForTimeout(1500);
    await a.click(QUESTION.desktop.yes, 4000);
    await a.shot('file-restored');
    let state = await a.state();
    check('loaded again, Yes: the score is back with the file\'s name, unsaved', state.project === 1 && state.unsaved === 1 && state.status === 'real-wizard.mscz', JSON.stringify(state));
    await a.key('Control+s', 3000);
    state = await a.state();
    const after = await a.fileBytes();
    writeFileSync(join(outDir, 'restored-file.mscz'), after);
    check('Ctrl+S writes the restored score to the file it came from, with no picker', state.status === 'Saved real-wizard.mscz' && state.unsaved === 0 && chords(before) === 0 && chords(after) === 6,
      `${state.status}; ${chords(before)} chords before, ${chords(after)} after`);
    check('and the autosave is let go', (await a.kept()).length === 0 && a.errors.length === 0, `${JSON.stringify(await a.kept())} ${a.errors.join('; ')}`);
    await p.close();
  }

  if (parts.includes('off')) {
    // 9. Preferences > Save & publish, "Autosave every" unchecked ([project] autoSaveEnabled=false): nothing is written
    const p = await profile('desktop', { ini: '[project]\nautoSaveEnabled=false\nautoSaveInterval=1\n' });
    const a = await p.tab('off');
    await a.load();
    await a.openScore();
    await a.writeNotes();
    await a.hide();
    await a.page.waitForTimeout(70_000);
    check('autosave turned off in the settings: nothing is kept, by the timer or when the page is hidden', (await a.kept()).length === 0, JSON.stringify(await a.kept()));
    await a.load();
    check('loaded again: no question', a.left() === 'none' && a.errors.length === 0, a.left());
    await p.close();
  }

  if (parts.includes('tablet')) {
    // 10. The iPad upright, by touch: the question is inside the page, and a finger answers it
    const p = await profile('tablet');
    const a = await p.tab('tablet');
    await a.load('touchbar=0');
    await a.openScore();
    await a.page.evaluate(() => window.muapi.Module._markProjectUnsaved());
    await a.hide();
    check('tablet: a score with unsaved changes is autosaved when the page is hidden', (await a.kept()).length === 1, JSON.stringify(await a.kept()));
    await a.load('touchbar=0');
    await a.page.waitForTimeout(2000);
    await a.shot('question');
    await a.click(QUESTION.tablet.yes, 4500);
    await a.shot('restored');
    const state = await a.state();
    check('tablet: the question takes a finger\'s tap on Yes, and the score is back', state.project === 1 && state.unsaved === 1, JSON.stringify(state));
    check('tablet: no page error', a.errors.length === 0, a.errors.join('; '));
    await p.close();
  }
} finally {
  await browser.close();
  writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
  const failed = results.filter((r) => !r.ok).length;
  console.log(`${results.length - failed} of ${results.length} passed`);
  process.exitCode = failed ? 1 : 0;
}
