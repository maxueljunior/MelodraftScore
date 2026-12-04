// Checks the note input in the app (item L9c of docs/LEVE.md) against the real app MuseScore Studio 4.7.6: the 22
// scenarios of item L9a (tools/leve/check-note-input.mjs does them in Node, by the engine's functions) pressed on the
// keyboard in the page built (`npm run build:leve`), in Chromium. As docs/LEVE-REGISTRO.md's L9, decision 13, says:
// recorded.mscz opened, and for each scenario its bars selected and deleted (the bar rests of base.mscz again), then
// its keys, and Esc. The bars are reached with the keyboard too: Esc, Esc, Ctrl+Home, Right and Ctrl+Right to the bar
// (the recorder's `find:N`), and Ctrl+Shift+Right over its bars before Delete. The scenarios' bars are apart, so they
// run one after the other on the same score. Then the score is saved (window.leveDump), opened in the engine in Node,
// and each scenario's bars, exported in MusicXML and described by describe.mjs, are golden.json's.
// Also the time of a note: from the letter's keydown to its page drawn again (a canvas's data-drawn set).
//   node tools/leve/check-note-input-app.mjs [<dist>] [--viewport=1600x1000] [--headed] [<scenario name>…]
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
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
const scenarios = allScenarios.filter((s) => L9A.includes(s.name) && (!wanted.length || wanted.includes(s.name)));
if (!wanted.length && scenarios.length !== 22) throw new Error(`${scenarios.length} scenarios, not 22`);

/** The recorder's keys as Playwright presses them (the app's shortcuts are MuseScore's: shortcuts.xml) */
function keyOf(key) {
  if (/^[1-9.a-gn]$/.test(key)) return key;
  if (key === 'esc') return 'Escape';
  if (key === 'left') return 'ArrowLeft';
  if (key === 'ctrl+z') return 'Control+z';
  if (key === 'delete') return 'Delete';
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
const median = times.length ? times[times.length >> 1] : NaN;
console.log(
  JSON.stringify({
    viewport: `${width}x${height}`,
    scenarios: scenarios.length,
    asTheRealApp: same,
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
