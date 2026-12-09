// Item L10g (the Palettes panel): the engine applies the cells of tests/fixtures/palettes/steps.json to
// tests/fixtures/note-input/recorded.mscz by the code the page sends ("palette-apply cell P C M", the cell found by its
// English name in leve_action_palettes' tree), and after each step its .mscx is the real MuseScore Studio 4.7.6's, saved
// after the same step by tools/leve/text-real.ps1 (tests/fixtures/palettes/pNN.mscz; there the palettes' search,
// Ctrl+F9, the name typed and Enter, applies the first cell found), without the <eid>s. Then Undo to the start, Redo to
// the end, and the score opened again with the changes kept done again (leve_action_replay). And the tree itself: the
// palettes the panel shows, and every cell of every palette drawn.
//   node tools/leve/check-palettes.mjs [--write <folder>]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { strFromU8, unzipSync } from 'fflate';
import { startEngine } from './engine.mjs';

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

const leve = await startEngine({ quiet: true });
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
const palettes = json(call('leve_action_palettes', 'number', ['string'], [ACTIONS])).palettes;
const shown = palettes.filter((p) => p.visible).map((p) => p.name);
if (JSON.stringify(shown) !== JSON.stringify(SHOWN)) fail(`the palettes shown: ${JSON.stringify(shown)}`);
else console.log(`${palettes.length} palettes, ${shown.length} shown: ${shown.join(', ')}`);
// The panel's headers without the engine (palettes.ts's DEFAULT_PALETTES, the names translated by the palettes' texts in
// the context "palette"): the engine's tree, in English and in each language
const DEFAULT = JSON.parse(
  readFileSync(join(root, 'leve/src/palettes.ts'), 'utf8')
    .match(/export const DEFAULT_PALETTES[^=]*= (\[[\s\S]*?\]);\n/)[1]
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
  const names = json(call('leve_action_palettes', 'number', ['string'], [ACTIONS])).palettes.map((p) => p.name);
  const ours = DEFAULT.map(([name]) => map.get(name) ?? name);
  if (JSON.stringify(ours) !== JSON.stringify(names)) fail(`${code}: the headers' names are not the engine's: ${JSON.stringify(ours)} ${JSON.stringify(names)}`);
  else console.log(`${code}: the headers' names are the engine's`);
}
// (back to English, for the cells' names below)
engine.FS.writeFile('/work/palette-texts.txt', '');
call('leve_status_translate', 'number', ['string'], ['/work/palette-texts.txt']);
if (json(call('leve_action_palettes', 'number', ['string'], [ACTIONS])).palettes[0].name !== 'Clefs') fail('the engine stayed in another language');

let drawn = 0;
palettes.forEach((palette, index) => {
  const [w, h] = palette.grid;
  const cells = json(call('leve_action_palette_cells', 'number', ['number', 'number', 'number', 'number', 'string'], [index, w, h, 1, '#000000']));
  if (!cells || cells.cells[2] !== palette.cells.length) fail(`${palette.name}: its cells were not drawn`);
  else drawn += palette.cells.length;
  const noAction = palette.cells.filter((c) => c.type === 'ActionIcon' && !c.action);
  if (noAction.length) fail(`${palette.name}: ActionIcons with no action: ${noAction.map((c) => c.name).join(', ')}`);
});
console.log(`${drawn} cells drawn`);

/** The cell of that English name: the first in the tree, as the real app's search finds it first */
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
      json(call('leve_select_measure', 'number', ['number', 'number', 'number'], [Number(token.slice(5)) - 1, 0, 0]));
    } else if (token.startsWith('pal:')) {
      const [p, c] = cellOf(token.slice(4).replaceAll('%20', ' '));
      if (!act('palette-apply', `cell ${p} ${c} 0`).edited) fail(`${name}: ${token} did not edit`);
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

// Nothing selected: nothing applied
leve.open(SCORE);
act('action://notation/cancel');
const [p, c] = cellOf('Bass clef');
if (act('palette-apply', `cell ${p} ${c} 0`).edited) fail('with nothing selected, a cell applied edited the score');
else console.log('nothing selected: no edit');

// Insert special characters' cells with no text edited, applied as the palette's (only by the code: the page's window
// closes when the text's editing ends, item L10c4): a Symbol goes on a measure's first note; an FSymbol (a character) is
// taken by no element outside a text (no acceptDrop has FSYMBOL), so nothing changes
leve.open(SCORE);
json(call('leve_select_measure', 'number', ['number', 'number', 'number'], [0, 0, 0]));
const symbol = act('palette-apply', 'sym segno 0');
if (!symbol.edited || !mainOf(saved()).includes('<name>segno</name>')) fail('sym segno: not written');
else console.log('sym segno: written on the note');
const before = mainOf(saved());
act('palette-apply', 'char 266d 0');
if (mainOf(saved()) !== before) fail('char 266d: the score changed');
else console.log('char 266d: taken by nothing, the score as it was');

process.exitCode = failures ? 1 : 0;
