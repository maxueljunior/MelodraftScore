// Keeps one page of the WebAssembly version open in real Chrome and runs steps sent to it, so that a
// long flow can be explored a few steps at a time without loading the app again (item 5).
// Steps go in <dir>/cmd.txt, one batch at a time; the session runs them, writes <dir>/done.txt with the
// batch number, and writes screenshots to <dir>. The same steps as probe-playback.mjs:
//   key:<key>  type:<text>  click:<x>,<y>  dblclick:<x>,<y>  rclick:<x>,<y>  sclick:<x>,<y> (Shift+click)  move:<x>,<y>
//   drag:<x1>,<y1>:<x2>,<y2>  wait:<ms>  shot:<name>  open:<file>  save:<name>  eval:<js>  reload  quit
// LANG_CODE=<code> (such as pt-BR) gives the browser that language (navigator.languages), as a system language would.
// QUERY=<query> adds it to the address (item 2f4: QUERY=scale=1 keeps a touch screen at the desktop size).
// Phones and tablets (item 6), in Chrome's emulation: DEVICE=phone, phone-land, tablet, tablet-land, tab or tab-land
// (tab: the Android tablet of item 4b)
// gives that screen with touch, and CPU=<rate> slows the processor. Touch steps, sent as touch events:
//   tap:<x>,<y>  dtap:<x>,<y> (double tap)  hold:<x>,<y>[,<ms>] (press and hold, 800 ms by default)
//   swipe:<x1>,<y1>:<x2>,<y2> (one finger)  slide:<x1>,<y1>:<x2>,<y2> (one finger, held still before lifting: no flick)  pinch:<x>,<y>:<from>:<to> (two fingers, the distance between them)
//   pan2:<x1>,<y1>:<x2>,<y2> (two fingers moved together)  focus (what has the keyboard focus, for the on-screen keyboard)
//   ime:<text> (text as an on-screen keyboard sends it, without key presses)
// Pen steps (item 7c, Chrome only), sent as a pen's pointer events (pen-input.mjs): pen:<x>,<y> (a tap of the tip)
//   penhold:<x>,<y>[,<ms>]  pendrag:<x1>,<y1>:<x2>,<y2>  penhover:<x>,<y> (held over the screen)  penright:<x>,<y> (a tap with the side button)
// With no save picker, Ctrl+S ends in a download, which save: keeps as <name>.mscz.
// Item 4c: ENGINE=webkit runs the steps in Playwright's WebKit (Safari's engine, its Windows build) instead of
// Chrome; PLATFORM=mac also gives the page a Mac's user agent and navigator.platform ("MacIntel", what Safari
// on a Mac and on an iPad says), and then a key with Control is pressed with Command (Meta), as on a Mac. In
// WebKit, touches go through its own protocol, and there is no clipboard permission nor CPU=.
// Expects `npm run dev:wasm` on port 8091.
// With <steps file>, runs the steps in it once (one per line) and ends: a scripted run of the same steps.
// Usage: node tools/engine-probe/keys/web-session.mjs <dir> [steps file]
import { chromium, webkit } from '@playwright/test';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { penInput } from './pen-input.mjs';

const dir = resolve(process.argv[2] ?? '.cache/web-session');
const stepsFile = process.argv[3] && resolve(process.argv[3]);
mkdirSync(dir, { recursive: true });
const cmdFile = join(dir, 'cmd.txt');
const doneFile = join(dir, 'done.txt');
const logFile = join(dir, 'console.log');
writeFileSync(logFile, '');
writeFileSync(doneFile, 'starting');

const WEBKIT = process.env.ENGINE === 'webkit';
const MAC = process.env.PLATFORM === 'mac';
const browser = WEBKIT
  ? await webkit.launch({ headless: process.env.HEADED !== '1' })
  : await chromium.launch({
    channel: 'chrome',
    headless: process.env.HEADED !== '1',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
  });
// A Mac's Safari, which an iPad's also says it is (item 4c)
const MAC_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15';
const macKey = (key) => (MAC ? key.replace(/\bControl\+/g, 'Meta+') : key);
// iPhone 15 (393×852 at 3×) and iPad (10th generation, 820×1180 at 2×), in CSS pixels.
const DEVICES = {
  phone: { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3 },
  'phone-land': { viewport: { width: 852, height: 393 }, deviceScaleFactor: 3 },
  tablet: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2 },
  'tablet-land': { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2 },
  // Item 4b: an Android tablet, the Galaxy Tab S9 of Playwright's list (640×1024 at 2.5), the smallest tablet in it
  tab: { viewport: { width: 640, height: 1024 }, deviceScaleFactor: 2.5 },
  'tab-land': { viewport: { width: 1024, height: 640 }, deviceScaleFactor: 2.5 },
};
const device = DEVICES[process.env.DEVICE];
if (process.env.DEVICE && !device) throw new Error(`unknown DEVICE ${process.env.DEVICE}`);
const locale = process.env.LANG_CODE || undefined;
const ua = MAC ? { userAgent: MAC_UA } : {};
const context = await browser.newContext(device
  ? { ...device, isMobile: true, hasTouch: true, acceptDownloads: true, locale, ...ua }
  : { viewport: { width: 1600, height: 1000 }, acceptDownloads: true, locale, ...ua });
if (!WEBKIT) await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8091' });
if (MAC) {
  await context.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'MacIntel', configurable: true });
  });
}
await context.addInitScript(() => {
  delete window.showSaveFilePicker;
  window.showSaveFilePicker = undefined;
});
const page = await context.newPage();
page.on('console', (m) => appendFileSync(logFile, `[${m.type()}] ${m.text()}\n`));
page.on('pageerror', (e) => appendFileSync(logFile, `[pageerror] ${process.env.STACK === '1' ? e.stack : e.message}\n`));
page.on('crash', () => appendFileSync(logFile, '[crash]\n'));
const cdp = WEBKIT ? null : await context.newCDPSession(page);
if (cdp && Number(process.env.CPU) > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.CPU) });

// Touch events through DevTools, as a touch screen sends them. Each point is [x, y]. In WebKit (item 4c), through
// its own protocol; a touchEnd there needs the lifted points.
let lastTouch = [];
const proxy = WEBKIT ? page._connection.toImpl(page).delegate._pageProxySession : null;
const touch = (type, points) => {
  if (proxy) {
    const sent = type === 'touchEnd' ? lastTouch : points;
    if (type !== 'touchEnd') lastTouch = points;
    return proxy.send('Input.dispatchTouchEvent', { type, touchPoints: sent.map(([x, y], id) => ({ x: Math.round(x), y: Math.round(y), id })) });
  }
  return cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: points.map(([x, y], id) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 })),
  });
};
async function touchMove(from, to, steps = 12, stepMs = 16, holdMs = 0) {
  await touch('touchStart', from);
  for (let i = 1; i <= steps; i++) {
    await touch('touchMove', from.map(([x, y], k) => [x + ((to[k][0] - x) * i) / steps, y + ((to[k][1] - y) * i) / steps]));
    await page.waitForTimeout(stepMs);
  }
  if (holdMs) await page.waitForTimeout(holdMs);
  await touch('touchEnd', []);
}
const nums = (text) => text.split(',').map(Number);
const pen = cdp ? penInput(cdp, page) : null;
await page.goto(`http://localhost:8091/${process.env.QUERY ? `?${process.env.QUERY}` : ''}`, { waitUntil: 'commit' });
await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
await page.waitForTimeout(1500);
writeFileSync(doneFile, '0');

let batch = 0;
let last = '';
for (;;) {
  await page.waitForTimeout(250);
  const source = stepsFile && batch === 0 ? stepsFile : cmdFile;
  if (stepsFile && batch > 0) break;
  if (!existsSync(source)) continue;
  const text = readFileSync(source, 'utf8');
  if (text === last || !text.trim()) continue;
  last = text;
  batch++;
  const results = [];
  let quit = false;
  for (const step of text.split('\n').map((s) => s.trim()).filter((s) => s && !s.startsWith('#'))) {
    const [kind, ...rest] = step.split(':');
    const arg = rest.join(':');
    try {
      if (kind === 'key') await page.keyboard.press(macKey(arg));
      else if (kind === 'type') await page.keyboard.type(arg, { delay: 40 });
      else if (kind === 'click') await page.mouse.click(...arg.split(',').map(Number));
      else if (kind === 'dblclick') await page.mouse.dblclick(...arg.split(',').map(Number));
      else if (kind === 'rclick') await page.mouse.click(...arg.split(',').map(Number), { button: 'right' });
      else if (kind === 'sclick') {
        await page.keyboard.down('Shift');
        await page.mouse.click(...arg.split(',').map(Number));
        await page.keyboard.up('Shift');
      }
      else if (kind === 'tap') {
        await touch('touchStart', [nums(arg)]);
        await page.waitForTimeout(60);
        await touch('touchEnd', []);
      } else if (kind === 'dtap') {
        for (let i = 0; i < 2; i++) {
          await touch('touchStart', [nums(arg)]);
          await page.waitForTimeout(50);
          await touch('touchEnd', []);
          await page.waitForTimeout(120);
        }
      } else if (kind === 'hold') {
        const [x, y, ms = 800] = nums(arg);
        await touch('touchStart', [[x, y]]);
        await page.waitForTimeout(ms);
        await touch('touchEnd', []);
      } else if (kind === 'swipe') {
        const [a, b] = arg.split(':').map(nums);
        await touchMove([a], [b]);
      } else if (kind === 'slide') {
        // A finger moved and held still before it lifts: no flick, the content stops where the finger stopped (item 4b)
        const [a, b] = arg.split(':').map(nums);
        await touchMove([a], [b], 24, 16, 400);
      } else if (kind === 'pan2') {
        const [a, b] = arg.split(':').map(nums);
        await touchMove([[a[0] - 30, a[1]], [a[0] + 30, a[1]]], [[b[0] - 30, b[1]], [b[0] + 30, b[1]]]);
      } else if (kind === 'pinch') {
        const [c, from, to] = arg.split(':');
        const [x, y] = nums(c);
        const half = (d) => Number(d) / 2;
        await touchMove([[x - half(from), y], [x + half(from), y]], [[x - half(to), y], [x + half(to), y]], 16);
      } else if (kind === 'pen') {
        // Item 7c: a pen (Apple Pencil, S Pen), as DevTools sends one: pointer events with pointerType "pen"
        await pen.tap(nums(arg));
      } else if (kind === 'penhold') {
        const [x, y, ms = 800] = nums(arg);
        await pen.tap([x, y], ms);
      } else if (kind === 'penright') await pen.tap(nums(arg), 60, 'right');
      else if (kind === 'pendrag') {
        const [a, b] = arg.split(':').map(nums);
        await pen.drag(a, b);
      } else if (kind === 'penhover') await pen.hover(nums(arg));
      else if (kind === 'ime') {
        // Text as an on-screen keyboard sends it: input events on the focused element, no key presses.
        if (cdp) await cdp.send('Input.insertText', { text: arg });
        else await page.keyboard.insertText(arg);
      } else if (kind === 'focus') {
        // Qt keeps its elements in a shadow root: follow the focus into it. A focused text field
        // (inputmode "text") is what makes a phone show its on-screen keyboard.
        results.push({ step, value: await page.evaluate(() => {
          let e = document.activeElement;
          while (e?.shadowRoot?.activeElement) e = e.shadowRoot.activeElement;
          return e && { tag: e.tagName, type: e.type ?? null, inputMode: e.inputMode ?? null, className: String(e.className), id: e.id };
        }) });
        continue;
      } else if (kind === 'move') await page.mouse.move(...arg.split(',').map(Number), { steps: 5 });
      else if (kind === 'drag') {
        const [a, b] = arg.split(':').map((p) => p.split(',').map(Number));
        await page.mouse.move(...a);
        await page.mouse.down();
        await page.mouse.move(...b, { steps: 12 });
        await page.mouse.up();
      } else if (kind === 'wait') await page.waitForTimeout(Number(arg));
      else if (kind === 'shot') await page.screenshot({ path: join(dir, `${arg}.png`), scale: 'css' });
      else if (kind === 'open') {
        await page.locator('#file').setInputFiles(arg);
        await page.waitForFunction((n) => document.querySelector('#status').textContent === n, basename(arg), { timeout: 60_000 });
        await page.waitForTimeout(2500);
      } else if (kind === 'save') {
        const dl = page.waitForEvent('download', { timeout: 15_000 }).catch(() => null);
        await page.keyboard.press(macKey('Control+s'));
        const d = await dl;
        if (d) copyFileSync(await d.path(), join(dir, `${arg}.mscz`));
        results.push({ step, saved: Boolean(d) });
        continue;
      } else if (kind === 'eval') {
        results.push({ step, value: await page.evaluate(arg) });
        continue;
      } else if (kind === 'reload') {
        // The same page loaded again, with what it kept in the browser (item 2e: a language set in Preferences).
        await page.reload({ waitUntil: 'commit' });
        await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
        await page.waitForTimeout(1500);
      } else if (kind === 'quit') quit = true;
      else throw new Error(`unknown step ${step}`);
      if (!['wait', 'shot', 'eval', 'focus'].includes(kind)) await page.waitForTimeout(250);
      results.push({ step });
    } catch (e) {
      results.push({ step, error: e.message });
    }
  }
  results.push({ status: await page.locator('#status').textContent().catch(() => null) });
  writeFileSync(join(dir, 'result.json'), JSON.stringify(results, null, 1));
  writeFileSync(doneFile, String(batch));
  if (quit) break;
}
await browser.close();
