// Checks item L9k of docs/LEVE.md in the page built (`npm run build:leve`), in Chromium: View > Piano keyboard writes
// notes by the MIDI input's way, on real-wizard.mscz:
// - the same sequence twice: the Flute's first measure selected, N, 5 and the keys C D E F♯ (72 74 76 78) pressed and
//   released, once on a MIDI keyboard (navigator.requestMIDIAccess put in place, as check-midi-input-app.mjs does) and
//   once on the piano keyboard (opened by P, or by its rail button on a touch screen; the keys pressed with the mouse, or
//   with a finger on a touch screen, the keys not shown reached by the overview): the two .mscx equal, and equal to the
//   real app's (tests/fixtures/midi/notes, item 2e4a);
// - item L9k2: in note input the mouse over a key shows its shadow note at the input's place, the same as the mouse
//   over the score at that line draws (C♯5 on C5's line), hidden off the keys and out of note input; not by a finger;
// - the keys marked: a key entered is marked as a MIDI key's, a note selected as the selection's;
// - with Playback > Enable MIDI input off the piano keyboard still writes (the desktop sends its keys to the notation's
//   MIDI input itself): a key with a note selected starts the note input and enters it;
// - the panel's menu: View > 61 keys, kept, and back to 88.
// Usage: node tools/leve/check-piano-keyboard-app.mjs [dist-leve] [--viewport=1600x1000] [--touch] [--shot=file.png]
// (--touch: a touch screen, the default below 1100 pixels wide)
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
const touch = args.includes('--touch') || width < 1100;
const shot = option('--shot', '');

let failures = 0;
const fail = (message) => {
  failures += 1;
  console.log(`  FAIL ${message}`);
};

const mscx = (entries) => Buffer.from(entries[Object.keys(entries).find((e) => e.endsWith('.mscx') && !e.includes('/'))]).toString('utf8');
const normal = (t) => t.replace(/<eid>[^<]*<\/eid>/g, '<eid/>').replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>');
const real = normal(mscx(unzipSync(readFileSync(join(root, 'tests/fixtures/midi/notes/real-wizard.mscz')))));
const differences = (a, b) => {
  const x = a.split(/\r?\n/);
  const y = b.split(/\r?\n/);
  const out = [];
  for (let i = 0; i < Math.max(x.length, y.length); i += 1) if (x[i] !== y[i]) out.push(`${i + 1}: ${x[i]?.trim()} | ${y[i]?.trim()}`);
  return out;
};

/** A MIDI keyboard, as Chrome's Web MIDI gives one with the permission granted (check-midi-input-app.mjs's) */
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
const context = await browser.newContext({ locale: 'en-US', viewport: { width, height }, hasTouch: touch, isMobile: false });
await context.addInitScript(fakeMidi);

async function openPage() {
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
  const saved = async () => normal(mscx(unzipSync(Buffer.from((await page.evaluate(() => window.leveDump())).mscz, 'base64'))));
  return { page, idle, key, saved };
}

// 1. The sequence on a MIDI keyboard
const midi = await openPage();
await midi.key('Control+Home');
await midi.key('n');
await midi.key('5');
for (const pitch of [72, 74, 76, 78]) {
  if (!(await midi.page.evaluate((b) => window.__fakeMidi.send(b), [0x90, pitch, 80]))) fail('the MIDI keyboard is not listened to');
  await midi.page.waitForTimeout(60);
  await midi.idle();
  await midi.page.evaluate((b) => window.__fakeMidi.send(b), [0x80, pitch, 0]);
  await midi.page.waitForTimeout(60);
  await midi.idle();
}
await midi.key('Escape');
const byMidi = await midi.saved();
await midi.page.close();

// 2. The same on the piano keyboard
const { page, idle, key, saved } = await openPage();
const cdp = touch ? await context.newCDPSession(page) : null;
/** A finger or the mouse down at (x, y), then up */
const press = async ({ x, y }, hold = 60) => {
  if (cdp) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
    await page.waitForTimeout(hold);
    await idle();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.waitForTimeout(hold);
    await idle();
    await page.mouse.up();
  }
  await page.waitForTimeout(60);
  await idle();
};
/** A key of the piano keyboard pressed and released; a key not shown is brought into view by the overview first */
const playKey = async (pitch) => {
  let point = await page.evaluate((k) => window.levePianoKey(k), pitch);
  if (!point) {
    const at = await page.evaluate((k) => window.levePianoOverview(k), pitch);
    if (!at) return fail(`the overview has not got the key ${pitch}`);
    await press(at, 10);
    point = await page.evaluate((k) => window.levePianoKey(k), pitch);
    if (!point) return fail(`the key ${pitch} is not shown after the overview was pressed`);
  }
  await press(point);
};
const state = () => page.evaluate(() => window.levePianoState());

await key('Control+Home');
await key('n');
await key('5');
if (touch) await page.locator('#rail-piano').tap();
else await key('p');
await page.waitForSelector('#piano:not([hidden])');
await page.waitForFunction(() => window.levePianoState() !== null);
await idle();
if ((await page.locator('#rail-piano').getAttribute('aria-expanded')) !== 'true') fail('the rail button does not say the piano keyboard is open');
for (const pitch of [72, 74, 76, 78]) await playKey(pitch);
const entered = await state();
if (entered.pressed !== null) fail(`a key is still pressed (${entered.pressed})`);
if (!entered.fromMidi || entered.keys.join() !== '78') fail(`the key entered is not marked as a MIDI key's: ${JSON.stringify(entered)}`);
const results = {};
// 2b. Item L9k2: the mouse over a key in note input shows the key's shadow note (showShadowNoteForMidiPitch) at the
// input's place, drawn as the mouse over the score at its notehead draws it (showShadowNoteForPosition); a key of the
// same line, the same; off the keys, hidden; a finger has no hover
const shadowNow = async () => {
  await page.waitForTimeout(80);
  await idle();
  return page.evaluate(() => window.leveShadow());
};
if (touch) {
  if (await shadowNow()) fail('a finger on a key showed a shadow note');
  results.shadow = 'none by the finger';
} else {
  const hoverKey = async (pitch) => {
    const point = await page.evaluate((k) => window.levePianoKey(k), pitch);
    if (!point) return null;
    await page.mouse.move(point.x, point.y - 4);
    return shadowNow();
  };
  const e5 = await hoverKey(76);
  if (!e5?.point) fail('the mouse over E5 showed no shadow note');
  else {
    const c5 = await hoverKey(72);
    const cSharp5 = await hoverKey(73);
    if (!c5 || !cSharp5 || c5.at.join() !== cSharp5.at.join()) fail(`C5 and C♯5 are not on the same line: ${c5?.at} ${cSharp5?.at}`);
    if (c5 && c5.at[1] <= e5.at[1]) fail(`C5's shadow note is not under E5's: ${c5.at} ${e5.at}`);
    if (c5 && c5.at[0] !== e5.at[0]) fail(`the shadow notes are not at the same place: ${c5.at} ${e5.at}`);
    // The mouse over the score at E5's notehead: the same shadow note
    await hoverKey(76);
    await page.mouse.move(e5.point.x + 1, e5.point.y);
    const byMouse = await shadowNow();
    // (but the page's index, which only the pitch's reply has)
    const unpaged = (s) => s?.replace(/^\{"page":\d+,/, '{');
    if (!byMouse || unpaged(byMouse.drawn) !== unpaged(e5.drawn)) fail(`the piano key's shadow note is not the score's at its place: ${byMouse?.at} ${e5.at}`);
    if (shot) {
      await hoverKey(76);
      await page.screenshot({ path: shot.replace(/\.png$/, '-shadow.png') });
    }
    // Off the keys (the piano's title), hidden
    const title = await page.locator('#piano-title').boundingBox();
    await hoverKey(74);
    await page.mouse.move(title.x + 4, title.y + 4);
    if (await shadowNow()) fail('the shadow note stayed after the mouse left the keys');
    results.shadow = byMouse && unpaged(byMouse.drawn) === unpaged(e5.drawn) ? "E5's, as the mouse over the score draws it" : 'differ';
  }
}
if (shot) await page.screenshot({ path: shot });
await key('Escape');
if (!touch) {
  // Out of note input the keys show none
  const point = await page.evaluate(() => window.levePianoKey(76));
  if (point) {
    await page.mouse.move(point.x, point.y - 4);
    if (await shadowNow()) fail('a shadow note out of note input');
    await page.mouse.move(point.x, point.y - 30);
  }
}
const byPiano = await saved();
const fromMidi = differences(byMidi, byPiano);
if (fromMidi.length) fail(`piano keyboard and MIDI keyboard: ${fromMidi.length} lines differ (${fromMidi.slice(0, 4).join('; ')})`);
const fromReal = differences(real, byPiano);
if (fromReal.length) fail(`piano keyboard and the real app: ${fromReal.length} lines differ (${fromReal.slice(0, 4).join('; ')})`);
results.notes = fromMidi.length || fromReal.length ? 'differ' : `the MIDI keyboard's and the real app's ${real.split(/\r?\n/).length} lines`;

// 3. A note selected marks its key as the selection's (Ctrl+Home the clef, Right the first note: C5)
await key('Control+Home');
await key('ArrowRight');
const selected = await state();
if (selected.fromMidi || selected.keys.join() !== '72' || selected.other.join() !== '72') fail(`the note selected is not marked: ${JSON.stringify(selected)}`);

// 4. Enable MIDI input off: a key with the note selected starts the note input and enters it
await page.evaluate(() => window.leveCommand('midi-on'));
await playKey(65);
const started = await saved();
if (started === byPiano || !started.includes('<pitch>65</pitch>')) fail('with MIDI input off the piano keyboard did not start the note input and enter its key');
await key('Escape');
await page.evaluate(() => window.leveCommand('midi-on'));
results.midiOff = started.includes('<pitch>65</pitch>') ? 'entered' : 'no';

// 5. The panel's menu: View > 61 keys, kept with the preferences, and back
const menuItem = async (name) => {
  await page.locator('#piano .piano-head button[aria-haspopup="menu"]').click();
  await page.getByRole('menu', { name: 'More options' }).getByRole('menuitem', { name: 'View' }).click();
  await page.getByRole('menuitemcheckbox', { name, exact: true }).click();
  await idle();
};
await menuItem('61 keys');
if ((await state()).count !== 61) fail(`View > 61 keys gave ${(await state()).count} keys`);
const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('leve.prefs.app') ?? '{}').pianoKeyboardNumberOfKeys);
if (kept !== 61) fail(`61 keys was not kept (${kept})`);
await menuItem('88 keys (piano)');
if ((await state()).count !== 88) fail('View > 88 keys did not give 88 keys');

// 6. The keys with the keyboard: Ctrl+Right an octave up from middle C, said as the slider's value, Enter held presses
// the key (it is marked as pressed) and its release lets it go
const keys = page.locator('#piano .piano-keys');
await keys.focus();
await page.keyboard.press('Control+ArrowRight');
if ((await keys.getAttribute('aria-valuenow')) !== '72' || (await keys.getAttribute('aria-valuetext')) !== 'C5') fail(`the keyboard's key is ${await keys.getAttribute('aria-valuetext')}`);
await page.keyboard.down('Enter');
if ((await state()).pressed !== 72) fail('Enter did not press the key');
await page.keyboard.up('Enter');
await page.waitForTimeout(60);
await idle();
if ((await state()).pressed !== null) fail('the key is still pressed after Enter was released');
await key('Escape');

// 7. Closed by P (or its button), and nothing is pressed
if (touch) await page.locator('#rail-piano').tap();
else await key('p');
if (!(await page.locator('#piano').isHidden())) fail('the piano keyboard did not close');

console.log(JSON.stringify({ viewport: `${width}x${height}`, touch, ...results }));
await browser.close();
await server.close();
console.log(failures ? `${failures} failures` : 'the piano keyboard wrote what the MIDI keyboard writes');
process.exitCode = failures ? 1 : 0;
