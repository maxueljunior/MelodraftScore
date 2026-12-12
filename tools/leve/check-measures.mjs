// Item L10b (Add > Measures, Frames and Image; Tools > Measures; Remove selected range; Remove empty trailing measures):
// the engine does tests/fixtures/measures/steps.json on tests/fixtures/note-input/recorded.mscz, by the codes the page
// sends (leve_action), and after each step its .mscx is the real MuseScore Studio 4.7.6's, saved after the same step by
// tools/leve/measures-real.ps1 (tests/fixtures/measures/sNN.mscz), without the <eid>s (random in both). Then Undo to the
// start saves the score opened, Redo to the end the last step's, and the score opened again with the changes kept done
// again (leve_action_replay, as the page does when the engine let the score go) the last step's too.
//   node tools/leve/check-measures.mjs [--write <folder>]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { strFromU8, unzipSync } from 'fflate';
import { startEngine } from './engine.mjs';
import { findLikeApp } from './find-step.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const fixtures = join(root, 'tests/fixtures/measures');
const writeTo = process.argv.includes('--write') ? process.argv[process.argv.indexOf('--write') + 1] : null;
const STEPS = JSON.parse(readFileSync(join(fixtures, 'steps.json'), 'utf8'));
const SCORE = join(root, 'tests/fixtures/note-input/recorded.mscz');
const IMAGE = join(root, 'tests/fixtures/note-input/paste-image.png');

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

/** The main .mscx of a saved score (and its pictures' names), without the <eid>s */
const mainOf = (files) => {
  const entry = Object.keys(files).find((f) => f.endsWith('.mscx') && !f.includes('/'));
  return strFromU8(files[entry]).replace(/<eid>[^<]*<\/eid>/g, '');
};
const picturesOf = (files) => Object.keys(files).filter((f) => f.startsWith('Pictures/')).sort().join(', ');
function saved() {
  if (call('leve_save_mscz', 'number', ['string'], ['/work/check.mscz']) !== 1) throw new Error('could not save');
  return unzipSync(engine.FS.readFile('/work/check.mscz'));
}
/** The first line where two texts differ, with a little around it */
function firstDifference(a, b) {
  const x = a.split('\n');
  const y = b.split('\n');
  const i = x.findIndex((line, k) => line !== y[k]);
  return `line ${i + 1}: ours ${JSON.stringify(x.slice(i, i + 2))}, real ${JSON.stringify(y.slice(i, i + 2))}`;
}

const ops = [];
let pending = null;
/** An action as the page sends it (noteAction), and the change kept to be done again when it edited */
function act(code, args = '') {
  const reply = json(call('leve_action', 'number', ['string', 'string', 'string', 'string'], [code, args, '', '-']));
  if (!reply) throw new Error(`leve_action does not know ${code}`);
  if (reply.edited) ops.push(['edit', reply.saved, code, args]);
  if (reply.errors.length) console.log(`    (${code}: errors ${reply.errors.join(', ')})`);
  pending = reply.dialog ? code : null;
  return reply;
}

leve.open(SCORE);
const opened = saved();
const imageArgs = `paste-image.png\n${readFileSync(IMAGE).toString('base64')}`;
let last = null;
STEPS.forEach((step, index) => {
  const name = `s${String(index + 1).padStart(2, '0')}`;
  for (const token of step.keys) {
    if (token.startsWith('find:')) {
      // the recorder's Esc, Esc and the measure found and selected (a click on it)
      act('action://notation/cancel');
      act('action://notation/cancel');
      if (!findLikeApp(call, json, token.slice(5))?.found) fail(`${name}: Find ${token.slice(5)} found nothing`);
    } else if (token === 'select-next-measure') {
      json(call('leve_select_action', 'number', ['string'], [token]));
    } else if (token.startsWith('count:')) {
      // the dialog's OK: the action again with its count
      if (!pending) fail(`${name}: no dialog asked for the count`);
      else act(pending, token.slice(6));
    } else if (token === 'image') {
      if (!pending) fail(`${name}: no file was asked for`);
      else act('add-image', imageArgs);
    } else {
      const reply = act(token);
      if (!reply.done) fail(`${name}: ${token} was not done`);
    }
  }
  const ours = saved();
  last = ours;
  const real = unzipSync(readFileSync(join(fixtures, `${name}.mscz`)));
  if (writeTo) {
    mkdirSync(writeTo, { recursive: true });
    writeFileSync(join(writeTo, `${name}.ours.mscx`), mainOf(ours));
    writeFileSync(join(writeTo, `${name}.real.mscx`), mainOf(real));
  }
  const same = mainOf(ours) === mainOf(real);
  const pictures = picturesOf(ours) === picturesOf(real);
  console.log(`${name} ${step.name}: ${same && pictures ? "the real app's .mscx" : 'DIFFERENT'}`);
  if (!same) fail(`${name}: ${firstDifference(mainOf(ours), mainOf(real))}`);
  if (!pictures) fail(`${name}: pictures ${picturesOf(ours)} against ${picturesOf(real)}`);
});

// Undo to the start and Redo to the end, by the pages' Edit > Undo and Redo (leve_action)
const edits = ops.length;
for (let i = 0; i < edits; i++) act('action://notation/undo');
if (mainOf(saved()) !== mainOf(opened)) fail('undone to the start, the score is not the one opened');
else console.log(`undo ${edits} times: the score opened`);
for (let i = 0; i < edits; i++) act('action://notation/redo');
if (mainOf(saved()) !== mainOf(last)) fail('redone to the end, the score is not the last step\'s');
else console.log(`redo ${edits} times: the last step's`);

// The score opened again, the changes kept done again (ops without the undos and redos above)
const kept = ops.slice(0, edits);
leve.open(SCORE);
for (const op of kept) {
  if (call('leve_action_replay', 'number', ['string', 'string', 'string'], [op[1], op[2], op[3]]) !== 1) fail(`${op[2]} done again did not edit`);
}
if (mainOf(saved()) !== mainOf(last)) fail('opened again with the changes done again, the score is not the last step\'s');
else console.log(`opened again, ${kept.length} changes done again: the last step's`);

// The count dialog's Cancel does nothing, and an action without a selection says why (MsError::NO_MEASURE_SELECTED)
leve.open(SCORE);
const asked = act('insert-measures');
if (asked.dialog !== 'selectmeasurescount' || asked.edited) fail('insert-measures without a count did not only ask for it');
act('action://notation/cancel');
const none = act('insert-measure');
if (none.edited || !none.errors.includes("NO_MEASURE_SELECTED")) fail(`insert-measure with nothing selected: ${JSON.stringify(none)}`);
else console.log('nothing selected: insert-measure says NO_MEASURE_SELECTED');
const noImage = act('add-image');
if (noImage.done || noImage.dialog) fail('add-image with nothing selected asked for a file');

process.exitCode = failures ? 1 : 0;
