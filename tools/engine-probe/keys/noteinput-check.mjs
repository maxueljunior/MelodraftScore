// Item 2e3b of docs/PARIDADE.md: Preferences > Note input and Percussion, the effect of each option, against the real app.
//
// The real app is run by keys/noteinput-real.ps1, once per case, with the option set in its MuseScore4.ini for that
// run only (the keys and values the web's dialog writes, checked here in "dialog"), the same keys, screenshots, and the
// score saved with Ctrl+S; it leaves them in <real>/<case>. This script does the same on the web, in real Chrome at
// 1600×1000 with a mouse, one browser profile per case with the same lines in the kept MuseScore4.ini, and compares:
//   dialog          Note input and Percussion pages: each option changed and OK; the kept MuseScore4.ini has the real
//                   app's keys with these values; Cancel writes nothing
//   notes, notesprev  "Apply accidentals, augmentation dots, and articulations" (to the next note entered, or to the
//                   previous one) and "Dynamics apply to all voices": N, a quarter, C . D Shift+S E F, Esc, Ctrl+D f;
//                   the saved score against the real app's, file by file
//   durationname, duration, durationcursor  the default input mode (by note name, by duration) and the cursor of the
//                   input by duration (the ruler above the staff, or the usual cursor): 5 5 4 D 6 typed on a selected
//                   rest; the saved score against the real app's, and the ruler's blue above the staff in both apps
//   range, rangeoff "Color notes outside of usable pitch range": a C two octaves over the flute's range, the note's
//                   color in both apps (dark yellow, or black)
//   percdefault, percinput, percnever, percnoclose, perclegacy  Preferences > Percussion on drums.mscz: a drum note
//                   selected, N, Esc, Esc; after each step, whether the Percussion panel (or, with the legacy panel,
//                   the old Drumset tools) is open, in both apps
// Usage: node tools/engine-probe/keys/noteinput-check.mjs <outDir> [<real dir> | -] [case ...]
//        node tools/engine-probe/keys/noteinput-check.mjs <outDir> explore
// Expects `npm run dev:wasm` on port 8091.
import { chromium } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? '.cache/noteinput-check');
const EXPLORE = process.argv[3] === 'explore';
const realDir = !EXPLORE && process.argv[3] && process.argv[3] !== '-' ? resolve(process.argv[3]) : null;
const ALL = ['dialog', 'notes', 'notesprev', 'durationname', 'duration', 'durationcursor', 'range', 'rangeoff',
  'percdefault', 'percinput', 'percnever', 'percnoclose', 'perclegacy'];
const cases = !EXPLORE && process.argv.length > 4 ? process.argv.slice(4) : ALL;
mkdirSync(outDir, { recursive: true });
const WIZARD = resolve('tests/fixtures/editor/real-wizard.mscz');
const DRUMS = resolve('tests/fixtures/playback/drums.mscz');
const BASE = process.env.BASE ?? 'http://localhost:8091/';
const INI_KEY = 'kept-file:/home/web_user/.config/MuseScore/MuseScore4.ini';
const KEPT_WS = 'kept-file:/files/data/workspaces/';
const MARK = '\u0000base64:';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

// The same lines noteinput-real.ps1 gives the real app
const INI = {
  notes: [],
  notesprev: ['[score]', 'addAccidentalDotsArticulationsToNextNoteEntered=false', 'dynamicsApplyToAllVoices=false'],
  durationname: [],
  duration: ['[score]', 'defaultInputMethod=BY_DURATION'],
  durationcursor: ['[score]', 'defaultInputMethod=BY_DURATION', '[ui]', 'canvas\\useNoteInputCursorInInputByDuration=true'],
  range: [],
  rangeoff: ['[score]', 'note\\warnPitchRange=false'],
  percdefault: [],
  percinput: ['[ui]', 'percussionPanelAutoShowMode=1'],
  percnever: ['[ui]', 'percussionPanelAutoShowMode=2'],
  percnoclose: ['[ui]', 'autoClosePercussionPanel=false'],
  perclegacy: ['[ui]', 'useNewPercussionPanel=false'],
};
const iniText = (lines) => (lines.length ? `${lines.join('\n')}\n` : '');

// The same keys as noteinput-real.ps1 (Playwright's names)
const STEPS = {
  notes: [['type', 'c.d'], ['key', 'Shift+S'], ['type', 'ef'], ['key', 'Escape'], ['wait', 500], ['key', 'Control+d'], ['wait', 800],
    ['type', 'f'], ['key', 'Escape'], ['key', 'Escape'], ['wait', 500]],
  duration: [['type', '554'], ['type', 'd'], ['type', '6'], ['wait', 500], ['shot', 'cursor'], ['key', 'Escape'], ['wait', 500]],
  range: [['type', 'c'], ['key', 'Control+ArrowUp'], ['key', 'Control+ArrowUp'], ['key', 'Escape'], ['wait', 300], ['key', 'Escape'], ['wait', 800], ['shot', 'range']],
};

// Places on the web, 1600×1000
const POS = {
  rest: [721, 375], // real-wizard.mscz: the Flute's first rest (as keys/editor/keys-web.txt)
  drumNote: [701, 397], // drums.mscz: the first bass drum note (as keys/bottom-panels-check.mjs)
  edit: [60, 55],
  preferences: [117, 509],
  noteInputPage: [440, 393],
  percussionPage: [440, 573], // since item 2e4c (MIDI mappings, after Audio & MIDI), 36 px lower
  inputMode: [934, 297],
  applyTo: [934, 339],
  durationCursor: [934, 381],
  // the Note input page scrolled to its end (six wheel turns of 200)
  onlyThisVoice: [621, 515],
  neverAutofill: [621, 616],
  colorOutOfRange: [621, 717],
  whenInputting: [621, 354],
  closeAuto: [621, 422],
  legacy: [628, 523],
  ok: [1009, 824],
  cancel: [1153, 824],
};
// Boxes compared in both apps' screenshots: above the Flute's first measure (the ruler of the input by duration), the
// Flute's first measure and the space above it (the note out of range), and the strip above the status bar (the
// old Drumset tools, 64 px)
const BOX = {
  web: { ruler: [690, 322, 790, 362], range: [680, 300, 800, 420], strip: [0, 905, 1600, 968] },
  real: { ruler: [800, 395, 900, 437], range: [800, 300, 1000, 500], strip: [0, 930, 1938, 998] },
};

const browser = await chromium.launch({
  channel: 'chrome',
  headless: process.env.HEADED !== '1',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

// A page that only decodes PNGs (both apps' screenshots) into pixels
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
const count = (img, [x0, y0, x1, y1], test) => {
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * img.width + x) * 4;
    if (test(img.data[i], img.data[i + 1], img.data[i + 2])) n++;
  }
  return n;
};
// The selection's and the ruler's blue; the dark yellow of a note out of the amateur range (#7f7f00 in the score's
// colors, MScore::dropTargetColor's neighbour; anything clearly yellow-brown); the pads of the percussion panel
const isBlue = (r, g, b) => b > 150 && b - r > 80;
const isYellow = (r, g, b) => r > 90 && g > 90 && b < 60 && Math.abs(r - g) < 50;
const isPad = (r, g, b) => Math.abs(r - 151) < 8 && Math.abs(g - 196) < 8 && Math.abs(b - 237) < 8;
const differs = (a, b, [x0, y0, x1, y1]) => {
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * a.width + x) * 4;
    if (Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]) > 60) n++;
  }
  return n;
};
const realShot = async (name, shot) => {
  if (!realDir) return null;
  const file = join(realDir, name, `${shot}.png`);
  return existsSync(file) ? pixels(readFileSync(file)) : null;
};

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
// The Flute's first measure in a saved score: what it has, for the record
function firstMeasure(path) {
  const mscx = loadScore(path)['score.mscx'];
  const m = mscx.match(/<Measure>[\s\S]*?<\/Measure>/);
  return m ? m[0].replace(/<eid\/>/g, '').replace(/\s+/g, ' ').slice(0, 1500) : '';
}

// One browser profile with these lines in the kept MuseScore4.ini, the page loaded and the score open
async function open(name, lines, score) {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, locale: 'en-US', acceptDownloads: true });
  await context.addInitScript(({ key, text }) => {
    try {
      if (text && !localStorage.getItem(key)) localStorage.setItem(key, text);
    } catch (e) {
      // no storage
    }
    delete window.showSaveFilePicker;
    window.showSaveFilePicker = undefined;
  }, { key: INI_KEY, text: iniText(lines) });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE, { waitUntil: 'commit' });
  await page.locator('#open:not([disabled])').waitFor({ timeout: 180_000 });
  await page.waitForTimeout(1500);
  await page.locator('#file').setInputFiles(score);
  await page.waitForFunction((n) => document.querySelector('#status').textContent === n, basename(score), { timeout: 60_000 });
  await page.waitForTimeout(3000);
  return {
    page, errors, context,
    async shot(shot) {
      const png = await page.screenshot({ path: join(outDir, `${name}-${shot}.png`), scale: 'css' });
      return pixels(png);
    },
    async click([x, y], wait = 600) {
      await page.mouse.click(x, y);
      await page.waitForTimeout(wait);
    },
    async run(steps) {
      const shots = {};
      for (const [kind, arg] of steps) {
        if (kind === 'type') await page.keyboard.type(arg, { delay: 60 });
        else if (kind === 'key') await page.keyboard.press(arg);
        else if (kind === 'wait') await page.waitForTimeout(arg);
        else if (kind === 'shot') shots[arg] = await this.shot(arg);
        if (kind === 'type' || kind === 'key') await page.waitForTimeout(250);
      }
      return shots;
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
    // The bottom tabs of the notation page in the kept Default workspace (item 2f7c)
    async bottomTabs() {
      const value = await page.evaluate((k) => localStorage.getItem(k), `${KEPT_WS}Default.mws`);
      if (!value) return [];
      const bytes = value.startsWith(MARK) ? Buffer.from(value.slice(MARK.length), 'base64') : Buffer.from(value);
      const states = JSON.parse(strFromU8(unzipSync(new Uint8Array(bytes)).ui_states ?? new Uint8Array()) || '{}');
      return states.Notation ? (JSON.parse(states.Notation).webPanels?.bottomTabs ?? []) : [];
    },
    close: () => context.close(),
  };
}

if (EXPLORE) {
  const t = await open('explore-duration', INI.duration, WIZARD);
  await t.click(POS.rest, 300);
  await t.run(STEPS.duration);
  await t.close();
  const r = await open('explore-range', [], WIZARD);
  await r.click(POS.rest, 300);
  await r.page.keyboard.press('n');
  await r.page.waitForTimeout(300);
  await r.run(STEPS.range);
  await r.click(POS.edit, 800);
  await r.click(POS.preferences, 3000);
  await r.click(POS.noteInputPage, 1500);
  await r.shot('prefs-top');
  for (let i = 0; i < 6; i++) {
    await r.page.mouse.move(900, 600);
    await r.page.mouse.wheel(0, 200);
    await r.page.waitForTimeout(150);
  }
  await r.page.waitForTimeout(800);
  await r.shot('prefs-scrolled');
  await r.close();
  const d = await open('explore-drums', INI.perclegacy, DRUMS);
  await d.shot('00-open');
  await d.click(POS.drumNote, 1500);
  await d.page.keyboard.press('n');
  await d.page.waitForTimeout(1500);
  await d.shot('02-input');
  await d.close();
  await browser.close();
  process.exit(0);
}

const PERC_EXPECT = {
  // After: the note selected, N, Esc (note input ends, the note still selected), Esc (nothing selected); from the real
  // app's screenshots (noteinput-real.ps1, read by eye and by the pads' blue below): P the Percussion panel open,
  // D the old Drumset tools open, - neither
  percdefault: ['P', 'P', 'P', '-'],
  percinput: ['-', 'P', '-', '-'],
  percnever: ['-', '-', '-', '-'],
  percnoclose: ['P', 'P', 'P', 'P'],
  perclegacy: ['-', 'D', '-', '-'],
};
const PERC_SHOTS = ['01-select', '02-input', '03-esc', '04-none'];

for (const name of cases) {
  console.log(`--- ${name}`);
  if (name === 'dialog') {
    const t = await open(name, [], WIZARD);
    const openPage = async (pagePos) => {
      await t.click(POS.edit, 800);
      await t.click(POS.preferences, 3000);
      await t.click(pagePos, 1500);
    };
    const choose = async (pos, downs) => {
      await t.click(pos, 800);
      for (let i = 0; i < downs; i++) await t.page.keyboard.press('ArrowDown');
      await t.page.keyboard.press('Enter');
      await t.page.waitForTimeout(500);
    };
    // Cancel: nothing written
    await openPage(POS.noteInputPage);
    await choose(POS.inputMode, 1);
    await t.click(POS.cancel, 1500);
    check('dialog: Cancel writes nothing', !(await t.keptIni()).includes('defaultInputMethod'), JSON.stringify(await t.keptIni()));
    // Note input: the three lists at the top changed, OK
    await openPage(POS.noteInputPage);
    await choose(POS.inputMode, 1);
    await choose(POS.applyTo, 1);
    await choose(POS.durationCursor, 1);
    await t.page.screenshot({ path: join(outDir, 'dialog-noteinput.png'), scale: 'css' });
    // The page scrolled to its end: "Only the voice they are applied to", "Never autofill fretboard diagrams…",
    // "Color notes outside of usable pitch range" off
    for (let i = 0; i < 6; i++) {
      await t.page.mouse.move(900, 600);
      await t.page.mouse.wheel(0, 200);
      await t.page.waitForTimeout(150);
    }
    await t.page.waitForTimeout(800);
    await t.click(POS.onlyThisVoice);
    await t.click(POS.neverAutofill);
    await t.click(POS.colorOutOfRange);
    await t.page.screenshot({ path: join(outDir, 'dialog-noteinput-end.png'), scale: 'css' });
    await t.click(POS.ok, 1500);
    let ini = await t.keptIni();
    check('dialog: Note input writes the keys given to the real app ([score] defaultInputMethod=BY_DURATION, addAccidentalDotsArticulationsToNextNoteEntered=false, dynamicsApplyToAllVoices=false, note\\warnPitchRange=false; [ui] canvas\\useNoteInputCursorInInputByDuration=true)',
      /\[score\][^[]*defaultInputMethod=BY_DURATION/.test(ini) && /\[score\][^[]*addAccidentalDotsArticulationsToNextNoteEntered=false/.test(ini)
      && /\[score\][^[]*dynamicsApplyToAllVoices=false/.test(ini) && /\[score\][^[]*note\\warnPitchRange=false/.test(ini)
      && /\[ui\][^[]*canvas\\useNoteInputCursorInInputByDuration=true/.test(ini), JSON.stringify(ini));
    check('dialog: "Never autofill fretboard diagrams" writes [score] fretboardDiagramsAutoUpdate=false',
      /\[score\][^[]*fretboardDiagramsAutoUpdate=false/.test(ini), JSON.stringify(ini));
    // Percussion: "When inputting notation…", "Close the panel automatically" off, the legacy panel on, OK
    await openPage(POS.percussionPage);
    await t.click(POS.whenInputting);
    await t.click(POS.closeAuto);
    await t.page.screenshot({ path: join(outDir, 'dialog-percussion.png'), scale: 'css' });
    await t.click(POS.legacy);
    await t.click(POS.ok, 1500);
    ini = await t.keptIni();
    check('dialog: Percussion writes the keys given to the real app ([ui] percussionPanelAutoShowMode=1, autoClosePercussionPanel=false, useNewPercussionPanel=false)',
      /\[ui\][^[]*percussionPanelAutoShowMode=1/.test(ini) && /\[ui\][^[]*autoClosePercussionPanel=false/.test(ini)
      && /\[ui\][^[]*useNewPercussionPanel=false/.test(ini), JSON.stringify(ini));
    check('dialog: no error in the page', !t.errors.length, t.errors.join(' | '));
    await t.close();
    continue;
  }

  if (name.startsWith('perc')) {
    const t = await open(name, INI[name], DRUMS);
    const base = await t.shot('00-open');
    const realBase = await realShot(name, '00-open');
    const seen = [];
    const realSeen = [];
    for (const [i, shot] of PERC_SHOTS.entries()) {
      if (i === 0) await t.click(POS.drumNote, 1500);
      else {
        await t.page.keyboard.press(i === 1 ? 'n' : 'Escape');
        await t.page.waitForTimeout(1500);
      }
      const img = await t.shot(shot);
      const tabs = await t.bottomTabs();
      const pads = count(img, [0, 500, 1600, 1000], isPad);
      const strip = differs(base, img, BOX.web.strip);
      seen.push(tabs.includes('percussionPanel') ? 'P' : strip > 400 ? 'D' : '-');
      console.log(`      web ${shot}: tabs ${JSON.stringify(tabs)}, pad pixels ${pads}, strip ${strip}`);
      const real = await realShot(name, shot);
      if (real && realBase) {
        const rPads = count(real, [0, 600, real.width, real.height - 40], isPad);
        const rStrip = differs(realBase, real, BOX.real.strip);
        realSeen.push(rPads > 5000 ? 'P' : rStrip > 400 ? 'D' : '-');
        console.log(`      real ${shot}: pad pixels ${rPads}, strip ${rStrip}`);
      }
    }
    const want = PERC_EXPECT[name];
    check(`${name}: after a note selected, N, Esc, Esc: ${want.join(' ')} (P Percussion panel, D Drumset tools)`,
      seen.join(' ') === want.join(' ') && (!realSeen.length || realSeen.join(' ') === want.join(' ')),
      `web ${seen.join(' ')}; real ${realSeen.length ? realSeen.join(' ') : 'none'}`);
    check(`${name}: no error in the page`, !t.errors.length, t.errors.join(' | '));
    await t.close();
    continue;
  }

  const t = await open(name, INI[name], WIZARD);
  await t.click(POS.rest, 300);
  let shots = {};
  if (name.startsWith('notes')) {
    await t.page.keyboard.press('n');
    await t.page.waitForTimeout(300);
    await t.page.keyboard.type('5');
    await t.page.waitForTimeout(250);
    await t.run(STEPS.notes);
    await t.shot('notes');
  } else if (name.startsWith('duration')) {
    shots = await t.run(STEPS.duration);
  } else {
    await t.page.keyboard.press('n');
    await t.page.waitForTimeout(300);
    await t.page.keyboard.type('5');
    await t.page.waitForTimeout(250);
    shots = await t.run(STEPS.range);
  }

  if (!name.startsWith('range')) {
    const saved = await t.save(`${name}.mscz`);
    const realFile = realDir && join(realDir, name, 'real-wizard.mscz');
    if (saved) console.log(`      web's first measure: ${firstMeasure(saved).slice(0, 600)}`);
    if (saved && realFile && existsSync(realFile)) {
      const differ = compareScores(realFile, saved);
      check(`${name}: the saved score is the real app's (but the thumbnail)`, !differ.length, differ.join(' / ') || 'identical');
    } else check(`${name}: saved`, Boolean(saved), saved ? 'no real file to compare' : 'no download');
  }
  if (name.startsWith('duration')) {
    const web = count(shots.cursor, BOX.web.ruler, isBlue);
    const realImg = await realShot(name, 'cursor');
    const real = realImg ? count(realImg, BOX.real.ruler, isBlue) : null;
    const ruler = name === 'duration';
    check(`${name}: ${ruler ? 'the ruler above the staff' : 'no ruler above the staff'} (real app: the same)`,
      (web > 20) === ruler && (real === null || (real > 20) === ruler), `blue pixels above the staff: web ${web}, real ${real ?? 'none'}`);
  }
  if (name.startsWith('range')) {
    const web = count(shots.range, BOX.web.range, isYellow);
    const realImg = await realShot(name, 'range');
    const real = realImg ? count(realImg, BOX.real.range, isYellow) : null;
    const colored = name === 'range';
    check(`${name}: the note out of range is ${colored ? 'dark yellow' : 'black'} (real app: the same)`,
      (web > 20) === colored && (real === null || (real > 20) === colored), `yellow pixels: web ${web}, real ${real ?? 'none'}`);
  }
  check(`${name}: no error in the page`, !t.errors.length, t.errors.join(' | '));
  await t.close();
}

writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 1));
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
