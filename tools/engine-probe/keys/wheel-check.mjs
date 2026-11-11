// The mouse wheel (2026-11-11): what a turn of a real mouse wheel does in the web version, sent through the system
// (os-keys.ps1 wheel:), as a user's mouse does: Playwright's mouse.wheel() goes straight to the page with deltas
// it chooses, not the ones Chrome makes from the system's wheel message.
//   events   a plain page that lists each wheel event Chrome gives it (deltaX/Y, deltaMode, wheelDeltaY, ctrlKey)
//            for one notch up and down, with Ctrl, with Shift, and for smaller turns (40 and 15, as a touchpad's)
//   app      the app with a score: Ctrl+wheel notches, wheel notches, Shift+wheel and a third of a notch, each read
//            back from what the app says it did (globalThis.parityWheel.last, overlay notationviewinputcontroller.cpp),
//            with screenshots, against the real app with the same turns (keys/editor/wheel-real.txt)
// The browser window has no viewport emulation: with it, Chrome scales the deltas (125 instead of 100 at 125 %).
// Takes the mouse and keyboard for about a minute: don't use them meanwhile.
// Expects `npm run dev:wasm` on port 8091 (only for "app").
// Usage: node tools/engine-probe/keys/wheel-check.mjs <outDir> [events|app] [score.mscz]
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [outArg, part = 'events', scoreArg] = process.argv.slice(2);
const outDir = resolve(outArg ?? '.cache/wheel-check');
const score = resolve(scoreArg ?? 'tests/fixtures/editor/real-keys.mscz');
mkdirSync(outDir, { recursive: true });
const profile = join(outDir, `profile-${part}`);
rmSync(profile, { recursive: true, force: true });
const osKeys = fileURLToPath(new URL('./os-keys.ps1', import.meta.url));

const context = await chromium.launchPersistentContext(profile, { channel: 'chrome', headless: false, viewport: null, args: ['--window-size=1600,1100', '--window-position=0,0'] });
const page = context.pages()[0] ?? await context.newPage();
const logFile = join(outDir, `${part}-console.log`);
writeFileSync(logFile, '');
page.on('console', (m) => appendFileSync(logFile, `[${m.type()}] ${m.text()}\n`));

const results = [];
let failures = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failures++;
  results.push({ name, ok, detail });
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

// Window coordinates (physical pixels) of a point of the page given in CSS pixels
const toWindow = async ([x, y]) => page.evaluate(([cx, cy]) => {
  const r = window.devicePixelRatio;
  const chromeTop = window.outerHeight - window.innerHeight;
  return [Math.round(cx * r), Math.round((cy + chromeTop) * r)];
}, [x, y]);

const title = await (async () => {
  if (part === 'events') {
    await page.setContent('<title>wheel probe</title><body style="height:3000px;margin:0">wheel probe</body>');
    await page.evaluate(() => {
      window.wheelEvents = [];
      window.addEventListener('wheel', (e) => {
        window.wheelEvents.push({ deltaX: e.deltaX, deltaY: e.deltaY, deltaMode: e.deltaMode, wheelDeltaY: e.wheelDeltaY, wheelDelta: e.wheelDelta, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey });
        e.preventDefault();
      }, { passive: false });
    });
    return 'wheel probe';
  }
  await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
  await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
  await page.waitForTimeout(1500);
  await page.locator('#file').setInputFiles(score);
  await page.waitForFunction((n) => document.querySelector('#status').textContent === n, basename(score));
  await page.waitForTimeout(3000);
  return 'Notavia';
})();

const os = (keys) => {
  try {
    return execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', osKeys, 'Google Chrome', 'none', keys, '-focus', `${title}.*Google Chrome`], { encoding: 'utf8' });
  } catch (e) {
    return `${e.stdout ?? ''}${e.stderr ?? ''}${e.message}`;
  }
};
const ratio = await page.evaluate(() => window.devicePixelRatio);
console.log(`devicePixelRatio ${ratio}`);

if (part === 'events') {
  const [wx, wy] = await toWindow([800, 500]);
  const turns = [['up', 120, ''], ['down', -120, ''], ['ctrl up', 120, 'ctrl'], ['ctrl down', -120, 'ctrl'], ['shift down', -120, 'shift'], ['small 40', -40, ''], ['small 15', -15, ''], ['ctrl small 15', 15, 'ctrl']];
  const seen = [];
  for (const [name, delta, mod] of turns) {
    await page.bringToFront();
    await page.evaluate(() => { window.wheelEvents = []; });
    const out = os(`wheel:${wx},${wy}:${delta}${mod ? `:${mod}` : ''}`);
    await page.waitForTimeout(500);
    const events = await page.evaluate(() => window.wheelEvents);
    seen.push({ name, delta, mod, events, os: out.trim() });
    console.log(`${name.padEnd(14)} system ${String(delta).padStart(5)}  ->  ${JSON.stringify(events)}`);
  }
  writeFileSync(join(outDir, 'events.json'), JSON.stringify({ devicePixelRatio: ratio, seen }, null, 1));
  const notch = seen.find((s) => s.name === 'down')?.events[0];
  check('one notch reaches the page as one wheel event', seen.filter((s) => s.mod !== 'ctrl').every((s) => s.events.length === 1), seen.map((s) => s.events.length).join(','));
  check('a notch has wheelDeltaY 120 (the system\'s own unit)', notch && Math.abs(notch.wheelDeltaY) === 120, JSON.stringify(notch));
}

if (part === 'app') {
  // The score's middle; what the app did with each turn, as it reports it (globalThis.parityWheel.last, overlay
  // notationviewinputcontroller.cpp): kind zoom (a = zoom before, b = after), scroll (a = dx, b = dy, c = the view's
  // height) or sideways (a = how far, c = the view's width), and the angle delta it used
  const center = await toWindow([900, 450]);
  const turn = async (name, delta, mod) => {
    await page.bringToFront();
    await page.evaluate(() => { if (globalThis.parityWheel) globalThis.parityWheel.last = null; });
    os(`wheel:${center[0]},${center[1]}:${delta}${mod ? `:${mod}` : ''}`);
    await page.waitForTimeout(700);
    await page.screenshot({ path: join(outDir, `app-${name}.png`) });
    const last = await page.evaluate(() => globalThis.parityWheel?.last ?? null);
    console.log(`${name.padEnd(16)} ${JSON.stringify(last)}`);
    return last;
  };
  await page.screenshot({ path: join(outDir, 'app-start.png') });
  const all = {};
  const TURNS = [['ctrl-up-1', 120, 'ctrl'], ['ctrl-up-2', 120, 'ctrl'], ['ctrl-down-1', -120, 'ctrl'], ['ctrl-down-2', -120, 'ctrl'],
    ['down-1', -120, ''], ['down-2', -120, ''], ['up-1', 120, ''], ['shift-down-1', -120, 'shift'], ['ctrl-part-40', -40, 'ctrl']];
  for (const [name, delta, mod] of TURNS) all[name] = await turn(name, delta, mod);
  writeFileSync(join(outDir, 'app.json'), JSON.stringify(all, null, 1));
  // The real app on Windows, with the same turns (keys/editor/wheel-real.txt): 100 % -> 112 -> 126 -> 112 -> 100 %,
  // and 96 % for a third of a notch down; one notch with no key scrolls by a tenth of the view's height
  // The view's scaling is not the zoom percentage (100 % is 1/12 here): percentages of the scaling at the start
  const base = all['ctrl-up-1']?.a;
  const pct = (v) => Math.round((v / base) * 100);
  const z = (name) => all[name]?.kind === 'zoom' ? all[name] : null;
  check('Ctrl + one notch up zooms in by 2^(1/6), as the real app', z('ctrl-up-1') && Math.abs(z('ctrl-up-1').b / z('ctrl-up-1').a - 2 ** (1 / 6)) < 0.002, JSON.stringify(all['ctrl-up-1']));
  const seq = ['ctrl-up-1', 'ctrl-up-2', 'ctrl-down-1', 'ctrl-down-2'].map((n) => z(n) && pct(z(n).b));
  check('the zoom goes 100 -> 112 -> 126 -> 112 -> 100 %, as in the real app', seq.join() === '112,126,112,100', seq.join());
  check('Ctrl + a third of a notch down: 96 %, as in the real app', z('ctrl-part-40') && pct(z('ctrl-part-40').b) === 96, JSON.stringify(all['ctrl-part-40']));
  const down = all['down-1'];
  check('a notch with no key scrolls by a tenth of the view\'s height', down?.kind === 'scroll' && down.a === 0 && Math.abs(down.b + Math.max(2, down.c / 10)) <= 1, JSON.stringify(down));
  const up = all['up-1'];
  check('a notch up scrolls back the same', up?.kind === 'scroll' && Math.abs(up.b + down?.b) <= 1, JSON.stringify(up));
  const side = all['shift-down-1'];
  check('Shift + a notch scrolls sideways by the same amount', side?.kind === 'sideways' && Math.abs(Math.abs(side.a) - Math.abs(down?.b)) <= 1, JSON.stringify(side));
  check('the angle delta of a notch is 120, the system\'s', Math.abs(all['ctrl-up-1']?.angleY) === 120 && all['down-1']?.angleY === -120, `${all['ctrl-up-1']?.angleY}, ${all['down-1']?.angleY}`);
  check('Chrome\'s own page zoom did not change', await page.evaluate(() => window.devicePixelRatio) === ratio);
}

writeFileSync(join(outDir, `${part}-results.json`), JSON.stringify(results, null, 1));
await context.close();
console.log(`\n${results.length - failures} of ${results.length}`);
process.exit(failures ? 1 : 0);
