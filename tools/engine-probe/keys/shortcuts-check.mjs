// Item 2e5a of docs/PARIDADE.md: Preferences > Shortcuts on the web, against the real app.
//
// The page, its model and the register are the tag's (src/framework/shortcuts); since this item the user's file
// (shortcuts.xml) is read, written and removed in Emscripten's file system and kept by the page in localStorage
// (kept-file:/files/data/shortcuts.xml), Import asks with the browser's open picker and Export with its save picker
// (both stood in for here: the open picker gives a file, the save picker keeps what is written). The real app is
// compared through what it writes (shortcuts-real.ps1 starts it with a given shortcuts.xml and keeps what it left),
// its screenshots, and a score edited with a defined key (case "effect").
//
// The file the app writes on OK lists every action, in the order of the page's list (sorted by title; actions without
// a title keep the order the actions were registered in, which differs between the two builds), so the two files are
// compared as data: for each action, its standard key and its key sequences.
//
// Cases (one fresh browser profile each; a shortcuts file put in storage before the app starts where said; defined =
// tests/fixtures/shortcuts/defined.xml, the real app's file of "define"):
//   page       the page; the list scrolled to its end; Cancel keeps no file (the real app writes none either)
//   ok         OK with nothing changed: the real app's file of "ok", as data
//   define     "accidental: flat" searched, its row, Define…, Ctrl+Alt+K, Save, OK: the real app's file of "define";
//              after a reload, the page shows the new shortcut
//   conflict   "accidental: flat", Define…, Shift+V (accent's): the dialog's warning; Save, the question
//              "Reassign shortcut" answered OK, OK: the real app's
//              file of "conflict" (accent's Shift+V gone)
//   clear      "articulation: accent", Clear, OK: the real app's file of "clear"
//   reset      [defined] "accidental: flat", Reset to default, OK: the real app's file of "reset"
//   export     [defined] Export: the save picker asked with the app's filter and no name; the bytes written are the real
//              app's exported.xml
//   import     Import: the open picker asked with the app's filter; defined.xml given: the kept file is defined.xml,
//              byte for byte (as the real app's after "import"), and the list shows it at once
//   resetprefs [defined] Reset preferences, Reset: the file removed and no longer kept, as in the real app
//   effect     [defined] real-wizard.mscz: the Flute's first rest, 5, C D E, Esc, Ctrl+Alt+K, Ctrl+S: the real app's
//              score of "effect", file by file
// The real app's folder can be tests/fixtures/shortcuts (its files of each case, kept from the run of 2026-11-12).
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/shortcuts-check.mjs <outDir> [<real app's folder (shortcuts-real.ps1)> | - | explore] [case ...]
import { chromium } from '@playwright/test';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';

const outDir = resolve(process.argv[2] ?? '.cache/shortcuts/web');
const realArg = process.argv[3];
const EXPLORE = realArg === 'explore';
const realDir = realArg && realArg !== '-' && !EXPLORE ? resolve(realArg) : null;
const ALL = ['page', 'ok', 'define', 'conflict', 'clear', 'reset', 'export', 'import', 'resetprefs', 'effect'];
const cases = process.argv.length > 4 ? process.argv.slice(4) : ALL;
mkdirSync(outDir, { recursive: true });
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const SC_KEY = 'kept-file:/files/data/shortcuts.xml';
const WIZARD = resolve('tests/fixtures/editor/real-wizard.mscz');
const DEFINED = resolve('tests/fixtures/shortcuts/defined.xml');

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};
const notes = [];
const note = (text) => {
  notes.push(text);
  console.log(`NOTE  ${text}`);
};

const pos = (name, value) => (process.env[name] ?? value).split(',').map(Number);
// Places on the web, 1600×1000
const POS = {
  rest: [721, 375], // real-wizard.mscz: the Flute's first rest
  edit: [60, 55],
  preferences: [117, 509],
  page: pos('SHORTCUTS_PAGE', '440,645'), // x 440, y 249 + 36 * 11
  define: pos('DEFINE', '663,264'),
  clear: pos('CLEAR', '772,264'),
  search: pos('SEARCH', '1130,264'),
  row: pos('ROW', '800,354'), // the first row of the list; rows 34 px apart
  import: pos('IMPORT', '663,743'),
  export: pos('EXPORT', '772,743'),
  resetDefault: pos('RESET_DEFAULT', '1146,743'),
  dialogSave: pos('DIALOG_SAVE', '617,638'), // "Enter shortcut sequence" (without a conflict line): Clear 761,638, Cancel 1022,638
  ok: [1009, 824],
  cancel: [1153, 824],
  resetPrefs: [450, 824],
  resetYes: pos('RESET_YES', '852,609'), // the question's Reset (Enter is Cancel, the default, as in the real app)
};

// The file as data: [{ key, std, seqs }] in its order
function parseShortcuts(text) {
  return [...String(text ?? '').matchAll(/<SC>([\s\S]*?)<\/SC>/g)].map((m) => ({
    key: m[1].match(/<key>([^<]*)<\/key>/)?.[1] ?? '',
    std: m[1].match(/<std>([^<]*)<\/std>/)?.[1] ?? null,
    seqs: [...m[1].matchAll(/<seq>([^<]*)<\/seq>/g)].map((s) => s[1]),
  }));
}
const unescape = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const describe = (e) => (e ? `${e.std !== null ? `std ${e.std} ` : ''}[${e.seqs.map(unescape).join(', ')}]` : 'absent');
// Compares two files as data. Returns { same: actions with the same entry, differ: [...], onlyReal, onlyWeb }
function compareData(webText, realText) {
  const web = new Map(parseShortcuts(webText).map((e) => [e.key, e]));
  const real = new Map(parseShortcuts(realText).map((e) => [e.key, e]));
  const differ = [];
  let same = 0;
  for (const [key, r] of real) {
    const w = web.get(key);
    if (!w) continue;
    if (w.std === r.std && JSON.stringify(w.seqs) === JSON.stringify(r.seqs)) same++;
    else differ.push(`${key}: web ${describe(w)}, real ${describe(r)}`);
  }
  return {
    same, differ,
    onlyReal: [...real.keys()].filter((k) => !web.has(k)),
    onlyWeb: [...web.keys()].filter((k) => !real.has(k)),
  };
}
const realFile = (name, file = 'shortcuts.after.xml') => {
  const path = realDir && join(realDir, name, file);
  return path && existsSync(path) ? readFileSync(path, 'utf8') : null;
};
// The kept file against the real app's of the same case, as data; the actions only one app has are noted
function sameData(web, real, name, what, { entries = [] } = {}) {
  if (real === null) {
    check(`${name}: the real app's file to compare with (shortcuts-real.ps1 ${name})`, false, 'missing');
    return;
  }
  if (web === null) {
    check(`${name}: ${what}`, false, 'no file kept on the web');
    return;
  }
  const c = compareData(web, real);
  check(`${name}: ${what}: every action both apps have has the same shortcuts`, c.differ.length === 0,
    `${c.same} actions the same${c.differ.length ? `; differ: ${c.differ.slice(0, 6).join('; ')}` : ''}`);
  const webMap = new Map(parseShortcuts(web).map((e) => [e.key, e]));
  const realMap = new Map(parseShortcuts(real).map((e) => [e.key, e]));
  for (const key of entries) {
    check(`${name}: ${key} is ${describe(realMap.get(key))} in both`, describe(webMap.get(key)) === describe(realMap.get(key)),
      `web ${describe(webMap.get(key))}`);
  }
  if (c.onlyReal.length || c.onlyWeb.length) {
    note(`${name}: actions only in the real app's file (${c.onlyReal.length}): ${c.onlyReal.join(', ')}; only on the web (${c.onlyWeb.length}): ${c.onlyWeb.join(', ')}`);
  }
}

const browser = await chromium.launch({
  channel: 'chrome',
  headless: process.env.HEADED !== '1',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

function loadScore(path) {
  const out = {};
  for (const [file, data] of Object.entries(unzipSync(readFileSync(path)))) {
    if (file.endsWith('.mscx')) {
      out[file.includes('/') ? file : 'score.mscx'] = strFromU8(data).replace(/<eid>[^<]*<\/eid>/g, '<eid/>').replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>');
    } else if (file === 'META-INF/container.xml') {
      out[file] = strFromU8(data).replace(/full-path="[^"/]*\.mscx"/, 'full-path="score.mscx"');
    } else if (!file.startsWith('Thumbnails/')) {
      out[file] = Buffer.from(data).toString('base64');
    }
  }
  return out;
}
function compareScores(realPath, webPath) {
  const real = loadScore(realPath);
  const web = loadScore(webPath);
  const differ = [];
  for (const file of new Set([...Object.keys(real), ...Object.keys(web)])) {
    if (real[file] === web[file]) continue;
    if (!real[file] || !web[file]) {
      differ.push(`${file}: only ${real[file] ? 'in the real app' : 'on the web'}`);
      continue;
    }
    const a = real[file].split(/\r?\n/);
    const b = web[file].split(/\r?\n/);
    const lines = [];
    for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) lines.push(`${i + 1}: ${a[i]?.trim()} | ${b[i]?.trim()}`);
    differ.push(`${file}: ${lines.length} lines differ (${lines.slice(0, 4).join('; ')})`);
  }
  return differ;
}

// Stand-ins for the browser's pickers: the open picker gives the file named in window.__pickText, the save picker keeps
// what is written in window.__saved; both keep the options they were asked with in window.__pickerCalls
function pickerScript({ pickName, pickText, noSavePicker }) {
  window.__pickerCalls = [];
  window.__saved = null;
  if (noSavePicker) {
    // a score saved with Ctrl+S is then downloaded
    delete window.showSaveFilePicker;
    window.showSaveFilePicker = undefined;
    return;
  }
  window.showOpenFilePicker = async (options) => {
    window.__pickerCalls.push({ kind: 'open', options });
    if (pickText === null) throw new DOMException('cancelled', 'AbortError');
    const file = new File([pickText], pickName, { type: 'text/xml' });
    return [{ kind: 'file', name: pickName, getFile: async () => file }];
  };
  window.showSaveFilePicker = async (options) => {
    window.__pickerCalls.push({ kind: 'save', options });
    const name = 'picked-shortcuts.xml';
    return {
      kind: 'file', name,
      createWritable: async () => {
        const parts = [];
        return {
          write: async (data) => { parts.push(new Uint8Array(data instanceof ArrayBuffer ? data : data.buffer ? data : new TextEncoder().encode(data))); },
          close: async () => {
            const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
            let at = 0;
            for (const p of parts) { all.set(p, at); at += p.length; }
            window.__saved = { name, text: new TextDecoder().decode(all) };
          },
        };
      },
    };
  };
}

async function open(name, { shortcuts = null, score = WIZARD, pickName = 'defined.xml', pickText = null, noSavePicker = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, locale: 'en-US', acceptDownloads: true });
  await context.addInitScript(({ key, xml }) => {
    try {
      if (xml && !sessionStorage.getItem('shortcuts-once')) {
        localStorage.setItem(key, xml);
        sessionStorage.setItem('shortcuts-once', '1');
      }
    } catch (e) {
      // no storage
    }
  }, { key: SC_KEY, xml: shortcuts });
  await context.addInitScript(pickerScript, { pickName, pickText, noSavePicker });
  const page = await context.newPage();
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
      if (score) {
        await page.locator('#file').setInputFiles(score);
        await page.waitForFunction((n) => document.querySelector('#status').textContent === n, basename(score), { timeout: 60_000 });
        await page.waitForTimeout(3000);
      }
    },
    shotPath: (shot) => join(outDir, `${name}-${shot}.png`),
    shot(shot) { return page.screenshot({ path: this.shotPath(shot), scale: 'css' }); },
    async click([x, y], wait = 600) {
      await page.mouse.click(x, y);
      await page.waitForTimeout(wait);
    },
    async keys(list, wait = 300) {
      for (const k of list) {
        await page.keyboard.press(k);
        await page.waitForTimeout(wait);
      }
    },
    async openPage() {
      await this.click(POS.edit, 800);
      await this.click(POS.preferences, 3000);
      await this.click(POS.page, 1500);
    },
    async search(text) {
      await this.click(POS.search, 500);
      await page.keyboard.type(text, { delay: 40 });
      await page.waitForTimeout(1200);
    },
    async save(file) {
      // Ctrl+S on a score opened from a file input saves through a download (no save picker for a score with no handle)
      const dl = page.waitForEvent('download', { timeout: 20_000 }).catch(() => null);
      await page.keyboard.press('Control+s');
      const d = await dl;
      if (!d) return null;
      const path = join(outDir, file);
      copyFileSync(await d.path(), path);
      return path;
    },
    kept: (key = SC_KEY) => page.evaluate((k) => localStorage.getItem(k), key),
    close: () => context.close(),
  };
  await t.load();
  return t;
}

const finish = async (t, name) => {
  writeFileSync(join(outDir, `${name}-console.log`), t.log.join('\n'));
  check(`${name}: no error in the page`, !t.errors.length, t.errors.join(' | '));
  await t.close();
};
// How many pixels differ between two screenshots in a box (decoded by the browser)
let decoder = null;
async function boxDiff(fileA, fileB, [x, y, w, h]) {
  if (!decoder) decoder = await (await browser.newContext()).newPage();
  return decoder.evaluate(async ({ a, b, box }) => {
    const read = async (b64) => {
      const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      const g = c.getContext('2d');
      g.drawImage(bmp, 0, 0);
      return g.getImageData(box[0], box[1], box[2], box[3]).data;
    };
    const pa = await read(a);
    const pb = await read(b);
    let n = 0;
    for (let k = 0; k < pa.length; k += 4) {
      if (Math.abs(pa[k] - pb[k]) + Math.abs(pa[k + 1] - pb[k + 1]) + Math.abs(pa[k + 2] - pb[k + 2]) > 30) n++;
    }
    return n;
  }, { a: readFileSync(fileA).toString('base64'), b: readFileSync(fileB).toString('base64'), box: [x, y, w, h] });
}
// The shortcut column of the first row (the one searched for)
const SHORTCUT_BOX = pos('SHORTCUT_BOX', '1040,340,160,28');

if (EXPLORE) {
  const t = await open('explore');
  await t.openPage();
  await t.shot('page');
  await finish(t, 'explore');
  await browser.close();
  process.exit(0);
}

const defined = existsSync(DEFINED) ? readFileSync(DEFINED, 'utf8') : null;

for (const name of cases) {
  if (name === 'page') {
    const t = await open(name);
    await t.openPage();
    await t.shot('page');
    await t.page.mouse.move(900, 520);
    for (let i = 0; i < 30; i++) await t.page.mouse.wheel(0, 400);
    await t.page.waitForTimeout(1200);
    await t.shot('page-end');
    await t.click(POS.cancel, 1500);
    check('page: Cancel keeps no shortcuts file (the real app writes none either)', (await t.kept()) === null);
    if (realDir) check('page: the real app left none either', realFile('page') === null);
    await finish(t, name);
  } else if (name === 'ok') {
    const t = await open(name);
    await t.openPage();
    await t.click(POS.ok, 2500);
    const web = await t.kept();
    writeFileSync(join(outDir, 'ok-shortcuts.xml'), web ?? '');
    sameData(web, realFile('ok'), 'ok', 'OK with nothing changed keeps the file the real app writes');
    await finish(t, name);
  } else if (name === 'define') {
    const t = await open(name);
    await t.openPage();
    await t.search('accidental: flat');
    await t.shot('searched');
    await t.click(POS.row, 800);
    await t.click(POS.define, 1500);
    await t.shot('dialog');
    await t.keys(['Control+Alt+k'], 800);
    await t.shot('typed');
    const before = await t.kept();
    await t.click(POS.dialogSave, 1000);
    await t.shot('defined');
    check('define: nothing is kept before OK', (await t.kept()) === before);
    await t.click(POS.ok, 2500);
    const web = await t.kept();
    writeFileSync(join(outDir, 'define-shortcuts.xml'), web ?? '');
    sameData(web, realFile('define'), 'define', 'Ctrl+Alt+K defined for Add accidental: flat, OK', { entries: ['flat-post'] });
    // the next visit: the app reads the kept file at start
    await t.load();
    await t.openPage();
    await t.search('accidental: flat');
    await t.shot('reloaded');
    await t.click(POS.cancel, 1500);
    check('define: after a reload, the page shows the shortcut defined before (the shortcut column changed from the first visit\'s)',
      await boxDiff(t.shotPath('searched'), t.shotPath('reloaded'), SHORTCUT_BOX) > 30);
    await finish(t, name);
  } else if (name === 'conflict') {
    const t = await open(name);
    await t.openPage();
    await t.search('accidental: flat');
    await t.click(POS.row, 800);
    await t.click(POS.define, 1500);
    await t.keys(['Shift+v'], 800);
    await t.shot('typed');
    await t.click(POS.dialogSave, 1500);
    await t.shot('question'); // "Reassign shortcut": This shortcut is already assigned to: Add articulation: accent
    await t.click(pos('REASSIGN_OK', '840,602'), 1000);
    await t.shot('saved');
    await t.click(POS.ok, 2500);
    const web = await t.kept();
    writeFileSync(join(outDir, 'conflict-shortcuts.xml'), web ?? '');
    sameData(web, realFile('conflict'), 'conflict', 'Shift+V (accent\'s) defined for flat, Save, OK',
      { entries: ['flat-post', 'add-sforzato'] });
    await finish(t, name);
  } else if (name === 'clear') {
    const t = await open(name);
    await t.openPage();
    await t.search('articulation: accent');
    await t.click(POS.row, 800);
    await t.click(POS.clear, 800);
    await t.shot('cleared');
    await t.click(POS.ok, 2500);
    const web = await t.kept();
    writeFileSync(join(outDir, 'clear-shortcuts.xml'), web ?? '');
    sameData(web, realFile('clear'), 'clear', 'Add articulation: accent cleared, OK', { entries: ['add-sforzato'] });
    await finish(t, name);
  } else if (name === 'reset') {
    const t = await open(name, { shortcuts: defined });
    await t.openPage();
    await t.search('accidental: flat');
    await t.shot('searched');
    await t.click(POS.row, 800);
    await t.click(POS.resetDefault, 800);
    await t.shot('reset');
    await t.click(POS.ok, 2500);
    const web = await t.kept();
    writeFileSync(join(outDir, 'reset-shortcuts.xml'), web ?? '');
    sameData(web, realFile('reset'), 'reset', 'Add accidental: flat reset to default, OK', { entries: ['flat-post'] });
    await finish(t, name);
  } else if (name === 'export') {
    const t = await open(name, { shortcuts: defined });
    await t.openPage();
    await t.click(POS.export, 2500);
    const calls = await t.page.evaluate(() => window.__pickerCalls);
    const saved = await t.page.evaluate(() => window.__saved);
    writeFileSync(join(outDir, 'export-picker.json'), JSON.stringify(calls, null, 2));
    writeFileSync(join(outDir, 'export-exported.xml'), saved?.text ?? '');
    const asked = calls.find((c) => c.kind === 'save')?.options;
    check('export: the save picker is asked with the app\'s filter and no name, as the real app\'s dialog',
      asked && !asked.suggestedName && asked.excludeAcceptAllOption === true && JSON.stringify(asked.types)
        === JSON.stringify([{ description: 'MuseScore Studio shortcuts file', accept: { 'application/octet-stream': ['.xml'] } }]),
      JSON.stringify(asked));
    const real = realFile('export', 'exported.xml');
    if (real !== null && saved) {
      // the entries of the actions the web doesn't have (multiwindows-dev-show-info, in the app's default file) left out
      const webKeys = new Set(parseShortcuts(saved.text).map((e) => e.key));
      const realCommon = real.replace(/ {2}<SC>\n {4}<key>([^<]*)<\/key>[\s\S]*?<\/SC>\n/g, (block, key) => (webKeys.has(key) ? block : ''));
      check('export: the bytes written are the real app\'s exported file, byte for byte, but for the entries of actions the web doesn\'t have',
        saved.text === realCommon, `web ${saved.text.length} bytes, real ${real.length} (${realCommon.length} without those)`);
      sameData(saved.text, real, 'export', 'the exported file');
    } else {
      check('export: the exported file and the real app\'s (shortcuts-real.ps1 export)', false, `${Boolean(saved)} ${real !== null}`);
    }
    check('export: Export keeps no other shortcuts file (the user\'s stays as it was)', (await t.kept()) === defined);
    await t.click(POS.cancel, 1500);
    await finish(t, name);
  } else if (name === 'import') {
    const t = await open(name, { pickText: defined });
    await t.openPage();
    await t.search('accidental: flat');
    await t.shot('before');
    await t.click(POS.import, 2500);
    const calls = await t.page.evaluate(() => window.__pickerCalls);
    writeFileSync(join(outDir, 'import-picker.json'), JSON.stringify(calls, null, 2));
    const asked = calls.find((c) => c.kind === 'open')?.options;
    check('import: the open picker is asked with the app\'s filter', asked && JSON.stringify(asked.types)
      === JSON.stringify([{ description: 'MuseScore Studio shortcuts file', accept: { 'application/octet-stream': ['.xml'] } }]),
    JSON.stringify(asked));
    await t.shot('imported');
    const web = await t.kept();
    writeFileSync(join(outDir, 'import-shortcuts.xml'), web ?? '');
    check('import: the picked file becomes the user\'s shortcuts file at once, byte for byte', web === defined,
      `${web?.length} bytes, defined.xml ${defined?.length}`);
    const real = realFile('import');
    if (realDir) check('import: as in the real app (its file after Import is defined.xml, byte for byte)', real === defined);
    check('import: the list shows the imported shortcut at once (the shortcut column changed)',
      await boxDiff(t.shotPath('before'), t.shotPath('imported'), SHORTCUT_BOX) > 30);
    await t.click(POS.cancel, 1500);
    check('import: Cancel leaves the imported file, as in the real app', (await t.kept()) === defined);
    await finish(t, name);
  } else if (name === 'resetprefs') {
    const t = await open(name, { shortcuts: defined });
    await t.openPage();
    await t.click(POS.resetPrefs, 1500);
    await t.shot('question');
    await t.click(POS.resetYes, 2500);
    await t.shot('after-reset');
    await t.page.waitForTimeout(1000);
    const web = await t.kept();
    check('resetprefs: Reset preferences removes the shortcuts file, and it is no longer kept', web === null, String(web).slice(0, 80));
    if (realDir) check('resetprefs: as in the real app (no file left)', realFile('resetprefs') === null);
    await t.click(POS.cancel, 1500);
    await finish(t, name);
  } else if (name === 'effect') {
    const t = await open(name, { shortcuts: defined, noSavePicker: true });
    await t.click(POS.rest, 300);
    await t.keys(['5', 'c', 'd', 'e', 'Escape'], 300);
    await t.keys(['Control+Alt+k'], 500);
    await t.shot('notes');
    const web = await t.save('effect.mscz');
    const realScore = realDir && join(realDir, 'effect', 'real-wizard.mscz');
    if (realScore && existsSync(realScore) && web) {
      const differ = compareScores(realScore, web);
      check('effect: Ctrl+Alt+K, defined for Add accidental: flat in the kept file, flattens the note: the score is the real app\'s with the same keys, file by file',
        !differ.length, differ.join(' / '));
    } else {
      check('effect: the real app\'s score (shortcuts-real.ps1 effect) and the web\'s', false, `${realScore} ${web}`);
    }
    await finish(t, name);
  }
}

await browser.close();
const failed = results.filter((r) => !r.ok);
writeFileSync(join(outDir, 'results.json'), JSON.stringify({ results, notes }, null, 2));
console.log(`\n${results.length - failed.length} of ${results.length} passed`);
process.exit(failed.length ? 1 : 0);
