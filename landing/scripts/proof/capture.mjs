// The landing's proof (tasks L4, L10c and L43 in docs/LANDING.md): captures of the real app, the light version, made
// by driving its build in Chrome with Playwright. The score is laid out, engraved, played and exported by the app
// itself; the only thing made here is the arrangement of its three screens (compose.mjs).
//   engraving.svg        page 1 of the score, from the app's own File > Export > SVG, as the app wrote it
//   engraving-system.svg its first system, cut out by derive-engraving.mjs, in currentColor (the cover's engraving)
//   app-score.png        the app with the score open at the size of a computer, a tablet and a phone (the still)
//   app-playback.mp4     the same three screens playing the score together, each one a recording of its own, with the
//                        sound of the same bars from the app's own File > Export > WAV (the pulled-out sleeve)
//   app-playback-phone.mp4
//                        the same for a phone's width: the camera goes from one screen to the next, so the score can
//                        be read
//   app-playback-poster.png
//                        the first frame of both clips
// These are browser windows of those sizes (the tablet's and the phone's with touch), not recordings of devices.
// Expects the light version's build in dist-leve/ (npm run build:leve), which this serves itself, and ffmpeg on PATH.
// Usage, from the repository root:
//   node landing/scripts/proof/make-score.mjs
//   node landing/scripts/proof/capture.mjs [work dir] [only: svg,audio,takes,compose]
// The sound and the three pictures: `audio` exports the whole score to WAV through the app's Export dialog. `takes`
// records the app playing it in each size and, in the same take, listens to what the app sends to the speakers (a tap
// on its audio output that changes nothing it plays). `compose` lines the exported WAV up with each take's live sound
// by their note onsets. The WAV is then the one clock: at every moment each screen shows the frame it showed when the
// app sounded that moment of the score. `compose` alone redoes the clips from the work dir, without new takes.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../../../tools/leve/serve.mjs';
import { compose } from './compose.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(here, '../../..');
const SCORE = join(here, 'ode-to-joy.musicxml');
const OUT = resolve(here, '../../src/assets/proof');
const work = resolve(process.argv[2] ?? '.cache/landing-proof');
const only = new Set((process.argv[3] ?? 'svg,audio,takes,compose').split(','));
mkdirSync(work, { recursive: true });
const logFile = join(work, 'console.log');
writeFileSync(logFile, '');
const say = (text) => {
  console.log(text);
  appendFileSync(logFile, `## ${text}\n`);
};
const WAV = join(work, 'ode-to-joy.wav');

// The computer's window has the record's proportions (800 x 520); the tablet and the phone are the sizes the light
// version is checked in (docs/LEVE.md, rule 4).
const SCREENS = [
  { name: 'computer', width: 1600, height: 1040, scale: 1.5, touch: false },
  { name: 'tablet', width: 820, height: 1180, scale: 2, touch: true },
  { name: 'phone', width: 390, height: 844, scale: 3, touch: true },
];
// Where the takes stop, in seconds of the score: just before the fifth bar (four bars of 4/4 at 116 are 8.276 s)
const STOP_AT = 8.1;

const needsApp = ['svg', 'audio', 'takes'].some((step) => only.has(step));
const server = needsApp ? await serve(join(root, 'dist-leve'), { compress: false }) : null;
// The machine's own graphics, not the software ones, which leave too little of the CPU for a smooth recording. The
// device scale is the browser's own too: with the emulated one alone the screencast comes at one pixel per CSS pixel.
const launch = (scale = 1) =>
  chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', `--force-device-scale-factor=${scale}`],
  });

// A tap on the app's audio output: whatever the app connects to the speakers is also fed, unchanged, to a silent
// worklet that reports the loudness of each 128-frame block with its frame number; and the page notes, every
// 100 ms, which audio time leaves the speakers at which clock time (getOutputTimestamp). That is what puts the
// live sound on the same clock as the screencast frames. It also notes when the app says it plays and pauses, and
// where its playback cursor is on every frame (only to check the takes against each other).
const TAP = () => {
  window.__env = [];
  window.__clock = [];
  window.__status = [];
  window.__cursor = [];
  window.__tap = { rate: 0, on: false };
  const now = () => (performance.timeOrigin + performance.now()) / 1000;
  addEventListener('DOMContentLoaded', () => {
    new MutationObserver(() => window.__status.push([document.body.dataset.play ?? '', now()])).observe(document.body, {
      attributes: true,
      attributeFilter: ['data-play'],
    });
    const tick = () => {
      const cursor = document.querySelector('.play-cursor');
      const page = document.querySelector('canvas.page');
      if (cursor && !cursor.hidden && page) {
        const box = page.getBoundingClientRect();
        window.__cursor.push([now(), (cursor.getBoundingClientRect().left - box.left) / box.width]);
      }
      requestAnimationFrame(tick);
    };
    tick();
  });
  const connect = AudioNode.prototype.connect;
  const source = `class Tap extends AudioWorkletProcessor {
    process(inputs) {
      const ch = inputs[0] && inputs[0][0];
      let sum = 0;
      if (ch) for (let i = 0; i < ch.length; i++) sum += ch[i] * ch[i];
      this.port.postMessage([currentFrame, ch ? Math.sqrt(sum / ch.length) : 0]);
      return true;
    }
  }
  registerProcessor('melodraft-tap', Tap);`;
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  AudioNode.prototype.connect = function (destination, ...rest) {
    const result = connect.call(this, destination, ...rest);
    if (destination instanceof AudioDestinationNode && !window.__tap.on) {
      window.__tap.on = true;
      const ctx = this.context;
      const from = this;
      window.__tap.rate = ctx.sampleRate;
      ctx.audioWorklet.addModule(url).then(() => {
        const tap = new AudioWorkletNode(ctx, 'melodraft-tap', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
        const silent = new GainNode(ctx, { gain: 0 });
        tap.port.onmessage = (event) => window.__env.push(event.data);
        connect.call(from, tap);
        connect.call(tap, silent);
        connect.call(silent, ctx.destination);
        setInterval(() => {
          const ts = ctx.getOutputTimestamp();
          if (ts.contextTime > 0) window.__clock.push([ts.contextTime, (performance.timeOrigin + ts.performanceTime) / 1000]);
        }, 100);
      });
    }
    return result;
  };
};

async function openApp({ width, height, scale = 1, touch = false, tap = false }) {
  const browser = await launch(scale);
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    hasTouch: touch,
    isMobile: touch,
    locale: 'en-US',
    acceptDownloads: true,
  });
  // Without the save pickers the app writes its exports as downloads
  await context.addInitScript(() => {
    delete window.showSaveFilePicker;
    delete window.showDirectoryPicker;
  });
  if (tap) await context.addInitScript(TAP);
  const page = await context.newPage();
  page.on('console', (m) => appendFileSync(logFile, `[${m.type()}] ${m.text()}\n`));
  page.on('pageerror', (e) => say(`pageerror: ${e.message}`));
  await page.goto(server.url);
  await page.locator('body[data-engine="ready"]').waitFor({ timeout: 60_000 });
  await page.locator('#file').setInputFiles(SCORE);
  await page.locator('canvas.page').waitFor({ timeout: 60_000 });
  await page.waitForTimeout(2500);
  // No focus ring left over from opening the file
  await page.evaluate(() => document.activeElement?.blur());
  return { browser, context, page };
}

async function exportAs(format) {
  const { browser, page } = await openApp({ width: 1600, height: 1000 });
  await page.locator('.tool').getByRole('button', { name: 'Export', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await dialog.locator('select').filter({ has: page.locator(`option[value="${format}"]`) }).first().selectOption(format);
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(work, `${format}-dialog.png`) });
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 180_000 }),
    dialog.getByRole('button', { name: 'Export…' }).click(),
  ]);
  const bytes = readFileSync(await download.path());
  say(`${format}: the app exported ${download.suggestedFilename()}, ${bytes.length} bytes`);
  await browser.close();
  return bytes;
}

// 1. The engraving: File > Export, SVG
if (only.has('svg')) {
  writeFileSync(join(OUT, 'engraving.svg'), await exportAs('svg'));
  execFileSync(process.execPath, [join(here, 'derive-engraving.mjs')], { stdio: 'inherit' });
}

// 2. The sound: File > Export, WAV, the whole score (its first bars are the clip's)
if (only.has('audio')) writeFileSync(WAV, await exportAs('wav'));

// 3. The takes: the app playing the score in each size. Frames from Chrome's screencast (each with its time), and the
// live sound's loudness on the same clock.
if (only.has('takes')) {
  for (const screen of SCREENS) {
    const { browser, context, page } = await openApp({ ...screen, tap: true });
    // The first Play downloads the sounds and starts the audio engine; then back to the start
    const status = (wanted) => page.waitForFunction((s) => document.body.dataset.play === s, wanted, { timeout: 60_000 });
    await page.locator('#play').click();
    await status('running');
    await page.waitForTimeout(3000);
    await page.locator('#play').click();
    await page.waitForFunction(() => document.body.dataset.play !== 'running');
    await page.locator('#rewind').click();
    await page.mouse.move(screen.width - 4, screen.height / 2); // off the buttons, no hover left on them
    await page.evaluate(() => document.activeElement?.blur());
    await page.waitForTimeout(2500);

    const dir = join(work, screen.name);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: join(dir, 'still.png') });
    const cdp = await context.newCDPSession(page);
    const frames = [];
    cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
      const file = join(dir, `${String(frames.length).padStart(5, '0')}.jpg`);
      frames.push({ file, t: metadata.timestamp });
      writeFileSync(file, Buffer.from(data, 'base64'));
      await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    });
    await page.evaluate(() => { window.__env.length = 0; window.__status.length = 0; window.__cursor.length = 0; });
    await cdp.send('Page.startScreencast', {
      format: 'jpeg',
      quality: 95,
      maxWidth: screen.width * screen.scale,
      maxHeight: screen.height * screen.scale,
      everyNthFrame: 1,
    });
    await page.waitForTimeout(1800); // the score still
    const playAt = Date.now() / 1000;
    await page.keyboard.press('Space');
    await page.waitForFunction(
      (stop) => {
        const [min, sec] = document.querySelector('#play-time').textContent.split(':').map(Number);
        return min * 60 + sec >= stop;
      },
      STOP_AT,
      { polling: 'raf', timeout: 30_000 },
    );
    await page.keyboard.press('Space'); // pause
    await page.waitForTimeout(2200);
    const endAt = Date.now() / 1000;
    await cdp.send('Page.stopScreencast');
    // The screencast may leave out the last change of a page that then stays still, which here is the pause itself: the
    // window would end the clip still "playing". So its paused state is a screenshot, put right after the pause.
    const paused = join(dir, 'paused.png');
    await page.screenshot({ path: paused });
    const live = await page.evaluate(() => ({ rate: window.__tap.rate, env: window.__env, clock: window.__clock, status: window.__status, cursor: window.__cursor }));
    await browser.close();
    const pausedAt = live.status.find(([s, t]) => s === 'paused' && t > playAt)[1];
    frames.push({ file: paused, t: Math.max(pausedAt, frames.at(-1).t) + 0.001 });
    writeFileSync(join(dir, 'take.json'), JSON.stringify({ ...screen, frames, playAt, endAt, live }));
    say(`${screen.name}: ${frames.length} frames in ${(endAt - frames[0].t).toFixed(1)} s; ${live.env.length} blocks of live sound at ${live.rate} Hz; ${JSON.stringify(live.status.map(([s, t]) => [s, Number((t - playAt).toFixed(3))]))}`);
  }
}

await server?.close();

// 4. The arrangement, the clips and the still
if (only.has('compose')) await compose({ work, wav: WAV, out: OUT, screens: SCREENS.map((s) => s.name), say });

say('done');
process.exit(0);
