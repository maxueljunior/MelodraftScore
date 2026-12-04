// Checks writing by touch (item L9i of docs/LEVE.md), in the page built (`npm run build:leve`), in Chromium with a
// touch screen (hasTouch, isMobile) on a tablet (820x1180) and a phone (390x844):
//  1. The 36 scenarios of the real app (tests/fixtures/note-input/scenarios.json: items L9a, L9d and L9e) on
//     recorded.mscz, each key a tap on a button: N and Esc the pencil (on a phone the playback toolbar's, on a tablet
//     the note input toolbar's "Input by note name"), the durations, the dot, the accidentals, the voice and the tie on
//     the note input toolbar, and the letters, the rest (0), the chord key (Shift and a letter), the arrows, the octave,
//     Delete and Undo on the touch keys (Undo on a tablet is the toolbar's). The bars of each scenario are reached by
//     the keyboard as tools/leve/check-note-input-app.mjs reaches them (the recorder's `find:N` was a click on the bar),
//     and deleted by the touch keys' Delete. The score saved, opened in the engine in Node: each scenario's bars, in
//     MusicXML, are golden.json's (the real app's).
//  2. The finger on the staff, as the desktop's click (put-note) and right button (remove-note, item L9h): on
//     recorded.mscz in note input, each notehead a new chord would put back the same (leve_action_heads, as
//     check-note-click.mjs; voices 1 and 2), from the last to the first: either its duration halved on the toolbar and
//     a tap on its middle (the chord replaced by a shorter one), or its own duration and the finger held on it (a rest
//     there), at 100%. Each finger sends one action, a put-note without Shift nor Ctrl or a remove-note, at its
//     notehead's middle, and edits; the same actions on those points in Node, by the engine's functions, save the same
//     .mscx. And a drag in note input scrolls the score and writes nothing.
// Pictures of each screen go to .cache/leve/l9i/ (outside Git).
//   node tools/leve/check-note-touch.mjs [<dist>] [--viewport=820x1180] [--finger] [--headed] [<scenario name>…]
import { mkdirSync, readFileSync } from 'node:fs';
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
const shots = join(root, '.cache/leve/l9i');
mkdirSync(shots, { recursive: true });

const args = process.argv.slice(2);
const option = (name, fallback) => args.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1) ?? fallback;
const dist = resolve(args.find((a) => !a.startsWith('--') && !allScenarios.some((s) => s.name === a)) ?? 'dist-leve');
const wanted = args.filter((a) => allScenarios.some((s) => s.name === a));
const viewports = (option('--viewport', '') ? [option('--viewport', '')] : ['820x1180', '390x844']).map((v) => v.split('x').map(Number));

/** The scenarios of items L9a (22) and L9d (12), and the two of L9e (the tie) */
const L9A = [
  'basics', 'mixed durations', 'dotted', 'whole then quarter', 'overflow ties over the barline', 'whole note from beat 3',
  'overwrite a half with a quarter', 'overwrite quarters with a half', 'move the cursor back', 'closest octave', 'short values',
  'undo', 'delete a selection', 'off-beat notes', '3/4 quarter', '3/4 eighth', '6/8 eighth', '6/8 quarter', '6/8 dotted quarter',
  '2/4 quarter', '2/4 eighth', 'bass clef',
];
const L9D = [
  'rests', 'rest durations', 'sharp and flat', 'chords', 'chord note below', 'octave up and down', 'semitones',
  'accidental then repeat in the bar', 'key signature applies', 'accidental ends with the bar', 'second voice',
  'second voice from beat 3',
];
const L9E = ['tie', 'tie a chord'];
/** --finger: only part 2 */
const fingerOnly = args.includes('--finger');
const scenarios = fingerOnly ? [] : allScenarios.filter((s) => [...L9A, ...L9D, ...L9E].includes(s.name) && (!wanted.length || wanted.includes(s.name)));
if (!wanted.length && !fingerOnly && scenarios.length !== 36) throw new Error(`${scenarios.length} scenarios, not 36`);

const PADS = ['pad-note-64', 'pad-note-32', 'pad-note-16', 'pad-note-8', 'pad-note-4', 'pad-note-2', 'pad-note-1'];
/** The keys the touch keys have (the others are the note input toolbar's buttons) */
const KEYS = {
  '0': '[data-a="rest"]',
  up: '[data-a="pitch-up"]',
  down: '[data-a="pitch-down"]',
  'ctrl+up': '[data-a="pitch-up-octave"]',
  'ctrl+down': '[data-a="pitch-down-octave"]',
  left: '[data-a="notation-move-left"]',
  delete: '[data-a="action://notation/delete"]',
};
const BAR = { '.': 'pad-dot', 'num+': 'sharp', 'num-': 'flat', nat: 'nat', 'ctrl+alt+2': 'voice-2', t: 'tie' };

let failures = 0;
const fail = (message) => {
  failures += 1;
  console.log(`  FAIL ${message}`);
};

/** The score's main .mscx, the <eid>s and <linkedTo>s apart (as tools/engine-probe/keys/compare.mjs) */
function mainMscx(bytes) {
  const entries = unzipSync(bytes);
  const name = Object.keys(entries).find((entry) => entry.endsWith('.mscx') && !entry.includes('/'));
  return Buffer.from(entries[name]).toString('utf8').replace(/<eid>[^<]*<\/eid>/g, '<eid/>').replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>');
}
/** A beam saved with nothing but its <eid>: a chord put anew is beamed again with a generated beam, not written
 *  (check-note-click.mjs, BARE_BEAM). Counted, not compared. */
const BARE_BEAM = /\n *<Beam>\n *<eid\/>\n *<\/Beam>(?=\n)/g;
function sameMscx(label, want, got) {
  if (want === got) return true;
  const lost = (want.match(BARE_BEAM)?.length ?? 0) - (got.match(BARE_BEAM)?.length ?? 0);
  if (lost !== 0 && want.replace(BARE_BEAM, '') === got.replace(BARE_BEAM, '')) {
    console.log(`  ${label}: the same, but for ${Math.abs(lost)} beams saved bare (only their <eid>)`);
    return true;
  }
  const a = want.split('\n');
  const b = got.split('\n');
  const at = a.findIndex((line, i) => line !== b[i]);
  fail(`${label}: the .mscx differs from line ${at + 1}: ${JSON.stringify(a.slice(at, at + 3))} and ${JSON.stringify(b.slice(at, at + 3))}`);
  return false;
}

const leve = await startEngine({ quiet: true });
const { engine, call } = leve;
const text = (pointer) => {
  const value = pointer ? engine.UTF8ToString(pointer) : null;
  if (pointer) call('leve_free', null, ['number'], [pointer]);
  return value;
};
const engineAction = (code, actionArgs = '') =>
  JSON.parse(text(call('leve_action', 'number', ['string', 'string', 'string', 'string'], [code, actionArgs, '', '-'])) ?? 'null');
const savedMscx = () => {
  if (call('leve_save_mscz', 'number', ['string'], ['/work/check.mscz']) !== 1) throw new Error('could not save');
  return mainMscx(engine.FS.readFile('/work/check.mscz'));
};
// The noteheads of part 2, and the actions on them (the same for every screen)
leve.open(recorded);
const heads = JSON.parse(text(call('leve_action_heads', 'number')))
  .filter((h) => !h.why && h.dots <= 1 && PADS.includes(h.pad) && h.voice <= 1)
  .reverse();
const fingerOps = heads.map((h, i) => {
  const shorter = PADS[PADS.indexOf(h.pad) - 1];
  // A tap with the duration halved (when the toolbar has it), else the finger held with its own
  return i % 2 === 0 && shorter ? { h, pad: shorter, tap: true } : { h, pad: h.pad, tap: false };
});

const server = await serve(dist, { compress: false, port: 0 });
const browser = await chromium.launch({ headless: !args.includes('--headed') });
const summary = [];

for (const [width, height] of viewports) {
  const screen = `${width}x${height}`;
  console.log(`--- ${screen}, touch`);
  const context = await browser.newContext({ locale: 'en-US', viewport: { width, height }, hasTouch: true, isMobile: true });
  await context.addInitScript(() => localStorage.setItem('notavia-playback', JSON.stringify({ hearWhenEditing: false })));
  // The note input's actions the page sends to the engine worker (part 2 sees the points the finger gave)
  await context.addInitScript(() => {
    const w = window;
    w.leveSent = [];
    const send = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...rest) {
      if (message?.type === 'action') {
        const sent = [message.code, message.args ?? '', null];
        w.leveSent.push(sent);
        // (and whether the engine's answer says it edited)
        const worker = this;
        const answer = (event) => {
          if (event.data?.id !== message.id) return;
          worker.removeEventListener('message', answer);
          sent[2] = !!event.data.result?.edit;
        };
        worker.addEventListener('message', answer);
      }
      return send.call(this, message, ...rest);
    };
  });
  const open = async (file) => {
    const page = await context.newPage();
    page.on('pageerror', (error) => fail(`${screen}: page error: ${error.message}`));
    await page.goto(server.url);
    await page.waitForSelector('body[data-engine="ready"]', { timeout: 120000 });
    await page.locator('#file').setInputFiles(file);
    await page.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown', null, { timeout: 120000 });
    return page;
  };

  // 1. The scenarios by the buttons
  const page = await open(recorded);
  const coarse = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
  if (!coarse) fail(`${screen}: the touch screen is not "pointer: coarse"`);
  const idle = () => page.evaluate(() => window.leveIdle());
  const press = async (key) => {
    await page.keyboard.press(key);
    await idle();
  };
  let taps = 0;
  const tap = async (locator, what) => {
    if (!(await locator.isVisible())) fail(`${screen}: ${what} is not shown`);
    await locator.tap();
    taps += 1;
    await idle();
  };
  const status = () => page.locator('#status').textContent();
  const cursor = page.locator('.input-cursor');
  const keys = page.locator('#note-keys');
  const pencil = page.locator('.tp [data-a="note-input"]');
  const byName = page.locator('#notes [data-note="note-input-by-note-name"]');
  const chordKey = page.locator('#chord-mode');
  /** N and Esc: the pencil of the phone's playback toolbar, or the note input toolbar's "Input by note name" */
  const toggleInput = async () => ((await pencil.isVisible()) ? tap(pencil, 'the pencil') : tap(byName, 'Input by note name'));
  const chord = async (on) => {
    if ((await chordKey.getAttribute('aria-pressed')) !== String(on)) await tap(chordKey, 'the chord key');
  };
  /** The recorder's `find:N`, by the keyboard (as check-note-input-app.mjs) */
  const go = async (bar) => {
    await page.locator('#score').focus();
    await press('Escape');
    await press('Escape');
    await press('Control+Home');
    await press('ArrowRight');
    for (let i = 1; i < bar; i += 1) await press('Control+ArrowRight');
    const said = await status();
    if (!new RegExp(`Measure: ${bar};`).test(said ?? '')) fail(`${screen}: bar ${bar} not reached: "${said}"`);
    await press('Control+Shift+ArrowRight');
  };
  await page.locator('#score').focus();
  const started = Date.now();
  let shotInput = false;
  for (const scenario of scenarios) {
    console.log(`${scenario.name}  [${scenario.keys}]`);
    await go(scenario.bar);
    for (let i = 1; i < scenario.bars; i += 1) await press('Control+Shift+ArrowRight');
    // The touch keys are there with a selection, and their Delete deletes the bars
    await tap(keys.locator(KEYS.delete), 'Delete on the touch keys');
    await go(scenario.bar);
    for (const key of scenario.keys.split(' ')) {
      if (key.startsWith('find:')) await go(Number(key.slice(5)));
      else if (key === 'n' || key === 'esc') await toggleInput();
      else if (/^[1-7]$/.test(key)) await tap(page.locator(`#notes [data-note="${PADS[Number(key) - 1]}"]`), PADS[Number(key) - 1]);
      else if (/^(shift\+)?[a-g]$/.test(key)) {
        await chord(key.startsWith('shift+'));
        await tap(keys.locator(`[data-key="${key.slice(-1)}"]`), `the key ${key.slice(-1).toUpperCase()}`);
      } else if (KEYS[key]) await tap(keys.locator(KEYS[key]), key);
      else if (BAR[key]) await tap(page.locator(`#notes [data-note="${BAR[key]}"]`), BAR[key]);
      else if (key === 'ctrl+z') await tap(page.locator('[data-a="action://notation/undo"]:visible').first(), 'Undo');
      else throw new Error(`no button for ${key}`);
      if (key === 'n') {
        if (!(await cursor.isVisible())) fail(`${screen}: after N no note input cursor`);
        if (!(await keys.isVisible())) fail(`${screen}: in note input the touch keys are not shown`);
        if ((await byName.getAttribute('aria-pressed')) !== 'true') fail(`${screen}: after N the toolbar does not mark "Input by note name"`);
      }
      if (key === 'ctrl+alt+2' && (await page.locator('#notes [data-note="voice-2"]').getAttribute('aria-pressed')) !== 'true') fail(`${screen}: voice 2 not marked`);
      if (key === 'num+' && (await page.locator('#notes [data-note="sharp"]').getAttribute('aria-pressed')) !== 'true') fail(`${screen}: the sharp not marked`);
      if (key.startsWith('shift+') && !(await keys.evaluate((k) => k.hasAttribute('data-chord')))) fail(`${screen}: the chord key does not mark the letters`);
      if (key.startsWith('shift+') && scenario.name === 'chords' && !shotInput) {
        shotInput = true;
        await page.screenshot({ path: join(shots, `${screen}-chord.png`) });
      }
    }
    await chord(false);
    if (await cursor.isVisible()) await toggleInput();
    if (await cursor.isVisible()) fail(`${screen}: ${scenario.name}: the pencil did not end the note input`);
  }
  const seconds = (Date.now() - started) / 1000;
  const dump = await page.evaluate(() => window.leveDump());
  await page.close();

  // The bars, in Node
  leve.engine.FS.writeFile('/work/app.mscz', Buffer.from(dump.mscz, 'base64'));
  if (leve.call('leve_open', 'number', ['string'], ['/work/app.mscz']) !== 1) throw new Error('the score saved does not open');
  const { window } = new JSDOM('');
  const doc = new window.DOMParser().parseFromString(leve.musicXml(), 'application/xml');
  const measures = Array.from(doc.getElementsByTagName('part')[0].getElementsByTagName('measure'));
  let same = 0;
  for (const scenario of scenarios) {
    const got = measures.slice(scenario.bar - 1, scenario.bar - 1 + scenario.bars).map(describeBar);
    if (JSON.stringify(got) !== JSON.stringify(golden[scenario.name])) fail(`${screen}: ${scenario.name}: the bars are ${JSON.stringify(got)}, the real app's ${JSON.stringify(golden[scenario.name])}`);
    else same += 1;
  }
  console.log(`${screen}: ${same} of ${scenarios.length} scenarios as the real app's, by ${taps} taps in ${seconds.toFixed(0)} s`);

  // 2. The finger on the staff
  if (!wanted.length) {
    const second = await open(recorded);
    const idle2 = () => second.evaluate(() => window.leveIdle());
    const cdp = await context.newCDPSession(second);
    const undo = second.locator('[data-a="action://notation/undo"]').first();
    const tapOn = async (locator) => {
      await locator.tap();
      await idle2();
    };
    // At 100% (the zoom box rounds the zoom a screen fits, which the points below need exact); on a phone the box is
    // hidden with the status bar, and its Enter is given to it
    await second.locator('#zoom-level').evaluate((box) => {
      box.value = '100';
      box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    await idle2();
    await second.locator('#score').focus();
    await second.keyboard.press('Control+Home');
    await idle2();
    await second.keyboard.press('ArrowRight');
    await idle2();
    await tapOn((await second.locator('.tp [data-a="note-input"]').isVisible()) ? second.locator('.tp [data-a="note-input"]') : second.locator('#notes [data-note="note-input-by-note-name"]'));
    if (!(await second.locator('.input-cursor').isVisible())) fail(`${screen}: the note input did not start`);
    /** A notehead's point on the screen, scrolled into view (as check-note-click.mjs) */
    const pointOf = (h) =>
      second.evaluate(({ index, x, y }) => {
        const desk = document.querySelector('#score');
        const canvas = document.querySelectorAll('.pages canvas.page')[index];
        const zoom = Number(document.querySelector('#zoom-level').value.replace('%', '')) / 100;
        const perUnit = (96 / 360) * zoom;
        const box = desk.getBoundingClientRect();
        let r = canvas.getBoundingClientRect();
        const px = r.left + x * perUnit;
        const py = r.top + y * perUnit;
        if (px < box.left + 40 || px > box.right - 40) desk.scrollLeft += px - (box.left + box.width / 2);
        if (py < box.top + 40 || py > box.bottom - 40) desk.scrollTop += py - (box.top + box.height / 2);
        r = canvas.getBoundingClientRect();
        return { x: r.left + x * perUnit, y: r.top + y * perUnit };
      }, { index: h.page, x: h.x, y: h.y });
    const touchAt = async (point, holdMs, moveTo) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
      if (holdMs) await second.waitForTimeout(holdMs);
      if (moveTo) {
        for (let i = 1; i <= 10; i += 1) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: point.x + ((moveTo.x - point.x) * i) / 10, y: point.y + ((moveTo.y - point.y) * i) / 10 }] });
          await second.waitForTimeout(16);
        }
        // (held still before it is lifted: no fling, which would take the next tap to stop it, as a browser does)
        await second.waitForTimeout(300);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await second.waitForTimeout(50);
      await idle2();
    };

    // A drag scrolls, and writes nothing
    const before = mainMscx(Buffer.from((await second.evaluate(() => window.leveDump())).mscz, 'base64'));
    const box = await second.locator('#score').boundingBox();
    const scrolled = await second.evaluate(() => document.querySelector('#score').scrollTop);
    await touchAt({ x: box.x + box.width / 2, y: box.y + box.height * 0.7 }, 0, { x: box.x + box.width / 2, y: box.y + box.height * 0.3 });
    // (a fling goes on scrolling a while)
    await second.waitForTimeout(1500);
    await idle2();
    const scrolledNow = await second.evaluate(() => document.querySelector('#score').scrollTop);
    const afterDrag = mainMscx(Buffer.from((await second.evaluate(() => window.leveDump())).mscz, 'base64'));
    if (scrolledNow <= scrolled) fail(`${screen}: a drag in note input did not scroll the score (${scrolled} to ${scrolledNow})`);
    if (afterDrag !== before) fail(`${screen}: a drag in note input changed the score`);

    let voice = 0;
    let pad = '';
    let tapped = 0;
    let held = 0;
    let titles = { tap: null, hold: null };
    for (const op of fingerOps) {
      if (op.h.voice !== voice) {
        await tapOn(second.locator(`#notes [data-note="voice-${op.h.voice + 1}"]`));
        voice = op.h.voice;
      }
      if (op.pad !== pad) {
        await tapOn(second.locator(`#notes [data-note="${op.pad}"]`));
        pad = op.pad;
        if ((await second.locator(`#notes [data-note="${op.pad}"]`).getAttribute('aria-pressed')) !== 'true') fail(`${screen}: the tap on ${op.pad} did not choose it`);
      }
      const point = await pointOf(op.h);
      await touchAt(point, op.tap ? 0 : 700);
      const title = await undo.getAttribute('title');
      if (op.tap) {
        tapped += 1;
        titles.tap = title;
        if (!/Enter note/.test(title ?? '')) fail(`${screen}: after a tap Undo says "${title}"`);
      } else {
        held += 1;
        titles.hold = title;
        if (!/Delete note/.test(title ?? '')) fail(`${screen}: after a finger held Undo says "${title}"`);
      }
      if (tapped + held === 12) await second.screenshot({ path: join(shots, `${screen}-finger.png`) });
    }
    const fingers = mainMscx(Buffer.from((await second.evaluate(() => window.leveDump())).mscz, 'base64'));
    // What the finger sent: one action each, the tap a put-note without Shift nor Ctrl and the finger held a
    // remove-note, at the notehead's middle (the screen's pixel rounds it: a few units of the page's 360 a inch)
    const sent = (await second.evaluate(() => window.leveSent)).filter(([code]) => code === 'put-note' || code === 'remove-note');
    await second.close();
    let far = 0;
    if (sent.length !== fingerOps.length) fail(`${screen}: ${sent.length} actions sent for ${fingerOps.length} fingers`);
    for (const [i, op] of fingerOps.entries()) {
      const [code, where, edited] = sent[i] ?? [];
      if (edited === false) fail(`${screen}: finger ${i + 1} (${code} ${where}) did not edit in the page`);
      const [p, x, y, shift, ctrl] = (where ?? '').split(' ').map(Number);
      if (code !== (op.tap ? 'put-note' : 'remove-note') || (op.tap && (shift !== 0 || ctrl !== 0))) fail(`${screen}: finger ${i + 1} sent ${code} ${where}`);
      else if (p !== op.h.page) fail(`${screen}: finger ${i + 1} on page ${p + 1}, the note on page ${op.h.page + 1}`);
      else far = Math.max(far, Math.hypot(x - op.h.x, y - op.h.y));
    }
    if (far > 4) fail(`${screen}: a finger ${far.toFixed(1)} units from its notehead's middle`);

    // The same in Node: the same actions on the points the finger gave
    leve.open(recorded);
    text(call('leve_select_measure', 'number', ['number', 'number', 'number'], [0, 0, 4]));
    engineAction('note-input-by-note-name');
    let nodeVoice = 0;
    for (const [i, op] of fingerOps.entries()) {
      if (op.h.voice !== nodeVoice) {
        engineAction(`voice-${op.h.voice + 1}`);
        nodeVoice = op.h.voice;
      }
      engineAction(op.pad);
      const [code, where] = sent[i] ?? [];
      const reply = code ? engineAction(code, where) : null;
      if (!reply?.done || !reply.edited) fail(`${screen}: in Node, ${code} ${where} did not edit`);
    }
    engineAction('action://notation/cancel');
    const fingerSame = sameMscx(`${screen}: the finger on the staff`, savedMscx(), fingers);
    console.log(`${screen}: ${tapped} taps and ${held} fingers held on the staff, at most ${far.toFixed(1)} units from the noteheads' middles; the .mscx ${fingerSame ? 'as the engine\'s' : 'NOT as the engine\'s'}; Undo says "${titles.tap}" and "${titles.hold}"`);
    summary.push({ screen, scenarios: scenarios.length, asTheRealApp: same, taps, seconds: Math.round(seconds), tapped, held, far: Math.round(far * 10) / 10, finger: fingerSame });
  } else summary.push({ screen, scenarios: scenarios.length, asTheRealApp: same, taps });
  await context.close();
}
await browser.close();
await server.close();

console.log(JSON.stringify(summary));
console.log(failures ? `${failures} failures` : 'by touch, every scenario as the real app\'s, and the finger on the staff as the engine\'s put-note and remove-note');
// (process.exit with the engine just run aborts in libuv on Windows: the exit code is set, and Node ends by itself)
process.exitCode = failures ? 1 : 0;
