// Checks item L5r4 of docs/LEVE.md (MIDI Machine Control from the MIDI keyboard) in the page built (`npm run
// build:leve`), in Chromium, with a MIDI keyboard put in place of the browser's Web MIDI (this computer has none; as
// check-midi-mapping-app.mjs), which gives system exclusive messages only to an access asked with { sysex: true }, as
// Chrome does. The reference is the desktop's code (MidiRemote::process and processMMC, MMCDecoder,
// MidiInputOutputController, PlaybackController's play, pause, stop and rewind): no app was run with an MMC keyboard.
// - start: the site has "midi" but not "sysex": only { sysex: false } is asked at start, and an MMC Play does nothing;
// - allow: Preferences > MIDI mappings shows the line and "Allow transport buttons…"; its click asks { sysex: true }
//   (the only ask with it), the line says they work and the button goes; the same keyboard stays connected;
// - transport: MMC Play plays, Pause pauses, Play goes on, Locate (SMPTE 00:00:05:00, 25 fps) moves to 5 s, Stop stops
//   at the start; a Pause while stopped does nothing; with "Enable MIDI input" off, Play does nothing;
// - kept: the site having "sysex", the next visit opens the devices with it, without asking and without a click;
// - denied: the browser refuses it: the line says how to allow it, the button goes, and the keyboard still writes.
// Usage: node tools/leve/check-midi-mmc-app.mjs [dist-leve] [--viewport=1600x1000] [--shots=dir] [--only=a,b]
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const option = (name, fallback) => args.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1) ?? fallback;
const dist = resolve(args.find((a) => !a.startsWith('--')) ?? 'dist-leve');
const [width, height] = option('--viewport', '1600x1000').split('x').map(Number);
const shots = option('--shots', '');
const only = option('--only', '').split(',').filter(Boolean);
if (shots) mkdirSync(shots, { recursive: true });
const touch = width < 1000;
const run = (name) => !only.length || only.includes(name);

let failures = 0;
const fail = (message) => {
  failures += 1;
  console.log(`  FAIL ${message}`);
};
const results = {};

/** A MIDI keyboard, and the browser's two permissions: `sysex` is "prompt", "granted" or "deny" (refused when asked) */
function fakeMidi(sysex) {
  const state = { sysex, asked: [] };
  window.__fakeMidi = state;
  const ports = [];
  const makeAccess = (withSysex) => {
    const port = { id: 'kbd-1', name: 'Test Keyboard', manufacturer: 'Test', type: 'input', state: 'connected', connection: 'closed', onmidimessage: null, sysex: withSysex };
    port.open = () => Promise.resolve(port);
    port.close = () => Promise.resolve(port);
    ports.push(port);
    return { inputs: new Map([[port.id, port]]), outputs: new Map(), sysexEnabled: withSysex, onstatechange: null };
  };
  state.send = (bytes) => {
    let heard = false;
    for (const port of ports) {
      // (Chrome gives system exclusive messages only to an access with sysex)
      if (!port.onmidimessage || (bytes[0] === 0xf0 && !port.sysex)) continue;
      port.onmidimessage({ data: new Uint8Array(bytes), timeStamp: performance.now() });
      heard = true;
    }
    return heard;
  };
  state.listened = () => ports.filter((p) => p.onmidimessage).map((p) => p.sysex);
  navigator.requestMIDIAccess = (options = {}) => {
    const withSysex = !!options.sysex;
    state.asked.push(withSysex);
    if (withSysex && state.sysex === 'deny') return Promise.reject(new DOMException('refused', 'NotAllowedError'));
    if (withSysex) state.sysex = 'granted';
    return Promise.resolve(makeAccess(withSysex));
  };
  const query = navigator.permissions.query.bind(navigator.permissions);
  navigator.permissions.query = (d) => {
    if (!d || d.name !== 'midi') return query(d);
    if (!d.sysex) return Promise.resolve({ state: 'granted' });
    return Promise.resolve({ state: state.sysex === 'granted' ? 'granted' : state.sysex === 'deny' ? 'prompt' : state.sysex });
  };
}

const server = await serve(dist, { compress: false, port: 0 });
const browser = await chromium.launch({ headless: !args.includes('--headed') });

async function session({ sysex = 'prompt', kept = {}, score = 'tests/fixtures/canvas/triumph.mscz' } = {}) {
  const context = await browser.newContext({ locale: 'en-US', viewport: { width, height }, hasTouch: touch, isMobile: touch });
  // (what the browser keeps for the site: the "sysex" permission, given in an earlier visit, lasts across reloads)
  await context.addInitScript(`(() => {
    const entries = ${JSON.stringify(kept)};
    if (!sessionStorage.getItem('__kept')) {
      sessionStorage.setItem('__kept', '1');
      for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
    }
    (${fakeMidi.toString()})(sessionStorage.getItem('__sysex') ?? ${JSON.stringify(sysex)});
  })();`);
  const page = await context.newPage();
  page.on('pageerror', (error) => fail(`page error: ${error.message}`));
  const open = async () => {
    await page.waitForSelector('body[data-engine="ready"]', { timeout: 120000 });
    if (score) {
      await page.locator('#file').setInputFiles(join(root, score));
      await page.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown', null, { timeout: 120000 });
    }
  };
  await page.goto(server.url);
  await open();
  const s = {
    page,
    context,
    open,
    asked: () => page.evaluate(() => window.__fakeMidi.asked),
    listened: () => page.evaluate(() => window.__fakeMidi.listened()),
    state: () => page.evaluate(() => window.levePlayState()),
    async send(bytes) {
      const heard = await page.evaluate((b) => window.__fakeMidi.send(b), bytes);
      await page.waitForTimeout(80);
      await page.evaluate(() => window.leveIdle());
      return heard;
    },
    /** Waits until the play state is `status` (the first Play downloads the audio engine and the sound) */
    async until(status, tries = 300) {
      let state = null;
      for (let i = 0; i < tries && state?.status !== status; i += 1) {
        await page.waitForTimeout(200);
        state = await s.state();
      }
      return state;
    },
    async prefs() {
      await page.evaluate(() => window.leveCommand('preference-dialog'));
      await page.waitForSelector('#prefs-dlg');
      await page.locator('#prefs-tab-midi-device-mapping').click();
      await page.waitForSelector('#prefs-dlg .mm-row');
    },
    mmc: () =>
      page.evaluate(() => {
        const block = document.querySelector('#prefs-dlg .mm-mmc');
        const button = block?.querySelector('.btn');
        return block && { text: block.querySelector('.dlg-text').textContent, button: !!button && !button.hidden && button.getBoundingClientRect().height > 0 };
      }),
    async cancel() {
      await page.locator('#prefs-dlg .dlg-foot .btn', { hasText: 'Cancel' }).click();
      await page.waitForSelector('#prefs-dlg', { state: 'detached' });
    },
  };
  return s;
}

const mmc = (command, ...data) => [0xf0, 0x7f, 0x7f, 0x06, command, ...data, 0xf7];
const PLAY = mmc(0x02);
const PAUSE = mmc(0x09);
const STOP = mmc(0x01);
/** Locate to 00:00:05:00 at 25 fps (the hours byte 0x20: rate code 1) */
const LOCATE_5 = mmc(0x44, 0x06, 0x01, 0x20, 0, 5, 0, 0);

if (run('allow') || run('transport') || run('kept')) {
  const s = await session();
  // start: only { sysex: false }, and MMC does not reach the page
  if ((await s.asked()).join() !== 'false') fail(`start: asked ${JSON.stringify(await s.asked())}`);
  if (await s.send(PLAY)) fail('start: an MMC message reached the page without the permission');
  if ((await s.state()).status !== 'stopped') fail('start: MMC played without the permission');
  results.start = 'asked without sysex';

  // allow
  await s.prefs();
  const before = await s.mmc();
  if (!before?.button || !/browser asks first/.test(before.text)) fail(`allow: before, ${JSON.stringify(before)}`);
  if (shots) await s.page.screenshot({ path: join(shots, `mmc-ask-${width}x${height}.png`) });
  await s.page.locator('#prefs-dlg .mm-mmc .btn').click();
  await s.page.waitForFunction(() => document.querySelector('#prefs-dlg .mm-mmc .btn')?.hidden);
  const after = await s.mmc();
  if (after.button || !/play, pause and stop/.test(after.text)) fail(`allow: after, ${JSON.stringify(after)}`);
  if ((await s.asked()).join() !== 'false,true') fail(`allow: asked ${JSON.stringify(await s.asked())}`);
  if ((await s.listened()).join() !== 'true') fail(`allow: the ports listened to are ${JSON.stringify(await s.listened())}`);
  if (shots) await s.page.screenshot({ path: join(shots, `mmc-on-${width}x${height}.png`) });
  await s.cancel();
  results.allow = 'asked once, on the click';

  // transport
  await s.send(PAUSE);
  if ((await s.state()).status !== 'stopped') fail('transport: Pause while stopped changed the status');
  await s.send(PLAY);
  let state = await s.until('running');
  if (state?.status !== 'running') fail(`transport: Play did not play (${JSON.stringify(state)?.slice(0, 120)})`);
  await s.page.waitForTimeout(600);
  await s.send(PAUSE);
  state = await s.until('paused', 25);
  if (state?.status !== 'paused') fail(`transport: Pause did not pause (${state?.status})`);
  await s.send(PLAY);
  state = await s.until('running', 25);
  if (state?.status !== 'running') fail(`transport: Play did not go on (${state?.status})`);
  await s.send(PAUSE);
  await s.until('paused', 25);
  await s.send(LOCATE_5);
  state = await s.state();
  if (state.status !== 'paused' || Math.abs((state.secs ?? -1) - 5) > 0.05) fail(`transport: Locate 5 s gave ${state.status} at ${state.secs}`);
  await s.send(STOP);
  state = await s.until('stopped', 25);
  if (state?.status !== 'stopped' || (state.secs ?? 0) > 0.05) fail(`transport: Stop gave ${state?.status} at ${state?.secs}`);
  results.transport = `play, pause, play, locate ${state ? '5 s' : '?'}, stop`;
  // with "Enable MIDI input" off, nothing (MidiInputOutputController)
  await s.page.evaluate(() => window.leveCommand('midi-on'));
  await s.send(PLAY);
  await s.page.waitForTimeout(800);
  if ((await s.state()).status !== 'stopped') fail('transport: MMC played with Enable MIDI input off');
  await s.page.evaluate(() => window.leveCommand('midi-on'));
  results.off = 'nothing with MIDI input off';

  // kept: the next visit, with the permission the site has now
  await s.page.evaluate(() => sessionStorage.setItem('__sysex', 'granted'));
  await s.page.reload();
  await s.open();
  if ((await s.asked()).join() !== 'true') fail(`kept: asked ${JSON.stringify(await s.asked())} at start`);
  await s.send(PLAY);
  state = await s.until('running');
  if (state?.status !== 'running') fail('kept: Play did not play');
  await s.send(STOP);
  await s.prefs();
  const kept = await s.mmc();
  if (kept.button) fail('kept: the button is still shown');
  await s.cancel();
  results.kept = 'opened with sysex at start';
  await s.context.close();
}

if (run('denied')) {
  const s = await session({ sysex: 'deny', score: 'tests/fixtures/editor/real-wizard.mscz' });
  await s.prefs();
  await s.page.locator('#prefs-dlg .mm-mmc .btn').click();
  await s.page.waitForFunction(() => document.querySelector('#prefs-dlg .mm-mmc .btn')?.hidden);
  const denied = await s.mmc();
  if (denied.button || !/not allowed/.test(denied.text)) fail(`denied: ${JSON.stringify(denied)}`);
  if (shots) await s.page.screenshot({ path: join(shots, `mmc-denied-${width}x${height}.png`) });
  await s.cancel();
  if ((await s.listened()).join() !== 'false') fail(`denied: the ports listened to are ${JSON.stringify(await s.listened())}`);
  // the keyboard still plays its keys (a key with nothing selected sounds: it reaches the page)
  if (!(await s.send([0x90, 60, 80]))) fail('denied: the keyboard is no longer listened to');
  await s.send([0x80, 60, 0]);
  results.denied = 'the line says how, the keyboard stays';
  await s.context.close();
}

console.log(JSON.stringify({ viewport: `${width}x${height}`, ...results }));
await browser.close();
await server.close();
console.log(failures ? `${failures} failures` : 'MMC from the MIDI keyboard did in the page what the desktop code does');
process.exitCode = failures ? 1 : 0;
