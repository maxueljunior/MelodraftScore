// Item 4d: an Android tablet emulated on this computer (Android Emulator, an AVD) with Android's own Chrome: real
// touch through Android's input system (adb's `input tap` and `input swipe`, the touchscreen's events, which Chrome
// counts as user gestures), the on-screen keyboard (Gboard, its keys tapped on the screen), the start of sound on
// a first touch, the download of a saved score, and the memory of Chrome's processes in a real system.
// The AVD has the Galaxy Tab S9's screen of item 4b (1600×2560 at density 400: 640×1024 dp, Chrome's page 2.5 px per
// CSS px), no hardware keyboard (so Gboard shows), 3 GB of memory (what this computer can spare), and the Play Store tablet image of Android 16.
// The SDK lives in .cache/android (sdk, avd, home; a JRE for sdkmanager). Chrome on the AVD reaches the dev server
// through `adb reverse` (http://localhost:8091 there is the computer's port 8091, a secure context as on HTTPS).
// The page is read and driven through Chrome's DevTools socket (`adb forward` to chrome_devtools_remote, Playwright's
// connectOverCDP); the finger and the keyboard never go through DevTools.
//
// Usage (bash or PowerShell, with ANDROID_HOME unset it takes .cache/android/sdk):
//   node tools/engine-probe/keys/android-check.mjs avd create        the AVD (once)
//   node tools/engine-probe/keys/android-check.mjs avd start         boots it without a window and without host audio
//   node tools/engine-probe/keys/android-check.mjs avd stop          shuts it down (adb emu kill)
//   node tools/engine-probe/keys/android-check.mjs session <dir>     steps in <dir>/cmd.txt, as web-session.mjs
//   node tools/engine-probe/keys/android-check.mjs flow <dir> [port|land ...] [--url=<address>]
//   node tools/engine-probe/keys/android-check.mjs gpu <dir> [score]  Chrome's GPU process ended, with a score open
//   node tools/engine-probe/keys/android-check.mjs big <dir> <score>  a large score opened: Chrome's memory
// Run one at a time, and nothing heavy beside the emulator (its process takes about 4.8 GB of this computer).
// The first flow after a cold boot is slow (the system is still settling): run it again before believing a failure.
// Session steps (places in CSS px of the page):
//   tap:<x>,<y>  hold:<x>,<y>[,<ms>]  swipe:<x1>,<y1>:<x2>,<y2>[:<ms>]  slide:<x1>,<y1>:<x2>,<y2> (slow: no fling)
//   kb:<text> (taps on Gboard's keys)  text:<text> (adb input text, key events)  key:<ANDROID_KEYCODE>
//   shot:<name> (the device's screen and the page)  rot:port|land  goto:<address>  eval:<js>  wait:<ms>
//   ime (is the on-screen keyboard shown)  focus  windows  mem  downloads  ui (uiautomator dump)
//   audio (Chrome's players in Android's audio service)  gpucrash (ends Chrome's GPU process)  quit
import { chromium } from '@playwright/test';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { installAudioTap } from '../audio-taps.mjs';

const ROOT = resolve('.cache/android');
const SDK = process.env.ANDROID_HOME || join(ROOT, 'sdk');
const ENV = {
  ...process.env,
  ANDROID_HOME: SDK, ANDROID_SDK_ROOT: SDK,
  ANDROID_USER_HOME: process.env.ANDROID_USER_HOME || join(ROOT, 'home'),
  ANDROID_AVD_HOME: process.env.ANDROID_AVD_HOME || join(ROOT, 'avd'),
  JAVA_HOME: process.env.JAVA_HOME || join(ROOT, 'jre', 'jdk-17.0.21+9-jre'),
};
const exe = process.platform === 'win32' ? '.exe' : '';
const ADB = join(SDK, 'platform-tools', `adb${exe}`);
const EMULATOR = join(SDK, 'emulator', `emulator${exe}`);
const AVD = 'notavia-tab';
const IMAGE = 'system-images;android-36;google_apis_playstore_tablet;x86_64';
const CDP_PORT = 9334;
const APP_PORT = 8091;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (args, opts = {}) => execFileSync(ADB, args, { env: ENV, maxBuffer: 128 << 20, timeout: opts.timeout ?? 60_000 });
const sh = (cmd, opts) => adb(['shell', cmd], opts).toString();

// ---- The AVD ----
async function avd(cmd) {
  if (cmd === 'create') {
    const avdmanager = join(SDK, 'cmdline-tools', 'latest', 'bin', process.platform === 'win32' ? 'avdmanager.bat' : 'avdmanager');
    execFileSync(process.platform === 'win32' ? 'cmd.exe' : avdmanager,
      process.platform === 'win32' ? ['/c', avdmanager, 'create', 'avd', '-n', AVD, '-k', IMAGE, '-d', 'pixel_tablet', '--force']
        : ['create', 'avd', '-n', AVD, '-k', IMAGE, '-d', 'pixel_tablet', '--force'],
      { env: ENV, input: 'no\n', stdio: ['pipe', 'inherit', 'inherit'] });
    const ini = join(ENV.ANDROID_AVD_HOME, `${AVD}.avd`, 'config.ini');
    const lines = readFileSync(ini, 'utf8').split(/\r?\n/).filter((l) => l && !/^(hw\.lcd\.(width|height|density)|hw\.ramSize|hw\.keyboard|hw\.gpu\.(enabled|mode)|disk\.dataPartition\.size|showDeviceFrame|hw\.initialOrientation|vm\.heapSize)\s*=/.test(l));
    // The Galaxy Tab S9 of item 4b: 1600×2560 at 2.5 (density 400); no hardware keyboard, so the on-screen one shows
    lines.push('hw.lcd.width=1600', 'hw.lcd.height=2560', 'hw.lcd.density=400', 'hw.initialOrientation=portrait',
      'hw.ramSize=3072', 'vm.heapSize=512', 'hw.keyboard=no', 'hw.gpu.enabled=yes', 'hw.gpu.mode=host',
      'disk.dataPartition.size=8G', 'showDeviceFrame=no');
    writeFileSync(ini, `${lines.join('\n')}\n`);
    console.log(`created ${ini}`);
  } else if (cmd === 'start') {
    const log = openSync(join(ROOT, 'emulator.log'), 'w');
    // No window (it would take the focus from whatever the user is doing) and no host audio (the sound would come out
    // of the computer's speakers): Android's audio still runs, into a null device
    const child = spawn(EMULATOR, ['-avd', AVD, '-no-window', '-no-audio', '-no-boot-anim', '-gpu', process.env.GPU || 'host', '-no-snapshot-save'],
      { env: ENV, detached: true, stdio: ['ignore', log, log] });
    child.unref();
    console.log(`emulator pid ${child.pid}`);
    const t0 = Date.now();
    for (;;) {
      await sleep(3000);
      let booted = '';
      try { booted = sh('getprop sys.boot_completed', { timeout: 10_000 }).trim(); } catch { /* not up yet */ }
      if (booted === '1') break;
      if (Date.now() - t0 > 420_000) throw new Error('the AVD did not boot in 7 minutes (see .cache/android/emulator.log)');
    }
    console.log(`booted in ${Math.round((Date.now() - t0) / 1000)} s`);
    sh('settings put global window_animation_scale 0; settings put global transition_animation_scale 0; settings put global animator_duration_scale 0');
    sh('settings put system screen_off_timeout 1800000; svc power stayon true');
  } else if (cmd === 'stop') {
    try { adb(['emu', 'kill'], { timeout: 20_000 }); } catch (e) { console.log(`emu kill: ${e.message}`); }
  }
}

// ---- The device and Chrome ----
const screenSize = () => {
  const m = sh('wm size').match(/(\d+)x(\d+)\s*$/m);
  return m ? [Number(m[1]), Number(m[2])] : [1600, 2560];
};
function rotate(to) {
  sh('settings put system accelerometer_rotation 0');
  sh(`settings put system user_rotation ${to === 'land' ? 1 : 0}`);
}
function screencap(file) {
  const png = adb(['exec-out', 'screencap', '-p']);
  if (file) writeFileSync(file, png);
  return PNG.sync.read(png);
}
// Is the on-screen keyboard (the IME's window) shown
function imeShown() {
  const out = sh('dumpsys input_method');
  const m = out.match(/mInputShown=(true|false)/) ?? out.match(/isInputViewShown=(true|false)/);
  return m ? m[1] === 'true' : null;
}
// The memory of Chrome's processes (the browser, the renderer, the GPU), PSS in KB, from dumpsys meminfo
function chromeMemory() {
  const out = sh('dumpsys meminfo', { timeout: 120_000 });
  const procs = [];
  for (const m of out.matchAll(/^\s*([\d,]+)K: (com\.android\.chrome[^\s]*) \(pid (\d+)/gm)) procs.push({ kb: Number(m[1].replace(/,/g, '')), name: m[2], pid: Number(m[3]) });
  const total = out.match(/Total RAM:\s*([\d,]+)K/);
  const free = out.match(/Free RAM:\s*([\d,]+)K/);
  const seen = new Set();
  const unique = procs.filter((p) => !seen.has(p.pid) && seen.add(p.pid));
  return {
    processes: unique, chromeKB: unique.reduce((a, p) => a + p.kb, 0),
    totalKB: total ? Number(total[1].replace(/,/g, '')) : null, freeKB: free ? Number(free[1].replace(/,/g, '')) : null,
  };
}
// Chrome's GPU process ended on purpose (DevTools' Browser.crashGpuProcess), as Android or a driver may end it:
// every WebGL context of the page is lost at once
async function crashGpuProcess(s) {
  const cdp = await s.browser.newBrowserCDPSession();
  try { await cdp.send('Browser.crashGpuProcess'); } finally { await cdp.detach().catch(() => {}); }
}
// The players Android's audio service knows (dumpsys audio): the ones of Chrome that are started
function audioPlayers() {
  const out = sh('dumpsys audio', { timeout: 60_000 });
  const uid = sh('cmd package list packages -U com.android.chrome').match(/uid:(\d+)/)?.[1] ?? '';
  const players = [...out.matchAll(/AudioPlaybackConfiguration[^\n]*/g)].map((m) => m[0]);
  const chrome = players.filter((p) => new RegExp(`u/pid:${uid}/`).test(p));
  return { uid, chrome, started: chrome.filter((p) => /state:started/.test(p)).length };
}
function downloads() {
  try { return sh('ls -l /sdcard/Download/').trim(); } catch { return ''; }
}
function uiDump() {
  sh('uiautomator dump /sdcard/ui.xml', { timeout: 60_000 });
  return sh('cat /sdcard/ui.xml');
}

async function connect(url) {
  try { sh(`am force-stop com.android.chrome`); } catch { /* not running */ }
  adb(['reverse', `tcp:${APP_PORT}`, `tcp:${APP_PORT}`]);
  sh(`am start -n com.android.chrome/com.google.android.apps.chrome.Main -a android.intent.action.VIEW -d about:blank`);
  await sleep(4000);
  adb(['forward', `tcp:${CDP_PORT}`, 'localabstract:chrome_devtools_remote']);
  // Chrome brings back the tabs of the last run (not loaded until shown): close them all but the blank one just opened
  for (let i = 0; i < 10; i++) {
    try {
      const tabs = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
      const keep = tabs.find((t) => t.url.startsWith('about:blank'));
      for (const t of tabs) if (t !== keep && t.type === 'page') await fetch(`http://127.0.0.1:${CDP_PORT}/json/close/${t.id}`);
      break;
    } catch { await sleep(1500); }
  }
  let browser;
  for (let i = 0; i < 20 && !browser; i++) {
    try { browser = await chromium.connectOverCDP(`http://127.0.0.1:${CDP_PORT}`, { timeout: 15_000 }); } catch { await sleep(1500); }
  }
  if (!browser) throw new Error('no DevTools socket from Chrome on the AVD');
  const context = browser.contexts()[0];
  const page = context.pages().find((p) => p.url().startsWith('about:')) ?? context.pages()[0];
  const log = [];
  const errors = [];
  page.on('console', (m) => log.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('crash', () => errors.push('[crash]'));
  // The level of what the audio engine hands to the speakers, read inside the page (audio-taps.mjs): the emulator
  // runs without the computer's audio, so nothing can be heard or recorded outside it
  await installAudioTap(context);
  await page.goto(url, { waitUntil: 'commit', timeout: 60_000 });
  return { browser, context, page, log, errors };
}

// The page's place on the screen: a first tap on the screen's middle (over the empty app), read back by a listener
async function calibrate(s) {
  await s.page.evaluate(() => {
    window.__lastPointer = null;
    window.addEventListener('pointerdown', (e) => { window.__lastPointer = { x: e.clientX, y: e.clientY, type: e.pointerType, trusted: e.isTrusted }; }, true);
  });
  const dpr = await s.page.evaluate(() => window.devicePixelRatio);
  const [W, H] = await screenPixels(s);
  const X = Math.round(W / 2);
  const Y = Math.round(H * 0.55);
  sh(`input tap ${X} ${Y}`);
  await sleep(800);
  const p = await s.page.evaluate(() => window.__lastPointer);
  if (!p) throw new Error('the calibration tap did not reach the page');
  s.dpr = dpr;
  s.off = [X / dpr - p.x, Y / dpr - p.y];
  s.firstPointer = p;
  return s;
}
const dev = (s, [x, y]) => [Math.round((x + s.off[0]) * s.dpr), Math.round((y + s.off[1]) * s.dpr)];

function makeSession(s, outDir) {
  Object.assign(s, {
    async tap(p, wait = 900) { const [x, y] = dev(s, p); sh(`input tap ${x} ${y}`); await sleep(wait); },
    async hold(p, ms = 800, wait = 900) { const [x, y] = dev(s, p); sh(`input swipe ${x} ${y} ${x} ${y} ${ms}`); await sleep(wait); },
    async swipe(a, b, ms = 300, wait = 900) { const [x1, y1] = dev(s, a); const [x2, y2] = dev(s, b); sh(`input swipe ${x1} ${y1} ${x2} ${y2} ${ms}`); await sleep(wait); },
    // A finger moved and held still before it lifts (no fling: the content stops where the finger did), with
    // Android's own motion events in one shell: down, ten moves, 400 ms still, up
    async slide(a, b, wait = 900) {
      const [x1, y1] = dev(s, a);
      const [x2, y2] = dev(s, b);
      const moves = Array.from({ length: 10 }, (_, i) => `input motionevent MOVE ${Math.round(x1 + ((x2 - x1) * (i + 1)) / 10)} ${Math.round(y1 + ((y2 - y1) * (i + 1)) / 10)}`);
      sh([`input motionevent DOWN ${x1} ${y1}`, ...moves, 'sleep 0.4', `input motionevent UP ${x2} ${y2}`].join('; '));
      await sleep(wait);
    },
    async text(t, wait = 500) { sh(`input text ${JSON.stringify(t.replace(/ /g, '%s'))}`); await sleep(wait); },
    async kb(t, wait = 600) { await typeOnKeyboard(s, t); await sleep(wait); },
    focus: () => s.page.evaluate(() => {
      let e = document.activeElement;
      while (e?.shadowRoot?.activeElement) e = e.shadowRoot.activeElement;
      return e ? `${e.tagName}.${e.className} inputmode=${e.inputMode ?? ''}` : 'none';
    }),
    windows: () => s.page.evaluate(() => {
      const found = [];
      const walk = (root) => {
        for (const e of root.querySelectorAll('*')) {
          if (typeof e.className === 'string' && e.className.split(' ').includes('qt-window') && e.offsetParent !== null) {
            const r = e.getBoundingClientRect();
            const title = e.parentElement?.querySelector(':scope > .title-bar .window-name')?.textContent ?? '';
            found.push([Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height), title]);
          }
          if (e.shadowRoot) walk(e.shadowRoot);
        }
      };
      walk(document);
      return found;
    }),
    // A button found by its colour in a region of the page (a dialog moved by a finger stops a little differently
    // each time): taps the middle of the pixels of that colour, and says where
    async tapColor([x1, y1, x2, y2], rgb, wait = 900) {
      const img = s.shot('tapcolor');
      let n = 0; let sx = 0; let sy = 0;
      for (let y = y1; y < y2; y++) for (let x = x1; x < x2; x++) {
        const p = pixel(img, x, y);
        if (Math.abs(p[0] - rgb[0]) + Math.abs(p[1] - rgb[1]) + Math.abs(p[2] - rgb[2]) < 12) { n++; sx += x; sy += y; }
      }
      if (n < 100) throw new Error(`no button of colour ${rgb} in ${[x1, y1, x2, y2]} (${n} pixels)`);
      const at = [Math.round(sx / n), Math.round(sy / n)];
      await s.tap(at, wait);
      return at;
    },
    // The device's screen (with Chrome's bars and the keyboard), and the page cut out of it in CSS pixels
    shot(name) {
      const img = screencap(join(outDir, `${name}-screen.png`));
      return cssImage(s, img);
    },
  });
  return s;
}

const pixel = (img, x, y) => { const i = (Math.round(y) * img.width + Math.round(x)) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2]]; };
// The page's part of a device screenshot, sampled at CSS pixels: { width, height, data } as tablet-check.mjs reads it
async function viewportOf(s) {
  return s.page.evaluate(() => [window.innerWidth, window.innerHeight]);
}
function cssImage(s, img) {
  const [w, h] = s.viewport;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [dx, dy] = dev(s, [x, y]);
    const si = (Math.min(img.height - 1, dy) * img.width + Math.min(img.width - 1, dx)) * 4;
    const di = (y * w + x) * 4;
    data[di] = img.data[si]; data[di + 1] = img.data[si + 1]; data[di + 2] = img.data[si + 2]; data[di + 3] = 255;
  }
  return { width: w, height: h, data };
}

// ---- Gboard ----
// Gboard's keys (its QWERTY layout, Gboard 15.1 on this AVD), measured on screenshots: x as a fraction of the
// screen's width, y in device pixels from the screen's bottom (the keyboard sits on it). [x of the row's first
// key, step between keys, y from the bottom] for each letter row; space, shift and backspace on their own.
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
// On its side Gboard splits the letters in two halves (the left half up to t, g and v, the right one from y, g
// and v): its keys are listed one by one, [x, y from the bottom].
const GBOARD = {
  port: { rows: [[0.0638, 0.097, 612], [0.1125, 0.097, 474], [0.209, 0.097, 332]], space: [0.549, 192], shift: [0.0875, 332], back: [0.9125, 332] },
  land: {
    keys: {
      q: [0.068, 614], w: [0.1215, 614], e: [0.175, 614], r: [0.2285, 614], t: [0.2824, 614],
      y: [0.7184, 614], u: [0.7723, 614], i: [0.8262, 614], o: [0.8793, 614], p: [0.9332, 614],
      a: [0.0828, 474], s: [0.1328, 474], d: [0.1836, 474], f: [0.2332, 474], g: [0.2832, 474],
      h: [0.7664, 474], j: [0.8172, 474], k: [0.8672, 474], l: [0.9176, 474],
      z: [0.1328, 333], x: [0.1832, 333], c: [0.2332, 333], v: [0.2832, 333], b: [0.7664, 333], n: [0.8168, 333], m: [0.8672, 333],
    },
    space: [0.5258, 192], shift: [0.0742, 333], back: [0.9262, 333],
  },
};
let kbLayout = null;
async function typeOnKeyboard(s, text) {
  const [W, H] = await screenPixels(s);
  // GBOARD_FILE (a JSON file with "port" and/or "land") replaces the table while measuring another layout
  const extra = process.env.GBOARD_FILE && existsSync(process.env.GBOARD_FILE) ? JSON.parse(readFileSync(process.env.GBOARD_FILE, 'utf8')) : {};
  const g = { ...GBOARD, ...extra }[W > H ? 'land' : 'port'];
  if (!g) throw new Error('no Gboard layout measured for this orientation');
  const keys = {};
  if (g.keys) for (const [c, [x, y]] of Object.entries(g.keys)) keys[c] = [Math.round(x * W), H - y];
  else ROWS.forEach((row, i) => [...row].forEach((c, k) => { keys[c] = [Math.round((g.rows[i][0] + g.rows[i][1] * k) * W), H - g.rows[i][2]]; }));
  keys[' '] = [Math.round(g.space[0] * W), H - g.space[1]];
  keys.shift = [Math.round(g.shift[0] * W), H - g.shift[1]];
  keys.back = [Math.round(g.back[0] * W), H - g.back[1]];
  kbLayout = keys;
  for (const c of text) {
    // ^ is the shift key (for a capital that Gboard does not give by itself), < backspace
    const p = c === '^' ? keys.shift : c === '<' ? keys.back : keys[c.toLowerCase()];
    if (!p) throw new Error(`no key for "${c}" on the keyboard`);
    sh(`input tap ${p[0]} ${p[1]}`);
    await sleep(300);
  }
}

// ---- Session mode ----
async function session(dir, url) {
  mkdirSync(dir, { recursive: true });
  const cmdFile = join(dir, 'cmd.txt');
  const doneFile = join(dir, 'done.txt');
  const logFile = join(dir, 'console.log');
  writeFileSync(logFile, '');
  writeFileSync(doneFile, 'starting');
  const s = await connect(url);
  s.page.on('console', (m) => appendFileSync(logFile, `[${m.type()}] ${m.text()}\n`));
  s.page.on('pageerror', (e) => appendFileSync(logFile, `[pageerror] ${e.message}\n`));
  const t0 = Date.now();
  await s.page.locator('#open:not([disabled])').waitFor({ timeout: 300_000 });
  appendFileSync(logFile, `[session] ready after ${Math.round((Date.now() - t0) / 100) / 10} s\n`);
  await sleep(2000);
  await calibrate(s);
  s.viewport = await viewportOf(s);
  makeSession(s, dir);
  appendFileSync(logFile, `[session] dpr ${s.dpr} offset ${s.off} viewport ${s.viewport} first pointer ${JSON.stringify(s.firstPointer)}\n`);
  writeFileSync(doneFile, '0');
  let batch = 0;
  let last = '';
  for (;;) {
    await sleep(300);
    if (!existsSync(cmdFile)) continue;
    const text = readFileSync(cmdFile, 'utf8');
    if (text === last || !text.trim()) continue;
    last = text;
    batch++;
    const results = [];
    let quit = false;
    for (const step of text.split('\n').map((x) => x.trim()).filter((x) => x && !x.startsWith('#'))) {
      const [kind, ...rest] = step.split(':');
      const arg = rest.join(':');
      const nums = (t) => t.split(',').map(Number);
      try {
        if (kind === 'tap') await s.tap(nums(arg));
        else if (kind === 'hold') { const [x, y, ms] = nums(arg); await s.hold([x, y], ms || 800); }
        else if (kind === 'swipe') { const [a, b, ms] = arg.split(':'); await s.swipe(nums(a), nums(b), Number(ms) || 300); }
        else if (kind === 'slide') { const [a, b] = arg.split(':'); await s.slide(nums(a), nums(b)); }
        else if (kind === 'kb') await s.kb(arg);
        else if (kind === 'tapcolor') { const [r, c] = arg.split(':'); results.push({ step, value: await s.tapColor(nums(r), nums(c)) }); }
        else if (kind === 'color') { const img = s.shot('color'); const [x, y] = nums(arg); results.push({ step, value: pixel(img, x, y) }); }
        else if (kind === 'text') await s.text(arg);
        else if (kind === 'key') sh(`input keyevent ${arg}`);
        else if (kind === 'shot') s.shot(arg);
        else if (kind === 'rot') { rotate(arg); await sleep(2500); kbLayout = null; await calibrateAgain(s); }
        else if (kind === 'goto') await s.page.goto(arg, { waitUntil: 'commit' });
        else if (kind === 'eval') results.push({ step, value: await s.page.evaluate(arg) });
        else if (kind === 'wait') await sleep(Number(arg));
        else if (kind === 'ime') results.push({ step, value: imeShown() });
        else if (kind === 'focus') results.push({ step, value: await s.focus() });
        else if (kind === 'windows') results.push({ step, value: await s.windows() });
        else if (kind === 'mem') results.push({ step, value: chromeMemory() });
        else if (kind === 'downloads') results.push({ step, value: downloads() });
        else if (kind === 'ui') writeFileSync(join(dir, `ui-${batch}.xml`), uiDump());
        else if (kind === 'gpucrash') await crashGpuProcess(s);
        else if (kind === 'audio') results.push({ step, value: audioPlayers() });
        else if (kind === 'quit') quit = true;
        else results.push({ step, error: 'unknown step' });
      } catch (e) {
        results.push({ step, error: e.message });
      }
    }
    writeFileSync(join(dir, `result-${batch}.json`), JSON.stringify(results, null, 1));
    writeFileSync(doneFile, String(batch));
    if (quit) break;
  }
  await s.browser.close();
}
// After a rotation the page has another size and place
// A tap on the page bar's status text (nothing happens there), with the old place as a guess, read back
async function calibrateAgain(s) {
  s.viewport = await viewportOf(s);
  for (let i = 0; i < 2; i++) {
    const target = await s.page.evaluate(() => {
      const r = document.querySelector('#status').getBoundingClientRect();
      return [r.x + Math.min(r.width, 60) / 2, r.y + r.height / 2];
    });
    await s.page.evaluate(() => { window.__lastPointer = null; });
    const [x, y] = dev(s, target);
    sh(`input tap ${x} ${y}`);
    await sleep(700);
    const p = await s.page.evaluate(() => window.__lastPointer);
    if (!p) throw new Error('the calibration tap after the rotation did not reach the page');
    s.off = [x / s.dpr - p.x, y / s.dpr - p.y];
  }
}
// The screen in device pixels as it is turned now: the page's screen in CSS px times the pixel ratio
const screenPixels = (s) => s.page.evaluate(() => [Math.round(screen.width * devicePixelRatio), Math.round(screen.height * devicePixelRatio)]);

// ---- Flow mode: the musician's flow of item 4a, by real touches and Gboard, checked ----
// Places in CSS px of the page, read from the AVD's screenshots. Upright the page is 640 × 872 (Chrome's bars
// take the rest). On its side Chrome leaves the page 1024 × 488; the flow first takes View > Full screen (what a
// musician on a tablet on its side would do: 152 px more), and then the page is 1024 × 640, the Galaxy Tab S9 of
// tablet-check.mjs on its side, whose places hold here too.
const FLOW = {
  port: {
    file: [27, 66], fileNew: [90, 119], fileSave: [90, 312],
    flute: [426, 375],
    // New score is 581 × 732 for content that wants more both ways: it pans sideways and up and down (item 4b's rule)
    addInstrument: [['swipe3', 560, 800, 60, 800], ['slide', 100, 800, 400, 800], ['tapcolor', [0, 480, 640, 640], [219, 222, 230]]],
    chosen: [180, 290, 620, 360],
    toNext: [['swipe2', 120, 800, 120, 250], ['swipe2', 560, 700, 60, 700]],
    next: [271, 795], done: [488, 795],
    // Page 2 opens moved as page 1 was (bottom right): up to the top along the empty strip under the tiles, then left
    page2Start: [['swipe2', 300, 300, 300, 840], ['swipe3', 60, 370, 560, 370]],
    key: [233, 337], dMajor: [409, 633], closePopup: [300, 215],
    title: [212, 545],
    toRight: [['swipe3', 560, 370, 60, 370]],
    composer: [300, 545],
    tempo: [120, 337], tempoCheck: [80, 500],
    toDone: [['swipe2', 300, 470, 300, 60]],
    firstRest: [205, 448], pencil: [32, 178], quarter: [363, 178],
    bar: { C: [39, 736], D: [98, 736], E: [158, 736], F: [218, 736], Esc: [299, 799], Undo: [368, 799] },
    firstNote: [184, 453], drawer: [80, 291], toDynamics: [], dynamics: [104, 635], mf: [395, 631], outside: [550, 700],
    add: [208, 66], addText: [218, 361],
    lyrics: [['swipe2', 200, 700, 200, 250], ['tap', 44, 698]],
    play: [['swipe2', 600, 112, 100, 112]], playButton: [113, 112],
    playRegion: [0, 380, 640, 520],
  },
  land: {
    fullScreen: [['tap', 146, 66], ['tap', 200, 119]],
    file: [27, 66], fileNew: [90, 119], fileSave: [136, 291],
    flute: [426, 375],
    addInstrument: [['tap', 860, 558], ['swipe3', 900, 190, 100, 190]],
    chosen: [350, 315, 450, 345],
    toNext: [['swipe3', 100, 190, 900, 190], ['swipe3', 368, 560, 368, 150], ['swipe3', 900, 520, 100, 520]],
    next: [655, 563], done: [871, 563],
    page2Start: [['swipe3', 226, 150, 226, 560], ['swipe3', 100, 190, 900, 190]],
    key: [233, 337], dMajor: [410, 400], closePopup: [300, 152],
    title: [420, 545],
    toRight: [['swipe3', 900, 190, 100, 190]],
    composer: [600, 545],
    tempo: [415, 337], tempoCheck: [398, 368],
    toDone: [['swipe3', 226, 560, 226, 150]],
    firstRest: [277, 448], pencil: [31, 180], quarter: [364, 180],
    bar: { C: [131, 567], D: [191, 567], E: [251, 567], F: [311, 567], Esc: [823, 567], Undo: [893, 567] },
    // Dynamics, the seventh palette, is under the drawer's edge: the list is scrolled by a finger's slide. How far a
    // real finger's slide (Android's motion events, one process each) takes the list is not the same every time, so
    // the row is looked for on the screen, as a person would: the rows' triangles before the slide, how far the
    // names moved, and the triangle nearest to where the seventh row should be now (findRow)
    firstNote: [259, 453], drawer: [80, 291], toDynamics: [],
    list: { triangles: [22, 40], names: [55, 300], y: [335, 592], slide: [200, 560, 200, 430], row: 6 },
    dynamics: [104, 0], mf: [395, 409], outside: [900, 450],
    add: [208, 66], addText: [218, 361],
    lyrics: [['swipe2', 770, 540, 770, 120], ['tap', 611, 466]],
    play: [], playButton: [861, 112],
    playRegion: [0, 380, 1024, 520],
  },
};

const isDarkPx = ([r, g, b]) => (r + g + b) / 3 < 110;
const countPx = (img, [x1, y1, x2, y2], test) => {
  let n = 0;
  for (let y = y1; y < y2; y++) for (let x = x1; x < x2; x++) if (test(pixel(img, x, y))) n++;
  return n;
};
const darkPx = (img, r) => countPx(img, r, isDarkPx);
const bluePx = (img, r) => countPx(img, r, ([red, , b]) => b > red + 50 && b > 150);

// The middles of the marks in a column of the page (the triangles before the palettes' names): runs of rows with
// dark pixels, those cut by the region's edge left out
function markCentres(img, [x1, x2], [y1, y2]) {
  const runs = [];
  let start = null;
  for (let y = y1; y <= y2; y++) {
    const ink = y < y2 && countPx(img, [x1, y, x2, y + 1], isDarkPx) > 0;
    if (ink && start === null) start = y;
    if (!ink && start !== null) { runs.push([start, y - 1]); start = null; }
  }
  const whole = runs.filter(([a, b]) => a > y1 && b < y2 - 1 && b - a >= 3);
  return whole.map(([a, b]) => (a + b) / 2);
}
// How far a list moved up between two screenshots: the shift at which the dark pixels of its rows (the names)
// fit best, over at least 60 rows of pixels
function listShift(before, after, [x1, x2], [y1, y2]) {
  const rows = (img) => Array.from({ length: y2 - y1 }, (_, i) => countPx(img, [x1, y1 + i, x2, y1 + i + 1], isDarkPx));
  const a = rows(before);
  const b = rows(after);
  let best = null;
  for (let shift = 0; a.length - shift >= 60; shift++) {
    const n = a.length - shift;
    let diff = 0;
    let ink = 0;
    for (let y = 0; y < n; y++) { diff += Math.abs(b[y] - a[y + shift]); ink += a[y + shift]; }
    if (ink < 200) continue;
    if (!best || diff / n < best.score) best = { shift, score: Math.round((diff / n) * 100) / 100 };
  }
  return best;
}
// A row of a list that has to be scrolled into view: the finger slides, and the row is found on the screen
async function findRow(s, list) {
  const before = s.shot('list-before');
  const marks = markCentres(before, list.triangles, list.y);
  if (marks.length < 3) throw new Error(`the list's rows were not found (${marks.length} marks)`);
  const pitch = (marks.at(-1) - marks[0]) / (marks.length - 1);
  await s.slide([list.slide[0], list.slide[1]], [list.slide[2], list.slide[3]]);
  const after = s.shot('list-after');
  const moved = listShift(before, after, list.names, list.y);
  const want = marks[0] + list.row * pitch - (moved?.shift ?? 0);
  const now = markCentres(after, list.triangles, list.y);
  const y = now.reduce((best, c) => (best === null || Math.abs(c - want) < Math.abs(best - want) ? c : best), null);
  return { y, want: Math.round(want), moved, pitch: Math.round(pitch * 10) / 10, marks: marks.length };
}

async function flow(dir, orientation, url) {
  const d = FLOW[orientation];
  const out = join(dir, orientation);
  mkdirSync(out, { recursive: true });
  const results = [];
  const check = (name, ok, detail = '') => {
    results.push({ name: `${orientation}: ${name}`, ok: Boolean(ok), detail });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${orientation}: ${name}${detail ? `  (${typeof detail === 'string' ? detail : JSON.stringify(detail)})` : ''}`);
  };
  rotate(orientation);
  await sleep(2500);
  try { sh('rm -f /sdcard/Download/*'); } catch { /* none */ }
  const s = await connect(url);
  const t0 = Date.now();
  await s.page.locator('#open:not([disabled])').waitFor({ timeout: 300_000 });
  check('the app is ready', true, `${Math.round((Date.now() - t0) / 100) / 10} s after the address was opened`);
  await sleep(2000);
  await calibrate(s);
  s.viewport = await viewportOf(s);
  makeSession(s, out);
  const value = () => s.page.evaluate(() => {
    let e = document.activeElement;
    while (e?.shadowRoot?.activeElement) e = e.shadowRoot.activeElement;
    return e?.value ?? null;
  });
  const shift = () => s.page.evaluate(() => [document.body.style.transform, Math.round(visualViewport.height), innerHeight]);
  const run = async (steps) => {
    for (const [kind, ...a] of steps) {
      if (kind === 'tap') await s.tap(a);
      else if (kind === 'swipe2' || kind === 'swipe3') {
        for (let i = 0; i < (kind === 'swipe3' ? 3 : 2); i++) await s.swipe([a[0], a[1]], [a[2], a[3]], 600);
      } else if (kind === 'slide') await s.slide([a[0], a[1]], [a[2], a[3]]);
      else if (kind === 'tapcolor') await s.tapColor(a[0], a[1]);
    }
  };
  // Back only while the keyboard is up (then Android takes it down); with it down, Back is the page's Esc
  const hideKeyboard = async () => { if (imeShown()) { sh('input keyevent KEYCODE_BACK'); await sleep(900); } };
  const typed = async (field, tap, text, want) => {
    await s.tap(tap, 1500);
    const ime = imeShown();
    const [transform, visible, height] = await shift();
    const moved = Number(/-?(\d+)px/.exec(transform)?.[1] ?? 0);
    check(`a tap on the ${field} brings up the on-screen keyboard`, ime === true && /^INPUT\..*inputmode=text/.test(await s.focus()), await s.focus());
    // The field (tapped in its middle, its bottom about 22 px lower) shows above the keyboard
    check(`the ${field} shows above the keyboard (the page moves up when it would be under it)`, tap[1] - moved + 22 <= visible,
      `field at ${tap[1]}, page moved up ${moved} px, ${visible} of ${height} px visible`);
    await s.kb(text);
    const v = await value();
    check(`Gboard's keys type "${want}" in the ${field}, without its capital or corrections`, v === want, v);
    s.shot(`${field}-typed`);
    await hideKeyboard();
    check(`with the keyboard taken down the page is back in place`, (await shift())[0] === '', (await shift())[0]);
  };

  const logs = () => s.log.join('\n');
  check('the interface is drawn at 1.5, with the touch bar (a stylus counts as a touch screen)', logs().includes('[js] interface scale: 1.5') && logs().includes('[js] touch bar: shown'));
  check('the sound starts on the first lifting of a finger, with user activation (the calibration tap)', logs().includes('[js] audio started on pointerup (touch), user activation: true'));
  const players = audioPlayers();
  check("Android's audio service has a started player of Chrome's after that first touch", players.started >= 1, players.chrome.map((p) => /type:\S+/.exec(p)?.[0] + ' ' + /state:\S+/.exec(p)?.[0] + ' ' + /sampleRate=\d+/.exec(p)?.[0]).join('; '));
  const firstMem = chromeMemory();

  const windowedOff = s.off;
  if (d.fullScreen) {
    await run(d.fullScreen);
    await sleep(1500);
    const fs = await s.page.evaluate(() => [Boolean(document.fullscreenElement), innerWidth, innerHeight]);
    check('View > Full screen by taps: the page takes the whole screen', fs[0] && fs[2] === 640, fs);
    s.off = [0, 0];
    s.viewport = await viewportOf(s);
  }
  s.shot('01-start');

  // 1. File > New
  await s.tap(d.file);
  await s.tap(d.fileNew, 2500);
  let w = await s.windows();
  check('File > New, by taps, opens the New score dialog', w.some((x) => x[4] === 'New score'), w);
  check('the dialog\'s own focus on its search field does not bring up the keyboard', imeShown() === false && logs().includes('[js] on-screen keyboard: not brought up by a field the window focused by itself'));
  await s.tap(d.flute, 600);
  await run(d.addInstrument);
  const chosen = s.shot('02-added');
  check('the dialog pans under a finger to the Add button, and the Flute is in "Your score"', darkPx(chosen, d.chosen) > 40, `${darkPx(chosen, d.chosen)} dark pixels`);
  await run(d.toNext);
  check('fingers that pan the dialog (some starting on a field) leave the keyboard down', imeShown() === false);
  await s.tap(d.next, 1500);
  await run(d.page2Start);
  check('page 2 pans to its start, the keyboard still down', imeShown() === false);
  await s.tap(d.key, 900);
  w = await s.windows();
  check('the key signature popup opens, starting inside the page', w.length === 3 && w.at(-1)[0] >= -16, w);
  await s.tap(d.dMajor, 800);
  await s.tap(d.closePopup, 800);
  await typed('title', d.title, '^tablet test', 'Tablet test');
  await run(d.toRight);
  await typed('composer', d.composer, '^notavia', 'Notavia');
  await s.tap(d.tempo, 900);
  w = await s.windows();
  check('the tempo popup opens, starting inside the page', w.length === 3 && w.at(-1)[0] >= -16, w);
  await s.tap(d.tempoCheck, 600);
  await s.tap(d.closePopup, 800);
  await run(d.toDone);
  s.shot('03-page2-end');
  await s.tap(d.done, 4000);
  w = await s.windows();
  const status = await s.page.locator('#status').textContent();
  check('Done creates the score', w.length === 1 && status === 'Tablet test', `${status}, ${w.length} windows`);

  // 2. Notes from the touch bar
  await s.tap(d.firstRest, 800);
  await s.tap(d.pencil, 800);
  await s.tap(d.quarter, 600);
  for (const k of ['C', 'D', 'E', 'F']) await s.tap(d.bar[k], 400);
  await s.tap(d.bar.Esc, 600);
  s.shot('04-notes');

  // 3. mf from the palette drawer
  await s.tap(d.firstNote, 800);
  await s.tap(d.drawer, 1200);
  await run(d.toDynamics);
  if (d.list) {
    const row = await findRow(s, d.list);
    check('the list of palettes scrolls under a real finger, and Dynamics comes into view', row.y !== null && Math.abs(row.y - row.want) < 10 && row.moved?.shift > 40, row);
    await s.tap([d.dynamics[0], row.y ?? row.want], 1000);
  } else await s.tap(d.dynamics, 1000);
  s.shot('05-dynamics');
  await s.tap(d.mf, 1000);
  await s.tap(d.outside, 1000);

  // 4. A lyric typed on Gboard: Add > Text > Lyrics
  await s.tap(d.firstNote, 800);
  await s.tap(d.add, 800);
  await s.tap(d.addText, 1200);
  await run(d.lyrics);
  await sleep(800);
  check('Add > Text > Lyrics brings up the keyboard at once (a field of the main window)', imeShown() === true && /^INPUT\..*inputmode=text/.test(await s.focus()), await s.focus());
  await s.kb('la');
  check('Gboard types the lyric "la" as typed (no capital)', (await value()) === 'la', await value());
  s.shot('06-lyric');
  // The keyboard covers the touch bar: taken down first (Back, or Gboard's own button), then Esc on the bar
  await hideKeyboard();
  await s.tap(d.bar.Esc, 2500);
  check('Esc on the touch bar ends the lyric, and the keyboard does not come back up', imeShown() === false, `focus ${await s.focus()}`);
  await s.tap(d.bar.Esc, 800);

  // 5. Android's Back closes what is open instead of leaving the page
  await s.tap(d.file, 900);
  const menuOpen = (await s.windows()).length;
  sh('input keyevent KEYCODE_BACK');
  await sleep(1200);
  let after = await s.windows();
  if (d.fullScreen) {
    // In full screen Chrome takes the first Back to leave it (the page gets nothing); the next one is the page's
    const fs = await s.page.evaluate(() => Boolean(document.fullscreenElement));
    check('in full screen, the first Back leaves full screen (Chrome\'s own), the menu still open', !fs && after.length === 2, `full screen ${fs}, ${after.length} windows`);
    s.viewport = await viewportOf(s);
    s.off = windowedOff;
    sh('input keyevent KEYCODE_BACK');
    await sleep(1200);
    after = await s.windows();
  }
  check('Back closes an open menu (Esc to the app) and the page stays', menuOpen === 2 && after.length === 1 && s.page.url().startsWith(url), `${menuOpen} -> ${after.length} windows, ${s.page.url()}`);
  if (d.fullScreen) {
    await run(d.fullScreen);
    await sleep(1500);
    s.off = [0, 0];
    s.viewport = await viewportOf(s);
    check('View > Full screen again', await s.page.evaluate(() => Boolean(document.fullscreenElement)));
  }

  // 6. Playback
  const before = s.shot('07-before-play');
  await run(d.play);
  const heardBefore = await s.page.evaluate(() => window.__audioProbe?.samples.length ?? 0);
  await s.tap(d.playButton, 3000);
  const playing = s.shot('08-playing');
  check('playback: the cursor moves over the score', bluePx(playing, d.playRegion) > bluePx(before, d.playRegion) + 50,
    `${bluePx(before, d.playRegion)} -> ${bluePx(playing, d.playRegion)} blue pixels`);
  await s.tap(d.playButton, 1000);
  const heard = await s.page.evaluate((n) => {
    const probe = window.__audioProbe ?? { samples: [], nodes: 0 };
    const quiet = probe.samples.slice(0, n);
    const during = probe.samples.slice(n);
    const peak = (list) => Math.round(Math.max(0, ...list.map((x) => x.peak)) * 10000) / 10000;
    return { nodes: probe.nodes, error: probe.processorError ?? null, rate: probe.sampleRate, states: [...new Set(during.map((x) => x.state))], peakBefore: peak(quiet), peakPlaying: peak(during) };
  }, heardBefore);
  // peakBefore is the notes heard as they were entered and selected
  check('playback: the engine hands sound to the speakers (the level at its output while playing)', heard.nodes >= 1 && !heard.error
    && heard.states.join() === 'running' && heard.peakPlaying > 0.01, heard);

  // 7. File > Save: Chrome for Android has the save picker (showSaveFilePicker), which opens Android's own "Save
  // to" screen (the system's documents UI) with the score's name; its SAVE button, found in the screen's layout,
  // puts the file in Download
  await s.tap(d.file, 900);
  await s.tap(d.fileSave, 4000);
  const saved = await androidSave(s, out, '09-save-picker');
  check("File > Save, by taps, opens Android's save screen with the score's name", saved.shown && saved.suggested === 'Tablet test.mscz', saved.suggested ?? 'no save screen');
  check('its SAVE writes the score into Download', Boolean(saved.name) && saved.size > 0, `${saved.listing}, ${saved.size} bytes`);
  if (saved.name) {
    const text = saved.text;
    const pitches = [...text.matchAll(/<pitch>(\d+)<\/pitch>/g)].map((m) => Number(m[1]));
    const wanted = {
      'a Flute': /<instrumentId>wind\.flutes\.flute<\/instrumentId>/.test(text),
      'D major': /<concertKey>2<\/concertKey>/.test(text),
      'the title': /<metaTag name="workTitle">Tablet test<\/metaTag>/.test(text),
      'the composer': /<metaTag name="composer">Notavia<\/metaTag>/.test(text),
      'the tempo marking': /<Tempo>/.test(text),
      'the notes C♯ D E F♯': pitches.join() === '73,74,76,78',
      'mf': /<Dynamic>[\s\S]*?<subtype>mf<\/subtype>/.test(text),
      'the lyric': /<Lyrics>[\s\S]*?<text>la<\/text>/.test(text),
    };
    const missing = Object.entries(wanted).filter(([, ok]) => !ok).map(([k]) => k);
    check('the saved score has the instrument, key, title, composer, tempo, notes, dynamic and lyric', missing.length === 0,
      missing.length ? `missing: ${missing.join(', ')}; pitches ${pitches.join(',')}` : `pitches ${pitches.join(',')}`);
  }
  s.shot('09-saved');
  const mem = chromeMemory();
  check('memory: Chrome\'s processes (PSS)', true, `${Math.round(firstMem.chromeKB / 1024)} MB at the start, ${Math.round(mem.chromeKB / 1024)} MB after the flow; the page's renderer ${Math.round((mem.processes.find((p) => /sandboxed/.test(p.name))?.kb ?? 0) / 1024)} MB; free ${Math.round(mem.freeKB / 1024)} of ${Math.round(mem.totalKB / 1024)} MB`);
  check('no page error', s.errors.length === 0, s.errors.join('; '));
  writeFileSync(join(out, 'console.log'), s.log.join('\n'));
  writeFileSync(join(out, 'memory.json'), JSON.stringify({ start: firstMem, end: mem }, null, 1));
  // Leave full screen (the next run starts upright, with Chrome's bars)
  await s.page.evaluate(() => document.fullscreenElement && document.exitFullscreen()).catch(() => {});
  await s.browser.close();
  return results;
}

// Android's own "Save to" screen (the system's documents UI), which Chrome's save picker (showSaveFilePicker) opens
// with the score's name: its SAVE button, found in the screen's layout, puts the file in Download. Returns what was
// suggested and the file written, with the text of its .mscx files.
async function androidSave(s, out, shotName) {
  const ui = uiDump();
  const save = /text="SAVE"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(ui);
  const suggested = /text="([^"]+\.mscz)"/.exec(ui)?.[1];
  screencap(join(out, `${shotName}-screen.png`));
  if (save) {
    sh(`input tap ${Math.round((Number(save[1]) + Number(save[3])) / 2)} ${Math.round((Number(save[2]) + Number(save[4])) / 2)}`);
    await sleep(3000);
  }
  let listing = '';
  for (let i = 0; i < 10 && !/\.mscz/.test(listing); i++) {
    await sleep(1000);
    try { listing = sh('ls /sdcard/Download/'); } catch { listing = ''; }
  }
  const name = listing.split(/\r?\n/).map((x) => x.trim()).find((x) => x.endsWith('.mscz'));
  // The file shows in the folder before the page has written it (created empty, then written): wait for its size
  let size = 0;
  for (let i = 0, last = -1; name && i < 20; i++) {
    try { size = Number(sh(`stat -c %s '/sdcard/Download/${name}'`).trim()); } catch { size = 0; }
    if (size > 0 && size === last) break;
    last = size;
    await sleep(1000);
  }
  let text = '';
  if (name && size > 0) {
    const local = join(out, 'saved.mscz');
    writeFileSync(local, adb(['exec-out', `cat '/sdcard/Download/${name}'`]));
    const { unzipSync, strFromU8 } = await import('fflate');
    text = Object.entries(unzipSync(readFileSync(local))).filter(([f]) => f.endsWith('.mscx')).map(([, b]) => strFromU8(b)).join('\n');
  }
  return { shown: Boolean(save), suggested, name, size, listing: listing.trim(), text };
}

// The browser loses the app's graphics, with a score open: Chrome's GPU process is ended (DevTools), as Android or
// a driver may end it. Once: the app draws again by itself (glcontexts.js). Again and again: Chrome gives the page
// no WebGL at all, and the page's bar offers to save the score, which is saved through Android's save screen.
async function gpuLoss(dir, file, url) {
  mkdirSync(dir, { recursive: true });
  const results = [];
  const check = (name, ok, detail = '') => {
    results.push({ name: `gpu: ${name}`, ok: Boolean(ok), detail });
    console.log(`${ok ? 'PASS' : 'FAIL'}  gpu: ${name}${detail ? `  (${typeof detail === 'string' ? detail : JSON.stringify(detail)})` : ''}`);
  };
  rotate('port');
  await sleep(2500);
  try { sh('rm -f /sdcard/Download/*'); } catch { /* none */ }
  const s = await connect(url);
  await s.page.locator('#open:not([disabled])').waitFor({ timeout: 300_000 });
  await sleep(2000);
  await calibrate(s);
  s.viewport = await viewportOf(s);
  makeSession(s, dir);
  const name = file.split(/[\\/]/).pop();
  await s.page.locator('#file').setInputFiles({ name, mimeType: 'application/octet-stream', buffer: readFileSync(file) });
  await sleep(8000);
  const logs = () => s.log.join('\n');
  const count = (text) => logs().split(text).length - 1;
  // The part of the page's pixels that differ between two screenshots, under the page's bar
  const differing = (a, b) => {
    let n = 0;
    const [w, h] = s.viewport;
    for (let y = 50; y < h; y++) for (let x = 0; x < w; x++) {
      const p = pixel(a, x, y);
      const q = pixel(b, x, y);
      if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) > 40) n++;
    }
    return n / (w * (h - 50));
  };
  const white = (img) => countPx(img, [0, 50, s.viewport[0], s.viewport[1]], ([r, g, b]) => r + g + b > 750) / (s.viewport[0] * (s.viewport[1] - 50));
  const before = s.shot('g0-score');
  check('a score is open and drawn', white(before) < 0.6 && (await s.page.title()).includes(name.replace(/\.mscz$/, '')), `${await s.page.title()}, ${Math.round(white(before) * 100)}% white`);

  // 1. The GPU process ends once
  await crashGpuProcess(s);
  await sleep(7000);
  const after = s.shot('g1-after-one-crash');
  check('every WebGL context is lost, asked back and restored', count('[js] WebGL context lost: asked back') >= 1 && count('[js] WebGL context restored') === count('[js] WebGL context lost: asked back'),
    `${count('[js] WebGL context lost: asked back')} lost, ${count('[js] WebGL context restored')} restored`);
  check('Qt sees the lost device and makes its graphics again', logs().includes('Graphics device lost, cleaning up scenegraph') && logs().includes('[js] WebGL context: the window draws again'));
  check('the app is drawn again as it was, by itself (no touch since the crash)', differing(before, after) < 0.02, `${Math.round(differing(before, after) * 1000) / 10}% of the pixels differ, ${Math.round(white(after) * 100)}% white`);
  check('no page error', s.errors.length === 0, s.errors.join('; '));
  await s.tap(FLOW.port.file, 1200);
  const menu = await s.windows();
  s.shot('g2-menu');
  check('a tap opens the File menu, drawn', menu.length === 2, menu);
  sh('input keyevent KEYCODE_BACK');
  await sleep(1200);
  check('and Back closes it', (await s.windows()).length === 1);

  // 2. Again, until Chrome gives the page no context back
  let gone = false;
  let crashes = 1;
  for (; crashes < 6 && !gone; crashes++) {
    await crashGpuProcess(s);
    await sleep(8000);
    gone = await s.page.evaluate(() => document.querySelector('#bar').classList.contains('graphics-gone'));
  }
  s.shot('g3-gone');
  const bar = await s.page.evaluate(() => {
    const shown = [...document.querySelectorAll('#bar > *')].filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim());
    const r = document.querySelector('#rescue-save').getBoundingClientRect();
    return { shown, save: [r.x + r.width / 2, r.y + r.height / 2], height: r.height, right: r.right };
  });
  check('after repeated crashes Chrome gives no context back, and the bar says so and offers to save and to load again', gone
    && bar.shown.join('|') === 'Notavia|The browser stopped drawing the app.|Save the score|Load the page again', { crashes, shown: bar.shown });
  check('the Save button is 44 px high and inside the page', bar.height >= 44 && bar.right <= s.viewport[0], bar);
  await s.tap(bar.save, 4000);
  const saved = await androidSave(s, dir, 'g4-save-picker');
  check("a tap on it opens Android's save screen with the score's name (the app runs on without its graphics)", saved.shown && saved.suggested === name, saved.suggested ?? 'no save screen');
  const { unzipSync, strFromU8 } = await import('fflate');
  const original = Object.entries(unzipSync(readFileSync(file))).filter(([f]) => f.endsWith('.mscx')).map(([, b]) => strFromU8(b)).join('\n');
  const notes = (text) => [...text.matchAll(/<pitch>(\d+)<\/pitch>/g)].map((m) => m[1]).join();
  check('its SAVE writes the score, with the notes of the one opened', saved.size > 0 && notes(saved.text) === notes(original) && notes(original).length > 0,
    `${saved.listing}, ${saved.size} bytes, ${notes(saved.text).split(',').length} notes`);
  check('no page error to the end', s.errors.length === 0, s.errors.join('; '));
  writeFileSync(join(dir, 'console.log'), s.log.join('\n'));
  await s.browser.close();
  // Chrome keeps the page without WebGL until it is closed: the next run starts it anew (connect)
  try { sh('am force-stop com.android.chrome'); } catch { /* not running */ }
  return results;
}

// A large score (goldberg, 119 pages) opened in Chrome on the AVD: the memory of Chrome's processes
async function bigScore(dir, file, url) {
  mkdirSync(dir, { recursive: true });
  rotate('port');
  await sleep(2000);
  const s = await connect(url);
  await s.page.locator('#open:not([disabled])').waitFor({ timeout: 300_000 });
  await sleep(2000);
  await calibrate(s);
  const before = chromeMemory();
  const t0 = Date.now();
  await s.page.locator('#file').setInputFiles({ name: 'goldberg.mscz', mimeType: 'application/octet-stream', buffer: readFileSync(file) });
  await s.page.waitForFunction(() => /goldberg/i.test(document.title), null, { timeout: 180_000 }).catch(() => {});
  await sleep(5000);
  const opened = (Date.now() - t0) / 1000;
  const after = chromeMemory();
  writeFileSync(join(dir, 'big-score-screen.png'), adb(['exec-out', 'screencap', '-p']));
  const summary = {
    title: await s.page.title(), openedInS: Math.round(opened * 10) / 10,
    chromeMBBefore: Math.round(before.chromeKB / 1024), chromeMBAfter: Math.round(after.chromeKB / 1024),
    rendererMBAfter: Math.round((after.processes.find((p) => /sandboxed/.test(p.name))?.kb ?? 0) / 1024),
    freeMB: Math.round(after.freeKB / 1024), totalMB: Math.round(after.totalKB / 1024), errors: s.errors,
  };
  writeFileSync(join(dir, 'big-score.json'), JSON.stringify({ summary, before, after }, null, 1));
  console.log(JSON.stringify(summary));
  await s.browser.close();
}

const [mode, ...args] = process.argv.slice(2);
// Item 7d: the emulator's Chrome is not driven by automation (navigator.webdriver is false), so the page would show
// "Getting started" at the first visit of each profile; "?firstlaunch=0" leaves it out, unless the address says
const withoutFirstLaunch = (url) => (/[?&]firstlaunch=/.test(url) ? url : `${url}${url.includes('?') ? '&' : '?'}firstlaunch=0`);
const urlArg = withoutFirstLaunch(args.find((a) => a.startsWith('--url='))?.slice(6) ?? `http://localhost:${APP_PORT}/`);
const rest = args.filter((a) => !a.startsWith('--url='));
if (mode === 'avd') await avd(rest[0]);
else if (mode === 'session') await session(resolve(rest[0] ?? '.cache/android-session'), urlArg);
else if (mode === 'flow') {
  const dir = resolve(rest[0] ?? '.cache/android-check');
  const all = [];
  for (const o of rest.slice(1).length ? rest.slice(1) : ['port', 'land']) {
    try { all.push(...await flow(dir, o, urlArg)); } catch (e) { all.push({ name: `${o}: the flow ran to its end`, ok: false, detail: e.stack }); console.log(`FAIL  ${o}: ${e.stack}`); }
  }
  rotate('port');
  writeFileSync(join(dir, 'results.json'), JSON.stringify(all, null, 1));
  const failed = all.filter((r) => !r.ok).length;
  console.log(`${all.length - failed} of ${all.length} passed`);
  process.exitCode = failed ? 1 : 0;
} else if (mode === 'big') await bigScore(resolve(rest[0] ?? '.cache/android-check'), rest[1], urlArg);
else if (mode === 'gpu') {
  const dir = resolve(rest[0] ?? '.cache/android-check');
  let all;
  try { all = await gpuLoss(dir, rest[1] ?? 'tests/fixtures/editor/real-keys.mscz', urlArg); } catch (e) { all = [{ name: 'gpu: the check ran to its end', ok: false, detail: e.stack }]; console.log(`FAIL  gpu: ${e.stack}`); }
  writeFileSync(join(dir, 'gpu-results.json'), JSON.stringify(all, null, 1));
  const failed = all.filter((r) => !r.ok).length;
  console.log(`${all.length - failed} of ${all.length} passed`);
  process.exitCode = failed ? 1 : 0;
} else {
  console.log('usage: android-check.mjs avd create|start|stop | session <dir> | flow <dir> [port|land] | gpu <dir> [score.mscz] | big <dir> <score.mscz>');
  process.exitCode = 2;
}
