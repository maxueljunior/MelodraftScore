// Checks Edit > Preferences in the WebAssembly version, in real Chrome (item 2e): the menu item, that the
// dialog opens and every page loads without an error, OK and Cancel (the settings transaction), Reset
// preferences, and the language: Português brasileiro picked in the dialog, written to MuseScore4.ini
// ([General] language=pt_BR, as QSettings writes the key), and after a reload the page downloads the
// four files of that language (musescore_, instruments_, qt_ and qtbase_pt_BR.qm) and the app shows it.
// Screenshots go to <outDir>. Positions are for 1600×1000 (the dialog in its first place).
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/preferences.mjs <outDir>
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/preferences');
mkdirSync(outDir, { recursive: true });
const SCORE = resolve('tests/fixtures/editor/real-wizard.mscz');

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
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, locale: 'en-US' });
const page = await context.newPage();
const log = [];
const errors = [];
page.on('console', (m) => log.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));

const MENU_Y = 55;
const EDIT_X = { en: 60, pt: 88 };
const PREFERENCES_ITEM = { en: [117, 509], pt: [145, 509] };
const PAGE_X = 440;
const PAGE_Y = (i) => 249 + 36 * i; // the dialog's list of pages
const PAGES = ['general', 'appearance', 'canvas', 'save-publish', 'note-input', 'score', 'audio-midi', 'midi-mappings', 'video',
  'percussion', 'import', 'shortcuts', 'folders', 'advanced', 'braille'];
const OK = [1009, 824];
const CANCEL = [1153, 824];
const RESET = [450, 824];
const RESET_CONFIRM = [852, 616]; // "Reset" in the question, left of the accented Cancel
const LANGUAGE_BOX = [714, 296];
const PT_BR_INDEX = 53; // languages.json sorted by code, after "System default"

const click = async ([x, y], wait = 600) => {
  await page.mouse.click(x, y);
  await page.waitForTimeout(wait);
};
const shot = (name) => page.screenshot({ path: join(outDir, `${name}.png`), scale: 'css' });
const keptIni = () => page.evaluate(() => Object.keys(localStorage)
  .filter((k) => k.endsWith('MuseScore4.ini')).map((k) => localStorage.getItem(k)).join(''));

async function start() {
  await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
  await page.waitForTimeout(1500);
  await page.locator('#file').setInputFiles(SCORE);
  await page.waitForFunction(() => document.querySelector('#status').textContent === 'real-wizard.mscz', null, { timeout: 60_000 });
  await page.waitForTimeout(2500);
}
async function openPreferences(lang = 'en') {
  await click([EDIT_X[lang], MENU_Y], 800);
  await click(PREFERENCES_ITEM[lang], 3000);
}

await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
await start();

// The Edit menu ends with a separator and Preferences…, as on the desktop.
await click([EDIT_X.en, MENU_Y], 800);
await shot('edit-menu');
await page.keyboard.press('Escape');
await page.waitForTimeout(300);

await openPreferences();
check('Preferences opens without an error', errors.length === 0, errors.join('; '));
for (let i = 0; i < PAGES.length; i++) {
  await click([PAGE_X, PAGE_Y(i)], 1000);
  await shot(`page-${String(i).padStart(2, '0')}-${PAGES[i]}`);
}
check(`all ${PAGES.length} pages show without an error`, errors.length === 0, errors.join('; '));

// Cancel: a change is rolled back, nothing is written.
await click([PAGE_X, PAGE_Y(0)], 800);
const before = await keptIni();
await click([621, 438]); // Program start: Continue last session
await click(CANCEL, 1500);
check('Cancel writes nothing', (await keptIni()) === before, JSON.stringify(await keptIni()));

// OK: the change is written, with the desktop's key.
await openPreferences();
await click([621, 438]);
await click(OK, 1500);
check('OK writes the program start option', /\[application\][^[]*startup\\modeStart=1/.test(await keptIni()), JSON.stringify(await keptIni()));

// The language.
await openPreferences();
await click(LANGUAGE_BOX, 1000);
for (let i = 0; i < PT_BR_INDEX; i++) await page.keyboard.press('ArrowDown');
await page.keyboard.press('Enter');
await page.waitForTimeout(1000);
await shot('language-chosen');
await click(OK, 2000);
check('the language is written to [General]', /\[General\]\s*\nlanguage=pt_BR/.test(await keptIni()), JSON.stringify(await keptIni()));

log.length = 0;
await page.reload({ waitUntil: 'commit' });
await start();
const filesLine = log.find((l) => l.includes('locale files:')) ?? '';
const expected = ['instruments_pt_BR.qm', 'musescore_pt_BR.qm', 'qt_pt_BR.qm', 'qtbase_pt_BR.qm'];
check('after a reload, the four files of pt_BR are downloaded', expected.every((f) => filesLine.includes(f)), filesLine);
await click([EDIT_X.pt, MENU_Y], 800);
await shot('pt-edit-menu');
await page.keyboard.press('Escape');
await page.waitForTimeout(300);

// Reset preferences: the question, then everything back to the defaults (the language too).
await openPreferences('pt');
await shot('pt-preferences');
await click(RESET, 1500);
await shot('reset-question');
await click(RESET_CONFIRM, 2500);
await click(OK, 2000);
const afterReset = await keptIni();
check('Reset preferences resets the settings, as the desktop code does',
  afterReset.replace(/\r/g, '').trim() === '[application]\nhasCompletedFirstLaunchSetup=true', JSON.stringify(afterReset));
check('no page error in the whole run', errors.length === 0, errors.join('; '));

writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
