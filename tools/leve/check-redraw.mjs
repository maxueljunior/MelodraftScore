// Checks item L9b of docs/LEVE.md: after each action (leve_action), Undo and Redo, and key of the Braille panel
// (leve_braille_keys), the engine says which pages of the notation shown the layouts laid out ("pages", or
// leve_pages_laid_out after leve_undo), and the page draws only those again, keeping the drawings of the others. Here,
// after each one, every page is drawn anew as the page's canvas draws it (leve_page_json with `canvas`: as if nothing
// were selected) and compared byte for byte with what the page shows then: each page out of the list has to be drawn the
// same as before it, and "all" has to come when the pages are not as many or as large as before. A selection
// (leve_select_measure), and keys that do nothing, after which the page draws nothing again, may change no page.
//   1. notes: the 22 scenarios of item L9a (check-note-input.mjs) on recorded.mscz, each with its Undo back to the
//      start and Redo to the end, by leve_action;
//   2. braille: the Braille panel's keys (notes, rests, dots, ties, slurs, chords, tuplets, Delete; across barlines,
//      systems and pages) with Undo and Redo between them (leve_undo, as Edit > Undo, item L7c), on triumph.mscz, on
//      Brassed_Up.mscx (a demo of MuseScore 3) and on a part of triumph;
//   3. time: a note, by the Braille panel's keys and by leve_action, as the page pays for it before the item (the
//      engine, the first page drawn for the pages' sizes, ShownNotation, and the pages near the note drawn again) and
//      after it (the engine and the pages in the list near the note), 30 quarter notes on triumph from bar 1 and on
//      Brassed_Up from bar 21 (item L9's proof of concept).
// With an engine from before the item (no "pages"), only the times before.
//   node tools/leve/check-redraw.mjs [--engine=<dir>] [--why=<failure>] [notes] [braille] [time]
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startEngine } from './engine.mjs';
import { findLikeApp } from './find-step.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const engineDir = args.find((a) => a.startsWith('--engine='))?.slice(9);
/** --why=<n>: the failure n with where the page is drawn otherwise */
const why = Number(args.find((a) => a.startsWith('--why='))?.slice(6) ?? 0);
const runs = args.filter((a) => !a.startsWith('--'));
const run = (name) => !runs.length || runs.includes(name);

const fixtures = join(root, 'tests/fixtures/note-input');
const recorded = join(fixtures, 'recorded.mscz');
const triumph = join(root, 'tests/fixtures/canvas/triumph.mscz');
const brassed = join(root, '.cache/leve/ms/demos/Brassed_Up.mscx');
const table = 'Unified English uncontracted braille [en-ueb-g1.ctb]';

const leve = await startEngine({ quiet: true, ...(engineDir ? { engineDir: resolve(engineDir) } : {}) });
const { call, engine } = leve;
const text = (pointer) => {
  if (!pointer) return null;
  const value = engine.UTF8ToString(pointer);
  call('leve_free', null, ['number'], [pointer]);
  return value;
};
const json = (pointer) => JSON.parse(text(pointer) ?? 'null');
/** The engine of the item: it says the pages */
const told = !!engine._leve_pages_laid_out;
const pagesLaidOut = () => (told ? json(call('leve_pages_laid_out', 'number')) : undefined);

let failures = 0;
const fail = (message) => {
  failures += 1;
  if (failures <= 40) console.log(`  FAIL ${message}`);
};

// --- What the page shows, and the check after each step

/** A page as the page's canvas draws it: as if nothing were selected (item L9b; an engine before it draws the selection) */
const pageJson = (index) => text(call('leve_page_json', 'number', ['number', 'number'], [index, 1]));
/** Every page of the notation shown, drawn anew */
const drawAll = () => Array.from({ length: leve.pageCount() }, (_, i) => pageJson(i));
const sizeOf = (page) => JSON.parse(page).a_viewport.join(' ');
/** A page's draw commands each with its state written out, sorted (as split-engine.mjs's drawnCommands) */
function sortedCommands(page) {
  const { states, item } = JSON.parse(page);
  const out = [];
  const walk = (node) => {
    for (const data of node.datas ?? []) out.push(JSON.stringify({ ...data, state: states?.[data.state] }));
    for (const child of node.children ?? []) walk(child);
  };
  walk(item);
  return out.sort().join('\n');
}

const stats = { steps: 0, edits: 0, listed: 0, changed: 0, all: 0, allNeeded: 0, unchangedListed: 0, empty: 0, changedPerEdit: new Map() };
let shown = [];
/** The notation shown whole (the worker's shown(): leve_pages_laid_out, and every page drawn) */
function showWhole() {
  pagesLaidOut();
  shown = drawAll();
}

/** After a step: `pages` what the engine said (undefined from an engine before the item; [] for a selection, after
 *  which the page draws nothing again). Every page out of the list has to be drawn as the page shows it. */
function check(label, pages, edited) {
  stats.steps += 1;
  const now = drawAll();
  const sameSizes = now.length === shown.length && (!now.length || sizeOf(now[0]) === sizeOf(shown[0]));
  const changed = now.map((page, i) => (page !== shown[i] ? i : -1)).filter((i) => i >= 0);
  if (pages === undefined) {
    // (an engine before the item: what changed, for the record)
  } else if (pages === 'all') {
    stats.all += 1;
    if (!sameSizes) stats.allNeeded += 1;
  } else if (!Array.isArray(pages)) {
    fail(`${label}: "pages" is ${JSON.stringify(pages)}`);
  } else if (!sameSizes) {
    fail(`${label}: ${shown.length} pages before and ${now.length} after (or of another size), and the list is ${JSON.stringify(pages)}, not "all"`);
  } else {
    const missed = changed.filter((i) => !pages.includes(i));
    // (for the failure: whether the page draws the same things in another order)
    const order = missed.every((i) => sortedCommands(now[i]) === sortedCommands(shown[i])) ? ' (the same commands, in another order)' : '';
    if (missed.length) fail(`${label}: page(s) ${missed.map((i) => i + 1).join(', ')} drawn otherwise, out of the list ${JSON.stringify(pages)}${order}`);
    if (missed.length && failures === why) {
      const [a, b] = [shown[missed[0]], now[missed[0]]];
      let at = 0;
      while (at < a.length && a[at] === b[at]) at += 1;
      console.log(`    at ${at} of ${a.length}\n    before: …${a.slice(Math.max(0, at - 200), at + 300)}…\n    after:  …${b.slice(Math.max(0, at - 200), at + 300)}…`);
    }
    stats.listed += pages.length;
    stats.unchangedListed += pages.filter((i) => !changed.includes(i)).length;
    if (!pages.length) stats.empty += 1;
  }
  stats.changed += changed.length;
  if (edited) {
    stats.edits += 1;
    stats.changedPerEdit.set(changed.length, (stats.changedPerEdit.get(changed.length) ?? 0) + 1);
  }
  shown = now;
}

function report(name) {
  const perEdit = [...stats.changedPerEdit].sort((a, b) => a[0] - b[0]).map(([n, count]) => `${n} page(s) in ${count}`).join(', ');
  console.log(
    `  ${name}: ${stats.steps} steps, ${stats.edits} of them edits (the drawing changed: ${perEdit}); ` +
      (told
        ? `pages listed ${stats.listed} (${stats.unchangedListed} of them drawn the same), lists empty ${stats.empty}, "all" ${stats.all} (${stats.allNeeded} with the pages not as many or as large)`
        : 'the engine says no pages'),
  );
  Object.assign(stats, { steps: 0, edits: 0, listed: 0, changed: 0, all: 0, allNeeded: 0, unchangedListed: 0, empty: 0, changedPerEdit: new Map() });
}

// --- The steps

/** leve_action, checked */
function action(code, view = '') {
  const reply = json(call('leve_action', 'number', ['string', 'string', 'string', 'string'], [code, '', view, '-']));
  if (!reply) throw new Error(`leve_action does not know ${code}`);
  if (told && reply.pages === undefined) fail(`${code}: no "pages"`);
  check(code, told ? reply.pages : undefined, reply.edited);
  return reply;
}
/** Find / Go to (item L10i7): each key typed searches, and nothing is drawn again */
function findBar(bar) {
  const reply = findLikeApp(call, json, String(bar));
  check(`find ${bar}`, told ? [] : undefined, false);
  return reply;
}
/** A click on a bar (Shift with modifiers 1): the page draws nothing again */
function click(measure, staff = 0, modifiers = 0) {
  const reply = json(call('leve_select_measure', 'number', ['number', 'number', 'number'], [measure, staff, modifiers]));
  check(`click on bar ${measure + 1}`, told ? [] : undefined, false);
  return reply;
}
/** Keys of the Braille panel */
function keys(seq) {
  const reply = json(call('leve_braille_keys', 'number', ['string', 'string', 'string'], [seq, '', '-']));
  if (!reply) {
    // keys that do nothing: no reply, and the page draws nothing again
    check(`keys ${seq} (nothing)`, told ? [] : undefined, false);
    return null;
  }
  if (told && reply.pages === undefined) fail(`keys ${seq}: no "pages"`);
  check(`keys ${seq}`, told ? reply.pages : undefined, reply.edited);
  return reply;
}
/** Edit > Undo or Redo as the page does it today (item L7c: leve_undo, then the pages laid out) */
function undoRedo(undo) {
  const done = call('leve_undo', 'number', ['number'], [undo ? 1 : 0]) === 1;
  check(undo ? 'Undo (leve_undo)' : 'Redo (leve_undo)', pagesLaidOut(), done);
  return done;
}

// --- 1. The 22 scenarios of item L9a

/** The recorder's keys as the actions shortcuts.xml gives them (check-note-input.mjs) */
const DURATIONS = ['pad-note-64', 'pad-note-32', 'pad-note-16', 'pad-note-8', 'pad-note-4', 'pad-note-2', 'pad-note-1', 'note-breve', 'note-longa'];
function codeOf(key) {
  if (key === 'n') return 'note-input-by-note-name';
  if (/^[1-9]$/.test(key)) return DURATIONS[Number(key) - 1];
  if (key === '.') return 'pad-dot';
  if (/^[a-g]$/.test(key)) return `note-${key}`;
  if (key === 'esc') return 'action://notation/cancel';
  if (key === 'left') return 'notation-move-left';
  if (key === 'ctrl+z') return 'action://notation/undo';
  if (key === 'delete') return 'action://notation/delete';
  throw new Error(`no action for the key ${key}`);
}
const L9A = [
  'basics', 'mixed durations', 'dotted', 'whole then quarter', 'overflow ties over the barline', 'whole note from beat 3',
  'overwrite a half with a quarter', 'overwrite quarters with a half', 'move the cursor back', 'closest octave', 'short values',
  'undo', 'delete a selection', 'off-beat notes', '3/4 quarter', '3/4 eighth', '6/8 eighth', '6/8 quarter', '6/8 dotted quarter',
  '2/4 quarter', '2/4 eighth', 'bass clef',
];

if (run('notes')) {
  const scenarios = JSON.parse(readFileSync(join(fixtures, 'scenarios.json'), 'utf8')).filter((s) => L9A.includes(s.name));
  if (scenarios.length !== 22) throw new Error(`${scenarios.length} scenarios, not 22`);
  console.log(`1. the 22 scenarios of item L9a on recorded.mscz, by leve_action`);
  for (const scenario of scenarios) {
    leve.open(recorded);
    showWhole();
    click(scenario.bar - 1);
    if (scenario.bars > 1) click(scenario.bar - 1 + scenario.bars - 1, 0, 1);
    action('action://notation/delete');
    const go = (bar) => {
      action('action://notation/cancel');
      action('action://notation/cancel');
      findBar(bar);
    };
    go(scenario.bar);
    for (const key of scenario.keys.split(' ')) {
      if (key.startsWith('find:')) go(Number(key.slice(5)));
      else action(codeOf(key));
    }
    action('action://notation/cancel');
    while (action('action://notation/undo').done);
    while (action('action://notation/redo').done);
  }
  console.log(`  ${leve.pageCount()} pages`);
  report('the 22 scenarios, Undo to the start and Redo to the end');
}

// --- 1b. Item L9r: the intervals, articulations, flip, enharmonic spellings and repeat (notes-tools.json) on base.mscz

const TOOLS = {
  'alt+': (d) => `interval${Number(d) || 10}`,
  'alt+shift+': (d) => `interval-${Number(d) || 10}`,
};
const TOOL_KEYS = { 'shift+o': 'add-marcato', 'shift+v': 'add-sforzato', 'shift+n': 'add-tenuto', 'shift+s': 'add-staccato', x: 'flip', j: 'enh-both', 'ctrl+j': 'enh-current', r: 'repeat-sel', up: 'pitch-up', down: 'pitch-down' };
const TOOL_SELECT = { right: 'notation-move-right', 'shift+right': 'select-next-chord', 'shift+left': 'select-prev-chord', 'ctrl+home': 'first-element', 'ctrl+right': 'notation-move-right-quickly' };
if (run('tools')) {
  console.log('1b. the intervals, articulations, flip, enharmonics and repeat of item L9r on base.mscz, by leve_action');
  leve.open(join(fixtures, 'base.mscz'));
  showWhole();
  /** A selection action (item L5j2): no layout, the page draws nothing again */
  const select = (code) => {
    json(call('leve_select_action', 'number', ['string'], [code]));
    check(code, told ? [] : undefined, false);
  };
  for (const step of JSON.parse(readFileSync(join(fixtures, 'notes-tools.json'), 'utf8'))) {
    for (const key of step.keys.split(' ')) {
      if (key.startsWith('bar:')) {
        action('action://notation/cancel');
        action('action://notation/cancel');
        select(TOOL_SELECT['ctrl+home']);
        for (let k = 1; k < Number(key.slice(4)); k += 1) select(TOOL_SELECT['ctrl+right']);
      } else if (TOOL_SELECT[key]) select(TOOL_SELECT[key]);
      else if (/^shift\+[a-g]$/.test(key)) action(`chord-${key.slice(-1)}`);
      else if (/^alt\+shift\+\d$/.test(key)) action(TOOLS['alt+shift+'](key.slice(-1)));
      else if (/^alt\+\d$/.test(key)) action(TOOLS['alt+'](key.slice(-1)));
      else action(TOOL_KEYS[key] ?? codeOf(key));
    }
  }
  while (action('action://notation/undo').done);
  while (action('action://notation/redo').done);
  report('the 13 scenarios of notes-tools.json, Undo to the start and Redo to the end');
}

// --- 2. The Braille panel's keys

// The six keys: F D S J K L are the dots 1 to 6 (as .cache/leve/l7n/check.mjs)
const cell = (dots) => [...dots].map((d) => 'FDSJKL'[Number(d) - 1]).join('+');
const NOTE = {
  8: { C: '145', D: '15', E: '124', F: '1245', G: '125', A: '24', B: '245' },
  4: { C: '1456', D: '156', E: '1246', F: '12456', G: '1256', A: '246', B: '2456' },
  2: { C: '1345', D: '135', E: '1234', F: '12345', G: '1235', A: '234', B: '2345' },
  1: { C: '13456', D: '1356', E: '12346', F: '123456', G: '12356', A: '2346', B: '23456' },
};
const REST = { 1: '134', 2: '136', 4: '1236', 8: '1346' };
const OCTAVE = { 3: '456', 4: '5', 5: '46' };
const n = (name, value = 4) => cell(NOTE[value][name]);

/** Keys that write across barlines, systems and pages: ties, slurs and long slurs, chords, rests, dots, octave marks,
 *  accidentals, long notes split and tied, triplets, Delete, the moves, N off and on, and Undo and Redo between them */
function brailleKeys(rounds) {
  const list = ['N', cell(OCTAVE[4])];
  const names = 'CDEFGAB';
  for (let round = 0; round < rounds; round += 1) {
    const a = names[round % 7];
    const b = names[(round + 3) % 7];
    list.push(n(a), cell('4'), cell('14'), n(a)); // a tie, to the same note
    list.push(n(b), cell('14'), n(a)); // a slur to the next note
    list.push(cell('56'), cell('12'), n(b, 8), n(a, 8), n(b, 8), cell('45'), cell('23')); // a long slur
    list.push(n(a), cell('346'), cell('35')); // a chord: a third and a fifth
    list.push(cell(REST[4]), n(b, 2), cell('3')); // a rest, a dotted half
    list.push(cell(OCTAVE[5]), n(a), cell(OCTAVE[3]), n(b)); // octave marks
    list.push(cell('146'), n('F'), n('F'), cell('16'), n('F'), cell('126'), n('B')); // sharp, natural, flat
    list.push(n(a, 2), n(b, 1)); // a half and a whole: across the barline
    list.push(cell('23'), 'Space', n(a, 8), n(b, 8), n(a, 8)); // a triplet
    list.push(n(a), n(b), 'Delete', n(b, 8), n(a, 8), 'Delete'); // Delete after notes
    if (round % 3 === 1) list.push('Left', 'Right');
    if (round % 4 === 2) list.push('N', 'N');
    if (round % 2 === 1) list.push('undo', 'undo', 'redo');
  }
  list.push('N');
  return list;
}

function brailleRun(label, file, measure, { part = null, staff = 0, rounds = 8 } = {}) {
  leve.open(file);
  if (part !== null) {
    // a part the score has, or else the first row of File > Parts (a part made for an instrument)
    const opened =
      call('leve_parts_open', 'number', ['string'], [String(part)]) === 1 ||
      (call('leve_parts_load', 'number') === 1 && call('leve_parts_open_rows', 'number', ['string'], [String(part)]) === 1);
    if (!opened || call('leve_view', 'number', ['number'], [part]) !== 1) {
      fail(`${label}: the part ${part} did not open`);
      return;
    }
  }
  showWhole();
  text(call('leve_braille_init', 'number', ['string', 'string'], ['/res/braille', table]));
  click(measure, staff);
  text(call('leve_braille', 'number', ['number'], [0]));
  for (const seq of brailleKeys(rounds)) {
    if (seq === 'undo' || seq === 'redo') undoRedo(seq === 'undo');
    else keys(seq);
  }
  // the keys' changes undone and done again, one by one
  while (undoRedo(true));
  while (undoRedo(false));
  console.log(`  ${leve.pageCount()} pages`);
  report(label);
}

if (run('braille')) {
  console.log('2. the Braille panel\'s keys, with Undo and Redo (leve_undo)');
  brailleRun('triumph.mscz, from bar 1', triumph, 0);
  if (existsSync(brassed)) brailleRun('Brassed_Up.mscx, from bar 21', brassed, 20);
  else console.log(`  (no ${brassed})`);
  brailleRun('triumph.mscz, its first part, from bar 1', triumph, 0, { part: 0 });
}

// --- 3. The time of a note

const median = (list) => {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted.length ? sorted[sorted.length >> 1] : 0;
};
const fmt = (list) => `median ${median(list).toFixed(1)} ms, at most ${Math.max(...list).toFixed(1)} ms`;

/** 30 quarter notes, C and D, from bar `measure`, by the keys (`braille`) or by leve_action; the page near the note is
 *  the page of the note input's cursor and the pages on each side of it (the computer's view, with ScoreView's
 *  neighbours) */
function noteTimes(file, measure, braille) {
  leve.open(file);
  showWhole();
  const engineMs = [];
  const before = [];
  const after = [];
  const pageCounts = new Map();
  const timed = (fn) => {
    const start = performance.now();
    const value = fn();
    return [value, performance.now() - start];
  };
  const drawMs = (indices) => indices.reduce((sum, i) => sum + timed(() => pageJson(i))[1], 0);
  if (braille) {
    text(call('leve_braille_init', 'number', ['string', 'string'], ['/res/braille', table]));
    json(call('leve_select_measure', 'number', ['number', 'number', 'number'], [measure, 0, 0]));
    text(call('leve_braille', 'number', ['number'], [0]));
    json(call('leve_braille_keys', 'number', ['string', 'string', 'string'], ['N', '', '-']));
    json(call('leve_braille_keys', 'number', ['string', 'string', 'string'], [cell(OCTAVE[4]), '', '-']));
  } else {
    json(call('leve_select_measure', 'number', ['number', 'number', 'number'], [measure, 0, 0]));
    json(call('leve_action', 'number', ['string', 'string', 'string', 'string'], ['note-input-by-note-name', '', '', '-']));
    json(call('leve_action', 'number', ['string', 'string', 'string', 'string'], ['pad-note-4', '', '', '-']));
  }
  pagesLaidOut();
  for (let i = 0; i < 30; i += 1) {
    const [reply, ms] = braille
      ? timed(() => json(call('leve_braille_keys', 'number', ['string', 'string', 'string'], [i % 2 ? n('D') : n('C'), '', '-'])))
      : timed(() => json(call('leve_action', 'number', ['string', 'string', 'string', 'string'], [i % 2 ? 'note-d' : 'note-c', '', '', '-'])));
    engineMs.push(ms);
    const count = leve.pageCount();
    // (the page of the note input's cursor)
    const at = json(call('leve_selection', 'number'))?.input?.[0] ?? 0;
    const near = [at - 1, at, at + 1].filter((p) => p >= 0 && p < count);
    // before the item: the worker's shown() draws the first page (the pages' sizes), and the page asks again for every
    // page near the view
    before.push(ms + drawMs([0]) + drawMs(near));
    if (told) {
      const pages = reply.pages;
      const redrawn = pages === 'all' ? near : near.filter((p) => pages.includes(p));
      after.push(ms + (pages === 'all' ? drawMs([0]) : 0) + drawMs(redrawn));
      const key = pages === 'all' ? 'all' : pages.length;
      pageCounts.set(key, (pageCounts.get(key) ?? 0) + 1);
    }
  }
  const lists = [...pageCounts].map(([k, count]) => `${k === 'all' ? '"all"' : `${k} page(s)`} in ${count}`).join(', ');
  console.log(`  the engine: ${fmt(engineMs)}`);
  console.log(`  before the item (the engine, the first page and the pages near the note drawn): ${fmt(before)}`);
  if (told) console.log(`  after (the engine and the pages in the list near the note drawn): ${fmt(after)}; lists: ${lists}`);
}

if (run('time')) {
  console.log('3. the time of a note (30 quarter notes)');
  for (const [label, file, measure] of [['triumph.mscz, from bar 1', triumph, 0], ['Brassed_Up.mscx, from bar 21', brassed, 20]]) {
    if (!existsSync(file)) continue;
    for (const braille of [true, false]) {
      console.log(` ${label}, by ${braille ? 'the Braille panel\'s keys' : 'leve_action'}`);
      noteTimes(file, measure, braille);
    }
  }
}

if (!told) console.log('(an engine before item L9b: it says no pages; only the times before)');
else console.log(failures ? `${failures} failures` : 'every page out of the lists drawn as before, byte for byte');
process.exit(failures ? 1 : 0);
