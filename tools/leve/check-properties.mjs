// Item L10h (the Properties panel and the visibility): the engine does the steps of tests/fixtures/properties/steps.json
// on tests/fixtures/note-input/recorded.mscz with the actions the page sends (leve_action: "inspector-set" and the
// actions of V and the automatic placement), and after each step its .mscx is the real MuseScore Studio 4.7.6's, saved
// after the same step (tests/fixtures/properties/pNN.mscz: tools/leve/text-real.ps1 with the clicks of the step's
// "real" on the app's Properties panel), without the <eid>s. Then Undo to the start, Redo to the end, the score opened
// again with the changes kept done again, the undo names, and every property changed and read again
// (leve_action_inspector), with nothing selected, a note, a rest and a measure. Item L10h2: the same with the other
// signs' sections, on a score with one of each (tests/fixtures/properties/signs: signs.mscz, steps.json and qNN.mscz).
// Item L10h3: the lines', slurs', dynamics', tempos' and Text sections (lines: lNN.mscz; lines2, from lines/l39.mscz:
// mNN.mscz), and what Undo and Redo leave in the file (undo, on signs.mscz: uNN.mscz).
// Item L10h4: Playback, the measures, the empty staves, the score's styles and the parts (panel: nNN.mscz, on panel.mscz,
// which is lines.mscz with an arpeggio, a fermata and a breath; panel-part: tNN.mscz, on a score with its part).
// Item L10h5: the dialogs: the staff text's, the time signature's and the measure's, the staff's, the type change's
// fields, Advanced style properties and Replace instrument (dialogs: dNN.mscz; dialogs-staff: eNN.mscz; dialogs-type: gNN.mscz).
// Item L10h6: the rest of the signs and the chords of a frame (signs2: sNN.mscz; signs3, from signs2/s25.mscz: vNN.mscz).
//   node tools/leve/check-properties.mjs [--write <folder>]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { strFromU8, unzipSync } from 'fflate';
import { startEngine } from './engine.mjs';
import { findLikeApp } from './find-step.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const fixtures = join(root, 'tests/fixtures/properties');
const writeTo = process.argv.includes('--write') ? process.argv[process.argv.indexOf('--write') + 1] : null;
const SCORE = join(root, 'tests/fixtures/note-input/recorded.mscz');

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
// (the two of the signs' section break, which the page does not show yet to be selected: item L10m)
const withoutBreak = (mscx) => mscx.replace(/\s*<(startWithMeasureOne)>0<\/\1>\s*<(showCourtesySig)>1<\/\2>/g, '');
// (item L10h4: a system lock's measures, which the file names by their eids, by their places in the first staff)
const lockedMeasures = (mscx) => {
  const places = new Map([...mscx.matchAll(/<Measure[ >]\s*[^]*?<eid>([^<]*)<\/eid>/g)].map(([, eid], n) => [eid, n + 1]));
  return mscx.replace(/<(startMeasure|endMeasure)>([^<]*)</g, (_, end, eid) => `<${end}>${places.get(eid) ?? eid}<`);
};
// (item L10h4: the score's and, on a score with parts, each part's)
const mainOf = (files) =>
  Object.keys(files)
    .filter((f) => f.endsWith('.mscx'))
    .sort((a, b) => a.split('/').length - b.split('/').length)
    .map((f) => lockedMeasures(strFromU8(files[f])).replace(/<eid>[^<]*<\/eid>/g, ''))
    .join('\n');
// (a beam changed and undone stays the score's own, written with nothing in it, as the real app does: signs/q02.mscz)
// (and a start repeat changed and undone stays written, and Redo does not give its "Play count text" again to the
// text made anew for it: the real app does the same, item L10h3: undo/u09.mscz and undo/u07.mscz)
// (and a text excluded from the parts and put back comes after the others of its place, as in panel-part/t02.mscz)
// (and a system's first clef hidden by the staff's type leaves the score outside Undo, in the layout itself:
// MeasureLayout::addHeaderClef; shown again, it is a generated one, not written)
const withoutBarlines = (mscx) => withoutBeams(mscx).replace(/\s*<Clef>(?:(?!<\/Clef>)[\s\S])*?<isHeader>1<\/isHeader>[\s\S]*?<\/Clef>/g, '').replace(/(<StaffText>[^]*?<\/StaffText>)(\s*)(<SystemText>[^]*?<\/SystemText>)/g, '$3$2$1').replace(/\s*<BarLine>[\s\S]*?<\/BarLine>/g, '').replace(/\s*<playCountTextSetting>.*|\s*<playCountCustomText>.*/g, '');
const withoutSymbolFonts = (mscx) => mscx.replace(/(<Symbol>\s*<name>[^<]*<\/name>)\s*<font>[^<]*<\/font>/g, '$1');
const withoutImageSizes = (mscx) => mscx.replace(/(<path>[^<]*\.png<\/path>\s*)<size [^>]*>/g, '$1');
const withoutBeams = (mscx) => mscx.replace(/\s*<Beam>\s*<\/Beam>/g, '');
function saved() {
  if (call('leve_save_mscz', 'number', ['string'], ['/work/check.mscz']) !== 1) throw new Error('could not save');
  return mainOf(unzipSync(engine.FS.readFile('/work/check.mscz')));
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
const undoName = () => json(call('leve_parts', 'number', [], [])).undo;
const inspector = () => json(call('leve_action_inspector', 'number', [], []));
const selectMeasure = (measure, modifiers = 0) =>
  json(call('leve_select_measure', 'number', ['number', 'number', 'number'], [measure - 1, 0, modifiers]));
const selectAction = (code) => json(call('leve_select_action', 'number', ['string'], [code]));
// Item L10h2: a click at a point of the app's window at 100% (its page, a Letter's 3060 units, 1203 pixels wide from 405,200)
const selectAt = (x, y) => {
  const unit = 3060 / 1203;
  json(call('leve_select', 'number', ['number', 'number', 'number', 'number', 'number', 'number'], [0, (x - 405) * unit, (y - 200) * unit, 12, 0, 0]));
};
const clear = () => json(call('leve_select_clear', 'number', [], []));

function runStep(step, name) {
  // (item L10h4: "eng:<token>" is the engine's only, as a sign the app's clicks select)
  for (const token of step.keys.map((key) => key.replace(/^eng:/, ''))) {
    const [kind, rest] = [token.slice(0, token.indexOf(':')), token.slice(token.indexOf(':') + 1)];
    if (kind === 'find') {
      clear();
      if (!findLikeApp(call, json, rest)?.found) fail(`${name}: Find ${rest} found nothing`);
    } else if (kind === 'note') {
      // (the first note of a measure, its chord's top one, and the selection's actions after it)
      const [measure, ...codes] = rest.split(' ');
      clear();
      selectMeasure(Number(measure), 4);
      codes.forEach((code) => selectAction(code));
    } else if (kind === 'at') {
      selectAt(...rest.split(',').map(Number));
    } else if (kind === 'nav') {
      selectAction('first-element');
      for (let i = 0; i < Number(rest); i++) selectAction('next-element');
    } else if (kind === 'sel') {
      // Item L10h4: an action of the selection, with the app's key
      selectAction(rest.split(':')[0]);
    } else if (kind === 'shift') {
      // (a Shift+click on a measure of a staff, from 0)
      const [measure, staff] = rest.split(' ').map(Number);
      json(call('leve_select_measure', 'number', ['number', 'number', 'number'], [measure - 1, staff, 1]));
    } else if (kind === 'view') {
      // (a part shown: engine.worker.ts's "view" too)
      call('leve_view', 'number', ['number'], [Number(rest)]);
      ops.push(['view', Number(rest)]);
    } else if (token === 'esc') {
      clear();
    } else if (kind === 'do') {
      // (an action with its argument; the app's clicks (real:) do it)
      const [code, ...args] = rest.split(' ');
      if (!act(code, args.join(' ')).edited) fail(`${name}: ${rest} did not edit`);
    } else if (token === 'undo') {
      if (!act('action://notation/undo').done) fail(`${name}: nothing to undo`);
    } else if (token === 'redo') {
      if (!act('action://notation/redo').done) fail(`${name}: nothing to redo`);
    } else if (kind === 'set') {
      const [key, value] = rest.split('=');
      if (!act('inspector-set', `${key}\n${value}`).edited) fail(`${name}: ${rest} did not edit`);
    } else if (kind === 'act') {
      const code = rest.split(':')[0];
      if (!act(code).edited) fail(`${name}: ${code} did not edit`);
    } else if (kind === 'real') {
      // (the app's clicks and keys only)
    } else throw new Error(`no token ${token}`);
  }
}

function compare(score, folder, prefix, ignoring = (text) => text) {
  const steps = JSON.parse(readFileSync(join(folder, 'steps.json'), 'utf8'));
  ops = [];
  leve.open(score);
  const opened = saved();
  let last = opened;
  steps.forEach((step, index) => {
    const name = `${prefix}${String(index + 1).padStart(2, '0')}`;
    runStep(step, name);
    const ours = saved();
    last = ours;
    const real = withoutBreak(mainOf(unzipSync(readFileSync(join(folder, `${name}.mscz`)))));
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
  const clean = (text) => ignoring(withoutBarlines(text));
  const undone = clean(saved());
  if (undone !== clean(opened)) fail(`undone to the start, the score is not the one opened: ${firstDifference(undone, clean(opened))}`);
  else console.log(`undo ${undos} times: the score opened`);
  for (let i = 0; i < undos; i++) act('action://notation/redo');
  if (withoutBarlines(saved()) !== withoutBarlines(last)) fail(`redone to the end, the score is not the last step's: ${firstDifference(withoutBarlines(saved()), withoutBarlines(last))}`);
  else console.log(`redo ${undos} times: the last step's`);

  // The score opened again, the changes kept done again (as engine.worker.ts does them)
  leve.open(score);
  for (const op of kept) {
    if (op[0] === 'view') call('leve_view', 'number', ['number'], op.slice(1));
    else if (op[0] !== 'edit') call('leve_undo', 'number', ['number'], [op[0] === 'undo' ? 1 : 0]);
    else if (call('leve_action_replay', 'number', ['string', 'string', 'string'], [op[1], op[2], op[3]]) !== 1) fail(`${op[2]} done again did not edit`);
  }
  call('leve_action_replay', 'number', ['string', 'string', 'string'], ['S \n', '', '']);
  const again = saved();
  if (again !== last) fail(`opened again with the changes done again, the score is not the last step's: ${firstDifference(again, last)}`);
  else console.log(`opened again, ${kept.length} changes done again: the last step's`);

}
compare(SCORE, fixtures, 'p');
compare(join(fixtures, 'signs/signs.mscz'), join(fixtures, 'signs'), 'q');
compare(join(fixtures, 'lines/lines.mscz'), join(fixtures, 'lines'), 'l');
compare(join(fixtures, 'signs/signs.mscz'), join(fixtures, 'undo'), 'u');
compare(join(fixtures, 'lines/l39.mscz'), join(fixtures, 'lines2'), 'm');
compare(join(fixtures, 'panel/panel.mscz'), join(fixtures, 'panel'), 'n');
compare(join(fixtures, 'panel-part/part.mscz'), join(fixtures, 'panel-part'), 't');
// Item L10h5: the properties dialogs and the staff type change
compare(join(fixtures, 'dialogs/dialogs.mscz'), join(fixtures, 'dialogs'), 'd');
compare(join(fixtures, 'dialogs/dialogs.mscz'), join(fixtures, 'dialogs-staff'), 'e');
compare(join(root, 'tests/fixtures/note-input/strings-base.mscz'), join(fixtures, 'dialogs-type'), 'g');
// Item L10h6: the ornaments, the ambitus, the image, the symbol, the bends, the tremolo bar and the frame's chords
// (an image fitted to its frame keeps the frame's size after Undo, as in the app: the layout sets it, out of the undo stack)
compare(join(fixtures, 'signs2/signs2.mscz'), join(fixtures, 'signs2'), 's', withoutImageSizes);
// (on s25: a symbol without a font loses its scale in the file, so the rest is a score opened again; and the font of a
// symbol that had none is Bravura after Undo, as in the app: Symbol::setProperty of no font gives the fallback one)
compare(join(fixtures, 'signs2/s25.mscz'), join(fixtures, 'signs3'), 'v', withoutSymbolFonts);

// Nothing selected: nothing to show, and nothing changes
leve.open(SCORE);
const opened = saved();
clear();
if (Object.keys(inspector() ?? {}).join() !== 'score') fail('with nothing selected, the panel has properties');
for (const code of ['toggle-visible', 'set-visible', 'unset-visible', 'toggle-snap-to-previous', 'toggle-snap-to-next']) act(code);
act('inspector-set', 'visible\n0');
if (saved() !== opened) fail('with nothing selected, an action changed the score');
else console.log('nothing selected: the score as opened');

// What the panel shows: its sections
const sections = () => {
  const state = inspector();
  return `${state.general ? 'general' : ''} ${state.note ? `note:${state.note.tab}` : ''} ${state.rest ? 'rest' : ''}`.replace(/ +/g, ' ').trim();
};
selectMeasure(19, 4);
if (sections() !== 'general note:head') fail(`a note's sections: ${sections()}`);
clear();
selectMeasure(10, 4);
selectAction('notation-move-right');
if (sections() !== 'general rest') fail(`a rest's sections: ${sections()}`);
clear();
selectMeasure(19);
if (!/^general note:/.test(sections()) || !/rest$/.test(sections())) fail(`a measure's sections: ${sections()}`);

// Item L10h2: the other signs' sections, with one of each selected
leve.open(join(fixtures, 'signs/signs.mscz'));
const shows = (want) => {
  const { signs } = inspector() ?? {};
  if (JSON.stringify(signs) !== JSON.stringify(want)) fail(`the signs' sections: ${JSON.stringify(signs)}, not ${JSON.stringify(want)}`);
};
selectAt(649, 445);
shows({ accidental: { small: true, stacking: true, stackingEnabled: true } });
selectAt(552, 500);
shows({ bracket: { single: true, maxColumn: 0, maxSpan: 2 } });
selectAt(488, 330);
shows({ vbox: {} });
selectAt(1209, 803);
shows({ marker: {} });
const at = (n) => {
  clear();
  selectAction('first-element');
  for (let i = 0; i < n; i++) selectAction('next-element');
};
at(1);
shows({ clef: { position: false, courtesy: true } });
at(2);
shows({ key: { courtesy: true, mode: false } });
at(35);
shows({ time: { courtesy: false, scale: false } });
at(42);
shows({ tremolo: {} });
// Item L10h3: the lines' and the texts' sections, and the Text one
for (const [n, sign, text] of [
  [5, 'tempo', true], [6, 'dynamic', false], [12, 'hairpin', false], [18, 'pedal', true], [24, 'ottava', true], [30, 'volta', true],
  [39, 'slur', false], [43, 'tie', false], [47, 'glissando', false], [52, 'textline', true], [58, 'vibrato', false],
  [64, 'cresc', true], [78, 'lyrics', true], [84, 'expression', true], [87, undefined, true], [89, 'lv', false],
  // Item L10h5: Alt+Right stays on the laissez vibrer, as in the real app (edited, without grips)
  [90, 'lv', false],
]) {
  if (n === 5) leve.open(join(fixtures, 'lines/lines.mscz'));
  at(n);
  const state = inspector();
  if (Object.keys(state.signs)[0] !== sign || !!state.text !== text) fail(`the sections of lines.mscz's ${n}: ${Object.keys(state.signs)}, text ${!!state.text}`);
}
leve.open(join(fixtures, 'signs/signs.mscz'));
// (the frames and the jump: set, read again and undone)
for (const [x, y, key, value] of [
  [560, 1271, 'hbox/width', 7.5],
  [560, 1271, 'hbox/createSystemHeader', 0],
  [1524, 1423, 'tbox/leftMargin', 3],
  [1524, 1423, 'tbox/paddingToNotationBelow', 1.5],
  [1505, 1179, 'jump/playUntil', 'coda "b"'],
  [1505, 1179, 'jump/playRepeats', 1],
]) {
  selectAt(x, y);
  const before = saved();
  if (!act('inspector-set', `${key}\n${value}`).edited) fail(`${key} did not edit: ${JSON.stringify(inspector()?.signs)}`);
  else {
    const now = inspector().properties[key].value;
    if (String(typeof now === 'boolean' ? Number(now) : now) !== String(value)) fail(`${key}: ${now}`);
    act('action://notation/undo');
    if (saved() !== before) fail(`${key}: undone, ${firstDifference(saved(), before)}`);
  }
}
at(42);
if (inspector().properties['vbox/height']) fail('the properties have a section that does not show');

// Every property of the panel: changed by its value, read again, undone
const TRIES = {
  visible: 0, small: 1, autoplace: 0, play: 0, leadingSpace: 1.5, stretch: 120, minDistance: 3, color: '#ff0000', offset: '1,2',
  'head/visible': 0, 'head/small': 1, 'head/parentheses': 3, 'head/mirror': 1, 'head/head': 4, 'head/headType': 1,
  'head/headScheme': 3, 'head/dotPosition': 2, 'head/offset': '0.5,-1', 'chord/noStem': 1, 'chord/combineVoice': 1,
  'stem/lineWidth': 0.2, 'stem/userLen': 1.5, 'stem/StemDirection': 1, 'stem/offset': '1,0', 'beam/BeamMode': 1,
  'hook/offset': '1,1', 'beam/StemDirection': 1, 'beam/noSlope': 1, 'rest/alignWithOtherRests': 0, 'straight-flags': 1,
};
const ON = {
  'hook/offset': () => (selectMeasure(7, 4), selectAction('notation-move-right')),
  'beam/BeamMode': () => selectMeasure(3, 4),
  'beam/StemDirection': () => selectMeasure(3, 4),
  'beam/noSlope': () => selectMeasure(3, 4),
  'rest/alignWithOtherRests': () => (selectMeasure(10, 4), selectAction('notation-move-right')),
};
let tried = 0;
for (const [key, value] of Object.entries(TRIES)) {
  leve.open(SCORE);
  (ON[key] ?? (() => selectMeasure(19, 4)))();
  const reply = act('inspector-set', `${key}\n${value}`);
  if (!reply.edited) {
    fail(`${key}: not edited (${JSON.stringify(inspector()?.properties[key])})`);
    continue;
  }
  const state = inspector();
  const now = key === 'straight-flags' ? state.note.straightFlags : state.properties[key]?.value;
  const shown = Array.isArray(now) ? now.join(',') : typeof now === 'boolean' ? Number(now) : now;
  if (String(shown) !== String(value)) fail(`${key}: set to ${value}, the panel shows ${JSON.stringify(now)}`);
  if (!undoName()) fail(`${key}: no undo name`);
  act('action://notation/undo');
  if (withoutBeams(saved()) !== withoutBeams(opened)) fail(`${key}: undone, the score is not the one opened: ${firstDifference(withoutBeams(saved()), withoutBeams(opened))}`);
  tried += 1;
}
console.log(`${tried} properties set, read again and undone`);

// Item L10j4: a color with its alpha: written with it, undone and redone
for (const [value, alpha] of [['#ff000080', 128], ['#00ff0000', 0], ['#0000ffff', 255]]) {
  leve.open(SCORE);
  selectMeasure(19, 4);
  const before = saved();
  const reply = act('inspector-set', `color\n${value}`);
  const shownColor = () => inspector().properties.color.value;
  const want = value.length === 9 && value.slice(7) === 'ff' ? value.slice(0, 7) : value;
  if (!reply.edited || shownColor() !== want) fail(`color ${value}: the panel shows ${shownColor()}`);
  const mark = new RegExp(`<color r="${Number.parseInt(value.slice(1, 3), 16)}" g="${Number.parseInt(value.slice(3, 5), 16)}" b="${Number.parseInt(value.slice(5, 7), 16)}"(?: a="${alpha}")?/>`);
  const after = saved();
  if (!mark.test(after) || (alpha !== 255 && !after.includes(`a="${alpha}"`))) fail(`color ${value}: the file does not say alpha ${alpha}`);
  act('action://notation/undo');
  if (withoutBeams(saved()) !== withoutBeams(before)) fail(`color ${value}: undone, ${firstDifference(withoutBeams(saved()), withoutBeams(before))}`);
  act('action://notation/redo');
  if (withoutBeams(saved()) !== withoutBeams(after) || shownColor() !== want) fail(`color ${value}: redone, the color is ${shownColor()}`);
}
console.log('colors with their alpha: written, undone and redone');

// The undo names
const NAMES = { 'toggle-visible': 'Toggle visible', 'unset-visible': 'Make element(s) invisible', 'set-visible': 'Make element(s) visible' };
for (const [code, name] of Object.entries(NAMES)) {
  leve.open(SCORE);
  selectMeasure(19);
  if (code === 'set-visible') act('unset-visible');
  act(code);
  if (undoName() !== name) fail(`${code}: undo name ${JSON.stringify(undoName())}`);
}

leve.close?.();
console.log(failures ? `${failures} failure(s)` : 'no failures');
process.exit(failures ? 1 : 0);
