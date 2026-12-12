// Item L10c (the text editing and Add > Text): the engine does tests/fixtures/text/steps.json on
// tests/fixtures/note-input/recorded.mscz by the codes the page sends (leve_action: Add > Text, then "text-key" for each
// key typed, as main.ts's textEdit.ts sends them), and after each step its .mscx is the real MuseScore Studio 4.7.6's,
// saved after the same step by tools/leve/text-real.ps1 (tests/fixtures/text/sNN.mscz), without the <eid>s. Then Undo to
// the start, Redo to the end, and the score opened again with the changes kept done again (leve_action_replay). And
// "Dynamics affect" (Preferences > Note input, item L9r13), all voices and this voice only: tests/fixtures/text/
// dynamics-steps.json against tests/fixtures/text/aNN.mscz and vNN.mscz. Item L10c2: the formatting (text-b to text-sup)
// of tests/fixtures/text/format-steps.json against fNN.mscz, undone, redone and done again; and the font and the size
// (text-font, text-size), which the real app sets only in its Properties panel, by what they write. Item L10c4: Insert
// special characters (text-insert) of tests/fixtures/text/special-steps.json against cNN.mscz, the same way. Item L10g2:
// its cells with no text edited (palette-apply) of tests/fixtures/text/special-apply-steps.json against gNN.mscz.
//   node tools/leve/check-text.mjs [--write <folder>]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { strFromU8, unzipSync } from 'fflate';
import { startEngine } from './engine.mjs';
import { findLikeApp } from './find-step.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const fixtures = join(root, 'tests/fixtures/text');
const writeTo = process.argv.includes('--write') ? process.argv[process.argv.indexOf('--write') + 1] : null;
const SCORE = join(root, 'tests/fixtures/note-input/recorded.mscz');
/** What text-real.ps1 puts on the system clipboard before the run (a text copied in another program) */
const OTHER_PROGRAM = 'text/plain\ncolado de fora';
/** Qt's key codes of the keys the steps press (Qt::Key) */
const QT = { backspace: 0x01000003, left: 0x01000012, right: 0x01000014, home: 0x01000010, end: 0x01000011, enter: 0x01000004 };
const CODES = new Set(['staff-text', 'system-text', 'expression-text', 'rehearsalmark-text', 'tempo', 'add-dynamic', 'title-text',
  'subtitle-text', 'composer-text', 'poet-text', 'part-text']);
/** Item L10c2: the formatting's actions, run by their codes as the text bar and the shortcuts run them */
const FORMAT = new Set(['text-b', 'text-i', 'text-u', 'text-s', 'text-sub', 'text-sup']);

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
let clipboard = OTHER_PROGRAM;
/** An action as the page sends it, and the change kept to be done again (as engine.worker.ts keeps it) */
function act(code, args = '') {
  const reply = json(call('leve_action', 'number', ['string', 'string', 'string', 'string'], [code, args, '', '-']));
  if (!reply) throw new Error(`leve_action does not know ${code}`);
  if (reply.edited) {
    if (reply.saved !== undefined) ops.push(['edit', reply.saved, code, args]);
    else if (code === 'action://notation/undo') ops.push(['undo']);
    else if (code === 'action://notation/redo') ops.push(['redo']);
  }
  if (reply.clipboard !== undefined) clipboard = reply.clipboard;
  if (reply.errors.length) console.log(`    (${code}: errors ${reply.errors.join(', ')})`);
  return reply;
}
/** A key on the text edited: "<Qt key> <modifiers> <text>" */
const key = (qt, mods = 0, text = '') => act('text-key', `${qt} ${mods} ${text}`);
const typeText = (text) => {
  for (const ch of text) key(ch === ' ' ? 0x20 : ch.toUpperCase().codePointAt(0), 0, ch);
};

function runStep(step, name) {
  let started = false;
  for (const token of step.keys) {
    if (token.startsWith('find:')) {
      act('action://notation/cancel');
      act('action://notation/cancel');
      if (!findLikeApp(call, json, token.slice(5))?.found) fail(`${name}: Find ${token.slice(5)} found nothing`);
    } else if (token.startsWith('type:') || token.startsWith('text:')) {
      typeText(token.slice(5).replaceAll('%20', ' '));
    } else if (CODES.has(token)) {
      started = !!act(token).selection.text;
      if (!started && !step.none) fail(`${name}: ${token} did not start a text's editing`);
    } else if (!started && step.none && token !== 'esc') {
      // (no text edited: the keys typed are the score's, as nothing here)
    } else if (token === 'esc') act('action://notation/cancel');
    else if (FORMAT.has(token)) act(token);
    // Item L10c4: Insert special characters: the cell applied ("ins:sym <name>" or "ins:char <hex>"); its key and the
    // clicks in the real app's dialog (show-keys, real:) are the page's
    else if (token.startsWith('ins:')) {
      if (!act('text-insert', token.slice(4).replaceAll('%20', ' ')).edited) fail(`${name}: ${token} did not edit`);
    }
    // Item L10g2: a cell of Insert special characters with no text edited (the window left open): applied to the
    // selection as a palette's ("spc:sym <name>" or "spc:char <hex>"; a character is taken by nothing there)
    else if (token.startsWith('spc:')) act('palette-apply', `${token.slice(4).replaceAll('%20', ' ')} 0`);
    else if (token === 'show-keys' || token.startsWith('real:')) {
      // (nothing in the engine)
    }
    else if (token.startsWith('font:')) act('text-font', token.slice(5).replaceAll('%20', ' '));
    else if (token.startsWith('size:')) act('text-size', token.slice(5));
    else if (token === 'notation-move-right') json(call('leve_select_action', 'number', ['string'], [token]));
    else if (token === 'enter') key(QT.enter, 0, '\r');
    else if (token === 'ctrl+a') key(0x41, 2);
    else if (token === 'ctrl+c') act('action://notation/copy');
    else if (token === 'ctrl+v') act('action://notation/paste', clipboard);
    else if (token === 'ctrl+z') act('action://notation/undo');
    else if (token.startsWith('shift+')) key(QT[token.slice(6)], 1);
    else if (QT[token]) key(QT[token]);
    else throw new Error(`no key ${token}`);
  }
}

function compare(steps, prefix) {
  let last = null;
  steps.forEach((step, index) => {
    const name = `${prefix}${String(index + 1).padStart(2, '0')}`;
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
  return last;
}

/** The steps of a file against the real app's scores, then Undo to the start and Redo to the end, and the score opened
 *  again with the changes kept done again */
function checkSteps(file, prefix) {
  ops = [];
  leve.open(SCORE);
  const opened = mainOf(saved());
  const last = compare(JSON.parse(readFileSync(join(fixtures, file), 'utf8')), prefix);

  // Undo to the start and Redo to the end
  const kept = ops.slice();
  let undos = 0;
  while (act('action://notation/undo').done) undos += 1;
  if (mainOf(saved()) !== opened) fail('undone to the start, the score is not the one opened');
  else console.log(`undo ${undos} times: the score opened`);
  for (let i = 0; i < undos; i++) act('action://notation/redo');
  if (mainOf(saved()) !== last) fail("redone to the end, the score is not the last step's");
  else console.log(`redo ${undos} times: the last step's`);

  // The score opened again, the changes kept done again (as engine.worker.ts does them: leve_undo for ['undo'])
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
}
checkSteps('steps.json', 's');
checkSteps('format-steps.json', 'f');
checkSteps('special-steps.json', 'c');
checkSteps('special-apply-steps.json', 'g');

// Item L9r13's "Dynamics affect" (Preferences > Note input): all voices (the default, prefix a) and this voice only
// (leve_note_input_prefs with all but 2, prefix v), against the real app with [score] dynamicsApplyToAllVoices=false
const DYNAMICS = JSON.parse(readFileSync(join(fixtures, 'dynamics-steps.json'), 'utf8'));
for (const [prefix, flags] of [['a', 255], ['v', 255 - 2]]) {
  leve.open(SCORE);
  call('leve_note_input_prefs', 'number', ['number', 'number'], [flags, 500]);
  compare(DYNAMICS, prefix);
}
call('leve_note_input_prefs', 'number', ['number', 'number'], [255, 500]);

// Item L10c2: the font and the size (the Properties panel's, AbstractInspectorModel::setPropertyValue on the text edited)
// for what is typed next and for the text selected, and the format the text bar shows (the selection's "text.format")
leve.open(SCORE);
runStep({ keys: ['find:1', 'staff-text', 'type:a', 'size:14', 'type:big', 'font:FreeSerif', 'type:serif'] }, 'font');
const bold = act('text-b').selection.text?.format;
if (bold?.style !== 1 || bold.family !== 'FreeSerif' || bold.size !== 14) fail(`the format after text-b: ${JSON.stringify(bold)}`);
act('text-b');
key(QT.home, 1);
const mixed = act('text-i').selection.text?.format;
if (mixed?.family !== '' || mixed.size !== 0 || mixed.style !== 2 || mixed.valign !== 0) fail(`the format of a mixed selection: ${JSON.stringify(mixed)}`);
act('text-size', '200');
act('action://notation/cancel');
const fonts = mainOf(saved()).match(/<StaffText>[\s\S]*?<\/StaffText>/g)?.at(-1) ?? '';
const written = '<italic>1</italic> <text><i>a<font size="14"/>big<font face="FreeSerif"/>serif</i></text>';
if (!fonts.replace(/\s+/g, ' ').includes(written)) fail(`the font and the size: ${fonts.replace(/\s+/g, ' ')}`);
else console.log('font and size: <font size="14"/> and <font face="FreeSerif"/> written, a size of 200 refused');

// Add > Text with nothing selected says why (MsError::NO_NOTE_REST_SELECTED), and a frame's text needs a frame
leve.open(SCORE);
act('action://notation/cancel');
const none = act('staff-text');
if (none.edited || !none.errors.includes('NO_NOTE_REST_SELECTED')) fail(`staff-text with nothing selected: ${JSON.stringify(none.errors)}`);
else console.log('nothing selected: staff-text says NO_NOTE_REST_SELECTED');

process.exitCode = failures ? 1 : 0;
