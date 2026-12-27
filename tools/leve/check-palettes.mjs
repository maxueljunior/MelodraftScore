// Item L10g (the Palettes panel): the engine applies the cells of tests/fixtures/palettes/steps.json to
// tests/fixtures/note-input/recorded.mscz by the code the page sends ("palette-apply master P C M", the first cell the
// panel's search finds for its English name in the master tree: item L10g2, paletteSearch.ts, the Enter of the search's
// field), and after each step its .mscx is the real MuseScore Studio 4.7.6's, saved
// after the same step by tools/leve/text-real.ps1 (tests/fixtures/palettes/pNN.mscz; there the palettes' search,
// Ctrl+F9, the name typed and Enter, applies the first cell found), without the <eid>s. Then Undo to the start, Redo to
// the end, and the score opened again with the changes kept done again (leve_action_replay). And the tree itself: the
// palettes the panel shows, and every cell of every palette drawn.
//   node tools/leve/check-palettes.mjs [--write <folder>]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { strFromU8, unzipSync } from 'fflate';
import { cacheDir, startEngine } from './engine.mjs';
import { findLikeApp } from './find-step.mjs';
import { searchPalettes } from '../../leve/src/paletteSearch.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const fixtures = join(root, 'tests/fixtures/palettes');
const writeTo = process.argv.includes('--write') ? process.argv[process.argv.indexOf('--write') + 1] : null;
const SCORE = join(root, 'tests/fixtures/note-input/recorded.mscz');
const ACTIONS = JSON.parse(
  readFileSync(join(root, 'leve/src/paletteData.ts'), 'utf8').match(/export const PALETTE_ACTIONS = ("(?:[^"\\]|\\.)*");/)[1],
);
/** The palettes the default tree shows, in its order (PaletteCreator::newDefaultPaletteTree, the visible ones) */
const SHOWN = ['Clefs', 'Key signatures', 'Time signatures', 'Tempo', 'Pitch', 'Accidentals', 'Dynamics', 'Articulations', 'Text',
  'Keyboard', 'Repeats & jumps', 'Barlines', 'Layout'];

let failures = 0;
const fail = (message) => {
  failures += 1;
  console.log(`  FAIL ${message}`);
};

// (LEVE_WHOLE=1: the build's whole engine, whose functions have names in a crash's stack, with its symbol map)
const leve = await startEngine({ quiet: true, ...(process.env.LEVE_WHOLE ? { engineDir: join(cacheDir, "engine") } : {}) });
const { call, engine } = leve;
const json = (pointer) => {
  if (!pointer) return null;
  const value = engine.UTF8ToString(pointer);
  call('leve_free', null, ['number'], [pointer]);
  return JSON.parse(value);
};
const mainOf = (files) => {
  const entry = Object.keys(files).find((f) => f.endsWith('.mscx') && !f.includes('/'));
  return strFromU8(files[entry]).replace(/<eid>[^<]*<\/eid>/g, '');
};
function saved() {
  if (call('leve_save_mscz', 'number', ['string'], ['/work/check.mscz']) !== 1) throw new Error('could not save');
  return unzipSync(engine.FS.readFile('/work/check.mscz'));
}
function firstDifference(a, b) {
  const x = a.split('\n');
  const y = b.split('\n');
  const i = x.findIndex((line, k) => line !== y[k]);
  return `line ${i + 1}: ours ${JSON.stringify(x.slice(i - 1, i + 2))}, real ${JSON.stringify(y.slice(i - 1, i + 2))}`;
}

// The tree: the palettes shown, and each palette's cells drawn
const palettes = json(call('leve_action_palettes', 'number', ['string', 'number'], [ACTIONS, 0])).palettes;
const shown = palettes.filter((p) => p.visible).map((p) => p.name);
if (JSON.stringify(shown) !== JSON.stringify(SHOWN)) fail(`the palettes shown: ${JSON.stringify(shown)}`);
else console.log(`${palettes.length} palettes, ${shown.length} shown: ${shown.join(', ')}`);
// The panel's headers without the engine (palettes.ts's DEFAULT_PALETTES, the names translated by the palettes' texts in
// the context "palette"): the engine's tree, in English and in each language
const DEFAULT = JSON.parse(
  readFileSync(join(root, 'leve/src/palettes.ts'), 'utf8')
    .match(/export const DEFAULT_PALETTES[^=]*= (\[[\s\S]*?\]);\r?\n/)[1]
    .replace(/'/g, '"')
    .replace(/,\s*\]$/, ']'),
);
if (JSON.stringify(DEFAULT) !== JSON.stringify(palettes.map((p) => [p.name, p.visible]))) fail("palettes.ts's DEFAULT_PALETTES is not the engine's tree");
else console.log("palettes.ts's DEFAULT_PALETTES: the engine's tree");
for (const code of ['pt', 'es', 'fr', 'de', 'ja', 'zh']) {
  const texts = JSON.parse(readFileSync(join(root, `leve/src/locales/palette.${code}.data.ts`), 'utf8').match(/export default ("(?:[^"\\]|\\.)*");/)[1]);
  const map = new Map();
  let context = '';
  for (const line of texts.split('\n')) {
    if (line.startsWith('\u0001')) context = line.slice(1);
    else {
      const [, source, translation] = line.split('\t');
      if (context === 'palette' && source && translation && !map.has(source)) map.set(source, translation);
    }
  }
  engine.FS.writeFile('/work/palette-texts.txt', texts);
  call('leve_status_translate', 'number', ['string'], ['/work/palette-texts.txt']);
  const names = json(call('leve_action_palettes', 'number', ['string', 'number'], [ACTIONS, 0])).palettes.map((p) => p.name);
  const ours = DEFAULT.map(([name]) => map.get(name) ?? name);
  if (JSON.stringify(ours) !== JSON.stringify(names)) fail(`${code}: the headers' names are not the engine's: ${JSON.stringify(ours)} ${JSON.stringify(names)}`);
  else console.log(`${code}: the headers' names are the engine's`);
}
// (back to English, for the cells' names below)
engine.FS.writeFile('/work/palette-texts.txt', '');
call('leve_status_translate', 'number', ['string'], ['/work/palette-texts.txt']);
if (json(call('leve_action_palettes', 'number', ['string', 'number'], [ACTIONS, 0])).palettes[0].name !== 'Clefs') fail('the engine stayed in another language');

let drawn = 0;
palettes.forEach((palette, index) => {
  const [w, h] = palette.grid;
  const cells = json(call('leve_action_palette_cells', 'number', ['number', 'number', 'number', 'number', 'string', 'number', 'number', 'number'], [index, w, h, 1, '#000000', 0, 0, 0]));
  if (!cells || cells.cells[2] !== palette.cells.length) fail(`${palette.name}: its cells were not drawn`);
  else drawn += palette.cells.length;
  const noAction = palette.cells.filter((c) => c.type === 'ActionIcon' && !c.action);
  if (noAction.length) fail(`${palette.name}: ActionIcons with no action: ${noAction.map((c) => c.name).join(', ')}`);
});
console.log(`${drawn} cells drawn`);

// Item L10g2: the master tree, which the search filters: the same palettes, each with all its cells, drawn
const master = json(call('leve_action_palettes', 'number', ['string', 'number'], ['', 1])).palettes;
if (JSON.stringify(master.map((p) => p.name)) !== JSON.stringify(palettes.map((p) => p.name))) fail("the master tree's palettes are not the default tree's");
// Item L48: what each palette has, in the panel and under More, which tests/unit/leveAskPlaces.test.ts holds the search's
// places against (tests/fixtures/palettes/cells.json; its Portuguese names are DEFAULT_PALETTES' above)
const known = JSON.parse(readFileSync(join(fixtures, 'cells.json'), 'utf8'));
palettes.forEach((palette, index) => {
  const own = [...new Set(palette.cells.map((c) => c.name))];
  const more = [...new Set(master[index].cells.map((c) => c.name))].filter((name) => !own.includes(name));
  const { shown: inPanel, cells, more: under } = known[palette.name] ?? {};
  if (JSON.stringify([palette.visible, own, more]) !== JSON.stringify([inPanel, cells, under])) fail(`${palette.name}: cells.json is not the engine's`);
});
let masterDrawn = 0;
master.forEach((palette, index) => {
  const [w, h] = palette.grid;
  const cells = json(call('leve_action_palette_cells', 'number', ['number', 'number', 'number', 'number', 'string', 'number', 'number', 'number'], [index, w, h, 1, '#000000', 1, 0, 0]));
  if (!cells || cells.cells[2] !== palette.cells.length) fail(`master ${palette.name}: its cells were not drawn`);
  else masterDrawn += palette.cells.length;
  if (palette.cells.length < palettes[index].cells.length) fail(`master ${palette.name}: fewer cells than the default palette`);
});
console.log(`master tree: ${master.length} palettes, ${masterDrawn} cells drawn`);
// The search (paletteSearch.ts, as the page runs it): a palette's name finds all its cells, a cell's name the cells
// whose names contain it, in any case; nothing for a text no name has, or for no text
const clefs = searchPalettes(master, 'CLEFS');
if (clefs.length !== 1 || clefs[0].palette !== 0 || clefs[0].cells.length !== master[0].cells.length) fail(`search "CLEFS": ${JSON.stringify(clefs)}`);
else console.log(`search "CLEFS": the palette Clefs, its ${clefs[0].cells.length} cells`);
const trill = searchPalettes(master, 'trill');
if (!trill.length || trill.some((found) => found.cells.some((c) => !master[found.palette].cells[c].name.toLowerCase().includes('trill')))) fail(`search "trill": ${JSON.stringify(trill)}`);
else console.log(`search "trill": ${trill.reduce((n, f) => n + f.cells.length, 0)} cells in ${trill.length} palettes`);
if (searchPalettes(master, 'qqzzqq').length || searchPalettes(master, '').length) fail('search: found something for no name');

/** The cell the real app's search applies for that English name: the first found, Enter with none selected
 *  (PaletteTree.applyCurrentElement), as the page's search does */
function searched(name) {
  const found = searchPalettes(master, name)[0];
  if (!found) throw new Error(`the search finds no ${name}`);
  return [found.palette, found.cells[0]];
}

/** The cell of that English name: the first in the default tree */
function cellOf(name) {
  for (const [p, palette] of palettes.entries()) {
    const c = palette.cells.findIndex((cell) => cell.name === name);
    if (c >= 0) return [p, c];
  }
  throw new Error(`no cell ${name}`);
}

let ops = [];
function act(code, args = '') {
  const reply = json(call('leve_action', 'number', ['string', 'string', 'string', 'string'], [code, args, '', '-']));
  if (!reply) throw new Error(`leve_action does not know ${code}`);
  if (reply.edited) {
    if (reply.saved !== undefined) ops.push(['edit', reply.saved, code, args]);
    else if (code === 'action://notation/undo') ops.push(['undo']);
    else if (code === 'action://notation/redo') ops.push(['redo']);
  }
  if (reply.errors.length) console.log(`    (${code}: errors ${reply.errors.join(', ')})`);
  return reply;
}

function runStep(step, name) {
  for (const token of step.keys) {
    if (token.startsWith('find:')) {
      act('action://notation/cancel');
      act('action://notation/cancel');
      if (!findLikeApp(call, json, token.slice(5))?.found) fail(`${name}: Find ${token.slice(5)} found nothing`);
    } else if (token.startsWith('pal:')) {
      // (the real app: the search, the name typed and Enter; here the same search of the master tree, item L10g2)
      const [p, c] = searched(token.slice(4).replaceAll('%20', ' '));
      if (!act('palette-apply', `master ${p} ${c} 0`).edited) fail(`${name}: ${token} did not edit`);
    } else if (token === 'esc') act('action://notation/cancel');
    else if (token.startsWith('real:')) {
      // (the real app's only)
    } else throw new Error(`no token ${token}`);
  }
}

const steps = JSON.parse(readFileSync(join(fixtures, 'steps.json'), 'utf8'));
leve.open(SCORE);
const opened = mainOf(saved());
let last = opened;
steps.forEach((step, index) => {
  const name = `p${String(index + 1).padStart(2, '0')}`;
  runStep(step, name);
  const ours = mainOf(saved());
  last = ours;
  const real = mainOf(unzipSync(readFileSync(join(fixtures, `${name}.mscz`))));
  if (writeTo) {
    mkdirSync(writeTo, { recursive: true });
    writeFileSync(join(writeTo, `${name}.ours.mscx`), ours);
    writeFileSync(join(writeTo, `${name}.real.mscx`), real);
  }
  console.log(`${name} ${step.name}: ${ours === real ? "the real app's .mscx" : 'DIFFERENT'}`);
  if (ours !== real) fail(`${name}: ${firstDifference(ours, real)}`);
});

// Undo to the start and Redo to the end
const kept = ops.slice();
let undos = 0;
while (act('action://notation/undo').done) undos += 1;
if (mainOf(saved()) !== opened) fail('undone to the start, the score is not the one opened');
else console.log(`undo ${undos} times: the score opened`);
for (let i = 0; i < undos; i++) act('action://notation/redo');
if (mainOf(saved()) !== last) fail("redone to the end, the score is not the last step's");
else console.log(`redo ${undos} times: the last step's`);

// The score opened again, the changes kept done again (as engine.worker.ts does them)
leve.open(SCORE);
for (const op of kept) {
  const ok = op[0] === 'undo' || op[0] === 'redo'
    ? call('leve_undo', 'number', ['number'], [op[0] === 'undo' ? 1 : 0])
    : call('leve_action_replay', 'number', ['string', 'string', 'string'], [op[1], op[2], op[3]]);
  if (ok !== 1) fail(`${op[2] ?? op[0]} done again did not edit`);
}
call('leve_action_replay', 'number', ['string', 'string', 'string'], ['S \n', '', '']);
const again = mainOf(saved());
if (again !== last) fail(`opened again with the changes done again, the score is not the last step's: ${firstDifference(again, last)}`);
else console.log(`opened again, ${kept.length} changes done again: the last step's`);

// A cell of the panel's default tree (a click on it, "cell P C M"): the first step done so, the real app's p01
leve.open(SCORE);
runStep({ keys: ['find:2'] }, 'cell');
{
  const [p, c] = cellOf('Bass clef');
  act('palette-apply', `cell ${p} ${c} 0`);
  const real = mainOf(unzipSync(readFileSync(join(fixtures, 'p01.mscz'))));
  const ours = mainOf(saved());
  if (ours !== real) fail(`the default tree's Bass clef: ${firstDifference(ours, real)}`);
  else console.log("the default tree's cell (Bass clef): the real app's p01");
}

// Nothing selected: nothing applied
leve.open(SCORE);
act('action://notation/cancel');
const [p, c] = cellOf('Bass clef');
if (act('palette-apply', `cell ${p} ${c} 0`).edited) fail('with nothing selected, a cell applied edited the score');
else console.log('nothing selected: no edit');

// Insert special characters' cells with no text edited, applied as the palette's (the window stays open when the
// editing ends, item L10g2; against the real app in check-text.mjs, gNN): a Symbol goes on a measure's first note; an
// FSymbol (a character) is taken by no element outside a text (no acceptDrop has FSYMBOL), so nothing changes
leve.open(SCORE);
json(call('leve_select_measure', 'number', ['number', 'number', 'number'], [0, 0, 0]));
const symbol = act('palette-apply', 'sym segno 0');
if (!symbol.edited || !mainOf(saved()).includes('<name>segno</name>')) fail('sym segno: not written');
else console.log('sym segno: written on the note');
const before = mainOf(saved());
act('palette-apply', 'char 266d 0');
if (mainOf(saved()) !== before) fail('char 266d: the score changed');
else console.log('char 266d: taken by nothing, the score as it was');

// Item L10g4: cells dragged to the score and let go there ("palette-drop": NotationInteraction's startDropSingle,
// updateDropSingle and dropSingle), the steps of tests/fixtures/palettes/drop-steps.json on recorded.mscz, each against
// the real app's .mscx after the same drop (dNN.mscz, by text-real.ps1: the palettes' search, the name typed and the
// first cell found dragged with the pen to the same point of the score, pendrag; "real:" tokens are the real app's
// only). A drop's point is named by what is there in the score before the step: "m:N:fx:fy", the point at fx and fy of
// measure N's staff (its selection's rectangle), or "n:M:K", the middle of the K-th notehead of measure M from the
// left (leve_action_heads). With --real <file>, the steps for text-real.ps1 are written there, each point taken to the
// real app's window (page 1 at 100%: SCREEN), as the engine's layout has it before that step.
const realOut = process.argv.includes('--real') ? process.argv[process.argv.indexOf('--real') + 1] : null;
/** The real app's window, maximized, page 1 at 100%: where the page's top left corner is and its pixels per unit of
 *  leve_page_json (its width, 1202 pixels, over the page's 3060 units), and the first cell the palettes' search finds
 *  (inside the first row of every palette's grid) */
const SCREEN = { left: 405, top: 200, scale: 1202 / 3060, firstCell: [45, 312] };
const dropSteps = JSON.parse(readFileSync(join(fixtures, 'drop-steps.json'), 'utf8'));

/** A point of the score named as above, on the screen's pixels and back in page units: [page, x, y, screenX, screenY] */
function dropPoint(target) {
  const [kind, a, b, c] = target.split(':');
  const measure = Number(a);
  const selected = json(call('leve_select_measure', 'number', ['number', 'number', 'number'], [measure - 1, 0, 0]));
  act('action://notation/cancel');
  act('action://notation/cancel');
  const [page, mx, my, mw, mh] = selected?.rects?.[0] ?? [];
  if (page === undefined) throw new Error(`no measure ${measure}`);
  let x;
  let y;
  if (kind === 'm') {
    x = mx + mw * Number(b);
    y = my + mh * Number(c);
  } else {
    // (the heads of the measure's own system: leve_action_heads gives them system by system, left to right, so a head
    // left of the one before starts the next system; the page's systems are the measures' rectangles by their top. A
    // head on ledger lines may be nearer another system's staff than its own, so its place alone does not say)
    const tops = [];
    for (let m = 0; ; m++) {
      const rect = json(call('leve_select_measure', 'number', ['number', 'number', 'number'], [m, 0, 0]))?.rects?.[0];
      if (!rect) break;
      if (rect[0] === page && !tops.includes(rect[2])) tops.push(rect[2]);
    }
    act('action://notation/cancel');
    act('action://notation/cancel');
    const bySystem = [];
    let lastX = Infinity;
    for (const h of json(call('leve_action_heads', 'number', [], [])).filter((h) => h.page === page)) {
      if (h.x < lastX - 1) bySystem.push([]);
      bySystem[bySystem.length - 1].push(h);
      lastX = h.x;
    }
    if (bySystem.length !== tops.length) throw new Error(`${target}: ${bySystem.length} systems of heads, ${tops.length} of measures`);
    const heads = bySystem[tops.indexOf(my)]
      .filter((h) => h.x >= mx && h.x <= mx + mw)
      .sort((p, q) => p.x - q.x || p.y - q.y);
    const head = heads[Number(b) - 1];
    if (!head) throw new Error(`no note ${b} in measure ${measure}`);
    ({ x, y } = head);
  }
  if (page !== 0) throw new Error(`${target} is not on page 1`);
  const sx = Math.round(SCREEN.left + x * SCREEN.scale);
  const sy = Math.round(SCREEN.top + y * SCREEN.scale);
  if (sy > 985) throw new Error(`${target} is below the real app's view (${sy})`);
  return [page, (sx - SCREEN.left) / SCREEN.scale, (sy - SCREEN.top) / SCREEN.scale, sx, sy];
}

const typeText = (text) => {
  for (const ch of text) act('text-key', `${ch === ' ' ? 0x20 : ch.toUpperCase().codePointAt(0)} 0 ${ch}`);
};

/** A step of drop-steps.json in the engine; with `real`, the real app's tokens of it pushed there */
function runDropStep(step, name, real) {
  // Item L10g7: "edrop:" is a drop made while a text is edited, its point found before the step (finding it here selects
  // a measure, which would end the editing)
  const early = new Map();
  for (const token of step.keys) if (token.startsWith('edrop:')) early.set(token, dropPoint(token.split('@')[1]));
  for (const token of step.keys) {
    if (token.startsWith('drop:') || token.startsWith('sdrop:') || token.startsWith('edrop:')) {
      const [what, target] = token.slice(token.indexOf(':') + 1).split('@');
      const text = what.replaceAll('%20', ' ');
      const source = token.startsWith('sdrop:') ? text : `master ${searched(text).join(' ')}`;
      const [page, x, y, sx, sy] = early.get(token) ?? dropPoint(target);
      const reply = act('palette-drop', `${page} ${x} ${y} 0 ${source}`);
      if (!reply.edited) fail(`${name}: ${token} did not edit`);
      if (!token.startsWith('sdrop:')) {
        real?.push('real:key:ctrl+f9', 'real:wait:1000', 'real:key:ctrl+a', `real:text:${what}`, 'real:wait:1500',
          `real:pendrag:${SCREEN.firstCell.join(',')}:${sx},${sy}`, 'real:wait:1500', 'real:key:esc');
      } else real?.push(`real:pendrag:886,356:${sx},${sy}`, 'real:wait:1500');
      continue;
    }
    real?.push(token);
    if (token.startsWith('find:')) {
      act('action://notation/cancel');
      act('action://notation/cancel');
      if (!findLikeApp(call, json, token.slice(5))?.found) fail(`${name}: Find ${token.slice(5)} found nothing`);
    } else if (token === 'esc') act('action://notation/cancel');
    else if (token === 'staff-text') act(token);
    else if (token === 'undo') act('action://notation/undo');
    else if (token.startsWith('type:')) typeText(token.slice(5));
    else if (token.startsWith('ins:')) act('text-insert', token.slice(4).replaceAll('%20', ' '));
    else if (token !== 'show-keys' && !token.startsWith('real:')) throw new Error(`no token ${token}`);
  }
}

{
  leve.open(SCORE);
  ops = [];
  const opened = mainOf(saved());
  let lastDrop = opened;
  const realSteps = [];
  dropSteps.forEach((step, index) => {
    const name = `d${String(index + 1).padStart(2, '0')}`;
    const real = [];
    runDropStep(step, name, real);
    realSteps.push({ name: step.name, keys: real });
    const ours = mainOf(saved());
    lastDrop = ours;
    if (realOut) return;
    const real2 = mainOf(unzipSync(readFileSync(join(fixtures, `${name}.mscz`))));
    if (writeTo) {
      writeFileSync(join(writeTo, `${name}.ours.mscx`), ours);
      writeFileSync(join(writeTo, `${name}.real.mscx`), real2);
    }
    console.log(`${name} ${step.name}: ${ours === real2 ? "the real app's .mscx" : 'DIFFERENT'}`);
    if (ours !== real2) fail(`${name}: ${firstDifference(ours, real2)}`);
  });
  if (realOut) {
    writeFileSync(realOut, `${JSON.stringify(realSteps, null, 1)}\n`);
    console.log(`the real app's steps written to ${realOut}`);
  } else {
    const kept = ops.slice();
    let undos = 0;
    while (act('action://notation/undo').done) undos += 1;
    // (item L10g7: d16's staccato, dropped while a text was edited, stays: the text's editing ended inside the drop's
    // command, and TextBase::endEdit merged and took the commands since its start, the drop's with them, d17's real app)
    const STACCATO = /<Articulation>\s*<subtype>articStaccatoAbove<\/subtype>\s*<\/Articulation>\s*/g;
    const undone = mainOf(saved());
    const kept16 = [...undone.matchAll(STACCATO)].some((m) => undone.slice(0, m.index) + undone.slice(m.index + m[0].length) === opened);
    if (!kept16) fail('drops undone to the start, the score is not the one opened (with d16\'s staccato)');
    else console.log(`drops: undo ${undos} times: the score opened, with d16's staccato left as the real app leaves it`);
    for (let i = 0; i < undos; i++) act('action://notation/redo');
    if (mainOf(saved()) !== lastDrop) fail("drops redone to the end, the score is not the last step's");
    else console.log(`drops: redo ${undos} times: the last step's`);
    leve.open(SCORE);
    for (const op of kept) {
      const ok = op[0] === 'undo' || op[0] === 'redo'
        ? call('leve_undo', 'number', ['number'], [op[0] === 'undo' ? 1 : 0])
        : call('leve_action_replay', 'number', ['string', 'string', 'string'], [op[1], op[2], op[3]]);
      if (ok !== 1) fail(`${op[2] ?? op[0]} done again did not edit`);
    }
    call('leve_action_replay', 'number', ['string', 'string', 'string'], ['S \n', '', '']);
    const again = mainOf(saved());
    if (again !== lastDrop) fail(`drops: opened again with the changes done again, not the last step's: ${firstDifference(again, lastDrop)}`);
    else console.log(`drops: opened again, ${kept.length} changes done again: the last step's`);
  }
}

// Item L10g4: what the drag shows while it moves (leve_action_drop_target), with nothing of the score changed: over a
// measure, a key signature's drop rectangle and anchor line; over a note, a staccato's target drawn and its anchor line
{
  leve.open(SCORE);
  const before = mainOf(saved());
  const [p, x, y] = dropPoint('m:3:0.5:0.5');
  const key = json(call('leve_action_drop_target', 'number', ['number', 'number', 'number', 'number', 'number', 'string'],
    [p, x, y, 0, 1, `master ${searched('D major / B minor').join(' ')}`]));
  if (!key?.accepted || !key.drop) fail(`drop target of a key signature: ${JSON.stringify(key)?.slice(0, 200)}`);
  else console.log(`drop target of a key signature over measure 3: accepted, drawn in [${key.drop.map((v) => v.toFixed(1)).join(', ')}]`);
  const [np, nx, ny] = dropPoint('n:1:2');
  const staccato = json(call('leve_action_drop_target', 'number', ['number', 'number', 'number', 'number', 'number', 'string'],
    [np, nx + 30, ny + 30, 0, 1, `master ${searched('Staccato above').join(' ')}`]));
  if (!staccato?.accepted || !staccato.drop) fail(`drop target of a staccato: ${JSON.stringify(staccato)?.slice(0, 200)}`);
  else console.log('drop target of a staccato near a note: accepted, drawn');
  if (mainOf(saved()) !== before) fail('the drop targets changed the score');
}

// Item L10g5: the user's palette tree edited (leve_action_palette_edit), as the workspace keeps it (PaletteTree::write's
// XML, which the engine reads again when it makes the tree), a palette saved and loaded as .mpal, and the "More" popup
// (leve_action_palette_pool). At the end the default tree again.
{
  const USER = '/work/palettes.xml';
  const tree = () => json(call('leve_action_palettes', 'number', ['string', 'number'], ['', 0])).palettes;
  const edit = (command) => call('leve_action_palette_edit', 'number', ['string'], [command]) === 1;
  const xml = () => {
    const pointer = call('leve_action_palette_xml', 'number', [], []);
    const text = engine.UTF8ToString(pointer);
    call('leve_free', null, ['number'], [pointer]);
    return text;
  };
  const strip = (palettes) => JSON.stringify(palettes.map((p) => ({ ...p, cells: p.cells.map((c) => [c.name, c.type, c.action, c.visible, c.custom, c.mag, c.x, c.y, c.staff]) })));
  const pool = (p, m = -1) => json(call('leve_action_palette_pool', 'number', ['number', 'number'], [p, m]));
  const before = tree();
  const written = xml();
  if (!written.startsWith('<PaletteBox version="4.70">') || (written.match(/<Palette /g) ?? []).length !== before.length) fail(`the tree's XML: ${written.slice(0, 120)}`);
  // read again from the XML: the same tree, written the same
  engine.FS.writeFile(USER, written);
  const again = json(call('leve_action_palettes', 'number', ['string', 'number'], [ACTIONS, 0])).palettes;
  // (the XML read and written again changes twice, by the engraving's own read and write, as in the desktop, whose code
  // it is: the tempo texts' <sym>space</sym> read as noSym and then dropped, with the text's font added; the lines'
  // <length> written at half (TWrite's COMPAT_SCALE); the instrument change's <Instrument> with its id. Then it stays.)
  let kept = xml();
  for (let round = 0; round < 2; round += 1) {
    engine.FS.writeFile(USER, kept);
    call('leve_action_palettes', 'number', ['string', 'number'], [ACTIONS, 0]);
    kept = xml();
  }
  engine.FS.writeFile(USER, kept);
  const third = json(call('leve_action_palettes', 'number', ['string', 'number'], [ACTIONS, 0])).palettes;
  if (strip(again) !== strip(before) || strip(third) !== strip(before)) fail('the tree read again from its XML is not the same');
  else if (xml() !== kept) fail('the tree read again three times is not written the same');
  else console.log(`palettes' XML (${written.length} bytes): read again, the same tree; written the same from the third time`);
  // the edits, each kept in the XML the engine reads
  const steps = [
    ['insert 0\tMine', (t) => t.length === before.length + 1 && t[0].name === 'Mine' && t[0].custom && t[0].cells.length === 0 && t[0].grid.join() === '48,48'],
    ['move 0 3', (t) => t[3].name === 'Mine' && t[0].name === 'Clefs'],
    ['props 3 50 60 1.5 0.5 1\tMine 2', (t) => t[3].name === 'Mine 2' && t[3].grid.join() === '50,60' && t[3].mag === 1.5 && t[3].yOffset === 0.5 && t[3].drawGrid],
    ['editable 0 0', (t) => !t[0].editable],
    ['editable 0 1', (t) => t[0].editable],
    ['visible 1 0', (t) => !t[1].visible],
    ['top 1', (t) => t[0].name === 'Key signatures' && t[0].visible],
    ['cell-props 1 0 1 -2 1.3 1\tMy clef', (t) => t[1].cells[0].name === 'My clef' && t[1].cells[0].x === 1 && t[1].cells[0].y === -2 && t[1].cells[0].mag === 1.3 && t[1].cells[0].staff],
    ['cell-delete 1 1', (t) => t[1].cells.length === before[0].cells.length - 1],
    ['reset 1', (t) => t[1].name === 'Clefs' && strip([t[1]]) === strip([before[0]])],
  ];
  for (const [command, ok] of steps) {
    if (!edit(command)) {
      fail(`palette edit "${command}" was not done`);
      continue;
    }
    const now = tree();
    if (!ok(now)) fail(`palette edit "${command}": ${JSON.stringify(now.slice(0, 4).map((p) => [p.name, p.visible, p.cells.length]))}`);
    // (the tree made again from the XML kept is the same)
    const kept = json(call('leve_action_palettes', 'number', ['string', 'number'], [ACTIONS, 0])).palettes;
    if (strip(kept) !== strip(now)) fail(`palette edit "${command}": the tree read again from the XML is not the same`);
  }
  console.log(`${steps.length} palette edits, each kept in the XML and read again`);
  // the "More" popup: the master palette of the type, less the cells the palette has; "add" puts them at the end
  const clefs = tree().findIndex((p) => p.name === 'Clefs');
  const masterClefs = master.findIndex((p) => p.name === 'Clefs');
  const more = pool(clefs);
  const has = tree()[clefs].cells.length;
  if (!more || more.master !== masterClefs || more.cells.length !== master[masterClefs].cells.length - has) fail(`the Clefs' pool: ${JSON.stringify(more)}`);
  else {
    const picked = more.cells.slice(0, 2);
    if (!edit(`add ${clefs} ${masterClefs} ${picked.join(' ')}`)) fail('"add" from the pool was not done');
    const added = tree()[clefs].cells.slice(-2).map((c) => c.name);
    const names = picked.map((c) => master[masterClefs].cells[c].name);
    if (JSON.stringify(added) !== JSON.stringify(names)) fail(`"add": ${JSON.stringify(added)} for ${JSON.stringify(names)}`);
    else if (pool(clefs).cells.length !== more.cells.length - 2) fail('"add": the pool still has the cells');
    else console.log(`"More" of Clefs: ${more.cells.length} cells of the master's ${master[masterClefs].cells.length}; 2 added at the end: ${added.join(', ')}`);
  }
  // a custom palette takes its master palette by its content's type (Clefs when empty), or the one chosen
  const mine = tree().findIndex((p) => p.name === 'Mine 2');
  if (pool(mine)?.master !== masterClefs || pool(mine, 5)?.master !== 5 || pool(mine, 5).cells.length !== master[5].cells.length) fail(`the custom palette's pool: ${JSON.stringify(pool(mine))}`);
  // .mpal: Clefs saved, loaded before it as a custom palette with the same cells
  if (!edit(`save ${clefs} /work/check.mpal`)) fail('"save" was not done');
  else {
    const files = unzipSync(engine.FS.readFile('/work/check.mpal'));
    const container = strFromU8(files['META-INF/container.xml'] ?? new Uint8Array());
    const palette = strFromU8(files['palette.xml'] ?? new Uint8Array());
    if (!container.includes('<rootfile full-path="palette.xml">') ||!palette.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<museScore version="4.70">\n  <Palette name="Clefs">'))
      fail(`the .mpal: ${container.slice(0, 160)} ${palette.slice(0, 160)}`);
    const saved = tree()[clefs];
    if (!edit(`load ${clefs} /work/check.mpal`)) fail('"load" was not done');
    else {
      const loaded = tree()[clefs];
      const same = (p) => JSON.stringify(p.cells.map((c) => [c.name, c.type, c.action, c.mag, c.x, c.y, c.staff]));
      if (!loaded.custom || loaded.name !== 'Clefs' || same(loaded) !== same(saved) || tree()[clefs + 1].custom) fail(`the .mpal loaded: ${loaded.name} ${loaded.custom} ${loaded.cells.length}`);
      else console.log(`.mpal: Clefs saved (${Object.keys(files).join(', ')}) and loaded as a custom palette, ${loaded.cells.length} cells the same`);
    }
    engine.FS.unlink('/work/check.mpal');
  }
  if (edit('delete 9999') || edit('nonsense 0')) fail('an edit of nothing was done');
  // back to the default tree
  engine.FS.unlink(USER);
  const reset = json(call('leve_action_palettes', 'number', ['string', 'number'], [ACTIONS, 0])).palettes;
  if (strip(reset) !== strip(before)) fail('the default tree again: not the same');
}

// Item L10g8: drags into the palettes (leve_action_palette_edit's "cell-move" and "drop": PaletteTreeModel::moveRows,
// UserPaletteController::dropAction and insert, PaletteTreeModel::dropMimeData), and an element dragged out of the score
// with Ctrl+Shift (leve_select's 8: mousePress_considerDragOutgoingElement; leve_action_drag_picture; "score" in "drop"
// and "palette-drop"). Checked by the source (palettemodel.cpp, paletteprovider.cpp, PaletteGridView.qml,
// notationviewinputcontroller.cpp): the real app's palettes are not dragged by the recorder (tools/leve/text-real.ps1).
{
  leve.open(SCORE);
  const USER = '/work/palettes.xml';
  const tree = () => json(call('leve_action_palettes', 'number', ['string', 'number'], ['', 0])).palettes;
  const edit = (command) => call('leve_action_palette_edit', 'number', ['string'], [command]) === 1;
  const names = () => tree()[0].cells.map((c) => c.name);
  const start = names();
  const masterClefs = master.findIndex((p) => p.name === 'Clefs');
  const expect = (what, ok, detail) => {
    if (!ok) fail(`${what}: ${detail ?? JSON.stringify(tree()[0].cells.slice(0, 6).map((c) => [c.name, c.custom, c.visible]))}`);
  };
  // a cell moved down, to the place of the cell 3 (moveRows: put after it), and back up
  expect('cell-move 0 1 3', edit('cell-move 0 1 3') && names().join() === [start[0], start[2], start[3], start[1], ...start.slice(4)].join());
  expect('cell-move 0 3 1', edit('cell-move 0 3 1') && names().join() === start.join());
  // a cell of the "More" (the master Clefs' cells the palette has not got) moved in before the cell 2: as it is
  const more = json(call('leve_action_palette_pool', 'number', ['number', 'number'], [0, -1]));
  const poolCell = more.cells[0];
  const poolName = master[masterClefs].cells[poolCell].name;
  expect('drop of a cell of "More"', edit(`drop 0 2 move master ${masterClefs} ${poolCell}`) && tree()[0].cells[2].name === poolName && !tree()[0].cells[2].custom);
  // a cell the palette has (Palette::indexOfCell: the same element, name, offsets, visibility): shown, not put in again
  const count = tree()[0].cells.length;
  expect('drop of a cell the palette has', edit('drop 0 0 move cell 0 3') && tree()[0].cells.length === count && tree()[0].cells[3].name === start[2]);
  // the master's cell while the palette has it hidden (not the same: the visibility differs): put in again, as it is
  edit('cell-visible 0 2 0');
  expect('drop of a cell the palette hides', edit(`drop 0 0 move master ${masterClefs} ${poolCell}`) && tree()[0].cells.length === count + 1 && tree()[0].cells[0].name === poolName && tree()[0].cells[3].visible === false);
  // copied (Ctrl): a custom copy
  expect('drop copied', edit('drop 0 0 copy cell 0 4') && tree()[0].cells[0].custom && tree()[0].cells[0].name === tree()[0].cells[5].name);
  // only an element (Insert special characters): copied as a custom cell; not moved
  expect('a special character moved', !edit('drop 0 0 move sym segno'));
  expect('a special character copied', edit('drop 0 1 copy sym segno') && tree()[0].cells[1].custom && tree()[0].cells[1].type === 'Symbol');
  // an element of the score: a staccato dropped on a note (and selected), pressed with Ctrl+Shift, dragged into the palette
  const [np, nx, ny] = dropPoint('n:1:1');
  // (the other note found before: finding a point clears the selection)
  const [op, ox, oy] = dropPoint('n:1:2');
  act('palette-drop', `${np} ${nx} ${ny} 0 master ${searched('Staccato above').join(' ')}`);
  // (where it is: the picture of the selection, its rectangle less the 4 units around it)
  const placed = json(call('leve_action_drag_picture', 'number', [], []));
  const sp = placed?.page;
  const [sx, sy, sw, sh] = placed?.drop ?? [];
  const select = (page, x, y) => json(call('leve_select', 'number', ['number', 'number', 'number', 'number', 'number', 'number'], [page, x, y, 2, 11, 0]));
  const notePress = select(np, nx, ny);
  expect('Ctrl+Shift on a note', notePress?.outgoing === false && notePress.count === 1, JSON.stringify(notePress)?.slice(0, 200));
  const press = sp === undefined ? null : select(sp, sx + sw / 2, sy + sh / 2);
  expect('Ctrl+Shift on the staccato', press?.outgoing === true && press.count === 1, JSON.stringify(press)?.slice(0, 200));
  const picture = json(call('leve_action_drag_picture', 'number', [], []));
  expect('the picture of the staccato', !!picture?.drop && picture.drop[2] > 0 && picture.drop[3] > 0, JSON.stringify(picture)?.slice(0, 200));
  expect('the staccato dropped into the palette', edit('drop 0 0 copy score') && tree()[0].cells[0].custom && tree()[0].cells[0].type === 'Articulation');
  // and dragged to another note of the score: a copy there
  const staccatos = () => (mainOf(saved()).match(/<Articulation>/g) ?? []).length;
  const before = staccatos();
  const copied = act('palette-drop', `${op} ${ox} ${oy} 0 score`);
  expect('the staccato dropped on another note', copied.edited && staccatos() === before + 1, `${before} -> ${staccatos()}`);
  // refused with the palette's editing off
  edit('editable 0 0');
  expect('editing off', !edit('drop 0 0 copy sym segno') && !edit('cell-move 0 0 1') && !edit(`drop 0 0 move master ${masterClefs} ${more.cells[1]}`));
  edit('editable 0 1');
  // kept in the XML, read again the same
  const now = tree();
  const again = json(call('leve_action_palettes', 'number', ['string', 'number'], [ACTIONS, 0])).palettes;
  const strip = (palettes) => JSON.stringify(palettes.map((p) => p.cells.map((c) => [c.name, c.type, c.visible, c.custom])));
  expect('the tree read again', strip(again) === strip(now), 'not the same');
  console.log('drags into a palette: a cell moved down and up, a cell of "More" put in, one the palette has shown (one it hides put in again), copied, a special character, and a staccato dragged out of the score (and onto another note); none with the editing off');
  engine.FS.unlink(USER);
  call('leve_action_palettes', 'number', ['string', 'number'], [ACTIONS, 0]);
}

// Item L10g11: drops into a palette's "More" popup (leve_action_palette_edit's "pool-drop": the pool's
// UserPaletteController, _visible false, not custom, not userEditable; "custom-drop": the custom elements' controller,
// custom), and a cell of the Master palette's window, which drags only its element ("element"). Checked by the source
// (paletteprovider.cpp, palettemodel.cpp, MoreElementsPopup.qml, PaletteGridView.qml, palettewidget.cpp): the real app's
// palettes are not dragged by the recorder (tools/leve/text-real.ps1).
{
  const USER = '/work/palettes.xml';
  const tree = () => json(call('leve_action_palettes', 'number', ['string', 'number'], ['', 0])).palettes;
  const edit = (command) => call('leve_action_palette_edit', 'number', ['string'], [command]) === 1;
  const pool = () => json(call('leve_action_palette_pool', 'number', ['number', 'number'], [0, -1]));
  const masterClefs = master.findIndex((p) => p.name === 'Clefs');
  const cells = () => tree()[0].cells;
  const expect = (what, ok) => {
    if (!ok) fail(`${what}: ${JSON.stringify(cells().slice(0, 6).map((c) => [c.name, c.custom, c.visible]))}`);
  };
  const start = cells();
  const inPool = (name) => pool().cells.some((c) => master[masterClefs].cells[c].name === name);
  // a cell of the Clefs let go in the Clefs' "More": hidden there (and listed by the "More"), not deleted
  expect('the "More" hides the cell', !inPool(start[1].name) && edit(`pool-drop ${masterClefs} cell 0 1`) && cells()[1].visible === false && cells().length === start.length && inPool(start[1].name));
  // a cell of another palette's type is not found in the Clefs: refused
  expect('the "More": a cell of the Key signatures', !edit(`pool-drop ${masterClefs} cell 1 0`) && tree()[1].cells[0].visible !== false);
  // the master palette's editing counts, not the palette's: hidden with the Clefs' editing off
  edit('editable 0 0');
  expect('the "More" with the editing off', edit(`pool-drop ${masterClefs} cell 0 2`) && cells()[2].visible === false);
  edit('editable 0 1');
  // a custom cell: refused (the pool takes only cells not custom)
  edit('drop 0 0 copy sym segno');
  expect('the "More": a custom cell', cells()[0].custom && !edit(`pool-drop ${masterClefs} cell 0 0`) && cells()[0].visible === true);
  // the "Custom" list: a cell not custom moved is refused; a custom one found visible in the palette, nothing new
  const count = cells().length;
  expect('"Custom": a cell not custom', !edit('custom-drop 0 0 move cell 0 4'));
  expect('"Custom": a custom cell it has', edit('custom-drop 0 0 move cell 0 0') && cells().length === count);
  // a custom cell of another palette moved: put in, visible and custom, before the row given
  edit('drop 1 0 copy sym coda');
  const coda = tree()[1].cells[0];
  expect('"Custom": a custom cell of another palette', coda.custom && edit('custom-drop 0 3 move cell 1 0') && cells().length === count + 1 && cells()[3].name === coda.name && cells()[3].custom && cells()[3].visible !== false);
  // copied (Ctrl, or an element): a custom cell, visible; refused with the editing off
  expect('"Custom": copied', edit('custom-drop 0 0 copy cell 0 5') && cells()[0].custom && cells().length === count + 2);
  edit('editable 0 0');
  expect('"Custom" with the editing off', !edit('custom-drop 0 0 copy sym segno'));
  edit('editable 0 1');
  // a cell of the Master palette's window (PaletteWidget: the element's MIME data only): copied with the element's name
  const treble = master[masterClefs].cells[0];
  expect('the Master palette window: moved', !edit(`drop 0 0 move element master ${masterClefs} 0`));
  expect('the Master palette window: copied', edit(`drop 0 0 copy element master ${masterClefs} 0`) && cells()[0].custom && cells()[0].type === treble.type && cells()[0].name !== treble.name);
  console.log('drags into a "More" popup: a cell hidden by its grid (not one of another type, or custom; with the editing off too), the "Custom" list (a custom cell moved, one copied; not one not custom, nor with the editing off), and a cell of the Master palette window copied as an element');
  engine.FS.unlink(USER);
  call('leve_action_palettes', 'number', ['string', 'number'], [ACTIONS, 0]);
}

// Item L10g6: the Master palette's editors (leve::editorPaletteTree: KeyEditor's palette, TimeDialog's, and KeyEditor's
// accidentals). Checked by the source (masterpalette.cpp, keyedit.cpp, timedialog.cpp), not by the real app: its
// canvas and its fields are not reached by the recorder (tools/leve/text-real.ps1).
{
  const editors = () => json(call('leve_action_palettes', 'number', ['string', 'number'], ['', 2])).palettes;
  const sig = (command) => json(call('leve_action_sig_editor', 'number', ['string'], [command]));
  const canvas = (which, command) => json(call('leve_action_key_canvas', 'number', ['number', 'string', 'number', 'number'], [which, command, 400, 96]));
  const tree = editors();
  const BEAM_ICONS = 'beam-join,beam-break-left,beam-break-inner-8th,beam-break-inner-16th';
  if (tree.length !== 4 || tree[0].type !== 'KeySig' || tree[1].type !== 'TimeSig' || tree[2].type !== 'Accidental' || tree[3].cells.map((c) => c.action).join() !== BEAM_ICONS) fail(`the editors' tree: ${JSON.stringify(tree.map((p) => [p.name, p.type]))}`);
  else if (!tree[0].cells.every((c) => c.readOnly) || tree[1].cells.some((c) => c.readOnly)) fail("the editors' cells: KeyEditor's built-in ones read only, TimeDialog's not");
  else console.log(`the editors: ${tree[0].cells.length} key signatures (read only), ${tree[1].cells.length} time signatures, ${tree[2].cells.length} accidentals, the Beam selector's ${tree[3].cells.length} icons`);
  tree.forEach((palette, index) => {
    const [w, h] = palette.grid;
    const cells = json(call('leve_action_palette_cells', 'number', ['number', 'number', 'number', 'number', 'string', 'number', 'number', 'number'], [index, w, h, 1, '#000000', 2, 0, 0]));
    if (!cells || cells.cells[2] !== palette.cells.length) fail(`editors ${palette.name}: its cells were not drawn`);
  });
  // TimeDialog: a cell clicked fills the fields (paletteChanged); 4/4 first (sp->setSelected(2))
  const third = sig('time-cell 2');
  if (!third?.timeSig || third.z !== 4 || third.n !== 4) fail(`time-cell 2: ${JSON.stringify(third)}`);
  // a cell added from the cell 3/4 is the master's 3/4 applied, with the beams' groups written (TimeDialog's
  // sig->setGroups(groups()): NoteGroups' chords, Groups::addStop at each beam's start; the master's cell has none)
  const threeFour = tree[1].cells.findIndex((_, c) => sig(`time-cell ${c}`)?.z === 3 && sig(`time-cell ${c}`)?.n === 4);
  // (item L10g10: Add takes the NoteGroups' groups, set from the cell as paletteChanged does)
  sig(`groups-set 0 3 4 ${threeFour}\t3\t4`);
  const added = sig(`time-add 3 4 0 1\t\t`);
  const timesNow = editors()[1].cells.length;
  if (added?.added !== tree[1].cells.length || timesNow !== tree[1].cells.length + 1) fail(`time-add: ${JSON.stringify(added)}, ${timesNow} cells`);
  leve.open(SCORE);
  json(call('leve_select_measure', 'number', ['number', 'number', 'number'], [1, 0, 0]));
  act('palette-apply', `editor 1 ${added.added} 0`);
  const ours = mainOf(saved());
  leve.open(SCORE);
  json(call('leve_select_measure', 'number', ['number', 'number', 'number'], [1, 0, 0]));
  const masterTimes = master.findIndex((p) => p.type === 'TimeSig');
  const masterThree = master[masterTimes].cells.findIndex((c) => c.name.startsWith('3/4'));
  act('palette-apply', `master ${masterTimes} ${masterThree} 0`);
  const groups = ours.match(/\n *<Groups>[\s\S]*?<\/Groups>/)?.[0] ?? '';
  const nodes = [...groups.matchAll(/<Node pos="(\d+)" action="(\d+)"\/>/g)].map((m) => `${m[1]}:${m[2]}`).join(' ');
  if (ours.replace(groups, '') !== mainOf(saved()) || !ours.includes('<sigN>3</sigN>')) fail(`3/4 made in TimeDialog and the master's 3/4: ${firstDifference(ours.replace(groups, ''), mainOf(saved()))}`);
  else if (!nodes) fail("3/4's groups: none written");
  else console.log(`TimeDialog's Add of 3/4 applied: the master palette's 3/4, with its groups (${nodes})`);
  // a new one, 7/16 with texts of its own (zText and nText: TimeSig::setNumeratorString)
  const seven = sig(`time-add 7 16 -1 1\t2+5\t16`);
  leve.open(SCORE);
  json(call('leve_select_measure', 'number', ['number', 'number', 'number'], [1, 0, 0]));
  act('palette-apply', `editor 1 ${seven?.added} 0`);
  const sevenSig = [...mainOf(saved()).matchAll(/<TimeSig>[\s\S]*?<\/TimeSig>/g)].map((m) => m[0]).find((t) => t.includes('<sigN>7</sigN>')) ?? '';
  if (!sevenSig.includes('<sigD>16</sigD>') || !sevenSig.includes('<textN>2+5</textN>') || !sevenSig.includes('<textD>16</textD>')) fail(`7/16 with "2+5": ${sevenSig}`);
  else console.log('TimeDialog\'s Add of 7/16 with the texts "2+5" and "16": both texts kept (one differs from its number)');
  // KeyEditor: two accidentals dropped on the canvas (a sharp, then a flat after it), a press on nothing, Add: the
  // custom key signature applied; then Clear
  const accidentals = tree[2].cells;
  const sharp = accidentals.findIndex((c) => c.name === 'Sharp');
  const flat = accidentals.findIndex((c) => c.name === 'Flat');
  canvas(0, 'clear');
  canvas(0, `drag ${sharp} 60 40`);
  let state = canvas(0, `drop ${sharp} 60 40 0`).keyCanvas;
  state = canvas(0, `drop ${flat} 60 50 0`).keyCanvas;
  if (state.count !== 2) fail(`two accidentals dropped: ${JSON.stringify(state)}`);
  canvas(0, 'press 400 90');
  state = canvas(0, 'release 0').keyCanvas;
  if (state.selected !== -1) fail(`a press on nothing selects nothing: ${JSON.stringify(state)}`);
  const drawn = canvas(0, 'draw');
  if (!drawn || drawn.keyCanvas.count !== 2 || Object.keys(drawn).length < 4) fail(`the canvas was not drawn: ${JSON.stringify(drawn)?.slice(0, 200)}`);
  const keysBefore = editors()[0].cells.length;
  const key = sig('key-add 0 1');
  const keys = editors()[0];
  if (key?.added !== keysBefore || keys.cells.length !== keysBefore + 1 || keys.cells.at(-1).readOnly) fail(`key-add: ${JSON.stringify(key)}`);
  leve.open(SCORE);
  json(call('leve_select_measure', 'number', ['number', 'number', 'number'], [1, 0, 0]));
  act('palette-apply', `editor 0 ${key?.added} 0`);
  const keyScore = mainOf(saved());
  const keySig = keyScore.match(/<KeySig>[\s\S]*?<\/KeySig>/)?.[0] ?? '';
  const defs = [...keySig.matchAll(/<sym>(\w+)<\/sym>\s*<def degree="(\d+)"/g)].map((m) => `${m[1]}@${m[2]}`);
  if (!keySig.includes('<custom>1</custom>') || defs.length !== 2) fail(`the custom key signature: ${keySig}`);
  else console.log(`KeyEditor: a sharp and a flat dropped, Add, applied: a custom key signature (${defs.join(', ')})`);
  canvas(0, 'clear');
  if (canvas(0, 'draw').keyCanvas.count !== 0) fail('Clear left accidentals');
  // Delete: a cell of the user's, not a built-in one
  if (sig('cell-delete 0 0')?.deleted) fail('a built-in key signature was deleted');
  if (!sig(`cell-delete 1 ${seven?.added}`)?.deleted || editors()[1].cells.length !== timesNow) fail('the 7/16 cell was not deleted');
  // the files written (MasterPalette's closeEvent: Palette::writeToFile) and read again in a new engine's tree
  const files = sig('save');
  if (!files?.keys || !files?.times) fail(`save: ${JSON.stringify(files)}`);
  else console.log(`the editors' palettes written: ${files.keys} and ${files.times}`);
  // "Create time signature" of the Time signatures' "More" (PaletteElementEditor::onElementAdded): the signature made
  // (not kept in TimeDialog's palette) put at the palette's end as a custom cell; a palette whose editing is off takes
  // nothing (UserPaletteController::insert)
  const user = () => json(call('leve_action_palettes', 'number', ['string', 'number'], ['', 0])).palettes;
  const timesUser = user().findIndex((p) => p.type === 'TimeSig');
  const count = user()[timesUser].cells.length;
  const alone = sig('time-add 5 8 -1 0\t5\t8');
  const edit = (command) => call('leve_action_palette_edit', 'number', ['string'], [command]) === 1;
  if (alone?.added !== -1 || editors()[1].cells.length !== timesNow) fail(`time-add alone: ${JSON.stringify(alone)}`);
  edit(`editable ${timesUser} 0`);
  if (edit(`custom ${timesUser}`)) fail('a palette not editable took the custom cell');
  edit(`editable ${timesUser} 1`);
  const last = edit(`custom ${timesUser}`) ? user()[timesUser].cells.at(-1) : null;
  if (!last?.custom || user()[timesUser].cells.length !== count + 1) fail(`custom: ${JSON.stringify(last)}`);
  else console.log(`"Create time signature" of the palette's "More": 5/8 put at the palette's end, custom ("${last.name}")`);
  engine.FS.unlink('/work/palettes.xml');
  call('leve_action_palettes', 'number', ['string', 'number'], [ACTIONS, 0]);
}

// Item L10g10: the beam groups of Create time signature (NoteGroups): its three examples drawn, a note clicked, an icon
// of the Beam selector dropped, "Also change shorter notes" and Reset, by the source (noteGroups.cpp); and the steps of
// tests/fixtures/palettes/group-steps.json on recorded.mscz against the real app's .mscx after the same step (gNN.mscz,
// by text-real.ps1 -prefix g: the Master palette opened, Time signatures, notes of the examples clicked by their places
// on the screen, Add, and the cell added clicked, which applies it). "grp:cell:C" is paletteChanged of the cell C (the
// fields and the groups set from it), "grp:click:V:I:S" a note clicked (the example V's chord I, S "Also change shorter
// notes"), "grp:add" Add and the cell added applied. The real app's Beam selector could not be dragged by the recorder
// (its pen drag did not start a drag of the QWidget palette), so its drop is checked by the source only.
{
  const sig = (command) => json(call('leve_action_sig_editor', 'number', ['string'], [command]));
  const view = (which, v, target = -1) => json(call('leve_action_note_groups', 'number', ['number', 'number', 'number', 'number'], [which, v, 1, target]));
  const modes = (which, v) => view(which, v)?.noteGroups.notes.map((n) => n[4]).join('') ?? '';
  if (view(1, 0)) fail('a NoteGroups not set was drawn');
  sig('groups-set 1 4 4 -1\t4\t4');
  const drawn = [0, 1, 2].map((v) => view(1, v));
  const counts = drawn.map((d) => d?.noteGroups.notes.length).join();
  // (4/4's endings: eighths by 4, 16ths by 4, 32nds by 8; BeamMode 0 AUTO, 2 BEGIN, 3 BEGIN16, 4 BEGIN32)
  const before = [0, 1, 2].map((v) => modes(1, v));
  if (counts !== '8,16,32' || drawn.some((d) => !d || Object.keys(d).length < 3 || !(d.noteGroups.size[0] > 0)) || before[0] !== '00002000') fail(`NoteGroups 4/4: ${counts} ${before.join(' ')}`);
  else console.log(`NoteGroups 4/4: 8, 16 and 32 notes drawn (${drawn.map((d) => d.noteGroups.size.map(Math.round).join('x')).join(', ')} pixels)`);
  sig('groups-click 1 0 2 0');
  sig('groups-click 1 0 2 0');
  const twice = modes(1, 0);
  sig('groups-click 1 0 3 0');
  sig('groups-beam 1 1 5 3 0');
  sig('groups-click 1 1 4 1');
  const after = [0, 1, 2].map((v) => modes(1, v));
  const toggled = before[1][4] === '0' ? '2' : '0';
  if (twice !== before[0] || after[0] !== '00022000' || after[1][5] !== '4' || after[1][4] !== toggled || after[2][8] !== toggled || after[2][10] !== before[2][10])
    fail(`NoteGroups: a note clicked twice, a beam dropped, the shorter notes: ${after.join(' ')}`);
  else console.log('NoteGroups: a click starts the beam and a second joins it, an icon dropped (break inner 16th), and a click with "Also change shorter notes" changes the 32nd at its time');
  const targeted = view(1, 1, 3);
  if (!targeted || JSON.stringify(targeted) === JSON.stringify(view(1, 1))) fail('NoteGroups: the drop target not drawn');
  sig('groups-reset 1');
  if ([0, 1, 2].map((v) => modes(1, v)).join() !== before.join()) fail('NoteGroups: Reset did not give the groups back');
  else console.log('NoteGroups: Reset gives back the groups it was set with');

  leve.open(SCORE);
  const groupSteps = JSON.parse(readFileSync(join(fixtures, 'group-steps.json'), 'utf8'));
  let fields = null;
  groupSteps.forEach((step, index) => {
    const name = `g${String(index + 1).padStart(2, '0')}`;
    for (const token of step.keys) {
      if (token.startsWith('find:')) {
        act('action://notation/cancel');
        act('action://notation/cancel');
        if (!findLikeApp(call, json, token.slice(5))?.found) fail(`${name}: Find ${token.slice(5)} found nothing`);
      } else if (token.startsWith('grp:cell:')) {
        const cell = Number(token.slice(9));
        fields = sig(`time-cell ${cell}`);
        sig(`groups-set 0 ${fields.z} ${fields.n} ${cell}\t${fields.zText}\t${fields.nText}`);
      } else if (token.startsWith('grp:click:')) {
        const [v, i, s] = token.slice(10).split(':');
        if (!sig(`groups-click 0 ${v} ${i} ${s}`)) fail(`${name}: ${token} not done`);
      } else if (token === 'grp:add') {
        const added = sig(`time-add ${fields.z} ${fields.n} 0 1\t${fields.zText}\t${fields.nText}`);
        if (!(added?.added >= 0) || !act('palette-apply', `editor 1 ${added.added} 0`).edited) fail(`${name}: Add and the cell applied did not edit`);
        sig(`cell-delete 1 ${added.added}`);
      } else if (!token.startsWith('real:')) throw new Error(`no token ${token}`);
    }
    const ours = mainOf(saved());
    const real = mainOf(unzipSync(readFileSync(join(fixtures, `${name}.mscz`))));
    if (writeTo) {
      writeFileSync(join(writeTo, `${name}.ours.mscx`), ours);
      writeFileSync(join(writeTo, `${name}.real.mscx`), real);
    }
    console.log(`${name} ${step.name}: ${ours === real ? "the real app's .mscx" : 'DIFFERENT'}`);
    if (ours !== real) fail(`${name}: ${firstDifference(ours, real)}`);
  });
}

// Item L10g9: the Master palette's Symbols (SymbolDialog). The music fonts (the score's first chosen), every range made
// and drawn in pieces, the search (the names in any case), and the steps of tests/fixtures/palettes/symbol-steps.json on
// recorded.mscz, each against the real app's .mscx after the same step (yNN.mscz, by text-real.ps1 -prefix y: the Master
// palette opened, Symbols, a cell clicked by its place on the screen, System flag, the font Bravura chosen, a search
// typed, the range Analytics). A step's "msym:RANGE:FONT:SEARCH:SYSTEM:CELL" makes the palette of that range, font,
// search and system flag, and applies its cell CELL as the page does ("palette-apply msym <SMuFL name> <font>
// <system> M"); then Undo to the start, Redo, and the changes done again in the score opened anew.
{
  leve.open(SCORE);
  const fonts = json(call('leve_action_symbol_fonts', 'number', [], []));
  const ranges = json(call('leve_action_symbol_ranges', 'number', [], []));
  const names = fonts?.fonts.map(([name]) => name) ?? [];
  const DESKTOP_FONTS = ['Bravura', 'Leland', 'Emmentaler', 'Gonville', 'MuseJazz', 'Petaluma', 'Finale Maestro', 'Finale Broadway'];
  if (JSON.stringify(names) !== JSON.stringify(DESKTOP_FONTS) || names[fonts.score] !== 'Leland' || fonts.fonts.some(([, file]) => !file.endsWith('.otf')))
    fail(`the symbols' fonts: ${JSON.stringify(fonts)}`);
  else console.log(`symbols' fonts: ${names.join(', ')}; the score's: ${names[fonts.score]}`);
  const make = (range, font, search = '', system = 0) =>
    json(call('leve_action_symbol_palette', 'number', ['number', 'number', 'string', 'number'], [range, font, search, system]));
  const draw = (first, count) =>
    json(call('leve_action_palette_cells', 'number', ['number', 'number', 'number', 'number', 'string', 'number', 'number', 'number'], [0, 64, 64, 1, '#000000', 3, first, count]));
  let cells = 0;
  ranges.forEach(([name, count], index) => {
    const made = make(index, fonts.score);
    if (!made || made.cells.length !== count || made.grid.join() !== '64,64') fail(`range ${name}: ${made?.cells.length} cells of ${count}`);
    else cells += count;
  });
  const all = ranges.findIndex(([name]) => name === 'All symbols');
  const allMade = make(all, fonts.score);
  const pieces = [[0, 64], [64, 64], [allMade.cells.length - 10, 64]].map(([first, count]) => draw(first, count)?.cells[2]);
  if (allMade.cells.length !== ranges[all][1] || pieces.join() !== '64,64,10') fail(`All symbols drawn in pieces: ${pieces.join()}`);
  else console.log(`symbols: ${ranges.length} ranges made, ${cells} cells; All symbols (${allMade.cells.length}) drawn in pieces of 64`);
  const sharp = make(all, 0, 'SHARP');
  if (!sharp?.cells.length || sharp.cells.some(([, n]) => !n.toLowerCase().includes('sharp')) || make(all, 0, 'qqzzqq').cells.length) fail(`symbols' search: ${sharp?.cells.length}`);
  else console.log(`symbols' search "SHARP": ${sharp.cells.length} cells, every name with "sharp"`);

  ops = [];
  const opened = mainOf(saved());
  let lastSymbol = opened;
  const symbolSteps = JSON.parse(readFileSync(join(fixtures, 'symbol-steps.json'), 'utf8'));
  symbolSteps.forEach((step, index) => {
    const name = `y${String(index + 1).padStart(2, '0')}`;
    for (const token of step.keys) {
      if (token.startsWith('find:')) {
        act('action://notation/cancel');
        act('action://notation/cancel');
        if (!findLikeApp(call, json, token.slice(5))?.found) fail(`${name}: Find ${token.slice(5)} found nothing`);
      } else if (token.startsWith('msym:')) {
        const [range, font, search, system, cell] = token.slice(5).split(':').map((v) => v.replaceAll('%20', ' '));
        const r = ranges.findIndex(([n]) => n === range);
        const f = names.indexOf(font);
        const made = make(r, f, search, Number(system));
        const symbol = made?.cells[Number(cell)]?.[0];
        if (!symbol || !act('palette-apply', `msym ${symbol} ${f} ${system} 0`).edited) fail(`${name}: ${token} did not edit`);
      } else if (!token.startsWith('real:')) throw new Error(`no token ${token}`);
    }
    const ours = mainOf(saved());
    lastSymbol = ours;
    const real = mainOf(unzipSync(readFileSync(join(fixtures, `${name}.mscz`))));
    if (writeTo) {
      writeFileSync(join(writeTo, `${name}.ours.mscx`), ours);
      writeFileSync(join(writeTo, `${name}.real.mscx`), real);
    }
    console.log(`${name} ${step.name}: ${ours === real ? "the real app's .mscx" : 'DIFFERENT'}`);
    if (ours !== real) fail(`${name}: ${firstDifference(ours, real)}`);
  });
  const kept = ops.slice();
  let undos = 0;
  while (act('action://notation/undo').done) undos += 1;
  if (mainOf(saved()) !== opened) fail('symbols undone to the start, the score is not the one opened');
  for (let i = 0; i < undos; i++) act('action://notation/redo');
  if (mainOf(saved()) !== lastSymbol) fail("symbols redone to the end, the score is not the last step's");
  else console.log(`symbols: undo ${undos} times, the score opened; redo, the last step's`);
  leve.open(SCORE);
  // (done again with no Symbols palette made: the cell names itself)
  make(all, 0, 'qqzzqq');
  for (const op of kept) {
    const ok = op[0] === 'undo' || op[0] === 'redo'
      ? call('leve_undo', 'number', ['number'], [op[0] === 'undo' ? 1 : 0])
      : call('leve_action_replay', 'number', ['string', 'string', 'string'], [op[1], op[2], op[3]]);
    if (ok !== 1) fail(`${op[2] ?? op[0]} done again did not edit`);
  }
  call('leve_action_replay', 'number', ['string', 'string', 'string'], ['S \n', '', '']);
  if (mainOf(saved()) !== lastSymbol) fail(`symbols: opened again with the changes done again, not the last step's: ${firstDifference(mainOf(saved()), lastSymbol)}`);
  else console.log(`symbols: opened again, ${kept.length} changes done again: the last step's`);
}

// Item L10g7: the instrument change and the fretboard diagram, applied and dropped. Checked by the source
// (notationinteraction.cpp's selectInstrument, doDropStandard, applyDropPaletteElement and doFinishAddFretboardDiagram):
// the real app's Instruments dialog is not reached by the recorder. The real app's drop of a blank diagram, its chord
// symbol typed, is d18 above.
{
  const [ip, ic] = searched('Instrument change');
  const [bp, bc] = searched('Blank');
  if (master[bp].cells[bc].name !== 'Blank' || master[bp].name !== 'Fretboard diagrams') fail(`the search's Blank: ${master[bp].name}`);
  const instrumentChanges = (text) => (text.match(/<InstrumentChange>/g) ?? []).length;
  const select = (measure) => {
    act('action://notation/cancel');
    act('action://notation/cancel');
    json(call('leve_select_measure', 'number', ['number', 'number', 'number'], [measure - 1, 0, 0]));
  };
  leve.open(SCORE);
  const opened = mainOf(saved());
  // Applied with no instrument: the page is asked for one (the Instruments dialog), and nothing changes
  select(5);
  const asked = act('palette-apply', `master ${ip} ${ic} 0`);
  if (asked.dialog !== 'selectinstrument' || asked.edited || mainOf(saved()) !== opened) fail(`an instrument change with no instrument: ${JSON.stringify({ dialog: asked.dialog, edited: asked.edited })}`);
  // With one: the instrument change, its instrument and its text ("To %1"), and the key signature of the transposition
  const applied = act('palette-apply', `master ${ip} ${ic} 0 bb-clarinet`);
  let text = mainOf(saved());
  if (!applied.edited || instrumentChanges(text) !== 1 || !text.includes('<Instrument id="bb-clarinet">') || !text.includes('<text>To Clarinet</text>')) fail('an instrument change applied with bb-clarinet');
  else console.log('an instrument change applied: asked for its instrument, then bb-clarinet set up, "To Clarinet" (its track name)');
  // An instrument that is none: nothing
  select(7);
  if (act('palette-apply', `master ${ip} ${ic} 0 no-such-instrument`).edited || instrumentChanges(mainOf(saved())) !== 1) fail('an instrument change with no such instrument edited');
  act('action://notation/undo');
  if (mainOf(saved()) !== opened) fail('the instrument change undone: not the score opened');
  // Dropped on a note: asked first, then the piccolo
  const [np, nx, ny] = dropPoint('n:7:1');
  const dropAsked = act('palette-drop', `${np} ${nx} ${ny} 0 master ${ip} ${ic}`);
  if (dropAsked.dialog !== 'selectinstrument' || dropAsked.edited) fail('an instrument change dropped with no instrument: not asked');
  const dropped = act('palette-drop', `${np} ${nx} ${ny} 0 master ${ip} ${ic} piccolo`);
  text = mainOf(saved());
  if (!dropped.edited || instrumentChanges(text) !== 1 || !text.includes('<Instrument id="piccolo">')) fail('an instrument change dropped with piccolo');
  else console.log('an instrument change dropped on a note: asked, then piccolo');
  // What the drag shows over a note: taken, the score as it was
  const before = mainOf(saved());
  const target = (source) => json(call('leve_action_drop_target', 'number', ['number', 'number', 'number', 'number', 'number', 'string'], [np, nx, ny, 0, 1, source]));
  if (!target(`master ${ip} ${ic}`)?.accepted || !target(`master ${bp} ${bc}`)?.accepted || mainOf(saved()) !== before) fail('the drop targets of an instrument change and a fretboard diagram');
  else console.log('drop targets of an instrument change and a blank fretboard diagram over a note: taken');

  // A blank diagram applied: its chord symbol added and edited (a command of its own), typed, and Undo takes away the
  // chord symbol first, then the diagram
  leve.open(SCORE);
  select(9);
  const blank = act('palette-apply', `master ${bp} ${bc} 0`);
  if (!blank.selection.text?.harmony) fail(`a blank diagram applied: no chord symbol edited (${JSON.stringify(blank.selection.text)?.slice(0, 80)})`);
  typeText('Am');
  act('action://notation/cancel');
  text = mainOf(saved());
  if (!/<FretDiagram>[\s\S]*<Harmony>[\s\S]*<root>17<\/root>[\s\S]*<\/FretDiagram>/.test(text)) fail('a blank diagram applied: no Am in it');
  act('action://notation/undo');
  if (!mainOf(saved()).includes('<FretDiagram>') || /<Harmony>/.test(mainOf(saved()))) fail('a blank diagram applied, undone once: not the diagram alone');
  act('action://notation/undo');
  if (mainOf(saved()) !== mainOf(unzipSync(readFileSync(SCORE)))) fail('a blank diagram applied, undone twice: not the score opened');
  else console.log('a blank fretboard diagram applied: its chord symbol edited, Am typed; undone, the chord symbol, then the diagram');
  // Its chord symbol left empty: only the chord symbol goes
  select(9);
  act('palette-apply', `master ${bp} ${bc} 0`);
  act('action://notation/cancel');
  text = mainOf(saved());
  if (!text.includes('<FretDiagram>') || /<Harmony>/.test(text)) fail('a blank diagram with its chord symbol left empty');
  // A diagram with its chord (C): nothing edited
  const cp = master.findIndex((p) => p.name === 'Fretboard diagrams');
  const withChord = master[cp].cells.findIndex((cell) => cell.name === 'C');
  select(11);
  const c = act('palette-apply', `master ${cp} ${withChord} 0`);
  if (master[cp].name !== 'Fretboard diagrams' || c.selection.text) fail('the diagram C applied: a chord symbol edited');
  else console.log('a blank diagram with its chord symbol left empty keeps the diagram alone; the diagram C starts no editing');
}

process.exitCode = failures ? 1 : 0;
