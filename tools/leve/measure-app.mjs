// Measures the light version's real page (dist-leve/, from `npm run build:leve`): what it downloads to show a
// score, and how much memory it uses with the score open.
//   node tools/leve/measure-app.mjs [score.mscz ...] [--no-brotli] [--fast4g] [--play]
// The page is served by serve.mjs with Brotli, as a web host would, and opened in headless Chromium, which
// opens the score through the page's own file input. Prints one JSON line per score.
// `--fast4g` slows the network down as Chrome's "Fast 4G" profile (165 ms of latency, 1.01 MB/s down), through the
// Chrome DevTools Protocol, for the page and for its worker (which downloads the engine and its data).
// `--play` then presses Play and measures again after 5 seconds of music: what playing downloaded (the audio
// engine, the sound font, the articulation profiles), how long the first sound took, and the memory while it plays.
// `--blocks` (with `--play`, item L5h) counts the blocks of audio that came late while it plays (`--seconds=N` of
// music, 5 without it): a probe joined to the worklet's script times each block against the audio clock, from the
// first block with sound, and the audio engine's log is read for samples decoded by a note as it started.
// `--export=<format>` (item L6c: wav, mp3, ogg, flac or aac; item L6g: mp4) then exports the score in that audio format through the
// Export dialog (the browser's save dialog taken away, so the file is downloaded), with the dialog's settings: what
// exporting downloaded, how long from the click to the file, the file's size, the memory at its highest while it
// exports (looked at every second) and after. `--keep=<dir>` keeps the exported file there.
// `--headed` (item L5i) opens a browser with a window instead, which plays through the computer's real audio output
// (Playwright starts headless Chromium with `--mute-audio`); `--channel=chrome` uses
// the installed Chrome. `--control` (with `--blocks`) also plays a quiet sine from a worklet of its own, in another
// audio context of the same page, from the click on Play to the end, timed by the same probe: blocks late in both
// are the browser's or the machine's, blocks late only in the app's are the app's (it makes the app's first block
// with sound a little slower: 3 ms against 2 here). `--cdp=<address>` measures in a browser already open, as a phone's
// Chrome reached through USB (`adb forward tcp:9222 localabstract:chrome_devtools_remote`, then
// `--cdp=http://localhost:9222`); the page is then served on `--port=N` (4174 by default), which the phone reaches as
// its own localhost with `adb reverse tcp:4174 tcp:4174` (a page served from another address is not a secure context,
// and has no AudioWorklet). The memory is not measured there.
// `--cpu=N` slows the page's main thread N times (CDP; Chromium refuses it for workers and worklets), and
// `--audio-cpu=N` slows the audio thread: frozen (N-1)/N of the time, 1 ms running at a time, through a freezer
// cgroup (Linux with cgroup v1, as root; rough: the freezing itself makes blocks late).
// `--breakdown` (item L3c) adds where the page process's memory goes after the garbage collection, by Chromium's
// memory-infra dump (malloc, PartitionAlloc, V8, Blink's heap, the compositor's tiles, canvases, Skia), and with
// `--play` and `--export` also after playing and after exporting. Playing and exporting also say how big the audio
// engine's WebAssembly memory is (`audioHeapMB`, item L6i: it never shrinks); the AudioWorklet's own garbage is not
// collected by this script (no protocol reaches it), as it is not in a real browser until it runs short.
// The page's process holds its workers too (the engine's): "after the garbage collection" collects the page's heap and
// every worker's (item L3n; before it, only the page's, and the numbers were about 30 MB higher with triumph).
// `--release` (item L5v, after `--play` or `--export`) then lets the audio engine go, as the page does once nothing
// played for a while, measures the memory again, and presses Play: the time to the sound with a new audio engine.
// Item L5w: Playwright turns on the DevTools Network domain in the page and its workers, and that domain's agent keeps
// the body of every response fetched (PartitionAlloc's "buffer" partition): about 5 MB more than a user's browser with
// triumph open, and 19 MB more after Play. measure-release.mjs drives the same page without it. `--breakdown=detail`
// adds every allocator of 0.25 MB or more.
// `--idle=N` (item L3o) also measures the page process after N seconds left idle, before any forced collection: what
// the browser collects by itself (with triumph, the worker's 30 MB went within 30 seconds).
// `--crash=<file>` (item L4k) then opens a file that breaks the engine, answers its window, and measures again once
// the score is open in the clean engine that took the broken one's place.
// `--then=<file>` (item L2s) then opens that file too, in the same page, and says what opening it downloaded.
// `--locale=<tag>` (item L3d) opens the page with the browser in that language (ja, de, pt-BRâ€¦; English otherwise).
// `--zoom=N` (item L2c) zooms to N% before measuring, and times the drawing while scrolling down the first page.
// `--navigator` (item L10n) opens the page with View > Navigator kept shown: the band opens with the score.
// `--timeline` (item L10n2) opens View > Timeline (F12) once the score is shown, and waits for its rows.
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const root = resolve(fileURLToPath(import.meta.url), '../../..');
const args = process.argv.slice(2);
const compress = !args.includes('--no-brotli');
const FAST_4G = { offline: false, latency: 60 * 2.75, downloadThroughput: ((9 * 1000 * 1000) / 8) * 0.9, uploadThroughput: ((1.5 * 1000 * 1000) / 8) * 0.9 };
const network = args.includes('--fast4g') ? FAST_4G : null;
const scores = args.filter((a) => !a.startsWith('--'));
const number = (name, fallback) => Number(args.find((a) => a.startsWith(`${name}=`))?.split('=')[1] ?? fallback);
const countBlocks = args.includes('--blocks');
const headed = args.includes('--headed');
const control = countBlocks && args.includes('--control');
const channel = args.find((a) => a.startsWith('--channel='))?.slice('--channel='.length);
const cdp = args.find((a) => a.startsWith('--cdp='))?.slice('--cdp='.length);
const playSeconds = number('--seconds', 5);
const cpu = number('--cpu', 1);
const audioCpu = number('--audio-cpu', 1);
const audioSlow = number('--audio-slow', 1);
const locale = args.find((a) => a.startsWith('--locale='))?.slice('--locale='.length) ?? 'en-US';
if (!scores.length) scores.push(join(root, 'tests/fixtures/canvas/triumph.mscz'));
// (LEVE_DIST: another build to measure, as one made from an older commit)
const dist = process.env.LEVE_DIST ? resolve(process.env.LEVE_DIST) : join(root, 'dist-leve');
if (!existsSync(join(dist, 'index.html'))) {
  console.error('no dist-leve/: run npm run build:leve first');
  process.exit(1);
}

/** Memory only this process holds, as Windows' "private bytes" (the same measure as measure.mjs). */
const privateMB = (pid) => {
  const rollup = readFileSync(`/proc/${pid}/smaps_rollup`, 'utf8');
  const kb = [...rollup.matchAll(/^Private_(?:Clean|Dirty):\s+(\d+) kB/gm)].reduce((sum, m) => sum + Number(m[1]), 0);
  return Math.round(kb / 1024);
};
/** On Windows, the private bytes the system counts (Get-Process). */
const windowsPrivateMB = (pid) =>
  Math.round(Number(execFileSync('powershell', ['-NoProfile', '-Command', `(Get-Process -Id ${pid}).PrivateMemorySize64`], { encoding: 'utf8' })) / 1e6 / 1.048576);
const pageProcessMB = async (browser) => {
  if (cdp || (process.platform !== 'linux' && process.platform !== 'win32')) return null;
  const system = await browser.newBrowserCDPSession();
  const { processInfo } = await system.send('SystemInfo.getProcessInfo');
  const of = process.platform === 'linux' ? privateMB : windowsPrivateMB;
  return Math.max(...processInfo.filter((p) => p.type === 'renderer').map((p) => of(p.id)));
};
/** `--breakdown` (item L3c): where the page process's memory goes, by Chromium's own accounting (the memory-infra
 *  dump that DevTools' tracing shows), in MB: the allocators that matter here. They overlap (a canvas's pixels are
 *  also in `malloc`), and `tiles` and `sharedMemory` are shared with the GPU process, so Windows does not count them
 *  in the private bytes. With `rendererPid`, the process measured. */
const ALLOCATORS = {
  malloc: 'malloc',
  partitionAlloc: 'partition_alloc',
  arrayBuffers: 'partition_alloc/partitions/array_buffer',
  v8: 'v8',
  blinkGC: 'blink_gc',
  tiles: 'cc/tile_memory',
  canvas: 'canvas',
  skia: 'skia',
  sharedMemory: 'shared_memory',
};
const detail = args.includes('--breakdown=detail');
async function memoryBreakdown(browser, page) {
  const system = await browser.newBrowserCDPSession();
  const { processInfo } = await system.send('SystemInfo.getProcessInfo');
  const renderers = new Set(processInfo.filter((p) => p.type === 'renderer').map((p) => p.id));
  const events = [];
  system.on('Tracing.dataCollected', ({ value }) => events.push(...value));
  const complete = new Promise((done) => system.once('Tracing.tracingComplete', done));
  await system.send('Tracing.start', {
    traceConfig: { includedCategories: ['disabled-by-default-memory-infra'], memoryDumpConfig: { triggers: [] } },
    transferMode: 'ReportEvents',
  });
  await system.send('Tracing.requestMemoryDump', { levelOfDetail: 'detailed' });
  await system.send('Tracing.end');
  await complete;
  // A process's dump can come in more than one event; the page's process is the renderer with the most.
  const sizes = new Map();
  for (const event of events) {
    if (event.ph !== 'v' || !renderers.has(event.pid)) continue;
    const of = sizes.get(event.pid) ?? {};
    for (const [name, dump] of Object.entries(event.args?.dumps?.allocators ?? {})) {
      if (dump.attrs?.size) of[name] = parseInt(dump.attrs.size.value, 16);
      if (detail && dump.attrs?.size && parseInt(dump.attrs.size.value, 16) >= 262144) (of.detail ??= {})[name] = Number((parseInt(dump.attrs.size.value, 16) / 1048576).toFixed(2));
    }
    sizes.set(event.pid, of);
  }
  const [rendererPid, of] = [...sizes].sort((a, b) => (b[1].malloc ?? 0) - (a[1].malloc ?? 0))[0] ?? [null, {}];
  const { nodes } = await (await page.context().newCDPSession(page)).send('Memory.getDOMCounters');
  return { rendererPid, domNodes: nodes, ...(detail ? { detail: of.detail } : {}), ...Object.fromEntries(Object.entries(ALLOCATORS).map(([key, name]) => [key, Number(((of[name] ?? 0) / 1048576).toFixed(1))])) };
}
/** Collects the garbage in the page and in every worker (item L3n): the engine's worker is a heap of its own, in
 *  the same process, and the page's collection does not reach it. Workers are attached unflattened. */
async function collectGarbage(browser, session) {
  await session.send('HeapProfiler.collectGarbage');
  const system = await browser.newBrowserCDPSession();
  const { targetInfos } = await system.send('Target.getTargets');
  const workers = targetInfos.filter((t) => t.type === 'worker');
  for (const worker of workers) {
    const { sessionId } = await system.send('Target.attachToTarget', { targetId: worker.targetId, flatten: false });
    const done = new Promise((resolve) => {
      const heard = ({ sessionId: from, message }) => {
        if (from === sessionId && JSON.parse(message).id === 1) {
          system.off('Target.receivedMessageFromTarget', heard);
          resolve();
        }
      };
      system.on('Target.receivedMessageFromTarget', heard);
      setTimeout(resolve, 10000);
    });
    await system.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id: 1, method: 'HeapProfiler.collectGarbage' }) });
    await done;
    await system.send('Target.detachFromTarget', { sessionId });
  }
  await system.detach();
  return workers.length;
}
/** Applies `network` to the page and to every worker it starts (each is a target of its own in Chromium), and
 *  gives `onAudioLog` each line the audio worklet writes to its console (the page's console does not get them). */
async function watchTargets(page, onAudioLog) {
  const session = await page.context().newCDPSession(page);
  if (network) {
    await session.send('Network.enable');
    await session.send('Network.emulateNetworkConditions', network);
  }
  // Workers are attached unflattened, so messages to them go through Target.sendMessageToTarget.
  let id = 0;
  session.on('Target.attachedToTarget', async ({ sessionId, targetInfo }) => {
    const send = (method, params) => session.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id: ++id, method, params }) });
    if (network && targetInfo.type === 'worker') {
      await send('Network.enable', {});
      await send('Network.emulateNetworkConditions', network);
    }
    if (onAudioLog && targetInfo.type === 'worklet') await send('Runtime.enable', {});
    await send('Runtime.runIfWaitingForDebugger', {});
  });
  session.on('Target.receivedMessageFromTarget', ({ message }) => {
    const { method, params } = JSON.parse(message);
    if (onAudioLog && method === 'Runtime.consoleAPICalled') onAudioLog(params.args.map((arg) => arg.value).join(' '));
  });
  await session.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: false });
}

// Joined to the worklet's script: times each block from the first one with sound. The worklet has no clock finer
// than a millisecond. "Behind" is how much later a block ended than the audio clock says, against the block that
// was most on time: the browser asks for about 10 ms of audio at a time, so up to 10 ms is a block on time, and
// "late" is 20 ms or more ("lateTimes": how many times it began). "Slow" is a block that took 3 ms or more to make.
// Headless Chromium in a virtual machine is late by itself (a worklet that only writes a sine: up to 61 ms behind,
// docs/EVIDENCE.md, section 9, item L5h): compare runs, and trust "slow" and the samples decoded by notes more.
// Item L5u: a late block makes the probe measure from there, as the page's probe (audio.ts, BLOCK_PROBE): Safari's
// audio clock does not catch up after one, and every block after it counted as late; "episodes" keeps the last 20
// (the seconds of audio since the first block with sound, how far behind, and Date.now). Chromium catches up after a
// late block, and the measure comes back down with it, so its numbers are the same as before.
// "busyMs" (item L5i) adds up the time each block took (whole milliseconds, so right on average over many), and
// "firstBlockMs" is the first block with sound's. `--audio-slow=N` (item L5i, any system) makes the worklet's own
// work N times longer, as on a processor N times slower: after each block, a busy loop of N - 1 times what the block
// took (in whole milliseconds, so right on average and rough on a single block); the times then include it.
const blockProbe = (processor, tag) => `
{
  const process = ${processor}.prototype.process;
  const seen = { blocks: 0, slow: 0, worstBlockMs: 0, worstBlockAt: 0, late: 0, lateTimes: 0, episodes: [], worstBehindMs: 0, busyMs: 0, firstBlockMs: null, sampleRate };
  let onTime = Infinity;
  let sounding = false;
  let wasLate = false;
  let firstFrame = 0;
  const slower = ${audioSlow};
  let loopsPerMs = 0;
  const spin = (loops) => {
    let x = 0;
    for (let i = 0; i < loops; i += 1) x = (x + i * 7) % 1000003;
    globalThis.leveSpinSink = x;
  };
  ${processor}.prototype.process = function (inputs, outputs, parameters) {
    if (slower > 1 && !loopsPerMs) {
      // (before the first block: how many loops take a millisecond here)
      const from = Date.now();
      let chunks = 0;
      while (Date.now() - from < 20) {
        spin(10000);
        chunks += 1;
      }
      loopsPerMs = (chunks * 10000) / (Date.now() - from);
    }
    const start = Date.now();
    const result = process.call(this, inputs, outputs, parameters);
    if (slower > 1) spin((Date.now() - start) * (slower - 1) * loopsPerMs);
    const end = Date.now();
    if (!sounding) {
      const out = outputs[0][0];
      for (let i = 0; i < out.length && !sounding; i += 1) sounding = out[i] > 1e-3 || out[i] < -1e-3;
      if (!sounding) return result;
      firstFrame = currentFrame;
    }
    const gap = end - (currentFrame / sampleRate) * 1000;
    if (gap < onTime) onTime = gap;
    const behind = gap - onTime;
    seen.blocks += 1;
    seen.busyMs += end - start;
    if (seen.firstBlockMs === null) seen.firstBlockMs = end - start;
    if (end - start >= 3) seen.slow += 1;
    if (end - start > seen.worstBlockMs) {
      seen.worstBlockMs = end - start;
      seen.worstBlockAt = seen.blocks;
    }
    if (behind >= 20) {
      seen.late += 1;
      if (!wasLate) seen.lateTimes += 1;
      seen.episodes.push({ atS: Math.round(((currentFrame - firstFrame) / sampleRate) * 10) / 10, behindMs: Math.round(behind * 10) / 10, at: end });
      if (seen.episodes.length > 20) seen.episodes.shift();
      onTime = gap;
    }
    wasLate = behind >= 20;
    if (behind > seen.worstBehindMs) seen.worstBehindMs = Math.round(behind * 10) / 10;
    if (seen.blocks % 100 === 0) console.log('${tag} ' + JSON.stringify(seen));
    return result;
  };
}`;
const BLOCK_PROBE = blockProbe('MuseDriverProcessor', 'LEVE_BLOCKS');
// `--control`: a worklet that only writes a quiet sine (440 Hz, -34 dBFS), with the same probe.
const CONTROL_WORKLET = `
class LeveSineProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.phase = 0;
  }
  process(inputs, outputs) {
    const step = (2 * Math.PI * 440) / sampleRate;
    const channels = outputs[0];
    for (let i = 0; i < channels[0].length; i += 1) {
      const value = 0.02 * Math.sin(this.phase);
      this.phase += step;
      for (const channel of channels) channel[i] = value;
    }
    if (this.phase > 2 * Math.PI * 1000) this.phase -= 2 * Math.PI * 1000;
    return true;
  }
}
registerProcessor('leve-sine', LeveSineProcessor);
${blockProbe('LeveSineProcessor', 'LEVE_CONTROL')}`;
/** What the probe's last line says, with the time the blocks took as a share of the audio they made. */
const blockFigures = (line) => {
  if (!line) return {};
  const seen = JSON.parse(line);
  const audioMs = (seen.blocks * 128 * 1000) / seen.sampleRate;
  return { ...seen, busyPercent: audioMs ? Number(((seen.busyMs / audioMs) * 100).toFixed(1)) : null };
};

/** Slows the audio worklet's thread of this browser `rate` times: it runs 1 ms and is frozen `rate - 1` ms, by a
 *  process that only does that. Returns how to stop. */
function slowAudioThread(rate) {
  const group = '/sys/fs/cgroup/freezer/leve-audio';
  mkdirSync(group, { recursive: true });
  let found = null;
  const look = setInterval(() => {
    if (found) return;
    for (const pid of readdirSync('/proc').filter((name) => /^\d+$/.test(name))) {
      try {
        if (!readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes('--type=renderer')) continue;
        for (const tid of readdirSync(`/proc/${pid}/task`)) {
          if (!readFileSync(`/proc/${pid}/task/${tid}/comm`, 'utf8').includes('AudioW')) continue;
          writeFileSync(`${group}/tasks`, tid);
          found = tid;
        }
      } catch {
        // a process that ended meanwhile
      }
    }
  }, 5);
  const freezer = spawn(process.execPath, [
    '-e',
    `const fs = require('fs'); const fd = fs.openSync('${group}/freezer.state', 'w');
     const now = () => Number(process.hrtime.bigint()) / 1e6; let at = now();
     for (;;) { fs.writeSync(fd, 'FROZEN', 0); at += ${rate - 1}; while (now() < at); fs.writeSync(fd, 'THAWED', 0); at += 1; while (now() < at); }`,
  ]);
  return () => {
    clearInterval(look);
    freezer.kill();
    writeFileSync(`${group}/freezer.state`, 'THAWED');
    return found;
  };
}
const MB = (bytes) => Number((bytes / 1e6).toFixed(2));

const server = await serve(dist, { compress, port: number('--port', cdp ? 4174 : 0) });
const { chromium } = await import('playwright');
const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
for (const score of scores) {
  server.sent.length = 0;
  const browser = cdp
    ? await chromium.connectOverCDP(cdp)
    : await chromium.launch({ executablePath: channel ? undefined : executablePath, channel, headless: !headed, args: ['--enable-precise-memory-info'] });
  const page = cdp
    ? await (browser.contexts()[0] ?? (await browser.newContext())).newPage()
    : await browser.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true, locale });
  const exportFormat = args.find((a) => a.startsWith('--export='))?.slice(9);
  if (exportFormat) await page.addInitScript(() => delete window.showSaveFilePicker);
  // (item L10n: `--navigator`, with View > Navigator kept shown, so it opens with the score)
  if (args.includes('--navigator')) await page.addInitScript(() => localStorage.setItem('leve.prefs.app', JSON.stringify({ navigatorVisible: true })));
  page.on('pageerror', (e) => console.error('[page error]', e.message));
  const audioLog = [];
  if (network || countBlocks) await watchTargets(page, countBlocks ? (line) => audioLog.push(line) : null);
  if (countBlocks) {
    await page.route('**/audio/sound-parts-worklet.js*', async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()) + BLOCK_PROBE });
    });
  }
  // Waited for at every frame: a locator's wait looks at growing intervals (up to a second), and the time it
  // gives can be half a second late.
  const appears = (selector, timeout) => page.waitForFunction((s) => document.querySelector(s), selector, { polling: 'raf', timeout });
  const started = Date.now();
  await page.goto(server.url);
  await appears('body[data-engine="ready"]', 120000);
  const readyMs = Date.now() - started;
  const beforeScore = server.sent.length;
  const opened = Date.now();
  // (a browser elsewhere gets the file's bytes: a path would be looked for on its own disk)
  await page.locator('#file').setInputFiles(cdp ? { name: basename(score), mimeType: 'application/octet-stream', buffer: readFileSync(score) } : score);
  await appears('canvas.page[data-drawn]', 300000);
  const firstPageMs = Date.now() - opened;
  await page.waitForTimeout(1500); // the neighbouring pages
  // (item L10n2: `--timeline`, the band opened by its command, and its rows read)
  if (args.includes('--timeline')) {
    await page.evaluate(() => window.leveCommand('toggle-timeline'));
    await page.waitForFunction(() => window.leveTimelineState?.()?.measures > 0, null, { timeout: 60000 });
    await page.waitForTimeout(500);
  }
  // Item L2c: `--zoom=N` measures at N% (through the zoom box), after scrolling down the first page a third of the
  // view at a time: how long each piece took to draw, and the canvas pixels the pages hold.
  const zoomPercent = number('--zoom', 0);
  let zoomed = null;
  if (zoomPercent) {
    await page.locator('#zoom-level').fill(`${zoomPercent}%`);
    await page.locator('#zoom-level').press('Enter');
    await page.waitForTimeout(1500);
    const atZoom = await page.evaluate(() => (window.leveDrawStats?.() ?? { pixels: null, draws: 0, totalMs: 0, maxMs: 0 }));
    const steps = await page.evaluate(async () => {
      const desk = document.querySelector('#score');
      const first = document.querySelector('canvas.page');
      const frame = () => new Promise((done) => requestAnimationFrame(() => done()));
      desk.scrollTop = first.offsetTop;
      desk.scrollLeft = first.offsetLeft;
      await frame();
      await frame();
      const before = (window.leveDrawStats?.() ?? { pixels: null, draws: 0, totalMs: 0, maxMs: 0 });
      let steps = 0;
      while (desk.scrollTop + desk.clientHeight < first.offsetTop + first.offsetHeight && steps < 400) {
        desk.scrollTop += desk.clientHeight / 3;
        steps += 1;
        await frame();
        await frame();
      }
      const after = (window.leveDrawStats?.() ?? { pixels: null, draws: 0, totalMs: 0, maxMs: 0 });
      return { steps, draws: after.draws - before.draws, ms: after.totalMs - before.totalMs, maxMs: after.maxMs };
    });
    zoomed = {
      percent: zoomPercent,
      pixelsAtZoom: atZoom.pixels,
      scrollSteps: steps.steps,
      redrawsWhileScrolling: steps.draws,
      meanRedrawMs: steps.draws ? Number((steps.ms / steps.draws).toFixed(1)) : 0,
      maxDrawMs: Number(steps.maxMs.toFixed(1)),
      pixelsAfterScrolling: (await page.evaluate(() => (window.leveDrawStats?.() ?? { pixels: null, draws: 0, totalMs: 0, maxMs: 0 }))).pixels,
    };
  }
  const stats = await page.evaluate(() => window.leveStats());
  const jsHeapMB = await page.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null));
  const processMB = await pageProcessMB(browser);
  const idleSeconds = number('--idle', 0);
  let idleMB = null;
  if (idleSeconds > 0) {
    await page.waitForTimeout(idleSeconds * 1000);
    idleMB = await pageProcessMB(browser);
  }
  const session = await page.context().newCDPSession(page);
  const workersCollected = await collectGarbage(browser, session);
  await page.waitForTimeout(1000);
  const settledMB = await pageProcessMB(browser);
  const breakdown = args.some((a) => a.startsWith('--breakdown')) ? await memoryBreakdown(browser, page) : null;
  const sum = (list) => list.reduce((total, s) => total + s.bytes, 0);
  const sent = server.sent.slice();
  // Item L4k: a file that breaks the engine, opened after the score; its window answered, the score open again in the
  // new engine, and the memory measured again (the broken engine's has to be gone).
  const crashFile = args.find((a) => a.startsWith('--crash='))?.slice(8);
  let crash = null;
  if (crashFile) {
    await page.locator('#file').setInputFiles(crashFile);
    const dialog = page.locator('#ask-dlg');
    await dialog.waitFor({ timeout: 120000 });
    await dialog.locator('.btn.primary').click();
    // (the handle let go: it would keep the page's canvas)
    await (await appears('#score[data-state="shown"] canvas.page[data-drawn]', 120000)).dispose();
    await page.waitForTimeout(1500);
    const after = await page.evaluate(() => window.leveStats());
    const crashMB = await pageProcessMB(browser);
    await collectGarbage(browser, session);
    await page.waitForTimeout(1000);
    const collected = await page.evaluate(() => window.leveStats());
    crash = {
      downloadedMB: MB(sum(server.sent.slice(sent.length))),
      dataFiles: server.sent.slice(sent.length).map((s) => basename(s.path)),
      wasmHeapMB: Math.round(after.wasmHeapBytes / 1e6),
      pageProcessPrivateMB: crashMB,
      afterGarbageCollectionMB: await pageProcessMB(browser),
      enginesReplaced: collected.enginesReplaced,
      brokenEnginesHeld: collected.brokenEnginesHeld,
      ...(args.some((a) => a.startsWith('--breakdown')) ? { breakdownMB: await memoryBreakdown(browser, page) } : {}),
    };
  }

  // Item L2s: a second score opened after it, in the same page: what that downloaded (a data file the engine already
  // has, such as a font, must not come again).
  const thenFile = args.find((a) => a.startsWith('--then='))?.slice(7);
  let then = null;
  if (thenFile) {
    const before = server.sent.length;
    await page.locator('#file').setInputFiles(thenFile);
    await page.waitForFunction(() => document.querySelector('#score')?.dataset.state !== 'shown', null, { polling: 'raf', timeout: 10000 }).catch(() => {});
    await (await appears('#score[data-state="shown"] canvas.page[data-drawn]', 300000)).dispose();
    await page.waitForTimeout(1500);
    const forThen = server.sent.slice(before);
    then = {
      score: basename(thenFile),
      downloadedMB: MB(sum(forThen)),
      dataFiles: forThen.filter((s) => s.path.includes('/res/')).map((s) => basename(s.path)),
      pageProcessPrivateMB: await pageProcessMB(browser),
    };
  }

  let play;
  if (args.includes('--play')) {
    if (cpu > 1) await session.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    const stopSlowing = audioCpu > 1 ? slowAudioThread(audioCpu) : null;
    if (control) {
      // Made by the click on Play, as the app's: a browser lets sound start only from a click.
      await page.evaluate((code) => {
        const url = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));
        const start = () => {
          const context = new AudioContext();
          window.leveControl = context;
          void context.audioWorklet.addModule(url).then(() => {
            new AudioWorkletNode(context, 'leve-sine', { numberOfInputs: 0, outputChannelCount: [2] }).connect(context.destination);
          });
        };
        document.querySelector('#play').addEventListener('click', start, { once: true, capture: true });
      }, CONTROL_WORKLET);
    }
    const pressed = Date.now();
    await page.locator('#play').click();
    await page.locator('body[data-play="running"]').waitFor({ timeout: 600000 });
    const toSoundMs = Date.now() - pressed;
    // (the first call makes the meter; it hears from then on)
    await page.evaluate(() => window.leveAudioPeak());
    let peak = 0;
    for (let i = 0; i < playSeconds * 2; i += 1) {
      await page.waitForTimeout(500);
      peak = Math.max(peak, await page.evaluate(() => window.leveAudioPeak()));
    }
    const forPlay = server.sent.slice(sent.length);
    const of = (test) => MB(sum(forPlay.filter((s) => test(s.path))));
    const audioThread = stopSlowing?.();
    if (cpu > 1) await session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    if (control) await page.evaluate(() => window.leveControl.close());
    const blocks = countBlocks && {
      seconds: playSeconds,
      browser: cdp ? 'connected' : headed ? 'headed' : 'headless',
      mainThreadSlowed: cpu,
      audioThreadSlowed: audioCpu > 1 ? (audioThread ? audioCpu : 'not found') : 1,
      audioWorkSlowed: audioSlow,
      ...blockFigures(audioLog.findLast((line) => line.startsWith('LEVE_BLOCKS '))?.slice(12)),
      samplesDecodedByNotes: audioLog.filter((line) => line.includes('loaded by a note')).length,
      ...(control ? { control: blockFigures(audioLog.findLast((line) => line.startsWith('LEVE_CONTROL '))?.slice(13)) } : {}),
    };
    const playing = await page.evaluate(() => window.leveStats());
    const playingMB = await pageProcessMB(browser);
    await collectGarbage(browser, session);
    await page.waitForTimeout(1000);
    play = {
      toRunningS: Number((toSoundMs / 1000).toFixed(2)),
      peakIn5s: Number(peak.toFixed(3)),
      downloadedMB: MB(sum(forPlay)),
      audioEngineMB: of((path) => path.includes('/audio/')),
      soundFontMB: of((path) => path.includes('/sound/')),
      engineMB: of((path) => path.includes('/engine/')),
      dataMB: of((path) => path.includes('/res/')),
      appKB: Number((sum(forPlay.filter((s) => s.path.startsWith('/assets/'))) / 1e3).toFixed(1)),
      wasmHeapMB: Math.round(playing.wasmHeapBytes / 1e6),
      audioHeapMB: Math.round((await page.evaluate(() => window.leveAudioHeap())) / 1e6),
      pageProcessPrivateMB: playingMB,
      afterGarbageCollectionMB: await pageProcessMB(browser),
      ...(args.some((a) => a.startsWith('--breakdown')) ? { breakdownMB: await memoryBreakdown(browser, page) } : {}),
      ...(blocks ? { blocks } : {}),
    };
  }
  let exported;
  if (exportFormat) {
    const before = server.sent.length;
    await page.locator('.tool .btn[data-a="file-export"]').click();
    await page.locator('#export-format').selectOption(exportFormat);
    const clicked = Date.now();
    let peakMB = null;
    let looking = true;
    const looked = (async () => {
      while (looking) {
        const mb = await pageProcessMB(browser).catch(() => null);
        if (mb !== null) peakMB = Math.max(peakMB ?? 0, mb);
        await new Promise((done) => setTimeout(done, 1000));
      }
    })();
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 3600000 }), page.locator('#export-go').click()]);
    const file = await download.path();
    const exportMs = Date.now() - clicked;
    looking = false;
    await looked;
    const keep = args.find((a) => a.startsWith('--keep='))?.slice(7);
    if (keep) {
      mkdirSync(keep, { recursive: true });
      copyFileSync(file, join(keep, download.suggestedFilename()));
    }
    const forExport = server.sent.slice(before);
    const of = (test) => MB(sum(forExport.filter((s) => test(s.path))));
    exported = {
      format: exportFormat,
      file: download.suggestedFilename(),
      fileMB: MB(readFileSync(file).length),
      clickToFileS: Number((exportMs / 1000).toFixed(2)),
      downloadedMB: MB(sum(forExport)),
      audioEngineMB: of((path) => path.includes('/audio/')),
      soundFontMB: of((path) => path.includes('/sound/')),
      videoMB: of((path) => path.includes('/video/')),
      appKB: Number((sum(forExport.filter((s) => s.path.startsWith('/assets/'))) / 1e3).toFixed(1)),
      appFiles: forExport.filter((s) => s.path.startsWith('/assets/')).map((s) => basename(s.path)),
      peakWhileExportingMB: peakMB,
      pageProcessPrivateMB: await pageProcessMB(browser),
    };
    await collectGarbage(browser, session);
    await page.waitForTimeout(1000);
    exported.afterGarbageCollectionMB = await pageProcessMB(browser);
    // Where it stays (item L6i): the engine's memory and the audio engine's.
    exported.wasmHeapMB = Math.round((await page.evaluate(() => window.leveStats())).wasmHeapBytes / 1e6);
    exported.audioHeapMB = Math.round((await page.evaluate(() => window.leveAudioHeap())) / 1e6);
    if (args.some((a) => a.startsWith('--breakdown'))) exported.breakdownMB = await memoryBreakdown(browser, page);
  }
  // Item L5v: `--release` (after `--play` or `--export`) then lets the audio engine go, as a minute without playing
  // does (paused first, if it plays), and measures again after the garbage collection; then presses Play: how long
  // the sound takes with a new audio engine (the sound font kept in the browser), what that downloaded, and the
  // memory while it plays.
  let released;
  if (args.includes('--release')) {
    if ((await page.locator('body').getAttribute('data-play')) === 'running') {
      await page.locator('#play').click();
      await page.locator('body[data-play="paused"]').waitFor({ timeout: 60000 });
    }
    const before = server.sent.length;
    const went = await page.evaluate(() => window.leveReleaseAudio());
    await page.waitForTimeout(1000);
    released = { released: went, audioHeapMB: Math.round((await page.evaluate(() => window.leveAudioHeap())) / 1e6), pageProcessPrivateMB: await pageProcessMB(browser) };
    await collectGarbage(browser, session);
    await page.waitForTimeout(1000);
    released.afterGarbageCollectionMB = await pageProcessMB(browser);
    if (args.some((a) => a.startsWith('--breakdown'))) released.breakdownMB = await memoryBreakdown(browser, page);
    const pressed = Date.now();
    await page.locator('#play').click();
    await page.locator('body[data-play="running"]').waitFor({ timeout: 600000 });
    released.toRunningAgainS = Number(((Date.now() - pressed) / 1000).toFixed(2));
    await page.evaluate(() => window.leveAudioPeak());
    let peak = 0;
    for (let i = 0; i < playSeconds * 2; i += 1) {
      await page.waitForTimeout(500);
      peak = Math.max(peak, await page.evaluate(() => window.leveAudioPeak()));
    }
    released.peakAgain = Number(peak.toFixed(3));
    released.downloadedAgainMB = MB(sum(server.sent.slice(before)));
    released.downloadedAgain = server.sent.slice(before).map((s) => basename(s.path));
    released.audioHeapAgainMB = Math.round((await page.evaluate(() => window.leveAudioHeap())) / 1e6);
    released.playingAgainMB = await pageProcessMB(browser);
    await collectGarbage(browser, session);
    await page.waitForTimeout(1000);
    released.playingAgainAfterGarbageCollectionMB = await pageProcessMB(browser);
  }
  // (item L29: in the folder of its hash, /v/<hash>/engine/…)
  const app = sent.filter((s) => !s.path.includes('/engine/') && !s.path.includes('/res/'));
  const engine = sent.filter((s) => s.path.includes('/engine/'));
  const atStart = sent.slice(0, beforeScore).filter((s) => s.path.includes('/res/'));
  const forScore = sent.slice(beforeScore).filter((s) => s.path.includes('/res/'));
  console.log(
    JSON.stringify({
      score: basename(score),
      encoding: compress ? 'br' : 'identity',
      network: network ? 'fast4g' : 'unthrottled',
      pages: Number(await page.locator('#score').getAttribute('data-pages')),
      downloadedMB: MB(sum(sent)),
      requests: sent.length,
      appKB: Number((sum(app) / 1e3).toFixed(1)),
      engineMB: MB(sum(engine)),
      // The engine's parts (item L4d) a score downloads besides the engine: its importer's.
      engineParts: engine.map((s) => basename(s.path)).filter((name) => /^leve_engine\.[a-z]+\.wasm$/.test(name)),
      dataAtStartMB: MB(sum(atStart)),
      dataFilesAtStart: atStart.map((s) => basename(s.path)),
      dataForScoreMB: MB(sum(forScore)),
      dataFilesForScore: forScore.map((s) => basename(s.path)),
      readyS: Number((readyMs / 1000).toFixed(2)),
      firstPageAfterOpeningS: Number((firstPageMs / 1000).toFixed(2)),
      readyPlusFirstPageS: Number(((readyMs + firstPageMs) / 1000).toFixed(2)),
      pagesDrawn: await page.locator('canvas.page[data-drawn]').count(),
      wasmHeapMB: Math.round(stats.wasmHeapBytes / 1e6),
      jsHeapMB,
      pageProcessPrivateMB: processMB,
      ...(idleSeconds > 0 ? { [`after${idleSeconds}sIdleMB`]: idleMB } : {}),
      afterGarbageCollectionMB: settledMB,
      workersCollected,
      ...(zoomed ? { zoom: zoomed } : {}),
      ...(breakdown ? { breakdownMB: breakdown } : {}),
      ...(play ? { play } : {}),
      ...(exported ? { export: exported } : {}),
      ...(released ? { release: released } : {}),
      ...(crash ? { crash } : {}),
      ...(then ? { then } : {}),
    }),
  );
  // (a browser this script did not open is left open, without the page)
  if (cdp) await page.close();
  await browser.close();
}
await server.close();
