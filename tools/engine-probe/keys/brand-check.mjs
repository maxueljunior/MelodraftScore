// The name Notavia in the WebAssembly version (item 3d), in real Chrome: the page's title, icons and bar;
// the tab's title with a score open, and back after File > Close; and the app's own texts that name the
// program, in English and, after picking it in Preferences and reloading, in Português brasileiro
// (Preferences > General, "Show welcome screen when … launches"; look at the screenshots). The texts that
// name a file format stay MuseScore's (the Open dialog's types, by the app's own filter list).
// Screenshots go to <outDir>. Positions are those of preferences.mjs and file-menu.mjs, at 1600×1000.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/brand-check.mjs <outDir>
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/brand-check');
mkdirSync(outDir, { recursive: true });
const SCORE = resolve('tests/fixtures/editor/real-wizard.mscz');
const BASE = 'http://localhost:8091/';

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
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

const MENU_Y = 55;
const FILE_X = 18;
const CLOSE_ITEM = [70, 186]; // File > Close (file-menu.mjs); an unchanged score closes without a question
const EDIT_X = { en: 60, pt: 88 };
const PREFERENCES_ITEM = { en: [117, 509], pt: [145, 509] };
const OK = [1009, 824];
const LANGUAGE_BOX = [714, 296];
const PT_BR_INDEX = 53;

const click = async ([x, y], wait = 600) => {
  await page.mouse.click(x, y);
  await page.waitForTimeout(wait);
};
const shot = (name) => page.screenshot({ path: join(outDir, `${name}.png`), scale: 'css' });
async function ready() {
  await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
  await page.waitForTimeout(1500);
}
async function openScore() {
  await page.locator('#file').setInputFiles(SCORE);
  await page.waitForFunction(() => document.querySelector('#status').textContent === 'real-wizard.mscz', null, { timeout: 60_000 });
  await page.waitForTimeout(2500);
}
async function openPreferences(lang) {
  await click([EDIT_X[lang], MENU_Y], 800);
  await click(PREFERENCES_ITEM[lang], 3000);
}

// The page: its title, its icons, and the name in the bar
await page.goto(BASE, { waitUntil: 'commit' });
await ready();
check('the tab is called Notavia', (await page.title()) === 'Notavia', await page.title());
const links = await page.evaluate(() => [...document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"]')].map((l) => l.getAttribute('href')));
check('the page has the Notavia icons', links.includes('icon.svg') && links.includes('apple-touch-icon.png'), links.join(', '));
for (const [file, type] of [['icon.svg', 'image/svg+xml'], ['apple-touch-icon.png', 'image/png']]) {
  const response = await page.request.get(BASE + file);
  check(`${file} is served as ${type}`, response.ok() && response.headers()['content-type'] === type, `${response.status()} ${response.headers()['content-type']}`);
}
const bar = await page.locator('#bar').innerText();
check('the bar says Notavia, and what it is built from', bar.includes('Notavia') && /Built from MuseScore Studio; not affiliated with Muse Group/.test(bar), bar.replace(/\s+/g, ' '));
const source = await page.request.get(`${BASE}source.html`);
const sourceText = await source.text();
check('source.html names Notavia and what it is built from', source.ok() && sourceText.includes('<strong>Notavia</strong> is a web app built from <strong>MuseScore Studio 4.7.6</strong>'));
const notices = await (await page.request.get(`${BASE}THIRD-PARTY-NOTICES.txt`)).text();
check('THIRD-PARTY-NOTICES.txt names Notavia', notices.includes('This web app, Notavia, is built from MuseScore Studio 4.7.6'));
const viewer = await (await page.request.get(`${BASE}viewer.html`)).text();
check('the build\'s own viewer.html is called Notavia', viewer.includes('<title>Notavia</title>') && !viewer.includes('MuseScoreStudio</'));
await shot('page');

// The tab's title follows the score, as the desktop's window title does
await openScore();
check('with a score, the tab is "<score> - Notavia"', (await page.title()) === 'real-wizard - Notavia', await page.title());
await click([FILE_X, MENU_Y], 800);
await click(CLOSE_ITEM, 2500);
check('after File > Close, the tab is Notavia again', (await page.title()) === 'Notavia', await page.title());
// The same file again: the input element doesn't fire "change" for an unchanged choice, so start over
await page.reload({ waitUntil: 'commit' });
await ready();
await openScore();

// The app's texts that name the program: Preferences > General, in English
await openPreferences('en');
await shot('preferences-general-en');
await click(LANGUAGE_BOX, 1000);
for (let i = 0; i < PT_BR_INDEX; i++) await page.keyboard.press('ArrowDown');
await page.keyboard.press('Enter');
await page.waitForTimeout(1000);
await click(OK, 2000);

// … and in Português brasileiro, after a reload
await page.reload({ waitUntil: 'commit' });
await ready();
await openScore();
await openPreferences('pt');
await shot('preferences-general-pt');
await page.keyboard.press('Escape');
await page.waitForTimeout(500);

check('no page error in the whole run', errors.length === 0, errors.join('; '));
writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
