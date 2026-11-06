// File > Export in the WebAssembly version, in real Chrome (item 2c): opens each score, exports it to each
// format through the app's own Export dialog, and keeps what the page wrote. As in check-save.mjs, the
// browser's pickers are replaced with ones that return real handles from the browser's private file
// system (a file for the save picker, a folder for the folder picker); everything after them is real:
// the dialog, the app's writers, the page writing the files. The files are then copied out of the
// browser into <outDir>/<score>/, for compare-exports.mjs.
// Also checks: the File menu item, the dialog, cancelling the picker (the dialog stays open), several
// files into a folder with the desktop's names, the "File already exists" question, and Braille.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/export-formats.mjs <outDir> <score.mscz> [<score.mscz> ...]
import { chromium } from '@playwright/test';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const [outArg, ...scoreArgs] = process.argv.slice(2);
const outDir = resolve(outArg ?? '.cache/export/web');
mkdirSync(outDir, { recursive: true });
const scores = scoreArgs.map((s) => resolve(s));

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

const INIT = () => {
  window.__pickers = [];
  window.__cancelNext = false;
  const root = () => navigator.storage.getDirectory();
  window.__writeFile = async (name, bytes) => {
    const writable = await (await (await root()).getFileHandle(name, { create: true })).createWritable();
    await writable.write(new Uint8Array(bytes));
    await writable.close();
  };
  // Every file under a folder of the private file system, as [path, bytes]
  window.__readAll = async (dirName) => {
    const out = [];
    let dir;
    try {
      dir = await (await root()).getDirectoryHandle(dirName);
    } catch {
      return out;
    }
    for await (const [name, h] of dir.entries()) {
      if (h.kind === 'file') out.push([name, [...new Uint8Array(await (await h.getFile()).arrayBuffer())]]);
    }
    return out;
  };
  const pickFolder = async () => (await root()).getDirectoryHandle(window.__folder, { create: true });
  window.showSaveFilePicker = async (options) => {
    window.__pickers.push({ kind: 'save', options: JSON.parse(JSON.stringify({ ...options, startIn: typeof options.startIn === 'string' ? options.startIn : options.startIn ? 'handle' : null })) });
    if (window.__cancelNext) {
      window.__cancelNext = false;
      throw new DOMException('cancelled', 'AbortError');
    }
    return (await pickFolder()).getFileHandle(window.__saveAs ?? options.suggestedName, { create: true });
  };
  window.showDirectoryPicker = async (options) => {
    window.__pickers.push({ kind: 'folder', options: JSON.parse(JSON.stringify({ ...options, startIn: typeof options.startIn === 'string' ? options.startIn : options.startIn ? 'handle' : null })) });
    if (window.__cancelNext) {
      window.__cancelNext = false;
      throw new DOMException('cancelled', 'AbortError');
    }
    return pickFolder();
  };
  window.showOpenFilePicker = async () => [await (await root()).getFileHandle(window.__nextOpen)];
};

// Positions in the page (viewport 1600 x 1000; the app's canvas starts 40 px down). From the screenshots.
const MENU = { file: [18, 55], exportItem: [70, 316] };
// A dropdown's list opens with the chosen item over the dropdown, and the others 30 px apart; the
// Format list is kept inside the window, so its first item is at 70 px at the highest (from-lrc.png)
const DIALOG = {
  format: [1024, 422], // the Format dropdown
  formatItem: (i, current) => [1000, Math.max(70, 430 - 30 * current) + 30 * i],
  subtype: [1024, 486], // MusicXML's File type dropdown
  subtypeItem: (i, current) => [1000, 494 + 30 * (i - current)],
  selectAll: [531, 758],
  eachPart: [857, 587], // PDF's "Each part to a separate file"
  combined: [857, 619], // and "All parts combined in one file"
  exportButton: [1135, 758],
  cancel: [991, 758],
};
// "File already exists": Replace, Replace all, Skip, Skip all (replace-question.png)
const QUESTION = { replace: [600, 588], replaceAll: [744, 588], skip: [888, 588], skipAll: [1032, 588] };
// The dialog's formats, in its order (the real app's, without MP4 video)
const FORMATS = ['pdf', 'png', 'svg', 'mp3', 'wav', 'ogg', 'flac', 'aac', 'mid', 'musicxml-group', 'brf', 'mei', 'mnx', 'lrc'];
const MUSICXML = ['mxl', 'musicxml', 'xml'];

const wait = (page, ms) => page.waitForTimeout(ms);
const shot = (page, dir, name) => page.screenshot({ path: join(dir, `${name}.png`) });
const click = async (page, [x, y], ms = 800) => {
  await page.mouse.click(x, y);
  await wait(page, ms);
};

async function openPage(name, logDir) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  await page.addInitScript(INIT);
  const logFile = join(logDir, `${name}.console.log`);
  writeFileSync(logFile, '');
  page.on('console', (m) => appendFileSync(logFile, `[${m.type()}] ${m.text()}\n`));
  page.on('pageerror', (e) => appendFileSync(logFile, `[pageerror] ${e.message}\n`));
  page.logFile = logFile;
  await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
  await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
  await wait(page, 1500);
  return page;
}

async function openScore(page, path) {
  const name = basename(path);
  await page.evaluate(([n, bytes]) => window.__writeFile(n, bytes), [name, [...readFileSync(path)]]);
  await page.evaluate((n) => { window.__nextOpen = n; }, name);
  await page.locator('#open').click();
  await wait(page, 4000);
}

async function openExportDialog(page) {
  await click(page, MENU.file);
  await click(page, MENU.exportItem, 2500);
}

// The dialog shows the format chosen last in the same visit (ExportProjectScenario::exportInfo)
async function chooseFormat(page, format) {
  const group = MUSICXML.includes(format);
  const index = FORMATS.indexOf(group ? 'musicxml-group' : format);
  if (index !== page.formatIndex) {
    await click(page, DIALOG.format);
    await click(page, DIALOG.formatItem(index, page.formatIndex ?? 0), 1000);
    page.formatIndex = index;
  }
  if (group) {
    const sub = MUSICXML.indexOf(format);
    if (sub !== (page.subtypeIndex ?? 0)) {
      await click(page, DIALOG.subtype);
      await click(page, DIALOG.subtypeItem(sub, page.subtypeIndex ?? 0), 1000);
    }
    page.subtypeIndex = sub;
  }
}

// Clicks Export…, waits for the page to write, and copies the folder out
async function exportTo(page, folder, scoreDir, { saveAs = null, waitMs = 6000 } = {}) {
  await page.evaluate(([f, s]) => { window.__folder = f; window.__saveAs = s; }, [folder, saveAs]);
  await page.evaluate(() => { document.querySelector('#status').textContent = ''; });
  await click(page, DIALOG.exportButton, 1000);
  // The page says when it has written the files
  await page.waitForFunction(() => /^(Exported|Could not|Downloaded|Nothing)/.test(document.querySelector('#status').textContent), null, { timeout: waitMs * 5 }).catch(() => {});
  await wait(page, 500);
  const files = (await page.evaluate((f) => window.__readAll(f), folder)).filter(([n]) => !n.endsWith('.crswap'));
  mkdirSync(scoreDir, { recursive: true });
  for (const [name, bytes] of files) writeFileSync(join(scoreDir, name), Buffer.from(bytes));
  return files.map(([name]) => name).sort();
}

const status = (page) => page.locator('#status').textContent();
const lastPicker = (page) => page.evaluate(() => window.__pickers.at(-1) ?? null);
const logged = (page, text) => readFileSync(page.logFile, 'utf8').includes(text);

for (const score of scores) {
  const name = basename(score, '.mscz');
  const scoreDir = join(outDir, name);
  mkdirSync(scoreDir, { recursive: true });
  const page = await openPage(name, outDir);
  await openScore(page, score);
  check(`${name}: opens`, (await page.evaluate(() => window.muapi.Module._hasOpenProject())) === 1, await status(page));

  for (const format of ['pdf', 'png', 'svg', 'mid', 'mxl', 'musicxml', 'xml', 'brf', 'mei', 'mnx', 'lrc']) {
    await openExportDialog(page);
    await chooseFormat(page, format);
    if (format === 'pdf' || format === 'mxl') await shot(page, outDir, `${name}-dialog-${format}`);
    const before = await page.evaluate(() => window.__pickers.length);
    const files = await exportTo(page, `${name}-${format}`, scoreDir);
    const picker = await lastPicker(page);
    const asked = (await page.evaluate(() => window.__pickers.length)) > before;
    check(`${name}: ${format} exported`, files.length > 0 && asked, `${files.join(' ')}; ${picker?.kind} picker, suggested ${picker?.options?.suggestedName ?? '-'}, types ${JSON.stringify(picker?.options?.types ?? null)}; ${await status(page)}`);
  }

  if (name === 'parts') await partsChecks(page);
  await page.close();
}

// The parts of a score, the picker cancelled, the "File already exists" question, and an audio format
async function partsChecks(page) {
  const dir = (n) => join(outDir, n);

  // Cancelling the picker leaves the Export dialog open: Export… then works without opening it again
  await openExportDialog(page);
  await chooseFormat(page, 'pdf');
  await page.evaluate(() => { window.__cancelNext = true; });
  const before = await page.evaluate(() => window.__pickers.length);
  await click(page, DIALOG.exportButton, 2500);
  await shot(page, outDir, 'cancelled');
  const afterCancel = await exportTo(page, 'cancel-then-export', dir('cancel-then-export'));
  check('cancelling the picker keeps the Export dialog open, and Export… works again', (await page.evaluate(() => window.__pickers.length)) === before + 2 && afterCancel.join() === 'parts.pdf', afterCancel.join(' '));

  // Every part, each to a file: a folder, with the desktop's names
  await openExportDialog(page);
  await click(page, DIALOG.selectAll);
  await click(page, DIALOG.eachPart);
  await shot(page, outDir, 'parts-each-dialog');
  const each = await exportTo(page, 'parts-each', dir('parts-each'), { waitMs: 9000 });
  const eachPicker = await lastPicker(page);
  check('each part to a separate file: a folder picker, and the desktop names', eachPicker?.kind === 'folder' && each.join(' ') === 'parts-Bassoon.pdf parts-Clarinet_in_Bb.pdf parts-Flute.pdf parts-Oboe.pdf parts.pdf', `${eachPicker?.kind}: ${each.join(' ')}; ${await status(page)}`);

  // The same again into the same folder: the desktop's question, for each file already there
  await openExportDialog(page);
  await page.evaluate(() => { window.__folder = 'parts-each'; window.__saveAs = null; });
  await click(page, DIALOG.exportButton, 5000);
  await shot(page, outDir, 'replace-question');
  await click(page, QUESTION.skip, 1500); // parts.pdf: Skip
  await shot(page, outDir, 'replace-question-2');
  await click(page, QUESTION.replaceAll, 4000); // the next one: Replace all
  const asked = await page.evaluate(() => window.__pickers.length);
  check('a file already in the folder asks the desktop question; Skip and Replace all work', (await status(page)) === 'Exported 4 files to parts-each, skipped 1', `${await status(page)}; ${asked} pickers so far`);

  // All parts in one file, after other exports in the same visit: the name of the last export, without
  // "-Score_and_Parts", as the real app does (it adds that only when it makes the name itself)
  await openExportDialog(page);
  await click(page, DIALOG.combined);
  const combined = await exportTo(page, 'parts-combined-later', dir('parts-combined-later'));
  const combinedPicker = await lastPicker(page);
  check('all parts combined, later in a visit: one file, named as the real app names it then', combinedPicker?.kind === 'save' && combined.join() === 'parts.pdf', `${combinedPicker?.options?.suggestedName}: ${combined.join(' ')}`);
  await openExportDialog(page);
  await click(page, DIALOG.eachPart);
  await click(page, DIALOG.cancel, 1000);

  // An audio format: not in this build yet; the app says so, and nothing is asked
  await openExportDialog(page);
  await chooseFormat(page, 'mp3');
  await shot(page, outDir, 'mp3-dialog');
  const pickersBefore = await page.evaluate(() => window.__pickers.length);
  await click(page, DIALOG.exportButton, 2000);
  await shot(page, outDir, 'mp3-message');
  check('an audio format says it is not available yet, and asks for no place', (await page.evaluate(() => window.__pickers.length)) === pickersBefore && logged(page, 'no writer for'));
  await page.keyboard.press('Escape');
  await wait(page, 500);

  // All parts in one file as the first export of a visit: "<name>-Score_and_Parts.pdf"
  const fresh = await openPage('parts-combined', outDir);
  await openScore(fresh, scores.find((s) => basename(s) === 'parts.mscz'));
  await openExportDialog(fresh);
  await click(fresh, DIALOG.selectAll);
  await click(fresh, DIALOG.combined);
  const first = await exportTo(fresh, 'parts-combined', dir('parts-combined'));
  check('all parts combined, first in a visit: parts-Score_and_Parts.pdf, as the real app', first.join() === 'parts-Score_and_Parts.pdf', first.join(' '));
  await fresh.close();
}

writeFileSync(join(outDir, 'report.json'), JSON.stringify(results, null, 2));
await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} of ${results.length} passed`);
process.exit(failed.length ? 1 : 0);
