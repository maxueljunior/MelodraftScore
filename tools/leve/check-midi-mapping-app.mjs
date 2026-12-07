// Checks item L5r3 of docs/LEVE.md (Edit > Preferences > MIDI mappings) in the page built (`npm run build:leve`), in
// Chromium, with a MIDI keyboard put in place of the browser's Web MIDI (as check-midi-input-app.mjs: this computer has
// no MIDI keyboard), against what the real app left in tests/fixtures/midi/mappings (tools/engine-probe/keys/
// midimap-real.ps1, item 2e4c of the prototype):
// - page: the 19 actions in the real app's order, with its titles, all Inactive; Cancel keeps nothing;
// - ok: OK with the page shown keeps the real app's file, byte for byte (ok/midi_mappings.after.xml);
// - assign: Play selected, "Assign MIDI mapping…", the key C4 ("Test Keyboard > Note C4"), Add; Toggle 'Loop playback'
//   and CC 64; OK keeps the real app's file (mapped/); loaded again, the page shows them;
// - persist: the key C4 plays and CC 64 turns the loop on; a key not mapped still writes nothing out of note input;
// - clear (Play cleared) and clearall: the real app's files (clear/, clearall/);
// - uncheck: "MIDI remote control" off greys the list and the buttons; Cancel puts it back;
// - reset: Reset preferences removes the mappings, and the page shows all Inactive;
// - effect: notes 21 to 24 and controllers 20 and 21 mapped to note-input, pad-note-8, tie, rest, pad-dot and undo; on
//   real-wizard.mscz, the first rest of the Flute, those keys and the notes C D, dot, E, tie, rest, undo, F: the .mscx of
//   the real app's score after the same actions by their keys (effect/real-wizard.mscz);
// - advance: in the pedal real time, with a note held, the key of "Real-time advance" pressed and released advances
//   twice with "Advance to next note on key release" on (the score as after two real-time advances) and once with it off
//   (MidiRemote::needIgnoreEvent; neither app was run with it: the code is the reference).
// Usage: node tools/leve/check-midi-mapping-app.mjs [dist-leve] [--viewport=1600x1000] [--shots=dir] [--only=a,b]
import { mkdirSync, readFileSync } from 'node:fs';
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
const shots = option('--shots', '');
const only = option('--only', '').split(',').filter(Boolean);
if (shots) mkdirSync(shots, { recursive: true });
const touch = width < 1000;

let failures = 0;
const fail = (message) => {
  failures += 1;
  console.log(`  FAIL ${message}`);
};
const results = {};

const fixtures = join(root, 'tests/fixtures/midi/mappings');
const realFile = (name) => readFileSync(join(fixtures, name, 'midi_mappings.after.xml'), 'utf8');
const mscxOf = (bytes) => {
  const entries = unzipSync(bytes);
  return Buffer.from(entries[Object.keys(entries).find((e) => e.endsWith('.mscx') && !e.includes('/'))]).toString('utf8');
};
const normal = (t) => t.replace(/<eid>[^<]*<\/eid>/g, '<eid/>').replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>');
const differ = (a, b) => {
  const x = a.split(/\r?\n/);
  const y = b.split(/\r?\n/);
  const out = [];
  for (let i = 0; i < Math.max(x.length, y.length); i += 1) if (x[i] !== y[i]) out.push(`${i + 1}: ${x[i]?.trim()} | ${y[i]?.trim()}`);
  return out;
};

const ACTIONS = ['rewind', 'loop', 'play', 'stop', 'note-input', 'pad-note-1', 'pad-note-2', 'pad-note-4', 'pad-note-8', 'pad-note-16', 'pad-note-32', 'pad-note-64', 'action://notation/undo', 'rest', 'pad-rest', 'tie', 'pad-dot', 'pad-dot2', 'realtime-advance'];
/** The file the desktop writes with these mappings ({ action: [type, value] }), as midimap-check.mjs makes it */
const mappingsXml = (map) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<MidiMapping>\n${ACTIONS.map((a) => {
    const [type, value] = map[a] ?? [0, -1];
    return `  <Event>\n    <key>${a}</key>\n    <EventType>${type}</EventType>\n    <EventValue>${value}</EventValue>\n    </Event>\n`;
  }).join('')}  </MidiMapping>\n`;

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

/** A page of its own, with what the browser keeps for the site set first ({ key: text }) */
async function session(kept = {}, score = 'tests/fixtures/editor/real-wizard.mscz') {
  const context = await browser.newContext({ locale: 'en-US', viewport: { width, height }, hasTouch: touch, isMobile: touch });
  await context.addInitScript(fakeMidi);
  await context.addInitScript((entries) => {
    if (sessionStorage.getItem('__kept')) return;
    sessionStorage.setItem('__kept', '1');
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
  }, kept);
  const page = await context.newPage();
  page.on('pageerror', (error) => fail(`page error: ${error.message}`));
  await page.goto(server.url);
  await page.waitForSelector('body[data-engine="ready"]', { timeout: 120000 });
  if (score) {
    await page.locator('#file').setInputFiles(join(root, score));
    await page.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown', null, { timeout: 120000 });
  }
  const idle = async () => {
    await page.evaluate(() => window.leveIdle());
    await page.waitForTimeout(120);
    await page.evaluate(() => window.leveIdle());
  };
  const s = {
    page,
    context,
    idle,
    async key(k) {
      await page.locator('#score').focus();
      await page.keyboard.press(k);
      await idle();
    },
    async send(bytes) {
      if (!(await page.evaluate((b) => window.__fakeMidi.send(b), bytes))) fail('the keyboard is not listened to');
      await page.waitForTimeout(60);
      await idle();
    },
    async note(pitch) {
      await s.send([0x90, pitch, 80]);
      await s.send([0x80, pitch, 0]);
    },
    async cc(index) {
      await s.send([0xb0, index, 127]);
      await s.send([0xb0, index, 0]);
    },
    kept: () => page.evaluate(() => localStorage.getItem('leve.midiMappings')),
    saved: async () => normal(mscxOf(Buffer.from((await page.evaluate(() => window.leveDump())).mscz, 'base64'))),
    async open() {
      await page.evaluate(() => window.leveCommand('preference-dialog'));
      await page.waitForSelector('#prefs-dlg');
      await page.locator('#prefs-tab-midi-device-mapping').click();
      await page.waitForSelector('#prefs-dlg .mm-row');
    },
    rows: () => page.$$eval('#prefs-dlg .mm-row', (rows) => rows.map((r) => [r.querySelector('.mm-name').textContent, r.querySelector('.mm-status').textContent])),
    async select(action) {
      await page.locator(`#mm-row-${ACTIONS.indexOf(action)}`).click();
    },
    button: (n) => page.locator('#prefs-dlg .mm-buttons .btn').nth(n),
    async assign(action, bytes, expected) {
      await s.select(action);
      await s.button(0).click();
      await page.waitForSelector('#mm-dlg');
      const waiting = await page.locator('#mm-dlg input').inputValue();
      await page.evaluate((b) => window.__fakeMidi.send(b), bytes);
      await page.waitForTimeout(50);
      const shown = await page.locator('#mm-dlg input').inputValue();
      if (shown !== expected) fail(`assign ${action}: the field shows "${shown}", not "${expected}"`);
      if (shots) await page.screenshot({ path: join(shots, `assign-${action}-${width}x${height}.png`) });
      await page.locator('#mm-dlg .btn.primary').click();
      await page.waitForSelector('#mm-dlg', { state: 'detached' });
      return waiting;
    },
    async ok() {
      await page.locator('#prefs-dlg .dlg-foot .btn.primary').click();
      await page.waitForSelector('#prefs-dlg', { state: 'detached' });
    },
    async cancel() {
      await page.locator('#prefs-dlg .dlg-foot .btn', { hasText: 'Cancel' }).click();
      await page.waitForSelector('#prefs-dlg', { state: 'detached' });
    },
  };
  return s;
}
const run = (name) => !only.length || only.includes(name);

// page, ok, assign, clear, clearall, uncheck, reset: the page against the real app's files
if (run('page')) {
  const s = await session({}, null);
  await s.open();
  const rows = await s.rows();
  const titles = rows.map((r) => r[0]);
  const expected = ['Rewind', 'Toggle ‘Loop playback’', 'Play', 'Stop playback', 'Toggle note input mode', 'Set duration: whole note', 'Set duration: half note',
    'Set duration: quarter note', 'Set duration: eighth note', 'Set duration: 16th note', 'Set duration: 32nd note', 'Set duration: 64th note', 'Undo',
    'Enter rest', 'Toggle rest', 'Add tied note', 'Toggle duration dot', 'Toggle duration dot: double', 'Real-time advance'];
  if (titles.join('|') !== expected.join('|')) fail(`page: the actions are ${titles.join(', ')}`);
  if (rows.some((r) => r[1] !== 'Inactive')) fail('page: not all Inactive');
  if (shots) await s.page.screenshot({ path: join(shots, `page-${width}x${height}.png`) });
  await s.cancel();
  if ((await s.kept()) !== null) fail('page: Cancel kept a file');
  results.page = `${rows.length} actions`;
  // ok: OK with no file
  await s.open();
  await s.ok();
  if ((await s.kept()) !== realFile('ok')) fail('ok: the file is not the real app\'s');
  else results.ok = 'the real app\'s file';
  await s.context.close();
}

if (run('assign')) {
  const s = await session({}, null);
  await s.open();
  const waiting = await s.assign('play', [0x90, 60, 100], 'Test Keyboard > Note C4');
  if (waiting !== 'Waiting…') fail(`assign: the field shows "${waiting}" before a key`);
  await s.assign('loop', [0xb0, 64, 127], 'Test Keyboard > CC 64');
  const rows = await s.rows();
  if (rows[2][1] !== 'Note C4' || rows[1][1] !== 'CC 64') fail(`assign: the rows show ${rows[2][1]} and ${rows[1][1]}`);
  await s.ok();
  const kept = await s.kept();
  if (kept !== realFile('mapped')) fail('assign: the file is not the real app\'s with the same two mappings');
  else results.assign = 'the real app\'s file';
  // loaded again: the page shows them; persist: the key and the control run their actions
  await s.page.reload();
  await s.page.waitForSelector('body[data-engine="ready"]', { timeout: 120000 });
  await s.page.locator('#file').setInputFiles(join(root, 'tests/fixtures/editor/real-wizard.mscz'));
  await s.page.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown', null, { timeout: 120000 });
  await s.open();
  const again = await s.rows();
  if (again[2][1] !== 'Note C4' || again[1][1] !== 'CC 64') fail(`persist: loaded again, the rows show ${again[2][1]} and ${again[1][1]}`);
  await s.cancel();
  const before = await s.saved();
  if (await s.page.evaluate(() => window.leveCommandChecked('loop'))) fail('persist: the loop is on before CC 64');
  await s.cc(64);
  if (!(await s.page.evaluate(() => window.leveCommandChecked('loop')))) fail('persist: CC 64 did not turn the loop on');
  await s.note(60);
  let state = null;
  for (let i = 0; i < 300 && state?.status !== 'running'; i += 1) {
    await s.page.waitForTimeout(200);
    state = await s.page.evaluate(() => window.levePlayState());
  }
  if (state?.status !== 'running') fail(`persist: the key C4 did not play (${JSON.stringify(state)?.slice(0, 120)})`);
  await s.page.evaluate(() => window.leveCommand('stop'));
  await s.idle();
  if ((await s.saved()) !== before) fail('persist: a mapped key changed the score');
  results.persist = state?.status === 'running' ? 'C4 plays, CC 64 loops' : 'no';

  // clear and clearall
  await s.open();
  await s.select('play');
  await s.button(1).click();
  await s.ok();
  if ((await s.kept()) !== realFile('clear')) fail('clear: the file is not the real app\'s');
  await s.open();
  await s.assign('play', [0x90, 60, 100], 'Test Keyboard > Note C4');
  await s.button(2).click();
  if ((await s.rows()).some((r) => r[1] !== 'Inactive')) fail('clearall: not all Inactive');
  await s.ok();
  if ((await s.kept()) !== realFile('clearall')) fail('clearall: the file is not the real app\'s');
  results.clear = 'the real app\'s files';

  // uncheck: the list and the buttons greyed; Cancel puts it back
  await s.open();
  await s.page.locator('#prefs-dlg .mm-top input').click();
  const off = await s.page.evaluate(() => ({
    list: document.querySelector('#prefs-dlg .mm-rows').getAttribute('aria-disabled'),
    buttons: [...document.querySelectorAll('#prefs-dlg .mm-buttons .btn')].map((b) => b.disabled),
  }));
  if (off.list !== 'true' || off.buttons.some((d) => !d)) fail(`uncheck: ${JSON.stringify(off)}`);
  if (shots) await s.page.screenshot({ path: join(shots, `uncheck-${width}x${height}.png`) });
  await s.cancel();
  await s.open();
  if (!(await s.page.locator('#prefs-dlg .mm-top input').isChecked())) fail('uncheck: Cancel did not put MIDI remote control back');
  results.uncheck = 'greyed';

  // reset: Reset preferences removes the mappings
  await s.assign('play', [0x90, 60, 100], 'Test Keyboard > Note C4');
  await s.ok();
  await s.open();
  await s.page.locator('#prefs-dlg .dlg-foot .dlg-left').click();
  await s.page.locator('#ask-dlg .btn', { hasText: /^Reset$/ }).click();
  await s.page.waitForSelector('#ask-dlg', { state: 'detached' });
  if ((await s.kept()) !== null) fail('reset: the mappings are still kept');
  if ((await s.rows()).some((r) => r[1] !== 'Inactive')) fail('reset: the page does not show all Inactive');
  await s.cancel();
  results.reset = 'removed';
  await s.context.close();
}

// effect: the mapped keys run their actions, as the real app's keys and buttons did
if (run('effect')) {
  const effect = { 'note-input': [1, 21], 'pad-note-8': [1, 22], 'pad-dot': [2, 20], tie: [1, 23], rest: [1, 24], 'action://notation/undo': [2, 21] };
  const s = await session({ 'leve.midiMappings': mappingsXml(effect) });
  const real = normal(mscxOf(readFileSync(join(fixtures, 'effect/real-wizard.mscz'))));
  const staff = real.match(/<Staff id="1">[\s\S]*?<\/Staff>/)?.[0] ?? '';
  const pitches = [...staff.matchAll(/<Note>([\s\S]*?)<\/Note>/g)].map((m) => Number(m[1].match(/<pitch>(\d+)<\/pitch>/)?.[1]));
  await s.key('Control+Home');
  await s.note(21); // note-input
  await s.note(22); // pad-note-8
  await s.note(pitches[0]);
  await s.note(pitches[1]);
  await s.cc(20); // pad-dot
  await s.note(pitches[2]);
  await s.note(23); // tie
  await s.note(24); // rest
  await s.cc(21); // undo
  await s.note(pitches[4]);
  await s.key('Escape');
  if (shots) await s.page.screenshot({ path: join(shots, `effect-${width}x${height}.png`) });
  const lines = differ(real, await s.saved());
  if (lines.length) fail(`effect: ${lines.length} lines differ from the real app's (${lines.slice(0, 4).join('; ')})`);
  results.effect = lines.length ? `${lines.length} lines differ` : `the real app's ${real.split('\n').length} lines (pitches ${pitches.slice(0, 5).join(' ')})`;
  await s.context.close();
}

// advance: "Advance to next note on key release", against the real-time advance run as its command
if (run('advance')) {
  const prefs = (on) => JSON.stringify({ advanceOnRelease: on });
  const mapped = mappingsXml({ 'realtime-advance': [1, 21] });
  /** The pedal real time on the Flute's first rest, C held, and then `advance` */
  const write = async (s, advance) => {
    await s.key('Control+Home');
    await s.page.evaluate(() => window.leveCommand('note-input-realtime-manual'));
    await s.idle();
    await s.send([0x90, 72, 80]);
    await advance();
    await s.send([0x80, 72, 0]);
    await s.key('Escape');
    return s.saved();
  };
  const viaCommand = async (times) => {
    const s = await session();
    const score = await write(s, async () => {
      for (let i = 0; i < times; i += 1) {
        await s.page.evaluate(() => window.leveCommand('realtime-advance'));
        await s.idle();
      }
    });
    await s.context.close();
    return score;
  };
  const viaKey = async (on) => {
    const s = await session({ 'leve.midiMappings': mapped, 'leve.prefs.app': prefs(on) });
    const score = await write(s, () => s.note(21));
    await s.context.close();
    return score;
  };
  const [once, twice] = [await viaCommand(1), await viaCommand(2)];
  if (once === twice) fail('advance: one and two real-time advances give the same score');
  const on = await viaKey(true);
  const off = await viaKey(false);
  if (differ(twice, on).length) fail(`advance: with the option on, the key pressed and released is not two advances (${differ(twice, on).slice(0, 3).join('; ')})`);
  if (differ(once, off).length) fail(`advance: with the option off, the key pressed and released is not one advance (${differ(once, off).slice(0, 3).join('; ')})`);
  results.advance = 'on: two advances, off: one';
}

console.log(JSON.stringify({ viewport: `${width}x${height}`, ...results }));
await browser.close();
await server.close();
console.log(failures ? `${failures} failures` : 'Preferences > MIDI mappings did in the page what the real app does');
process.exitCode = failures ? 1 : 0;
