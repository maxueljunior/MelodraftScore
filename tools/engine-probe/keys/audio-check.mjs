// Item 2e4d of docs/PARIDADE.md: Preferences > Audio & MIDI on the web, the parts that aren't MIDI: "Audio device",
// "Buffer size", "Sound equalizer" (the low-pass filter) and "Mixer" (toggle track mute by showing/hiding instruments),
// against the real app.
//
// The real app (WasapiAudioDriver, on this computer) lists "System default" and "Alto-falantes (Realtek(R) Audio)" in
// the Audio device box, and 4096 to 256 in the Buffer size box (1024 chosen); its screenshots are in midi-real.ps1's
// cases devbox and bufbox. On the web the app's WebAudioDriver lists "System default" and the browser's outputs, which
// a browser names only to a page with the microphone permission (distr/audiooutputs.js), and plays to the chosen one
// with AudioContext.setSinkId (distr/audiodriver.js).
//
// Cases (one fresh browser profile each):
//   page      no microphone permission (a person who never gave it): the page; the Audio device box opened, "System
//             default" only (it was "default" before this item; since item 7g opening it asks, and Playwright's Chrome
//             refuses by itself); the Buffer size box opened, the browser's one size
//   real      Chrome's own device list, the microphone permission given: the box lists "System default" and this
//             computer's output by its name, as the real app's list; chosen, the sound goes to it (setSinkId); OK keeps
//             [io] outputDevice=<its id>; after a reload, the sound goes to it again
//   plug      a fake device list (enumerateDevices and devicechange replaced, setSinkId recorded): headphones plugged
//             in with the page open are listed; chosen, the sound goes to them; unplugged, the sound goes back to the
//             system's default and the choice becomes "System default" (AudioDriverController::handleOutputDeviceChange,
//             as with WASAPI); plugged in again, it stays on "System default", as the real app does
//   ask       item 7g (the user's decision of 2026-11-13): a browser that asks for the microphone (a stand-in for the
//             question; enumerateDevices names nothing until Allow): nothing asked at start nor when Preferences opens;
//             opening the Audio device box asks once; after Allow the open box is completed with the outputs, the
//             microphone is stopped at once, the output chosen plays, opened again nothing is asked, OK keeps it
//   askblock  the same with Block: "System default" alone, and opened again the browser isn't asked again
//   askreal   Chrome's own getUserMedia and enumerateDevices, with Chrome's fake devices
//             (--use-fake-device-for-media-stream: the computer's microphone is never opened): opening the box asks,
//             Playwright's Chrome refuses by itself ("System default" alone), then the permission given in the site's
//             settings completes the open box
//   uncheck   both check boxes unchecked, OK: the settings file has [playback] mixer\muteHiddenInstruments=false and
//             [synthesizer] useSoundFontLowPassFilter=false, as the real app's (tests/fixtures/audio-midi/real-uncheck-settings.ini)
//   hide      mixer.mscz: Layout, the Flute's eye (hidden), Ctrl+S: the audiosettings.json of the real app's file
//             (tests/fixtures/audio-midi/real-hide-on.mscz, the Flute muted), byte for byte
//   hideoff   the same with "Toggle track mute by showing/hiding instruments" unchecked first: the real app's file
//             with the same setting (real-hide-off.mscz, the Flute not muted)
// The effect of the low-pass filter is checked through the audio export (export-audio.mjs with INI= or LOWPASS_TOGGLE=1,
// and wav-brightness.mjs against MuseScore4.exe -o with real-export-wav.ps1 "[synthesizer]useSoundFontLowPassFilter=false").
// Expects `npm run dev:wasm` on port 8091.
// Usage: node tools/engine-probe/keys/audio-check.mjs <outDir> [case ...]
import { chromium } from '@playwright/test';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';

const outDir = resolve(process.argv[2] ?? '.cache/audio-check');
const ALL = ['page', 'real', 'plug', 'ask', 'askblock', 'askreal', 'uncheck', 'hide', 'hideoff'];
const cases = process.argv.length > 3 ? process.argv.slice(3) : ALL;
mkdirSync(outDir, { recursive: true });
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const INI_KEY = 'kept-file:/home/web_user/.config/MuseScore/MuseScore4.ini';
const WIZARD = resolve('tests/fixtures/editor/real-wizard.mscz');
const MIXER = resolve('tests/fixtures/playback/mixer.mscz');
const FIX = resolve('tests/fixtures/audio-midi');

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
  audioMidiPage: [440, 465],
  deviceBox: pos('DEVICE_BOX', '934,297'),
  bufferBox: pos('BUFFER_BOX', '934,339'),
  lowPass: pos('LOWPASS', '621,598'),
  mixer: pos('MIXER', '621,699'),
  ok: [1009, 824],
  layoutTab: [121, 166],
  fluteEye: [27, 296],
};
// The rows of the Audio device box opened: the chosen row is on the box, the others 30 px apart
const deviceRow = (offset) => [POS.deviceBox[0], POS.deviceBox[1] + offset];

const browser = await chromium.launch({
  channel: 'chrome',
  headless: process.env.HEADED !== '1',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

// A fake device list, in place of the browser's: what enumerateDevices gives a page with the microphone permission,
// devices plugged in and out (devicechange), and every setSinkId recorded
function fakeDevicesScript() {
  const fake = {
    devices: [
      { kind: 'audiooutput', deviceId: 'default', label: 'Default - Speakers (Test Audio)', groupId: 'g1' },
      { kind: 'audiooutput', deviceId: 'communications', label: 'Communications - Speakers (Test Audio)', groupId: 'g1' },
      { kind: 'audiooutput', deviceId: 'speakers-1', label: 'Speakers (Test Audio)', groupId: 'g1' },
    ],
    sinks: [],
    plug(id, label) {
      fake.devices.push({ kind: 'audiooutput', deviceId: id, label, groupId: id });
      navigator.mediaDevices.dispatchEvent(new Event('devicechange'));
    },
    unplug(id) {
      fake.devices = fake.devices.filter((d) => d.deviceId !== id);
      navigator.mediaDevices.dispatchEvent(new Event('devicechange'));
    },
  };
  window.__fakeAudio = fake;
  navigator.mediaDevices.enumerateDevices = async () => fake.devices.map((d) => ({ ...d, toJSON() { return this; } }));
  const Context = window.AudioContext;
  Context.prototype.setSinkId = function (id) {
    fake.sinks.push(id);
    Object.defineProperty(this, 'sinkId', { value: id, configurable: true });
    return Promise.resolve();
  };
}

// Item 7g: a browser that asks for the microphone, as Chrome does for a site that doesn't have the permission. Until
// the answer, enumerateDevices names nothing (one output with no id and no name); getUserMedia waits for the test
// (window.__fakeAudio.answer(true) as Allow, false as Block); every question and every stopped track are counted
function askingDevicesScript() {
  const named = [
    { kind: 'audioinput', deviceId: 'mic-1', label: 'Microphone (Test Audio)', groupId: 'g1' },
    { kind: 'audiooutput', deviceId: 'default', label: 'Default - Speakers (Test Audio)', groupId: 'g1' },
    { kind: 'audiooutput', deviceId: 'communications', label: 'Communications - Speakers (Test Audio)', groupId: 'g1' },
    { kind: 'audiooutput', deviceId: 'speakers-1', label: 'Speakers (Test Audio)', groupId: 'g1' },
  ];
  const unnamed = [{ kind: 'audioinput', deviceId: '', label: '', groupId: '' }, { kind: 'audiooutput', deviceId: '', label: '', groupId: '' }];
  const status = { state: 'prompt', onchange: null };
  const fake = {
    asked: 0,
    stopped: 0,
    sinks: [],
    pending: null,
    answer(allow) {
      const p = fake.pending;
      fake.pending = null;
      status.state = allow ? 'granted' : 'denied';
      if (!p) return;
      if (allow) p.resolve({ getTracks: () => [{ stop: () => { fake.stopped++; } }] });
      else p.reject(new DOMException('Permission denied', 'NotAllowedError'));
    },
  };
  window.__fakeAudio = fake;
  navigator.mediaDevices.enumerateDevices = async () => (status.state === 'granted' ? named : unnamed).map((d) => ({ ...d, toJSON() { return this; } }));
  navigator.mediaDevices.getUserMedia = (constraints) => {
    fake.asked++;
    fake.constraints = constraints;
    if (status.state === 'denied') return Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
    return new Promise((resolve, reject) => { fake.pending = { resolve, reject }; });
  };
  const query = navigator.permissions.query.bind(navigator.permissions);
  navigator.permissions.query = (d) => (d && d.name === 'microphone' ? Promise.resolve(status) : query(d));
  window.AudioContext.prototype.setSinkId = function (id) {
    fake.sinks.push(id);
    Object.defineProperty(this, 'sinkId', { value: id, configurable: true });
    return Promise.resolve();
  };
}

async function open(name, { lines = [], grant = [], fake = false, asking = false, score = WIZARD, inBrowser = browser } = {}) {
  const context = await inBrowser.newContext({ viewport: { width: 1600, height: 1000 }, locale: 'en-US', acceptDownloads: true });
  if (grant.length) await context.grantPermissions(grant, { origin: new URL(BASE).origin });
  await context.addInitScript(({ key, text }) => {
    try {
      if (text && !localStorage.getItem(key)) localStorage.setItem(key, text);
    } catch (e) {
      // no storage
    }
    delete window.showSaveFilePicker;
    window.showSaveFilePicker = undefined;
  }, { key: INI_KEY, text: lines.length ? `${lines.join('\n')}\n` : '' });
  if (fake) await context.addInitScript(fakeDevicesScript);
  if (asking) await context.addInitScript(askingDevicesScript);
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
        await page.waitForFunction((n) => document.querySelector('#status').textContent === n, score.split(/[\\/]/).pop(), { timeout: 60_000 });
        await page.waitForTimeout(3000);
      }
    },
    shot: (shot) => page.screenshot({ path: join(outDir, `${name}-${shot}.png`), scale: 'css' }),
    async click([x, y], wait = 600) {
      await page.mouse.click(x, y);
      await page.waitForTimeout(wait);
    },
    async openPreferences() {
      await this.click(POS.edit, 800);
      await this.click(POS.preferences, 3000);
      await this.click(POS.audioMidiPage, 1500);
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
    fake: (expr) => page.evaluate((e) => eval(`window.__fakeAudio.${e}`), expr),
    audioLog: () => log.filter((l) => /audio output|\[driver\]/.test(l)),
    // Item 7g: the texts of the open dropdown (the app's popup windows other than Preferences), top to bottom
    // (_parityDumpTargets with the texts, src/web/appshell/internal/webtouchtargets.cpp)
    async dropdownTexts() {
      const before = log.length;
      await page.evaluate(() => window.muapi.Module.ccall('parityDumpTargets', null, ['number'], [1]));
      await page.waitForTimeout(300);
      const line = log.slice(before).find((l) => l.includes('parity targets: '));
      if (!line) return null;
      const json = line.slice(line.indexOf('parity targets: ') + 16);
      const data = JSON.parse(json.slice(0, json.lastIndexOf('}') + 1));
      return data.windows.filter((w) => !w.main && w.title !== 'Preferences')
        .flatMap((w) => w.items.filter((i) => (i.kind === 'text' || i.type === 'StyledTextLabel') && i.label)).sort((a, b) => a.rect[1] - b.rect[1]).map((i) => i.label);
    },
    close: () => context.close(),
  };
  await t.load();
  return t;
}

const waitLog = async (t, re, timeout = 90_000, from = 0) => {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (t.log.slice(from).some((l) => re.test(l))) return true;
    await t.page.waitForTimeout(250);
  }
  return false;
};
// The first press starts the audio engine and opens the driver (item 1e)
async function startAudio(t) {
  await t.click(POS.rest, 300);
  const ready = await waitLog(t, /engine has the sound font/);
  await t.page.waitForTimeout(1500);
  await t.page.keyboard.press('Escape');
  await t.page.waitForTimeout(300);
  return ready;
}
const finish = async (t, name) => {
  writeFileSync(join(outDir, `${name}-console.log`), t.log.join('\n'));
  check(`${name}: no error in the page`, !t.errors.length, t.errors.join(' | '));
  await t.close();
};
const iniValue = (ini, section, key) => {
  const m = ini.match(new RegExp(`\\[${section}\\]([^[]*)`));
  if (!m) return undefined;
  const line = m[1].split('\n').find((l) => l.startsWith(`${key}=`));
  return line === undefined ? undefined : line.slice(key.length + 1);
};
const audioSettings = (path) => strFromU8(unzipSync(readFileSync(path))['audiosettings.json']);

async function run(name) {
  if (name === 'page') {
    const t = await open(name);
    await startAudio(t);
    check('page: the browser doesn\'t name the outputs without the microphone permission, and nothing is asked',
      t.log.some((l) => /audio outputs/.test(l)) ? t.log.some((l) => /audio outputs: none named/.test(l)) : true, t.audioLog().join(' / '));
    await t.openPreferences();
    await t.shot('audiomidi');
    await t.click(POS.deviceBox, 1200);
    await t.shot('devicebox');
    await t.page.keyboard.press('Escape');
    await t.page.waitForTimeout(500);
    await t.click(POS.bufferBox, 1200);
    await t.shot('bufferbox');
    await t.page.keyboard.press('Escape');
    await t.page.waitForTimeout(500);
    check('page: the driver opened on the system\'s default ("System default", id "default")',
      t.log.some((l) => /\[driver\] open/.test(l)) && !t.log.some((l) => /no audio output/.test(l)), t.audioLog().slice(0, 6).join(' / '));
    await finish(t, name);
  }

  if (name === 'real') {
    const t = await open(name, { grant: ['microphone'] });
    const listed = await waitLog(t, /audio outputs: /, 20_000);
    const line = t.log.find((l) => /audio outputs: /.test(l)) ?? '';
    check('real: with the microphone permission, Chrome names this computer\'s outputs (without its "Default" and "Communications" entries)',
      listed && !/Default -|Communications -/.test(line), line);
    const ids = await t.page.evaluate(async () => (await navigator.mediaDevices.enumerateDevices())
      .filter((d) => d.kind === 'audiooutput' && d.deviceId !== 'default' && d.deviceId !== 'communications').map((d) => d.deviceId));
    await startAudio(t);
    await t.openPreferences();
    await t.click(POS.deviceBox, 1200);
    await t.shot('devicebox');
    const from = t.log.length;
    await t.click(deviceRow(30), 1500);
    await t.shot('chosen');
    const sunk = await waitLog(t, new RegExp(`audio output: ${ids[0]}`), 5000, from);
    check('real: chosen in the box, the sound goes to that output at once (setSinkId)', sunk && ids.length > 0, t.audioLog().slice(-3).join(' / '));
    await t.click(POS.ok, 2500);
    const ini = await t.keptIni();
    writeFileSync(join(outDir, 'real-ini.txt'), ini);
    check('real: OK keeps the real app\'s key ([io] outputDevice=<the output>)', iniValue(ini, 'io', 'outputDevice') === ids[0], ini.replace(/\n/g, ' '));
    const at = t.log.length;
    await t.load();
    await startAudio(t);
    check('real: after a reload, the driver opens on that output again', await waitLog(t, new RegExp(`audio output: ${ids[0]}`), 10_000, at), t.audioLog().slice(-4).join(' / '));
    await t.openPreferences();
    await t.shot('reloaded');
    await finish(t, name);
  }

  if (name === 'plug') {
    const t = await open(name, { fake: true });
    await startAudio(t);
    await t.openPreferences();
    await t.click(POS.deviceBox, 1200);
    await t.shot('one');
    await t.page.keyboard.press('Escape');
    await t.page.waitForTimeout(400);
    await t.fake('plug("phones-1", "Headphones (USB Test)")');
    await t.page.waitForTimeout(1500);
    await t.click(POS.deviceBox, 1200);
    await t.shot('plugged');
    check('plug: headphones plugged in with the page open are listed', t.log.some((l) => /audio outputs: Speakers \(Test Audio\), Headphones \(USB Test\)/.test(l)), t.audioLog().join(' / '));
    await t.click(deviceRow(60), 1500);
    let sinks = await t.fake('sinks.slice()');
    check('plug: chosen, the sound goes to the headphones', sinks[sinks.length - 1] === 'phones-1', JSON.stringify(sinks));
    await t.shot('chosen');
    await t.fake('unplug("phones-1")');
    await t.page.waitForTimeout(2500);
    sinks = await t.fake('sinks.slice()');
    await t.shot('unplugged');
    check('plug: unplugged, the sound goes back to the system\'s default (as AudioDriverController does with WASAPI)', sinks[sinks.length - 1] === '', JSON.stringify(sinks));
    await t.fake('plug("phones-1", "Headphones (USB Test)")');
    await t.page.waitForTimeout(2500);
    sinks = await t.fake('sinks.slice()');
    check('plug: plugged in again, it stays on the system\'s default, as the real app does', sinks[sinks.length - 1] === '', JSON.stringify(sinks));
    await t.click(POS.ok, 2500);
    const ini = await t.keptIni();
    check('plug: the choice became "System default" (the default value, not written)', [undefined, 'default'].includes(iniValue(ini, 'io', 'outputDevice')), ini.replace(/\n/g, ' '));
    await finish(t, name);
  }

  if (name === 'ask' || name === 'askblock') {
    const allow = name === 'ask';
    const t = await open(name, { asking: true });
    await startAudio(t);
    await t.openPreferences();
    check(`${name}: nothing is asked at start, nor when Preferences > Audio & MIDI opens`, (await t.fake('asked')) === 0, `asked ${await t.fake('asked')}`);
    await t.click(POS.deviceBox, 1500);
    await t.shot('asking');
    const asked = await t.fake('asked');
    const before = await t.dropdownTexts();
    check(`${name}: opening the Audio device box asks the browser once, for the microphone (the only way to the outputs' names)`,
      asked === 1 && JSON.stringify(await t.fake('constraints')) === '{"audio":true}' && t.log.some((l) => /asking for the microphone permission/.test(l)), `asked ${asked}`);
    check(`${name}: while the browser asks, the box shows "System default"`, JSON.stringify(before) === '["System default"]', JSON.stringify(before));
    await t.page.waitForTimeout(1500);
    await t.fake(`answer(${allow})`);
    await t.page.waitForTimeout(2000);
    const after = await t.dropdownTexts();
    await t.shot('answered');
    if (allow) {
      check('ask: Allow: the open box is completed with the outputs, by their names', JSON.stringify(after) === '["System default","Speakers (Test Audio)"]', JSON.stringify(after));
      check('ask: the microphone is stopped at once (nothing recorded)', (await t.fake('stopped')) === 1, `stopped ${await t.fake('stopped')}`);
      await t.click(deviceRow(30), 1500);
      const sinks = await t.fake('sinks.slice()');
      check('ask: chosen in the box, the sound goes to that output', sinks[sinks.length - 1] === 'speakers-1', JSON.stringify(sinks));
      await t.click(POS.deviceBox, 1500);
      await t.shot('again');
      const again = await t.dropdownTexts();
      check('ask: opened again, the outputs are there and nothing more is asked', (await t.fake('asked')) === 1 && JSON.stringify(again) === '["System default","Speakers (Test Audio)"]', `asked ${await t.fake('asked')}, ${JSON.stringify(again)}`);
      await t.page.keyboard.press('Escape');
      await t.page.waitForTimeout(500);
      await t.click(POS.ok, 2500);
      const ini = await t.keptIni();
      check('ask: OK keeps the real app\'s key ([io] outputDevice=<the output>)', iniValue(ini, 'io', 'outputDevice') === 'speakers-1', ini.replace(/\n/g, ' '));
    } else {
      check('askblock: Block: the box stays "System default" alone', JSON.stringify(after) === '["System default"]', JSON.stringify(after));
      await t.page.keyboard.press('Escape');
      await t.page.waitForTimeout(500);
      await t.click(POS.deviceBox, 1500);
      check('askblock: opened again, the browser isn\'t asked again (the permission refused)', (await t.fake('asked')) === 1, `asked ${await t.fake('asked')}`);
      await t.page.keyboard.press('Escape');
      await t.page.waitForTimeout(500);
    }
    await finish(t, name);
  }

  if (name === 'askreal') {
    // Chrome's own APIs, nothing stood in for: --use-fake-device-for-media-stream gives Chrome's own fake devices (a
    // microphone, and the outputs "Fake Audio Output 1" and "2"), so that the computer's microphone is never opened (it
    // would make the antivirus ask the user). A browser driven by Playwright answers a permission question Block by
    // itself (the question can't be clicked here); the permission given afterwards (grantPermissions, as a person
    // allowing it in the site's settings) completes the list, as Allow does.
    const own = await chromium.launch({
      channel: 'chrome',
      headless: process.env.HEADED !== '1',
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader',
        '--use-fake-device-for-media-stream'],
    });
    try {
      const t = await open(name, { inBrowser: own });
      await startAudio(t);
      await t.openPreferences();
      check('askreal: before the box is opened, Chrome names no output and nothing is asked',
        !t.log.some((l) => /audio outputs: Fake|asking for the microphone/.test(l)), t.audioLog().join(' / '));
      await t.click(POS.deviceBox, 2500);
      await t.shot('blocked');
      const blocked = await t.dropdownTexts();
      check('askreal: opening the box makes Chrome ask (getUserMedia); refused, the box is "System default" alone, and no error',
        t.log.some((l) => /asking for the microphone permission/.test(l)) && t.log.some((l) => /permission not given/.test(l)) && JSON.stringify(blocked) === '["System default"]' && !t.errors.length,
        `${JSON.stringify(blocked)} ${t.audioLog().slice(-2).join(' / ')}`);
      await t.context.grantPermissions(['microphone'], { origin: new URL(BASE).origin });
      await t.page.waitForTimeout(2500);
      const texts = await t.dropdownTexts();
      await t.shot('granted');
      const line = t.log.filter((l) => /audio outputs: /.test(l)).pop() ?? '';
      check('askreal: the permission given, the open box is completed with Chrome\'s outputs by name',
        JSON.stringify(texts) === '["System default","Fake Audio Output 1","Fake Audio Output 2"]', `${JSON.stringify(texts)} ${line}`);
      await t.page.keyboard.press('Escape');
      await t.page.waitForTimeout(500);
      await finish(t, name);
    } finally {
      await own.close();
    }
  }

  if (name === 'uncheck') {
    const t = await open(name);
    await t.openPreferences();
    await t.click(POS.lowPass, 600);
    await t.click(POS.mixer, 600);
    await t.shot('unchecked');
    await t.click(POS.ok, 2500);
    const ini = await t.keptIni();
    writeFileSync(join(outDir, 'uncheck-ini.txt'), ini);
    const real = readFileSync(join(FIX, 'real-uncheck-settings.ini'), 'utf8').replace(/\r\n/g, '\n');
    for (const [section, key] of [['playback', 'mixer\\muteHiddenInstruments'], ['synthesizer', 'useSoundFontLowPassFilter']]) {
      check(`uncheck: [${section}] ${key} as the real app writes it`, iniValue(ini, section, key) === 'false' && iniValue(real, section, key) === 'false', `web ${iniValue(ini, section, key)}, real ${iniValue(real, section, key)}`);
    }
    await finish(t, name);
  }

  if (name === 'hide' || name === 'hideoff') {
    const t = await open(name, { score: MIXER });
    if (name === 'hideoff') {
      await t.openPreferences();
      await t.click(POS.mixer, 600);
      await t.click(POS.ok, 2500);
    }
    await t.click(POS.layoutTab, 1500);
    await t.click(POS.fluteEye, 1500);
    await t.shot('hidden');
    const saved = await t.save(`${name}.mscz`);
    const real = join(FIX, name === 'hide' ? 'real-hide-on.mscz' : 'real-hide-off.mscz');
    const same = saved && audioSettings(saved) === audioSettings(real);
    check(`${name}: the saved audiosettings.json is the real app's (${name === 'hide' ? 'the Flute muted' : 'the Flute not muted'}), byte for byte`,
      same, saved ? (/"mute": true/.test(audioSettings(saved)) ? 'web: muted' : 'web: not muted') : 'not saved');
    await finish(t, name);
  }
}

for (const name of cases) {
  try {
    await run(name);
  } catch (error) {
    check(`${name}: ran`, false, error.message.split('\n')[0]);
  }
}
await browser.close();
writeFileSync(join(outDir, 'report.json'), JSON.stringify(results, null, 2));
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed} of ${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
