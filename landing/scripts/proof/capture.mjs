// The landing's proof (task L4 in docs/LANDING.md): captures of the real app, made by driving the WebAssembly
// version in Chrome with Playwright. Nothing here is drawn or retouched: the score is laid out, engraved, played
// and exported by the app itself.
//   engraving.svg        page 1 of the score, from the app's own File > Export > SVG, as the app wrote it
//   engraving-system.svg its first system, cut out by derive-engraving.mjs, in currentColor (the cover's engraving)
//   app-score.png        the app with the score open and its first note selected (the inner sleeve)
//   app-playback.mp4 and app-playback-poster.png
//                        the app playing the score, the playback cursor running over it (the pulled-out sleeve),
//                        with the sound of the same bars from the app's own File > Export > WAV (task L10c)
// Expects `npm run dev:wasm` on port 8091 (from the repository root) and ffmpeg on the PATH.
// Usage, from the repository root:
//   node landing/scripts/proof/make-score.mjs
//   node landing/scripts/proof/capture.mjs [work dir] [only: svg,still,audio,video,mux]
//   (the clip of L10c: `node landing/scripts/proof/capture.mjs .cache/landing-proof audio`, then with GPU=1 set,
//   `... video,mux`: with the software WebGL the screencast gets ~10 frames a second; with the GPU, ~28)
// The sound: `audio` exports the whole score to WAV through the app's Export dialog. `video` records the app
// playing it and, in the same take, listens to what the app sends to the speakers (a tap on its audio output that
// changes nothing it plays). `mux` lines the exported WAV up with that live sound by their note onsets, so each
// note sounds where the app sounded it under the cursor, and joins it to the video as AAC. `mux` alone redoes the
// join from the work dir, without a new take.
import { chromium } from '@playwright/test';
import { execFileSync, execSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const SCORE = join(here, 'ode-to-joy.musicxml');
const OUT = resolve(here, '../../src/assets/proof');
const work = resolve(process.argv[2] ?? '.cache/landing-proof');
const only = new Set((process.argv[3] ?? 'svg,still,audio,video,mux').split(','));
mkdirSync(work, { recursive: true });
mkdirSync(OUT, { recursive: true });
const logFile = join(work, 'console.log');
writeFileSync(logFile, '');
const say = (text) => {
  console.log(text);
  appendFileSync(logFile, `## ${text}\n`);
};
const WAV = join(work, 'ode-to-joy.wav');
const TAKE = join(work, 'take.json');
const VIDEO = join(work, 'video.mp4');

const needsBrowser = ['svg', 'still', 'audio', 'video'].some((step) => only.has(step));
const browser = needsBrowser
  ? await chromium.launch({
      channel: 'chrome',
      headless: true,
      // GPU=1: the machine's own graphics instead of the software WebGL, which leaves the CPU to the app's audio
      args: process.env.GPU === '1'
        ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']
        : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
    })
  : null;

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

// A tap on the app's audio output: whatever the app connects to the speakers is also fed, unchanged, to a silent
// worklet that reports the loudness of each 128-frame block with its frame number; and the page notes, every
// 100 ms, which audio time leaves the speakers at which clock time (getOutputTimestamp). That is what puts the
// live sound on the same clock as the screencast frames.
const TAP = () => {
  window.__env = [];
  window.__clock = [];
  window.__tap = { rate: 0, on: false };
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
  registerProcessor('notavia-tap', Tap);`;
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  AudioNode.prototype.connect = function (destination, ...rest) {
    const result = connect.call(this, destination, ...rest);
    if (destination instanceof AudioDestinationNode && !window.__tap.on) {
      window.__tap.on = true;
      const ctx = this.context;
      const from = this;
      window.__tap.rate = ctx.sampleRate;
      ctx.audioWorklet.addModule(url).then(() => {
        const tap = new AudioWorkletNode(ctx, 'notavia-tap', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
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

async function openApp({ viewport, deviceScaleFactor = 1, pickers = false, tap = false }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor });
  if (pickers) await context.addInitScript(PICKERS);
  if (tap) await context.addInitScript(TAP);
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
// `impeccable embed-prompt`, and in the video as its "comment".
// (No double quotes, percent signs or carets in these texts: on Windows they go through cmd.)
const SOURCE = 'Not generated: a capture of the real app (Notavia, MuseScore Studio 4.7.6 built for WebAssembly), served by npm run dev:wasm and driven in headless Chrome by landing/scripts/proof/capture.mjs, with the score Ode to Joy (Beethoven, public domain; landing/scripts/proof/ode-to-joy.musicxml) open';
const ORIGIN = {
  still: `${SOURCE}. Page screenshot, 1200 x 780 CSS px at device scale 2, first note selected, no retouching.`,
  video: (sound) => `${SOURCE}. Picture: Chrome screencast frames while the app plays the score (Space), encoded by ffmpeg, no retouching. Sound: the same score exported by the app itself (File > Export > WAV), placed by its note onsets on the sound the app played during the same take (tapped from its audio output), so each note sounds under the playback cursor; ${sound}; AAC.`,
  poster: `${SOURCE}. First frame of app-playback.mp4, before playback starts, no retouching.`,
};
const embed = (file, text) => {
  const cli = resolve(here, '../../../.claude/skills/impeccable/scripts', process.platform === 'win32' ? 'impeccable.cmd' : 'impeccable');
  if (process.platform === 'win32') execSync(`"${cli}" embed-prompt "${join(OUT, file)}" --prompt "${text}"`, { stdio: 'inherit' });
  else execFileSync(cli, ['embed-prompt', join(OUT, file), '--prompt', text], { stdio: 'inherit' });
};
const ff = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });

// The score's first note, in a 1200 x 780 window (from the screenshots: the score at the app's 100 %)
const FIRST_NOTE = [509, 391];

// Positions in a 1600 x 1000 window, from tools/engine-probe/keys/export-formats.mjs and export-audio.mjs
const MENU = { file: [18, 55], exportItem: [70, 316] };
const DIALOG = { format: [1024, 422], formatItem: (i) => [1000, 430 + 30 * i], exportButton: [991, 758] };
const FORMAT = { svg: 2, wav: 4 }; // in the Format list, which opens with PDF (0) over the dropdown

async function exportAs(page, format, folder) {
  await page.mouse.click(...MENU.file);
  await page.waitForTimeout(800);
  await page.mouse.click(...MENU.exportItem);
  await page.waitForTimeout(2500);
  await page.mouse.click(...DIALOG.format);
  await page.waitForTimeout(800);
  await page.mouse.click(...DIALOG.formatItem(FORMAT[format]));
  await page.waitForTimeout(1000);
  await page.screenshot({ path: join(work, `${format}-dialog.png`) });
  await page.evaluate((f) => { window.__folder = f; document.querySelector('#status').textContent = ''; }, folder);
  await page.mouse.click(...DIALOG.exportButton);
  await page.waitForFunction(() => /^(Exported|Could not|Downloaded|Nothing)/.test(document.querySelector('#status').textContent), null, { timeout: 300_000 }).catch(() => {});
  await page.waitForTimeout(500);
  say(`${format}: ${await page.locator('#status').textContent()}`);
}

// 1. The engraving: File > Export, SVG, Export…
if (only.has('svg')) {
  say('svg: File > Export > SVG');
  const { context, page } = await openApp({ viewport: { width: 1600, height: 1000 }, pickers: true });
  await exportAs(page, 'svg', 'svg');
  const files = (await page.evaluate(() => window.__readAll('svg'))).filter(([n]) => n.endsWith('.svg'));
  say(`svg: ${files.map(([n]) => n).join(', ') || 'nothing'}`);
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

// 3. The sound: File > Export, WAV, the whole score (its first bars are the clip's)
if (only.has('audio')) {
  say('audio: File > Export > WAV');
  const { context, page } = await openApp({ viewport: { width: 1600, height: 1000 }, pickers: true });
  // A press on the score starts the audio engine, which the audio export runs in (as export-audio.mjs)
  await page.mouse.click(800, 900);
  await page.waitForFunction(() => window.muapi?.Module?.audioProcessingStarted === true, null, { timeout: 120_000 });
  await page.waitForTimeout(2000);
  await exportAs(page, 'wav', 'wav');
  // Read from another tab of the same origin: a few MB read in the app's tab can make its software WebGL drop
  // its context (export-audio.mjs)
  const reader = await context.newPage();
  await reader.goto('http://localhost:8091/distr/config.js', { waitUntil: 'commit' });
  const files = await reader.evaluate(async () => {
    const out = [];
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('wav');
    for await (const [name, h] of dir.entries()) {
      if (h.kind !== 'file' || !name.endsWith('.wav')) continue;
      const blob = await h.getFile();
      const url = await new Promise((done) => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(blob); });
      out.push([name, url.slice(url.indexOf(',') + 1)]);
    }
    return out;
  }).catch(() => []);
  say(`audio: ${files.map(([n]) => n).join(', ') || 'nothing'}`);
  if (!files.length) throw new Error('the WAV export wrote nothing');
  writeFileSync(WAV, Buffer.from(files[0][1], 'base64'));
  await context.close();
}

// 4. The video: the app playing the score. Frames from Chrome's screencast (each with its time), then ffmpeg;
// and the live sound's loudness on the same clock, for the mux.
if (only.has('video')) {
  say('video');
  const { context, page } = await openApp({ viewport: { width: 1200, height: 780 }, deviceScaleFactor: 2, tap: true });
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
  await page.evaluate(() => { window.__env.length = 0; });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: 2400, maxHeight: 1560, everyNthFrame: 1 });
  await page.waitForTimeout(1200); // the score still, with the note selected
  const playAt = Date.now() / 1000;
  await page.keyboard.press('Space');
  await page.waitForTimeout(Number(process.env.PLAY_MS ?? 9000));
  const stopAt = Date.now() / 1000;
  await page.keyboard.press('Space'); // stop
  await page.waitForTimeout(1000);
  const endAt = Date.now() / 1000;
  await cdp.send('Page.stopScreencast');
  const live = await page.evaluate(() => ({ rate: window.__tap.rate, env: window.__env, clock: window.__clock }));
  await context.close();
  say(`video: ${frames.length} frames, playback pressed ${(playAt - frames[0].t).toFixed(2)} s in; live sound: ${live.env.length} blocks at ${live.rate} Hz`);
  writeFileSync(TAKE, JSON.stringify({ frames: frames.map((f) => f.t), playAt, stopAt, endAt, live }));

  // Each frame lasts until the next one; the last until the end
  const list = frames.map((f, i) => `file '${f.file.replaceAll('\\', '/')}'\nduration ${((frames[i + 1]?.t ?? endAt) - f.t).toFixed(4)}`);
  list.push(`file '${frames.at(-1).file.replaceAll('\\', '/')}'`);
  const listFile = join(work, 'frames.ffconcat');
  writeFileSync(listFile, `ffconcat version 1.0\n${list.join('\n')}\n`);
  // 1600 x 1040: the sleeve shows it at 800 x 520 CSS pixels, so twice that for sharp screens
  const vf = 'fps=30,scale=1600:1040:flags=lanczos,format=yuv420p';
  ff(['-f', 'concat', '-safe', '0', '-i', listFile, '-vf', vf, '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-tune', 'stillimage', '-an', VIDEO]);
  ff(['-i', frames[0].file, '-vf', 'scale=1600:1040:flags=lanczos', join(OUT, 'app-playback-poster.png')]);
  embed('app-playback-poster.png', ORIGIN.poster);
}

await browser?.close();

// 5. The join: the exported WAV, placed by its note onsets on the live sound of the take, cut where the take
// stopped playing (with the app's short release), raised to a peak of -1 dBFS, then AAC next to the video.
if (only.has('mux')) {
  if (!existsSync(WAV) || !existsSync(TAKE) || !existsSync(VIDEO)) throw new Error(`mux needs ${WAV}, ${TAKE} and ${VIDEO} (steps audio and video)`);
  const take = JSON.parse(readFileSync(TAKE, 'utf8'));
  const { rate, env, clock } = take.live;
  const t0 = take.frames[0];

  // Audio time to clock time, from the getOutputTimestamp pairs of the take (a least-squares line; the pairs from
  // before the engine ran its sound steadily would bend it)
  const pairs = clock.filter(([, at]) => at >= take.playAt - 2 && at <= take.endAt);
  const n = pairs.length;
  const mx = pairs.reduce((s, c) => s + c[0], 0) / n;
  const my = pairs.reduce((s, c) => s + c[1], 0) / n;
  const slope = pairs.reduce((s, c) => s + (c[0] - mx) * (c[1] - my), 0) / pairs.reduce((s, c) => s + (c[0] - mx) ** 2, 0);
  const toClock = (audioTime) => my + slope * (audioTime - mx);

  // Both sounds as onset strength on a 5 ms grid: the rise of the log loudness
  const STEP = 0.005;
  const onsetCurve = (points, start, end) => {
    const bins = new Float64Array(Math.ceil((end - start) / STEP));
    for (const [t, v] of points) {
      const i = Math.floor((t - start) / STEP);
      if (i >= 0 && i < bins.length && v > bins[i]) bins[i] = v;
    }
    const out = new Float64Array(bins.length);
    for (let i = 2; i < bins.length; i++) out[i] = Math.max(0, Math.log10(bins[i] + 1e-4) - Math.log10(bins[i - 2] + 1e-4));
    return out;
  };
  const liveStart = take.playAt - 0.5;
  const liveEnd = take.stopAt;
  const liveCurve = onsetCurve(env.map(([frame, v]) => [toClock(frame / rate), v]), liveStart, liveEnd);

  const pcm = execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', WAV, '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  const samples = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length / 4);
  const wavBlocks = [];
  for (let i = 0; i + 128 <= samples.length; i += 128) {
    let sum = 0;
    for (let j = i; j < i + 128; j++) sum += samples[j] * samples[j];
    wavBlocks.push([i / 48000, Math.sqrt(sum / 128)]);
  }
  const wavCurve = onsetCurve(wavBlocks, 0, liveEnd - take.playAt + 1);

  // The lag (in grid steps) that puts the WAV's start on the live grid: the best match of the two onset curves,
  // over the whole take and over each third of it (the thirds show whether the take kept its tempo)
  const match = (from, to, lo, hi) => {
    let best = -Infinity;
    let at = lo;
    const scores = [];
    for (let lag = lo; lag <= hi; lag++) {
      let s = 0;
      for (let i = Math.max(from, lag); i < to && i - lag < wavCurve.length; i++) s += liveCurve[i] * wavCurve[i - lag];
      scores.push(s);
      if (s > best) [best, at] = [s, lag];
    }
    const k = at - lo;
    const [a, b, c] = [scores[k - 1] ?? best, best, scores[k + 1] ?? best];
    const refine = a - 2 * b + c < 0 ? (0.5 * (a - c)) / (a - 2 * b + c) : 0;
    return at + refine;
  };
  const lag = match(0, liveCurve.length, 0, Math.round(2.5 / STEP));
  const thirds = [0, 1, 2].map((k) => {
    const from = Math.round((0.5 + (k * (liveEnd - take.playAt)) / 3) / STEP);
    const to = Math.round((0.5 + ((k + 1) * (liveEnd - take.playAt)) / 3) / STEP);
    return (match(from, to, Math.round(lag) - 40, Math.round(lag) + 40) - lag) * STEP * 1000;
  });
  const wavAt = liveStart + lag * STEP; // clock time of the WAV's start
  const delay = wavAt - t0; // where the WAV starts in the video
  const latency = wavAt - take.playAt; // from the Space press to the first note
  const stopInWav = take.stopAt + latency - wavAt; // where the take stopped playing, in the WAV
  say(`mux: the WAV starts ${delay.toFixed(3)} s into the video (${(latency * 1000).toFixed(0)} ms after Space); thirds of the take off by ${thirds.map((d) => `${d.toFixed(0)} ms`).join(', ')}; cut at ${stopInWav.toFixed(3)} s of the WAV`);
  if (thirds.some((d) => Math.abs(d) > 40)) throw new Error('the take did not keep its tempo: the exported sound cannot be lined up with it; record it again');

  let peak = 0;
  for (let i = 0; i < Math.min(samples.length, (stopInWav + 0.3) * 48000); i++) peak = Math.max(peak, Math.abs(samples[i]));
  const gain = Math.max(0, Math.min(24, -1 - 20 * Math.log10(peak)));
  const duration = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', VIDEO]).toString().trim());
  const RELEASE = 0.25;
  const filter = [
    `[1:a]atrim=0:${(stopInWav + RELEASE).toFixed(4)}`,
    'asetpts=PTS-STARTPTS',
    `volume=${gain.toFixed(2)}dB`,
    `afade=t=out:st=${stopInWav.toFixed(4)}:d=${RELEASE}`,
    `adelay=${Math.round(delay * 1000)}:all=1`,
    `apad=whole_dur=${duration}`,
    `atrim=0:${duration}[a]`,
  ].join(',');
  const sound = `the WAV starts ${delay.toFixed(3)} s in and is cut with a ${RELEASE * 1000} ms fade where the take stopped playing; level raised ${gain.toFixed(1)} dB to peak at -1 dBFS`;
  ff(['-i', VIDEO, '-i', WAV, '-filter_complex', filter, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', '-metadata', `comment=${ORIGIN.video(sound)}`, join(OUT, 'app-playback.mp4')]);
  writeFileSync(join(work, 'mux.json'), JSON.stringify({ delay, latency, stopInWav, thirds, gain, duration }, null, 2));
  say('mux: app-playback.mp4 written');
}

say('done');
