// Item L10j (Format > Style, Load style and Save style, and the Properties panel's "Save as default style" and "Reset"):
// the engine does the steps of tests/fixtures/style/steps.json on tests/fixtures/properties/lines/lines.mscz with the
// actions the page sends (leve_action: "edit-style", "load-style", "inspector-style"...), and after each step the score
// (.mscx) and its style (score_style.mss) are the real MuseScore Studio 4.7.6's, saved after the same step
// (yNN.mscz, zNN.mscz of panel-steps.json, xNN.mscz of qml-steps.json, the pages of item L10j2, and wNN.mscz of
// text-steps.json, the three of item L10j3: tools/leve/text-real.ps1 with the clicks of the step's "keys", -prefix y and -shortcuts
// tests/fixtures/style/shortcuts.xml), without the <eid>s; and Save style's file is the app's (saved.mss). Then Undo to
// the start, Redo to the end, the score opened again with the changes kept done again, each page's styles changed in the
// preview and taken back, and a file that is not a style's.
//   node tools/leve/check-style.mjs [--write <folder>]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { strFromU8, unzipSync } from 'fflate';
import { startEngine } from './engine.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const fixtures = join(root, 'tests/fixtures/style');
const SCORE = join(root, 'tests/fixtures/properties/lines/lines.mscz');
/** The score of text-steps.json: it has chord symbols and fretboard diagrams */
const CHORDS = join(root, 'tests/fixtures/properties/signs2/signs2.mscz');
const writeTo = process.argv.includes('--write') ? process.argv[process.argv.indexOf('--write') + 1] : null;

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
const dialog = (request) => json(call('leve_action_dialog', 'number', ['string'], [request]));
/** The score and its style in a .mscz's files */
const read = (bytes) => {
  const files = unzipSync(bytes);
  const score = Object.keys(files).find((name) => name.endsWith('.mscx') && !name.includes('/'));
  return {
    score: strFromU8(files[score]).replace(/<eid>[^<]*<\/eid>/g, ''),
    style: strFromU8(files['score_style.mss']).replace(/\r\n/g, '\n'),
  };
};
function saved() {
  if (call('leve_save_mscz', 'number', ['string'], ['/work/check.mscz']) !== 1) throw new Error('could not save');
  return read(engine.FS.readFile('/work/check.mscz'));
}
function firstDifference(a, b) {
  const [x, y] = [a.split('\n'), b.split('\n')];
  const i = x.findIndex((line, k) => line !== y[k]);
  return `line ${i + 1}: ${JSON.stringify(x.slice(i - 1, i + 2))}, not ${JSON.stringify(y.slice(i - 1, i + 2))}`;
}
function same(ours, real, name) {
  for (const part of ['score', 'style']) if (ours[part] !== real[part]) fail(`${name}, the ${part}: ${firstDifference(ours[part], real[part])}`);
  return ours.score === real.score && ours.style === real.style;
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
  return reply;
}
const selectAction = (code) => json(call('leve_select_action', 'number', ['string'], [code]));

// What is drawn in a page: each command with what it is drawn with, without the font left over on what is no text
const marks = (page) => {
  const { item, states } = JSON.parse(page);
  return item.children.flatMap(({ datas }) => datas.map(({ state, ...data }) => {
    const look = { ...states[state], ...(!data.texts && { font: '' }) };
    return { mark: JSON.stringify([look, data]), paint: JSON.stringify([look.pen?.color, look.brush?.color, look.compositionMode]) };
  }));
};
// Whether two pages look the same: the same commands, and those of different colors in the same order. (Elements of the
// same z are drawn in another order after a new layout, in MuseScore too: in one color, the order is not seen.)
function alike(one, other) {
  if (one === other) return true;
  const [a, b] = [marks(one), marks(other)];
  if (a.length !== b.length) return false;
  const places = new Map();
  b.forEach(({ mark }, at) => places.set(mark, [...(places.get(mark) ?? []), at]));
  const order = a.map(({ mark }) => places.get(mark)?.shift());
  return order.every((at, n) => at !== undefined && a.every(({ paint }, m) => m >= n || paint === a[n].paint || order[m] < at));
}
const pages = () => Array.from({ length: leve.pageCount() }, (_, page) => leve.pageJson(page));
leve.open(SCORE);
const opened = saved();

/** A list of the real app's steps, whose scores are <prefix>NN.mscz */
function compare(list, prefix, score = SCORE) {
  const steps = JSON.parse(readFileSync(join(fixtures, list), 'utf8'));
  ops = [];
  const drawn = [];
  leve.open(score);
  const first = saved();
  steps.forEach((step, index) => {
    const name = `${prefix}${String(index + 1).padStart(2, '0')}`;
    for (const [code, args] of step.engine) {
      if (code === 'nav') {
        selectAction('first-element');
        for (let i = 0; i < args; i++) selectAction('next-element');
      } else if (code === 'load') {
        if (!act('load-style', readFileSync(join(fixtures, args), 'utf8')).edited) fail(`${name}: ${args} did not load`);
      } else if (code === 'save') {
        const ours = dialog('save-style').replace(/\r\n/g, '\n');
        const real = readFileSync(join(fixtures, args), 'utf8').replace(/\r\n/g, '\n');
        if (ours !== real) fail(`${name}, the file saved: ${firstDifference(ours, real)}`);
      } else {
        // (the score shows the dialog's changes before they are done: nothing of that stays)
        if (code === 'edit-style') act('style-preview', args.join('\x1e'));
        const { done, edited } = act(code, Array.isArray(args) ? args.join('\x1e') : args);
        if (code === 'edit-style' ? !edited : !edited && !done) fail(`${name}: ${code} did nothing`);
      }
    }
    const ours = saved();
    const real = read(readFileSync(join(fixtures, `${name}.mscz`)));
    drawn.push(pages());
    if (writeTo) {
      mkdirSync(writeTo, { recursive: true });
      for (const [whose, what] of [['ours', ours], ['real', real]]) {
        writeFileSync(join(writeTo, `${name}.${whose}.mscx`), what.score);
        writeFileSync(join(writeTo, `${name}.${whose}.mss`), what.style);
      }
    }
    console.log(`${name} ${step.name}: ${same(ours, real, name) ? "the real app's" : 'DIFFERENT'}`);
  });
  const last = saved();

  // Undo to the start, Redo to the end, and the score opened again with the changes kept (engine.worker.ts)
  const kept = ops.slice();
  let undos = 0;
  while (act('action://notation/undo').done) undos += 1;
  if (same(saved(), first, 'undone to the start')) console.log(`undo ${undos} times: the score opened`);
  for (let i = 0; i < undos; i++) act('action://notation/redo');
  if (same(saved(), last, 'redone to the end')) console.log(`redo ${undos} times: the last step's`);
  leve.open(score);
  for (const op of kept) {
    if (op[0] !== 'edit') call('leve_undo', 'number', ['number'], [op[0] === 'undo' ? 1 : 0]);
    else if (call('leve_action_replay', 'number', ['string', 'string', 'string'], [op[1], op[2], op[3]]) !== 1) fail(`${op[2]} done again did not edit`);
  }
  call('leve_action_replay', 'number', ['string', 'string', 'string'], ['S \n', '', '']);
  if (same(saved(), last, 'opened again with the changes done again')) console.log(`opened again, ${kept.length} changes done again: the last step's`);

  // The real app's scores draw as the engine's after the same step (but y02, where the app's own drawing is not its file
  // opened again's: the lines keep the thickness they had before the music font's settings)
  drawn.forEach((ours, index) => {
    const name = `${prefix}${String(index + 1).padStart(2, '0')}`;
    leve.open(join(fixtures, `${name}.mscz`));
    const real = pages();
    const at = ours.findIndex((page, n) => !alike(page, real[n] ?? page));
    if (name !== 'y02' && (at >= 0 || ours.length !== real.length)) fail(`${name}: page ${at + 1} of ${ours.length} (${real.length}) draws differently`);
  });
}
compare('steps.json', 'y');
compare('panel-steps.json', 'z');
compare('qml-steps.json', 'x');
compare('text-steps.json', 'w', CHORDS);

// Item L10j3: the chord symbols' own file: kept in the score (chordlist.xml), and drawn as the same list of the app's
leve.open(CHORDS);
const own = readFileSync(join(fixtures, 'chords.xml'), 'utf8');
act('edit-style', `V<chordStyle>custom</chordStyle>\x1eC cifras.xml\n${own}`);
if (!/<chordDescriptionFile>\/chord-files\/cifras.xml</.test(saved().style)) fail('the chord symbols\' own file is not the style\'s');
if (unzipSync(engine.FS.readFile('/work/check.mscz'))['chordlist.xml'] === undefined) fail('the chord symbols\' own file is not in the score');
const ownDrawn = pages();
act('edit-style', 'V<chordDescriptionFile>chords_jazz.xml</chordDescriptionFile>');
pages().forEach((page, at) => alike(page, ownDrawn[at]) || fail(`the chord symbols' own file draws differently (page ${at + 1})`));

// A preview taken back, by its end and by another action: the score as it was, and nothing to undo
leve.open(SCORE);
const CHANGE = 'V<staffLineWidth>0.3</staffLineWidth>\x1eV<dynamicsPosAbove x="1" y="-3"/>';
for (const end of [() => act('style-preview', ''), () => act('toggle-visible')]) {
  if (act('style-preview', CHANGE).edited) fail('a preview is an edit');
  if (!/<staffLineWidth>0.3</.test(dialog('edit-style').style)) fail('the preview does not show in the dialog');
  end();
  same(saved(), opened, 'a preview taken back');
  if (json(call('leve_parts', 'number', [], [])).undo) fail('a preview taken back can be undone');
}

// What is not a style's file, and the names of the changes
for (const text of ['', 'not a style', '<museScore version="4.70"></museScore']) {
  const reply = act('load-style', text || ' ');
  if (reply.edited || !reply.error) fail(`${JSON.stringify(text)} loaded as a style`);
}
same(saved(), opened, 'a file that is not a style');
const undoName = () => json(call('leve_parts', 'number', [], [])).undo;
act('edit-style', CHANGE);
if (undoName() !== 'Edit style') fail(`edit-style's undo name: ${undoName()}`);
act('load-style', dialog('edit-style').defaults);
if (undoName() !== 'Load style') fail(`load-style's undo name: ${undoName()}`);

leve.close?.();
console.log(failures ? `${failures} failure(s)` : 'no failures');
process.exit(failures ? 1 : 0);
