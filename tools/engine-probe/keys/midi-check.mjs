// Items 2e4a and 2e4b of docs/PARIDADE.md: MIDI input and output on the web (Web MIDI), against the real app.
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
// MIDI output (item 2e4b; a fake synthesizer, window.__fakeMidi.addOutput, keeps what is sent to it, with the time):
//   outbox      a synthesizer and the "Microsoft GS Wavetable Synth": the box lists only the first (as WinMidiOutPort
//               leaves out MOD_SWSYNTH), "No device" by default (nothing opened); chosen and OK: the real app's key
//               ([io] outputDeviceId), opened, and opened again at start after a reload
//   outplay     mixer.mscz (Flute and Violoncello) played from the start with the output chosen: the notes sent, by
//               channel (the staff, FluidSynth's STAFF_TO_MIDIOUT_CHANNEL), against the real app's MIDI export of the
//               score (the pitches, in order, and the times from the first note); stopped: all notes off (CC 123),
//               the pedal up and the pitch bend at its centre on each channel (FluidSynth::doFlushSound)
//   outtempo    the same with tempo.mscz (one staff; the tempo halved in measure 3), for the times
//   outpreview  a note entered (N 5 C) and a key of the MIDI keyboard with nothing selected: both are sent too
//   outoff      "No device" chosen again: the key written (-1), the output closed, nothing sent
//   outunplug   the synthesizer unplugged while chosen: closed, nothing sent; plugged in again: opened again, since
//               it is still the one chosen (MidiInputOutputController::checkConnection)
// The real app's MIDI exports for outplay and outtempo: MuseScore4.exe -o mixer.mid tests/fixtures/playback/mixer.mscz
// (and tempo.mid), in the real app's folder (MIDI_EXPORT=<file> elsewhere).
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/midi-check.mjs <outDir> [<real app's folder (midi-real.ps1)> | - | explore] [case ...]
import { chromium } from '@playwright/test';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { installRpcTrace } from '../audio-taps.mjs';
import { decodeOffStream, pitchLevelToMidi } from '../decode-offstream.mjs';
import { readMidiNotes } from './midi-file.mjs';

const outDir = resolve(process.argv[2] ?? '.cache/midi/web');
const realArg = process.argv[3];
const EXPLORE = realArg === 'explore';
const realDir = realArg && realArg !== '-' && !EXPLORE ? resolve(realArg) : null;
const ALL = ['realapi', 'page', 'notes', 'notesup', 'velocity', 'start', 'disabled', 'prompt', 'nodevice', 'preview', 'unplug',
  'outbox', 'outplay', 'outtempo', 'outpreview', 'outoff', 'outunplug'];
const cases = process.argv.length > 4 ? process.argv.slice(4) : ALL;
mkdirSync(outDir, { recursive: true });
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const INI_KEY = 'kept-file:/home/web_user/.config/MuseScore/MuseScore4.ini';
const WIZARD = resolve('tests/fixtures/editor/real-wizard.mscz');
const MIXER = resolve('tests/fixtures/playback/mixer.mscz');
const TEMPO = resolve('tests/fixtures/playback/tempo.mscz');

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
  outbox: [],
  outplay: ['[io]', 'outputDeviceId=synth-1'],
  outpreview: ['[io]', 'outputDeviceId=synth-1'],
  outoff: ['[io]', 'outputDeviceId=synth-1'],
  outunplug: ['[io]', 'outputDeviceId=synth-1'],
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
function fakeMidiScript({ permission, keyboards, synths = [] }) {
  const inputs = new Map();
  const outputs = new Map();
  const sent = [];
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
    // MIDI outputs (item 2e4b): what is sent is kept, with the page's clock
    outputs,
    sent,
    makeOutput(id, name) {
      return {
        id, name, manufacturer: 'Test', type: 'output', state: 'connected', connection: 'closed',
        send(data, timestamp) { sent.push({ id, t: performance.now(), timestamp: timestamp ?? null, data: Array.from(data) }); },
        open() { this.connection = 'open'; return Promise.resolve(this); },
        close() { this.connection = 'closed'; return Promise.resolve(this); },
      };
    },
    addOutput(id, name) {
      const port = fake.makeOutput(id, name);
      outputs.set(id, port);
      if (fake.access && fake.access.onstatechange) fake.access.onstatechange({ port });
    },
    removeOutput(id) {
      const port = outputs.get(id);
      if (!port) return;
      port.state = 'disconnected';
      outputs.delete(id);
      if (fake.access && fake.access.onstatechange) fake.access.onstatechange({ port });
    },
    opened: () => [...outputs.values()].filter((p) => p.connection === 'open').map((p) => p.id),
  };
  for (const [id, name] of keyboards) inputs.set(id, fake.makeInput(id, name));
  for (const [id, name] of synths) outputs.set(id, fake.makeOutput(id, name));
  window.__fakeMidi = fake;
  navigator.requestMIDIAccess = (options) => {
    fake.asked++;
    fake.options = options;
    fake.permission = 'granted';
    if (!fake.access) fake.access = { inputs, outputs, sysexEnabled: false, onstatechange: null };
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

// MIDI output (item 2e4b): the fake synthesizers, and what they were sent
const SYNTH = ['synth-1', 'Test Synth'];
const GS = ['gs-1', 'Microsoft GS Wavetable Synth'];
const outFake = (synths = [SYNTH, GS]) => ({ permission: 'granted', keyboards: [KEYBOARD], synths });
const sentOf = (t) => t.page.evaluate(() => window.__fakeMidi.sent.slice());
const clearSent = (t) => t.page.evaluate(() => { window.__fakeMidi.sent.length = 0; });
const noteOns = (sent) => sent.filter((m) => (m.data[0] & 0xF0) === 0x90 && m.data[2] > 0)
  .map((m) => ({ t: m.t, ch: m.data[0] & 0x0F, pitch: m.data[1], velocity: m.data[2] }));
const hasMessage = (sent, bytes) => sent.some((m) => m.data.length === bytes.length && m.data.every((b, i) => b === bytes[i]));
const waitLog = async (t, re, timeout = 90_000) => {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (t.log.some((l) => re.test(l))) return true;
    await t.page.waitForTimeout(250);
  }
  return false;
};
// The first press starts the audio engine (item 1e); the engine sends nothing before it runs
async function startAudio(t, at = POS.rest) {
  await t.click(at, 300);
  const ready = await waitLog(t, /engine has the sound font/);
  await t.page.waitForTimeout(2000);
  await t.keys(['Escape', 'Escape']);
  return ready;
}
// The rows of the MIDI output box opened: the chosen row is on the box, the others 30 px apart
const outRow = (offset) => [POS.outputBox[0], POS.outputBox[1] + offset];

async function outputCase(name) {
  if (name === 'outbox') {
    const t = await open(name, { fake: outFake() });
    check('outbox: the browser\'s outputs are listed without the system\'s software synthesizer (as WinMidiOutPort leaves out MOD_SWSYNTH)',
      t.midiLog().some((l) => /MIDI outputs: Test Synth$/.test(l)) && !t.midiLog().some((l) => l.includes('Wavetable')), t.midiLog().join(' / '));
    check('outbox: "No device" by default, as the real app ([io] outputDeviceId=-1): no output opened',
      (await t.fake('opened()')).length === 0 && !t.midiLog().some((l) => l.includes('MIDI output connected')), JSON.stringify(await t.fake('opened()')));
    await t.openPreferences(POS.audioMidiPage);
    await t.shot('audiomidi');
    await t.click(POS.outputBox, 1200);
    await t.shot('open');
    await t.click(pos('OUT_SYNTH_ROW', outRow(30).join(',')), 1200);
    await t.shot('chosen');
    check('outbox: chosen in the box, the output is opened at once (before OK: the box writes the setting at once, outputDeviceSelected in the tag)',
      (await t.fake('opened()')).join() === SYNTH[0], t.midiLog().slice(-3).join(' / '));
    await t.click(POS.ok, 2500);
    const ini = await t.keptIni();
    writeFileSync(join(outDir, 'outbox-ini.txt'), ini);
    check('outbox: OK keeps the real app\'s key ([io] outputDeviceId=<the output>)', /\[io\][^[]*outputDeviceId=synth-1/.test(ini), ini.replace(/\n/g, ' '));
    await t.load();
    check('outbox: after a reload, the output is opened again at start', (await t.fake('opened()')).join() === SYNTH[0], t.midiLog().slice(-4).join(' / '));
    await finish(t, name);
  } else if (name === 'outplay' || name === 'outtempo') {
    // outtempo: tempo.mscz (one staff, the tempo halved in measure 3), for the times
    const play = name === 'outplay' ? { score: MIXER, channels: [0, 1], ms: 6000 } : { score: TEMPO, channels: [0], ms: 9000 };
    const exportFile = process.env.MIDI_EXPORT ?? (realDir && join(realDir, basename(play.score).replace('.mscz', '.mid')));
    const t = await open(name, { lines: LINES.outplay, fake: outFake(), score: play.score });
    check(`${name}: the chosen output is opened at start`, (await t.fake('opened()')).join() === SYNTH[0], t.midiLog().join(' / '));
    check(`${name}: the audio engine started`, await startAudio(t, pos('SCORE_CLICK', '800,900')));
    await clearSent(t);
    await t.page.keyboard.press('Space');
    await t.page.waitForTimeout(Number(process.env.PLAY_MS ?? play.ms));
    await t.page.keyboard.press('Space');
    await t.page.waitForTimeout(1500);
    const sent = await sentOf(t);
    writeFileSync(join(outDir, `${name}-sent.json`), JSON.stringify(sent));
    const ons = noteOns(sent);
    const channels = [...new Set(ons.map((n) => n.ch))].sort();
    check(`${name}: the notes are sent while playing, on one channel per staff (channel = staff + 1: FluidSynth's STAFF_TO_MIDIOUT_CHANNEL)`,
      ons.length >= 8 && JSON.stringify(channels) === JSON.stringify(play.channels), `${ons.length} notes, channels ${channels.join(',')}`);
    // each note on has its note off (a note on with velocity 0 or a note off)
    const offs = sent.filter((m) => (m.data[0] & 0xF0) === 0x80 || ((m.data[0] & 0xF0) === 0x90 && m.data[2] === 0));
    // a note still sounding when playback stops gets no note off: the all notes off (CC 123) of the stop ends it, as on
    // the desktop (FluidSynth::doFlushSound); so at most one note per channel is left to it
    const sounding = new Map();
    for (const m of sent) {
      const ch = m.data[0] & 0x0F;
      const key = `${ch}:${m.data[1]}`;
      if ((m.data[0] & 0xF0) === 0x90 && m.data[2] > 0) sounding.set(key, (sounding.get(key) ?? 0) + 1);
      else if ((m.data[0] & 0xF0) === 0x80 || (m.data[0] & 0xF0) === 0x90) sounding.set(key, (sounding.get(key) ?? 0) - 1);
      else if ((m.data[0] & 0xF0) === 0xB0 && m.data[1] === 123) for (const k of sounding.keys()) if (k.startsWith(`${ch}:`)) sounding.set(k, 0);
    }
    const hanging = [...sounding.entries()].filter(([, v]) => v > 0);
    check(`${name}: every note sent is ended, by its note off or by the all notes off of the stop`,
      !hanging.length && ons.length - offs.length <= play.channels.length,
      `${ons.length} on, ${offs.length} off, left sounding: ${JSON.stringify(hanging)}`);
    // stopped: FluidSynth::doFlushSound on each synthesizer (one per instrument), for its channel
    const flush = play.channels.every((ch) => hasMessage(sent, [0xB0 | ch, 123, 0]) && hasMessage(sent, [0xB0 | ch, 64, 0]) && hasMessage(sent, [0xE0 | ch, 0, 0x40]));
    check(`${name}: stopped, all notes off (CC 123), the pedal up (CC 64) and the pitch bend at its centre on each channel`, flush,
      sent.filter((m) => (m.data[0] & 0xF0) !== 0x90 && (m.data[0] & 0xF0) !== 0x80).slice(-8).map((m) => m.data.join(' ')).join(' / '));
    if (exportFile && existsSync(exportFile)) {
      const real = readMidiNotes(readFileSync(exportFile));
      const t0web = Math.min(...ons.map((n) => n.t));
      const t0real = Math.min(...real.tracks.map((tr) => tr[0].ms));
      const report = [];
      let samePitches = real.tracks.length >= play.channels.length;
      let maxDiff = 0;
      const diffs = [];
      for (const ch of play.channels) {
        const web = ons.filter((n) => n.ch === ch);
        const exp = (real.tracks[ch] ?? []).slice(0, web.length);
        const pitchesWeb = web.map((n) => n.pitch);
        const pitchesReal = exp.map((n) => n.pitch);
        if (JSON.stringify(pitchesWeb) !== JSON.stringify(pitchesReal) || web.length < 3) samePitches = false;
        web.forEach((n, i) => {
          if (!exp[i]) return;
          const d = (n.t - t0web) - (exp[i].ms - t0real);
          diffs.push(Math.round(d));
          maxDiff = Math.max(maxDiff, Math.abs(d));
        });
        report.push(`ch${ch + 1}: web ${pitchesWeb.join(' ')} | real ${pitchesReal.join(' ')}`);
      }
      writeFileSync(join(outDir, `${name}-compare.txt`), `${report.join('\n')}\ntime differences (ms): ${diffs.join(' ')}\nmax ${maxDiff.toFixed(1)} ms\n`);
      check(`${name}: the pitches sent on each channel are the real app's MIDI export of the score, in order`, samePitches, report.join(' || '));
      check(`${name}: and at the same times from the first note, within 60 ms`, maxDiff <= Number(process.env.MAX_DIFF_MS ?? 60), `max ${maxDiff.toFixed(1)} ms`);
    } else {
      check(`${name}: the real app's MIDI export to compare with (MuseScore4.exe -o <score>.mid <score>.mscz)`, false, String(exportFile));
    }
    await finish(t, name);
  } else if (name === 'outpreview') {
    const t = await open(name, { lines: LINES[name], fake: outFake() });
    check('outpreview: the audio engine started', await startAudio(t));
    await clearSent(t);
    await t.click(POS.rest, 300);
    await t.keys(['n', 'type:5', 'type:c']);
    await t.page.waitForTimeout(1200);
    let ons = noteOns(await sentOf(t));
    check('outpreview: a note entered (N 5 C) is sent as it is heard (the C5 on the Flute\'s channel)', ons.some((n) => n.pitch === 72 && n.ch === 0), JSON.stringify(ons));
    await t.keys(['Escape', 'Escape', 'Escape']);
    await clearSent(t);
    await t.play(67, 100, 400);
    await t.page.waitForTimeout(800);
    ons = noteOns(await sentOf(t));
    check('outpreview: a key of the MIDI keyboard, played with nothing selected, is sent too', ons.some((n) => n.pitch === 67), JSON.stringify(ons));
    await finish(t, name);
  } else if (name === 'outoff') {
    const t = await open(name, { lines: LINES[name], fake: outFake() });
    check('outoff: the chosen output is opened at start', (await t.fake('opened()')).join() === SYNTH[0]);
    await t.openPreferences(POS.audioMidiPage);
    await t.click(POS.outputBox, 1200);
    await t.shot('open');
    await t.click(pos('OUT_NONE_ROW', outRow(-22).join(',')), 1200);
    await t.click(POS.ok, 2500);
    const ini = await t.keptIni();
    writeFileSync(join(outDir, 'outoff-ini.txt'), ini);
    check('outoff: "No device" chosen and OK writes the real app\'s key ([io] outputDeviceId=-1)', /\[io\][^[]*outputDeviceId=-1/.test(ini), ini.replace(/\n/g, ' '));
    check('outoff: the output is closed', (await t.fake('opened()')).length === 0 && t.midiLog().some((l) => l.includes('MIDI output disconnected')), t.midiLog().slice(-3).join(' / '));
    await startAudio(t);
    await clearSent(t);
    await t.click(POS.rest, 300);
    await t.keys(['n', 'type:5', 'type:c', 'Escape']);
    await t.page.waitForTimeout(1200);
    const sent = await sentOf(t);
    check('outoff: then nothing is sent', sent.length === 0, `${sent.length} messages`);
    await finish(t, name);
  } else if (name === 'outunplug') {
    const t = await open(name, { lines: LINES[name], fake: outFake([SYNTH]) });
    await startAudio(t);
    await t.page.evaluate(() => window.__fakeMidi.removeOutput('synth-1'));
    await t.page.waitForTimeout(800);
    check('outunplug: unplugged, the list is empty and the output closed', t.midiLog().some((l) => l.includes('MIDI outputs: none'))
      && t.midiLog().some((l) => l.includes('MIDI output disconnected')), t.midiLog().slice(-4).join(' / '));
    await clearSent(t);
    await t.click(POS.rest, 300);
    await t.keys(['n', 'type:5', 'type:c', 'Escape']);
    await t.page.waitForTimeout(1200);
    let sent = await sentOf(t);
    check('outunplug: nothing is sent to it then', sent.length === 0, `${sent.length} messages`);
    await t.page.evaluate(() => window.__fakeMidi.addOutput('synth-1', 'Test Synth'));
    await t.page.waitForTimeout(800);
    check('outunplug: plugged in again, it is opened again, since it is still the chosen one (as the real app\'s checkConnection)',
      (await t.fake('opened()')).join() === SYNTH[0], t.midiLog().slice(-3).join(' / '));
    await clearSent(t);
    await t.keys(['Escape', 'Escape']);
    await t.play(67, 100, 400);
    await t.page.waitForTimeout(800);
    const ons = noteOns(await sentOf(t));
    check('outunplug: and the notes go to it again', ons.some((n) => n.pitch === 67), JSON.stringify(ons));
    await finish(t, name);
  }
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
    // WinMM lists one output here, the "Microsoft GS Wavetable Synth", which the real app leaves out; Chrome's own
    // backend leaves it out too, and webmidi.js would
    check('realapi: no MIDI output either but the system\'s software synthesizer, so the app has none (as the real app)',
      inputs.outputs.every((n) => /^Microsoft GS Wavetable/i.test(n)) && midiLog.some((l) => l.includes('MIDI outputs: none')), JSON.stringify(inputs));
    await t.openPreferences(POS.audioMidiPage);
    await t.shot('audiomidi');
    await t.click(POS.inputBox, 1200);
    await t.shot('inbox');
    await t.keys(['Escape']);
    await t.click(POS.outputBox, 1200);
    await t.shot('outbox');
    await t.keys(['Escape']);
    await t.click(POS.cancel, 1500);
    await finish(t, name);
  } else if (name.startsWith('out')) {
    await outputCase(name);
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
