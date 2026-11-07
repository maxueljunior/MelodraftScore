// File > Export > MP4 video in the WebAssembly version, in real Chrome (item 2c3): opens each score,
// exports it to MP4 through the app's own Export dialog, and keeps what the page wrote, for
// compare-video.mjs against MuseScore4.exe --score-video (real-export-video.ps1). As in export-audio.mjs,
// the browser's pickers are replaced with ones that return handles from the browser's private file
// system; the dialog, the video settings page, the progress dialog, the app's video writer with the
// FFmpeg and x264 linked into it, the audio engine's AAC and the page writing the file are real.
// CANCEL=1 also clicks Cancel in the progress dialog of the first score (nothing written, the score
// put back, and the next export works); PARTS=<score> exports every part of that score, each to its file.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/export-video.mjs <outDir> <score.mscz> [<score.mscz> ...]
import { chromium } from '@playwright/test';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const [outArg, ...scoreArgs] = process.argv.slice(2);
const outDir = resolve(outArg ?? '.cache/video/web');
mkdirSync(outDir, { recursive: true });
const scores = scoreArgs.map((s) => resolve(s));

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const browser = await chromium.launch({
  channel: 'chrome',
  headless: process.env.HEADED !== '1',
  args: process.env.GPU === '1'
    ? ['--autoplay-policy=no-user-gesture-required']
    : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});

// The same replaced pickers as export-audio.mjs
const INIT = () => {
  window.__pickers = [];
  window.__cancelNext = false;
  const root = () => navigator.storage.getDirectory();
  window.__writeFile = async (name, bytes) => {
    const writable = await (await (await root()).getFileHandle(name, { create: true })).createWritable();
    await writable.write(new Uint8Array(bytes));
    await writable.close();
  };
  const pickFolder = async () => (await root()).getDirectoryHandle(window.__folder, { create: true });
  window.showSaveFilePicker = async (options) => {
    window.__pickers.push({ kind: 'save', options: JSON.parse(JSON.stringify({ ...options, startIn: typeof options.startIn === 'string' ? options.startIn : options.startIn ? 'handle' : null })) });
    return (await pickFolder()).getFileHandle(window.__saveAs ?? options.suggestedName, { create: true });
  };
  window.showDirectoryPicker = async (options) => {
    window.__pickers.push({ kind: 'folder', options: JSON.parse(JSON.stringify({ ...options, startIn: typeof options.startIn === 'string' ? options.startIn : options.startIn ? 'handle' : null })) });
    return pickFolder();
  };
  window.showOpenFilePicker = async () => [await (await root()).getFileHandle(window.__nextOpen)];
};

// Positions in the page (viewport 1600 x 1000), as in export-audio.mjs
const MENU = { file: [18, 55], exportItem: [70, 316] };
const DIALOG = {
  format: [1024, 422],
  formatItem: (i, current) => [1000, Math.max(70, 430 - 30 * current) + 30 * i],
  selectAll: [531, 758],
  exportButton: [991, 758],
};
const PROGRESS_CANCEL = JSON.parse(process.env.PROGRESS_CANCEL ?? '[909, 598]');
const FORMATS = ['pdf', 'png', 'svg', 'mp3', 'wav', 'ogg', 'flac', 'aac', 'mp4', 'mid', 'musicxml-group', 'brf', 'mei', 'mnx', 'lrc'];

const wait = (page, ms) => page.waitForTimeout(ms);
const shot = (page, name) => page.screenshot({ path: join(outDir, `${name}.png`) });
const click = async (page, [x, y], ms = 800) => {
  await page.mouse.click(x, y);
  await wait(page, ms);
};
const status = (page) => page.locator('#status').textContent();
const lastPicker = (page) => page.evaluate(() => window.__pickers.at(-1) ?? null);
const log = (page) => readFileSync(page.logFile, 'utf8');

async function openPage(name) {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  const page = await context.newPage();
  await page.addInitScript(INIT);
  const logFile = join(outDir, `${name}.console.log`);
  writeFileSync(logFile, '');
  page.on('console', (m) => appendFileSync(logFile, `[${m.type()}] ${m.text()}\n`));
  page.on('pageerror', (e) => appendFileSync(logFile, `[pageerror] ${e.message}\n`));
  page.on('crash', () => appendFileSync(logFile, '[crash] the page crashed\n'));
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
  await click(page, [800, 900], 500); // the audio starts with the user's first press
  await page.waitForFunction(() => window.muapi?.Module?.audioProcessingStarted === true, null, { timeout: 120_000 }).catch(() => {});
}

async function openExportDialog(page) {
  const count = () => (log(page).match(/try call action: file-export/g) ?? []).length;
  const before = count();
  for (let attempt = 0; attempt < 3; attempt++) {
    await click(page, MENU.file);
    await click(page, MENU.exportItem, 2500);
    if (count() > before) return;
    console.log('(retry: the File menu did not open the Export dialog)');
    await page.keyboard.press('Escape');
    await wait(page, 1000);
  }
}

async function chooseMp4(page) {
  const index = FORMATS.indexOf('mp4');
  if (index !== page.formatIndex) {
    await click(page, DIALOG.format);
    if (process.env.SHOT_DROPDOWN) await shot(page, 'dropdown');
    await click(page, DIALOG.formatItem(index, page.formatIndex ?? 0), 1500);
    page.formatIndex = index;
  }
}

async function readFolder(page, folder) {
  if (!page.reader) {
    page.reader = await page.context().newPage();
    await page.reader.goto('http://localhost:8091/distr/config.js', { waitUntil: 'commit' });
  }
  return page.reader.evaluate(async (dirName) => {
    const out = [];
    let dir;
    try {
      dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(dirName);
    } catch {
      return out;
    }
    for await (const [name, h] of dir.entries()) {
      if (h.kind !== 'file') continue;
      const blob = await h.getFile();
      const url = await new Promise((done) => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(blob); });
      out.push([name, url.slice(url.indexOf(',') + 1)]);
    }
    return out;
  }, folder);
}

// Clicks Export…, takes pictures of the progress dialog now and then, waits for the page to write, and copies the folder out
async function exportTo(page, folder, dir, { shotPrefix = null, timeoutMs = 1_800_000 } = {}) {
  await page.evaluate(([f]) => { window.__folder = f; window.__saveAs = null; document.querySelector('#status').textContent = ''; }, [folder]);
  const started = Date.now();
  const pickersBefore = await page.evaluate(() => window.__pickers.length);
  await click(page, DIALOG.exportButton, 600);
  const asked = await page.waitForFunction((n) => window.__pickers.length > n, pickersBefore, { timeout: 10_000 }).then(() => true, () => false);
  if (!asked) {
    await shot(page, `no-picker-${folder}`);
    return { files: [], names: [], ms: Date.now() - started, noPicker: true };
  }
  let n = 0;
  let slowest = 0;
  let done = false;
  while (!done && Date.now() - started < timeoutMs) {
    const t = Date.now();
    await page.evaluate(() => 0); // how long the page takes to answer while the video is made
    slowest = Math.max(slowest, Date.now() - t);
    if (shotPrefix && n < 4) await shot(page, `${shotPrefix}-progress-${++n}`);
    done = /^(Exported|Could not|Downloaded|Nothing)/.test(await status(page));
    if (!done) await wait(page, 3000);
  }
  if (!done) await shot(page, `stuck-${folder}`);
  const ms = Date.now() - started;
  await wait(page, 500);
  const files = (await readFolder(page, folder)).filter(([name]) => !name.endsWith('.crswap'));
  mkdirSync(dir, { recursive: true });
  for (const [name, b64] of files) writeFileSync(join(dir, name), Buffer.from(b64, 'base64'));
  return { files: files.map(([name, b64]) => `${name}:${Buffer.from(b64, 'base64').length}`).sort(), names: files.map(([name]) => name).sort(), ms, slowest };
}

const timings = [];
for (const [i, score] of scores.entries()) {
  const name = basename(score, '.mscz');
  const page = await openPage(name);
  await openScore(page, score);
  check(`${name}: opens, and the audio starts`, (await page.evaluate(() => window.muapi.Module._hasOpenProject())) === 1 && (await page.evaluate(() => window.muapi.Module.audioProcessingStarted === true)), await status(page));

  if (i === 0 && process.env.CANCEL === '1') await cancelCheck(page, name);

  await openExportDialog(page);
  await chooseMp4(page);
  if (i === 0) await shot(page, 'dialog-mp4');
  const r = await exportTo(page, `${name}-mp4`, join(outDir, 'files'), { shotPrefix: i === 0 ? name : null });
  const picker = await lastPicker(page);
  timings.push({ score: name, ms: r.ms, slowestAnswerMs: r.slowest });
  check(`${name}: mp4 exported`, r.names.join() === `${name}.mp4` && !r.files.some((f) => f.endsWith(':0')),
    `${r.files.join(' ')}; ${picker?.kind} picker, suggested ${picker?.options?.suggestedName ?? '-'}, types ${JSON.stringify(picker?.options?.types ?? null)}; ${r.ms} ms, page answered within ${r.slowest} ms; ${await status(page)}`);
  if (/\[crash\]/.test(log(page))) check(`${name}: the page didn't crash`, false);

  if (process.env.PARTS && basename(resolve(process.env.PARTS)) === basename(score)) await partsCheck(page, name);
  await page.close();
}

// Cancel in the progress dialog: nothing written, and the next export works (exportTo after this)
async function cancelCheck(page, name) {
  await openExportDialog(page);
  await chooseMp4(page);
  await page.evaluate(() => { window.__folder = 'cancelled'; window.__saveAs = null; document.querySelector('#status').textContent = ''; });
  await click(page, DIALOG.exportButton, 4000);
  await shot(page, 'cancel-progress');
  const cancelledLog = () => /ProgressDialogModel::load \| \[3\]/.test(log(page));
  for (let k = 0; k < 10 && !cancelledLog(); k++) await click(page, PROGRESS_CANCEL, 1500);
  await wait(page, 3000);
  await shot(page, 'cancel-after');
  const cancelled = (await readFolder(page, 'cancelled')).map(([n]) => n);
  check('Cancel in the progress dialog writes nothing', cancelledLog() && cancelled.length === 0 && (await status(page)) === '',
    `${cancelled.join(' ') || 'no files'}; status "${await status(page)}"; ${cancelledLog() ? 'cancelled' : 'the dialog never said cancelled'}`);
  page.formatIndex = FORMATS.indexOf('mp4');
}

// Every part, each to its own file: a folder, with the desktop's names
async function partsCheck(page, name) {
  await openExportDialog(page);
  await chooseMp4(page);
  await click(page, DIALOG.selectAll);
  await shot(page, 'parts-dialog');
  const each = await exportTo(page, 'parts-each', join(outDir, 'parts-each'), { timeoutMs: 3_600_000 });
  const picker = await lastPicker(page);
  check('each part to its own video: a folder picker and the desktop names', picker?.kind === 'folder' && each.names.length > 1 && each.names.every((n) => n.startsWith(name) && n.endsWith('.mp4')),
    `${picker?.kind}: ${each.files.join(' ')}; ${each.ms} ms`);
  timings.push({ score: `${name}, every part`, ms: each.ms, slowestAnswerMs: each.slowest });
}

writeFileSync(join(outDir, 'report.json'), JSON.stringify({ results, timings }, null, 2));
await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} of ${results.length} passed`);
process.exit(failed.length ? 1 : 0);
