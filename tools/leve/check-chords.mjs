// Item L10f (the chord symbols, the figured bass, the fingerings and the fretboard diagrams, as they are added and typed,
// and Tools > Realize chord symbols): the engine runs the steps of tests/fixtures/chords/steps.json on
// tests/fixtures/chords/base.mscz as the page does, and after each its .mscx is the real MuseScore Studio 4.7.6's, saved
// after the same step by tools/leve/hidden-real (cNN.mscz; the app started with tests/fixtures/chords/shortcuts.xml, the
// default keys plus Ctrl+Alt+Shift and F1 to F6 for the six actions that have none), without the <eid>s; its pages draw as
// the real app's score does (the same commands; only those of one color may come in another order); then Undo to the
// start, Redo to the end, and the score opened again with the changes kept done again.
// And item L9r13's "Never autofill": never-steps.json with it on (nNN.mscz, the app with
// [score] fretboardDiagramsAutoUpdate=false).
// And item L10f2's Fretboard diagram section of the Properties panel: fret-steps.json (fNN.mscz), and panel-steps.json,
// with two diagrams and the Chord symbol section (gNN.mscz), both on c18.mscz, as the page's panel does them ("eng:");
// the app's clicks are the steps' "app:". From a step with "keptLayout" (Exclude from vertical alignment) on, the pages
// are not compared: the real app keeps the layout made then, which its score opened again does not make (its screen,
// fNN.png, has the chord symbols where ours are, and not where the reopened score puts them; registry, L10f2).
// And item L10c3's near-steps.json (mNN.mscz): the fingerings and the stickings typed note after note (Space, Shift+Space,
// and Left and Right at the text's edges, as the page sends them), and Add > Text > Instrument change (Ctrl+Alt+Shift+F7
// in the recording; the engine asks for the instrument first, then is given the one the real app's dialog chose).
// And item L10c5's dynamic-steps.json (dNN.mscz): the dynamics popup's buttons ("dynamic-popup <page> <index>"; the app's
// clicks on its window, "clickpop:"), Ctrl+D, and a hairpin's grip dragged ("eng:drag", the recorder's "drag:").
// And item L10e's lyrics-steps.json (yNN.mscz): Add > Text > Lyrics (Ctrl+L), the lyric's keys (Space, -, Shift+-, Enter,
// Up, Down, and Backspace, Left and Right at its edges), another program's text pasted ("clip:" the text, "paste:<n>" a
// Ctrl+V; all in one step, as the real app's save ends the editing) and Tools > Copy lyrics to clipboard ("copylyrics", Ctrl+Alt+Shift+F8 in the recording): after a paste and the
// copy, the system clipboard's text is the real app's too (yNN-<n>.clip.txt and yNN.clip.txt, which the recorder saved).
// And item L10e2: steps.json, near-steps.json and lyrics-steps.json again, with the text's shortcut keys sent as the
// text's keys (as the page sends those typed before it knows the kind of the text edited): the same .mscx.
// And item L10i's similar-steps.json (sNN.mscz): Select > Similar, Similar on this staff and Similar in this range
// (Ctrl+Alt+Shift+F9, F10 and F11 in the recording), and the right button's press, which selects as the real app's does
// ("eng:rpick", the recorder's "rclick:"; its menu's picture, sNNpop.png, closed with Esc).
// And item L10i2's find-steps.json (kNN.mscz): Find / Go to (Ctrl+F) with a measure, a range of measures, a rehearsal
// mark ("rb", "a") and a page ("p1"), each searched at every key typed, as the real app's popup does; a measure goes to
// the staff of the selection before (the input state's), and every step's "find:" is searched so now.
// And item L10i3's history-steps.json (hNN.mscz): the History panel (Ctrl+Alt+Shift+F12 in the recording) and its rows
// clicked ("eng:undo-to <row>", leve_undo_to; the recorder's "click:" on the row), and after each step the panel's list
// (leve_undo_history: the names, and the row with the tick) is the one the real app's panel shows (hNN.png).
// And item L10i4's filter-steps.json (eNN.mscz, on c18.mscz): the Selection filter panel (Ctrl+Alt+Shift+Z in the recording) and its
// buttons ("eng:filter <what>", leve_select_action's "filter"; the recorder's "click:" on them), then a copy, a paste and a
// Delete of the range ("copy", "pastescore", "del") and V, which leave out what the filter takes out; after each step the
// panel (leve_selection_filter) is the one the real app's shows (eNN.png: the buttons on, the rows shown, and which of
// Clear all and Select all is enabled).
// And item L10i5's more-steps.json (rNN.mscz, on c18.mscz): Select > More… (Ctrl+Alt+Shift+F7 in the recording) on a
// note and on other elements ("eng:dialog": what the dialog shows, as the step's "dialog", against the real app's rNN.png),
// its boxes and its Action ("eng:more <mode> <flags>", leve_select_action's "more"; the recorder's "click:" on them and
// on OK), then V on what it selected.
//   node tools/leve/check-chords.mjs [--write <folder>]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { strFromU8, unzipSync } from 'fflate';
import statusEn from '../../leve/src/locales/status.en.data.ts';
import { searchPalettes } from '../../leve/src/paletteSearch.ts';
import { startEngine } from './engine.mjs';
import { findLikeApp } from './find-step.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const fixtures = join(root, 'tests/fixtures/chords');
const writeTo = process.argv.includes('--write') ? process.argv[process.argv.indexOf('--write') + 1] : null;
const SCORE = join(fixtures, 'base.mscz');

let failures = 0;
const fail = (message) => {
  failures += 1;
  console.log(`  FAIL ${message}`);
};

const leve = await startEngine({ quiet: true });
const { call, engine } = leve;
// (item L10i5: the status bar's texts in English, as the page gives them: the app's en_US, "Rest" for "Rest(s)")
engine.FS.writeFile('/work/status-texts.txt', statusEn);
call('leve_status_translate', 'number', ['string'], ['/work/status-texts.txt']);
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

/** An A4 page's width in the engine's units. */
const PAGE_WIDTH = (210 / 25.4) * 360;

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

const selectAction = (code) => json(call('leve_select_action', 'number', ['string'], [code]));
const selection = () => json(call('leve_selection', 'number', [], []));
const PALETTE_ACTIONS = JSON.parse(
  readFileSync(join(root, 'leve/src/paletteData.ts'), 'utf8').match(/export const PALETTE_ACTIONS = ("(?:[^"\\]|\\.)*");/)[1],
);
json(call('leve_action_palettes', 'number', ['string', 'number'], [PALETTE_ACTIONS, 0]));
const master = json(call('leve_action_palettes', 'number', ['string', 'number'], ['', 1])).palettes;

const TEXT_MOVE = /^(next-|prev-|advance-|notation-move|figured-bass$|add-melisma$|add-lyric-verse$)/;
// (item L10e: the text on the system clipboard, which a paste into a lyric takes and leaves the rest of)
let systemClipboard = '';
function clipboardIs(name, reply) {
  const real = readFileSync(join(fixtures, `${name}.clip.txt`), 'utf8');
  if (reply.systemText !== real) fail(`${name}: the clipboard has ${JSON.stringify(reply.systemText)}, the real app's ${JSON.stringify(real)}`);
}
// Item L10e2: the keys of the text's shortcuts as the page sends them before it knows the kind of the text edited (typed
// right after Ctrl+L or Ctrl+K): as text keys ("<Qt key> <modifiers> <text>"), which the engine gives to the shortcuts
let typedAhead = false;
const TYPED_AHEAD = {
  space: '32 0  ',
  'shift+space': '32 1  ',
  '-': '45 0 -',
  'shift+-': '95 1 _',
  enter: '16777220 0 \r',
  up: '16777235 0 ',
  down: '16777237 0 ',
  ';': '59 0 ;',
  'shift+;': '58 1 :',
  'ctrl+left': '16777234 2 ',
  'ctrl+right': '16777236 2 ',
};
// (item L10i: the page's left, top and width on the app's window, as a step's "view" says: the screen of a recording)
let appView = [396, 156, 675];
// (item L10i4: MuseScore's clipboard, the last copy, as the page's worker keeps it)
let scoreClipboard = '';
// (item L10i5: what Select > More…'s dialog showed in the step, "eng:dialog")
let dialogShown = null;
function runStep(step, name) {
  if (step.view) appView = step.view;
  for (const token of step.keys) {
    const [kind, what] = token.split(':');
    if (kind === 'app') continue;
    const label = token.split(':').slice(2).join(':');
    if (typedAhead && kind === 'act' && TYPED_AHEAD[label]) {
      if (!act('text-key', TYPED_AHEAD[label]).done) fail(`${name}: ${label} as a text key not done`);
      continue;
    }
    if (kind === 'eng') {
      const [code, ...rest] = token.slice(4).split(' ');
      if (code === 'filter' || code === 'more') {
        // (item L10i4: a button of the Selection filter panel, as the page sends it; item L10i5: Select > More…'s OK)
        if (!selectAction(token.slice(4))) fail(`${name}: ${token} not done`);
      } else if (code === 'dialog') {
        // (item L10i5: Select > More… opened: what its dialog shows, kept for the step's "dialog")
        dialogShown = JSON.stringify(json(call('leve_select_dialog', 'number', [], [])));
      } else if (code === 'undo-to') {
        // (item L10i3: a row of the History panel clicked, kept as the page keeps it)
        if (call('leve_undo_to', 'number', ['number'], [Number(rest[0])]) !== 1) fail(`${name}: ${token} did not undo or redo`);
        else ops.push(['undoTo', Number(rest[0])]);
      } else if (code === 'pick' || code === 'rpick') {
        // (a click on the app's window at 100%: its page's left top at 396,156, 675 pixels wide, or where the steps'
        // "view" puts it; with Ctrl or Shift; item L10i: "rpick", the right button's)
        const [x, y] = rest[0].split(',').map(Number);
        const [left, top, width] = appView;
        const unit = PAGE_WIDTH / width;
        const modifiers = (code === 'rpick' ? 16 : 0) | ({ shift: 1, ctrl: 2 }[rest[1]] ?? 0);
        json(call('leve_select', 'number', ['number', 'number', 'number', 'number', 'number', 'number'], [0, (x - left) * unit, (y - top) * unit, 12, modifiers, 0]));
      } else if (code === 'drag') {
        // (item L10c5: "drag <grip> x1,y1 x2,y2", the recorder's drag of a grip on the app's window at 100%, in its ten
        // steps, as the page sends a drag: "edit-drag" with the grip and the points)
        // The app's 100% is the screen's physical size (QScreen::physicalDotsPerInch, the mean of x and y): on the
        // recording's screen, 1920 by 1080 pixels and 598 by 336 mm (GetDeviceCaps' HORZSIZE and VERTSIZE), so a page
        // 674.62 pixels wide; another screen asks for its own
        const dpi = ((1920 / 598) * 25.4 + (1080 / 336) * 25.4) / 2;
        const [[x1, y1], [x2, y2]] = rest.slice(1).map((p) => p.split(',').map(Number));
        const unit = 360 / dpi;
        const points = Array.from({ length: 11 }, (_, i) => {
          const x = x1 + Math.trunc(((x2 - x1) * i) / 10);
          const y = y1 + Math.trunc(((y2 - y1) * i) / 10);
          return `0 ${(x - 396) * unit} ${(y - 156) * unit}`;
        });
        if (!act('edit-drag', `${rest[0]} 1.5 0 ${points.join(' ')}`).edited) fail(`${name}: ${token} did not edit`);
      } else {
        // (item L10c3: Add > Text > Instrument change asks for the instrument first, as the page does it: changing nothing)
        if (code === 'instrument-change-text') {
          const asked = act(code);
          if (asked.dialog !== 'selectinstrument' || asked.edited) fail(`${name}: ${code} did not ask for the instrument`);
        }
        if (!act(code, rest.join(' ').replace('=', '\n')).edited) fail(`${name}: ${token} did not edit`);
      }
    } else if (kind === 'find') {
      // (the recorder's Esc, Esc, Ctrl+F, Ctrl+A and the text typed: item L10i2, Find / Go to searches at each key, a
      // measure on the staff of the selection before, as SearchPopupModel::search does)
      act('action://notation/cancel');
      act('action://notation/cancel');
      if (!findLikeApp(call, json, what)?.found) fail(`${name}: Find ${what} found nothing`);
    } else if (kind === 'sel') {
      // (item L10i6: a code the engine does not know answers null)
      if (!selectAction(what)) fail(`${name}: ${what} is no selection action`);
    }
    else if (kind === 'act') {
      const [code, ...args] = what.split(' ');
      // (a key that goes to a text there is already, or a figured bass that is there, may change nothing)
      const { edited, done } = act(code, args.join(' '));
      if (TEXT_MOVE.test(code) ? !done : !edited) fail(`${name}: ${what} did not edit`);
    } else if (kind === 'type') {
      for (const char of what) if (!act('text-key', `${char.toUpperCase().codePointAt(0)} 0 ${char}`).done) fail(`${name}: ${char} not typed`);
    } else if (kind === 'tk') {
      if (!act('text-key', what.startsWith('16777220 ') ? `${what}\r` : what).done) fail(`${name}: ${token} not done`);
    } else if (kind === 'dlg') {
      const [code, ...args] = what.split(' ');
      if (act(code).dialog !== code) fail(`${name}: ${code} opens no dialog`);
      if (!act(code, args.join(' ')).edited) fail(`${name}: ${what} did not edit`);
    } else if (token === 'esc') {
      act('action://notation/cancel');
    } else if (kind === 'clip') {
      systemClipboard = what.replaceAll('%20', ' ');
    } else if (kind === 'paste') {
      const reply = act('action://notation/paste', `text/plain\n${systemClipboard}`);
      if (!reply.edited) fail(`${name}: the paste did not edit`);
      clipboardIs(what ? `${name}-${what}` : name, reply);
      systemClipboard = reply.systemText ?? systemClipboard;
    } else if (token === 'copylyrics') {
      clipboardIs(name, act('copy-lyrics-to-clipboard'));
    } else if (kind === 'pal') {
      // (the cell the real app's palette search finds for the name, and Enter: check-palettes.mjs)
      const found = searchPalettes(master, what.replaceAll('%20', ' '))[0];
      if (!found) fail(`${name}: the search finds no ${what}`);
      else if (!act('palette-apply', `master ${found.palette} ${found.cells[0]} 0`).edited) fail(`${name}: ${token} did not edit`);
    } else if (token === 'undo') act('action://notation/undo');
    else if (token === 'copy') {
      // (item L10i4: Ctrl+C, Ctrl+V and Delete on the range)
      const reply = act('action://notation/copy');
      if (typeof reply.clipboard !== 'string' || !reply.clipboard) fail(`${name}: the copy put nothing on the clipboard`);
      else scoreClipboard = reply.clipboard;
    } else if (token === 'pastescore') {
      if (!act('action://notation/paste', scoreClipboard).edited) fail(`${name}: the paste did not edit`);
    } else if (token === 'del') {
      if (!act('action://notation/delete').edited) fail(`${name}: Delete did not edit`);
    }
    else throw new Error(`no token ${token}`);
  }
}

// The pages with nothing selected: every command, with what it is drawn with
const pages = () => Array.from({ length: leve.pageCount() }, (_, page) => leve.pageJson(page));

// What is drawn in a page, and whether two pages look the same (check-style.mjs)
const marks = (page) => {
  const { item, states } = JSON.parse(page);
  return item.children.flatMap(({ datas }) => datas.map(({ state, ...data }) => {
    const look = { ...states[state], ...(!data.texts && { font: '' }) };
    return { mark: JSON.stringify([look, data]), paint: JSON.stringify([look.pen?.color, look.brush?.color, look.compositionMode]) };
  }));
};
function alike(one, other) {
  if (one === other) return true;
  const [a, b] = [marks(one), marks(other)];
  if (a.length !== b.length) return false;
  const places = new Map();
  b.forEach(({ mark }, at) => places.set(mark, [...(places.get(mark) ?? []), at]));
  const order = a.map(({ mark }) => places.get(mark)?.shift());
  return order.every((at, n) => at !== undefined && a.every(({ paint }, m) => m >= n || paint === a[n].paint || order[m] < at));
}

function checkSteps(file, prefix, flags, score = SCORE) {
  call('leve_note_input_prefs', 'number', ['number', 'number'], [flags, 500]);
  const steps = JSON.parse(readFileSync(join(fixtures, file), 'utf8'));
  ops = [];
  appView = [396, 156, 675];
  leve.open(score);
  const opened = mainOf(saved());
  let last = opened;
  const drawn = [];
  let keptLayout = false;
  steps.forEach((step, index) => {
    const name = `${prefix}${String(index + 1).padStart(2, '0')}`;
    runStep(step, name);
    const ours = mainOf(saved());
    last = ours;
    const real = mainOf(unzipSync(readFileSync(join(fixtures, `${name}.mscz`))));
    if (step.keptLayout) keptLayout = true;
    if (!keptLayout) drawn.push([name, pages()]);
    if (writeTo) {
      mkdirSync(writeTo, { recursive: true });
      writeFileSync(join(writeTo, `${name}.ours.mscx`), ours);
      writeFileSync(join(writeTo, `${name}.real.mscx`), real);
    }
    console.log(`${name} ${step.name}: ${ours === real ? "the real app's .mscx" : 'DIFFERENT'}`);
    if (step.history) {
      // (item L10i3: the History panel's rows, "File opened" first, and the one with the tick, as the real app's panel)
      const { names, index } = json(call('leve_undo_history', 'number', [], []));
      const rows = ['File opened', ...names];
      if (JSON.stringify(rows) !== JSON.stringify(step.history) || index !== step.current) {
        fail(`${name}: the History panel has ${JSON.stringify(rows)} at ${index}, the real app's ${JSON.stringify(step.history)} at ${step.current}`);
      } else console.log(`  the History panel: ${rows.length} rows, the tick on row ${index}, as the real app's`);
    }
    if (step.filter) {
      // (item L10i4: the Selection filter panel, as the real app's shows it)
      const panel = JSON.stringify(json(call('leve_selection_filter', 'number', [], [])));
      if (panel !== JSON.stringify(step.filter)) fail(`${name}: the Selection filter panel is ${panel}, the real app's ${JSON.stringify(step.filter)}`);
      else console.log("  the Selection filter panel as the real app's");
    }
    if (step.dialog) {
      // (item L10i5: Select > More…'s dialog, as the real app's showed it: what it says of the element, and which boxes
      // are checked and disabled at first)
      if (dialogShown !== JSON.stringify(step.dialog)) fail(`${name}: the dialog showed ${dialogShown}, the real app's ${JSON.stringify(step.dialog)}`);
      else console.log("  Select > More…'s dialog as the real app's");
      dialogShown = null;
    }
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
  leve.open(score);
  for (const op of kept) {
    const ok = op[0] === 'undo' || op[0] === 'redo'
      ? call('leve_undo', 'number', ['number'], [op[0] === 'undo' ? 1 : 0])
      : op[0] === 'undoTo'
        ? call('leve_undo_to', 'number', ['number'], [op[1]])
        : call('leve_action_replay', 'number', ['string', 'string', 'string'], [op[1], op[2], op[3]]);
    if (ok !== 1) fail(`${op[2] ?? op[0]} done again did not edit`);
  }
  call('leve_action_replay', 'number', ['string', 'string', 'string'], ['S \n', '', '']);
  const again = mainOf(saved());
  if (again !== last) fail(`opened again with the changes done again, the score is not the last step's: ${firstDifference(again, last)}`);
  else console.log(`opened again, ${kept.length} changes done again: the last step's`);

  // The real app's score after each step draws as ours did
  for (const [name, ours] of drawn) {
    leve.open(join(fixtures, `${name}.mscz`));
    const real = pages();
    if (ours.length !== real.length) fail(`${name}: ${ours.length} pages, the real app's score ${real.length}`);
    ours.forEach((page, at) => alike(page, real[at]) || fail(`${name}: page ${at + 1} draws differently`));
  }
  if (!failures) console.log(`${drawn.length} steps' pages drawn as the real app's${drawn.length < steps.length ? `, ${steps.length - drawn.length} with the layout kept not compared` : ''}`);
}
checkSteps('steps.json', 'c', 255);
checkSteps('never-steps.json', 'n', 251);
checkSteps('fret-steps.json', 'f', 255, join(fixtures, 'c18.mscz'));
checkSteps('panel-steps.json', 'g', 255, join(fixtures, 'c18.mscz'));
checkSteps('near-steps.json', 'm', 255);
checkSteps('dynamic-steps.json', 'd', 255);
checkSteps('lyrics-steps.json', 'y', 255);
checkSteps('similar-steps.json', 's', 255);
checkSteps('find-steps.json', 'k', 255);
checkSteps('history-steps.json', 'h', 255);
checkSteps('filter-steps.json', 'e', 255, join(fixtures, 'c18.mscz'));
checkSteps('more-steps.json', 'r', 255, join(fixtures, 'c18.mscz'));
// (item L10i6: the navigation keys, each followed by V)
checkSteps('nav-steps.json', 'j', 255, join(fixtures, 'c18.mscz'));
typedAhead = true;
console.log('The same steps with the keys typed before the page knows the text edited (as text keys; item L10e2):');
checkSteps('steps.json', 'c', 255);
checkSteps('near-steps.json', 'm', 255);
checkSteps('lyrics-steps.json', 'y', 255);
console.log(failures ? `${failures} failures` : 'no failures');
process.exit(failures ? 1 : 0);
