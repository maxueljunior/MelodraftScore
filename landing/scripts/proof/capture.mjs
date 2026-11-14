// The landing's proof (task L4 in docs/LANDING.md): captures of the real app, made by driving the WebAssembly
// version in Chrome with Playwright. Nothing here is drawn or retouched: the score is laid out, engraved, played
// and exported by the app itself.
//   engraving.svg        page 1 of the score, from the app's own File > Export > SVG, as the app wrote it
//   engraving-system.svg its first system, cut out by derive-engraving.mjs, in currentColor (the cover's engraving)
//   app-score.png        the app with the score open and its first note selected (the inner sleeve)
//   app-playback.mp4/.webm and app-playback-poster.png
//                        the app playing the score, the playback cursor running over it (the pulled-out sleeve)
// Expects `npm run dev:wasm` on port 8091 (from the repository root) and ffmpeg on the PATH.
// Usage, from the repository root:
//   node landing/scripts/proof/make-score.mjs
//   node landing/scripts/proof/capture.mjs [work dir] [only: svg,still,video]
import { chromium } from '@playwright/test';
import { execFileSync, execSync } from 'node:child_process';
import { appendFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const SCORE = join(here, 'ode-to-joy.musicxml');
const OUT = resolve(here, '../../src/assets/proof');
const work = resolve(process.argv[2] ?? '.cache/landing-proof');
const only = new Set((process.argv[3] ?? 'svg,still,video').split(','));
mkdirSync(work, { recursive: true });
mkdirSync(OUT, { recursive: true });
const logFile = join(work, 'console.log');
writeFileSync(logFile, '');
const say = (text) => {
  console.log(text);
  appendFileSync(logFile, `## ${text}\n`);
};

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

// The browser's save and folder pickers return handles in the browser's private file system, as in
// tools/engine-probe/keys/export-formats.mjs: everything after them (the dialog, the app's writer) is the app's.
const PICKERS = () => {
  const root = () => navigator.storage.getDirectory();
  window.__readAll = async (dirName) => {
    const out = [];
    let dir;
    try {
      dir = await (await root()).getDirectoryHandle(dirName);
    } catch {
      return out;
    }
    for await (const [name, h] of dir.entries()) {
      if (h.kind === 'file') out.push([name, [...new Uint8Array(await (await h.getFile()).arrayBuffer())]]);
    }
    return out;
  };
  const pickFolder = async () => (await root()).getDirectoryHandle(window.__folder ?? 'out', { create: true });
  window.showSaveFilePicker = async (options) => (await pickFolder()).getFileHandle(options.suggestedName, { create: true });
  window.showDirectoryPicker = async () => pickFolder();
};

async function openApp({ viewport, deviceScaleFactor = 1, pickers = false }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor });
  if (pickers) await context.addInitScript(PICKERS);
  const page = await context.newPage();
  page.on('console', (m) => appendFileSync(logFile, `[${m.type()}] ${m.text()}\n`));
  page.on('pageerror', (e) => appendFileSync(logFile, `[pageerror] ${e.message}\n`));
  await page.goto('http://localhost:8091/', { waitUntil: 'commit' });
  await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
  await page.waitForTimeout(1500);
  await page.locator('#file').setInputFiles(SCORE);
  await page.waitForFunction((n) => document.querySelector('#status').textContent === n, basename(SCORE), { timeout: 60_000 });
  await page.waitForTimeout(4000);
  return { context, page };
}

// Provenance (impeccable: every shipping raster carries its origin). Embedded in the PNGs with
// `impeccable embed-prompt`, and in the videos as their "comment".
// (No double quotes, percent signs or carets in these texts: on Windows they go through cmd.)
const SOURCE = 'Not generated: a capture of the real app (Notavia, MuseScore Studio 4.7.6 built for WebAssembly), served by npm run dev:wasm and driven in headless Chrome by landing/scripts/proof/capture.mjs, with the score Ode to Joy (Beethoven, public domain; landing/scripts/proof/ode-to-joy.musicxml) open';
const ORIGIN = {
  still: `${SOURCE}. Page screenshot, 1200 x 780 CSS px at device scale 2, first note selected, no retouching.`,
  video: `${SOURCE}. Chrome screencast frames while the app plays the score (Space), encoded by ffmpeg, no retouching.`,
  poster: `${SOURCE}. First frame of app-playback.mp4, before playback starts, no retouching.`,
};
const embed = (file, text) => {
  const cli = resolve(here, '../../../.claude/skills/impeccable/scripts', process.platform === 'win32' ? 'impeccable.cmd' : 'impeccable');
  if (process.platform === 'win32') execSync(`"${cli}" embed-prompt "${join(OUT, file)}" --prompt "${text}"`, { stdio: 'inherit' });
  else execFileSync(cli, ['embed-prompt', join(OUT, file), '--prompt', text], { stdio: 'inherit' });
};

// The score's first note, in a 1200 x 780 window (from the screenshots: the score at the app's 100 %)
const FIRST_NOTE = [509, 391];

// 1. The engraving: File > Export, SVG, Export… (positions in a 1600 x 1000 window, from export-formats.mjs)
if (only.has('svg')) {
  say('svg: File > Export > SVG');
  const { context, page } = await openApp({ viewport: { width: 1600, height: 1000 }, pickers: true });
  await page.mouse.click(18, 55); // File
  await page.waitForTimeout(800);
  await page.mouse.click(70, 316); // Export…
  await page.waitForTimeout(2500);
  await page.mouse.click(1024, 422); // the Format dropdown, on PDF
  await page.waitForTimeout(800);
  await page.mouse.click(1000, 490); // SVG, two below PDF
  await page.waitForTimeout(1000);
  await page.screenshot({ path: join(work, 'svg-dialog.png') });
  await page.evaluate(() => { window.__folder = 'svg'; document.querySelector('#status').textContent = ''; });
  await page.mouse.click(991, 758); // Export…
  await page.waitForFunction(() => /^(Exported|Could not|Downloaded|Nothing)/.test(document.querySelector('#status').textContent), null, { timeout: 30_000 }).catch(() => {});
  await page.waitForTimeout(500);
  const files = (await page.evaluate(() => window.__readAll('svg'))).filter(([n]) => n.endsWith('.svg'));
  say(`svg: ${files.map(([n]) => n).join(', ') || 'nothing'}; ${await page.locator('#status').textContent()}`);
  if (!files.length) throw new Error('the SVG export wrote nothing');
  writeFileSync(join(OUT, 'engraving.svg'), Buffer.from(files.sort()[0][1]));
  execFileSync(process.execPath, [join(here, 'derive-engraving.mjs')], { stdio: 'inherit' });
  await context.close();
}

// 2. The still: the app with the score open and its first note selected, at twice the pixels
if (only.has('still')) {
  say('still');
  const { context, page } = await openApp({ viewport: { width: 1200, height: 780 }, deviceScaleFactor: 2 });
  await page.mouse.click(...FIRST_NOTE);
  // The click also starts the audio engine: wait for its samples, so the playback controls are on, not greyed
  await page.waitForTimeout(12_000);
  await page.mouse.move(1180, 700); // the pointer off the score
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(OUT, 'app-score.png') });
  embed('app-score.png', ORIGIN.still);
  await context.close();
}

// 3. The video: the app playing the score. Frames from Chrome's screencast (each with its time), then ffmpeg.
if (only.has('video')) {
  say('video');
  const { context, page } = await openApp({ viewport: { width: 1200, height: 780 }, deviceScaleFactor: 2 });
  // The first click starts the audio engine; the app then fetches its sound font and sends it over (probe-playback.mjs)
  await page.mouse.click(...FIRST_NOTE);
  await page.waitForTimeout(10_000);
  await page.mouse.move(1180, 700);
  await page.waitForTimeout(500);

  const framesDir = join(work, 'frames');
  rmSync(framesDir, { recursive: true, force: true });
  mkdirSync(framesDir, { recursive: true });
  const cdp = await context.newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    const file = join(framesDir, `${String(frames.length).padStart(5, '0')}.jpg`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    frames.push({ file, t: metadata.timestamp });
    await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: 2400, maxHeight: 1560, everyNthFrame: 1 });
  await page.waitForTimeout(1200); // the score still, with the note selected
  const playAt = Date.now() / 1000;
  await page.keyboard.press('Space');
  await page.waitForTimeout(Number(process.env.PLAY_MS ?? 9000));
  await page.keyboard.press('Space'); // stop
  await page.waitForTimeout(1000);
  const endAt = Date.now() / 1000;
  await cdp.send('Page.stopScreencast');
  await context.close();
  say(`video: ${frames.length} frames, playback pressed ${(playAt - frames[0].t).toFixed(2)} s in`);

  // Each frame lasts until the next one; the last until the end
  const list = frames.map((f, i) => `file '${f.file.replaceAll('\\', '/')}'\nduration ${((frames[i + 1]?.t ?? endAt) - f.t).toFixed(4)}`);
  list.push(`file '${frames.at(-1).file.replaceAll('\\', '/')}'`);
  const listFile = join(work, 'frames.ffconcat');
  writeFileSync(listFile, `ffconcat version 1.0\n${list.join('\n')}\n`);
  const ff = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
  // 1600 x 1040: the sleeve shows it at 800 x 520 CSS pixels, so twice that for sharp screens
  const vf = 'fps=30,scale=1600:1040:flags=lanczos,format=yuv420p';
  const meta = ['-metadata', `comment=${ORIGIN.video}`];
  ff(['-f', 'concat', '-safe', '0', '-i', listFile, '-vf', vf, '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-tune', 'stillimage', '-movflags', '+faststart', '-an', ...meta, join(OUT, 'app-playback.mp4')]);
  ff(['-f', 'concat', '-safe', '0', '-i', listFile, '-vf', vf, '-c:v', 'libvpx-vp9', '-crf', '34', '-b:v', '0', '-row-mt', '1', '-an', ...meta, join(OUT, 'app-playback.webm')]);
  ff(['-i', frames[0].file, '-vf', 'scale=1600:1040:flags=lanczos', join(OUT, 'app-playback-poster.png')]);
  embed('app-playback-poster.png', ORIGIN.poster);
}

await browser.close();
say('done');
