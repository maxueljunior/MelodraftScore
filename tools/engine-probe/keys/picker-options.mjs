// Checks, in real Chrome without a window, what the page asks of the browser's file pickers: that
// Chrome accepts the file types and other options (a bad suffix fails with a TypeError before any
// dialog), and that the save picker is still called while the key press that saved counts as the
// user's gesture (without it, Chrome refuses to show the picker). The real pickers are called; with
// no window, Chrome closes them at once. real-picker.mjs drives the dialogs themselves.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/picker-options.mjs <outDir>
import { chromium } from '@playwright/test';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const out = resolve(process.argv[2]);
mkdirSync(out, { recursive: true });
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
await context.addInitScript(() => {
  window.__calls = [];
  for (const name of ['showOpenFilePicker', 'showSaveFilePicker']) {
    const original = window[name];
    window[name] = async function (options) {
      const call = { name, options: JSON.parse(JSON.stringify(options ?? {})), activation: navigator.userActivation.isActive };
      call.startInIsHandle = options?.startIn instanceof FileSystemHandle;
      window.__calls.push(call);
      try {
        return await original.call(window, options);
      } catch (e) {
        call.error = e.name;
        call.message = e.message;
        throw e;
      }
    };
  }
});

const page = await context.newPage();
const logFile = join(out, 'console.log');
writeFileSync(logFile, '');
page.on('console', (m) => appendFileSync(logFile, `[${m.type()}] ${m.text()}\n`));
await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
await page.locator('#open:not([disabled])').waitFor({ timeout: 120_000 });
await page.waitForTimeout(1000);

// Control: Chrome rejects a suffix it doesn't allow before it asks for a gesture.
const control = await page.evaluate(() => window.showOpenFilePicker({ types: [{ description: 'x', accept: { 'application/octet-stream': ['.mscz~'] } }] })
  .then(() => 'opened', (e) => e.name));
check('control: a suffix with "~" is refused with TypeError', control === 'TypeError', control);

await page.locator('#open').click();
await page.waitForTimeout(2000);
const open = await page.evaluate(() => window.__calls.filter((c) => c.name === 'showOpenFilePicker').at(-1));
check('Open score calls the open picker with the gesture', Boolean(open?.activation));
check('Chrome accepts the open picker options (no TypeError)', open && open.error !== 'TypeError', `${open?.error ?? 'no error'}: ${open?.message ?? ''}`);
const types = open?.options.types ?? [];
check('the open picker offers the real app\'s 16 file types, "All supported files" first', types.length === 16 && types[0].description === 'All supported files',
  types.map((t) => t.description).join(' | '));
check('no "All files" choice, as in the real app', open?.options.excludeAcceptAllOption === true);
check('the open picker remembers its folder and starts in Documents', open?.options.id === 'open-score' && open?.options.startIn === 'documents');

// Save an import: Ctrl+S, the app saves, then the page asks where, still within the key's gesture.
await page.locator('#file').setInputFiles(resolve('tests/fixtures/open-formats/human_tempo.mid'));
await page.waitForFunction(() => document.querySelector('#status').textContent === 'human_tempo.mid');
await page.waitForTimeout(4000);
await page.keyboard.press('Control+s');
await page.waitForTimeout(4000);
const save = await page.evaluate(() => window.__calls.find((c) => c.name === 'showSaveFilePicker'));
check('Ctrl+S on an import calls the save picker', Boolean(save));
check('the save picker is called while the key press still counts as a gesture', save?.activation === true,
  `activation ${save?.activation}, ${save?.error ?? 'no error'}: ${save?.message ?? ''}`);
check('Chrome accepts the save picker options (no TypeError, no SecurityError)', save && !['TypeError', 'SecurityError'].includes(save.error),
  `${save?.error ?? 'no error'}`);
// Item 2g: in Chrome, which has the folder picker, also "Uncompressed MuseScore folder (experimental)", as the real app's
// Save dialog (this check, older than 2g, still wanted "MuseScore file" alone)
check('the save picker suggests the score name and offers the real app\'s types, "MuseScore file" first', save?.options.suggestedName === 'human_tempo.mscz'
  && save?.options.types.map((type) => type.description).join(' | ') === 'MuseScore file | Uncompressed MuseScore folder (experimental)',
  save?.options.types.map((type) => type.description).join(' | '));
check('the page says the save was cancelled when the picker closes', await page.locator('#status').textContent() === 'Not saved',
  await page.locator('#status').textContent());

await browser.close();
writeFileSync(join(out, 'report.json'), JSON.stringify({ results }, null, 2));
console.log(`${results.filter((r) => r.ok).length} of ${results.length} passed`);
