// Checks that the WebAssembly version makes sound: opens a score, clicks into the app (which starts
// audio, as a browser requires a click first), presses Space to play, and measures the level coming
// out of the AudioWorklet with an AnalyserNode tapped onto it. Writes the console log and a report.
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/probe-audio.mjs <score> <outDir> [seconds to play, default 6]
import { chromium } from '@playwright/test';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { installAudioTap, installRpcTrace, takeRecording } from './audio-taps.mjs';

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

await installAudioTap(context);
await installRpcTrace(context);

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
const rec = await takeRecording(page);
writeFileSync(join(outDir, 'record.wav'), rec.wav);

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
  recordedSeconds: rec.frames / rec.rate,
  pageErrors: errors,
};
writeFileSync(join(outDir, 'levels.json'), JSON.stringify(probe.samples));
const rpc = await page.evaluate(() => window.__rpcTrace);
writeFileSync(join(outDir, 'rpc.json'), JSON.stringify(rpc, null, 1));
report.rpcMessages = rpc.length;
writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
