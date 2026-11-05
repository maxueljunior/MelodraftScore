// Checks that the WebAssembly version makes sound: opens a score, clicks into the app (which starts
// audio, as a browser requires a click first), presses Space to play, and measures the level coming
// out of the AudioWorklet with an AnalyserNode tapped onto it. Writes the console log and a report.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/probe-audio.mjs <score> <outDir> [seconds to play, default 6]
import { chromium } from '@playwright/test';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const [score, outDir, secondsArg] = process.argv.slice(2);
const seconds = Number(secondsArg ?? 6);
mkdirSync(outDir, { recursive: true });
const logFile = join(outDir, 'console.log');
writeFileSync(logFile, '');

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });

// Tap every AudioWorkletNode that is connected to the speakers, and sample its level 20 times a second.
await context.addInitScript(() => {
  const probe = { samples: [], nodes: 0, states: [] };
  window.__audioProbe = probe;
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (target, ...rest) {
    const result = connect.call(this, target, ...rest);
    if (this instanceof AudioWorkletNode && target instanceof AudioDestinationNode) {
      const ctx = this.context;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      connect.call(this, analyser);
      probe.nodes += 1;
      this.addEventListener("processorerror", (e) => { probe.processorError = String(e.message ?? e.type); });
      probe.sampleRate = ctx.sampleRate;
      const buf = new Float32Array(analyser.fftSize);
      setInterval(() => {
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        let peak = 0;
        for (const v of buf) {
          sum += v * v;
          peak = Math.max(peak, Math.abs(v));
        }
        probe.samples.push({ t: performance.now(), rms: Math.sqrt(sum / buf.length), peak, state: ctx.state });
      }, 50);
      // Keep every sample while probe.recording is on, for record.wav.
      const recorder = ctx.createScriptProcessor(4096, 2, 2);
      probe.chunks = [];
      recorder.onaudioprocess = (e) => {
        if (!probe.recording) return;
        const l = e.inputBuffer.getChannelData(0);
        const r = e.inputBuffer.getChannelData(1);
        const out = new Float32Array(l.length * 2);
        for (let i = 0; i < l.length; i++) {
          out[2 * i] = l[i];
          out[2 * i + 1] = r[i];
        }
        probe.chunks.push(out);
      };
      connect.call(this, recorder);
      connect.call(recorder, ctx.destination);
    }
    return result;
  };
});

// Trace the audio RPC between the app and the engine: method name, direction and size of each message.
// Messages are msgpack: MSG_ID (1) or STREAM_ID (2), then callId, method and type for MSG_ID.
const METHODS = ['Undefined', 'EngineRunning', 'EngineInit', 'EngineDeinit', 'EngineConfigChanged', 'SetOutputSpec',
  'AddSequence', 'RemoveSequence', 'GetSequenceIdList', 'RemoveTrack', 'RemoveAllTracks', 'GetTrackIdList', 'GetTrackName',
  'AddTrackWithPlaybackData', 'AddTrackWithIODevice', 'AddAuxTrack', 'TrackAdded', 'TrackRemoved',
  'GetAvailableInputResources', 'GetAvailableSoundPresets', 'GetInputParams', 'SetInputParams', 'GetInputProcessingProgress',
  'InputParamsChanged', 'ProcessInput', 'ClearCache', 'ClearSources', 'PrepareToPlay', 'Play', 'Seek', 'Stop', 'Pause',
  'Resume', 'SetDuration', 'SetLoop', 'ResetLoop', 'GetPlaybackStatus', 'GetPlaybackPosition', 'GetOutputParams',
  'SetOutputParams', 'GetMasterOutputParams', 'SetMasterOutputParams', 'ClearMasterOutputParams', 'OutputParamsChanged',
  'MasterOutputParamsChanged', 'GetSignalChanges', 'GetMasterSignalChanges', 'GetAvailableOutputResources', 'SaveSoundTrack',
  'AbortSavingAllSoundTracks', 'GetSaveSoundTrackProgress', 'ClearAllFx', 'LoadSoundFonts', 'AddSoundFont',
  'AddSoundFontData', 'TransportEventReceived'];
await context.addInitScript((methods) => {
  const rpc = [];
  window.__rpcTrace = rpc;
  const readInt = (b, i) => {
    const t = b[i];
    if (t <= 0x7f) return [t, i + 1];
    if (t >= 0xe0) return [t - 256, i + 1];
    const dv = new DataView(b.buffer, b.byteOffset);
    switch (t) {
      case 0xcc: return [b[i + 1], i + 2];
      case 0xcd: return [dv.getUint16(i + 1), i + 3];
      case 0xce: return [dv.getUint32(i + 1), i + 5];
      case 0xcf: return [Number(dv.getBigUint64(i + 1)), i + 9];
      case 0xd0: return [dv.getInt8(i + 1), i + 2];
      case 0xd1: return [dv.getInt16(i + 1), i + 3];
      case 0xd2: return [dv.getInt32(i + 1), i + 5];
      case 0xd3: return [Number(dv.getBigInt64(i + 1)), i + 9];
      default: return [null, i];
    }
  };
  const describe = (dir, data) => {
    if (!(data instanceof Uint8Array)) return;
    try {
      let i = 0;
      let id;
      [id, i] = readInt(data, i);
      if (id === 1) {
        let callId, method, type;
        [callId, i] = readInt(data, i);
        [method, i] = readInt(data, i);
        [type, i] = readInt(data, i);
        rpc.push({ t: Math.round(performance.now()), dir, callId, method: methods[method] ?? method, type, size: data.length });
      } else if (id === 2) {
        let name, streamId;
        [name, i] = readInt(data, i);
        [streamId, i] = readInt(data, i);
        rpc.push({ t: Math.round(performance.now()), dir, stream: name, streamId, size: data.length });
      }
    } catch (e) {
      rpc.push({ dir, error: String(e) });
    }
  };
  const post = MessagePort.prototype.postMessage;
  MessagePort.prototype.postMessage = function (data, ...rest) {
    describe('app->engine', data);
    return post.call(this, data, ...rest);
  };
  const desc = Object.getOwnPropertyDescriptor(MessagePort.prototype, 'onmessage');
  Object.defineProperty(MessagePort.prototype, 'onmessage', {
    configurable: true,
    get() { return desc.get.call(this); },
    set(fn) { desc.set.call(this, fn && ((e) => { describe('engine->app', e.data); return fn(e); })); },
  });
}, METHODS);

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

// The first click starts audio (the page listens for it); the sound font then loads over the network.
await page.mouse.click(800, 600);
const t0 = Date.now();
await page.waitForFunction(() => window.__audioProbe.nodes > 0, null, { timeout: 30_000 }).catch(() => {});
await page.waitForTimeout(8000);
const beforePlay = await page.evaluate(() => window.__audioProbe.samples.length);

await page.keyboard.press('Escape');
await page.evaluate(() => { window.__audioProbe.recording = true; });
await page.keyboard.press('Space');
const playAt = Date.now();
await page.waitForTimeout(seconds * 1000);
await page.screenshot({ path: join(outDir, 'playing.png') });
await page.keyboard.press('Space');
await page.evaluate(() => { window.__audioProbe.recording = false; });
await page.waitForTimeout(1000);

// Everything played, as a 32-bit float stereo WAV, to compare with the real app's audio export.
const pcm = Buffer.from(await page.evaluate(() => {
  const chunks = window.__audioProbe.chunks ?? [];
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const all = new Float32Array(total);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.length;
  }
  delete window.__audioProbe.chunks;
  let bin = '';
  const bytes = new Uint8Array(all.buffer);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}), 'base64');
const rate = await page.evaluate(() => window.__audioProbe.sampleRate);
const header = Buffer.alloc(44);
header.write('RIFF', 0);
header.writeUInt32LE(36 + pcm.length, 4);
header.write('WAVEfmt ', 8);
header.writeUInt32LE(16, 16);
header.writeUInt16LE(3, 20); // IEEE float
header.writeUInt16LE(2, 22);
header.writeUInt32LE(rate, 24);
header.writeUInt32LE(rate * 8, 28);
header.writeUInt16LE(8, 32);
header.writeUInt16LE(32, 34);
header.write('data', 36);
header.writeUInt32LE(pcm.length, 40);
writeFileSync(join(outDir, 'record.wav'), Buffer.concat([header, pcm]));

const probe = await page.evaluate(() => window.__audioProbe);
const during = probe.samples.slice(beforePlay);
const silentBefore = probe.samples.slice(0, beforePlay);
const firstSound = during.find((s) => s.peak > 0.001);
const report = {
  score: basename(score),
  workletNodes: probe.nodes,
  processorError: probe.processorError ?? null,
  sampleRate: probe.sampleRate,
  contextStates: [...new Set(probe.samples.map((s) => s.state))],
  samplesBeforePlay: silentBefore.length,
  maxPeakBeforePlay: Math.max(0, ...silentBefore.map((s) => s.peak)),
  samplesDuringPlay: during.length,
  maxPeakDuringPlay: Math.max(0, ...during.map((s) => s.peak)),
  maxRmsDuringPlay: Math.max(0, ...during.map((s) => s.rms)),
  soundingShare: during.length ? during.filter((s) => s.peak > 0.001).length / during.length : 0,
  firstSoundAfterPlayMs: firstSound ? Math.round(firstSound.t - during[0].t) : null,
  clickToPlayMs: playAt - t0,
  recordedSeconds: pcm.length / 8 / rate,
  pageErrors: errors,
};
writeFileSync(join(outDir, 'levels.json'), JSON.stringify(probe.samples));
const rpc = await page.evaluate(() => window.__rpcTrace);
writeFileSync(join(outDir, 'rpc.json'), JSON.stringify(rpc, null, 1));
report.rpcMessages = rpc.length;
writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
