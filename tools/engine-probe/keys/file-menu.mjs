// Checks File > New, Open recent, Close, Project properties, Parts… and Quit in the WebAssembly
// version, in real Chrome (item 2b). As in check-save.mjs, the browser's pickers are replaced with ones
// that return real file handles from the browser's private file system; everything after them is real,
// including the handles kept in IndexedDB and read again after a reload. A profile on disk keeps
// IndexedDB and localStorage between the "visits" (pages) of one run.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/file-menu.mjs <outDir>
import { chromium } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { appendFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/file-menu');
mkdirSync(outDir, { recursive: true });
const BASE = resolve('tests/fixtures/note-input/base.mscz');
const RICH = resolve('tests/fixtures/rich-fixture.mscz');
const profile = join(outDir, 'profile');
rmSync(profile, { recursive: true, force: true });

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const context = await chromium.launchPersistentContext(profile, {
  channel: 'chrome',
  headless: true,
  viewport: { width: 1600, height: 1000 },
  acceptDownloads: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

await context.addInitScript(() => {
  window.__pickers = [];
  window.__cancelNextSave = false;
  const fileHandle = async (name) => (await navigator.storage.getDirectory()).getFileHandle(name, { create: true });
  window.__readFile = async (name) => [...new Uint8Array(await (await (await fileHandle(name)).getFile()).arrayBuffer())];
  window.__writeFile = async (name, bytes) => {
    const writable = await (await fileHandle(name)).createWritable();
    await writable.write(new Uint8Array(bytes));
    await writable.close();
  };
  window.__removeFile = async (name) => (await navigator.storage.getDirectory()).removeEntry(name);
  window.showSaveFilePicker = async (options) => {
    window.__pickers.push(options.suggestedName);
    if (window.__cancelNextSave) {
      window.__cancelNextSave = false;
      throw new DOMException('cancelled', 'AbortError');
    }
    return fileHandle(window.__nextSave ?? `picked-${window.__pickers.length}-${options.suggestedName}`);
  };
  window.showOpenFilePicker = async () => [await fileHandle(window.__nextOpen)];
});

const MENU_Y = 55;
const FILE_X = 18;
// The File menu's items, from the top (menu-file.png); Export… (item 2c) is at 316, Print… (item 2d) at 414
const ITEM = { new: 90, open: 122, recent: 154, close: 186, save: 219, saveAs: 251, saveOther: 283, export: 316, properties: 348, parts: 380, print: 414, quit: 447 };
const SUB_X = 360; // Open recent's submenu (menu-recent.png): files 32 px apart, then a separator and "Clear list"
// "Do you want to save changes…?" (close-question.png)
const QUESTION = { save: [708, 597], dontSave: [852, 597], cancel: [996, 597] }; // the Windows order since item 5f

function attachLog(page, name) {
  const logFile = join(outDir, `${name}.console.log`);
  writeFileSync(logFile, '');
  page.on('console', (m) => appendFileSync(logFile, `[${m.type()}] ${m.text()}\n`));
  page.on('pageerror', (e) => appendFileSync(logFile, `[pageerror] ${e.message}\n`));
  page.logFile = logFile;
}

async function ready(page) {
  await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
  await page.waitForTimeout(1500);
}

async function newPage(name) {
  const page = await context.newPage();
  attachLog(page, name);
  await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
  await ready(page);
  return page;
}

async function openWithPicker(page, name, path) {
  await page.evaluate(([n, bytes]) => window.__writeFile(n, bytes), [name, [...readFileSync(path)]]);
  await page.evaluate((n) => { window.__nextOpen = n; }, name);
  await page.locator('#open').click();
  await page.waitForTimeout(4000);
}

const shot = (page, name) => page.screenshot({ path: join(outDir, `${name}.png`) });
const hasProject = (page) => page.evaluate(() => window.muapi.Module._hasOpenProject());
const unsaved = (page) => page.evaluate(() => window.muapi.Module._hasUnsavedChanges());
const status = (page) => page.locator('#status').textContent();
const logged = (page, text) => readFileSync(page.logFile, 'utf8').includes(text);
// The app's recent_files.json as kept in the browser, raw and compacted (the app writes it indented)
const keptRecentRaw = (page) => page.evaluate(() => localStorage.getItem('kept-file:/files/data/recent_files.json'));
const keptRecent = async (page) => {
  const raw = await keptRecentRaw(page);
  try {
    return raw === null ? null : JSON.stringify(JSON.parse(raw));
  } catch {
    return raw;
  }
};

async function openFileMenu(page, shotName) {
  await page.mouse.click(FILE_X, MENU_Y);
  await page.waitForTimeout(800);
  if (shotName) await shot(page, shotName);
}

async function fileItem(page, y, shotName) {
  await openFileMenu(page, shotName);
  await page.mouse.click(70, y);
  await page.waitForTimeout(2000);
}

async function escape(page, times = 1) {
  for (let i = 0; i < times; ++i) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }
}

async function hoverRecent(page, shotName) {
  await openFileMenu(page);
  await page.mouse.move(80, ITEM.recent, { steps: 5 });
  await page.waitForTimeout(1200);
  if (shotName) await shot(page, shotName);
}

// index: 0 for the first file; "clear" for the last item
async function clickRecent(page, index, count = 1) {
  await hoverRecent(page);
  await page.mouse.move(SUB_X, ITEM.recent, { steps: 5 });
  const y = index === 'clear' ? ITEM.recent + count * 32 + 1 : ITEM.recent + index * 32;
  await page.mouse.move(SUB_X, y, { steps: 3 });
  await page.waitForTimeout(300);
  await page.mouse.click(SUB_X, y);
  await page.waitForTimeout(4000);
}

async function typeKeys(page, ...keys) {
  for (const key of keys) {
    await page.keyboard.press(key);
    await page.waitForTimeout(300);
  }
}

function pitchesOf(bytes) {
  const files = unzipSync(new Uint8Array(bytes));
  const mscx = strFromU8(files[Object.keys(files).find((f) => f.endsWith('.mscx'))]);
  return [...mscx.matchAll(/<pitch>(\d+)<\/pitch>/g)].map((m) => m[1]).join(' ');
}

const NOTES = ['Control+Home', 'n', '5', 'c', 'd', 'Escape'];

// 1. The menu, Project properties, Parts…, Close and Open recent in one visit
let page = await newPage('visit1');
await openFileMenu(page, 'menu-file-empty');
await escape(page);
await openWithPicker(page, 'song.mscz', BASE);
check('a score opens', (await hasProject(page)) === 1, await status(page));
await openFileMenu(page, 'menu-file');
await escape(page);
await hoverRecent(page, 'menu-recent');
await escape(page, 2);
const kept = await keptRecent(page);
writeFileSync(join(outDir, 'recent_files.json'), (await keptRecentRaw(page)) ?? '');
check('the app keeps recent_files.json in the browser', Boolean(kept && /^\["\/mu\/files\/[^/]+\/song\.mscz"\]$/.test(kept)), kept);

await fileItem(page, ITEM.properties);
await shot(page, 'project-properties');
check('File > Project properties opens its dialog', logged(page, 'project-properties'));
await escape(page);
await page.waitForTimeout(800);
await fileItem(page, ITEM.parts);
await shot(page, 'parts');
check('File > Parts… opens its dialog', logged(page, 'try call action: parts'));
await escape(page);
await page.waitForTimeout(800);

await fileItem(page, ITEM.close);
check('File > Close closes a score with no changes at once', (await hasProject(page)) === 0, await status(page));
check('and the page is back to its start', (await status(page)).startsWith('Ready'), await status(page));
await openFileMenu(page, 'menu-file-closed');
await escape(page);

await clickRecent(page, 0);
check('Open recent opens the file again in the same visit', (await hasProject(page)) === 1 && (await status(page)) === 'song.mscz', await status(page));

// 2. Close with changes: the question, and each of its three answers
await typeKeys(page, ...NOTES);
await fileItem(page, ITEM.close);
await shot(page, 'close-question');
check('Close with changes asks first', (await hasProject(page)) === 1);
await page.mouse.click(...QUESTION.cancel);
await page.waitForTimeout(1500);
check('Cancel keeps the score open and unsaved', (await hasProject(page)) === 1 && (await unsaved(page)) === 1);

await fileItem(page, ITEM.close);
await page.mouse.click(...QUESTION.save);
await page.waitForTimeout(3000);
const savedOnClose = pitchesOf(await page.evaluate(() => window.__readFile('song.mscz')));
check('Save writes the opened file, with no picker', savedOnClose === '72 74' && (await page.evaluate(() => window.__pickers.length)) === 0, savedOnClose);
check('and then closes the score', (await hasProject(page)) === 0, await status(page));

await clickRecent(page, 0);
await typeKeys(page, 'Control+Home', 'n', 'e', 'Escape');
await fileItem(page, ITEM.close);
await page.mouse.click(...QUESTION.dontSave);
await page.waitForTimeout(2000);
check("Don't save closes the score", (await hasProject(page)) === 0);
const afterDontSave = pitchesOf(await page.evaluate(() => window.__readFile('song.mscz')));
check('and leaves the file as it was', afterDontSave === '72 74', afterDontSave);

// 3. An import saved to a new place goes into the list too, at the top
await openWithPicker(page, 'other.mscz', RICH);
await page.evaluate(() => { window.__nextSave = 'other-saved.mscz'; });
await fileItem(page, ITEM.saveAs);
await page.waitForTimeout(1500);
const keptAfterSaveAs = await keptRecent(page);
check('Save as puts the new file at the top of the list, under the name picked in the browser', /^\["\/interactive\/save\/[^/]+\/other-saved\.mscz","\/mu\/files\/[^/]+\/other\.mscz","\/mu\/files\/[^/]+\/song\.mscz"\]$/.test(keptAfterSaveAs ?? ''), keptAfterSaveAs);
await hoverRecent(page, 'menu-recent-three');
await escape(page, 2);
await page.close();

// 4. The next visit: the list and the files are still there
page = await newPage('visit2');
await hoverRecent(page, 'menu-recent-after-reload');
await escape(page, 2);
await clickRecent(page, 2);
check('after a reload, Open recent reads the kept file and opens it', (await hasProject(page)) === 1 && (await status(page)) === 'song.mscz', await status(page));
check('with the notes saved on Close', logged(page, 'song.mscz'));
const keptAfterReopen = await keptRecent(page);
check('the file reopened moves to the top', /^\["\/mu\/files\/[^/]+\/song\.mscz"/.test(keptAfterReopen ?? ''), keptAfterReopen);

// 5. With a score open, a recent file opens in a new tab, which opens it by itself
// The log is attached as the tab appears, so that it has the tab's start
const nextTab = (name) => context.waitForEvent('page', { timeout: 15_000 }).then((t) => {
  attachLog(t, name);
  return t;
}).catch(() => null);
let tabPromise = nextTab('tab-recent');
await clickRecent(page, 1, 3);
let tab = await tabPromise;
check('a recent file while a score is open opens a new tab', Boolean(tab), await status(page));
if (tab) {
  await ready(tab);
  await tab.waitForTimeout(5000);
  check('and the new tab opens that file', (await hasProject(tab)) === 1 && (await status(tab)) === 'other-saved.mscz', await status(tab));
  check('with its address back to the plain page', !tab.url().includes('?'), tab.url());
  await shot(tab, 'tab-recent');
  // Quit in a tab the page opened: the tab closes
  const closed = tab.waitForEvent('close', { timeout: 10_000 }).then(() => true).catch(() => false);
  await fileItem(tab, ITEM.quit).catch(() => {}); // the tab may be gone before the wait ends
  check('Quit with no changes closes a tab the page opened', await closed);
}

// 6. File > New with a score open: a new tab with the New score dialog
tabPromise = nextTab('tab-new');
await fileItem(page, ITEM.new);
tab = await tabPromise;
check('File > New while a score is open opens a new tab', Boolean(tab), await status(page));
if (tab) {
  await ready(tab);
  await tab.waitForTimeout(5000);
  await shot(tab, 'tab-new');
  check('and the new tab starts with File > New', logged(tab, 'try call action: file-new') && (await hasProject(tab)) === 0);
  await tab.close();
}

// 7. Quit with changes asks first; Don't save then closes the score
await typeKeys(page, ...NOTES);
await fileItem(page, ITEM.quit);
await shot(page, 'quit-question');
check('Quit with changes asks first', (await hasProject(page)) === 1);
await page.mouse.click(...QUESTION.dontSave);
await page.waitForTimeout(2000);
check("after Don't save, Quit closes the score", (await hasProject(page)) === 0, await status(page));
const quitStatus = await status(page);
check('and the page says what is left to do, or the tab is gone', page.isClosed() || quitStatus.startsWith('Closed'), quitStatus);
if (!page.isClosed()) await page.close();

// 8. Clear list; then File > New with no score: the dialog in the same tab, and a new score
page = await newPage('visit3');
await clickRecent(page, 'clear', 3);
await openFileMenu(page, 'menu-file-cleared');
await escape(page);
check('Clear list empties the kept list', (await keptRecent(page)) === '[]', await keptRecent(page));

await fileItem(page, ITEM.new);
await page.waitForTimeout(2000);
await shot(page, 'new-score');
check('File > New with no score opens the New score dialog', logged(page, 'try call action: file-new'));
await page.mouse.dblclick(552, 416); // Flute
await page.waitForTimeout(800);
await page.mouse.click(1229, 808); // Done
await page.waitForTimeout(5000);
await shot(page, 'new-score-done');
check('Done makes a new score', (await hasProject(page)) === 1, await status(page));
check('and the page shows its title', (await status(page)) === 'Untitled score', await status(page));
await page.keyboard.press('Control+s');
await page.waitForTimeout(2500);
const newAsked = await page.evaluate(() => window.__pickers);
check('its first save asks where, with the title as the name', newAsked.at(-1) === 'Untitled score.mscz', JSON.stringify(newAsked));
check('and the saved score goes into Open recent', /^\["\/interactive\/save\/[^/]+\/picked-\d+-Untitled score\.mscz"\]$/.test((await keptRecent(page)) ?? ''), await keptRecent(page));
await page.close();

page = await newPage('visit4');
const handlesLeft = await page.evaluate(() => new Promise((done) => {
  const req = indexedDB.open('kept-scores');
  req.onsuccess = () => {
    const tx = req.result.transaction('handles', 'readonly').objectStore('handles').count();
    tx.onsuccess = () => done(tx.result);
  };
  req.onerror = () => done(-1);
}));
check('and the next visit keeps only the handle of the file saved after it', handlesLeft === 1, String(handlesLeft));
await page.close();

writeFileSync(join(outDir, 'report.json'), JSON.stringify(results, null, 2));
await context.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} of ${results.length} passed`);
process.exit(failed.length ? 1 : 0);
