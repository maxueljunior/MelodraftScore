// File > Export of audio in the WebAssembly version, in real Chrome (item 2c2): opens each score, exports
// it to MP3, WAV, OGG, FLAC and AAC through the app's own Export dialog, and keeps what the page wrote,
// for compare-audio-exports.mjs against MuseScore4.exe -o. As in export-formats.mjs, the browser's
// pickers are replaced with ones that return handles from the browser's private file system; the
// dialog, the progress dialog, the app's writers, the engine's encoders in the AudioWorklet and the page
// writing the files are real.
// Also checks, on parts.mscz: each part to its own file (the desktop's names), Cancel in the progress
// dialog (nothing written, and the next export works), and the time each export takes.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/export-audio.mjs <outDir> <score.mscz> [<score.mscz> ...]
import { chromium } from '@playwright/test';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const [outArg, ...scoreArgs] = process.argv.slice(2);
const outDir = resolve(outArg ?? '.cache/audio-export/web');
mkdirSync(outDir, { recursive: true });
const scores = scoreArgs.map((s) => resolve(s));
const ONLY = process.env.FORMATS ? process.env.FORMATS.split(',') : ['mp3', 'wav', 'ogg', 'flac', 'aac'];

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const browser = await chromium.launch({
  channel: 'chrome',
  headless: process.env.HEADED !== '1',
  // GPU=1: Chrome's own graphics, not the software WebGL, which loses its context now and then here
  args: process.env.GPU === '1'
    ? ['--autoplay-policy=no-user-gesture-required']
    : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});

// The same replaced pickers as export-formats.mjs
const INIT = () => {
  // An error in the engine's worklet stops its sound and its answers; say so in the log
  const Node = window.AudioWorkletNode;
  if (Node) {
    window.AudioWorkletNode = class extends Node {
      constructor(...args) {
        super(...args);
        this.addEventListener('processorerror', (e) => console.error('[test] the audio worklet stopped with an error:', e.message ?? e));
      }
    };
  }
  window.__pickers = [];
  window.__cancelNext = false;
  const root = () => navigator.storage.getDirectory();
  window.__writeFile = async (name, bytes) => {
    const writable = await (await (await root()).getFileHandle(name, { create: true })).createWritable();
    await writable.write(new Uint8Array(bytes));
    await writable.close();
  };
  window.__readAll = async (dirName) => {
    const out = [];
    let dir;
    try {
      dir = await (await root()).getDirectoryHandle(dirName);
    } catch {
      return out;
    }
    for await (const [name, h] of dir.entries()) {
      if (h.kind !== 'file') continue;
      // as base64: a list of numbers takes seconds for a few MB
      const blob = await h.getFile();
      const url = await new Promise((done) => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(blob); });
      out.push([name, url.slice(url.indexOf(',') + 1)]);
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
    return pickFolder();
  };
  window.showOpenFilePicker = async () => [await (await root()).getFileHandle(window.__nextOpen)];
};

// Positions in the page (viewport 1600 x 1000), as in export-formats.mjs
const MENU = { file: [18, 55], exportItem: [70, 316] };
const DIALOG = {
  format: [1024, 422],
  formatItem: (i, current) => [1000, Math.max(70, 430 - 30 * current) + 30 * i],
  selectAll: [531, 758],
  exportButton: [991, 758], // Export…, Cancel: the Windows order since item 5f
  cancel: [1135, 758],
};
// The progress dialog's Cancel ("Exporting audio…"), from progress.png
const PROGRESS_CANCEL = JSON.parse(process.env.PROGRESS_CANCEL ?? '[909, 598]');
const FORMATS = ['pdf', 'png', 'svg', 'mp3', 'wav', 'ogg', 'flac', 'aac', 'mp4', 'mid', 'musicxml-group', 'brf', 'mei', 'mnx', 'lrc'];

const wait = (page, ms) => page.waitForTimeout(ms);
const shot = (page, name) => page.screenshot({ path: join(outDir, `${name}.png`) });
const click = async (page, [x, y], ms = 800) => {
  await page.mouse.click(x, y);
  await wait(page, ms);
};

async function openPage(name) {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  const page = await context.newPage();
  await page.addInitScript(INIT);
  // INI="[synthesizer]|useSoundFontLowPassFilter=false" (lines split at |): the settings file the page keeps, put in
  // its storage before the app starts, as a visit after OK in Preferences would have it (item 2e4d)
  if (process.env.INI) {
    await page.addInitScript((text) => {
      try { localStorage.setItem('kept-file:/home/web_user/.config/MuseScore/MuseScore4.ini', text); } catch (e) { /* no storage */ }
    }, `${process.env.INI.split('|').join('\n')}\n`);
  }
  const logFile = join(outDir, `${name}.console.log`);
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
  // A press on the score: the audio starts with the user's first press (and the sound font comes then)
  await click(page, [800, 900], 500);
  await page.waitForFunction(() => window.muapi?.Module?.audioProcessingStarted === true, null, { timeout: 120_000 }).catch(() => {});
}

// The app logs the action when the menu item is clicked; a lost click (see exportTo) is tried again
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

async function chooseFormat(page, format) {
  const index = FORMATS.indexOf(format);
  if (index !== page.formatIndex) {
    await click(page, DIALOG.format);
    if (process.env.SHOT_DROPDOWN) await shot(page, `dropdown-${format}`);
    await click(page, DIALOG.formatItem(index, page.formatIndex ?? 0), 1000);
    page.formatIndex = index;
  }
}

const status = (page) => page.locator('#status').textContent();
const lastPicker = (page) => page.evaluate(() => window.__pickers.at(-1) ?? null);
const log = (page) => readFileSync(page.logFile, 'utf8');

// The files of a folder of the browser's private file system, as [name, base64]. Read from another tab
// of the same origin, not the app's: reading a few MB in the app's tab made Chrome's software WebGL
// lose the app's context, and the app then drew nothing more (seen after a 5 MB WAV).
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

// Clicks Export…, waits for the page to write, and copies the folder out
async function exportTo(page, folder, dir, { shotName = null, timeoutMs = 300_000 } = {}) {
  await page.evaluate(([f]) => { window.__folder = f; window.__saveAs = null; }, [folder]);
  await page.evaluate(() => { document.querySelector('#status').textContent = ''; });
  const started = Date.now();
  const pickersBefore = await page.evaluate(() => window.__pickers.length);
  await click(page, DIALOG.exportButton, 600);
  if (shotName) await shot(page, shotName);
  // A click on the app's menu is lost now and then in this headless Chrome (its software WebGL loses
  // its context): then no dialog opened and no picker is asked for, and the export is tried again
  const asked = await page.waitForFunction((n) => window.__pickers.length > n, pickersBefore, { timeout: 10_000 }).then(() => true, () => false);
  if (!asked) {
    await shot(page, `no-picker-${folder}`);
    return { files: [], names: [], ms: Date.now() - started, noPicker: true };
  }
  const done = await page.waitForFunction(() => /^(Exported|Could not|Downloaded|Nothing)/.test(document.querySelector('#status').textContent), null, { timeout: Number(process.env.EXPORT_TIMEOUT ?? timeoutMs) }).then(() => true, () => false);
  if (!done) await shot(page, `stuck-${folder}`);
  const ms = Date.now() - started;
  await wait(page, 500);
  const files = (await readFolder(page, folder)).filter(([n]) => !n.endsWith('.crswap'));
  mkdirSync(dir, { recursive: true });
  for (const [name, b64] of files) writeFileSync(join(dir, name), Buffer.from(b64, 'base64'));
  return { files: files.map(([name, b64]) => `${name}:${Buffer.from(b64, 'base64').length}`).sort(), names: files.map(([name]) => name).sort(), ms };
}

const timings = [];
for (const score of scores) {
  const name = basename(score, '.mscz');
  const page = await openPage(name);
  await openScore(page, score);
  check(`${name}: opens, and the audio starts`, (await page.evaluate(() => window.muapi.Module._hasOpenProject())) === 1 && (await page.evaluate(() => window.muapi.Module.audioProcessingStarted === true)), await status(page));
  // LOWPASS_TOGGLE=1 (item 2e4d): with the engine running, Edit > Preferences > Audio & MIDI, "Use warmer instrument
  // sound…" clicked, OK: the engine is told while it runs (EngineConfigChanged), and the export below has it
  if (process.env.LOWPASS_TOGGLE === '1') {
    await click(page, [60, 55], 800);
    await click(page, [117, 509], 3000);
    await click(page, [440, 465], 1500);
    await click(page, [621, 598], 600);
    await shot(page, `${name}-lowpass-toggled`);
    await click(page, [1009, 824], 2500);
  }

  for (const format of ONLY) {
    const shown = page.formatIndex;
    await openExportDialog(page);
    await chooseFormat(page, format);
    if (name === scores.map((s) => basename(s, '.mscz'))[0]) await shot(page, `dialog-${format}`);
    let r = await exportTo(page, `${name}-${format}`, join(outDir, 'files'), { shotName: format === 'wav' && name === basename(scores[0], '.mscz') ? 'progress' : null });
    if (r.noPicker) {
      console.log(`(retry: no picker for ${name} ${format})`);
      await page.keyboard.press('Escape');
      await wait(page, 1000);
      page.formatIndex = shown; // the dialog didn't open, so it still shows the last format exported
      await openExportDialog(page);
      await chooseFormat(page, format);
      r = await exportTo(page, `${name}-${format}`, join(outDir, 'files'));
    }
    const picker = await lastPicker(page);
    timings.push({ score: name, format, ms: r.ms });
    check(`${name}: ${format} exported`, r.names.join() === `${name}.${format}` && !r.files.some((f) => f.endsWith(":0")), `${r.files.join(' ')}; ${picker?.kind} picker, suggested ${picker?.options?.suggestedName ?? '-'}, types ${JSON.stringify(picker?.options?.types ?? null)}; ${r.ms} ms; ${await status(page)}`);
  }

  if (process.env.MP3_SETTINGS === '1' && name === basename(scores[0], '.mscz')) await mp3SettingsCheck(page, name);
  if (name === 'parts') await partsChecks(page);
  await page.close();
}

// MP3 with other settings: 48000 Hz and 320 kBit/s, picked in the dialog's dropdowns (each list opens
// with the current item over the dropdown, the others 30 px apart). The file goes to files-mp3-48k-320/,
// for a comparison with MuseScore4.exe -o with the same two settings in its MuseScore4.ini; the
// settings file the web wrote is kept as MuseScore4.ini (keptfiles.js keeps it in localStorage).
async function mp3SettingsCheck(page, name) {
  await openExportDialog(page);
  await chooseFormat(page, 'mp3');
  await click(page, [910, 486]);
  await shot(page, 'mp3-samplerate-list');
  await click(page, [910, 516]); // 48000 Hz, after 44100
  await click(page, [1048, 486]);
  await shot(page, 'mp3-bitrate-list');
  await click(page, [1048, 636]); // 320 kBit/s, five after 128
  await shot(page, 'mp3-settings');
  const r = await exportTo(page, `${name}-mp3-48k-320`, join(outDir, 'files-mp3-48k-320'));
  await wait(page, 3000); // the page keeps the settings file a moment after the app writes it
  const ini = await page.evaluate(() => {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (/MuseScore4\.ini/.test(k)) return localStorage.getItem(k);
    }
    return null;
  });
  if (ini) writeFileSync(join(outDir, 'MuseScore4.ini'), ini);
  check('MP3 at 48000 Hz and 320 kBit/s exported', r.names.join() === `${name}.mp3`, `${r.files.join(' ')}; settings file ${ini ? 'kept' : 'not found'}`);
}

async function partsChecks(page) {
  // Every part, each to its own file: a folder, with the desktop's names
  await openExportDialog(page);
  await chooseFormat(page, 'wav');
  await click(page, DIALOG.selectAll);
  await shot(page, 'parts-dialog');
  const each = await exportTo(page, 'parts-each', join(outDir, 'parts-each'));
  const picker = await lastPicker(page);
  check('each part to its own file: a folder picker and the desktop names', picker?.kind === 'folder' && each.names.join(' ') === 'parts-Bassoon.wav parts-Clarinet_in_Bb.wav parts-Flute.wav parts-Oboe.wav parts.wav', `${picker?.kind}: ${each.files.join(' ')}; ${each.ms} ms`);
  timings.push({ score: 'parts', format: 'wav, 5 files', ms: each.ms });

}

// Cancel in the progress dialog, on a long score (CANCEL_SCORE): nothing is written, and the next export works
async function cancelChecks(score) {
  const page = await openPage('cancel');
  await openScore(page, score);
  await openExportDialog(page);
  await chooseFormat(page, 'mp3');
  await page.evaluate(() => { window.__folder = 'cancelled'; window.__saveAs = null; document.querySelector('#status').textContent = ''; });
  await click(page, DIALOG.exportButton, 500);
  for (let i = 1; i <= Number(process.env.PROGRESS_SHOTS ?? 6); i++) {
    await wait(page, 1000);
    // how long the page's main thread takes to answer: the engine's worklet works meanwhile
    const asked = Date.now();
    await page.evaluate(() => 0);
    console.log(`(page answered in ${Date.now() - asked} ms)`);
    await shot(page, `cancel-progress-${i}`);
  }
  // The progress dialog opens once the long score is set up for export (seconds); in this headless
  // Chrome it is not always drawn, so Cancel is clicked until the dialog says it was cancelled
  // (the progress dialog logs the result it closes with: [3] is Cancel)
  const cancelledLog = () => /ProgressDialogModel::load \| \[3\]/.test(log(page));
  for (let i = 0; i < 10 && !cancelledLog(); i++) {
    await click(page, PROGRESS_CANCEL, 1000);
  }
  await shot(page, 'cancel-after');
  // The engine finishes the file it is writing before it hears the cancel; its answer is ignored
  const started = Date.now();
  while (Date.now() - started < 600_000 && !log(page).includes('an export given up on is done')) await wait(page, 2000);
  const late = Date.now() - started;
  const cancelled = (await readFolder(page, 'cancelled')).map(([n]) => n);
  const lateText = log(page).includes('an export given up on is done') ? `the engine finished the file ${late} ms later, and it was ignored` : 'no late answer seen';
  check('Cancel in the progress dialog writes nothing', cancelled.length === 0 && (await status(page)) === '',
    `${cancelled.join(' ') || 'no files'}; status "${await status(page)}"; ${lateText}; ${log(page).includes('dropped an exported audio file') ? 'its file dropped' : 'no file dropped'}`);

  await openExportDialog(page);
  // The same export again, to the end: it works after a cancel, and it is the long score's timing
  const again = await exportTo(page, 'after-cancel', join(outDir, 'files'), { timeoutMs: 1_800_000 });
  check('an export after a cancelled one works', again.names.join() === `${basename(score, '.mscz')}.mp3`, `${again.files.join(' ')}; ${again.ms} ms`);
  timings.push({ score: basename(score, '.mscz'), format: 'mp3', ms: again.ms });
  await page.close();
}

if (process.env.CANCEL_SCORE) await cancelChecks(resolve(process.env.CANCEL_SCORE));

writeFileSync(join(outDir, 'report.json'), JSON.stringify({ results, timings }, null, 2));
await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} of ${results.length} passed`);
process.exit(failed.length ? 1 : 0);
