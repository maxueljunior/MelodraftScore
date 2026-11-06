// File > Print in the WebAssembly version, in real Chrome (item 2d). Chrome runs with a window and with
// --kiosk-printing, and its print destination set to "Save as PDF" in the profile, so a print goes
// straight to a PDF file in <outDir>/printed, with no dialog and nothing sent to a printer. That file is
// what the browser prints: compare it with the real app's print to "Microsoft Print to PDF"
// (compare-print.mjs). The PDF the app gives the page is kept too (<score>.app.pdf).
// Checks: the File menu item, Print… from the menu and Ctrl+P, the print job's name (the score's title),
// keys reaching the app after a print, nothing to print without a score, and the download in a browser
// that can't show a PDF in a page.
// Never run this with a real printer as the system's default: if Chrome ignored the profile's
// destination, kiosk printing would go to the default printer. On this computer there is none (the
// default is "Microsoft Print to PDF", which asks where to save).
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/print.mjs <outDir> <score.mscz> [<score.mscz> ...]
import { chromium } from '@playwright/test';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const [outArg, ...scoreArgs] = process.argv.slice(2);
const outDir = resolve(outArg ?? '.cache/print/web');
const printed = join(outDir, 'printed');
const profile = join(outDir, 'profile');
rmSync(printed, { recursive: true, force: true });
rmSync(profile, { recursive: true, force: true });
mkdirSync(printed, { recursive: true });
mkdirSync(join(profile, 'Default'), { recursive: true });
const scores = scoreArgs.map((s) => resolve(s));

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

// Chrome's print preview keeps its last destination here; kiosk printing uses it without a dialog
writeFileSync(join(profile, 'Default', 'Preferences'), JSON.stringify({
  printing: {
    print_preview_sticky_settings: {
      appState: JSON.stringify({ version: 2, recentDestinations: [{ id: 'Save as PDF', origin: 'local', account: '' }], selectedDestinationId: 'Save as PDF' }),
    },
  },
  savefile: { default_directory: printed },
  download: { default_directory: printed, prompt_for_download: false },
}));

const context = await chromium.launchPersistentContext(profile, {
  channel: 'chrome',
  headless: false,
  viewport: { width: 1600, height: 1000 },
  acceptDownloads: true,
  args: ['--kiosk-printing'],
});

await context.addInitScript(() => {
  const fileHandle = async (name) => (await navigator.storage.getDirectory()).getFileHandle(name, { create: true });
  window.__writeFile = async (name, bytes) => {
    const writable = await (await fileHandle(name)).createWritable();
    await writable.write(new Uint8Array(bytes));
    await writable.close();
  };
  window.showOpenFilePicker = async () => [await fileHandle(window.__nextOpen)];
  if (localStorage.getItem('__noPdfViewer')) {
    Object.defineProperty(Navigator.prototype, 'pdfViewerEnabled', { get: () => false });
  }
});

const MENU_Y = 55;
const FILE_X = 18;
// The File menu's items, from the top (menu-file.png)
const ITEM = { parts: 380, print: 414, quit: 447 };
const wait = (page, ms) => page.waitForTimeout(ms);
const shot = (page, name) => page.screenshot({ path: join(outDir, `${name}.png`) });

async function openPage(name) {
  const page = await context.newPage();
  const logFile = join(outDir, `${name}.console.log`);
  writeFileSync(logFile, '');
  page.on('console', (m) => appendFileSync(logFile, `[${m.type()}] ${m.text()}\n`));
  page.on('pageerror', (e) => appendFileSync(logFile, `[pageerror] ${e.message}\n`));
  page.logFile = logFile;
  await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
  await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
  await wait(page, 1500);
  // Keep each PDF the app gives the page, before the page prints it
  await page.evaluate(() => {
    window.__prints = [];
    const Module = window.muapi.Module;
    const print = Module.printScorePdf;
    Module.printScorePdf = (data, docName, pageCount) => {
      window.__prints.push({ data: data.slice(), docName, pageCount });
      return print(data, docName, pageCount);
    };
  });
  return page;
}

async function openScore(page, path) {
  const name = basename(path);
  await page.evaluate(([n, bytes]) => window.__writeFile(n, bytes), [name, [...readFileSync(path)]]);
  await page.evaluate((n) => { window.__nextOpen = n; }, name);
  await page.locator('#open').click();
  await wait(page, 4000);
}

const printCount = (page) => page.evaluate(() => window.__prints.length);
const lastPrint = (page) => page.evaluate(() => {
  const p = window.__prints.at(-1);
  return p ? { data: [...p.data], docName: p.docName, pageCount: p.pageCount } : null;
});

// Waits for Chrome's "Save as PDF" to write a new file; returns its name, or null
async function waitForPrinted(before, ms = 30_000) {
  for (let t = 0; t < ms; t += 500) {
    const files = readdirSync(printed).filter((f) => f.endsWith('.pdf') && !before.includes(f));
    // Chrome writes the file whole, but give it a moment
    if (files.length) {
      await new Promise((r) => setTimeout(r, 500));
      return files[0];
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return null;
}

const pdfPages = (bytes) => (Buffer.from(bytes).toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length;

async function printFromMenu(page, score) {
  await page.mouse.click(FILE_X, MENU_Y);
  await wait(page, 800);
  await shot(page, `${score}-menu-file`);
  const before = readdirSync(printed);
  const count = await printCount(page);
  await page.mouse.click(70, ITEM.print);
  const file = await waitForPrinted(before);
  check(`${score}: File > Print… asks the page to print`, (await printCount(page)) === count + 1);
  check(`${score}: the browser prints it (Save as PDF wrote a file)`, Boolean(file), file ?? 'nothing written');
  return file;
}

async function printWithKeys(page, score) {
  const before = readdirSync(printed);
  const count = await printCount(page);
  await page.keyboard.press('Control+p');
  const file = await waitForPrinted(before);
  check(`${score}: Ctrl+P prints, right after a print (keys still reach the app)`, (await printCount(page)) === count + 1 && Boolean(file), file ?? 'nothing written');
  return file;
}

for (const path of scores) {
  const score = basename(path, '.mscz');
  const page = await openPage(score);
  await openScore(page, path);
  const titleBefore = await page.title();

  const menuFile = await printFromMenu(page, score);
  const app = await lastPrint(page);
  if (app) {
    writeFileSync(join(outDir, `${score}.app.pdf`), Buffer.from(app.data));
    check(`${score}: the app's PDF has every page`, pdfPages(app.data) === app.pageCount, `${pdfPages(app.data)} of ${app.pageCount}`);
    // The desktop's doc name: the score's title, and the part's name in a part
    check(`${score}: the print job is named after the score`, menuFile === `${app.docName}.pdf`, `${menuFile} for "${app.docName}"`);
  }
  if (menuFile) renameSync(join(printed, menuFile), join(outDir, `${score}.printed.pdf`));
  await page.mouse.click(800, 990); // the page's status bar area: back on the page
  await wait(page, 300);
  check(`${score}: the page gets its own title back`, (await page.title()) === titleBefore, await page.title());

  await page.locator('#screen canvas').first().focus();
  const keysFile = await printWithKeys(page, score);
  if (keysFile) renameSync(join(printed, keysFile), join(outDir, `${score}.printed-ctrl-p.pdf`));
  await page.close();
}

// Without a score: the item is off, and Ctrl+P does nothing
{
  const page = await openPage('no-score');
  await page.mouse.click(FILE_X, MENU_Y);
  await wait(page, 800);
  await shot(page, 'no-score-menu-file');
  await page.mouse.click(70, ITEM.print);
  await wait(page, 1500);
  await page.keyboard.press('Escape');
  await page.locator('#screen canvas').first().focus();
  await page.keyboard.press('Control+p');
  await wait(page, 3000);
  check('no score: Print… and Ctrl+P print nothing', (await printCount(page)) === 0 && readdirSync(printed).length === 0);
  await page.close();
}

// A browser that can't show a PDF in a page (Chrome on Android, or set to download PDFs): a download
if (scores.length) {
  const setup = await context.newPage();
  await setup.goto('http://localhost:8091/distr/printscore.js');
  await setup.evaluate(() => localStorage.setItem('__noPdfViewer', '1'));
  await setup.close();
  const page = await openPage('no-pdf-viewer');
  check('no PDF viewer: the page sees it', (await page.evaluate(() => navigator.pdfViewerEnabled)) === false);
  await openScore(page, scores[0]);
  const download = page.waitForEvent('download', { timeout: 30_000 }).catch(() => null);
  await page.locator('#screen canvas').first().focus();
  await page.keyboard.press('Control+p');
  const got = await download;
  const app = await lastPrint(page);
  check('no PDF viewer: the PDF is downloaded, named after the score', Boolean(got) && got.suggestedFilename() === `${app?.docName}.pdf`, got?.suggestedFilename() ?? 'no download');
  check('no PDF viewer: the page says so', (await page.locator('#status').textContent()).startsWith('Downloaded'), await page.locator('#status').textContent());
  if (got) await got.saveAs(join(outDir, 'no-pdf-viewer.pdf'));
  await page.evaluate(() => localStorage.removeItem('__noPdfViewer'));
  await page.close();
}

await context.close();
writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
