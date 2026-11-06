// Drives playback in the WebAssembly version, step by step, and records what happened: every step's
// page time, the audio RPC (Play, Seek, Pause... with the positions they carry), screenshots, the
// playback cursor's position in each screenshot, and everything the page played, as one WAV whose
// first sample has a known page time. Expects `npm run dev:wasm` on port 8091.
//
// Usage: node tools/engine-probe/probe-playback.mjs <score> <outDir> <steps>
// <steps> is a JSON file (an array of strings) or the steps themselves, separated by spaces:
//   key:<key>            a key, in Playwright's names: key:Space, key:Shift+Space, key:Control+Home
//   click:<x>,<y>        a click at page coordinates (the first click also starts audio)
//   wait:<ms>            wait
//   shot:<name>          a screenshot, and the playback cursor found in it
//   frames:<name>:<ms>:<every ms>  screenshots during <ms>, one every <every ms> (as fast as they come)
//   move:<x>,<y>         move the mouse
//   focus                which page element has the keyboard (Qt gives each window its own)
//   mark:<label>         only a time stamp in the report
//   save:<name>          Ctrl+S, and the saved score kept as <name>.mscz
//   type:<text>          types the text;  dblclick:<x>,<y>  a double click
//   soundfont:<file>     picks the file with the page's "Add SoundFont" button
//   drop:<x>,<y>:<file>  drops the file on the app at page coordinates
// PROFILE=<dir> keeps the browser's storage in <dir>, so a second run sees what the first one kept
// (the settings, the sound font, the user's SoundFonts). Without it every run starts empty.
// Recording starts after the audio engine has started (the first click) and runs to the end.
// The report also has every focus change and whether Qt took each press (report.focus).
// summarize-playback.mjs prints the report as a timeline; track-cursor.mjs follows the cursor.
import { chromium } from '@playwright/test';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { installAudioTap, installRpcTrace, takeRecording } from './audio-taps.mjs';

const [score, outDir, stepsArg] = process.argv.slice(2);
const steps = existsSync(stepsArg) ? JSON.parse(readFileSync(stepsArg, 'utf8')) : stepsArg.split(' ').filter(Boolean);
mkdirSync(outDir, { recursive: true });
const logFile = join(outDir, 'console.log');
writeFileSync(logFile, '');

const launchOptions = {
  channel: 'chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
};
const contextOptions = { viewport: { width: 1600, height: 1000 }, acceptDownloads: true };
const browser = process.env.PROFILE ? null : await chromium.launch(launchOptions);
const context = browser
  ? await browser.newContext(contextOptions)
  : await chromium.launchPersistentContext(process.env.PROFILE, { ...launchOptions, ...contextOptions });
// With no save picker, Ctrl+S ends in a download, which the save: step keeps.
await context.addInitScript(() => {
  delete window.showSaveFilePicker;
  window.showSaveFilePicker = undefined;
});
await installAudioTap(context);
await installRpcTrace(context);
// Where the keyboard goes: every focus change in the page, inside Qt's shadow DOM too.
await context.addInitScript(() => {
  const trace = [];
  window.__focusTrace = trace;
  const name = (n) => (n && n.tagName ? `${n.tagName.toLowerCase()}${n.id ? `#${n.id}` : ''}${typeof n.className === 'string' && n.className ? `.${n.className.trim().split(/\s+/).join('.')}` : ''}` : String(n));
  for (const type of ['focusin', 'focusout']) {
    document.addEventListener(type, (e) => {
      const target = e.composedPath()[0];
      trace.push({ t: Math.round(performance.now()), type, target: name(target), related: name(e.relatedTarget) });
      if (type === 'focusout') setTimeout(() => trace.push({ t: Math.round(performance.now()), type: 'after focusout', stillInPage: target.isConnected }), 0);
    }, true);
  }
  // Whether the app took each press: Qt cancels the browser's default action, which moves the
  // focus, only for presses it accepts.
  for (const type of ['pointerdown', 'mousedown']) {
    window.addEventListener(type, (e) => {
      setTimeout(() => trace.push({ t: Math.round(e.timeStamp), type, target: name(e.composedPath()[0]), defaultPrevented: e.defaultPrevented }), 0);
    }, true);
  }
});

const page = await context.newPage();
const errors = [];
page.on('console', (m) => appendFileSync(logFile, `[${m.type()}] ${m.text()}\n`));
page.on('pageerror', (e) => errors.push(e.message));
page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });

await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
await page.waitForTimeout(1000);
await page.locator('#file').setInputFiles(score);
await page.waitForFunction((name) => document.querySelector('#status').textContent === name, basename(score));
await page.waitForTimeout(3000);

const now = () => page.evaluate(() => performance.now());
const log = [];
let audioStarted = false;

async function shot(name) {
  const t = await now();
  await page.screenshot({ path: join(outDir, `${name}.png`) });
  const entry = { step: `shot:${name}`, t: Math.round(t), file: `${name}.png` };
  log.push(entry);
  return entry;
}

for (const step of steps) {
  const [kind, ...rest] = step.split(':');
  const arg = rest.join(':');
  if (kind === 'key') {
    const t = await now();
    await page.keyboard.press(arg);
    log.push({ step, t: Math.round(t) });
  } else if (kind === 'click') {
    const [x, y] = arg.split(',').map(Number);
    const t = await now();
    await page.mouse.click(x, y);
    log.push({ step, t: Math.round(t) });
    if (!audioStarted) {
      audioStarted = true;
      // The engine starts on this click; then the app downloads the sound font and sends it over.
      await page.waitForFunction(() => window.__audioProbe.nodes > 0, null, { timeout: 30_000 }).catch(() => {});
      await page.waitForTimeout(8000);
      await page.evaluate(() => { window.__audioProbe.recording = true; });
      log.push({ step: 'recording starts', t: Math.round(await now()) });
    }
  } else if (kind === 'wait') {
    await page.waitForTimeout(Number(arg));
  } else if (kind === 'shot') {
    await shot(arg);
  } else if (kind === 'frames') {
    const [name, ms, every] = arg.split(':');
    const end = (await now()) + Number(ms);
    for (let i = 0; (await now()) < end; i++) {
      const started = Date.now();
      await shot(`${name}-${String(i).padStart(3, '0')}`);
      const left = Number(every) - (Date.now() - started);
      if (left > 0) await page.waitForTimeout(left);
    }
  } else if (kind === 'move') {
    const [x, y] = arg.split(',').map(Number);
    await page.mouse.move(x, y);
  } else if (kind === 'focus') {
    // Which element of the page has the keyboard: Qt gives each window its own elements.
    const focused = await page.evaluate(() => {
      const e = document.activeElement;
      const path = [];
      for (let n = e; n && n !== document.body; n = n.parentElement) path.push(`${n.tagName.toLowerCase()}${n.id ? `#${n.id}` : ''}${n.className && typeof n.className === 'string' ? `.${n.className.split(' ').join('.')}` : ''}`);
      return { path: path.join(' < '), windows: document.querySelectorAll('#screen canvas').length };
    });
    log.push({ step, t: Math.round(await now()), focused });
  } else if (kind === 'mark') {
    log.push({ step, t: Math.round(await now()) });
  } else if (kind === 'save') {
    const downloadPromise = page.waitForEvent('download', { timeout: 15_000 }).catch(() => null);
    const t = await now();
    await page.keyboard.press('Control+s');
    const download = await downloadPromise;
    if (download) copyFileSync(await download.path(), join(outDir, `${arg}.mscz`));
    log.push({ step, t: Math.round(t), saved: Boolean(download) });
  } else if (kind === 'type') {
    const t = await now();
    await page.keyboard.type(arg, { delay: 30 });
    log.push({ step, t: Math.round(t) });
  } else if (kind === 'soundfont') {
    const t = await now();
    await page.locator('#sound-font-file').setInputFiles(arg);
    log.push({ step, t: Math.round(t) });
  } else if (kind === 'drop') {
    // A file dropped on the app at page coordinates, as the browser sends it: dragover, then drop, on
    // the innermost element there (inside Qt's shadow DOM), bubbling up to the page.
    const at = arg.slice(0, arg.indexOf(':'));
    const file = arg.slice(arg.indexOf(':') + 1);
    const [x, y] = at.split(',').map(Number);
    const t = await now();
    const dropped = await page.evaluate(async ({ x, y, b64, name }) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const data = new DataTransfer();
      data.items.add(new File([bytes], name));
      let target = document.elementFromPoint(x, y);
      while (target?.shadowRoot) {
        const inner = target.shadowRoot.elementFromPoint(x, y);
        if (!inner || inner === target) break;
        target = inner;
      }
      const options = { dataTransfer: data, bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y };
      target.dispatchEvent(new DragEvent('dragenter', options));
      target.dispatchEvent(new DragEvent('dragover', options));
      const drop = new DragEvent('drop', options);
      target.dispatchEvent(drop);
      return { target: `${target.tagName.toLowerCase()}.${target.className}`, defaultPrevented: drop.defaultPrevented };
    }, { x, y, b64: readFileSync(file).toString('base64'), name: basename(file) });
    log.push({ step: `drop:${at}:${basename(file)}`, t: Math.round(t), dropped });
  } else if (kind === 'dblclick') {
    const [x, y] = arg.split(',').map(Number);
    const t = await now();
    await page.mouse.dblclick(x, y);
    log.push({ step, t: Math.round(t) });
  } else {
    throw new Error(`unknown step ${step}`);
  }
}
await page.waitForTimeout(500);

const rec = await takeRecording(page);
writeFileSync(join(outDir, 'record.wav'), rec.wav);

// Level in 50 ms windows of the recording, on page time, for finding when sound starts after a step.
const window50 = Math.round(rec.rate * 0.05);
const levels = [];
for (let f = 0; f + window50 <= rec.frames; f += window50) {
  let s = 0;
  for (let i = f; i < f + window50; i++) s += rec.pcm[2 * i] ** 2 + rec.pcm[2 * i + 1] ** 2;
  levels.push({ t: Math.round(rec.firstChunkAt + (f / rec.rate) * 1000), rms: +Math.sqrt(s / (2 * window50)).toFixed(5) });
}
const rpc = await page.evaluate(() => window.__rpcTrace);
const focusTrace = await page.evaluate(() => window.__focusTrace);
await page.close();

// The playback cursor is the selection colour of voice 1 (#0065BF) at alpha 178
// (NotationConfiguration::playbackCursorColor), about (77, 147, 210) over the white page. Selected
// notes are the same blue but opaque and thin, so a column counts only when at least 40 of its
// pixels have the cursor's colour. Done after the run, in another page, so it costs the app nothing.
const shots = log.filter((e) => e.file);
if (shots.length) {
  const finder = await context.newPage();
  for (const e of shots) {
    const b64 = readFileSync(join(outDir, e.file)).toString('base64');
    e.cursor = await finder.evaluate(async (data) => {
      const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(bmp, 0, 0);
      const px = g.getImageData(0, 0, bmp.width, bmp.height).data;
      const columns = [];
      for (let x = 300; x < bmp.width; x++) {
        let n = 0;
        let top = -1;
        let bottom = -1;
        for (let y = 150; y < bmp.height; y++) {
          const i = (y * bmp.width + x) * 4;
          if (Math.abs(px[i] - 77) < 30 && Math.abs(px[i + 1] - 147) < 30 && Math.abs(px[i + 2] - 210) < 30) {
            n++;
            if (top < 0) top = y;
            bottom = y;
          }
        }
        if (n >= 40) columns.push({ x, top, bottom });
      }
      if (!columns.length) return null;
      return { left: columns[0].x, right: columns.at(-1).x, top: Math.min(...columns.map((c) => c.top)), bottom: Math.max(...columns.map((c) => c.bottom)) };
    }, b64);
  }
}
const CONTROL = new Set(['PrepareToPlay', 'Play', 'Seek', 'Stop', 'Pause', 'Resume', 'SetDuration', 'SetLoop', 'ResetLoop', 'GetPlaybackStatus', 'GetPlaybackPosition']);
const report = {
  score: basename(score),
  steps: log,
  recording: { firstSampleAt: rec.firstChunkAt && Math.round(rec.firstChunkAt), seconds: +(rec.frames / rec.rate).toFixed(2), rate: rec.rate },
  control: rpc.filter((m) => CONTROL.has(m.method)),
  focus: focusTrace,
  pageErrors: errors,
};
writeFileSync(join(outDir, 'levels.json'), JSON.stringify(levels));
writeFileSync(join(outDir, 'rpc.json'), JSON.stringify(rpc));
writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 1));
console.log(JSON.stringify({ steps: log.length, control: report.control.length, pageErrors: errors }, null, 1));
await (browser ?? context).close();
