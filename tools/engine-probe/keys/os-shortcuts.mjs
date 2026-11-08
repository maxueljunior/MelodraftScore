// Which of the editor's shortcuts reach the app when a user presses them, in Chrome with a window
// (item 5). Playwright's keys go straight to the page and never meet Chrome's own shortcuts, so each
// key here goes through the system (os-keys.ps1), as a user's keyboard does. For each one: the
// selection is put on a note (Ctrl+Home, N, C, Esc), the key is pressed, and the app's log says which action ran
// ("try call action: ..."). Also whether Chrome opened a tab or a window, or moved the focus away.
// Takes the keyboard for about a minute: don't type meanwhile.
// Expects `npm run dev:wasm` on port 8091.
// ONLY=<keys,keys> presses only those (for example ONLY=ctrl+equal,ctrl+minus,ctrl+0).
// Usage: node tools/engine-probe/keys/os-shortcuts.mjs <outDir> [score.mscz]
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [outArg, scoreArg] = process.argv.slice(2);
const outDir = resolve(outArg ?? '.cache/os-shortcuts');
const score = resolve(scoreArg ?? 'tests/fixtures/note-input/base.mscz');
const profile = join(outDir, 'profile');
rmSync(profile, { recursive: true, force: true });
mkdirSync(profile, { recursive: true });
const osKeys = fileURLToPath(new URL('./os-keys.ps1', import.meta.url));

// [keys through the system, the action the app should run]. Last, the ones Chrome may act on itself.
const SHORTCUTS = [
  ['ctrl+l', 'lyrics'],
  ['ctrl+k', 'chord-text'],
  ['ctrl+d', 'add-dynamic'],
  ['ctrl+e', 'expression-text'],
  ['ctrl+m', 'rehearsalmark-text'],
  ['ctrl+g', 'figured-bass'],
  ['alt+shift+t', 'tempo'],
  ['ctrl+shift+t', 'system-text'],
  ['shift+s', 'add-staccato'],
  ['shift+v', 'add-sforzato'],
  ['shift+n', 'add-tenuto'],
  ['shift+o', 'add-marcato'],
  ['ctrl+j', 'enh-current'],
  ['ctrl+r', 'reset'],
  ['ctrl+b', 'append-measure'],
  ['ctrl+a', 'notation-select-all'],
  ['f9', 'toggle-palettes'],
  ['f7', 'toggle-instruments'],
  ['f8', 'inspector'],
  ['ctrl+f9', 'palette-search'],
  ['ctrl+shift+i', 'note-input-repitch'],
  ['ctrl+t', 'staff-text'],
  // Item 5e: zoom, which Chrome also binds (page zoom)
  ['ctrl+equal', 'zoomin'],
  ['ctrl+minus', 'zoomout'],
  ['ctrl+0', 'zoom100'],
].filter(([keys]) => !process.env.ONLY || process.env.ONLY.split(',').includes(keys));

const results = [];
const context = await chromium.launchPersistentContext(profile, { channel: 'chrome', headless: false, viewport: { width: 1600, height: 1000 } });
const page = context.pages()[0] ?? await context.newPage();
const logFile = join(outDir, 'console.log');
writeFileSync(logFile, '');
page.on('console', (m) => appendFileSync(logFile, `[${m.type()}] ${m.text()}\n`));
await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
await page.waitForTimeout(1500);
await page.locator('#file').setInputFiles(score);
await page.waitForFunction((n) => document.querySelector('#status').textContent === n, basename(score));
await page.waitForTimeout(3000);

const os = (keys) => {
  try {
    return execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', osKeys, 'Google Chrome', 'none', keys, '-focus', 'Notavia - Google Chrome'], { encoding: 'utf8' });
  } catch (e) {
    return `${e.stdout ?? ''}${e.stderr ?? ''}${e.message}`;
  }
};
const actionsSince = (offset) => [...readFileSync(logFile, 'utf8').slice(offset).matchAll(/try call action: (\S+?)(?:\u001b|\s|$)/g)].map((m) => m[1]);

const baseZoom = await page.evaluate(() => window.devicePixelRatio);
for (const [keys, action] of SHORTCUTS) {
  if (page.isClosed()) break;
  await page.bringToFront();
  await page.locator('#screen canvas').first().focus().catch(() => {});
  for (const k of ['Escape', 'Escape', 'Control+Home', 'n', 'c', 'Escape']) {
    await page.keyboard.press(k);
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(500);
  const offset = readFileSync(logFile, 'utf8').length;
  const pagesBefore = context.pages().length;
  const pressed = os(keys);
  await page.waitForTimeout(1500);
  const ran = actionsSince(offset);
  const entry = {
    keys,
    action,
    reached: ran.includes(action),
    ran,
    newTabs: context.pages().length - pagesBefore,
    front: pressed.split('\n')[0].replace('front: ', '').trim(),
    pressed: pressed.includes('pressed'),
    // Chrome's own page zoom changes the page's pixel ratio
    pageZoom: await page.evaluate(() => window.devicePixelRatio).catch(() => null),
  };
  results.push(entry);
  console.log(`${entry.reached ? 'REACHED' : 'MISSED '}  ${keys} -> ${action}  ran=[${ran.join(', ')}]${entry.newTabs ? `  +${entry.newTabs} tab` : ''}${entry.pageZoom !== baseZoom ? `  page zoom ${entry.pageZoom}` : ''}${entry.pressed ? '' : `  (${pressed.trim()})`}`);
  await page.screenshot({ path: join(outDir, `${keys.replace(/\+/g, '-')}.png`) }).catch(() => {});
  // Close what the key opened: a tab Chrome opened, or the app's dialog or text editing
  for (const p of context.pages()) if (p !== page) await p.close().catch(() => {});
  if (!page.isClosed()) {
    await page.bringToFront();
    for (const k of ['Escape', 'Escape']) {
      await page.keyboard.press(k).catch(() => {});
      await page.waitForTimeout(300);
    }
    // F9, F7 and F8 hide panels: press them again through the app
    if (entry.reached && ['toggle-palettes', 'toggle-instruments', 'inspector'].includes(action)) os(keys);
  }
}

writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 2));
await context.close();
const missed = results.filter((r) => !r.reached);
console.log(`\n${results.length - missed.length} of ${results.length} reached the app; missed: ${missed.map((r) => r.keys).join(', ') || 'none'}`);
