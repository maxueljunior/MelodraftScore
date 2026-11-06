// Whether the settings survive a reload of the page, as they survive a restart of the real app
// (which keeps them in MuseScore4.ini). With a Chrome profile on disk: open a score, click each of the
// given points (by default: the playback settings menu, then "Enable count-in when playing"; the menu,
// then "Play repeats"; the metronome button), screenshot the menu, reload, open the score again,
// screenshot the menu. Prints the settings file the app wrote, what the browser keeps of it, and
// what is left in the old "emscripten_filesystem" database. Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/probe-settings-persist.mjs <score> <outDir> [x,y ...]
//   A point "menu" stands for the playback settings menu. --keep-profile leaves the profile on disk;
//   --seed-old-copy first writes a fake 1 MB file into "emscripten_filesystem", as a browser that
//   visited before item 1e has.
import { chromium } from '@playwright/test';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const [score, outDir, ...pointArgs] = args.filter((a) => !a.startsWith('--'));
const MENU = '676,85';
const points = (pointArgs.length ? pointArgs : ['menu', '818,313', 'menu', '767,184', '643,85'])
  .map((p) => (p === 'menu' ? MENU : p).split(',').map(Number));
const [gx, gy] = MENU.split(',').map(Number);
mkdirSync(outDir, { recursive: true });
const profile = join(outDir, 'profile');
rmSync(profile, { recursive: true, force: true });
const context = await chromium.launchPersistentContext(profile, {
  channel: 'chrome',
  viewport: { width: 1600, height: 1000 },
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const page = context.pages()[0] ?? await context.newPage();
const log = [];
page.on('console', (m) => { if (m.text().startsWith('[js]')) log.push(m.text()); });
const INI = '/home/web_user/.config/MuseScore/MuseScore4.ini';

const oldCopy = () => page.evaluate(() => new Promise((resolve) => {
  const request = indexedDB.open('emscripten_filesystem');
  request.onupgradeneeded = () => request.transaction.abort();
  request.onerror = () => resolve('no database');
  request.onsuccess = () => {
    const db = request.result;
    if (!db.objectStoreNames.contains('FILES')) { db.close(); resolve('no FILES store'); return; }
    const count = db.transaction('FILES').objectStore('FILES').count();
    count.onsuccess = () => { db.close(); resolve(`${count.result} file(s)`); };
  };
}));

async function open() {
  await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
  await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
  await page.waitForTimeout(1000);
  await page.locator('#file').setInputFiles(score);
  await page.waitForFunction((name) => document.querySelector('#status').textContent === name, basename(score));
  await page.waitForTimeout(3000);
}
const showMenu = async (name) => {
  await page.mouse.click(gx, gy);
  await page.waitForTimeout(1000);
  await page.screenshot({ path: join(outDir, `${name}.png`) });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
};
const state = (when) => page.evaluate(([ini, when]) => {
  let file = null;
  try { file = window.muapi.Module.FS.readFile(ini, { encoding: 'utf8' }); } catch { file = null; }
  const kept = Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith('kept-file:')).map((k) => [k, localStorage.getItem(k)]));
  return { when, file, kept };
}, [INI, when]);

if (flags.has('--seed-old-copy')) {
  // A page of the same origin that doesn't start the app, so nothing else holds the database
  await page.goto('http://localhost:8091/distr/config.js', { waitUntil: 'commit' });
  await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('emscripten_filesystem', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('FILES');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const tx = request.result.transaction('FILES', 'readwrite');
      tx.objectStore('FILES').put(new Uint8Array(1 << 20), 'sound/MS%20Basic.sf3');
      tx.oncomplete = () => { request.result.close(); resolve(); };
    };
  }));
  console.log(JSON.stringify({ oldCopySeeded: await oldCopy() }));
}

const results = [];
await open();
results.push(await state('first visit, opened'));
await page.mouse.click(800, 900);
await page.waitForTimeout(8000); // the first click starts audio; the menu opens after that settles
await showMenu('a-first-visit');
for (const [x, y] of points) {
  await page.mouse.click(x, y);
  await page.waitForTimeout(800);
}
await page.keyboard.press('Escape');
await showMenu('b-before-reload');
await page.waitForTimeout(1000);
results.push(await state('after the clicks'));
await open();
results.push(await state('after reload, opened'));
await page.mouse.click(800, 900);
await page.waitForTimeout(8000);
await showMenu('c-after-reload');
results.push({ oldCopy: await oldCopy() });
console.log(JSON.stringify(results, null, 1));
writeFileSync(join(outDir, 'console.txt'), log.join('\n'));
await context.close();
if (!flags.has('--keep-profile')) rmSync(profile, { recursive: true, force: true });
