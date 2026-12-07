// Checks item L5r2 of docs/LEVE.md in the page built (`npm run build:leve`), in Chromium, with a MIDI keyboard put in
// place of the browser's Web MIDI (navigator.requestMIDIAccess, as tools/engine-probe/keys/midi-check.mjs does for the
// prototype: this computer has no MIDI keyboard), on real-wizard.mscz:
// - notes: the Flute's first measure selected, N, 5 and the keys C D E F♯ (72 74 76 78: F of the key signature) pressed and released: the .mscx
//   of the real app's file with the same pitches (tests/fixtures/midi/notes, item 2e4a);
// - Playback > Enable MIDI input off: a key changes nothing, and the menu's check follows; on again;
// - start: out of note input, a key with a note selected starts the note input and enters it;
// - Playback > MIDI input pitch: Sounding pitch checked when chosen, Written pitch again;
// - Preferences > Note input: MIDI devices with the desktop's defaults, "Enable MIDI input" off switches off what is
//   under it and "Play MIDI input" (shown unchecked), Cancel puts them back.
// Usage: node tools/leve/check-midi-input-app.mjs [dist-leve] [--viewport=1600x1000] [--shot=file.png]
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const option = (name, fallback) => args.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1) ?? fallback;
const dist = resolve(args.find((a) => !a.startsWith('--')) ?? 'dist-leve');
const [width, height] = option('--viewport', '1600x1000').split('x').map(Number);
const shot = option('--shot', '');

let failures = 0;
const fail = (message) => {
  failures += 1;
  console.log(`  FAIL ${message}`);
};

const mscx = (entries) => Buffer.from(entries[Object.keys(entries).find((e) => e.endsWith('.mscx') && !e.includes('/'))]).toString('utf8');
const normal = (t) => t.replace(/<eid>[^<]*<\/eid>/g, '<eid/>').replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>');
const real = normal(mscx(unzipSync(readFileSync(join(root, 'tests/fixtures/midi/notes/real-wizard.mscz')))));

/** A MIDI keyboard, as Chrome's Web MIDI gives one with the permission granted */
function fakeMidi() {
  const inputs = new Map();
  const port = { id: 'kbd-1', name: 'Test Keyboard', manufacturer: 'Test', type: 'input', state: 'connected', connection: 'closed', onmidimessage: null };
  port.open = () => Promise.resolve(port);
  port.close = () => Promise.resolve(port);
  inputs.set(port.id, port);
  const access = { inputs, outputs: new Map(), sysexEnabled: false, onstatechange: null };
  window.__fakeMidi = {
    send: (bytes) => {
      if (!port.onmidimessage) return false;
      port.onmidimessage({ data: new Uint8Array(bytes), timeStamp: performance.now() });
      return true;
    },
  };
  navigator.requestMIDIAccess = () => Promise.resolve(access);
  const query = navigator.permissions.query.bind(navigator.permissions);
  navigator.permissions.query = (d) => (d && d.name === 'midi' ? Promise.resolve({ state: 'granted' }) : query(d));
}

const server = await serve(dist, { compress: false, port: 0 });
const browser = await chromium.launch({ headless: !args.includes('--headed') });
const context = await browser.newContext({ locale: 'en-US', viewport: { width, height } });
await context.addInitScript(fakeMidi);
const page = await context.newPage();
page.on('pageerror', (error) => fail(`page error: ${error.message}`));
await page.goto(server.url);
await page.waitForSelector('body[data-engine="ready"]', { timeout: 120000 });
await page.locator('#file').setInputFiles(join(root, 'tests/fixtures/editor/real-wizard.mscz'));
await page.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown', null, { timeout: 120000 });
const idle = async () => {
  await page.evaluate(() => window.leveIdle());
  await page.waitForTimeout(120);
  await page.evaluate(() => window.leveIdle());
};
const key = async (k) => {
  await page.locator('#score').focus();
  await page.keyboard.press(k);
  await idle();
};
/** A key of the keyboard pressed and released (two batches of 20 ms) */
const play = async (pitch, velocity = 80) => {
  if (!(await page.evaluate((b) => window.__fakeMidi.send(b), [0x90, pitch, velocity]))) fail('the keyboard is not listened to');
  await page.waitForTimeout(60);
  await idle();
  await page.evaluate((b) => window.__fakeMidi.send(b), [0x80, pitch, 0]);
  await page.waitForTimeout(60);
  await idle();
};
const saved = async () => normal(mscx(unzipSync(Buffer.from((await page.evaluate(() => window.leveDump())).mscz, 'base64'))));
const checked = (code) => page.evaluate((c) => window.leveCommandChecked?.(c) ?? null, code);
const results = {};

// 1. N, 5 and the keys on the Flute's first measure: the real app's file
await key('Control+Home');
await key('n');
await key('5');
for (const p of [72, 74, 76, 78]) await play(p);
await key('Escape');
const notes = await saved();
const a = real.split(/\r?\n/);
const b = notes.split(/\r?\n/);
const differ = [];
for (let i = 0; i < Math.max(a.length, b.length); i += 1) if (a[i] !== b[i]) differ.push(`${i + 1}: ${a[i]?.trim()} | ${b[i]?.trim()}`);
if (differ.length) fail(`notes: ${differ.length} lines differ from the real app's (${differ.slice(0, 4).join('; ')})`);
results.notes = differ.length ? `${differ.length} lines differ` : `the real app's ${a.length} lines`;
if (shot) await page.screenshot({ path: shot });

// 2. Playback > Enable MIDI input off: nothing written
await page.evaluate(() => window.leveCommand('midi-on'));
if ((await checked('midi-on')) === true) fail('Enable MIDI input is still checked');
await key('Control+Home');
await play(60);
await key('Escape');
if ((await saved()) !== notes) fail('with MIDI input off a key changed the score');
await page.evaluate(() => window.leveCommand('midi-on'));
if ((await checked('midi-on')) === false) fail('Enable MIDI input is not checked again');

// 3. A key with a note selected starts the note input (begin note input at the selection): Ctrl+Home selects the
// first element (the clef), Right the first note
await key('Control+Home');
await key('ArrowRight');
const status = await page.evaluate(() => document.querySelector('.status')?.textContent ?? '');
await play(65);
const started = await saved();
if (started === notes || !started.includes('<pitch>65</pitch>')) fail(`a key with a note selected (${status.slice(0, 80)}) did not start the note input and enter it`);
await key('Escape');
results.start = started.includes('<pitch>65</pitch>') ? 'entered' : 'no';

// 4. Playback > MIDI input pitch
await page.evaluate(() => window.leveCommand('midi-input-sounding-pitch'));
if ((await checked('midi-input-sounding-pitch')) !== true || (await checked('midi-input-written-pitch')) !== false) fail('Sounding pitch is not the one checked');
await page.evaluate(() => window.leveCommand('midi-input-written-pitch'));
if ((await checked('midi-input-written-pitch')) !== true) fail('Written pitch is not checked again');

// 5. Preferences > Note input: MIDI devices
await page.evaluate(() => window.leveCommand('preference-dialog'));
await page.waitForSelector('#prefs-dlg');
await page.locator('#prefs-tab-note-input').click();
const box = (text) => page.locator('#prefs-dlg label', { hasText: text }).locator('input').first();
const enable = box('Enable MIDI input');
const start = box('When pressing a key, begin note input');
const playMidi = box('Play MIDI input');
for (const [name, control] of [['Enable MIDI input', enable], ['begin note input', start], ['Play MIDI input', playMidi]]) {
  if (!(await control.isChecked()) || (await control.isDisabled())) fail(`${name} is not on and checked by default`);
}
const delay = page.locator('#prefs-dlg .prefs-expand input[type="number"]');
await page.locator('#prefs-dlg .prefs-expand summary').click();
if ((await delay.inputValue()) !== '750') fail(`the delay between notes is ${await delay.inputValue()}`);
await enable.click();
if (!(await start.isDisabled())) fail('"begin note input" is still on with MIDI input off');
if (!(await delay.isDisabled())) fail('the delay is still on with MIDI input off');
if (!(await playMidi.isDisabled()) || (await playMidi.isChecked())) fail('"Play MIDI input" is still on, or checked, with MIDI input off');
if (shot) await page.screenshot({ path: shot.replace(/\.png$/, '-prefs.png') });
await page.locator('#prefs-dlg .btn', { hasText: 'Cancel' }).click();
await page.waitForSelector('#prefs-dlg', { state: 'detached' });
if ((await checked('midi-on')) !== true) fail('Cancel did not keep MIDI input on');

console.log(JSON.stringify({ viewport: `${width}x${height}`, ...results }));
await browser.close();
await server.close();
console.log(failures ? `${failures} failures` : 'the MIDI keys did in the page what the desktop does');
process.exitCode = failures ? 1 : 0;
