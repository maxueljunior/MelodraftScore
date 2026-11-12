// Item 2e2c of docs/PARIDADE.md: Preferences > General, Program start, against the real app (keys/general-real.ps1).
//
// On the web, in real Chrome at 1600×1000, one persistent browser profile per case (a reload is the next visit, with
// the same storage), the case's lines put into the kept MuseScore4.ini before the app starts:
//   empty          Start empty: the score page with no score, no dialog (the real app: its Home page)
//   new            Start with new score: the New score dialog at the start (the real app: over its Home page)
//   continue       Continue last session: triumph.mscz opened in a first visit (File > Open, by the page's picker),
//                  then the next visit opens it by itself
//   continueask    the same, with the browser asking before the page reads the file again (as Chrome does on a later
//                  visit, unless the user allowed it on every visit): the page's button, then the score
//   continuenone   Continue last session with Open recent empty: nothing opens, no error
//   score          Preferences > General > Start with score, its folder button (Chrome's picker, with the field's
//                  filter), OK: the setting written, the file kept (and not opened now); the next visit opens it
//   firstscore     Start with score and the default path (the real app's own My_First_Score.mscx; on the web since 2j)
//   dialog         a screenshot of Preferences > General
// Chrome's showOpenFilePicker is stood in for by one that records its options and answers with a file handle of the
// page's own private file system (OPFS), which IndexedDB keeps as it keeps a handle to a file of the computer.
// Usage: node tools/engine-probe/keys/general-check.mjs <outDir> [real screenshots dir | -] [case ...]
// Expects `npm run dev:wasm` on port 8091.
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/general-check');
const realDir = process.argv[3] && process.argv[3] !== '-' ? resolve(process.argv[3]) : null;
const ALL = ['empty', 'new', 'continue', 'continueask', 'continuenone', 'score', 'firstscore', 'dialog'];
const cases = process.argv.length > 4 ? process.argv.slice(4) : ALL;
mkdirSync(outDir, { recursive: true });
const SCORE = resolve('tests/fixtures/canvas/triumph.mscz');
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const INI_KEY = 'kept-file:/home/web_user/.config/MuseScore/MuseScore4.ini';
const READY_TEXT = 'Ready. Open a score, or drop one here.';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

// Places on the web, 1600×1000: Edit, Preferences… (it opens on General, the first page), OK, Cancel; on General,
// the "Start with score" radio button and the folder button of its field
const EDIT = [60, 55];
const PREFERENCES = [117, 509];
const OK = [1009, 824];
const CANCEL = [1153, 824];
const START_WITH_SCORE = (process.env.START_WITH_SCORE ?? '621,511').split(',').map(Number);
const NEW_SCORE_CANCEL = [941, 808];
const START_SCORE_FOLDER = (process.env.START_SCORE_FOLDER ?? '1066,511').split(',').map(Number);

const MODE = { empty: 0, continue: 1, continueask: 1, continuenone: 1, new: 2, score: 3, firstscore: 3, dialog: 0 };

const browser = await chromium.launch({ channel: 'chrome', headless: true });

async function open(name, { ask = false } = {}) {
  const profile = join(outDir, name, 'profile');
  rmSync(profile, { recursive: true, force: true });
  mkdirSync(join(outDir, name), { recursive: true });
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chrome',
    headless: process.env.HEADED !== '1',
    viewport: { width: 1600, height: 1000 },
    locale: 'en-US',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
  });
  await context.addInitScript((askFirst) => {
    window.parityPickerCalls = [];
    window.showOpenFilePicker = async (options) => {
      window.parityPickerCalls.push(JSON.parse(JSON.stringify(options)));
      const root = await navigator.storage.getDirectory();
      return [await root.getFileHandle('triumph.mscz')];
    };
    if (askFirst) {
      // As Chrome on a later visit: it asks before the page reads a kept file again, and asks only during a click
      const proto = globalThis.FileSystemHandle?.prototype;
      if (proto) {
        let allowed = false;
        // A click of the user: Chrome under automation counts a navigation as one (userActivation is active at the
        // start), so the stand-in counts a pointer press of the last few seconds instead
        let pressedAt = 0;
        window.addEventListener('pointerdown', (e) => {
          if (e.isTrusted) pressedAt = Date.now();
        }, true);
        proto.queryPermission = async () => (allowed ? 'granted' : 'prompt');
        proto.requestPermission = async () => {
          if (Date.now() - pressedAt > 5000) throw new DOMException('User activation is required to request permissions.', 'SecurityError');
          allowed = true;
          return 'granted';
        };
      }
    }
  }, ask);
  const page = context.pages()[0] ?? await context.newPage();
  const errors = [];
  const log = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => log.push(m.text()));
  const t = {
    page, errors, log, context,
    async load() {
      log.length = 0;
      await page.goto(BASE, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(5000);
    },
    // The score in the page's private file system, where the stood-in picker takes it from
    async putScore() {
      const b64 = readFileSync(SCORE).toString('base64');
      await page.evaluate(async (data) => {
        const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
        const root = await navigator.storage.getDirectory();
        const fh = await root.getFileHandle('triumph.mscz', { create: true });
        const w = await fh.createWritable();
        await w.write(bytes);
        await w.close();
      }, b64);
    },
    // Written while the app is not running (a plain page of the same site), so that the app can't write over it
    async setMode(mode, extra = []) {
      await page.goto(`${BASE}THIRD-PARTY-NOTICES.txt`, { waitUntil: 'load' });
      await page.evaluate(({ key, lines }) => {
        const text = localStorage.getItem(key) ?? '';
        localStorage.setItem(key, `${text}\n[application]\n${lines.join('\n')}\n`);
      }, { key: INI_KEY, lines: [`startup\\modeStart=${mode}`, ...extra] });
    },
    shot: (shot) => page.screenshot({ path: join(outDir, name, `${shot}.png`), scale: 'css' }),
    async click([x, y], wait = 600) {
      await page.mouse.click(x, y);
      await page.waitForTimeout(wait);
    },
    state: () => page.evaluate(() => ({
      status: document.querySelector('#status').textContent,
      title: document.title,
      openKept: document.querySelector('#open-kept')?.hidden === false ? document.querySelector('#open-kept').textContent : null,
    })),
    // Qt's windows on the page (each a .qt-decorated-window in the shadow root), shown ones, with their title
    windows: () => page.evaluate(() => {
      const found = [];
      const walk = (root) => {
        for (const e of root.querySelectorAll('*')) {
          if (typeof e.className === 'string' && e.className.split(' ').includes('qt-decorated-window')
              && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden') {
            const r = e.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) found.push(e.querySelector('.window-name')?.textContent ?? '');
          }
          if (e.shadowRoot) walk(e.shadowRoot);
        }
      };
      walk(document);
      return found;
    }),
    keptIni: () => page.evaluate((key) => localStorage.getItem(key) ?? '', INI_KEY),
    keptHandles: () => page.evaluate(() => new Promise((done) => {
      const r = indexedDB.open('kept-scores');
      r.onerror = () => done(null);
      r.onsuccess = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains('handles')) {
          done([]);
          return;
        }
        const g = db.transaction('handles').objectStore('handles').getAll();
        g.onsuccess = () => done(g.result.map((x) => ({ path: x.path, field: Boolean(x.field), name: x.handle?.name })));
        g.onerror = () => done(null);
      };
    })),
    startupLog: () => log.find((l) => l.includes('[startup] mode:')) ?? '',
    close: () => context.close(),
  };
  return t;
}

const opened = (s) => s.status === 'triumph.mscz' && s.title === 'triumph - Notavia';
const nothingOpen = (s) => s.status === READY_TEXT && s.title === 'Notavia';

// The real app's screenshots, for the report: which ones there are (the comparison of what shows is by eye and in
// docs/EVIDENCE.md, the windows differing: the real app has its Home page)
const realShot = (c, f) => (realDir && existsSync(join(realDir, c, f)) ? join(realDir, c, f) : null);

for (const name of cases) {
  console.log(`--- ${name}`);
  const t = await open(name, { ask: name === 'continueask' });
  await t.load();

  if (name === 'dialog') {
    await t.click(EDIT, 800);
    await t.click(PREFERENCES, 3000);
    await t.shot('02-general');
    await t.click(CANCEL, 1200);
    check('dialog: no error in the page', !t.errors.length, t.errors.join(' | '));
    await t.close();
    continue;
  }

  if (name === 'continue' || name === 'continueask') {
    // A first visit: File > Open of triumph.mscz, by the page's picker; it goes into Open recent with its handle
    await t.putScore();
    await t.page.locator('#open').click();
    await t.page.waitForFunction(() => document.querySelector('#status').textContent === 'triumph.mscz', null, { timeout: 60_000 });
    await t.page.waitForTimeout(3000);
    const handles = await t.keptHandles();
    check(`${name}: a first visit opens triumph.mscz, kept for Open recent`, handles?.length === 1 && !handles[0].field, JSON.stringify(handles));
  }

  if (name === 'score') {
    // A first visit: Preferences > General > Start with score, its folder button, OK
    await t.putScore();
    await t.click(EDIT, 800);
    await t.click(PREFERENCES, 3000);
    await t.click(START_WITH_SCORE, 800);
    await t.click(START_SCORE_FOLDER, 2500);
    await t.shot('01-picked');
    const calls = await t.page.evaluate(() => window.parityPickerCalls);
    const want = { types: [{ description: 'MuseScore file', accept: { 'application/octet-stream': ['.mscz'] } }], excludeAcceptAllOption: false, id: 'open-score', startIn: 'documents' };
    check('score: the folder button asks Chrome\'s picker with the field\'s filter ("MuseScore file", .mscz, and All files)',
      calls?.length === 1 && JSON.stringify(calls[0]) === JSON.stringify(want), JSON.stringify(calls));
    const before = await t.state();
    check('score: picking the file opens nothing now (no score, no new tab)', nothingOpen(before) && t.context.pages().length === 1, JSON.stringify(before));
    await t.click(OK, 2500);
    const ini = await t.keptIni();
    const start = /startup\\startScore=(.*)/.exec(ini)?.[1]?.trim() ?? '';
    check('score: OK writes the real app\'s keys: Start with score (modeStart=3) and the file\'s path',
      /startup\\modeStart=3/.test(ini) && /^\/mu\/files\/[^/]+\/triumph\.mscz$/.test(start), `modeStart ${/startup\\modeStart=(\d)/.exec(ini)?.[1]}, startScore ${start}`);
    const handles = await t.keptHandles();
    check('score: the file is kept (a handle to it, in IndexedDB) for the field, under the path written',
      handles?.some((h) => h.path === start && h.field && h.name === 'triumph.mscz'), JSON.stringify(handles));
    check('score: no error in the page (first visit)', !t.errors.length, t.errors.join(' | '));
  } else {
    await t.setMode(MODE[name]);
  }

  // The next visit: the page loaded again in the same profile
  await t.load();
  await t.page.waitForTimeout(4000);
  await t.shot('02-start');
  const s = await t.state();
  const wins = await t.windows();
  const startup = t.startupLog();
  check(`${name}: the app reads Program start (mode ${MODE[name]})`, startup.includes(`[startup] mode: ${MODE[name]}`), startup);
  if (name === 'empty' || name === 'continuenone') {
    check(`${name}: no score and no dialog at the start`, nothingOpen(s) && wins.length <= 1, `${JSON.stringify(s)} ${JSON.stringify(wins)}`);
  } else if (name === 'new') {
    check('new: the New score dialog is open at the start', wins.includes('New score'), JSON.stringify(wins));
    await t.click(NEW_SCORE_CANCEL, 1500);
    const after = await t.windows();
    check('new: its Cancel closes it, and no score is open', !after.includes('New score') && nothingOpen(await t.state()), JSON.stringify(after));
  } else if (name === 'continue' || name === 'score') {
    check(`${name}: triumph.mscz opens by itself at the start`, opened(s), JSON.stringify(s));
  } else if (name === 'continueask') {
    const probe = await t.page.evaluate(() => String(globalThis.FileSystemHandle?.prototype?.queryPermission).slice(0, 80));
    console.log(`      queryPermission: ${probe}; page log: ${t.log.filter((l) => l.startsWith('[js]')).join(' | ').slice(0, 600)}`);
    check('continueask: the page asks for a click before it reads the file again (its button)', s.openKept === 'Open triumph.mscz' && !opened(s), JSON.stringify(s));
    await t.page.locator('#open-kept').click({ timeout: 5000 }).catch(() => {});
    await t.page.waitForFunction(() => document.querySelector('#status').textContent === 'triumph.mscz', null, { timeout: 60_000 }).catch(() => {});
    await t.page.waitForTimeout(3000);
    await t.shot('03-after-click');
    check('continueask: after the click, triumph.mscz opens', opened(await t.state()), JSON.stringify(await t.state()));
  } else if (name === 'firstscore') {
    console.log(`      web: ${JSON.stringify(s)} ${JSON.stringify(wins)}`);
    // Item 2j: the page downloads the app's templates, and My_First_Score.mscx opens, as in the real app (before the
    // 2j build, the page said it could not open it)
    await t.page.waitForFunction(() => /My_First_Score/.test(document.title), null, { timeout: 30_000 }).catch(() => {});
    const after = await t.state();
    check('firstscore: the default path opens at the start (the real app\'s own My_First_Score.mscx, item 2j)',
      /My_First_Score/.test(after.title), JSON.stringify(after));
  }
  if (name === 'score') {
    const handles = await t.keptHandles();
    check('score: the file stays kept for the field at the next visit, though Open recent never listed it before', handles?.some((h) => h.field), JSON.stringify(handles));
  }
  check(`${name}: no error in the page`, !t.errors.length, t.errors.join(' | '));
  const real = realShot(name, '01-start.png');
  if (real) console.log(`      real app: ${real}`);
  await t.close();
}

writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
