// Item 2e2c2 of docs/PARIDADE.md: on the web, Preferences > General without the three sections the user chose to hide
// (2026-11-11): the "Welcome screen" section, the "Check for language updates" button and the "Automatic update check"
// section. What stays (Language, with its list, and Program start) must look as before, which is the real app's page:
// same order, same places, same spacing; and the settings written must not change.
// Since item 7f3 (2026-11-13, the user's decision) the "Check for language updates" button is back, as in the tag, and
// works (keys/langupdate-check.mjs): this script now checks that the button is right of the language list, drawn as on
// the page before item 2e2c2 (the tag's page), and still that the two other sections are gone.
//
// Run it once on the build before the change, with BASELINE=1, then on the new build with that folder:
//   BASELINE=1 node tools/engine-probe/keys/general-hidden-check.mjs .cache/2e2c2/before
//   node tools/engine-probe/keys/general-hidden-check.mjs .cache/2e2c2/after .cache/2e2c2/before
// In real Chrome at 1600×1000, one fresh browser profile per case, the case's lines put into the kept MuseScore4.ini
// before the app starts:
//   default   Preferences opens on General: a screenshot; OK, and the kept MuseScore4.ini; then Preferences again and
//             Cancel, and the MuseScore4.ini again
//   font16    the same page with theme\fontSize=16 (Appearance), where a button is taller than the language list
//   change    Program start > Continue last session clicked, then OK: the MuseScore4.ini written
//   keys      the two hidden settings given in MuseScore4.ini (welcome screen off, update check on): after OK they are
//             still there, as they were
// Expects `npm run dev:wasm` on port 8091.
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/2e2c2/after');
const beforeDir = process.argv[3] && process.argv[3] !== '-' ? resolve(process.argv[3]) : null;
const BASELINE = process.env.BASELINE === '1';
const cases = process.argv.length > 4 ? process.argv.slice(4) : ['default', 'font16', 'keys', 'change'];
mkdirSync(outDir, { recursive: true });
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const INI_KEY = 'kept-file:/home/web_user/.config/MuseScore/MuseScore4.ini';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

// Places on the web, 1600×1000: Edit, Preferences… (it opens on General), OK, Cancel
const EDIT = [60, 55];
const PREFERENCES = [117, 509];
const OK = [1009, 824];
const CANCEL = [1153, 824];
const CONTINUE_LAST_SESSION = [621, 438];

const LINES = {
  default: [],
  font16: ['[ui]', 'theme\\fontSize=16'],
  keys: ['[application]', 'welcomeDialogShowOnStartup=false', 'checkForUpdate=true'],
  change: [],
};

async function open(name) {
  const profile = join(outDir, name, 'profile');
  rmSync(profile, { recursive: true, force: true });
  mkdirSync(join(outDir, name), { recursive: true });
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chrome',
    headless: process.env.HEADED !== '1',
    viewport: { width: 1600, height: 1000 },
    locale: 'en-US',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
  });
  const page = context.pages()[0] ?? await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return {
    page, errors,
    async load() {
      await page.goto(BASE, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(5000);
    },
    // Written while the app is not running (a plain page of the same site), so that the app can't write over it
    async addLines(lines) {
      await page.goto(`${BASE}THIRD-PARTY-NOTICES.txt`, { waitUntil: 'load' });
      await page.evaluate(({ key, text }) => {
        localStorage.setItem(key, `${localStorage.getItem(key) ?? ''}\n${text}\n`);
      }, { key: INI_KEY, text: lines.join('\n') });
    },
    shot: (shot) => page.screenshot({ path: join(outDir, name, `${shot}.png`), scale: 'css' }),
    async click([x, y], wait = 600) {
      await page.mouse.click(x, y);
      await page.waitForTimeout(wait);
    },
    keptIni: () => page.evaluate((key) => localStorage.getItem(key) ?? '', INI_KEY),
    close: () => context.close(),
  };
}

for (const name of cases) {
  console.log(`--- ${name}`);
  const t = await open(name);
  await t.load();
  if (LINES[name].length) {
    await t.addLines(LINES[name]);
    await t.load();
  }
  writeFileSync(join(outDir, name, 'ini-start.txt'), await t.keptIni());
  await t.click(EDIT, 800);
  await t.click(PREFERENCES, 3000);
  await t.shot('general');
  if (name === 'change') await t.click(CONTINUE_LAST_SESSION, 800);
  await t.click(OK, 2500);
  writeFileSync(join(outDir, name, 'ini-ok.txt'), await t.keptIni());
  if (name === 'default') {
    await t.click(EDIT, 800);
    await t.click(PREFERENCES, 3000);
    await t.click(CANCEL, 2500);
    writeFileSync(join(outDir, name, 'ini-cancel.txt'), await t.keptIni());
  }
  check(`${name}: no error in the page`, !t.errors.length, t.errors.join(' | '));
  await t.close();
}

// ---- The comparison with the build before the change (the real app's page)
// A page that only decodes the PNG screenshots into pixels
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const decoder = await (await browser.newContext()).newPage();
const png = (f) => decoder.evaluate(async (src) => {
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  return { width: img.width, height: img.height, data: Array.from(g.getImageData(0, 0, img.width, img.height).data) };
}, `data:image/png;base64,${readFileSync(f).toString('base64')}`);
const px = (img, x, y) => {
  const i = (y * img.width + x) * 4;
  return [img.data[i], img.data[i + 1], img.data[i + 2]];
};
const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
// Pixels of a rectangle that differ between two images by more than 2 in a channel: two runs of the same page can give
// ±1 in one channel on a few anti-aliased pixels of the text (seen in item 2e2c2: 1 to 6 pixels of the language list
// and of the titles, none more than 1)
const close = (a, b) => Math.abs(a[0] - b[0]) <= 2 && Math.abs(a[1] - b[1]) <= 2 && Math.abs(a[2] - b[2]) <= 2;
function differing(a, b, [x0, y0, x1, y1]) {
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (!close(px(a, x, y), px(b, x, y))) n++;
  return n;
}
// Pixels of a rectangle that differ from the page's background (the colour at its top-left corner)
function marked(img, [x0, y0, x1, y1]) {
  const bg = px(img, x0, y0);
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (!same(px(img, x, y), bg)) n++;
  return n;
}
// The rows of a column band that have something drawn (not the background colour of its first pixel), as runs
function drawnRows(img, [x0, y0, x1, y1]) {
  const bg = px(img, x0, y0);
  const runs = [];
  let start = -1;
  for (let y = y0; y < y1; y++) {
    let any = false;
    for (let x = x0; x < x1 && !any; x++) if (!same(px(img, x, y), bg)) any = true;
    if (any && start < 0) start = y;
    if (!any && start >= 0) {
      runs.push([start, y]);
      start = -1;
    }
  }
  if (start >= 0) runs.push([start, y1]);
  return runs;
}

if (!BASELINE && beforeDir) {
  // The page's content area (right of the list of pages, above the buttons): found from the screenshots
  const AREA = (process.env.AREA ?? '595,232,1230,785').split(',').map(Number);
  for (const name of cases) {
    const f = join(outDir, name, 'general.png');
    const g = join(beforeDir, name, 'general.png');
    if (!existsSync(f) || !existsSync(g)) continue;
    const now = await png(f);
    const was = await png(g);
    const rowsWas = drawnRows(was, AREA);
    const rowsNow = drawnRows(now, AREA);
    console.log(`      ${name}: drawn rows before ${JSON.stringify(rowsWas)}`);
    console.log(`      ${name}: drawn rows now    ${JSON.stringify(rowsNow)}`);
    // Before: Language title, list and button row, line, Program start title, four rows, line, Welcome screen title,
    // its box, line, Automatic update check title, its text. Now: everything up to the end of Program start, the
    // same rows at the same heights.
    const endOfStart = rowsNow.length ? rowsNow[rowsNow.length - 1][1] : AREA[1];
    const kept = rowsWas.filter((r) => r[1] <= endOfStart);
    check(`${name}: Language and Program start keep the same rows, at the same heights (the same order and spacing)`,
      JSON.stringify(kept) === JSON.stringify(rowsNow) && rowsNow.length >= 6,
      `${rowsNow.length} rows now, ${rowsWas.length} before, the last kept ending at y ${endOfStart}`);
    check(`${name}: below Program start nothing is drawn (no line, no Welcome screen, no Automatic update check)`,
      marked(now, [AREA[0], endOfStart, AREA[2], AREA[3]]) === 0 && rowsWas.length > rowsNow.length,
      `${marked(now, [AREA[0], endOfStart, AREA[2], AREA[3]])} pixels; ${rowsWas.length - rowsNow.length} rows of the page before are gone`);
    // The language row: the list where it was, and right of it, where the button was, nothing
    const langRow = rowsNow[1];
    const LIST_RIGHT = Number(process.env.LIST_RIGHT ?? 825);
    const listDiff = differing(now, was, [AREA[0], langRow[0], LIST_RIGHT, langRow[1]]);
    check(`${name}: the language list is drawn as before`, listDiff === 0, `${listDiff} pixels differ`);
    // Since item 7f3 (the user's decision of 2026-11-13) the tag's "Check for language updates" button is back right of
    // the list: there is a button there, drawn as on the page before item 2e2c2 (the real app's page)
    const RIGHT = [LIST_RIGHT, langRow[0], AREA[2], langRow[1]];
    const rightNow = marked(now, RIGHT);
    const rightWas = marked(was, RIGHT);
    const rightDiff = differing(now, was, RIGHT);
    check(`${name}: right of the language list, the "Check for language updates" button, drawn as before (item 7f3)`,
      rightNow > 0 && rightWas > 0 && rightDiff === 0, `${rightNow} pixels now, ${rightWas} before, ${rightDiff} differ`);
    const restDiff = differing(now, was, [AREA[0], langRow[1], AREA[2], endOfStart]);
    check(`${name}: from the language row to the end of Program start, the page is the same`, restDiff === 0, `${restDiff} pixels differ`);
  }
  // The settings written: the same MuseScore4.ini after OK and after Cancel as before the change
  for (const [name, file] of [['default', 'ini-ok.txt'], ['default', 'ini-cancel.txt'], ['font16', 'ini-ok.txt'], ['keys', 'ini-ok.txt'], ['change', 'ini-ok.txt']]) {
    const f = join(outDir, name, file);
    const g = join(beforeDir, name, file);
    if (!existsSync(f) || !existsSync(g)) continue;
    const now = readFileSync(f, 'utf8');
    const was = readFileSync(g, 'utf8');
    check(`${name}: the MuseScore4.ini kept (${file}) is the same as with the page before`, now === was,
      now === was ? `${now.split('\n').length} lines` : `now:\n${now}\nbefore:\n${was}`);
  }
  if (cases.includes('change')) {
    const ini = readFileSync(join(outDir, 'change', 'ini-ok.txt'), 'utf8');
    check('change: OK writes the real app\'s key for the choice (startup\\modeStart=1)', /startup\\modeStart=1/.test(ini), ini.replace(/\n/g, ' '));
  }
  if (cases.includes('keys')) {
    const ini = readFileSync(join(outDir, 'keys', 'ini-ok.txt'), 'utf8');
    check('keys: after OK the hidden settings are still there, as given (welcome screen off, update check on)',
      /welcomeDialogShowOnStartup=false/.test(ini) && /checkForUpdate=true/.test(ini), ini.split('\n').filter((l) => /welcome|checkFor/.test(l)).join(' '));
  }
}

writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
