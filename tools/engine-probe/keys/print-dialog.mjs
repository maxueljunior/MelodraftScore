// File > Print with Chrome's real print dialog (item 2d), as a user sees it: Chrome with a window and no
// kiosk printing; the destination in the profile is "Save as PDF", so the dialog never starts on a
// printer, and nothing is printed: the dialog is closed with Esc. Keys go through the system
// (os-keys.ps1), since a page's scripts can't reach the browser's dialog. Checks that the dialog
// opens with the score's pages and name, and that after Esc the keys reach the app again (Ctrl+P again).
// Takes the keyboard for a few seconds: don't type meanwhile.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/print-dialog.mjs <outDir> <score.mscz>
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [outArg, scoreArg] = process.argv.slice(2);
const outDir = resolve(outArg ?? '.cache/print/dialog');
const score = resolve(scoreArg ?? '.cache/print/fixtures/base.mscz');
const profile = join(outDir, 'profile');
rmSync(profile, { recursive: true, force: true });
mkdirSync(join(profile, 'Default'), { recursive: true });
const osKeys = fileURLToPath(new URL('./os-keys.ps1', import.meta.url));

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

writeFileSync(join(profile, 'Default', 'Preferences'), JSON.stringify({
  printing: {
    print_preview_sticky_settings: {
      appState: JSON.stringify({ version: 2, recentDestinations: [{ id: 'Save as PDF', origin: 'local', account: '' }], selectedDestinationId: 'Save as PDF' }),
    },
  },
}));

const context = await chromium.launchPersistentContext(profile, { channel: 'chrome', headless: false, viewport: { width: 1600, height: 1000 } });
await context.addInitScript(() => {
  const fileHandle = async (name) => (await navigator.storage.getDirectory()).getFileHandle(name, { create: true });
  window.__writeFile = async (name, bytes) => {
    const writable = await (await fileHandle(name)).createWritable();
    await writable.write(new Uint8Array(bytes));
    await writable.close();
  };
  window.showOpenFilePicker = async () => [await fileHandle(window.__nextOpen)];
});
const page = context.pages()[0] ?? await context.newPage();
await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
await page.waitForTimeout(1500);
await page.evaluate(() => {
  window.__prints = [];
  const Module = window.muapi.Module;
  const print = Module.printScorePdf;
  Module.printScorePdf = (data, docName, pageCount) => {
    window.__prints.push({ docName, pageCount });
    return print(data, docName, pageCount);
  };
});
const name = basename(score);
await page.evaluate(([n, bytes]) => window.__writeFile(n, bytes), [name, [...readFileSync(score)]]);
await page.evaluate((n) => { window.__nextOpen = n; }, name);
await page.locator('#open').click();
await page.waitForTimeout(4000);
await page.bringToFront();
await page.locator('#screen canvas').first().focus();

const os = (shot, keys) => {
  try {
    return execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', osKeys, 'Google Chrome', shot, keys], { encoding: 'utf8' });
  } catch (e) {
    return `${e.stdout ?? ''}${e.stderr ?? ''}${e.message}`;
  }
};
const prints = () => page.evaluate(() => window.__prints.length);

await page.keyboard.press('Control+p');
await page.waitForTimeout(5000);
const docName = await page.evaluate(() => window.__prints[0]?.docName);
const first = os(join(outDir, 'print-dialog.png'), '');
check('Ctrl+P opens the print dialog, the window named after the score', first.includes(`front: ${docName}`), first.trim().split('\n')[0]);
console.log(os('none', 'esc').trim());
await page.waitForTimeout(1500);

const again = os('none', 'ctrl+p');
await page.waitForTimeout(5000);
check('after Esc, Ctrl+P from the keyboard reaches the app again', (await prints()) === 2, again.trim().split('\n').at(-1));
os(join(outDir, 'print-dialog-again.png'), 'esc');
await page.waitForTimeout(1500);
os('none', 'shift');
await page.waitForTimeout(500);
check('then the page has its own title back', (await page.title()) === 'Score Editor (WebAssembly)', await page.title());

await context.close();
writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
