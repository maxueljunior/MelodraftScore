// Opens and saves files on this computer through the browser's real file dialogs, in real Chrome with
// a window, as a person would: picker-real.ps1 types the path into each Windows dialog. check-save.mjs
// replaces the pickers; this is the path it can't cover. It takes the keyboard while a dialog is open.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/real-picker.mjs <outDir>
import { chromium } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { spawn } from 'node:child_process';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = resolve(process.argv[2]);
const files = join(out, 'files');
rmSync(out, { recursive: true, force: true });
mkdirSync(files, { recursive: true });
copyFileSync('tests/fixtures/open-formats/human_tempo.mid', join(files, 'human_tempo.mid'));
copyFileSync('tests/fixtures/note-input/base.mscz', join(files, 'base.mscz'));
const PICKER = fileURLToPath(new URL('./picker-real.ps1', import.meta.url));

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

function runPicker(name, steps) {
  const stepsFile = join(out, `${name}.steps.txt`);
  writeFileSync(stepsFile, steps.join('\n'), 'utf8');
  return new Promise((done) => {
    const child = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', PICKER, stepsFile, out], { stdio: ['ignore', 'pipe', 'pipe'] });
    let text = '';
    child.stdout.on('data', (d) => { text += d; });
    child.stderr.on('data', (d) => { text += d; });
    child.on('close', (code) => {
      writeFileSync(join(out, `${name}.picker.log`), text);
      done({ code, text: text.trim() });
    });
  });
}

const pitches = (path) => {
  const archive = unzipSync(readFileSync(path));
  const mscx = strFromU8(archive[Object.keys(archive).find((f) => f.endsWith('.mscx'))]);
  return [...mscx.matchAll(/<pitch>(\d+)<\/pitch>/g)].map((m) => m[1]).join(' ');
};

const browser = await chromium.launch({
  channel: 'chrome',
  headless: false,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--window-size=1600,1100'],
});
const context = await browser.newContext({ viewport: { width: 1580, height: 940 } });

async function newPage(name) {
  const page = await context.newPage();
  const logFile = join(out, `${name}.console.log`);
  writeFileSync(logFile, '');
  page.on('console', (m) => appendFileSync(logFile, `[${m.type()}] ${m.text()}\n`));
  page.on('pageerror', (e) => appendFileSync(logFile, `[pageerror] ${e.message}\n`));
  await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
  await page.locator('#open:not([disabled])').waitFor({ timeout: 120_000 });
  await page.waitForTimeout(1000);
  return page;
}

const statusIs = (page, text, timeout = 30_000) => page
  .waitForFunction((t) => document.querySelector('#status').textContent === t, text, { timeout })
  .then(() => true, () => false);

try {
  // 1. Open an import through the real Open dialog, after looking at its file types.
  const page = await newPage('import');
  const openPicker = runPicker('open', [
    'wait', 'shot:open-dialog', 'tab', 'alt+down', 'shot:open-types', 'esc', 'shift+tab',
    `text:${join(files, 'human_tempo.mid')}`, 'enter', 'gone',
  ]);
  await page.locator('#open').click();
  const opened = await openPicker;
  check('Open dialog appears and takes a typed path', opened.code === 0, opened.text.replace(/\s+/g, ' '));
  check('the MIDI file opens', await statusIs(page, 'human_tempo.mid'), await page.locator('#status').textContent());
  await page.waitForTimeout(4000);
  await page.screenshot({ path: join(out, 'import-opened.png') });

  // 2. Ctrl+S on an import asks for a place, through the real Save dialog.
  const savePicker = runPicker('save', ['wait', 'shot:save-dialog', `text:${join(files, 'human_tempo.mscz')}`, 'enter', 'gone']);
  await page.keyboard.press('Control+s');
  const saved = await savePicker;
  check('Save dialog appears after Ctrl+S on an import', saved.code === 0, saved.text.replace(/\s+/g, ' '));
  check('the import is saved to the typed path', await statusIs(page, 'Saved human_tempo.mscz') && existsSync(join(files, 'human_tempo.mscz')),
    await page.locator('#status').textContent());
  if (existsSync(join(files, 'human_tempo.mscz'))) check('the saved file is a score with notes', pitches(join(files, 'human_tempo.mscz')).length > 0);

  // 3. A .mscz opened through the real dialog, changed and saved with Ctrl+S, goes over the same file.
  const page2 = await newPage('mscz');
  const before = readFileSync(join(files, 'base.mscz'));
  const openPicker2 = runPicker('open-mscz', ['wait', `text:${join(files, 'base.mscz')}`, 'enter', 'gone']);
  await page2.locator('#open').click();
  check('a .mscz opens through the real dialog', (await openPicker2).code === 0 && await statusIs(page2, 'base.mscz'));
  await page2.waitForTimeout(3000);
  for (const key of ['Control+Home', 'n', '5', 'c', 'd', 'e', 'Escape']) {
    await page2.keyboard.press(key);
    await page2.waitForTimeout(300);
  }
  const mtime = statSync(join(files, 'base.mscz')).mtimeMs;
  await page2.keyboard.press('Control+s');
  await page2.waitForTimeout(3000);
  // Chrome may ask before a page writes to a file it only opened; show what it asks.
  const prompt = await runPicker('save-over', ['chrome', 'winshot:save-over-prompt']);
  check('screenshot of the browser after Ctrl+S', prompt.code === 0, prompt.text.replace(/\s+/g, ' '));
  const status = await page2.locator('#status').textContent();
  const changed = statSync(join(files, 'base.mscz')).mtimeMs !== mtime && !readFileSync(join(files, 'base.mscz')).equals(before);
  check('Ctrl+S writes over the opened file', changed && status === 'Saved base.mscz', `status: ${status}`);
  if (changed) check('the file on disk has the new notes', pitches(join(files, 'base.mscz')).startsWith('72 74 76'), pitches(join(files, 'base.mscz')));
} finally {
  await browser.close();
  writeFileSync(join(out, 'report.json'), JSON.stringify(results, null, 2));
}
console.log(`${results.filter((r) => r.ok).length} of ${results.length} passed`);
