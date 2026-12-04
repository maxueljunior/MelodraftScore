// Checks writing with the mouse in note input (item L9h of docs/LEVE.md): the desktop's
// NotationViewInputController::handleClickInNoteInputMode ("put-note", Shift replacing the chord) and the shadow note
// that follows the mouse (showShadowNoteForPosition). The proof uses the engine's own engraving, as docs/LEVE-REGISTRO.md's
// L9 says: each notehead alone in its chord and with nothing a new chord would not put back (leve_action_heads: no
// accidental, tie, tuplet, grace note, articulation, other notehead, stem direction, line from or to it, lyrics or other
// element on it, nor beam mode; at most one dot), clicked with Shift in its middle with its own duration (and voice),
// replaces its chord with the same one: the score saves the same .mscx (the <eid>s and <linkedTo>s apart, and the bare
// beams of BARE_BEAM counted). And the shadow note under the mouse there has the note's notehead, on the note's line.
//  1. In Node, with the engine's functions: the shadow note at each notehead (leve_action_shadow: its symbol and place
//     against the note's), the clicks (leve_action "put-note"), the .mscx; all undone gives the file opened again, and
//     the clicks done again on the file opened anew (leve_action_replay, as a tab the engine let go comes back) the same.
//  2. In Chromium, in the page built (`npm run build:leve`), at two zooms: the duration's key, the mouse moved to the
//     notehead (the shadow note's canvas over it, drawn), Shift+click; the score saved (window.leveDump) as before.
//   node tools/leve/check-note-click.mjs [<dist>] [--viewport=1600x1000] [--zooms=100,175] [--headed] [<score>…]
import { readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import { chromium } from 'playwright';
import { startEngine } from './engine.mjs';
import { serve } from './serve.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const option = (name, fallback) => args.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1) ?? fallback;
const positional = args.filter((a) => !a.startsWith('--'));
const dist = resolve(positional.find((a) => !/\.(mscz|mscx)$/.test(a)) ?? 'dist-leve');
const scores = positional.filter((a) => /\.(mscz|mscx)$/.test(a)).map((a) => resolve(a));
if (!scores.length) scores.push(join(root, 'tests/fixtures/note-input/recorded.mscz'), join(root, 'tests/fixtures/canvas/triumph.mscz'));
const [width, height] = option('--viewport', '1600x1000').split('x').map(Number);
const zooms = option('--zooms', '100,175').split(',').map(Number);

/** The duration actions MuseScore has a key for (shortcuts.xml): 1 to 9 */
const PAD_KEYS = {
  'pad-note-64': '1',
  'pad-note-32': '2',
  'pad-note-16': '3',
  'pad-note-8': '4',
  'pad-note-4': '5',
  'pad-note-2': '6',
  'pad-note-1': '7',
  'note-breve': '8',
  'note-longa': '9',
};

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
/** A beam saved with nothing but its <eid> (a beam the score had kept, MuseScore 4 writes it when it is not
 *  generated): the chord a click puts anew is beamed by the layout again, with a generated beam, which is not written
 *  (TWrite::writeChordRestBeam). The desktop's putNote does the same, so these are counted, not compared. */
const BARE_BEAM = /\n *<Beam>\n *<eid\/>\n *<\/Beam>(?=\n)/g;
function sameMscx(label, want, got) {
  if (want === got) return true;
  const lost = (want.match(BARE_BEAM)?.length ?? 0) - (got.match(BARE_BEAM)?.length ?? 0);
  if (lost > 0 && want.replace(BARE_BEAM, '') === got.replace(BARE_BEAM, '')) {
    console.log(`  ${label}: the same, but for ${lost} beams saved bare (only their <eid>) of chords put anew`);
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
const action = (code, actionArgs = '') =>
  JSON.parse(text(call('leve_action', 'number', ['string', 'string', 'string', 'string'], [code, actionArgs, '', '-'])) ?? 'null');
const saved = () => {
  if (call('leve_save_mscz', 'number', ['string'], ['/work/check.mscz']) !== 1) throw new Error('could not save');
  return mainMscx(engine.FS.readFile('/work/check.mscz'));
};
const EPS = 1e-3;

const summary = [];
for (const score of scores) {
  const name = basename(score);
  console.log(name);
  leve.open(score);
  const before = saved();
  const heads = JSON.parse(text(call('leve_action_heads', 'number')));
  const clicked = heads.filter((h) => !h.why && h.dots <= 1 && PAD_KEYS[h.pad]);
  const reasons = {};
  for (const h of heads) for (const why of (h.why || (h.dots > 1 ? 'dots' : PAD_KEYS[h.pad] ? '' : 'key')).split(' ').filter(Boolean)) reasons[why] = (reasons[why] ?? 0) + 1;
  console.log(`  ${heads.length} notes, ${clicked.length} clicked; the others: ${JSON.stringify(reasons)}`);

  // 1. In Node
  text(call('leve_select_measure', 'number', ['number', 'number', 'number'], [0, 0, 4]));
  if (action('note-input-by-note-name')?.announce !== 'Input by note name mode') fail(`${name}: the note input did not start`);
  const ops = [];
  let voice = 0;
  let shadows = 0;
  let shadowFar = 0;
  for (const h of clicked) {
    if (h.voice !== voice) {
      action(`voice-${h.voice + 1}`);
      voice = h.voice;
    }
    action(h.pad);
    if (h.dots) action('pad-dot');
    const shadow = JSON.parse(text(call('leve_action_shadow', 'number', ['number', 'number', 'number'], [h.page, h.x, h.y])) ?? 'null');
    if (!shadow) fail(`${name}: no shadow note at the note of page ${h.page + 1} (${h.x.toFixed(1)}, ${h.y.toFixed(1)})`);
    else {
      shadows += 1;
      if (shadow.sym !== h.sym) fail(`${name}: the shadow note's notehead is symbol ${shadow.sym}, the note's ${h.sym}`);
      const dx = Math.abs(shadow.at[0] - h.at[0]);
      const dy = Math.abs(shadow.at[1] - h.at[1]);
      if (dy > EPS) fail(`${name}: the shadow note is ${dy.toFixed(3)} from the note's line (page ${h.page + 1}, ${h.x.toFixed(1)}, ${h.y.toFixed(1)})`);
      if (dx > EPS) shadowFar = Math.max(shadowFar, dx);
      const [rx, ry, rw, rh] = shadow.shadow;
      if (h.x < rx || h.x > rx + rw || h.y < ry || h.y > ry + rh) fail(`${name}: the shadow note's rectangle does not hold the notehead's middle`);
    }
    const where = `${h.page} ${h.x} ${h.y} 1 0`;
    const reply = action('put-note', where);
    if (!reply?.done || !reply.edited) fail(`${name}: Shift+click on page ${h.page + 1} (${h.x.toFixed(1)}, ${h.y.toFixed(1)}) did not edit`);
    else ops.push([reply.saved, 'put-note', where]);
  }
  action('action://notation/cancel');
  const after = saved();
  const same = sameMscx(`${name}, in Node`, before, after);
  // Undone to the start: the file opened
  for (let i = 0; i < ops.length; i += 1) action('action://notation/undo');
  const undone = sameMscx(`${name}, undone`, before, saved());
  // The file opened anew and the clicks done again (as a tab the engine let go comes back)
  leve.open(score);
  let replayed = 0;
  for (const [state, code, where] of ops) replayed += call('leve_action_replay', 'number', ['string', 'string', 'string'], [state, code, where]);
  if (replayed !== ops.length) fail(`${name}: ${ops.length - replayed} clicks not done again`);
  const again = sameMscx(`${name}, done again`, before, saved());
  console.log(`  in Node: ${ops.length} clicks, the .mscx ${same ? 'the same' : 'NOT the same'}; undone ${undone ? 'the same' : 'NOT'}; done again ${again ? 'the same' : 'NOT'}; ${shadows} shadow notes with the note's notehead on its line${shadowFar ? `, at most ${shadowFar.toFixed(3)} from it sideways` : ', in its place'}`);
  summary.push({ score: name, notes: heads.length, clicked: clicked.length, node: same && undone && again, shadowFar });
}

// 2. In Chromium, at each zoom
const server = await serve(dist, { compress: false, port: 0 });
const browser = await chromium.launch({ headless: !args.includes('--headed') });
for (const score of scores) {
  const name = basename(score);
  leve.open(score);
  const heads = JSON.parse(text(call('leve_action_heads', 'number')));
  const clicked = heads.filter((h) => !h.why && h.dots <= 1 && PAD_KEYS[h.pad]);
  for (const zoom of zooms) {
    const page = await browser.newPage({ locale: 'en-US', viewport: { width, height } });
    page.on('pageerror', (error) => fail(`page error: ${error.message}`));
    await page.addInitScript(() => localStorage.setItem('notavia-playback', JSON.stringify({ hearWhenEditing: false })));
    await page.goto(server.url);
    await page.waitForSelector('body[data-engine="ready"]', { timeout: 120000 });
    await page.locator('#file').setInputFiles(score);
    await page.waitForFunction(() => document.querySelector('#score')?.dataset.state === 'shown', null, { timeout: 120000 });
    const idle = () => page.evaluate(() => window.leveIdle());
    const before = mainMscx(Buffer.from((await page.evaluate(() => window.leveDump())).mscz, 'base64'));
    await page.locator('#zoom-level').fill(String(zoom));
    await page.locator('#zoom-level').press('Enter');
    await page.locator('#score').focus();
    await page.keyboard.press('Control+Home');
    await idle();
    await page.keyboard.press('n');
    await idle();
    let voice = 0;
    let shadows = 0;
    let painted = 0;
    const started = Date.now();
    for (const h of clicked) {
      if (h.voice !== voice) {
        await page.keyboard.press(`Control+Alt+Digit${h.voice + 1}`);
        voice = h.voice;
      }
      await page.keyboard.press(PAD_KEYS[h.pad]);
      if (h.dots) await page.keyboard.press('.');
      await idle();
      // The notehead in view, and the mouse over it
      const point = await page.evaluate(({ index, x, y, zoom }) => {
        const desk = document.querySelector('#score');
        const canvas = document.querySelectorAll('.pages canvas.page')[index];
        // (scoreView.ts: CSS_PX_PER_UNIT, 96 / 360, times the zoom)
        const perUnit = (96 / 360) * (zoom / 100);
        const r = canvas.getBoundingClientRect();
        const box = desk.getBoundingClientRect();
        let px = r.left + x * perUnit;
        let py = r.top + y * perUnit;
        if (px < box.left + 40 || px > box.right - 60) desk.scrollLeft += px - (box.left + box.width / 2);
        if (py < box.top + 40 || py > box.bottom - 60) desk.scrollTop += py - (box.top + box.height / 2);
        const s = canvas.getBoundingClientRect();
        px = s.left + x * perUnit;
        py = s.top + y * perUnit;
        return { x: px, y: py };
      }, { index: h.page, x: h.x, y: h.y, zoom });
      await page.mouse.move(point.x - 3, point.y);
      await page.mouse.move(point.x, point.y);
      await page.waitForFunction(() => !document.querySelector('.shadow-note')?.hidden, null, { timeout: 5000 }).catch(() => {});
      await idle();
      const shadow = await page.evaluate(({ x, y }) => {
        const c = document.querySelector('.shadow-note');
        if (!c || c.hidden) return null;
        const r = c.getBoundingClientRect();
        const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let inked = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i]) inked += 1;
        return { holds: x >= r.left && x <= r.right && y >= r.top && y <= r.bottom, inked };
      }, point);
      if (!shadow) fail(`${name} at ${zoom}%: no shadow note at the note of page ${h.page + 1}`);
      else {
        shadows += 1;
        if (!shadow.holds) fail(`${name} at ${zoom}%: the shadow note is not over the notehead of page ${h.page + 1} (${h.x.toFixed(1)}, ${h.y.toFixed(1)})`);
        if (shadow.inked) painted += 1;
      }
      await page.keyboard.down('Shift');
      await page.mouse.down();
      await page.mouse.up();
      await page.keyboard.up('Shift');
      await idle();
    }
    await page.keyboard.press('Escape');
    await idle();
    const after = mainMscx(Buffer.from((await page.evaluate(() => window.leveDump())).mscz, 'base64'));
    const undoTitle = await page.locator('.undo [data-a="action://notation/undo"]').getAttribute('title');
    const same = sameMscx(`${name} at ${zoom}%`, before, after);
    console.log(`${name} at ${zoom}% in ${width}x${height}: ${clicked.length} Shift+clicks in ${((Date.now() - started) / 1000).toFixed(0)} s, the .mscx ${same ? 'the same' : 'NOT the same'}; ${shadows} shadow notes over their noteheads, ${painted} drawn; Undo says "${undoTitle}"`);
    if (!/Enter note/.test(undoTitle ?? '')) fail(`${name} at ${zoom}%: Undo says "${undoTitle}"`);
    summary.push({ score: name, zoom, clicked: clicked.length, browser: same, shadows, painted });
    await page.close();
  }
}
await browser.close();
await server.close();

console.log(JSON.stringify(summary));
console.log(failures ? `${failures} failures` : 'every Shift+click with the note\'s duration saves the same .mscx, and the shadow note has the note\'s notehead');
// (process.exit with the engine just run aborts in libuv on Windows: the exit code is set, and Node ends by itself)
process.exitCode = failures ? 1 : 0;
