// Checks the save paths and the menus of the WebAssembly version in real Chrome.
// The browser's own pickers can't be driven by a script, so they are replaced with ones that return
// real file handles from the browser's private file system. Everything after the picker is real.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/check-save.mjs <outDir>
import { chromium } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const outDir = process.argv[2];
mkdirSync(outDir, { recursive: true });
const BASE = resolve('tests/fixtures/note-input/base.mscz');
const MUSICXML = resolve('tests/fixtures/note-input/base.musicxml');
// Saved by 2.0.2. Comes from MuseScore's test data; pass another path as the second argument.
const OLD_SCORE = process.argv[3] ?? '.cache/phase0/cmp/scores/All_Dudes.mscz';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8091' });

await context.addInitScript(() => {
  window.__pickers = [];
  window.__cancelNextSave = false;
  const fileHandle = async (name) => (await navigator.storage.getDirectory()).getFileHandle(name, { create: true });
  window.__readFile = async (name) => {
    const file = await (await fileHandle(name)).getFile();
    return [...new Uint8Array(await file.arrayBuffer())];
  };
  window.__writeFile = async (name, bytes) => {
    const writable = await (await fileHandle(name)).createWritable();
    await writable.write(new Uint8Array(bytes));
    await writable.close();
  };
  window.__fileExists = async (name) => (await fileHandle(name)).getFile().then((f) => f.size > 0);
  window.showSaveFilePicker = async (options) => {
    window.__pickers.push(options.suggestedName);
    if (window.__cancelNextSave) {
      window.__cancelNextSave = false;
      throw new DOMException('cancelled', 'AbortError');
    }
    return fileHandle(`picked-${window.__pickers.length}-${options.suggestedName}`);
  };
  window.showOpenFilePicker = async () => [await fileHandle(window.__nextOpen)];
});

async function newPage(name) {
  const page = await context.newPage();
  const logFile = join(outDir, `${name}.console.log`);
  writeFileSync(logFile, '');
  page.on('console', (m) => appendFileSync(logFile, `[${m.type()}] ${m.text()}\n`));
  page.on('pageerror', (e) => appendFileSync(logFile, `[pageerror] ${e.message}\n`));
  await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
  await page.locator('#open:not([disabled])').waitFor({ timeout: 120_000 });
  await page.waitForTimeout(1000);
  page.logFile = logFile;
  return page;
}

async function openWithPicker(page, name, path) {
  await page.evaluate(([n, bytes]) => window.__writeFile(n, bytes), [name, [...readFileSync(path)]]);
  await page.evaluate((n) => {
    window.__nextOpen = n;
  }, name);
  await page.locator('#open').click();
  await page.waitForTimeout(4000);
}

async function typeKeys(page, ...keys) {
  for (const key of keys) {
    await page.keyboard.press(key);
    await page.waitForTimeout(300);
  }
}

const unsaved = (page) => page.evaluate(() => window.muapi.Module._hasUnsavedChanges());
const pickers = (page) => page.evaluate(() => window.__pickers);
const status = (page) => page.locator('#status').textContent();
const logged = (page, text) => readFileSync(page.logFile, 'utf8').includes(text);

function pitchesOf(bytes) {
  const files = unzipSync(new Uint8Array(bytes));
  const mscx = strFromU8(files[Object.keys(files).find((f) => f.endsWith('.mscx'))]);
  return [...mscx.matchAll(/<pitch>(\d+)<\/pitch>/g)].map((m) => m[1]).join(' ');
}

const NOTES = ['Control+Home', 'n', '5', 'c', 'd', 'Escape'];
const MENU_Y = 55;
const MENU_X = { File: 18, Edit: 55, View: 97, Add: 139, Format: 188, Tools: 240 };

// Saving over the opened file, with no picker.
{
  const page = await newPage('in-place');
  await openWithPicker(page, 'inplace.mscz', BASE);
  check('open picker shows the file name', (await status(page)) === 'inplace.mscz', await status(page));
  check('no unsaved changes after opening', (await unsaved(page)) === 0);
  await typeKeys(page, ...NOTES);
  check('unsaved changes after typing', (await unsaved(page)) === 1);
  // Read after the event has finished, because the app may stop it from bubbling.
  const defaultPrevented = page.evaluate(() => new Promise((done) => {
    window.addEventListener('keydown', (e) => {
      if (e.key.toLowerCase() === 's') setTimeout(() => done(e.defaultPrevented));
    }, true);
  }));
  await page.keyboard.press('Control+s');
  check('Ctrl+S does not reach the browser', await defaultPrevented);
  await page.waitForTimeout(1500);
  check('Ctrl+S asks for no location', (await pickers(page)).length === 0, JSON.stringify(await pickers(page)));
  check('Ctrl+S clears the unsaved mark', (await unsaved(page)) === 0);
  const inPlace = pitchesOf(await page.evaluate(() => window.__readFile('inplace.mscz')));
  check('Ctrl+S writes the notes into the opened file', inPlace === '72 74', inPlace);
  await page.screenshot({ path: join(outDir, 'in-place.png') });
  await page.close();
}

// Save as, Save a copy and Save selection, from the menus.
{
  const page = await newPage('menus');
  await openWithPicker(page, 'menu.mscz', BASE);
  await page.screenshot({ path: join(outDir, 'menu-closed.png') });
  for (const [name, x] of Object.entries(MENU_X)) {
    await page.mouse.click(x, MENU_Y);
    await page.waitForTimeout(600);
    await page.screenshot({ path: join(outDir, `menu-${name}.png`) });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }
  await page.close();
}

// An import has no .mscz to go back to, so its first save asks where to put it.
{
  const page = await newPage('import');
  await openWithPicker(page, 'imported.musicxml', MUSICXML);
  check('MusicXML opens', logged(page, 'imported.musicxml') && !logged(page, 'pageerror'), await status(page));
  await page.screenshot({ path: join(outDir, 'import.png') });
  await typeKeys(page, ...NOTES);
  await page.keyboard.press('Control+s');
  await page.waitForTimeout(2000);
  const asked = await pickers(page);
  check('first save of an import asks for a location', asked.length === 1, JSON.stringify(asked));
  check('and suggests the name with .mscz', asked[0] === 'imported.mscz', asked[0]);
  await typeKeys(page, 'n', 'e', 'Escape');
  await page.keyboard.press('Control+s');
  await page.waitForTimeout(2000);
  check('second save goes to the same place', (await pickers(page)).length === 1, JSON.stringify(await pickers(page)));
  const saved = pitchesOf(await page.evaluate(() => window.__readFile('picked-1-imported.mscz')));
  // `n` starts on the selected note, so the E replaces the D.
  check('second save has the new note', saved === '72 76', saved);
  await page.close();
}

// Cancelling the picker keeps the score marked as unsaved.
{
  const page = await newPage('cancel');
  await openWithPicker(page, 'imported2.musicxml', MUSICXML);
  await typeKeys(page, ...NOTES);
  await page.evaluate(() => {
    window.__cancelNextSave = true;
  });
  await page.keyboard.press('Control+s');
  await page.waitForTimeout(2000);
  check('cancelling leaves the unsaved mark', (await unsaved(page)) === 1, await status(page));
  await page.keyboard.press('Control+s');
  await page.waitForTimeout(2000);
  check('saving again asks again', (await pickers(page)).length === 2, JSON.stringify(await pickers(page)));
  check('and clears the mark', (await unsaved(page)) === 0);
  await page.close();
}

// A pre-4.0 score must not be overwritten silently: the real app treats it as an import.
{
  const page = await newPage('old-score');
  await openWithPicker(page, 'old.mscz', OLD_SCORE);
  const original = await page.evaluate(() => window.__readFile('old.mscz'));
  await page.keyboard.press('Control+s');
  await page.waitForTimeout(3000);
  const after = await page.evaluate(() => window.__readFile('old.mscz'));
  check('saving a pre-4.0 score asks for a location', (await pickers(page)).length === 1, JSON.stringify(await pickers(page)));
  check('and leaves the original file alone', original.length === after.length && original.every((b, i) => b === after[i]));
  await page.close();
}

// Clicking the items, not just looking at them.
{
  const page = await newPage('menu-clicks');
  const click = async (menu, x, y) => {
    await page.mouse.click(MENU_X[menu], MENU_Y);
    await page.waitForTimeout(600);
    await page.mouse.click(x, y);
    await page.waitForTimeout(1500);
  };
  const saveOther = async (y) => {
    await page.waitForTimeout(1000);
    // Off the menu first: a menu opened with the mouse still where the last item was closed again
    // as soon as the mouse moved (seen after File > Save, since item 2b).
    await page.mouse.move(800, 600);
    await page.waitForTimeout(300);
    await page.mouse.click(MENU_X.File, MENU_Y);
    await page.waitForTimeout(800);
    // Hovering opens the submenu, and a click on the item would close it again.
    // In one jump: on the way, Open recent (since item 2b) would open its own submenu, and passing
    // over it closed the menu.
    await page.mouse.move(72, 283);
    await page.waitForTimeout(1000);
    await page.screenshot({ path: join(outDir, 'menu-save-other.png') });
    // The submenu starts at x 292: since item 2b the File menu is wider (Close shows two shortcuts)
    await page.mouse.move(360, 283, { steps: 5 });
    await page.mouse.move(360, y, { steps: 3 });
    await page.waitForTimeout(300);
    await page.mouse.click(360, y);
    await page.waitForTimeout(1500);
  };
  // Since item 2b the File menu starts with New, Open, Open recent and Close, as on the desktop
  const FILE_OPEN = [60, 122];
  const FILE_SAVE = [55, 219];
  const FILE_SAVE_AS = [70, 251];
  const EDIT_UNDO = [92, 89];

  await page.evaluate(([n, bytes]) => window.__writeFile(n, bytes), ['from-menu.mscz', [...readFileSync(BASE)]]);
  await page.evaluate(() => {
    window.__nextOpen = 'from-menu.mscz';
  });
  await click('File', ...FILE_OPEN);
  await page.waitForTimeout(3000);
  check('File > Open opens the score', (await status(page)) === 'from-menu.mscz' && (await page.evaluate(() => window.muapi.Module._hasOpenProject())) === 1, await status(page));

  await typeKeys(page, ...NOTES);
  await click('Edit', ...EDIT_UNDO);
  await click('File', ...FILE_SAVE);
  const afterUndo = pitchesOf(await page.evaluate(() => window.__readFile('from-menu.mscz')));
  check('Edit > Undo then File > Save writes the opened file', afterUndo === '72', afterUndo);
  check('File > Save asks for no location', (await pickers(page)).length === 0, JSON.stringify(await pickers(page)));

  await saveOther(283);
  const copyAsked = await pickers(page);
  check('Save a copy suggests a copy name', copyAsked.at(-1) === 'from-menu - copy.mscz', JSON.stringify(copyAsked));
  check('Save a copy leaves no unsaved mark', (await unsaved(page)) === 0);

  await typeKeys(page, 'Control+a');
  await saveOther(315);
  const selectionAsked = await pickers(page);
  check('Save selection suggests a selection name', selectionAsked.at(-1) === 'from-menu - selection.mscz', JSON.stringify(selectionAsked));
  await typeKeys(page, 'Escape');

  await click('File', ...FILE_SAVE_AS);
  const asAsked = await pickers(page);
  check('Save as asks for a location', asAsked.at(-1) === 'from-menu.mscz', JSON.stringify(asAsked));
  const count = asAsked.length;
  const originalBefore = await page.evaluate(() => window.__readFile('from-menu.mscz'));
  await typeKeys(page, 'Control+Home', 'n', 'g', 'Escape');
  await page.keyboard.press('Control+s');
  await page.waitForTimeout(1500);
  check('after Save as, Ctrl+S asks nothing', (await pickers(page)).length === count, JSON.stringify(await pickers(page)));
  const asFile = pitchesOf(await page.evaluate((n) => window.__readFile(n), `picked-${count}-from-menu.mscz`));
  check('after Save as, Ctrl+S writes the new file', asFile !== afterUndo && asFile.length > 0, asFile);
  const originalAfter = await page.evaluate(() => window.__readFile('from-menu.mscz'));
  check('and not the old one', originalBefore.length === originalAfter.length && originalBefore.every((b, i) => b === originalAfter[i]));
  await page.close();
}

// Each popup has its own graphics context, and Chrome keeps only 16 per page. Closing one logs
// "Context is lost", so open many and confirm the score still draws and still takes input.
{
  const page = await newPage('stress');
  await openWithPicker(page, 'stress.mscz', BASE);
  const before = await page.screenshot({ clip: { x: 300, y: 180, width: 1300, height: 800 } });
  for (let i = 0; i < 60; i++) {
    await page.mouse.click(Object.values(MENU_X)[i % 6], MENU_Y);
    await page.waitForTimeout(200);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
  }
  await page.mouse.move(800, 900);
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(outDir, 'stress.png') });
  const after = await page.screenshot({ clip: { x: 300, y: 180, width: 1300, height: 800 } });
  check('the score still draws after 60 menus', before.equals(after));
  await typeKeys(page, ...NOTES);
  await page.keyboard.press('Control+s');
  await page.waitForTimeout(1500);
  const stressed = pitchesOf(await page.evaluate(() => window.__readFile('stress.mscz')));
  check('and still takes notes and saves', stressed === '72 74', stressed);
  await page.close();
}

// A second score while one is open. The real app opens a new window; here it is a new tab.
{
  const page = await newPage('second-score');
  await openWithPicker(page, 'first.mscz', BASE);
  await page.screenshot({ path: join(outDir, 'second-before.png') });
  const tabPromise = context.waitForEvent('page', { timeout: 10_000 }).catch(() => null);
  await page.locator('#open').click();
  const tab = await tabPromise;
  await page.waitForTimeout(1000);
  check('a second score opens a new tab', Boolean(tab), await status(page));
  check('and the first tab still says the first score\'s state', (await page.evaluate(() => window.muapi.Module._hasOpenProject())) === 1);
  await page.screenshot({ path: join(outDir, 'second-after.png') });

  const secondTab = tab;
  await secondTab?.locator('#open:not([disabled])').waitFor({ timeout: 120_000 });
  await secondTab?.waitForTimeout(1000);
  if (secondTab) {
    await secondTab.evaluate(([n, bytes]) => window.__writeFile(n, bytes), ['second.mscz', [...readFileSync('tests/fixtures/rich-fixture.mscz')]]);
    await secondTab.evaluate(() => {
      window.__nextOpen = 'second.mscz';
    });
    await secondTab.locator('#open').click();
    await secondTab.waitForTimeout(4000);
    check('the new tab opens the second score', (await status(secondTab)) === 'second.mscz', await status(secondTab));
    await secondTab.screenshot({ path: join(outDir, 'second-tab.png') });
    await secondTab.close();
  }
  await page.close();
}

// Leaving with unsaved work: the browser shows its own warning, as the real app asks before closing.
{
  const page = await newPage('leave');
  await openWithPicker(page, 'leave.mscz', BASE);
  const dialogs = [];
  page.on('dialog', async (dialog) => {
    dialogs.push(dialog.type());
    await dialog.dismiss();
  });
  await typeKeys(page, ...NOTES);
  await page.close({ runBeforeUnload: true });
  await new Promise((done) => setTimeout(done, 1000));
  check('leaving with unsaved work warns', dialogs.includes('beforeunload'), JSON.stringify(dialogs));
  if (!page.isClosed()) await page.close();
}

await browser.close();
writeFileSync(join(outDir, 'report.json'), JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} of ${results.length} passed`);
process.exit(failed.length ? 1 : 0);
