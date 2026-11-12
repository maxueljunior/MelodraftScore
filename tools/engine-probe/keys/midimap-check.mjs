// Item 2e4c of docs/PARIDADE.md: Preferences > MIDI mappings on the web, against the real app.
//
// The page, its model and the module that runs a mapped key's action are the tag's (src/framework/midiremote), on
// in the web build since this item; the mappings file is read and written in Emscripten's file system and kept by
// the page in localStorage (kept-file:/files/data/midi_mappings.xml). The keyboard is the fake one of midi-check.mjs
// (this computer has no MIDI input, so the real app never gets a MIDI key here): the real app is compared through
// what it writes (midimap-real.ps1 starts it with a given midi_mappings.xml and keeps what it left), its screenshots,
// and the same actions run by their keys (case "effect").
//
// Cases (one fresh browser profile each; a mappings file put in storage before the app starts where said):
//   page      the page: "MIDI remote control" and the list of actions, all Inactive; the list scrolled to its end;
//             Cancel keeps nothing
//   ok        OK with no mapping: the file the real app writes (midimap-real.ps1 "ok"), byte for byte
//   assign    Play selected, "Assign MIDI mapping…": the dialog waits; the key C4 pressed on the keyboard shows
//             "Test Keyboard > Note C4"; Add; Toggle 'Loop playback' assigned CC 64 the same way; OK: the file the real
//             app writes when it starts with those two mappings and OK is pressed (midimap-real.ps1 "mapped")
//   persist   [mapped] after a reload, the page shows the two mappings; the key C4 starts playback and CC 64 toggles
//             the loop, and neither enters a note
//   clear     [mapped] Play selected, Clear, OK: the real app's file of "clear"
//   clearall  [mapped] Clear all, OK: the real app's file of "clearall"
//   uncheck   "MIDI remote control" unchecked, OK: [io] midi\useRemoteControl=false, as the real app ("uncheck")
//   reset     [mapped] Reset preferences, the question answered Reset: the file removed (and no longer kept), as the real app ("reset")
//   effect    [effect mappings] real-wizard.mscz: the Flute's first rest, then mapped MIDI keys for note-input,
//             pad-note-8, pad-dot, tie, rest and undo, and unmapped keys for the notes; Esc, Ctrl+S: the real app's
//             score of "effect" (the same actions by their keys and buttons), file by file
//   advance   Note input > MIDI devices > Real-time input modes: "Advance to next note on key release" is checked, as
//             in the real app (the stub of the module said false before this item)
// The real app's folder can be tests/fixtures/midi/mappings (its files of ok, mapped, clear, clearall and effect, kept
// from the run of 2026-11-12).
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/midimap-check.mjs <outDir> [<real app's folder (midimap-real.ps1)> | - | explore] [case ...]
import { chromium } from '@playwright/test';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';

const outDir = resolve(process.argv[2] ?? '.cache/midimap/web');
const realArg = process.argv[3];
const EXPLORE = realArg === 'explore';
const realDir = realArg && realArg !== '-' && !EXPLORE ? resolve(realArg) : null;
const ALL = ['page', 'ok', 'assign', 'persist', 'clear', 'clearall', 'uncheck', 'reset', 'effect', 'advance'];
const cases = process.argv.length > 4 ? process.argv.slice(4) : ALL;
mkdirSync(outDir, { recursive: true });
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const INI_KEY = 'kept-file:/home/web_user/.config/MuseScore/MuseScore4.ini';
const MAP_KEY = 'kept-file:/files/data/midi_mappings.xml';
const WIZARD = resolve('tests/fixtures/editor/real-wizard.mscz');
const MAPPED = resolve('tests/fixtures/midi/mappings/mapped.xml');

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const pos = (name, value) => (process.env[name] ?? value).split(',').map(Number);
// Places on the web, 1600×1000
const POS = {
  rest: [721, 375], // real-wizard.mscz: the Flute's first rest
  edit: [60, 55],
  preferences: [117, 509],
  noteInputPage: [440, 393],
  mappingsPage: pos('MAPPINGS_PAGE', '440,501'), // x 440, y 249 + 36 * 7
  remote: pos('REMOTE', '621,259'), // "MIDI remote control"
  row: (i) => [pos('ROW', '760,344')[0], pos('ROW', '760,344')[1] + i * Number(process.env.ROW_STEP ?? 34)], // 0 Rewind, 1 Loop, 2 Play
  assign: pos('ASSIGN', '908,743'),
  clear: pos('CLEAR', '1051,743'),
  clearAll: pos('CLEAR_ALL', '1159,743'),
  dialogAdd: pos('DIALOG_ADD', '878,624'), // the Assign dialog ("MIDI remote control", 530,433 to 1110,663): Add; Cancel 1022,624
  ok: [1009, 824],
  cancel: [1153, 824],
  reset: [450, 824],
  realtime: pos('REALTIME', '626,348'), // Note input, after one turn of the wheel: "Real-time input modes"
};

const ACTIONS = ['rewind', 'loop', 'play', 'stop', 'note-input', 'pad-note-1', 'pad-note-2', 'pad-note-4', 'pad-note-8',
  'pad-note-16', 'pad-note-32', 'pad-note-64', 'action://notation/undo', 'rest', 'pad-rest', 'tie', 'pad-dot', 'pad-dot2',
  'realtime-advance'];
// The file as MidiRemote::writeMidiMappings writes it (XmlStreamWriter: the closing </Event> and </MidiMapping> one
// level too deep), with { action: [type, value] } mapped (type 1 a note, 2 a controller)
function mappingsXml(map) {
  let s = '<?xml version="1.0" encoding="UTF-8"?>\n<MidiMapping>\n';
  for (const a of ACTIONS) {
    const [type, value] = map[a] ?? [0, -1];
    s += `  <Event>\n    <key>${a}</key>\n    <EventType>${type}</EventType>\n    <EventValue>${value}</EventValue>\n    </Event>\n`;
  }
  return `${s}  </MidiMapping>\n`;
}
// The keys the case "effect" maps: notes 21 to 24 and controllers 20 and 21, below and beside the notes played
const EFFECT_MAP = {
  'note-input': [1, 21], 'pad-note-8': [1, 22], 'pad-dot': [2, 20], tie: [1, 23], rest: [1, 24], 'action://notation/undo': [2, 21],
};
// The real app's file of a case, or what it should be
const realFile = (name) => {
  const file = realDir && join(realDir, name, 'midi_mappings.after.xml');
  return file && existsSync(file) ? readFileSync(file, 'utf8') : null;
};

const browser = await chromium.launch({
  channel: 'chrome',
  headless: process.env.HEADED !== '1',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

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
function notesOf(path) {
  const mscx = loadScore(path)['score.mscx'];
  const staff = mscx.match(/<Staff id="1">[\s\S]*?<\/Staff>/)?.[0] ?? '';
  return [...staff.matchAll(/<Note>([\s\S]*?)<\/Note>/g)].map((m) => Number(m[1].match(/<pitch>(\d+)<\/pitch>/)?.[1]));
}

// The fake MIDI keyboard of midi-check.mjs: navigator.requestMIDIAccess and the "midi" permission
function fakeMidiScript({ permission, keyboards }) {
  const inputs = new Map();
  const outputs = new Map();
  const fake = {
    permission,
    access: null,
    makeInput(id, name) {
      return {
        id, name, manufacturer: 'Test', type: 'input', state: 'connected', connection: 'closed', onmidimessage: null,
        open() { this.connection = 'open'; return Promise.resolve(this); },
        close() { this.connection = 'closed'; return Promise.resolve(this); },
      };
    },
    send(id, bytes) {
      const port = inputs.get(id);
      if (!port || !port.onmidimessage) return false;
      port.onmidimessage({ data: new Uint8Array(bytes), timeStamp: performance.now() });
      return true;
    },
  };
  for (const [id, name] of keyboards) inputs.set(id, fake.makeInput(id, name));
  window.__fakeMidi = fake;
  navigator.requestMIDIAccess = () => {
    fake.permission = 'granted';
    if (!fake.access) fake.access = { inputs, outputs, sysexEnabled: false, onstatechange: null };
    return Promise.resolve(fake.access);
  };
  const query = navigator.permissions.query.bind(navigator.permissions);
  navigator.permissions.query = (d) => (d && d.name === 'midi' ? Promise.resolve({ state: fake.permission }) : query(d));
}
const KEYBOARD = ['kbd-1', 'Test Keyboard'];

async function open(name, { lines = [], mappings = null, score = WIZARD } = {}) {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, locale: 'en-US', acceptDownloads: true });
  await context.addInitScript(({ iniKey, ini, mapKey, map }) => {
    try {
      if (ini && !localStorage.getItem(iniKey)) localStorage.setItem(iniKey, ini);
      if (map && !sessionStorage.getItem('mapped-once')) {
        localStorage.setItem(mapKey, map);
        sessionStorage.setItem('mapped-once', '1');
      }
    } catch (e) {
      // no storage
    }
    delete window.showSaveFilePicker;
    window.showSaveFilePicker = undefined;
  }, { iniKey: INI_KEY, ini: lines.length ? `${lines.join('\n')}\n` : '', mapKey: MAP_KEY, map: mappings });
  await context.addInitScript(fakeMidiScript, { permission: 'granted', keyboards: [KEYBOARD] });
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
    shotPath: (shot) => join(outDir, `${name}-${shot}.png`),
    shot(shot) { return page.screenshot({ path: this.shotPath(shot), scale: 'css' }); },
    async click([x, y], wait = 600) {
      await page.mouse.click(x, y);
      await page.waitForTimeout(wait);
    },
    async keys(list, wait = 300) {
      for (const k of list) {
        await page.keyboard.press(k);
        await page.waitForTimeout(wait);
      }
    },
    send: (bytes) => page.evaluate(([i, b]) => window.__fakeMidi.send(i, b), [KEYBOARD[0], bytes]),
    // A key pressed and released (note on, note off), or a controller moved and let go (value 127, then 0)
    async note(pitch, held = 150) {
      const on = await this.send([0x90, pitch, 80]);
      await page.waitForTimeout(held);
      await this.send([0x80, pitch, 0]);
      await page.waitForTimeout(400);
      return on;
    },
    async cc(index, held = 150) {
      const on = await this.send([0xB0, index, 127]);
      await page.waitForTimeout(held);
      await this.send([0xB0, index, 0]);
      await page.waitForTimeout(400);
      return on;
    },
    async openMappings() {
      await this.click(POS.edit, 800);
      await this.click(POS.preferences, 3000);
      await this.click(POS.mappingsPage, 1500);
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
    kept: (key) => page.evaluate((k) => localStorage.getItem(k), key),
    close: () => context.close(),
  };
  await t.load();
  return t;
}

const finish = async (t, name) => {
  writeFileSync(join(outDir, `${name}-console.log`), t.log.join('\n'));
  check(`${name}: no error in the page`, !t.errors.length, t.errors.join(' | '));
  await t.close();
};
const waitLog = async (t, re, timeout = 90_000) => {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (t.log.some((l) => re.test(l))) return true;
    await t.page.waitForTimeout(250);
  }
  return false;
};
// How many pixels differ between two screenshots in a box (decoded by the browser, as canvas-check.mjs does)
let decoder = null;
async function boxDiff(fileA, fileB, [x, y, w, h]) {
  if (!decoder) decoder = await (await browser.newContext()).newPage();
  return decoder.evaluate(async ({ a, b, box }) => {
    const read = async (b64) => {
      const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      const g = c.getContext('2d');
      g.drawImage(bmp, 0, 0);
      return g.getImageData(box[0], box[1], box[2], box[3]).data;
    };
    const pa = await read(a);
    const pb = await read(b);
    let n = 0;
    for (let k = 0; k < pa.length; k += 4) {
      if (Math.abs(pa[k] - pb[k]) + Math.abs(pa[k + 1] - pb[k + 1]) + Math.abs(pa[k + 2] - pb[k + 2]) > 30) n++;
    }
    return n;
  }, { a: readFileSync(fileA).toString('base64'), b: readFileSync(fileB).toString('base64'), box: [x, y, w, h] });
}
const sameText = (web, real, name, what) => {
  if (real === null) {
    check(`${name}: the real app's file to compare with (midimap-real.ps1 ${name})`, false, 'missing');
    return;
  }
  check(`${name}: ${what}`, web === real, web === real ? `${web.length} bytes` : `web ${JSON.stringify(web)?.slice(0, 200)} | real ${JSON.stringify(real).slice(0, 200)}`);
};

if (EXPLORE) {
  const t = await open('explore', { mappings: readFileSync(MAPPED, 'utf8') });
  await t.openMappings();
  await t.shot('page');
  await t.click(POS.row(2), 800);
  await t.shot('selected');
  await t.click(POS.assign, 1500);
  await t.shot('assign');
  await t.note(62);
  await t.shot('assign-d4');
  await finish(t, 'explore');
  await browser.close();
  process.exit(0);
}

for (const name of cases) {
  if (name === 'page') {
    const t = await open(name);
    await t.openMappings();
    await t.shot('page');
    await t.page.mouse.move(900, 560);
    await t.page.mouse.wheel(0, 1000);
    await t.page.waitForTimeout(1000);
    await t.shot('page-end');
    await t.click(POS.cancel, 1500);
    check('page: Cancel keeps no mappings file (the real app writes none either)', (await t.kept(MAP_KEY)) === null);
    await finish(t, name);
  } else if (name === 'ok') {
    const t = await open(name);
    await t.openMappings();
    await t.click(POS.ok, 2500);
    const web = await t.kept(MAP_KEY);
    writeFileSync(join(outDir, 'ok-midi_mappings.xml'), web ?? '');
    sameText(web, realFile('ok'), 'ok', 'OK with no mapping keeps the file the real app writes, byte for byte');
    check('ok: and it is the file MidiRemote::writeMidiMappings writes (all 19 actions, Inactive)', web === mappingsXml({}));
    await finish(t, name);
  } else if (name === 'assign') {
    const t = await open(name);
    await t.openMappings();
    await t.click(POS.row(2), 800);
    await t.click(POS.assign, 1500);
    await t.shot('waiting');
    const before = await t.kept(MAP_KEY);
    check('assign: the dialog is open and the keyboard is listened to', await t.note(60), 'the fake keyboard has a listener');
    await t.shot('c4');
    check('assign: the dialog shows the key (the field changed from "Waiting…")', await boxDiff(t.shotPath('waiting'), t.shotPath('c4'), pos('FIELD_BOX', '655,560,420,22')) > 50);
    await t.click(POS.dialogAdd, 1200);
    await t.shot('play-added');
    await t.click(POS.row(1), 800);
    await t.click(POS.assign, 1500);
    await t.cc(64);
    await t.shot('cc64');
    await t.click(POS.dialogAdd, 1200);
    await t.shot('both-added');
    check('assign: nothing is kept before OK', (await t.kept(MAP_KEY)) === before);
    await t.click(POS.ok, 2500);
    const web = await t.kept(MAP_KEY);
    writeFileSync(join(outDir, 'assign-midi_mappings.xml'), web ?? '');
    sameText(web, realFile('mapped'), 'assign', 'OK keeps the file the real app writes with Play on the key C4 and the loop on CC 64');
    check('assign: and it is the file MidiRemote::writeMidiMappings writes for those two', web === mappingsXml({ play: [1, 60], loop: [2, 64] }));
    // the next visit: the page reads the kept file at start
    await t.load();
    await t.openMappings();
    await t.shot('reloaded');
    await t.click(POS.cancel, 1500);
    await finish(t, name);
  } else if (name === 'persist') {
    const t = await open(name, { mappings: readFileSync(MAPPED, 'utf8') });
    await t.load(); // a second visit: the file was put in storage before the first
    await t.openMappings();
    await t.shot('page');
    await t.click(POS.cancel, 1500);
    // the audio engine starts with the first press (item 1e)
    await t.click(pos('SCORE_CLICK', '800,900'), 300);
    check('persist: the audio engine started', await waitLog(t, /engine has the sound font/));
    await t.page.waitForTimeout(2000);
    await t.keys(['Escape', 'Escape']);
    await t.shot('stopped');
    await t.note(60, 150);
    await t.page.waitForTimeout(2500);
    await t.shot('playing');
    check('persist: the key C4, mapped to Play, starts playback (the time of the playback toolbar moves)',
      await boxDiff(t.shotPath('stopped'), t.shotPath('playing'), pos('TIME_BOX', '705,75,80,20')) > 20);
    await t.note(60, 150);
    await t.page.waitForTimeout(800);
    await t.shot('after-play');
    await t.cc(64);
    await t.page.waitForTimeout(800);
    await t.shot('loop');
    check('persist: CC 64, mapped to Toggle \'Loop playback\', turns the loop on (its button lights)',
      await boxDiff(t.shotPath('after-play'), t.shotPath('loop'), pos('LOOP_BOX', '596,72,26,26')) > 20);
    await finish(t, name);
  } else if (name === 'clear' || name === 'clearall') {
    const t = await open(name, { mappings: readFileSync(MAPPED, 'utf8') });
    await t.openMappings();
    if (name === 'clear') {
      await t.click(POS.row(2), 800);
      await t.click(POS.clear, 800);
    } else {
      await t.click(POS.clearAll, 800);
    }
    await t.shot('cleared');
    await t.click(POS.ok, 2500);
    const web = await t.kept(MAP_KEY);
    writeFileSync(join(outDir, `${name}-midi_mappings.xml`), web ?? '');
    sameText(web, realFile(name), name, `${name === 'clear' ? 'Play cleared' : 'Clear all'}, OK keeps the file the real app writes`);
    await finish(t, name);
  } else if (name === 'uncheck') {
    const t = await open(name);
    await t.openMappings();
    await t.click(POS.remote, 800);
    await t.shot('unchecked');
    await t.click(POS.ok, 2500);
    const ini = (await t.kept(INI_KEY)) ?? '';
    writeFileSync(join(outDir, 'uncheck-ini.txt'), ini);
    check('uncheck: OK keeps [io] midi\\useRemoteControl=false', /\[io\][^[]*midi\\useRemoteControl=false/.test(ini), ini.replace(/\n/g, ' ').slice(0, 300));
    const realIni = realDir && join(realDir, 'uncheck', 'settings.after.ini');
    if (realIni && existsSync(realIni)) {
      check('uncheck: the real app writes the same key', /midi\\useRemoteControl=false/.test(readFileSync(realIni, 'utf8')));
    }
    await finish(t, name);
  } else if (name === 'reset') {
    const t = await open(name, { mappings: readFileSync(MAPPED, 'utf8') });
    await t.openMappings();
    await t.click(POS.reset, 1500);
    await t.shot('question');
    await t.click(pos('RESET_YES', '852,609'), 2000); // the question's Reset (Enter is Cancel, the default, as in the real app)
    await t.shot('after-reset');
    await t.page.waitForTimeout(1000);
    const web = await t.kept(MAP_KEY);
    check('reset: Reset preferences removes the mappings file, and it is no longer kept', web === null, String(web).slice(0, 80));
    if (realDir) check('reset: as in the real app (no file left)', !existsSync(join(realDir, 'reset', 'midi_mappings.after.xml')));
    await finish(t, name);
  } else if (name === 'effect') {
    const t = await open(name, { mappings: mappingsXml(EFFECT_MAP), lines: ['[io]', 'midi\\useMidiVelocityAndDurationDuringNoteInput=false'] });
    const realScore = realDir && join(realDir, 'effect', 'real-wizard.mscz');
    const pitches = realScore && existsSync(realScore) ? notesOf(realScore) : [72, 74, 76, 76, 77];
    // the notes in order: C D (eighths), E (dotted), its tied copy (the tie), F; the tie's note isn't played
    const played = [pitches[0], pitches[1], pitches[2], pitches[4]];
    await t.click(POS.rest, 300);
    await t.note(21); // note-input
    await t.note(22); // pad-note-8
    await t.note(played[0]);
    await t.note(played[1]);
    await t.cc(20); // pad-dot
    await t.note(played[2]);
    await t.note(23); // tie
    await t.note(24); // rest
    await t.cc(21); // undo
    await t.note(played[3]);
    await t.keys(['Escape']);
    await t.shot('notes');
    const web = await t.save('effect.mscz');
    if (realScore && existsSync(realScore) && web) {
      const differ = compareScores(realScore, web);
      check('effect: the mapped keys run their actions: the score is the real app\'s with the same actions by their keys, file by file',
        !differ.length, differ.join(' / ') || `pitches ${played.join(' ')}`);
    } else {
      check('effect: the real app\'s score (midimap-real.ps1 effect) and the web\'s', false, `${realScore} ${web}`);
    }
    await finish(t, name);
  } else if (name === 'advance') {
    const t = await open(name);
    await t.click(POS.edit, 800);
    await t.click(POS.preferences, 3000);
    await t.click(POS.noteInputPage, 1500);
    await t.page.mouse.move(900, 600);
    await t.page.mouse.wheel(0, 200);
    await t.page.waitForTimeout(800);
    await t.click(POS.realtime, 1200);
    await t.shot('realtime');
    await t.click(POS.cancel, 1500);
    await finish(t, name);
  }
}

// The page after a reload in "assign" (the two mappings OK'd there) against the page read from the same mappings put in
// storage ("persist"): the Status column of the first rows, nothing selected in either
const reloaded = join(outDir, 'assign-reloaded.png');
const persisted = join(outDir, 'persist-page.png');
if (existsSync(reloaded) && existsSync(persisted)) {
  const n = await boxDiff(reloaded, persisted, pos('STATUS_BOX', '1035,328,170,102'));
  check('assign: after a reload, the page shows the two mappings given OK before (as the page of the same file, "persist")', n === 0, `${n} pixels differ`);
}
await browser.close();
const failed = results.filter((r) => !r.ok);
writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 2));
console.log(`\n${results.length - failed.length} of ${results.length} passed`);
process.exit(failed.length ? 1 : 0);
