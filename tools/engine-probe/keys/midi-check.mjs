// Item 2e4a of docs/PARIDADE.md: MIDI input on the web (Web MIDI), against the real app.
//
// The real app reads a MIDI keyboard through its MIDI input port (WinMidiInPort on Windows); the web's port is
// WebMidiInPort, with the page's distr/webmidi.js. This computer has no MIDI input (WinMM lists none, and Chrome's
// Web MIDI none), so the keyboard is a fake one, put in place of navigator.requestMIDIAccess by an init script
// (window.__fakeMidi: add, remove, send); the case "realapi" uses Chrome's own Web MIDI, with the permission given.
// The notes are compared with the real app typing the same pitches (midi-real.ps1 "notes" and "notesup"), since the
// real app can't get MIDI here either.
//
// Cases (one fresh browser profile each, the case's lines in the kept MuseScore4.ini before the app starts):
//   realapi     Chrome's Web MIDI with the permission: no error, "No device" only (no MIDI input on this computer)
//   page        a keyboard: Preferences > Audio & MIDI, the MIDI input box (closed and opened), the MIDI output box,
//               a second keyboard plugged in with the page open, and Note input's MIDI devices section
//   notes       the Flute's first rest, N, 5, then MIDI notes (the real app's pitches of "notes"), Esc, Ctrl+S: the
//               saved score against the real app's ("Play MIDI notes with velocity and duration…" off)
//   notesup     the same with the pitches of "notesup" (a C sharp)
//   velocity    the same with the default settings (velocity and duration on): the velocity is only for the sound
//               while the key is held (releasePlayingNotes sets it back to 0), so the score is the same
//   start       the rest selected, a MIDI note without N: note input starts and the note is entered; with
//               "When pressing a key, begin note input…" off, it doesn't
//   disabled    "Enable MIDI input" off: a MIDI note changes nothing
//   prompt      the site without the permission: no device until Preferences > Audio & MIDI opens, which asks; then
//               the keyboard is connected and its notes are entered
//   nodevice    "No device" chosen in the box, OK: the setting written, the notes ignored, also after a reload
//   preview     nothing selected: a MIDI note is played (sent to the audio engine); with "Play MIDI input" off, not
//   unplug      the keyboard unplugged and plugged in again: the port goes to "No device", then back to it
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/midi-check.mjs <outDir> [<real app's folder (midi-real.ps1)> | - | explore] [case ...]
import { chromium } from '@playwright/test';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { installRpcTrace } from '../audio-taps.mjs';
import { decodeOffStream, pitchLevelToMidi } from '../decode-offstream.mjs';

const outDir = resolve(process.argv[2] ?? '.cache/midi/web');
const realArg = process.argv[3];
const EXPLORE = realArg === 'explore';
const realDir = realArg && realArg !== '-' && !EXPLORE ? resolve(realArg) : null;
const ALL = ['realapi', 'page', 'notes', 'notesup', 'velocity', 'start', 'disabled', 'prompt', 'nodevice', 'preview', 'unplug'];
const cases = process.argv.length > 4 ? process.argv.slice(4) : ALL;
mkdirSync(outDir, { recursive: true });
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const INI_KEY = 'kept-file:/home/web_user/.config/MuseScore/MuseScore4.ini';
const WIZARD = resolve('tests/fixtures/editor/real-wizard.mscz');

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const pos = (name, value) => (process.env[name] ?? value).split(',').map(Number);
// Places on the web, 1600×1000
const POS = {
  rest: [721, 375], // real-wizard.mscz: the Flute's first rest (as keys/editor/keys-web.txt)
  edit: [60, 55],
  preferences: [117, 509],
  noteInputPage: [440, 393],
  audioMidiPage: [440, 465], // x 440, y 249 + 36 * 6
  inputBox: pos('INBOX', '934,449'),
  outputBox: pos('OUTBOX', '934,491'),
  // the opened box's second row ("No device" is the first), below the box
  ok: [1009, 824],
  cancel: [1153, 824],
};

// The real app's pitches of midi-real.ps1 "notes" (C D E F typed after N 5 on the Flute's first rest) and "notesup"
// (C Up D E F); read from its saved scores when given, else these
const PITCHES = { notes: [72, 74, 76, 77], notesup: [73, 74, 76, 77] };

const LINES = {
  realapi: [],
  page: [],
  notes: ['[io]', 'midi\\useMidiVelocityAndDurationDuringNoteInput=false'],
  notesup: ['[io]', 'midi\\useMidiVelocityAndDurationDuringNoteInput=false'],
  velocity: [],
  start: [],
  'start-off': ['[score]', 'startNoteInputAtSelectionWhenPressingMidiKey=false'],
  disabled: ['[io]', 'midi\\enableInput=false'],
  prompt: [],
  nodevice: [],
  preview: [],
  'preview-off': ['[score]', 'note\\playOnMidiInput=false'],
  unplug: [],
};
const iniText = (lines) => (lines.length ? `${lines.join('\n')}\n` : '');

const browser = await chromium.launch({
  channel: 'chrome',
  headless: process.env.HEADED !== '1',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

// A saved score, as compare.mjs reads it: the element ids (random in both apps) and the score's own file name out
function loadScore(path) {
  const out = {};
  for (const [file, data] of Object.entries(unzipSync(readFileSync(path)))) {
    if (file.endsWith('.mscx')) {
      out[file.includes('/') ? file : 'score.mscx'] = strFromU8(data).replace(/<eid>[^<]*<\/eid>/g, '<eid/>').replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>');
    } else if (file === 'META-INF/container.xml') {
      out[file] = strFromU8(data).replace(/full-path="[^"/]*\.mscx"/, 'full-path="score.mscx"');
    } else if (!file.startsWith('Thumbnails/')) {
      out[file] = Buffer.from(data).toString('base64');
    }
  }
  return out;
}
function compareScores(realPath, webPath) {
  const real = loadScore(realPath);
  const web = loadScore(webPath);
  const differ = [];
  for (const file of new Set([...Object.keys(real), ...Object.keys(web)])) {
    if (real[file] === web[file]) continue;
    if (!real[file] || !web[file]) {
      differ.push(`${file}: only ${real[file] ? 'in the real app' : 'on the web'}`);
      continue;
    }
    const a = real[file].split(/\r?\n/);
    const b = web[file].split(/\r?\n/);
    const lines = [];
    for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) lines.push(`${i + 1}: ${a[i]?.trim()} | ${b[i]?.trim()}`);
    differ.push(`${file}: ${lines.length} lines differ (${lines.slice(0, 4).join('; ')})`);
  }
  return differ;
}
// The notes of the Flute's first measures of a saved score: [{ pitch, tpc, velocity }]
function notesOf(path) {
  const mscx = loadScore(path)['score.mscx'];
  const staff = mscx.match(/<Staff id="1">[\s\S]*?<\/Staff>/)?.[0] ?? '';
  return [...staff.matchAll(/<Note>([\s\S]*?)<\/Note>/g)].map((m) => ({
    pitch: Number(m[1].match(/<pitch>(\d+)<\/pitch>/)?.[1]),
    tpc: Number(m[1].match(/<tpc>(-?\d+)<\/tpc>/)?.[1]),
    velocity: m[1].match(/<velocity>(-?\d+)<\/velocity>/)?.[1] ?? null,
  }));
}

// The fake MIDI keyboard: navigator.requestMIDIAccess and the "midi" permission, as Chrome has them
function fakeMidiScript({ permission, keyboards }) {
  const inputs = new Map();
  const fake = {
    permission,
    asked: 0,
    access: null,
    inputs,
    makeInput(id, name) {
      const port = {
        id, name, manufacturer: 'Test', type: 'input', state: 'connected', connection: 'closed', onmidimessage: null,
        open() { this.connection = 'open'; return Promise.resolve(this); },
        close() { this.connection = 'closed'; return Promise.resolve(this); },
      };
      return port;
    },
    add(id, name) {
      const port = fake.makeInput(id, name);
      inputs.set(id, port);
      if (fake.access && fake.access.onstatechange) fake.access.onstatechange({ port });
    },
    remove(id) {
      const port = inputs.get(id);
      if (!port) return;
      port.state = 'disconnected';
      inputs.delete(id);
      if (fake.access && fake.access.onstatechange) fake.access.onstatechange({ port });
    },
    // A message from a keyboard; false when nobody listens to it
    send(id, bytes) {
      const port = inputs.get(id);
      if (!port || !port.onmidimessage) return false;
      port.onmidimessage({ data: new Uint8Array(bytes), timeStamp: performance.now() });
      return true;
    },
    listened: () => [...inputs.values()].filter((p) => p.onmidimessage).map((p) => p.id),
  };
  for (const [id, name] of keyboards) inputs.set(id, fake.makeInput(id, name));
  window.__fakeMidi = fake;
  navigator.requestMIDIAccess = (options) => {
    fake.asked++;
    fake.options = options;
    fake.permission = 'granted';
    if (!fake.access) fake.access = { inputs, outputs: new Map(), sysexEnabled: false, onstatechange: null };
    return Promise.resolve(fake.access);
  };
  const query = navigator.permissions.query.bind(navigator.permissions);
  navigator.permissions.query = (d) => (d && d.name === 'midi' ? Promise.resolve({ state: fake.permission }) : query(d));
}

const KEYBOARD = ['kbd-1', 'Test Keyboard'];

async function open(name, { lines = [], fake = { permission: 'granted', keyboards: [KEYBOARD] }, grant = false, score = WIZARD, trace = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, locale: 'en-US', acceptDownloads: true });
  // Under automation, Chrome's requestMIDIAccess() is refused with only "midi" granted, though permissions.query()
  // then says "granted" (seen 2026-11-12); with "midi-sysex" too it works. A person answering the prompt grants it.
  if (grant) await context.grantPermissions(['midi', 'midi-sysex'], { origin: new URL(BASE).origin });
  await context.addInitScript(({ key, text }) => {
    try {
      if (text && !localStorage.getItem(key)) localStorage.setItem(key, text);
    } catch (e) {
      // no storage
    }
    delete window.showSaveFilePicker;
    window.showSaveFilePicker = undefined;
  }, { key: INI_KEY, text: iniText(lines) });
  if (fake) await context.addInitScript(fakeMidiScript, fake);
  if (trace) await installRpcTrace(context, { keepStreams: [102] });
  const page = await context.newPage();
  const errors = [];
  const log = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => log.push(m.text()));
  const t = {
    page, errors, log, context,
    async load() {
      await page.goto(BASE, { waitUntil: 'commit' });
      await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
      await page.waitForTimeout(1500);
      if (score) {
        await page.locator('#file').setInputFiles(score);
        await page.waitForFunction((n) => document.querySelector('#status').textContent === n, basename(score), { timeout: 60_000 });
        await page.waitForTimeout(3000);
      }
    },
    shot: (shot) => page.screenshot({ path: join(outDir, `${name}-${shot}.png`), scale: 'css' }),
    async click([x, y], wait = 600) {
      await page.mouse.click(x, y);
      await page.waitForTimeout(wait);
    },
    async keys(list, wait = 300) {
      for (const k of list) {
        if (k.startsWith('type:')) await page.keyboard.type(k.slice(5), { delay: 60 });
        else await page.keyboard.press(k);
        await page.waitForTimeout(wait);
      }
    },
    // A key pressed and released on the fake keyboard: note on, then note off
    async play(pitch, velocity = 80, held = 150, id = KEYBOARD[0]) {
      const on = await page.evaluate(([i, p, v]) => window.__fakeMidi.send(i, [0x90, p, v]), [id, pitch, velocity]);
      await page.waitForTimeout(held);
      await page.evaluate(([i, p]) => window.__fakeMidi.send(i, [0x80, p, 0]), [id, pitch]);
      await page.waitForTimeout(350);
      return on;
    },
    async openPreferences(pagePos) {
      await this.click(POS.edit, 800);
      await this.click(POS.preferences, 3000);
      await this.click(pagePos, 1500);
    },
    async save(file) {
      const dl = page.waitForEvent('download', { timeout: 20_000 }).catch(() => null);
      await page.keyboard.press('Control+s');
      const d = await dl;
      if (!d) return null;
      const path = join(outDir, file);
      copyFileSync(await d.path(), path);
      return path;
    },
    keptIni: () => page.evaluate((key) => localStorage.getItem(key) ?? '', INI_KEY),
    fake: (expr) => page.evaluate((e) => eval(`window.__fakeMidi.${e}`), expr),
    midiLog: () => log.filter((l) => /MIDI|midi/.test(l)),
    close: () => context.close(),
  };
  await t.load();
  return t;
}

const realPitches = (name) => {
  const file = realDir && join(realDir, name, 'real-wizard.mscz');
  return file && existsSync(file) ? notesOf(file).map((n) => n.pitch) : PITCHES[name];
};
const finish = async (t, name) => {
  writeFileSync(join(outDir, `${name}-console.log`), t.log.join('\n'));
  check(`${name}: no error in the page`, !t.errors.length, t.errors.join(' | '));
  await t.close();
};

if (EXPLORE) {
  const t = await open('explore');
  await t.openPreferences(POS.audioMidiPage);
  await t.shot('audiomidi');
  await t.click(POS.inputBox, 1200);
  await t.shot('inbox');
  await t.keys(['Escape']);
  await t.click(POS.outputBox, 1200);
  await t.shot('outbox');
  await t.keys(['Escape']);
  await t.click(POS.noteInputPage, 1500);
  await t.page.mouse.move(900, 600);
  await t.page.mouse.wheel(0, 200);
  await t.page.waitForTimeout(800);
  await t.shot('midisection');
  console.log(t.midiLog().join('\n'));
  await finish(t, 'explore');
  await browser.close();
  process.exit(0);
}

for (const name of cases) {
  console.log(`--- ${name}`);
  if (name === 'realapi') {
    const t = await open(name, { fake: null, grant: true });
    const midiLog = t.midiLog();
    check('realapi: Chrome\'s Web MIDI gives the page access (the permission given)', midiLog.some((l) => l.includes('MIDI access granted')), midiLog.join(' / '));
    const inputs = await t.page.evaluate(async () => {
      const a = await navigator.requestMIDIAccess();
      return { inputs: [...a.inputs.values()].map((p) => p.name), outputs: [...a.outputs.values()].map((p) => p.name) };
    });
    writeFileSync(join(outDir, 'realapi-devices.json'), JSON.stringify(inputs, null, 1));
    check('realapi: no MIDI input on this computer, so the app has none (as WinMM lists none for the real app)',
      inputs.inputs.length === 0 && midiLog.some((l) => l.includes('MIDI inputs: none')), JSON.stringify(inputs));
    await t.openPreferences(POS.audioMidiPage);
    await t.shot('audiomidi');
    await t.click(POS.inputBox, 1200);
    await t.shot('inbox');
    await t.keys(['Escape']);
    await t.click(POS.cancel, 1500);
    await finish(t, name);
  } else if (name === 'page') {
    const t = await open(name);
    check('page: the keyboard is connected at start (the first device, as on the desktop)',
      (await t.fake('listened()')).join() === KEYBOARD[0], t.midiLog().join(' / '));
    await t.openPreferences(POS.audioMidiPage);
    await t.shot('audiomidi');
    await t.click(POS.inputBox, 1200);
    await t.shot('inbox');
    await t.keys(['Escape']);
    await t.page.evaluate(() => window.__fakeMidi.add('kbd-2', 'Second Keyboard'));
    await t.page.waitForTimeout(1200);
    await t.click(POS.inputBox, 1200);
    await t.shot('inbox-two');
    await t.keys(['Escape']);
    await t.click(POS.outputBox, 1200);
    await t.shot('outbox');
    await t.keys(['Escape']);
    await t.click(POS.noteInputPage, 1500);
    await t.page.mouse.move(900, 600);
    await t.page.mouse.wheel(0, 200);
    await t.page.waitForTimeout(800);
    await t.shot('midisection');
    await t.click(POS.cancel, 1500);
    check('page: a second keyboard plugged in is listed and the first stays connected', (await t.fake('listened()')).join() === KEYBOARD[0]
      && t.midiLog().some((l) => l.includes('MIDI inputs: Test Keyboard, Second Keyboard')), t.midiLog().join(' / '));
    await finish(t, name);
  } else if (name === 'notes' || name === 'notesup' || name === 'velocity') {
    const pitches = realPitches(name === 'velocity' ? 'notes' : name);
    const t = await open(name, { lines: LINES[name] });
    await t.click(POS.rest, 300);
    await t.keys(['n', 'type:5']);
    const velocities = [100, 64, 90, 40];
    for (let i = 0; i < pitches.length; i++) await t.play(pitches[i], velocities[i]);
    await t.keys(['Escape']);
    await t.page.waitForTimeout(500);
    await t.shot('notes');
    const saved = await t.save(`${name}.mscz`);
    const notes = saved ? notesOf(saved) : [];
    writeFileSync(join(outDir, `${name}-notes.json`), JSON.stringify(notes));
    check(`${name}: the MIDI notes are in the score, with the pitches sent (${pitches.join(' ')})`,
      JSON.stringify(notes.slice(0, pitches.length).map((n) => n.pitch)) === JSON.stringify(pitches), JSON.stringify(notes));
    // With "Play MIDI notes with velocity and duration…" on (the default), the note plays with the key's velocity
    // while it is held, and NotationMidiInput::releasePlayingNotes sets it back to 0 when the key is released (the tag):
    // the saved score has none, as with the option off
    check(`${name}: no velocity is kept in the score (as a typed note)`, notes.every((n) => n.velocity === null), JSON.stringify(notes));
    const real = realDir && join(realDir, name === 'velocity' ? 'notes' : name, 'real-wizard.mscz');
    if (real && existsSync(real) && saved) {
      const differ = compareScores(real, saved);
      check(`${name}: the saved score is the real app's with the same pitches typed (file by file, without the thumbnail)`,
        !differ.length, differ.join(' || '));
    }
    await finish(t, name);
  } else if (name === 'start') {
    for (const variant of ['start', 'start-off']) {
      const t = await open(variant, { lines: LINES[variant] });
      await t.click(POS.rest, 300);
      await t.play(72);
      await t.keys(['Escape']);
      await t.page.waitForTimeout(500);
      const saved = await t.save(`${variant}.mscz`);
      const notes = saved ? notesOf(saved) : [];
      if (variant === 'start') {
        check('start: a MIDI key on a selected rest begins note input and enters the note', notes.length === 1 && notes[0].pitch === 72, JSON.stringify(notes));
      } else {
        check('start: with "When pressing a key, begin note input…" off, the score doesn\'t change', notes.length === 0, JSON.stringify(notes));
      }
      await finish(t, variant);
    }
  } else if (name === 'disabled') {
    const t = await open(name, { lines: LINES[name] });
    await t.click(POS.rest, 300);
    await t.keys(['n', 'type:5']);
    await t.play(72);
    await t.play(74);
    await t.keys(['Escape']);
    const saved = await t.save(`${name}.mscz`);
    const notes = saved ? notesOf(saved) : [];
    check('disabled: with "Enable MIDI input" off, MIDI notes change nothing', notes.length === 0, JSON.stringify(notes));
    await finish(t, name);
  } else if (name === 'prompt') {
    const t = await open(name, { fake: { permission: 'prompt', keyboards: [KEYBOARD] } });
    check('prompt: without the permission, the page doesn\'t ask at start', (await t.fake('asked')) === 0
      && t.midiLog().some((l) => l.includes('MIDI permission: prompt')), t.midiLog().join(' / '));
    await t.click(POS.rest, 300);
    const heard = await t.play(72);
    check('prompt: no keyboard is listened to before it', !heard);
    await t.keys(['Escape']);
    await t.openPreferences(POS.audioMidiPage);
    await t.page.waitForTimeout(1000);
    await t.shot('audiomidi');
    check('prompt: Preferences > Audio & MIDI asks the browser once, without sysex', (await t.fake('asked')) === 1
      && JSON.stringify(await t.fake('options')) === '{"sysex":false}');
    check('prompt: then the keyboard is connected, as at start on the desktop', (await t.fake('listened()')).join() === KEYBOARD[0], t.midiLog().join(' / '));
    await t.click(POS.cancel, 1500);
    await t.click(POS.rest, 300);
    await t.keys(['n', 'type:5']);
    await t.play(72);
    await t.keys(['Escape']);
    const saved = await t.save(`${name}.mscz`);
    const notes = saved ? notesOf(saved) : [];
    check('prompt: and its notes are entered', notes.length === 1 && notes[0].pitch === 72, JSON.stringify(notes));
    await finish(t, name);
  } else if (name === 'nodevice') {
    const t = await open(name);
    await t.openPreferences(POS.audioMidiPage);
    await t.click(POS.inputBox, 1200);
    // "No device", the first row of the opened list, which opens with the chosen row (Test Keyboard) on the box: one
    // row (30 px) above it (page-inbox-two.png: No device 427, Test Keyboard 457, Second Keyboard 487)
    const row = pos('NODEVICE_ROW', `${POS.inputBox[0]},${POS.inputBox[1] - 22}`);
    await t.click(row, 1200);
    await t.shot('chosen');
    await t.click(POS.ok, 2500);
    const ini = await t.keptIni();
    writeFileSync(join(outDir, 'nodevice-ini.txt'), ini);
    check('nodevice: "No device" chosen and OK writes the real app\'s key ([io] inputDeviceId=-1)', /\[io\][^[]*inputDeviceId=-1/.test(ini), ini.replace(/\n/g, ' '));
    check('nodevice: the keyboard is no longer listened to', (await t.fake('listened()')).length === 0);
    await t.click(POS.rest, 300);
    await t.keys(['n', 'type:5']);
    await t.play(72);
    await t.keys(['Escape']);
    let saved = await t.save(`${name}.mscz`);
    check('nodevice: its notes are ignored', saved && notesOf(saved).length === 0);
    await t.load();
    check('nodevice: after a reload, still no device', (await t.fake('listened()')).length === 0, t.midiLog().slice(-4).join(' / '));
    await finish(t, name);
  } else if (name === 'preview') {
    for (const variant of ['preview', 'preview-off']) {
      const t = await open(variant, { lines: LINES[variant], trace: true });
      // the first click starts the audio engine (item 1e); then nothing selected
      await t.click(POS.rest, 300);
      await t.page.waitForTimeout(8000);
      await t.keys(['Escape']);
      await t.page.evaluate(() => { window.__rpcTrace.length = 0; });
      await t.play(67, 100, 400);
      await t.page.waitForTimeout(800);
      const rpc = await t.page.evaluate(() => window.__rpcTrace);
      const sent = rpc.filter((e) => e.stream === 102 && e.raw && e.dir === 'app->engine').map((e) => decodeOffStream(e.raw));
      const pitches = sent.flatMap((m) => m.notes.map((n) => pitchLevelToMidi(n.pitchLevel)));
      writeFileSync(join(outDir, `${variant}-sent.json`), JSON.stringify(sent.map(({ payload, ...m }) => m)));
      if (variant === 'preview') {
        check('preview: with nothing selected, a MIDI note is played (the G sent to the audio engine)', pitches.includes(67), JSON.stringify(pitches));
      } else {
        check('preview: with "Play MIDI input" off, nothing is sent', pitches.length === 0, JSON.stringify(pitches));
      }
      await finish(t, variant);
    }
  } else if (name === 'unplug') {
    const t = await open(name);
    await t.page.evaluate(() => window.__fakeMidi.remove('kbd-1'));
    await t.page.waitForTimeout(800);
    const gone = t.midiLog().some((l) => l.includes('MIDI inputs: none'));
    await t.page.evaluate(() => window.__fakeMidi.add('kbd-1', 'Test Keyboard'));
    await t.page.waitForTimeout(800);
    check('unplug: unplugged, the list is empty; plugged in again, it is listed again', gone && t.midiLog().filter((l) => l.includes('MIDI inputs: Test Keyboard')).length >= 2, t.midiLog().join(' / '));
    // As on the desktop: once the port fell back to "No device", a keyboard plugged in later isn't connected by itself
    // (MidiInputOutputController::checkConnection keeps "No device", which is always in the list)
    const listened = await t.fake('listened()');
    writeFileSync(join(outDir, 'unplug-listened.json'), JSON.stringify(listened));
    check('unplug: as on the desktop, the port stays on "No device" until the keyboard is chosen again', listened.length === 0, JSON.stringify(listened));
    await finish(t, name);
  }
}

await browser.close();
writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
