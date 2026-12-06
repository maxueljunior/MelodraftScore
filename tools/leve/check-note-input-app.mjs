// Checks the note input in the app (items L9c, L9d and L9e of docs/LEVE.md) against the real app MuseScore Studio 4.7.6:
// the 36 scenarios (tools/leve/check-note-input.mjs does them in Node, by the engine's functions) pressed on the
// keyboard in the page built (`npm run build:leve`), in Chromium. As docs/LEVE-REGISTRO.md's L9, decision 13, says:
// recorded.mscz opened, and for each scenario its bars selected and deleted (the bar rests of base.mscz again), then
// its keys, and Esc. The bars are reached with the keyboard too: Esc, Esc, Ctrl+Home, Right and Ctrl+Right to the bar
// (the recorder's `find:N`), and Ctrl+Shift+Right over its bars before Delete. The scenarios' bars are apart, so they
// run one after the other on the same score. Then the score is saved (window.leveDump), opened in the engine in Node,
// and each scenario's bars, exported in MusicXML and described by describe.mjs, are golden.json's.
// Also the time of a note: from the letter's keydown to its page drawn again (a canvas's data-drawn set). Item L9e: and
// the slurs, the ties and dots on a selection and W and Q of slurs.json pressed on base.mscz (`bar:N` is Esc, Esc,
// Ctrl+Home and Ctrl+Right N-1 times) save the .mscx the prototype saved with the same keys (slurs.prototype.mscz).
// Item L9f: the 25 tuplet scenarios of tuplets.json in order on base.mscz (Ctrl+2 to Ctrl+9, every other one by the
// toolbar's tuplet menu) give tuplets.golden.json's bars and tuplets.recorded.mscz's .mscx. Item L9g: the 14 scenarios
// of tools/engine-probe/keys/scenarios.json (Delete, Ctrl+C, Ctrl+X and Ctrl+V among them; and Backspace for Delete),
// each in a page of its own on base.mscz, give the .mscx the real app saved (tests/fixtures/edit-keys/). Item L9f2: the 6
// scenarios of tuplets-custom.json (Tuplets > Other...: the dialog filled and OK) give the .mscx the prototype saved.
//   node tools/leve/check-note-input-app.mjs [<dist>] [--viewport=1600x1000] [--headed] [<scenario name>…]
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import { JSDOM } from 'jsdom';
import { chromium } from 'playwright';
import { describeBar } from '../../tests/fixtures/note-input/describe.mjs';
import { startEngine } from './engine.mjs';
import { serve } from './serve.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const fixtures = join(root, 'tests/fixtures/note-input');
const recorded = join(fixtures, 'recorded.mscz');
const golden = JSON.parse(readFileSync(join(fixtures, 'golden.json'), 'utf8'));
const allScenarios = JSON.parse(readFileSync(join(fixtures, 'scenarios.json'), 'utf8'));

const args = process.argv.slice(2);
const option = (name, fallback) => args.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1) ?? fallback;
const dist = resolve(args.find((a) => !a.startsWith('--') && !allScenarios.some((s) => s.name === a)) ?? 'dist-leve');
const wanted = args.filter((a) => allScenarios.some((s) => s.name === a));
const [width, height] = option('--viewport', '1600x1000').split('x').map(Number);

/** The 22 scenarios whose keys are item L9a's (N, Esc, the durations, the dot, the letters, Left, Delete, Undo). */
const L9A = [
  'basics', 'mixed durations', 'dotted', 'whole then quarter', 'overflow ties over the barline', 'whole note from beat 3',
  'overwrite a half with a quarter', 'overwrite quarters with a half', 'move the cursor back', 'closest octave', 'short values',
  'undo', 'delete a selection', 'off-beat notes', '3/4 quarter', '3/4 eighth', '6/8 eighth', '6/8 quarter', '6/8 dotted quarter',
  '2/4 quarter', '2/4 eighth', 'bass clef',
];
/** Item L9d: the 12 whose keys are the rests (0), the accidentals, the arrows up and down (with Ctrl an octave), Shift
 *  and a letter (the chord) and the voices (Ctrl+Alt+2) */
const L9D = [
  'rests', 'rest durations', 'sharp and flat', 'chords', 'chord note below', 'octave up and down', 'semitones',
  'accidental then repeat in the bar', 'key signature applies', 'accidental ends with the bar', 'second voice',
  'second voice from beat 3',
];
/** Item L9e: the 2 whose key is the tie (T) */
const L9E = ['tie', 'tie a chord'];
const scenarios = allScenarios.filter((s) => [...L9A, ...L9D, ...L9E].includes(s.name) && (!wanted.length || wanted.includes(s.name)));
if (!wanted.length && scenarios.length !== 36) throw new Error(`${scenarios.length} scenarios, not 36`);

/** The recorder's keys as Playwright presses them (the app's shortcuts are MuseScore's: shortcuts.xml) */
function keyOf(key) {
  if (/^[1-9.a-gn]$/.test(key)) return key;
  // Item L9e: the tie, the slur, W and Q, and the selection's arrows
  if (/^[stwq]$/.test(key)) return key;
  if (key === 'right') return 'ArrowRight';
  if (key === 'shift+left' || key === 'shift+right') return `Shift+Arrow${key[6].toUpperCase()}${key.slice(7)}`;
  if (key === 'esc') return 'Escape';
  if (key === 'left') return 'ArrowLeft';
  if (key === 'ctrl+z') return 'Control+z';
  if (key === 'delete') return 'Delete';
  // Item L9d (the accidentals on the number pad, as the recorder pressed them; the natural is "=")
  if (key === '0') return '0';
  if (key === 'num+') return 'NumpadAdd';
  if (key === 'num-') return 'NumpadSubtract';
  if (key === 'nat') return 'Equal';
  if (/^shift\+[a-g]$/.test(key)) return `Shift+${key.slice(-1).toUpperCase()}`;
  if (key === 'up' || key === 'down') return `Arrow${key[0].toUpperCase()}${key.slice(1)}`;
  if (key === 'ctrl+up' || key === 'ctrl+down') return `Control+Arrow${key[5].toUpperCase()}${key.slice(6)}`;
  if (/^ctrl\+alt\+[1-4]$/.test(key)) return `Control+Alt+Digit${key.slice(-1)}`;
  // Item L9f: the tuplets
  if (/^ctrl\+[2-9]$/.test(key)) return `Control+${key.slice(-1)}`;
  // Item L9g: the keys of tools/engine-probe/keys/scenarios.json
  const L9G = {
    'ctrl+home': 'Control+Home',
    'ctrl+right': 'Control+ArrowRight',
    'ctrl+y': 'Control+y',
    'ctrl+shift+z': 'Control+Shift+Z',
    'ctrl+c': 'Control+c',
    'ctrl+x': 'Control+x',
    'ctrl+v': 'Control+v',
    'ctrl+a': 'Control+a',
    backspace: 'Backspace',
  };
  if (L9G[key]) return L9G[key];
  // Item L9r: the intervals (Alt and the digit's key, with Shift below), the articulations, flip, the enharmonic
  // spellings and repeat
  if (/^alt\+\d$/.test(key)) return `Alt+Digit${key.slice(-1)}`;
  if (/^alt\+shift\+\d$/.test(key)) return `Alt+Shift+Digit${key.slice(-1)}`;
  if (/^shift\+[svno]$/.test(key)) return `Shift+${key.slice(-1).toUpperCase()}`;
  if (/^[xjr]$/.test(key)) return key;
  if (key === 'ctrl+j') return 'Control+j';
  // Item L9r2: by duration, re-pitch, Insert/overwrite, the notes inserted and the real-time advance
  if (key === 'm') return 'm';
  if (key === 'ctrl+shift+i') return 'Control+Shift+I';
  if (key === 'ctrl+i') return 'Control+i';
  if (/^ctrl\+shift\+[a-g]$/.test(key)) return `Control+Shift+${key.slice(-1).toUpperCase()}`;
  if (key === 'numenter') return 'NumpadEnter';
  // Item L9r3: the other actions on notes
  const L9R3 = {
    'shift+w': 'Shift+W', 'shift+q': 'Shift+Q', 'alt+w': 'Alt+w', 'alt+x': 'Alt+x', 'shift+x': 'Shift+X',
    'ctrl+shift+backspace': 'Control+Shift+Backspace', 'ctrl+shift+delete': 'Control+Shift+Delete',
    'alt+shift+up': 'Alt+Shift+ArrowUp', 'alt+shift+down': 'Alt+Shift+ArrowDown', 'ctrl+shift+up': 'Control+Shift+ArrowUp',
    'ctrl+shift+down': 'Control+Shift+ArrowDown', 'ctrl+alt+0': 'Control+Alt+Digit0', 'ctrl+alt+-': 'Control+Alt+Minus',
    'shift+right': 'Shift+ArrowRight',
  };
  if (L9R3[key]) return L9R3[key];
  // Item L9r4: paste half and double duration, and swap
  const L9R4 = { 'ctrl+shift+q': 'Control+Shift+Q', 'ctrl+shift+w': 'Control+Shift+W', 'ctrl+shift+x': 'Control+Shift+X' };
  if (L9R4[key]) return L9R4[key];
  // Item L9r5: the frets by letters (H, J and K besides A to G), the tablature's durations (Shift and a digit's key) and
  // its rest
  if (/^[hk]$/.test(key)) return key;
  if (/^shift\+\d$/.test(key)) return `Shift+Digit${key.slice(-1)}`;
  if (key === ';') return 'Semicolon';
  // Item L9r6: the next and previous element, and Left with Ctrl
  const L9R6 = { 'alt+right': 'Alt+ArrowRight', 'alt+left': 'Alt+ArrowLeft', 'ctrl+left': 'Control+ArrowLeft' };
  if (L9R6[key]) return L9R6[key];
  // Item L9r12: the keys on the grips of a slur edited
  const L9R12 = { tab: 'Tab', 'shift+tab': 'Shift+Tab', home: 'Home', 'ctrl+shift+left': 'Control+Shift+ArrowLeft', 'ctrl+shift+right': 'Control+Shift+ArrowRight' };
  if (L9R12[key]) return L9R12[key];
  throw new Error(`no key for ${key}`);
}

let failures = 0;
const fail = (message) => {
  failures += 1;
  console.log(`  FAIL ${message}`);
};

const server = await serve(dist, { compress: false, port: 0 });
const browser = await chromium.launch({ headless: !args.includes('--headed') });
const page = await browser.newPage({ locale: 'en-US', viewport: { width, height } });
page.on('pageerror', (error) => fail(`page error: ${error.message}`));
// Without "Hear playback when editing": no sound to download, which would take the status bar (and the time)
await page.addInitScript(() => localStorage.setItem('notavia-playback', JSON.stringify({ hearWhenEditing: false })));
// The time of each letter's answer from the worker (the engine, and the JSON of the pages it laid out again): from the
// keydown to the reply to its "action" message
await page.addInitScript(() => {
  const w = window;
  w.leveReplyTimes = [];
  const asked = new Map();
  const send = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function (message, ...rest) {
    if (message?.type === 'action' && /^note-[a-g]$/.test(message.code) && w.levePressed != null) {
      asked.set(message.id, w.levePressed);
      if (!this.leveTimed) {
        this.leveTimed = true;
        this.addEventListener('message', (event) => {
          const at = asked.get(event.data?.id);
          if (at == null) return;
          asked.delete(event.data.id);
          w.leveReplyTimes.push(performance.now() - at);
        });
      }
    }
    return send.call(this, message, ...rest);
  };
});
await page.goto(server.url);
await page.waitForSelector('body[data-engine="ready"]', { timeout: 120000 });
await page.locator('#file').setInputFiles(recorded);
await page.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown', null, { timeout: 120000 });
// The time of each note: from the letter's keydown to the first page drawn after it
await page.evaluate(() => {
  const w = window;
  w.leveNoteTimes = [];
  let pressed = null;
  addEventListener('keydown', (event) => {
    if (/^[a-g]$/.test(event.key) && !event.ctrlKey && !event.shiftKey && !event.altKey) pressed = w.levePressed = performance.now();
  }, true);
  new MutationObserver(() => {
    if (pressed === null) return;
    w.leveNoteTimes.push(performance.now() - pressed);
    pressed = null;
  }).observe(document.querySelector('.pages'), { subtree: true, attributes: true, attributeFilter: ['data-drawn'] });
});
await page.locator('#score').focus();

const idle = () => page.evaluate(() => window.leveIdle());
const press = async (key) => {
  await page.keyboard.press(key);
  await idle();
};
const status = () => page.locator('#status').textContent();
/** The recorder's `find:N`: Esc, Esc, and bar N selected (a click on it: its range, by Ctrl+Shift+Right from its first chord) */
async function go(bar) {
  await press('Escape');
  await press('Escape');
  await press('Control+Home');
  await press('ArrowRight');
  for (let i = 1; i < bar; i += 1) await press('Control+ArrowRight');
  const said = await status();
  if (!new RegExp(`Measure: ${bar};`).test(said ?? '')) fail(`bar ${bar} not reached: "${said}"`);
  await press('Control+Shift+ArrowRight');
}

const started = Date.now();
for (const scenario of scenarios) {
  console.log(`${scenario.name}  [${scenario.keys}]`);
  // Its bars deleted: the range over them, and Delete
  await go(scenario.bar);
  for (let i = 1; i < scenario.bars; i += 1) await press('Control+Shift+ArrowRight');
  await press('Delete');
  await go(scenario.bar);
  for (const key of scenario.keys.split(' ')) {
    if (key.startsWith('find:')) await go(Number(key.slice(5)));
    else if (/^[a-g]$/.test(key)) {
      // A note: its page drawn again before the next key (its time measured)
      const before = await page.evaluate(() => window.leveNoteTimes.length);
      await press(key);
      await page.waitForFunction((n) => window.leveNoteTimes.length > n, before, { timeout: 10000 }).catch(() => fail(`the note ${key} was not drawn`));
    } else await press(keyOf(key));
    if (key === 'n') {
      const pressed = await page.locator('#notes [data-note="note-input-by-note-name"]').getAttribute('aria-pressed');
      if (pressed !== 'true') fail('after N the toolbar does not mark "Input by note name"');
      if (!(await page.locator('.input-cursor').isVisible())) fail('after N no note input cursor');
    }
    if (/^[1-7]$/.test(key)) {
      const code = ['pad-note-64', 'pad-note-32', 'pad-note-16', 'pad-note-8', 'pad-note-4', 'pad-note-2', 'pad-note-1'][Number(key) - 1];
      if ((await page.locator(`#notes [data-note="${code}"]`).getAttribute('aria-pressed')) !== 'true') fail(`after ${key} the toolbar does not mark ${code}`);
    }
    // Item L9d: the voice's button marked
    if (key === 'ctrl+alt+2' && (await page.locator('#notes [data-note="voice-2"]').getAttribute('aria-pressed')) !== 'true') fail('after Ctrl+Alt+2 the toolbar does not mark voice 2');
    if (key === 'num+' && (await page.locator('#notes [data-note="sharp"]').getAttribute('aria-pressed')) !== 'true') fail('after + the toolbar does not mark the sharp');
  }
  await press('Escape');
  if (await page.locator('.input-cursor').isVisible()) fail('Esc did not end the note input');
}
const keysSeconds = (Date.now() - started) / 1000;
// (the tab, or on a narrow screen the score's name over the tabs' list)
const marked = await page.evaluate(() =>
  [...document.querySelectorAll('[role=tab], button, h1, span')].some((e) => e.checkVisibility() && /^\*recorded/.test(e.textContent.trim())),
);
if (!marked) fail('the score is not marked "not saved"');
const undoTitle = await page.locator('.undo [data-a="action://notation/undo"]').getAttribute('title');

// The score as Save writes it, opened in the engine in Node, its bars in MusicXML
const dump = await page.evaluate(() => window.leveDump());
const times = (await page.evaluate(() => window.leveNoteTimes)).sort((a, b) => a - b);
const replies = (await page.evaluate(() => window.leveReplyTimes)).sort((a, b) => a - b);

// Item L9e: slurs.json on base.mscz, in a page of its own
let slursDump = null;
if (!wanted.length) {
  console.log('the slurs, the ties and the dots on a selection, and W and Q, on base.mscz (item L9e)');
  const second = await browser.newPage({ locale: 'en-US', viewport: { width, height } });
  second.on('pageerror', (error) => fail(`page error: ${error.message}`));
  await second.addInitScript(() => localStorage.setItem('notavia-playback', JSON.stringify({ hearWhenEditing: false })));
  await second.goto(server.url);
  await second.waitForSelector('body[data-engine="ready"]', { timeout: 120000 });
  await second.locator('#file').setInputFiles(join(fixtures, 'base.mscz'));
  await second.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown', null, { timeout: 120000 });
  await second.locator('#score').focus();
  const pressOn = async (key) => {
    await second.keyboard.press(key);
    await second.evaluate(() => window.leveIdle());
  };
  const slurButton = () => second.locator('#notes [data-note="add-slur"]').getAttribute('aria-pressed');
  for (const step of JSON.parse(readFileSync(join(fixtures, 'slurs.json'), 'utf8'))) {
    let slurs = 0;
    for (const key of step.keys.split(' ')) {
      if (key.startsWith('bar:')) {
        await pressOn('Escape');
        await pressOn('Escape');
        await pressOn('Control+Home');
        for (let k = 1; k < Number(key.slice(4)); k += 1) await pressOn('Control+ArrowRight');
        continue;
      }
      await pressOn(keyOf(key));
      // In note input S starts the slur that follows the notes (its button marked), and ends it pressed again
      if (key === 's' && (await second.locator('.input-cursor').isVisible())) {
        slurs += 1;
        if ((await slurButton()) !== String(slurs % 2 === 1)) fail(`${step.name}: after S number ${slurs} the slur's button is ${await slurButton()}`);
      }
    }
    console.log(`  ${step.name}  [${step.keys}]`);
  }
  slursDump = await second.evaluate(() => window.leveDump());
}

// Item L9r: notes-tools.json on base.mscz, in a page of its own: the intervals by Alt and a digit, the articulations and
// flip by the toolbar's buttons where the toolbar shows (on a phone by their keys), the rest by the keys
let toolsDump = null;
let toolsByButton = 0;
if (!wanted.length) {
  console.log('intervals, articulations, flip, enharmonic spelling and repeat on base.mscz (item L9r)');
  const fourth = await browser.newPage({ locale: 'en-US', viewport: { width, height } });
  fourth.on('pageerror', (error) => fail(`page error: ${error.message}`));
  await fourth.addInitScript(() => localStorage.setItem('notavia-playback', JSON.stringify({ hearWhenEditing: false })));
  await fourth.goto(server.url);
  await fourth.waitForSelector('body[data-engine="ready"]', { timeout: 120000 });
  await fourth.locator('#file').setInputFiles(join(fixtures, 'base.mscz'));
  await fourth.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown', null, { timeout: 120000 });
  await fourth.locator('#score').focus();
  const pressOn = async (key) => {
    await fourth.keyboard.press(key);
    await fourth.evaluate(() => window.leveIdle());
  };
  const BUTTONS = { 'shift+o': 'add-marcato', 'shift+v': 'add-sforzato', 'shift+n': 'add-tenuto', 'shift+s': 'add-staccato', x: 'flip' };
  for (const step of JSON.parse(readFileSync(join(fixtures, 'notes-tools.json'), 'utf8'))) {
    for (const key of step.keys.split(' ')) {
      if (key.startsWith('bar:')) {
        await pressOn('Escape');
        await pressOn('Escape');
        await pressOn('Control+Home');
        for (let k = 1; k < Number(key.slice(4)); k += 1) await pressOn('Control+ArrowRight');
        continue;
      }
      const button = BUTTONS[key] && fourth.locator(`#notes [data-note="${BUTTONS[key]}"]`);
      if (button && (await button.isVisible())) {
        await button.click();
        await fourth.evaluate(() => window.leveIdle());
        toolsByButton += 1;
        // In note input an articulation is the next notes', its button marked
        if (key !== 'x' && (await fourth.locator('.input-cursor').isVisible()) && (await button.getAttribute('aria-pressed')) !== 'true') {
          fail(`${step.name}: ${key} in note input, the button not marked`);
        }
        continue;
      }
      await pressOn(keyOf(key));
    }
    console.log(`  ${step.name}  [${step.keys}]`);
  }
  toolsDump = await fourth.evaluate(() => window.leveDump());
}

// Item L9r2: note-methods.json on base.mscz, in a page of its own: by duration (M; the toolbar's button where it shows),
// re-pitch, Insert/overwrite, the notes inserted and the real-time advance by their keys, and the methods without a key
// (`do:`) as their hidden buttons would run them (window.leveCommand); the toolbar marks the method
let methodsDump = null;
let methodsByButton = 0;
if (!wanted.length) {
  console.log('the other note input methods on base.mscz (item L9r2)');
  const fifth = await browser.newPage({ locale: 'en-US', viewport: { width, height } });
  fifth.on('pageerror', (error) => fail(`page error: ${error.message}`));
  await fifth.addInitScript(() => localStorage.setItem('notavia-playback', JSON.stringify({ hearWhenEditing: false })));
  await fifth.goto(server.url);
  await fifth.waitForSelector('body[data-engine="ready"]', { timeout: 120000 });
  await fifth.locator('#file').setInputFiles(join(fixtures, 'base.mscz'));
  await fifth.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown', null, { timeout: 120000 });
  await fifth.locator('#score').focus();
  const pressOn = async (key) => {
    await fifth.keyboard.press(key);
    await fifth.evaluate(() => window.leveIdle());
  };
  const byDuration = fifth.locator('#notes [data-note="note-input-by-duration"]');
  for (const step of JSON.parse(readFileSync(join(fixtures, 'note-methods.json'), 'utf8'))) {
    for (const key of step.keys.split(' ')) {
      if (key.startsWith('bar:')) {
        await pressOn('Escape');
        await pressOn('Escape');
        await pressOn('Control+Home');
        for (let k = 1; k < Number(key.slice(4)); k += 1) await pressOn('Control+ArrowRight');
        continue;
      }
      if (key.startsWith('do:')) {
        if (!(await fifth.evaluate((code) => window.leveCommand(code), key.slice(3)))) fail(`${step.name}: ${key} was not enabled`);
        await fifth.evaluate(() => window.leveIdle());
      } else if (key === 'm' && (await byDuration.isVisible())) {
        await byDuration.click();
        await fifth.evaluate(() => window.leveIdle());
        methodsByButton += 1;
        if ((await fifth.locator('.input-cursor').isVisible()) && (await byDuration.getAttribute('aria-pressed')) !== 'true') {
          fail(`${step.name}: by duration on, its button not marked`);
        }
      } else {
        await pressOn(keyOf(key));
      }
    }
    console.log(`  ${step.name}  [${step.keys}]`);
  }
  methodsDump = await fifth.evaluate(() => window.leveDump());
}

// Item L9r3: notes-more.json on base.mscz and piano-tools.json on piano-base.mscz, each in a page of its own, by their
// keys (Alt++ for the tied note added to the chord where the scenario runs it by its code, once, on the first), and the
// ones without a key (`do:`) by window.leveCommand
const moreDumps = {};
if (!wanted.length) {
  // (item L9r4: paste-more.json with the system's clipboard allowed, so its copies and pastes go through it, clipboard.ts)
  for (const [stepsFile, baseFile] of [['notes-more', 'base.mscz'], ['piano-tools', 'piano-base.mscz'], ['paste-more', 'base.mscz'],
    // (item L9r5: the tablature and the percussion, by their keys)
    ['tab-input', 'tab-base.mscz'], ['drum-input', 'drum-base.mscz'],
    // (item L9r6: the arrows on lyrics, texts and articulations)
    ['text-arrows', 'text-base.mscz'],
    // (item L9r12: the grips of a slur, by their keys)
    ['slur-grips', 'base.mscz'],
    // (item L9r13: with Preferences > Note input's "To previous note entered", as the browser keeps it)
    ['accidentals-previous', 'base.mscz']]) {
    console.log(`the other actions on notes, ${stepsFile}.json (item L9r3)`);
    const systemClipboard = stepsFile === 'paste-more' ? ['clipboard-read', 'clipboard-write'] : [];
    const more = await (await browser.newContext({ locale: 'en-US', viewport: { width, height }, permissions: systemClipboard })).newPage();
    more.on('pageerror', (error) => fail(`page error: ${error.message}`));
    await more.addInitScript(() => localStorage.setItem('notavia-playback', JSON.stringify({ hearWhenEditing: false })));
    if (stepsFile === 'accidentals-previous') {
      await more.addInitScript(() => localStorage.setItem('leve.prefs.app', JSON.stringify({ applyToNextNote: false })));
    }
    await more.goto(server.url);
    await more.waitForSelector('body[data-engine="ready"]', { timeout: 120000 });
    await more.locator('#file').setInputFiles(join(fixtures, baseFile));
    await more.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown', null, { timeout: 120000 });
    await more.locator('#score').focus();
    const pressOn = async (key) => {
      await more.keyboard.press(key);
      await more.evaluate(() => window.leveIdle());
    };
    let byPlus = false;
    for (const step of JSON.parse(readFileSync(join(fixtures, `${stepsFile}.json`), 'utf8'))) {
      for (const key of step.keys.split(' ')) {
        if (key.startsWith('bar:')) {
          await pressOn('Escape');
          await pressOn('Escape');
          await pressOn('Control+Home');
          for (let k = 1; k < Number(key.slice(4)); k += 1) await pressOn('Control+ArrowRight');
        } else if (key === 'do:chord-tie' && !byPlus) {
          // Alt++ (Shift and = on a US keyboard)
          byPlus = true;
          await pressOn('Alt+Shift+Equal');
        } else if (key.startsWith('do:')) {
          if (!(await more.evaluate((code) => window.leveCommand(code), key.slice(3)))) fail(`${step.name}: ${key} was not enabled`);
          await more.evaluate(() => window.leveIdle());
        } else {
          await pressOn(keyOf(key));
        }
      }
      console.log(`  ${step.name}  [${step.keys}]`);
    }
    moreDumps[stepsFile] = await more.evaluate(() => window.leveDump());
    // Item L9r4: the last swap's old selection is on the system's clipboard, in the app's format
    if (systemClipboard.length) {
      const onSystem = await more.evaluate(async () => {
        const items = await navigator.clipboard.read();
        const item = items.find((one) => one.types.includes('web application/x-notavia-musescore'));
        return item ? (await (await item.getType('web application/x-notavia-musescore')).text()).split(String.fromCharCode(10))[0] : null;
      });
      if (!onSystem) fail('paste-more: nothing of the app on the system clipboard');
      else console.log(`  the system clipboard has the app's copy (${onSystem})`);
    }
  }
}

// Item L9f: the 25 tuplet scenarios of tuplets.json one after another on base.mscz, as the recorder pressed them (go()
// as above for `find:N`); every other tuplet chosen from the toolbar's tuplet menu with the mouse, where the toolbar
// shows (on a phone it is hidden: there all by Ctrl+2 to Ctrl+9)
let tupletsDump = null;
const allTuplets = JSON.parse(readFileSync(join(fixtures, 'tuplets.json'), 'utf8'));
const TUPLET_NAMES = ['Duplet', 'Triplet', 'Quadruplet', 'Quintuplet', 'Sextuplet', 'Septuplet', 'Octuplet', 'Nonuplet'];
let byMenu = 0;
if (!wanted.length) {
  console.log('the 25 tuplet scenarios in order on base.mscz (item L9f)');
  const third = await browser.newPage({ locale: 'en-US', viewport: { width, height } });
  third.on('pageerror', (error) => fail(`page error: ${error.message}`));
  await third.addInitScript(() => localStorage.setItem('notavia-playback', JSON.stringify({ hearWhenEditing: false })));
  await third.goto(server.url);
  await third.waitForSelector('body[data-engine="ready"]', { timeout: 120000 });
  await third.locator('#file').setInputFiles(join(fixtures, 'base.mscz'));
  await third.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown', null, { timeout: 120000 });
  await third.locator('#score').focus();
  const pressOn = async (key) => {
    await third.keyboard.press(key);
    await third.evaluate(() => window.leveIdle());
  };
  const goOn = async (bar) => {
    await pressOn('Escape');
    await pressOn('Escape');
    await pressOn('Control+Home');
    await pressOn('ArrowRight');
    for (let i = 1; i < bar; i += 1) await pressOn('Control+ArrowRight');
    await pressOn('Control+Shift+ArrowRight');
  };
  const tupletButton = third.locator('#notes [data-note="tuplet"]');
  let count = 0;
  for (const scenario of allTuplets) {
    await goOn(scenario.bar);
    for (const key of scenario.keys.split(' ')) {
      if (key.startsWith('find:')) await goOn(Number(key.slice(5)));
      else if (/^ctrl\+[2-9]$/.test(key) && (count++ % 2 === 1) && (await tupletButton.isVisible())) {
        // The toolbar's tuplet menu, with the mouse: the keys after it still go to the score
        await tupletButton.click();
        await third.getByRole('menuitem', { name: new RegExp(`^${TUPLET_NAMES[Number(key.slice(-1)) - 2]}`) }).click();
        await third.evaluate(() => window.leveIdle());
        byMenu += 1;
      } else await pressOn(keyOf(key));
    }
    await pressOn('Escape');
    if (await third.locator('.input-cursor').isVisible()) fail(`${scenario.name}: Esc did not end the note input`);
    console.log(`  ${scenario.name}  [${scenario.keys}]`);
  }
  if (await third.locator('dialog[open]').count()) fail('a dialog is open after the tuplets');
  tupletsDump = await third.evaluate(() => window.leveDump());
}

// Item L9f2: Tuplets > Other... (tuplets-custom.json: `other:<actual>:<normal>:<number>:<bracket>`) in order on base.mscz,
// the dialog opened from the toolbar's tuplet menu where the toolbar shows and from the Menu > Add > Tuplets on a phone,
// its spin boxes typed, its radio buttons chosen and OK clicked: the .mscx the prototype saved for the same
// (tuplets-custom.prototype.mscz, tools/leve/run-prototype-keys.mjs)
let customDump = null;
let customDialogs = 0;
if (!wanted.length) {
  console.log('Tuplets > Other... in order on base.mscz (item L9f2)');
  const fourth = await browser.newPage({ locale: 'en-US', viewport: { width, height } });
  fourth.on('pageerror', (error) => fail(`page error: ${error.message}`));
  await fourth.addInitScript(() => localStorage.setItem('notavia-playback', JSON.stringify({ hearWhenEditing: false })));
  await fourth.goto(server.url);
  await fourth.waitForSelector('body[data-engine="ready"]', { timeout: 120000 });
  await fourth.locator('#file').setInputFiles(join(fixtures, 'base.mscz'));
  await fourth.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown', null, { timeout: 120000 });
  await fourth.locator('#score').focus();
  const pressFourth = async (key) => {
    await fourth.keyboard.press(key);
    await fourth.evaluate(() => window.leveIdle());
  };
  const dialog = fourth.locator('#tuplet-dlg');
  const customButton = fourth.locator('#notes [data-note="tuplet"]');
  for (const step of JSON.parse(readFileSync(join(fixtures, 'tuplets-custom.json'), 'utf8'))) {
    for (const key of step.keys.split(' ')) {
      if (key.startsWith('bar:')) {
        await pressFourth('Escape');
        await pressFourth('Escape');
        await pressFourth('Control+Home');
        for (let i = 1; i < Number(key.slice(4)); i += 1) await pressFourth('Control+ArrowRight');
      } else if (key.startsWith('other:')) {
        const [, actual, normal, number, bracket] = key.split(':');
        if (await customButton.isVisible()) {
          await customButton.click();
        } else {
          await fourth.locator('#menu1').click();
          await fourth.getByRole('menuitem', { name: 'Add' }).first().click();
          await fourth.getByRole('menuitem', { name: /^Tuplets/ }).first().click();
        }
        await fourth.getByRole('menuitem', { name: /^Other/ }).first().click();
        await dialog.waitFor();
        await dialog.getByRole('spinbutton').first().fill(actual);
        await dialog.getByRole('spinbutton').nth(1).fill(normal);
        await dialog.locator(`[data-tuplet="number${number}"]`).check();
        await dialog.locator(`[data-tuplet="bracket${bracket}"]`).check();
        await dialog.getByRole('button', { name: 'OK' }).click();
        await dialog.waitFor({ state: 'detached' });
        await fourth.evaluate(() => window.leveIdle());
        customDialogs += 1;
      } else await pressFourth(keyOf(key));
    }
    await pressFourth('Escape');
    console.log(`  ${step.name}  [${step.keys}]`);
  }
  if (await fourth.locator('dialog[open]').count()) fail('a dialog is open after the custom tuplets');
  customDump = await fourth.evaluate(() => window.leveDump());
}

// Item L9g: the 14 scenarios of tools/engine-probe/keys/scenarios.json, each pressed on base.mscz in a page of its own
// (as run-real.ps1 in the real app, each in a new process), and "delete-note" once more with Backspace for Delete
const editScenarios = JSON.parse(readFileSync(join(root, 'tools/engine-probe/keys/scenarios.json'), 'utf8'));
const editDumps = [];
if (!wanted.length) {
  console.log('the 14 scenarios of tools/engine-probe/keys/scenarios.json on base.mscz (item L9g)');
  const runs = [...editScenarios, { name: 'delete-note', keys: editScenarios.find((s) => s.name === 'delete-note').keys.replace('delete', 'backspace'), by: 'Backspace' }];
  for (const scenario of runs) {
    const tab = await browser.newPage({ locale: 'en-US', viewport: { width, height } });
    tab.on('pageerror', (error) => fail(`page error: ${error.message}`));
    await tab.addInitScript(() => localStorage.setItem('notavia-playback', JSON.stringify({ hearWhenEditing: false })));
    await tab.goto(server.url);
    await tab.waitForSelector('body[data-engine="ready"]', { timeout: 120000 });
    await tab.locator('#file').setInputFiles(join(fixtures, 'base.mscz'));
    await tab.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown', null, { timeout: 120000 });
    await tab.locator('#score').focus();
    for (const key of scenario.keys.split(' ').filter(Boolean)) {
      await tab.keyboard.press(keyOf(key));
      await tab.evaluate(() => window.leveIdle());
    }
    console.log(`  ${scenario.name}${scenario.by ? ` (by ${scenario.by})` : ''}  [${scenario.keys}]`);
    editDumps.push({ name: scenario.name, by: scenario.by, mscz: (await tab.evaluate(() => window.leveDump())).mscz });
    await tab.close();
  }
}
await browser.close();
await server.close();

const leve = await startEngine({ quiet: true });
leve.engine.FS.writeFile('/work/app.mscz', Buffer.from(dump.mscz, 'base64'));
if (leve.call('leve_open', 'number', ['string'], ['/work/app.mscz']) !== 1) throw new Error('the score saved does not open');
const { window } = new JSDOM('');
const doc = new window.DOMParser().parseFromString(leve.musicXml(), 'application/xml');
const measures = Array.from(doc.getElementsByTagName('part')[0].getElementsByTagName('measure'));
let same = 0;
for (const scenario of scenarios) {
  const got = measures.slice(scenario.bar - 1, scenario.bar - 1 + scenario.bars).map(describeBar);
  const want = golden[scenario.name];
  if (JSON.stringify(got) !== JSON.stringify(want)) fail(`${scenario.name}: the bars are ${JSON.stringify(got)}, the real app's ${JSON.stringify(want)}`);
  else same += 1;
}
// Item L9e: the slurs' score as the prototype's (the main .mscx, the <eid>s and <linkedTo>s apart, as compare.mjs)
let slursSame = null;
if (slursDump) {
  const mainMscx = (entries) => {
    const name = Object.keys(entries).find((entry) => entry.endsWith('.mscx') && !entry.includes('/'));
    return Buffer.from(entries[name]).toString('utf8').replace(/<eid>[^<]*<\/eid>/g, '<eid/>').replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>');
  };
  const want = mainMscx(unzipSync(readFileSync(join(fixtures, 'slurs.prototype.mscz')))).split('\n');
  const got = mainMscx(unzipSync(Buffer.from(slursDump.mscz, 'base64'))).split('\n');
  slursSame = want.join('\n') === got.join('\n');
  if (!slursSame) {
    const at = want.findIndex((line, i) => line !== got[i]);
    fail(`the slurs: the .mscx differs from the prototype's from line ${at + 1}: ${JSON.stringify(want.slice(at, at + 3))} and ${JSON.stringify(got.slice(at, at + 3))}`);
  }
}
// Item L9f: the tuplets' bars as tuplets.golden.json's, and the .mscx as tuplets.recorded.mscz's (the real app's)
let tupletsSame = null;
let tupletsMscx = null;
if (tupletsDump) {
  const tupletGolden = JSON.parse(readFileSync(join(fixtures, 'tuplets.golden.json'), 'utf8'));
  leve.engine.FS.writeFile('/work/tuplets.mscz', Buffer.from(tupletsDump.mscz, 'base64'));
  if (leve.call('leve_open', 'number', ['string'], ['/work/tuplets.mscz']) !== 1) throw new Error('the tuplets saved do not open');
  const tdoc = new window.DOMParser().parseFromString(leve.musicXml(), 'application/xml');
  const tmeasures = Array.from(tdoc.getElementsByTagName('part')[0].getElementsByTagName('measure'));
  tupletsSame = 0;
  for (const scenario of allTuplets) {
    const got = tmeasures.slice(scenario.bar - 1, scenario.bar - 1 + scenario.bars).map(describeBar);
    if (JSON.stringify(got) !== JSON.stringify(tupletGolden[scenario.name])) fail(`${scenario.name}: the bars are ${JSON.stringify(got)}, the real app's ${JSON.stringify(tupletGolden[scenario.name])}`);
    else tupletsSame += 1;
  }
  const mainMscx = (entries) => {
    const name = Object.keys(entries).find((entry) => entry.endsWith('.mscx') && !entry.includes('/'));
    return Buffer.from(entries[name]).toString('utf8').replace(/<eid>[^<]*<\/eid>/g, '<eid/>').replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>');
  };
  const want = mainMscx(unzipSync(readFileSync(join(fixtures, 'tuplets.recorded.mscz')))).split('\n');
  const got = mainMscx(unzipSync(Buffer.from(tupletsDump.mscz, 'base64'))).split('\n');
  tupletsMscx = want.join('\n') === got.join('\n');
  if (!tupletsMscx) {
    const at = want.findIndex((line, i) => line !== got[i]);
    fail(`the tuplets: the .mscx differs from the real app's from line ${at + 1}: ${JSON.stringify(want.slice(at, at + 3))} and ${JSON.stringify(got.slice(at, at + 3))}`);
  }
}
// Item L9f2: the custom tuplets' .mscx as the prototype's
let customMscx = null;
if (customDump) {
  const mainMscx = (entries) => {
    const name = Object.keys(entries).find((entry) => entry.endsWith('.mscx') && !entry.includes('/'));
    return Buffer.from(entries[name]).toString('utf8').replace(/<eid>[^<]*<\/eid>/g, '<eid/>').replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>');
  };
  const want = mainMscx(unzipSync(readFileSync(join(fixtures, 'tuplets-custom.prototype.mscz')))).split('\n');
  const got = mainMscx(unzipSync(Buffer.from(customDump.mscz, 'base64'))).split('\n');
  customMscx = want.join('\n') === got.join('\n');
  if (!customMscx) {
    const at = want.findIndex((line, i) => line !== got[i]);
    fail(`the custom tuplets: the .mscx differs from the prototype's from line ${at + 1}: ${JSON.stringify(want.slice(at, at + 3))} and ${JSON.stringify(got.slice(at, at + 3))}`);
  }
}
// Item L9r: the intervals, articulations, flip, enharmonics and repeat as the prototype's
let toolsMscx = null;
if (toolsDump) {
  const mainMscx = (entries) => {
    const name = Object.keys(entries).find((entry) => entry.endsWith('.mscx') && !entry.includes('/'));
    return Buffer.from(entries[name]).toString('utf8').replace(/<eid>[^<]*<\/eid>/g, '<eid/>').replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>');
  };
  const want = mainMscx(unzipSync(readFileSync(join(fixtures, 'notes-tools.prototype.mscz')))).split('\n');
  const got = mainMscx(unzipSync(Buffer.from(toolsDump.mscz, 'base64'))).split('\n');
  toolsMscx = want.join('\n') === got.join('\n');
  if (!toolsMscx) {
    const at = want.findIndex((line, i) => line !== got[i]);
    fail(`the intervals and the rest: the .mscx differs from the prototype's from line ${at + 1}: ${JSON.stringify(want.slice(at, at + 3))} and ${JSON.stringify(got.slice(at, at + 3))}`);
  }
}
// Item L9r2: the other methods as the prototype's
let methodsMscx = null;
if (methodsDump) {
  const mainMscx = (entries) => {
    const name = Object.keys(entries).find((entry) => entry.endsWith('.mscx') && !entry.includes('/'));
    return Buffer.from(entries[name]).toString('utf8').replace(/<eid>[^<]*<\/eid>/g, '<eid/>').replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>');
  };
  const want = mainMscx(unzipSync(readFileSync(join(fixtures, 'note-methods.prototype.mscz')))).split('\n');
  const got = mainMscx(unzipSync(Buffer.from(methodsDump.mscz, 'base64'))).split('\n');
  methodsMscx = want.join('\n') === got.join('\n');
  if (!methodsMscx) {
    const at = want.findIndex((line, i) => line !== got[i]);
    fail(`the methods: the .mscx differs from the prototype's from line ${at + 1}: ${JSON.stringify(want.slice(at, at + 3))} and ${JSON.stringify(got.slice(at, at + 3))}`);
  }
}
// Item L9r3: the other actions on notes as the prototype's
const moreMscx = {};
for (const [stepsFile, dump] of Object.entries(moreDumps)) {
  const mainMscx = (entries) => {
    const name = Object.keys(entries).find((entry) => entry.endsWith('.mscx') && !entry.includes('/'));
    return Buffer.from(entries[name]).toString('utf8').replace(/<eid>[^<]*<\/eid>/g, '<eid/>').replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>');
  };
  const want = mainMscx(unzipSync(readFileSync(join(fixtures, `${stepsFile}.prototype.mscz`)))).split('\n');
  const got = mainMscx(unzipSync(Buffer.from(dump.mscz, 'base64'))).split('\n');
  moreMscx[stepsFile] = want.join('\n') === got.join('\n');
  if (!moreMscx[stepsFile]) {
    const at = want.findIndex((line, i) => line !== got[i]);
    fail(`${stepsFile}: the .mscx differs from the prototype's from line ${at + 1}: ${JSON.stringify(want.slice(at, at + 3))} and ${JSON.stringify(got.slice(at, at + 3))}`);
  }
}
// Item L9g: each scenario's .mscx as the real app saved it (tests/fixtures/edit-keys/)
let editSame = null;
if (editDumps.length) {
  const mainMscx = (entries) => {
    const name = Object.keys(entries).find((entry) => entry.endsWith('.mscx') && !entry.includes('/'));
    return Buffer.from(entries[name]).toString('utf8').replace(/<eid>[^<]*<\/eid>/g, '<eid/>').replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>');
  };
  editSame = 0;
  for (const { name, by, mscz } of editDumps) {
    const want = mainMscx(unzipSync(readFileSync(join(root, 'tests/fixtures/edit-keys', `${name}.mscz`)))).split('\n');
    const got = mainMscx(unzipSync(Buffer.from(mscz, 'base64'))).split('\n');
    if (want.join('\n') === got.join('\n')) editSame += 1;
    else {
      const at = want.findIndex((line, i) => line !== got[i]);
      fail(`${name}${by ? ` (by ${by})` : ''}: the .mscx differs from the real app's from line ${at + 1}: ${JSON.stringify(want.slice(at, at + 3))} and ${JSON.stringify(got.slice(at, at + 3))}`);
    }
  }
}
const median = times.length ? times[times.length >> 1] : NaN;
console.log(
  JSON.stringify({
    viewport: `${width}x${height}`,
    scenarios: scenarios.length,
    asTheRealApp: same,
    slursAsThePrototype: slursSame,
    tupletsAsTheRealApp: tupletsSame,
    tupletsMscxAsTheRealApp: tupletsMscx,
    tupletsByMenu: byMenu,
    customTupletsMscxAsThePrototype: customMscx,
    customTupletDialogs: customDialogs,
    editKeysAsTheRealApp: editSame === null ? null : `${editSame} of ${editDumps.length}`,
    notesToolsMscxAsThePrototype: toolsMscx,
    notesToolsByButton: toolsByButton,
    noteMethodsMscxAsThePrototype: methodsMscx,
    noteMethodsByButton: methodsByButton,
    notesMoreMscxAsThePrototype: moreMscx,
    keysSeconds,
    notes: times.length,
    noteMs: { median: Math.round(median * 10) / 10, min: Math.round((times[0] ?? NaN) * 10) / 10, max: Math.round((times.at(-1) ?? NaN) * 10) / 10 },
    replyMs: { median: Math.round(replies[replies.length >> 1] * 10) / 10, max: Math.round((replies.at(-1) ?? NaN) * 10) / 10, count: replies.length },
    undoTitle,
  }),
);
console.log(failures ? `${failures} failures` : `all ${scenarios.length} scenarios as the real app's, pressed on the keyboard in the app`);
// (process.exit with the engine just run aborts in libuv on Windows: the exit code is set, and Node ends by itself)
process.exitCode = failures ? 1 : 0;
