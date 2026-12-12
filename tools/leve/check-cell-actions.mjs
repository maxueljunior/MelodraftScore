// Item L10g3 (the actions of the palettes' cells by their codes: the shortcuts and the menus): the engine runs the
// actions of tests/fixtures/cell-actions/steps.json on tests/fixtures/note-input/recorded.mscz by the code the page sends
// (leve_action), and after each step its .mscx is the real MuseScore Studio 4.7.6's, saved after the same step by
// tools/leve/text-real.ps1 with the same action's key (tests/fixtures/cell-actions/aNN.mscz; the app started with
// tests/fixtures/cell-actions/shortcuts.xml, the default keys plus Ctrl+Alt+Shift and F1 to F10 for ten actions that have
// none), without the <eid>s. Then Undo to the start, Redo to the end, and the score opened again with the changes kept
// done again (leve_action_replay), as check-palettes.mjs does. And each action's undo name, what an action with
// nothing selected does, and that every code is the engine's.
//   node tools/leve/check-cell-actions.mjs [--write <folder>]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { strFromU8, unzipSync } from 'fflate';
import { startEngine } from './engine.mjs';
import { findLikeApp } from './find-step.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const fixtures = join(root, 'tests/fixtures/cell-actions');
const writeTo = process.argv.includes('--write') ? process.argv[process.argv.indexOf('--write') + 1] : null;
const SCORE = join(root, 'tests/fixtures/note-input/recorded.mscz');
const CELL_ACTIONS = JSON.parse(
  readFileSync(join(root, 'leve/src/actionData.ts'), 'utf8').match(/export const CELL_ACTIONS: string\[\] = (\[[^\]]*\]);/)[1],
);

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
// (the undo stack's last change, leve_parts' "undo")
const undoName = () => json(call('leve_parts', 'number', [], [])).undo;

function runStep(step, name) {
  for (const token of step.keys) {
    if (token.startsWith('find:')) {
      act('action://notation/cancel');
      act('action://notation/cancel');
      if (!findLikeApp(call, json, token.slice(5))?.found) fail(`${name}: Find ${token.slice(5)} found nothing`);
    } else if (token.startsWith('act:')) {
      const code = token.split(':')[1];
      if (!act(code).edited) fail(`${name}: ${code} did not edit`);
    } else if (token === 'undo') act('action://notation/undo');
    else throw new Error(`no token ${token}`);
  }
}

const steps = JSON.parse(readFileSync(join(fixtures, 'steps.json'), 'utf8'));
leve.open(SCORE);
// Every code is the engine's, and on with a score open (isNotationPage)
{
  const enabled = json(call('leve_actions_enabled', 'number', ['string'], [CELL_ACTIONS.join(' ')]));
  const off = CELL_ACTIONS.filter((code) => enabled[code] !== true);
  if (off.length) fail(`the engine has these off or does not know them: ${off.join(' ')}`);
  else console.log(`${CELL_ACTIONS.length} codes, all on`);
}
const opened = mainOf(saved());
let last = opened;
steps.forEach((step, index) => {
  const name = `a${String(index + 1).padStart(2, '0')}`;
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

// Each family's undo name (NotationInteraction's startEdit), on a measure where it changes something (the brackets and
// braces go on accidentals only: measure 17's)
const NAMES = {
  'add-trill': 'Toggle ornament', 'add-down-bow': 'Toggle articulation', grace4: 'Add grace note', 'beam-join': 'Set beam type',
  'add-brackets': 'Add brackets', 'add-braces': 'Add braces', 'add-parentheses': 'Add parentheses', 'clef-bass': 'Add clef',
  'flat-post': 'Add accidental', dive: 'Enter guitar bend',
};
const MEASURE = { 'beam-join': 3, 'add-brackets': 17, 'add-braces': 17 };
for (const [code, name] of Object.entries(NAMES)) {
  leve.open(SCORE);
  runStep({ keys: [`find:${MEASURE[code] ?? 1}`] }, code);
  const reply = act(code);
  const undo = undoName();
  if (!reply.edited || undo !== name) fail(`${code}: edited ${reply.edited}, undo name ${JSON.stringify(undo)}`);
}
console.log(`the undo names of ${Object.keys(NAMES).length} actions`);

// Nothing selected: nothing changes (the grace notes, beams and brackets return; a bend says "No note selected")
leve.open(SCORE);
act('action://notation/cancel');
for (const code of ['add-trill', 'acciaccatura', 'beam-none', 'add-parentheses', 'clef-violin', 'standard-bend', 'sharp-post']) {
  act(code);
}
if (mainOf(saved()) !== opened) fail('with nothing selected, an action changed the score');
else console.log('nothing selected: the score as opened');

leve.close?.();
console.log(failures ? `${failures} failure(s)` : 'no failures');
process.exit(failures ? 1 : 0);
