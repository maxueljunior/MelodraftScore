// Item L9r11 of docs/LEVE.md: Edit strings (the action "edit-strings", EditStringData) in the light engine, on
// tests/fixtures/note-input/strings-base.mscz (a tablature with a string tunings in bar 3). The string tunings is
// reached by the keys (Alt+Right, next-element) and the dialog's OK done as the page does it (leve_action with the
// dialog's args). Checks: what the dialog starts from (leve_action_strings); the action off without a string tunings
// selected, and args that are not the dialog's doing nothing; the .mscx saved after OK is the file opened with only the
// instrument's <StringData> changed (ChangeStringData on the instrument, as EditStringData::accept); Undo does not take
// it back (no command is open: UndoStack::pushAndPerform keeps nothing) and the score opened again with the change kept
// done again (leve_action_replay) is the same; a fret entered after it on the lowest string of bar 1 (before the string
// tunings, so the instrument's strings count: Part::stringData) has the new string's pitch. And the .mscx
// the prototype saved after the dialog of edit-strings.json (edit-strings.prototype.mscz).
//   node tools/leve/check-edit-strings.mjs
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { strFromU8, unzipSync } from 'fflate';
import { startEngine } from './engine.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const base = join(root, 'tests/fixtures/note-input/strings-base.mscz');

let failures = 0;
const fail = (message) => {
  failures += 1;
  console.log(`  FAIL ${message}`);
};
const leve = await startEngine({ quiet: true });
const { call, engine } = leve;
const text = (pointer) => {
  if (!pointer) return null;
  const value = engine.UTF8ToString(pointer);
  call('leve_free', null, ['number'], [pointer]);
  return value;
};
const json = (pointer) => JSON.parse(text(pointer) ?? 'null');
const action = (code, args = '') => json(call('leve_action', 'number', ['string', 'string', 'string', 'string'], [code, args, '', '-']));
const select = (code) => json(call('leve_select_action', 'number', ['string'], [code]));
const enabled = (code) => json(call('leve_actions_enabled', 'number', ['string'], [code]))[code];
const mscx = () => {
  if (call('leve_save_mscz', 'number', ['string'], ['/work/check.mscz']) !== 1) throw new Error('could not save');
  const entries = unzipSync(engine.FS.readFile('/work/check.mscz'));
  return strFromU8(Object.entries(entries).find(([name]) => name.endsWith('.mscx'))[1]).replace(/<eid>[^<]*<\/eid>/g, '<eid/>');
};
const mscxOf = (file) => strFromU8(Object.entries(unzipSync(readFileSync(file))).find(([name]) => name.endsWith('.mscx'))[1]).replace(/<eid>[^<]*<\/eid>/g, '<eid/>');

/** The string tunings selected by the keys: bar 3 (Ctrl+Home, Ctrl+Right twice), then Alt+Right until it is */
function selectStringTunings() {
  action('action://notation/cancel');
  action('action://notation/cancel');
  select('first-element');
  for (let k = 1; k < 3; k += 1) select('notation-move-right-quickly');
  for (let k = 0; k < 12 && !enabled('edit-strings'); k += 1) select('next-element');
  return enabled('edit-strings');
}

/** The instrument's <StringData> block (the first one of the file: the part's instrument, before the string tunings) */
const instrumentStringData = (frets, pitches) =>
  `<StringData>\n          <frets>${frets}</frets>\n${pitches.map(([p, open]) => `          <string${open ? ' open="1"' : ''}>${p}</string>\n`).join('')}          </StringData>`;

leve.open(base);
const opened = mscx();
if (enabled('edit-strings')) fail('edit-strings on with nothing selected');
if (text(call('leve_action_strings', 'number', [], [])) !== 'null') fail('leve_action_strings gave strings with nothing selected');
select('first-element');
if (enabled('edit-strings')) fail('edit-strings on with the clef selected');
else console.log('  off without a string tunings selected (nothing, the clef)');

if (!selectStringTunings()) fail('Alt+Right did not reach the string tunings');
const data = json(call('leve_action_strings', 'number', [], []));
const want = { frets: 24, strings: [40, 45, 50, 55, 59, 64].map((p) => [p, 0, 0, 0]) };
if (JSON.stringify(data) !== JSON.stringify(want)) fail(`the dialog starts from ${JSON.stringify(data)}`);
else console.log('  the dialog starts from the instrument\'s strings (E2 A2 D3 G3 B3 E4) and 24 frets, not the string tunings\' own');

const undoBefore = json(call('leve_parts', 'number', [], [])).undo;
for (const bad of ['', 'x', '24;40,0,0', '24;200,0,0,0', '100;40,0,0,0', '24;40,0,0,0,1']) {
  const reply = action('edit-strings', bad);
  if (reply.done || reply.edited) fail(`args "${bad}" did something`);
}
if (mscx() !== opened) fail('args that are not the dialog\'s changed the score');
else console.log('  args that are not the dialog\'s do nothing');

// The dialog: a new low B string (B1, 35) below the lowest, the low E down to D (38), the high E always open, 20 frets
const args = '20;35,0,0,0;38,0,0,0;45,0,0,0;50,0,0,0;55,0,0,0;59,0,0,0;64,1,0,0';
const reply = action('edit-strings', args);
if (!reply.done || !reply.edited || !reply.outsideStack || typeof reply.saved !== 'string') fail(`OK: ${JSON.stringify({ ...reply, selection: undefined })}`);
const parts = json(call('leve_parts', 'number', [], []));
if (parts.undo !== undoBefore) fail(`OK put "${parts.undo}" on the undo stack`);
const after = mscx();
const expected = opened.replace(
  instrumentStringData(24, [40, 45, 50, 55, 59, 64].map((p) => [p, false])),
  instrumentStringData(20, [[35, false], [38, false], [45, false], [50, false], [55, false], [59, false], [64, true]]),
);
if (expected === opened) fail('the instrument\'s <StringData> is not in the file opened as expected');
if (after !== expected) fail('after OK the .mscx is not the file opened with the instrument\'s strings changed');
else console.log(`  after OK: the file opened with only the instrument's <StringData> changed (${after.split('\n').length} lines), outside the undo stack`);
// Undo: nothing to undo in the score opened (the stack is empty), so the strings stay
if (enabled('action://notation/undo')) fail('Undo is on after OK');
action('action://notation/undo');
if (mscx() !== after) fail('Undo took the strings back');
else console.log('  Undo does not take it back (nothing on the stack)');

// Opened again with the change kept done again (engine.worker.ts: replayOps)
leve.open(base);
if (call('leve_action_replay', 'number', ['string', 'string', 'string'], [reply.saved, 'edit-strings', args]) !== 1) fail('done again it did not edit');
call('leve_note_input_end_all', null);
if (mscx() !== after) fail('done again in the score opened anew, the file differs');
else console.log('  done again in the score opened anew: the same file');

// A fret entered in bar 1 on the lowest string (seven now): the new string's pitch, 35 (B1)
action('action://notation/cancel');
select('first-element');
action('note-input');
for (let k = 0; k < 8; k += 1) action('string-below');
action('fret-0');
action('action://notation/cancel');
const entered = mscx();
const firstChord = entered.slice(entered.indexOf('<Chord>'), entered.indexOf('</Chord>'));
if (!/<pitch>35<\/pitch>/.test(firstChord) || !/<string>6<\/string>/.test(firstChord)) fail(`the fret on the lowest string: ${firstChord.replace(/\s+/g, ' ')}`);
else console.log('  then fret 0 on the lowest string of bar 1 is B1 (pitch 35, string 6 from the top): the new string');

// The prototype (edit-strings.json, by run-prototype-keys.mjs): the string tunings clicked, Edit strings, the high E
// always open, the low E deleted, 20 frets, OK. (Its New string… and Edit string… can't be compared: the note
// selection's nested QDialog::exec returns at once in Qt for WebAssembly, so the prototype takes pitch 0 and stops.)
leve.open(base);
if (!selectStringTunings()) fail('Alt+Right did not reach the string tunings (prototype scenario)');
action('edit-strings', '20;45,0,0,0;50,0,0,0;55,0,0,0;59,0,0,0;64,1,0,0');
const prototype = mscxOf(join(root, 'tests/fixtures/note-input/edit-strings.prototype.mscz'));
const ours = mscx();
if (prototype !== ours) {
  const a = prototype.split('\n');
  const b = ours.split('\n');
  const k = a.findIndex((line, i) => line !== b[i]);
  fail(`not the prototype's .mscx: line ${k + 1}: ${JSON.stringify(a[k])} / ${JSON.stringify(b[k])}`);
} else console.log(`  the dialog of edit-strings.json: the .mscx as the prototype's (${prototype.split('\n').length} lines, the <eid>s apart)`);

console.log(failures ? `${failures} failures` : 'Edit strings as the code says');
process.exit(failures ? 1 : 0);
