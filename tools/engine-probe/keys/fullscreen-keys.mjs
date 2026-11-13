// View > Full screen (F11) and the keys the page takes in full screen (item 2f2), in Chrome with a window,
// with every key and the full screen itself through the system (os-keys.ps1), as a user's keyboard does.
//
// Chrome makes a page's full screen fill only the tab while a DevTools client (Playwright) is attached,
// and then it also keeps Ctrl+T and the others. So Chrome is started here on its own, with a debugging
// port: Playwright attaches only to open the score and to look (state, the app's log, screenshots), and
// detaches before each key. The app's log is kept in the page (an init script), to be read after.
//
// Steps: F11 (in), the keys Chrome keeps for itself otherwise (each on a selected note: Ctrl+T staff
// text, Ctrl+3 triplet, Ctrl+PgDn next page, Esc, Ctrl+N new score, Ctrl+W close), F11 (out), View >
// Full screen in and out (the menu by a click, the item by Enter), and Esc held down (out, by
// the browser). Screenshots of the page and of the whole screen, and the View menu with its check mark.
// Takes the keyboard for about two minutes: don't type meanwhile.
// Expects `npm run dev:wasm` on port 8091. Port 9333 must be free.
// Usage: node tools/engine-probe/keys/fullscreen-keys.mjs <outDir> [score.mscz]
import { chromium } from '@playwright/test';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [outArg, scoreArg] = process.argv.slice(2);
const outDir = resolve(outArg ?? '.cache/fullscreen-keys');
const score = resolve(scoreArg ?? 'tests/fixtures/note-input/base.mscz');
const profile = join(outDir, 'profile');
rmSync(outDir, { recursive: true, force: true });
mkdirSync(profile, { recursive: true });
const osKeys = fileURLToPath(new URL('./os-keys.ps1', import.meta.url));
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9333;
const TITLE = 'Notavia - Google Chrome';
// The page's View menu, in page coordinates (the same in and out of full screen: the page's own bar is at the top)
const VIEW_MENU = [97, 55];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const os = (keys, shot = 'none') => {
  try {
    return execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', osKeys, TITLE, shot, keys, '-focus', TITLE], { encoding: 'utf8' });
  } catch (e) {
    return `${e.stdout ?? ''}${e.stderr ?? ''}${e.message}`;
  }
};
const pressed = (out) => /^pressed/m.test(out);

// Started with the page, so that the keyboard focus is in the page and not in the address bar
const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
  // ?firstlaunch=0 (item 7d): a Chrome without automation would show "Getting started" over the page at this first visit
  '--window-size=1600,1000', 'http://localhost:8091/?firstlaunch=0'], { stdio: 'ignore' });
await sleep(3000);

let browser = null;
let page = null;
async function attach() {
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  const pages = browser.contexts()[0].pages();
  // The page the score was opened in (Ctrl+N opens another one, at the same address)
  page = pages[0];
  for (const p of pages) if (await p.evaluate(() => window.__parityMain === true).catch(() => false)) page = p;
  return browser.contexts()[0];
}
async function detach() {
  await browser?.close().catch(() => {});
  browser = null;
  page = null;
}

// The app's log, kept in the page: the actions it ran and the full screen it was told about
let context = await attach();
await context.addInitScript(() => {
  window.__parityLog = [];
  for (const level of ['log', 'info', 'warn', 'error']) {
    const original = console[level].bind(console);
    console[level] = (...args) => {
      const text = args.map(String).join(' ');
      if (/try call action|full screen|\[js\]/.test(text)) window.__parityLog.push(text.replace(/\u001b\[[0-9;]*m/g, ''));
      original(...args);
    };
  }
});
await page.reload({ waitUntil: 'commit' });
await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
await page.waitForTimeout(1500);
await page.locator('#file').setInputFiles(score);
await page.waitForFunction((n) => document.querySelector('#status').textContent === n, basename(score));
await page.waitForTimeout(3000);
await page.screenshot({ path: join(outDir, '00-start.png') });
await page.mouse.click(...VIEW_MENU);
await page.waitForTimeout(800);
await page.screenshot({ path: join(outDir, '01-view.png') });
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
let logRead = await page.evaluate(() => { window.__parityMain = true; return window.__parityLog.length; });
await detach();

const results = [];
// Attaches, reads what happened since the last look, takes a screenshot (and the View menu), detaches
async function look(name, { menu = false } = {}) {
  await sleep(1200);
  const ctx = await attach();
  const state = await page.evaluate((from) => ({
    fullScreen: Boolean(document.fullscreenElement),
    size: `${innerWidth}x${innerHeight}`,
    screen: `${screen.width}x${screen.height}`,
    log: window.__parityLog.slice(from),
    logLength: window.__parityLog.length,
    title: document.title,
  }), logRead);
  logRead = state.logLength;
  const actions = state.log.map((l) => l.match(/try call action: (\S+)/)?.[1]).filter(Boolean);
  const told = state.log.map((l) => l.match(/full screen: (\d)/)?.[1]).filter(Boolean);
  await page.screenshot({ path: join(outDir, `${name}.png`) });
  if (menu) {
    await page.mouse.click(...VIEW_MENU);
    await page.waitForTimeout(800);
    await page.screenshot({ path: join(outDir, `${name}-view.png`) });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }
  const tabs = ctx.pages().length;
  for (const p of ctx.pages()) if (p !== page) await p.close().catch(() => {});
  await detach();
  return { name, fullScreen: state.fullScreen, size: state.size, screen: state.screen, actions, told, tabs };
}
function report(entry, ok, extra = '') {
  entry.ok = ok;
  results.push(entry);
  console.log(`${ok ? 'OK  ' : 'FAIL'}  ${entry.name}: full screen ${entry.fullScreen}, ${entry.size} of ${entry.screen}, actions [${entry.actions.join(', ')}], told [${entry.told.join(', ')}], tabs ${entry.tabs}${extra}`);
}
const fills = (e) => e.size === e.screen;

// 1. F11 goes to full screen: the page fills the screen, and the app's check mark follows
let out = os('f11');
await sleep(1500);
os('', join(outDir, '02-f11-screen.png'));
let e = await look('02-f11', { menu: true });
report(e, pressed(out) && e.fullScreen && fills(e) && e.actions.includes('fullscreen') && e.told.includes('1'));

// 2. The keys Chrome keeps for itself out of full screen, each on a selected note
const KEYS = [
  ['ctrl+t', 'staff-text'],
  ['ctrl+3', 'triplet'],
  ['ctrl+pgdown', 'page-next'],
  ['esc', 'action://cancel'],
  ['ctrl+w', 'file-close'],
  ['ctrl+n', 'file-new'],
];
for (const [keys, action] of KEYS) {
  os('esc esc ctrl+home n c esc');
  await sleep(500);
  await look(`skip-${keys}`); // the prelude's own actions
  out = os(keys);
  e = await look(`03-${keys.replace(/\+/g, '-')}`);
  const stillFull = e.fullScreen;
  // Ctrl+N opens a new tab for the new score (the app's File > New with a score open), which leaves full screen
  report(e, pressed(out) && e.actions.includes(action) && (stillFull || action === 'file-new'), ` (${action})`);
  // Close what the key opened: the staff text being edited, the question of Close, the New score dialog
  os('esc esc');
  await sleep(300);
  if (!stillFull) {
    os('f11');
    await sleep(1500);
  }
}
await look('skip-before-out');

// 3. F11 again leaves full screen (Chrome takes F11 in full screen; the page tells the app)
out = os('f11');
e = await look('04-f11-out', { menu: true });
report(e, pressed(out) && !e.fullScreen && e.told.includes('0'));

// 4. View > Full screen, in and out: the menu by a click (Playwright), its item by the keyboard (Enter: the menu opens with the first item, Full screen, focused).
// Chrome is brought to the front first: if it is behind another window, the page loses the focus when
// Playwright detaches, and Qt closes the menu. (Alt+V does not open the View menu on the web: the menu
// bar's Alt navigation is not there yet.)
for (const [name, want] of [['05-menu-in', true], ['06-menu-out', false]]) {
  os('');
  await attach();
  await page.mouse.click(...VIEW_MENU);
  await page.waitForTimeout(800);
  await detach();
  out = os('enter');
  await sleep(1500);
  if (want) os('', join(outDir, `${name}-screen.png`));
  e = await look(name, { menu: true });
  report(e, pressed(out) && e.fullScreen === want && e.actions.includes('fullscreen') && e.told.includes(want ? '1' : '0') && (!want || fills(e)));
}

// 5. Esc held down leaves full screen (the browser's way out); a short Esc stayed with the app (step 2)
os('f11');
await sleep(1500);
await look('skip-in-again');
out = os('hold:esc:2600');
e = await look('07-esc-held', { menu: true });
report(e, pressed(out) && !e.fullScreen && e.told.includes('0'));

writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 2));
await detach();
chrome.kill();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} of ${results.length} as expected; failed: ${failed.map((r) => r.name).join(', ') || 'none'}`);
