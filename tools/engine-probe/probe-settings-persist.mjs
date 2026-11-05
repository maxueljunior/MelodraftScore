// Whether the playback options survive a reload of the page, as they survive a restart of the real
// app (which keeps them in MuseScore4.ini). With a Chrome profile on disk: open a score, turn the
// count-in on in the playback settings menu, screenshot the menu, reload, open the score again,
// screenshot the menu. Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/probe-settings-persist.mjs <score> <outDir> [menu x,y] [item x,y]
import { chromium } from '@playwright/test';
import { mkdirSync, rmSync } from 'node:fs';
import { basename, join } from 'node:path';

const [score, outDir, menuAt = '482,85', itemAt = '624,313'] = process.argv.slice(2);
const [gx, gy] = menuAt.split(',').map(Number);
const [x, y] = itemAt.split(',').map(Number);
mkdirSync(outDir, { recursive: true });
const profile = join(outDir, 'profile');
rmSync(profile, { recursive: true, force: true });
const context = await chromium.launchPersistentContext(profile, {
  channel: 'chrome',
  viewport: { width: 1600, height: 1000 },
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const page = context.pages()[0] ?? await context.newPage();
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
await open();
await page.mouse.click(800, 900);
await page.waitForTimeout(8000); // the first click starts audio; the menu opens after that settles
await page.mouse.click(gx, gy);
await page.waitForTimeout(800);
await page.mouse.click(x, y);
await page.waitForTimeout(800);
await showMenu('a-before-reload');
// The app's files live in the page's memory unless they are synced somewhere; give it time.
await page.waitForTimeout(3000);
await open();
await page.mouse.click(800, 900);
await page.waitForTimeout(8000); // the first click starts audio; the menu opens after that settles
await showMenu('b-after-reload');
const storage = await page.evaluate(async () => ({
  localStorage: Object.keys(localStorage),
  indexedDB: indexedDB.databases ? (await indexedDB.databases()).map((d) => d.name) : null,
}));
console.log(JSON.stringify(storage));
await context.close();
rmSync(profile, { recursive: true, force: true });
