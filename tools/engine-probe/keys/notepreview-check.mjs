// Item 2e3c of docs/PARIDADE.md: Preferences > Note input > Note preview, the sound while editing.
//
// The real app's sound can't be recorded on this computer (Kaspersky asks for the microphone, which only the user may
// answer), so the effect of each option is checked on the web against the tag's code, by what the app sends to the
// audio engine: every note played while editing is one PlaybackDataOffStream message (decode-offstream.mjs reads its
// notes, their duration, pitch and dynamic level, and the dynamics map), and the page's own sound is recorded too.
// The dialog (the keys written, and which boxes are greyed out) is compared with the real app (keys/notepreview-real.ps1).
//
// Cases, one browser profile each with these lines in the kept MuseScore4.ini (the keys the dialog writes, "dialog"):
//   default       nothing
//   off           [score] note\playOnClick=false           "Hear playback when adding, editing, and selecting notes"
//   duration      [score] note\defaultPlayDuration=900     "Playback duration" (the field takes at most 999)
//   nochord       [score] chord\playOnAddNote=false        "Play chord when editing"
//   noharmony     [score] harmony\play\onedit=false        "Play chord symbols and Nashville numbers"
//   nodynamics    [application] playback\playPreviewNotesWithScoreDynamics=false  "Play preview notes with score dynamics"
//   byduration, bydurationoff  [score] defaultInputMethod=BY_DURATION, and for the second
//                 [application] playback\playPreviewNotesInInputByDuration=false  "Play when setting pitch (input by duration…)"
//   dialog        the options changed in the dialog and OK: the keys above; Cancel writes nothing; the boxes greyed out
//                 with "Hear playback…" off (against the real app's screenshots, with <real dir>)
// The steps, on tests/fixtures/editor/real-wizard.mscz (the Flute's first measure, a whole rest, at 3/4):
//   the rest clicked (the sound starts), Ctrl+D "pp" Esc (a pp under it), the rest clicked again, then
//   enterC        N 5 C        a quarter C5 entered: the tag plays the chord (seekAndPlaySelectedElement → elementBase)
//   addE          Shift+E      E5 added to it: the chord C5 E5
//   enterD, enterE  D, E       D5, E5
//   left          Esc, ←       D5 selected (notation-move-left): NotationActionController::move plays the chord there
//   up            ↑            D#5 (pitch-up, the same function): plays the note, not the chord
//   harmony       Ctrl+K "G7" Space: the chord symbol on D#5; Space ends its edit (PlaybackController plays a chord
//                 symbol whose edit ends) and moves to the next beat (and plays the one left behind again)
//   click         Esc Esc, a click on E5 (the third beat): the note
// and in input by duration (byduration*): the rest clicked, Ctrl+D "pp" Esc, the rest clicked, 5 (input starts), then
//   setD          D            the pitch set, no note entered: played only with "Play when setting pitch…"
//   up            ↑            the pitch moved up: the same
// Usage: node tools/engine-probe/keys/notepreview-check.mjs <outDir> [<real dir> | - | explore] [case ...]
// Expects `npm run dev:wasm` on port 8091.
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { installAudioTap, installRpcTrace, takeRecording } from '../audio-taps.mjs';
import { decodeOffStream, pitchLevelToMidi, DYNAMIC_LEVELS } from '../decode-offstream.mjs';

const outDir = resolve(process.argv[2] ?? '.cache/notepreview-check');
const EXPLORE = process.argv[3] === 'explore';
const realDir = !EXPLORE && process.argv[3] && process.argv[3] !== '-' ? resolve(process.argv[3]) : null;
const ALL = ['dialog', 'default', 'off', 'duration', 'nochord', 'noharmony', 'nodynamics', 'byduration', 'bydurationoff'];
const cases = process.argv.length > 4 ? process.argv.slice(4) : EXPLORE ? ['explore'] : ALL;
mkdirSync(outDir, { recursive: true });
const WIZARD = resolve('tests/fixtures/editor/real-wizard.mscz');
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const INI_KEY = 'kept-file:/home/web_user/.config/MuseScore/MuseScore4.ini';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

// The same lines notepreview-real.ps1 gives the real app (its "dialog" case writes them through its own dialog)
const INI = {
  default: [],
  off: ['[score]', 'note\\playOnClick=false'],
  duration: ['[score]', 'note\\defaultPlayDuration=900'],
  nochord: ['[score]', 'chord\\playOnAddNote=false'],
  noharmony: ['[score]', 'harmony\\play\\onedit=false'],
  nodynamics: ['[application]', 'playback\\playPreviewNotesWithScoreDynamics=false'],
  byduration: ['[score]', 'defaultInputMethod=BY_DURATION'],
  bydurationoff: ['[score]', 'defaultInputMethod=BY_DURATION', '[application]', 'playback\\playPreviewNotesInInputByDuration=false'],
  dialog: [],
  explore: [],
};
const iniText = (lines) => (lines.length ? `${lines.join('\n')}\n` : '');

// What the tag's code sends for each step (PlaybackController::playElements, PlaybackModel::triggerEventsForItems):
// the MIDI pitches of the notes, or null for no message at all. A chord symbol: two messages of 3 notes or more.
const HARMONY = 'harmony';
const EXPECT = {
  default: { enterC: [72], addE: [72, 76], enterD: [74], enterE: [76], left: [74], up: [75], harmony: HARMONY, click: [76] },
  off: { enterC: null, addE: null, enterD: null, enterE: null, left: null, up: null, harmony: null, click: null },
  nochord: { enterC: null, addE: null, enterD: null, enterE: null, left: null, up: [75], harmony: HARMONY, click: [76] },
  noharmony: { enterC: [72], addE: [72, 76], enterD: [74], enterE: [76], left: [74], up: [75], harmony: null, click: [76] },
  byduration: { setD: 'one', up: 'one' },
  bydurationoff: { setD: null, up: null },
};
EXPECT.duration = EXPECT.default;
EXPECT.nodynamics = EXPECT.default;
const DURATION_US = { duration: 900_000 };
const LEVEL = { nodynamics: DYNAMIC_LEVELS.natural };

// Places on the web, 1600×1000
const POS = {
  rest: [721, 375], // real-wizard.mscz: the Flute's first rest
  thirdNote: [760, 370], // E5, the third beat, once the measure is entered

  edit: [60, 55],
  preferences: [117, 509],
  noteInputPage: [440, 393],
  ok: [1009, 824],
  cancel: [1153, 824],
};

// Preferences > Note input scrolled by two wheel turns of 200: the Note preview section at the top
const DIALOG = {
  turns: 2,
  hear: [628, 248],
  duration: [870, 285],
  chord: [621, 322],
  harmony: [621, 354],
  preview: [621, 386],
  dynamics: [621, 418],
  // the five rows under "Hear playback…" (Playback duration to "Play preview notes with score dynamics")
  box: [605, 270, 1000, 432],
};
// The same five rows in the real app's screenshots (notepreview-real.ps1, maximized, 125 %)
const REAL_DIALOG_BOX = [728, 360, 1130, 556];
// The four check boxes (Play chord when editing … Play preview notes with score dynamics): centres and half sizes
const BOXES = { web: { x: 621, ys: [322, 354, 386, 418], r: 6 }, real: { x: 745, ys: [422, 462, 502, 542], r: 8 } };

const browser = await chromium.launch({
  channel: 'chrome',
  headless: process.env.HEADED !== '1',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});

const decoder = await (await browser.newContext()).newPage();
async function pixels(png) {
  return decoder.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    return { width: img.width, height: img.height, data: Array.from(g.getImageData(0, 0, img.width, img.height).data) };
  }, `data:image/png;base64,${png.toString('base64')}`);
}

async function open(name, lines) {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, locale: 'en-US' });
  await context.addInitScript(({ key, text }) => {
    try {
      if (text && !localStorage.getItem(key)) localStorage.setItem(key, text);
    } catch (e) {
      // no storage
    }
  }, { key: INI_KEY, text: iniText(lines) });
  await installAudioTap(context);
  await installRpcTrace(context, { keepStreams: [102] });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE, { waitUntil: 'commit' });
  await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
  await page.waitForTimeout(1500);
  await page.locator('#file').setInputFiles(WIZARD);
  await page.waitForFunction((n) => document.querySelector('#status').textContent === n, basename(WIZARD), { timeout: 60_000 });
  await page.waitForTimeout(3000);
  const t = {
    page, errors, context,
    shot: (shot) => page.screenshot({ path: join(outDir, `${name}-${shot}.png`), scale: 'css' }),
    async click([x, y], wait = 600) {
      await page.mouse.click(x, y);
      await page.waitForTimeout(wait);
    },
    async keys(list, wait = 900) {
      for (const k of list) {
        if (k.startsWith('type:')) await page.keyboard.type(k.slice(5), { delay: 80 });
        else await page.keyboard.press(k);
        await page.waitForTimeout(wait);
      }
    },
    mark: (label) => page.evaluate((l) => window.__rpcTrace.push({ mark: l, t: Math.round(performance.now()) }), label),
    keptIni: () => page.evaluate((key) => localStorage.getItem(key) ?? '', INI_KEY),
    // The first click starts the audio engine; then the sound font comes over (item 1e)
    async startSound() {
      await this.click(POS.rest, 300);
      await page.waitForFunction(() => window.__audioProbe.nodes > 0, null, { timeout: 30_000 }).catch(() => {});
      await page.waitForTimeout(9000);
      await page.evaluate(() => { window.__audioProbe.recording = true; });
    },
    close: () => context.close(),
  };
  return t;
}

// Each step's offstream messages, between its mark and the next one
function byStep(rpc) {
  const steps = {};
  let current = null;
  for (const e of rpc) {
    if (e.mark) {
      current = e.mark;
      steps[current] = { t: e.t, messages: [] };
    } else if (current && e.stream === 102 && e.raw && e.dir === 'app->engine') {
      steps[current].messages.push({ t: e.t, ...decodeOffStream(e.raw) });
    }
  }
  return steps;
}

// The recorded sound after a step: the loudest 50 ms and how long the note stays above half of that, and above a tenth
function soundAfter(rec, levels, from, to) {
  const inStep = levels.filter((l) => l.t >= from && l.t < to);
  const peak = Math.max(0, ...inStep.map((l) => l.rms));
  // from the first 50 ms above the threshold to the first one below it after that (a later blip doesn't count)
  const length = (fraction) => {
    const above = (l) => l.rms > Math.max(peak / fraction, 0.0005);
    const start = inStep.findIndex(above);
    if (start < 0) return 0;
    let end = start;
    while (end + 1 < inStep.length && above(inStep[end + 1])) end++;
    return inStep[end].t - inStep[start].t + 50;
  };
  // above half the peak: the held part of the note (the flute's level stays near its peak until the note ends, then
  // falls under half within 100 ms; the tail above a tenth is the release and the reverb)
  return { peak: +peak.toFixed(4), ms: length(2), ms10: length(10) };
}

async function openNoteInputPage(t) {
  await t.click(POS.edit, 800);
  await t.click(POS.preferences, 3000);
  await t.click(POS.noteInputPage, 1500);
}
async function scrollDialog(t, turns) {
  for (let i = 0; i < turns; i++) {
    await t.page.mouse.move(900, 600);
    await t.page.mouse.wheel(0, 200);
    // a whole turn's scroll before the next (two turns 150 ms apart scrolled 318 px, not 400)
    await t.page.waitForTimeout(800);
  }
}

const soundMs = {};
const soundPeak = {};
for (const name of cases) {
  console.log(`--- ${name}`);
  if (name === 'explore') {
    const t = await open(name, []);
    await openNoteInputPage(t);
    await t.shot('prefs-0');
    for (let i = 1; i <= 6; i++) {
      await scrollDialog(t, 1);
      await t.shot(`prefs-${i}`);
    }
    await t.click(POS.cancel, 1500);
    await t.startSound();
    await t.keys(['Control+d', 'type:pp', 'Escape'], 700);
    await t.click(POS.rest, 600);
    await t.keys(['n', '5', 'c', 'Shift+e', 'd', 'e', 'Escape', 'Escape'], 700);
    await t.shot('notes');
    await t.close();
    continue;
  }

  if (name === 'dialog') {
    const t = await open(name, []);
    const row = (key) => DIALOG[key];
    // Cancel: nothing written
    await openNoteInputPage(t);
    await scrollDialog(t, DIALOG.turns);
    await t.click(row('hear'));
    await t.shot('cancel');
    await t.click(POS.cancel, 1500);
    check('dialog: Cancel writes nothing', !(await t.keptIni()).includes('playOnClick'), JSON.stringify(await t.keptIni()));
    // "Hear playback…" off: the other five greyed out (compared with the real app's screenshot); then OK
    await openNoteInputPage(t);
    await scrollDialog(t, DIALOG.turns);
    await t.shot('on');
    await t.click(row('hear'));
    await t.shot('off');
    await t.click(POS.ok, 1500);
    let ini = await t.keptIni();
    check('dialog: "Hear playback when adding, editing, and selecting notes" off writes [score] note\\playOnClick=false',
      /\[score\][^[]*note\\playOnClick=false/.test(ini), JSON.stringify(ini));
    // On again, and each of the others changed
    await openNoteInputPage(t);
    await scrollDialog(t, DIALOG.turns);
    await t.click(row('hear'));
    await t.click(row('duration'), 400);
    await t.page.keyboard.press('Control+a');
    await t.page.keyboard.type('1500', { delay: 60 });
    await t.page.keyboard.press('Enter');
    await t.page.waitForTimeout(500);
    for (const k of ['chord', 'harmony', 'preview', 'dynamics']) await t.click(row(k));
    await t.shot('changed');
    await t.click(POS.ok, 1500);
    ini = await t.keptIni();
    // "1500" typed in Playback duration: the field takes at most 999 (IncrementalPropertyControl's maxValue in the tag),
    // so the last 0 is refused and 150 is kept; the real app does the same (notepreview-real.ps1 "duration")
    check('dialog: the others write [score] note\\playOnClick=true, note\\defaultPlayDuration=150 ("1500" typed), chord\\playOnAddNote=false, harmony\\play\\onedit=false; [application] playback\\playPreviewNotesInInputByDuration=false, playback\\playPreviewNotesWithScoreDynamics=false',
      /\[score\][^[]*note\\playOnClick=true/.test(ini) && /\[score\][^[]*note\\defaultPlayDuration=150\n/.test(ini)
      && /\[score\][^[]*chord\\playOnAddNote=false/.test(ini) && /\[score\][^[]*harmony\\play\\onedit=false/.test(ini)
      && /\[application\][^[]*playback\\playPreviewNotesInInputByDuration=false/.test(ini)
      && /\[application\][^[]*playback\\playPreviewNotesWithScoreDynamics=false/.test(ini), JSON.stringify(ini));
    // Greyed out: the text of the five rows below "Hear playback…" is lighter when it is off, in both apps
    const lightness = async (file, box) => {
      const img = await pixels(readFileSync(file));
      let dark = 0;
      for (let y = box[1]; y < box[3]; y++) for (let x = box[0]; x < box[2]; x++) {
        const i = (y * img.width + x) * 4;
        if (img.data[i] + img.data[i + 1] + img.data[i + 2] < 200) dark++;
      }
      return dark;
    };
    const webOn = await lightness(join(outDir, 'dialog-on.png'), DIALOG.box);
    const webOff = await lightness(join(outDir, 'dialog-off.png'), DIALOG.box);
    let realOn = null;
    let realOff = null;
    if (realDir && existsSync(join(realDir, 'dialog', 'on.png'))) {
      realOn = await lightness(join(realDir, 'dialog', 'on.png'), REAL_DIALOG_BOX);
      realOff = await lightness(join(realDir, 'dialog', 'off.png'), REAL_DIALOG_BOX);
    }
    check('dialog: with "Hear playback…" off the five options below it are greyed out (no dark text left; real app: the same)',
      webOn > 200 && webOff < webOn / 10 && (realOn === null || (realOn > 200 && realOff < realOn / 10)),
      `dark text pixels, on/off: web ${webOn}/${webOff}, real ${realOn ?? 'none'}/${realOff ?? 'none'}`);
    // The check marks: how much darker than the box the darkest pixel in it is (a mark greyed out is still there,
    // faintly). Off, the page shows "Play chord when editing" and "Play chord symbols…" unchecked (the tag's
    // NoteInputPreferencesPage.qml: playNotesWhenEditing ? … : false) and the other two checked but grey.
    const marks = async (file, { x, ys, r }) => {
      const img = await pixels(readFileSync(file));
      return ys.map((cy) => {
        const l = [];
        for (let y = cy - r; y <= cy + r; y++) for (let xx = x - r; xx <= x + r; xx++) {
          const i = (y * img.width + xx) * 4;
          l.push(img.data[i] + img.data[i + 1] + img.data[i + 2]);
        }
        l.sort((a, b) => a - b);
        const s = l[Math.floor(l.length / 2)] - l[0];
        return s > 100 ? 'X' : s > 15 ? 'x' : '-';
      }).join('');
    };
    const webMarks = `${await marks(join(outDir, 'dialog-on.png'), BOXES.web)} ${await marks(join(outDir, 'dialog-off.png'), BOXES.web)}`;
    const realMarks = realOn === null ? null
      : `${await marks(join(realDir, 'dialog', 'on.png'), BOXES.real)} ${await marks(join(realDir, 'dialog', 'off.png'), BOXES.real)}`;
    check('dialog: the four check boxes, on and off: XXXX --xx (X checked, x checked and grey, - unchecked; real app: the same)',
      webMarks === 'XXXX --xx' && (realMarks === null || realMarks === webMarks), `web ${webMarks}, real ${realMarks ?? 'none'}`);
    if (realDir && existsSync(join(realDir, 'dialog', 'settings.after.ini'))) {
      const real = readFileSync(join(realDir, 'dialog', 'settings.after.ini'), 'utf8');
      const keys = ['note\\playOnClick=false'];
      check('dialog: the real app, "Hear playback…" off and OK, writes the same line ([score] note\\playOnClick=false)',
        keys.every((k) => real.includes(k)), real.split(/\r?\n/).filter((l) => /play|Play/.test(l)).join(' ; '));
    }
    if (realDir && existsSync(join(realDir, 'duration', 'settings.after.ini'))) {
      const real = readFileSync(join(realDir, 'duration', 'settings.after.ini'), 'utf8');
      check('dialog: the real app, "1500" typed in Playback duration and OK, also writes [score] note\\defaultPlayDuration=150',
        /\[score\][^[]*note\\defaultPlayDuration=150\r?\n/.test(real), real.split(/\r?\n/).filter((l) => /Duration/.test(l)).join(' ; '));
    }
    check('dialog: no error in the page', !t.errors.length, t.errors.join(' | '));
    await t.close();
    continue;
  }

  const t = await open(name, INI[name]);
  await t.startSound();
  await t.mark('setup');
  await t.keys(['Control+d', 'type:pp', 'Escape'], 700);
  await t.click(POS.rest, 800);
  const plan = name.startsWith('byduration')
    ? [['start', ['5']], ['setD', ['d']], ['up', ['ArrowUp']], ['end', ['Escape', 'Escape']]]
    : [['n', ['n', '5']], ['enterC', ['c']], ['addE', ['Shift+e']], ['enterD', ['d']], ['enterE', ['e']],
      ['esc', ['Escape']], ['left', ['ArrowLeft']], ['up', ['ArrowUp']], ['ctrlk', ['Control+k', 'type:G7']], ['harmony', ['Space']],
      ['esc2', ['Escape', 'Escape', 'Escape']], ['click', []], ['end', []]];
  for (const [label, keys] of plan) {
    await t.mark(label);
    // 2.5 s a step, so a note and its release are heard whole before the next one
    if (label === 'click') await t.click(POS.thirdNote, 2500);
    else await t.keys(keys, 2500);
  }
  await t.page.waitForTimeout(2000);
  await t.mark('done');
  await t.shot('end');
  const rpc = await t.page.evaluate(() => window.__rpcTrace);
  const rec = await takeRecording(t.page);
  writeFileSync(join(outDir, `${name}-record.wav`), rec.wav);
  const window50 = Math.round(rec.rate * 0.05);
  const levels = [];
  for (let f = 0; f + window50 <= rec.frames; f += window50) {
    let s = 0;
    for (let i = f; i < f + window50; i++) s += rec.pcm[2 * i] ** 2 + rec.pcm[2 * i + 1] ** 2;
    levels.push({ t: Math.round(rec.firstChunkAt + (f / rec.rate) * 1000), rms: Math.sqrt(s / (2 * window50)) });
  }
  const steps = byStep(rpc);
  const labels = Object.keys(steps);
  const report = {};
  for (const [i, label] of labels.entries()) {
    const next = steps[labels[i + 1]]?.t ?? Infinity;
    const s = steps[label];
    report[label] = {
      messages: s.messages.map((m) => ({
        notes: m.notes.map((n) => ({ midi: pitchLevelToMidi(n.pitchLevel), durationUs: n.nominalDuration, actualUs: n.actualDuration, level: n.dynamicLevel })),
        dynamics: m.dynamics.map((d) => d.level),
        flush: m.flush,
      })),
      // up to 150 ms before the next step: the recording's clock is placed from the time its blocks arrive, which can
      // put the next step's first sound a block (85 ms) early (seen once: a 50 ms sliver of the next note)
      sound: soundAfter(rec, levels, s.t, next - 150),
    };
  }
  writeFileSync(join(outDir, `${name}-report.json`), JSON.stringify(report, null, 1));
  writeFileSync(join(outDir, `${name}-levels.json`), JSON.stringify({ marks: labels.map((l) => [l, steps[l].t]), levels }));
  const expect = EXPECT[name];
  const wantDuration = DURATION_US[name] ?? 500_000;
  const wantLevel = LEVEL[name] ?? DYNAMIC_LEVELS.pp;
  const wantDynamics = name === 'nodynamics' ? [] : [DYNAMIC_LEVELS.pp];
  for (const [label, want] of Object.entries(expect)) {
    const got = report[label];
    const msgs = got?.messages ?? [];
    const pitches = msgs.flatMap((m) => m.notes.map((n) => n.midi)).sort((a, b) => a - b);
    let ok;
    let what;
    if (want === null) {
      ok = msgs.length === 0 && got.sound.peak < 0.001;
      what = 'nothing sent and silence';
    } else {
      const notes = msgs.flatMap((m) => m.notes);
      // Space in a chord symbol: two messages in the tag, both the chord symbol left behind: endEditText ends the
      // edit (PlaybackController's textEditingEnded handler plays a chord symbol), then navigateToTextElement plays it
      const same = msgs.every((m) => JSON.stringify(m.notes.map((n) => n.midi)) === JSON.stringify(msgs[0].notes.map((n) => n.midi)));
      const pitchOk = want === HARMONY ? msgs.length === 2 && same && msgs[0].notes.length >= 3 : want === 'one' ? msgs.length === 1 && notes.length === 1
        : msgs.length === 1 && JSON.stringify(pitches) === JSON.stringify(want);
      const durOk = notes.every((n) => n.durationUs === wantDuration);
      const levelOk = notes.every((n) => n.level === wantLevel)
        && msgs.every((m) => (wantDynamics.length ? m.dynamics.length > 0 && m.dynamics.every((d) => d === wantDynamics[0]) : m.dynamics.length === 0));
      ok = pitchOk && durOk && levelOk && got.sound.peak > 0.001;
      what = `${want === HARMONY ? 'the chord symbol twice (3 or more notes; the end of its edit, then Space)' : want === 'one' ? 'one note' : `MIDI ${want.join(' ')}`}, ${wantDuration / 1000} ms, level ${wantLevel}${wantDynamics.length ? `, score dynamics ${wantDynamics[0]}` : ', no score dynamics'}, and sound`;
    }
    check(`${name}: ${label}: ${what}`, ok,
      `${msgs.length} message(s): ${msgs.map((m) => `[${m.notes.map((n) => `${n.midi}/${n.durationUs / 1000}ms/${n.level}`).join(' ')}] dyn ${JSON.stringify(m.dynamics)}`).join('; ') || '-'}; sound peak ${got?.sound.peak}, ${got?.sound.ms} ms`);
  }
  // How long a single note sounds (the steps of one note), for "Playback duration"
  const single = ['enterD', 'enterE', 'left', 'up', 'click'].map((l) => report[l]?.sound).filter((s) => s && s.peak > 0.001);
  if (single.length) soundMs[name] = single.map((s) => s.ms).sort((a, b) => a - b)[Math.floor(single.length / 2)];
  // "Play preview notes with score dynamics": the pp heard, not only sent (the same notes, softer than at "Natural")
  const loud = ['enterD', 'enterE', 'left', 'up', 'click'].map((l) => report[l]?.sound?.peak).filter((p) => p > 0.001);
  if (loud.length) soundPeak[name] = loud.reduce((n, p) => n + p, 0) / loud.length;
  check(`${name}: no error in the page`, !t.errors.length, t.errors.join(' | '));
  await t.close();
}
if (soundMs.default && soundMs.duration) {
  check('duration: a note is held about 0.4 s longer with 900 ms than with 500 ms',
    soundMs.duration - soundMs.default > 300 && soundMs.duration - soundMs.default < 500,
    `median ${soundMs.default} ms and ${soundMs.duration} ms above half the note's peak`);
}
if (soundPeak.default && soundPeak.nodynamics) {
  check('nodynamics: the notes after the pp are louder without score dynamics', soundPeak.nodynamics > soundPeak.default * 1.2,
    `mean peak ${soundPeak.default.toFixed(4)} (pp) and ${soundPeak.nodynamics.toFixed(4)} (Natural)`);
}

writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
