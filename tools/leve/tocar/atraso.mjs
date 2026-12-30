// How long a key takes in "Play and write" (item L71), in the built page (dist-leve/): from the MIDI message to the note
// drawn on the page, and to its sound out of the audio engine; and how long each measure takes to be written. In Chromium,
// with a fake keyboard (tests/live/keyboard.ts), as it is and with the processor 4 times slower, in a small score and in
// the ones given. It also plays through an audio output that is late, to see that no note is moved by it.
//   node tools/leve/tocar/atraso.mjs [score.mscz ...] [--measures=N]
import { readFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer, preview } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const vite = await createServer({ configFile: false, root, server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const { fakeKeyboard, keyboard } = await vite.ssrLoadModule('/tests/live/keyboard.ts');
await vite.close();
const measures = Number(process.argv.find((a) => a.startsWith('--measures='))?.slice(11) ?? 6);
const blank = Buffer.from(`<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${Array.from({ length: 12 }, (_, i) => `<measure number="${i + 1}">${i ? '' : '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>'}<note><rest measure="yes"/><duration>4</duration><voice>1</voice><staff>1</staff></note><backup><duration>4</duration></backup><note><rest measure="yes"/><duration>4</duration><voice>5</voice><staff>2</staff></note></measure>`).join('')}</part></score-partwise>`);
const files = [['em branco.musicxml', blank], ...process.argv.slice(2).filter((a) => !a.startsWith('--')).map((f) => [basename(f), readFileSync(f)])];

const app = await preview({ root, configFile: resolve(root, 'leve/vite.config.ts'), logLevel: 'error', preview: { port: 4181, strictPort: false, open: false } });
const url = app.resolvedUrls.local[0];
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const spread = (list) => {
  const s = [...list].sort((a, b) => a - b);
  const at = (q) => (s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(q * s.length))]) : null);
  return { n: s.length, middle: at(0.5), p90: at(0.9), most: at(0.999) };
};
for (const [name, buffer] of files) {
  for (const { cpu, late } of [{ cpu: 1, late: 0 }, { cpu: 4, late: 0 }, { cpu: 1, late: 250 }]) {
    if (late && name !== files[0][0]) continue;
    const context = await browser.newContext({ locale: 'pt-BR', viewport: { width: 1600, height: 1000 } });
    await context.addInitScript(fakeKeyboard, { plugged: true, permission: 'granted' });
    await context.addInitScript((ms) => {
      // Each key's message, and when the page had drawn it
      window.seen = { painted: [], sounded: [], written: [] };
      if (ms) Object.defineProperty(AudioContext.prototype, 'outputLatency', { get: () => ms / 1000 });
      if (ms) AudioContext.prototype.getOutputTimestamp = function () { return { contextTime: this.currentTime - ms / 1000, performanceTime: performance.now() }; };
    }, late);
    const page = await context.newPage();
    page.on('console', (m) => m.type() === 'error' && console.error(m.text()));
    await page.goto(url);
    await page.locator('#file').setInputFiles({ name, mimeType: 'application/octet-stream', buffer });
    await page.waitForFunction(() => document.querySelector('.app').dataset.area === 'score' && !document.querySelector('#play').disabled, null, { timeout: 120_000 });
    await page.getByRole('button', { name: 'Tocar e escrever' }).click();
    await page.waitForFunction(() => /Começar no/.test(document.querySelector('.live-start')?.textContent ?? ''), null, { timeout: 60_000 });
    // (the audio engine is there: what is measured is the key, not its first start)
    await page.waitForFunction(() => window.leveAudioHeap().then((n) => n > 0), null, { timeout: 120_000 });
    await page.waitForTimeout(1500);
    const cdp = await context.newCDPSession(page);
    if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    await page.evaluate(() => {
      const send = window.keyboard.send;
      let waiting = null;
      let peakNow = 0;
      window.keyboard.send = (bytes, time) => {
        const on = bytes[0] === 0x90;
        const now = performance.now();
        send(bytes, time);
        if (on) requestAnimationFrame(() => setTimeout(() => window.seen.painted.push(performance.now() - now)));
        if (on) waiting = { now, base: peakNow };
      };
      // The sound out of the audio engine: louder than what was left of the key before
      setInterval(async () => {
        const peak = await window.leveAudioPeak();
        const now = performance.now();
        if (waiting && peak > waiting.base * 1.25 + 0.002) { window.seen.sounded.push(now - waiting.now); waiting = null; }
        peakNow = peak;
      }, 4);
    });
    await page.locator('.live-start').click();
    const started = Date.now();
    // Short notes with room between them, so that each one's sound starts in silence
    const notes = Array.from({ length: measures * 4 }, (_, i) => [60 + ((i * 5) % 17), i * 480, 170]);
    await keyboard.play(page, notes);
    await page.waitForTimeout(300);
    const steps = await page.evaluate(() => Number(document.querySelector('.live-layer').dataset.written));
    const times = await page.evaluate(() => (document.querySelector('.live-layer').dataset.took ?? '').split(' ').filter(Boolean).map(Number));
    await page.keyboard.press('Escape');
    const stopped = Date.now();
    await page.waitForFunction(() => /escrito/.test(document.querySelector('.live-say')?.textContent ?? ''), null, { timeout: 120_000 });
    const seen = await page.evaluate(() => window.seen);
    const first = await page.evaluate(() => document.querySelector('.live-say').textContent);
    console.log(JSON.stringify({ score: name, cpu, late, drawn: spread(seen.painted), heard: spread(seen.sounded), measure: spread(times), stop: Date.now() - stopped, writtenWhilePlaying: steps, seconds: Math.round((stopped - started) / 1000), said: first }));
    await context.close();
  }
}
await browser.close();
await app.close();
process.exit(0);
