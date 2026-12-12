// Checks the actions that write the score (items L9a, L9d, L9e and L9f of docs/LEVE.md) against the real app MuseScore Studio 4.7.6:
// tests/fixtures/note-input/ holds what the real app gave for each scenario of keys (golden.json, the bars of its
// MusicXML export as describe.mjs describes them; tools/record-note-input.ps1 pressed the keys of scenarios.json one
// scenario after another on base.mscz, which became recorded.mscz). The octave of a letter comes from the note before
// it in the voice, so each scenario runs on recorded.mscz with its bars deleted first (their range selected and
// "action://notation/delete": the bar rests of base.mscz again), as the recorder did it: Esc, Esc, the first bar found
// (clicked here), then the keys as actions (leve_action, by their codes in shortcuts.xml; `find:N` is Esc, Esc and a
// click on bar N), and Esc. Then, for each scenario:
// 1. its bars are golden.json's, and each action was enabled, and said and marked what the desktop does (the method
//    started and ended, the toolbar's duration and dot);
// 2. Undo back to the file opened saves the file opened, and Redo to the end the file the keys left (the <eid>s apart);
// 3. the score opened again with the actions that edited done again (leve_action_replay, as the page keeps them in its
//    changes, ['edit', saved, code, args], and Undo as ['undo']) saves the same file.
// And: the note input from the view without a selection (item L3f4), done again the same; a tab kept and shown again
// stays in note input (item L7f); the actions load the engine's part "edit" and not the Braille panel's; and (item L9d)
// the keys of tools/engine-probe/keys/editor/touchbar-real.txt and touchbar-redo-real.txt on real-wizard.mscz save the
// .mscx the real app saved (tests/fixtures/editor/real-touchbar.mscz and real-touchbar-redo.mscz, the <eid>s apart),
// also undone, redone and done again in the score opened anew. Item L9f: the 25 tuplet scenarios (tuplets.json) the same
// way on tuplets.recorded.mscz, and in order on base.mscz its .mscx; the tuplets on a selection against the prototype.
// Item L9g: the 14 scenarios of tools/engine-probe/keys/scenarios.json (Delete, copy, cut and paste among them) against
// the .mscx the real app saved (tests/fixtures/edit-keys/).
//   node tools/leve/check-note-input.mjs [<scenario name>…]
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import { JSDOM } from 'jsdom';
import { startEngine } from './engine.mjs';
import { findLikeApp } from './find-step.mjs';
import { describeBar } from '../../tests/fixtures/note-input/describe.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const fixtures = join(root, 'tests/fixtures/note-input');
const recorded = join(fixtures, 'recorded.mscz');
const base = join(fixtures, 'base.mscz');
const golden = JSON.parse(readFileSync(join(fixtures, 'golden.json'), 'utf8'));
const allScenarios = JSON.parse(readFileSync(join(fixtures, 'scenarios.json'), 'utf8'));

/** The 22 scenarios whose keys are item L9a's (N, Esc, the durations, the dot, the letters, Left, Delete, Undo). */
const L9A = [
  'basics', 'mixed durations', 'dotted', 'whole then quarter', 'overflow ties over the barline', 'whole note from beat 3',
  'overwrite a half with a quarter', 'overwrite quarters with a half', 'move the cursor back', 'closest octave', 'short values',
  'undo', 'delete a selection', 'off-beat notes', '3/4 quarter', '3/4 eighth', '6/8 eighth', '6/8 quarter', '6/8 dotted quarter',
  '2/4 quarter', '2/4 eighth', 'bass clef',
];
/** Item L9d: the 12 whose keys are the rests (0), the accidentals, the pitch (the arrows, with Ctrl an octave), Shift and
 *  a letter (the chord) and the voices (Ctrl+Alt+2) */
const L9D = [
  'rests', 'rest durations', 'sharp and flat', 'chords', 'chord note below', 'octave up and down', 'semitones',
  'accidental then repeat in the bar', 'key signature applies', 'accidental ends with the bar', 'second voice',
  'second voice from beat 3',
];
/** Item L9e: the 2 whose key is the tie (T) */
const L9E = ['tie', 'tie a chord'];
const wanted = process.argv.slice(2);
const scenarios = allScenarios.filter((s) => [...L9A, ...L9D, ...L9E].includes(s.name) && (!wanted.length || wanted.includes(s.name)));
if (!wanted.length && (scenarios.length !== 36 || allScenarios.length !== 36)) throw new Error(`${scenarios.length} scenarios, not 36`);
/** Item L9f: the 25 tuplet scenarios the real app was given on base.mscz (tuplets.json), which became
 *  tuplets.recorded.mscz, and their bars (tuplets.golden.json) */
const tupletsRecorded = join(fixtures, 'tuplets.recorded.mscz');
const tupletGolden = JSON.parse(readFileSync(join(fixtures, 'tuplets.golden.json'), 'utf8'));
const allTuplets = JSON.parse(readFileSync(join(fixtures, 'tuplets.json'), 'utf8'));
const tupletScenarios = allTuplets.filter((s) => !wanted.length || wanted.includes(s.name));
if (allTuplets.length !== 25) throw new Error(`${allTuplets.length} tuplet scenarios, not 25`);
const TUPLETS = ['duplet', 'triplet', 'quadruplet', 'quintuplet', 'sextuplet', 'septuplet', 'octuplet', 'nonuplet'];

/** The recorder's keys as the actions shortcuts.xml gives them (docs/LEVE-REGISTRO.md, L9, decision 13) */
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
  // Item L9d
  if (key === '0') return 'rest';
  if (key === 'num+') return 'sharp';
  if (key === 'num-') return 'flat';
  if (key === 'nat') return 'nat';
  if (/^shift\+[a-g]$/.test(key)) return `chord-${key.slice(-1)}`;
  if (key === 'up' || key === 'down') return `pitch-${key}`;
  if (key === 'ctrl+up' || key === 'ctrl+down') return `pitch-${key.slice(5)}-octave`;
  if (/^ctrl\+alt\+[1-4]$/.test(key)) return `voice-${key.slice(-1)}`;
  if (key === 'ctrl+y') return 'action://notation/redo';
  // Item L9e
  if (key === 't') return 'tie';
  if (key === 's') return 'add-slur';
  if (key === 'w') return 'double-duration';
  if (key === 'q') return 'half-duration';
  // Item L9f: Ctrl+2 to Ctrl+9
  if (/^ctrl\+[2-9]$/.test(key)) return TUPLETS[Number(key.slice(-1)) - 2];
  // Item L9g: Redo's other key (QKeySequence::Redo), copy, cut and paste, and Delete's other key
  if (key === 'ctrl+shift+z') return 'action://notation/redo';
  if (key === 'ctrl+c') return 'action://notation/copy';
  if (key === 'ctrl+x') return 'action://notation/cut';
  if (key === 'ctrl+v') return 'action://notation/paste';
  if (key === 'backspace') return 'action://notation/delete';
  // Item L9r: the intervals (Alt+1 to Alt+9 and Alt+0, and with Shift below), the four articulations, flip, the
  // enharmonic spellings and repeat
  if (/^alt\+\d$/.test(key)) return `interval${Number(key.slice(-1)) || 10}`;
  if (/^alt\+shift\+\d$/.test(key)) return `interval-${Number(key.slice(-1)) || 10}`;
  const ARTICULATIONS = { 'shift+o': 'add-marcato', 'shift+v': 'add-sforzato', 'shift+n': 'add-tenuto', 'shift+s': 'add-staccato' };
  if (ARTICULATIONS[key]) return ARTICULATIONS[key];
  if (key === 'x') return 'flip';
  if (key === 'j') return 'enh-both';
  if (key === 'ctrl+j') return 'enh-current';
  if (key === 'r') return 'repeat-sel';
  // Item L9r2: by duration (M), re-pitch (Ctrl+Shift+I), Insert/overwrite (Ctrl+I), the notes inserted (Ctrl+Shift and
  // the letter), the real-time advance (Enter on the number pad), and `do:<code>` an action without a key
  if (key === 'm') return 'note-input-by-duration';
  if (key === 'ctrl+shift+i') return 'note-input-repitch';
  if (key === 'ctrl+i') return 'toggle-insert-mode';
  if (/^ctrl\+shift\+[a-g]$/.test(key)) return `insert-${key.slice(-1)}`;
  if (key === 'numenter') return 'realtime-advance';
  if (key.startsWith('do:')) return key.slice(3);
  // Item L9r3: the other actions on notes by their keys (the ones without a key by `do:`)
  const TOOLS = {
    'shift+w': 'inc-duration-dotted', 'shift+q': 'dec-duration-dotted', 'alt+w': 'extend-to-next-note', 'alt+x': 'flip-horizontally',
    'shift+x': 'mirror-note', 'ctrl+shift+backspace': 'full-measure-rest', 'ctrl+shift+delete': 'full-measure-rest',
    'alt+shift+up': 'pitch-up-diatonic', 'alt+shift+down': 'pitch-down-diatonic', 'ctrl+shift+up': 'move-up', 'ctrl+shift+down': 'move-down',
    'ctrl+alt+0': 'voice-assignment-all-in-instrument', 'ctrl+alt+-': 'voice-assignment-all-in-staff',
  };
  if (TOOLS[key]) return TOOLS[key];
  // Item L9r4: paste half and double duration, and swap with the clipboard (paste special by `do:`)
  const PASTES_BY_KEY = { 'ctrl+shift+q': 'notation-paste-half', 'ctrl+shift+w': 'notation-paste-double', 'ctrl+shift+x': 'notation-swap' };
  if (PASTES_BY_KEY[key]) return PASTES_BY_KEY[key];
  throw new Error(`no action for the key ${key}`);
}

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
const { window } = new JSDOM('');

/** The actions that take the clipboard (engine.worker.ts: TAKES_CLIPBOARD) */
const PASTES = new Set(['action://notation/paste', 'notation-paste-half', 'notation-paste-double', 'notation-paste-special', 'notation-swap']);
/** MuseScore's clipboard, as the page's worker keeps it (item L9g): the last copy or cut, for every score opened */
let clipboard = '';
/** The page's side of an action: leve_action, and the change kept to be done again when it edited */
function makeSession() {
  const ops = [];
  const times = [];
  return {
    ops,
    times,
    action(code, view = '', custom = '') {
      const start = performance.now();
      // Item L9g: a paste takes the clipboard, and its change is kept with it (item L9r4: also the pastes with a scale
      // and the swap, as the worker gives them)
      const args = PASTES.has(code) ? clipboard : custom;
      const reply = json(call('leve_action', 'number', ['string', 'string', 'string', 'string'], [code, args, view, '-']));
      times.push([code, performance.now() - start]);
      if (!reply) throw new Error(`leve_action does not know ${code}`);
      if (typeof reply.clipboard === 'string') clipboard = reply.clipboard;
      if (reply.edited) {
        if (code === 'action://notation/undo') ops.push(['undo']);
        else if (code === 'action://notation/redo') ops.push(['redo']);
        else if (typeof reply.saved !== 'string') fail(`${code} edited without "saved"`);
        else ops.push(['edit', reply.saved, code, args]);
      }
      if (reply.errors.length) console.log(`    (${code}: errors ${reply.errors.join(', ')})`);
      return reply;
    },
    click(measure, modifiers = 0, staff = 0) {
      return json(call('leve_select_measure', 'number', ['number', 'number', 'number'], [measure, staff, modifiers]));
    },
    /** A selection action (item L5j2), as the page sends the arrows it has not made note input actions */
    /** Find / Go to (item L10i7): the recorder's Ctrl+F and the number typed, searched at each key */
    find(text) {
      return findLikeApp(call, json, String(text));
    },
    select(code) {
      return json(call('leve_select_action', 'number', ['string'], [code]));
    },
  };
}

function bars(first, count) {
  const doc = new window.DOMParser().parseFromString(leve.musicXml(), 'application/xml');
  const measures = Array.from(doc.getElementsByTagName('part')[0].getElementsByTagName('measure'));
  return measures.slice(first - 1, first - 1 + count).map(describeBar);
}

/** The open score saved, its entries (the main .mscx named the same for every save) */
function saved() {
  if (call('leve_save_mscz', 'number', ['string'], ['/work/check.mscz']) !== 1) throw new Error('could not save');
  return unzipSync(engine.FS.readFile('/work/check.mscz'));
}
/** What differs on its own between two saves (check-parts.mjs): each <eid>, and the thumbnail's place */
function normalized(entry, bytes) {
  let t = Buffer.from(bytes).toString('utf8');
  if (entry.endsWith('.mscx')) t = t.replace(/<eid>[^<]*<\/eid>/g, '<eid/>');
  if (entry === 'META-INF/container.xml') t = t.split('\n').sort().join('\n');
  return t;
}
function differing(a, b) {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter((e) => !e.startsWith('Thumbnails/'))
    .filter((e) => !a[e] || !b[e] || (Buffer.compare(Buffer.from(a[e]), Buffer.from(b[e])) !== 0 && normalized(e, a[e]) !== normalized(e, b[e])));
}
const eidsDiffer = (a, b) => Object.keys(a).some((e) => b[e] && Buffer.compare(Buffer.from(a[e]), Buffer.from(b[e])) !== 0);

/** The changes kept done again on the score opened again (engine.worker.ts: replayOps, then no note input) */
function replay(ops) {
  for (const op of ops) {
    if (op[0] === 'undo' || op[0] === 'redo') {
      if (call('leve_undo', 'number', ['number'], [op[0] === 'undo' ? 1 : 0]) !== 1) fail(`${op[0]} done again did nothing`);
    } else if (call('leve_action_replay', 'number', ['string', 'string', 'string'], [op[1], op[2], op[3]]) !== 1) {
      fail(`${op[2]} done again did not edit`);
    }
  }
  call('leve_note_input_end_all', null);
}

const noteTimes = [];
/** One scenario on `file` (the score its keys were recorded into) with its bars deleted, against `want` (its bars in
 *  the real app's golden file). `lettersEdit` false: a letter may leave the score as it was, as in the real app (item
 *  L9f: on tuplets.recorded.mscz the octaves climb from the notes before, and a note above the top one is not entered) */
function checkScenario(scenario, file, want, lettersEdit = true) {
  console.log(`${scenario.name}  [${scenario.keys}]`);
  leve.open(file);
  const opened = saved();
  const session = makeSession();
  // Its bars deleted: the range selected (a click, and Shift+click on the last) and Delete
  session.click(scenario.bar - 1);
  if (scenario.bars > 1) session.click(scenario.bar - 1 + scenario.bars - 1, 1);
  const deleted = session.action('action://notation/delete');
  if (!deleted.done || !deleted.edited) fail('Delete did not edit');
  const empty = bars(scenario.bar, scenario.bars);
  if (!empty.every((bar) => bar.length === 1 && bar[0] === 'r bar')) fail(`after Delete: ${JSON.stringify(empty)}`);
  const go = (bar) => {
    session.action('action://notation/cancel');
    session.action('action://notation/cancel');
    session.find(bar);
  };
  go(scenario.bar);

  let reply = null;
  for (const key of scenario.keys.split(' ')) {
    if (key.startsWith('find:')) {
      go(Number(key.slice(5)));
      continue;
    }
    const code = codeOf(key);
    const dotBefore = reply?.selection.bar.checked.includes('pad-dot');
    const markedBefore = reply?.selection.bar.checked ?? [];
    reply = session.action(code);
    if (!reply.done) fail(`${code} was not enabled`);
    const { checked } = reply.selection.bar;
    if (code === 'note-input-by-note-name') {
      if (reply.announce !== 'Input by note name mode') fail(`N said "${reply.announce}"`);
      if (!checked.includes('note-input') || !checked.includes(code)) fail(`after N the toolbar marks ${JSON.stringify(checked)}`);
      if (!reply.selection.input) fail('after N no note input cursor');
      // Item L7f: a tab kept (another shown) and shown again is still in note input
      if (scenario.name === 'basics') {
        call('leve_score_park', 'number', ['number'], [5]);
        call('leve_score_resume', 'number', ['number'], [5]);
        const back = json(call('leve_selection', 'number'));
        if (!back.input || !back.bar.checked.includes('note-input')) fail('the tab shown again is not in note input');
      }
    }
    if (code.startsWith('pad-note-') && (!checked.includes(code) || checked.includes('pad-dot'))) fail(`after ${code} the toolbar marks ${JSON.stringify(checked)}`);
    if (code === 'pad-dot' && checked.includes('pad-dot') === dotBefore) fail(`the dot's button did not change: ${JSON.stringify(checked)}`);
    // Item L9d: in note input an accidental marks its button, or unmarks it pressed again (Score::toggleAccidental); a
    // voice marks its own
    if (/^(flat2?|nat|sharp2?)$/.test(code) && checked.includes(code) === markedBefore.includes(code)) fail(`${code}'s button did not change: ${JSON.stringify(checked)}`);
    if (/^voice-\d$/.test(code) && !checked.includes(code)) fail(`after ${code} the toolbar marks ${JSON.stringify(checked)}`);
    if ((lettersEdit && /^(note|chord)-[a-g]$/.test(code)) || /^chord-[a-g]$/.test(code) || code === 'rest' || /^pitch-/.test(code) || code === 'tie' || TUPLETS.includes(code)) {
      if (!reply.edited) fail(`${code} did not edit`);
    }
    // Item L9f: in note input a tuplet keeps the note input, with no error
    if (TUPLETS.includes(code) && (reply.error || !checked.includes('note-input'))) fail(`after ${code}: error "${reply.error}", ${JSON.stringify(checked)}`);
    if (/^note-[a-g]$/.test(code)) {
      noteTimes.push(session.times.at(-1)[1]);
    }
  }
  // Esc: in note input it ends it ("Normal mode"); out of it (after Delete) it clears the selection, saying nothing
  const inInput = reply.selection.bar.checked.includes('note-input');
  const end = session.action('action://notation/cancel');
  if (end.announce !== (inInput ? 'Normal mode' : '') || end.selection.input || end.selection.bar.checked.includes('note-input') || (!inInput && !end.selection.none)) {
    fail(`Esc at the end: "${end.announce}", ${JSON.stringify(end.selection)}`);
  }

  // 1. The bars, against the real app's
  const got = bars(scenario.bar, scenario.bars);
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    fail(`the bars are ${JSON.stringify(got)}, the real app's ${JSON.stringify(want)}`);
  } else {
    console.log(`  the bars as the real app's: ${got.map((bar) => bar.join(', ')).join(' | ')}`);
  }

  // 2. Undo to the file opened, Redo to the end
  const direct = saved();
  const edits = session.ops.reduce((n, op) => n + (op[0] === 'undo' ? -1 : 1), 0);
  let undone = 0;
  while (session.action('action://notation/undo').done) undone += 1;
  const atStart = saved();
  let redone = 0;
  while (session.action('action://notation/redo').done) redone += 1;
  const atEnd = saved();
  const diffStart = differing(atStart, opened);
  const diffEnd = differing(atEnd, direct);
  if (undone !== edits || redone !== edits) fail(`${edits} changes, ${undone} undone and ${redone} redone`);
  if (diffStart.length) fail(`undone, ${diffStart.join(', ')} differ from the file opened`);
  if (diffEnd.length) fail(`redone, ${diffEnd.join(', ')} differ from the file the keys left`);
  if (!diffStart.length && !diffEnd.length) console.log(`  ${edits} changes undone: the file opened; redone: the file the keys left`);

  // 3. Opened again, the changes done again: the keys' (as the page keeps them), and then also with that Undo and Redo
  // to the end (each kept as ['undo'] and ['redo'], as the page keeps them)
  const keysOps = session.ops.slice(0, session.ops.length - undone - redone);
  for (const [label, ops] of [['its changes', keysOps], ['its changes, the Undo and the Redo', session.ops]]) {
    leve.open(file);
    replay(ops);
    const again = saved();
    const diffAgain = differing(again, direct);
    if (diffAgain.length) fail(`${label} done again, ${diffAgain.join(', ')} differ from the file the keys left`);
    else console.log(`  opened again with ${label} done again (${ops.length}): the same file${eidsDiffer(again, direct) ? ' (the <eid>s apart)' : ', byte for byte'}`);
  }
}
for (const scenario of scenarios) checkScenario(scenario, recorded, golden[scenario.name]);
// Item L9f: the tuplets, each on tuplets.recorded.mscz with its bars deleted
if (tupletScenarios.length) console.log('the tuplets (item L9f), each on tuplets.recorded.mscz with its bars deleted');
for (const scenario of tupletScenarios) checkScenario(scenario, tupletsRecorded, tupletGolden[scenario.name], false);

// Item L3f4: N without a selection starts where the view is (its page's first note or rest); a letter pressed out of
// note input without a selection starts it there too, and enters the note; done again, the same
if (!wanted.length) {
  console.log('the note input from the view, without a selection (item L3f4)');
  leve.open(base);
  const session = makeSession();
  // The whole of the first page in view (its units, as leve_page_json's)
  const view = '0 0 0 10000000 10000000';
  const started = session.action('note-input-by-note-name', view);
  if (!started.selection.input || started.selection.input[0] !== 0) fail(`N with the view: ${JSON.stringify(started.selection)}`);
  session.action('action://notation/cancel');
  session.action('action://notation/cancel');
  const none = json(call('leve_selection', 'number'));
  if (!none.none) fail('Esc, Esc left a selection');
  const note = session.action('note-e', view);
  if (!note.edited || !note.saved.includes('\nV 0 0 0 10000000 10000000\n')) fail(`E with the view: ${JSON.stringify(note)}`);
  session.action('action://notation/cancel');
  const first = bars(1, 1)[0];
  if (first[0] !== 'E5 q') fail(`the first bar is ${JSON.stringify(first)}`);
  const direct = saved();
  leve.open(base);
  replay(session.ops);
  const diff = differing(saved(), direct);
  if (diff.length) fail(`done again, ${diff.join(', ')} differ`);
  else console.log(`  started on page 1, E entered at the start of bar 1 (${first.join(', ')}), and done again the same`);
}

// Item L9d: the keys the real app was given on real-wizard.mscz (tools/engine-probe/keys/editor/*-real.txt; its click is
// on the first rest of the flute, the first staff), here as actions (the arrows left and right as the page sends them:
// Left is leve_action's, Right the selection's), against the .mscx it saved; and that file undone to the start, redone
// to the end and done again in the score opened anew
if (!wanted.length) {
  const editor = join(root, 'tests/fixtures/editor');
  const wizard = join(editor, 'real-wizard.mscz');
  /** The main .mscx of a saved score, as tools/engine-probe/keys/compare.mjs compares them (the <eid>s and <linkedTo>s
   *  are random in both apps) */
  const mainMscx = (entries) => {
    const name = Object.keys(entries).find((entry) => entry.endsWith('.mscx') && !entry.includes('/'));
    return Buffer.from(entries[name]).toString('utf8').replace(/<eid>[^<]*<\/eid>/g, '<eid/>').replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>');
  };
  for (const name of ['touchbar', 'touchbar-redo']) {
    const keys = readFileSync(join(root, `tools/engine-probe/keys/editor/${name}-real.txt`), 'utf8').trim().split(/\s+/);
    console.log(`real-${name}.mscz  [${keys.join(' ')}]`);
    leve.open(wizard);
    const opened = saved();
    const session = makeSession();
    for (const step of keys) {
      const [kind, value] = [step.slice(0, step.indexOf(':')), step.slice(step.indexOf(':') + 1)];
      if (kind === 'wait' || kind === 'shot' || value === 'ctrl+s') continue;
      if (kind === 'click') {
        session.click(0, 4);
        continue;
      }
      for (const key of kind === 'type' && value.length > 1 ? value.split('') : [value]) {
        if (key === 'right') {
          if (!session.select('notation-move-right')) fail('Right did nothing');
          continue;
        }
        const reply = session.action(codeOf(key));
        if (!reply.done) fail(`${key} was not enabled`);
      }
    }
    const direct = saved();
    const real = mainMscx(unzipSync(readFileSync(join(editor, `real-${name}.mscz`))));
    const ours = mainMscx(direct);
    if (ours !== real) {
      const a = real.split('\n');
      const b = ours.split('\n');
      const at = a.findIndex((line, i) => line !== b[i]);
      fail(`the .mscx differs from the real app's from line ${at + 1}: ${JSON.stringify(a.slice(at, at + 3))} and ${JSON.stringify(b.slice(at, at + 3))}`);
    } else {
      console.log(`  the .mscx as the real app's (${real.split('\n').length} lines, the <eid>s apart)`);
    }
    // (the changes on the undo stack: each change and Redo one more, each Undo one less)
    const edits = session.ops.reduce((n, op) => n + (op[0] === 'undo' ? -1 : 1), 0);
    let undone = 0;
    while (session.action('action://notation/undo').done) undone += 1;
    const diffStart = differing(saved(), opened);
    let redone = 0;
    while (session.action('action://notation/redo').done) redone += 1;
    const diffEnd = differing(saved(), direct);
    if (undone !== redone || undone !== edits) fail(`${edits} changes on the stack, ${undone} undone and ${redone} redone`);
    if (diffStart.length) fail(`undone, ${diffStart.join(', ')} differ from the file opened`);
    if (diffEnd.length) fail(`redone, ${diffEnd.join(', ')} differ from the file the keys left`);
    if (!diffStart.length && !diffEnd.length) console.log(`  ${undone} changes undone: the file opened; redone: the file the keys left`);
    leve.open(wizard);
    replay(session.ops);
    const diffAgain = differing(saved(), direct);
    if (diffAgain.length) fail(`done again, ${diffAgain.join(', ')} differ from the file the keys left`);
    else console.log(`  opened again with its ${session.ops.length} changes done again (the Undo and the Redo too): the same file`);
  }
}

/** The main .mscx of a saved score, as tools/engine-probe/keys/compare.mjs compares them (the <eid>s and <linkedTo>s
 *  are random in both apps) */
const mainMscx = (entries) => {
  const name = Object.keys(entries).find((entry) => entry.endsWith('.mscx') && !entry.includes('/'));
  return Buffer.from(entries[name]).toString('utf8').replace(/<eid>[^<]*<\/eid>/g, '<eid/>').replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>');
};
function sameMscx(label, real, ours) {
  if (ours === real) return true;
  const a = real.split('\n');
  const b = ours.split('\n');
  const at = a.findIndex((line, i) => line !== b[i]);
  fail(`${label}: the .mscx differs from line ${at + 1}: ${JSON.stringify(a.slice(at, at + 3))} and ${JSON.stringify(b.slice(at, at + 3))}`);
  return false;
}
/** Undo to the file opened, Redo to the end, and the score opened again with the changes done again: the same files */
function undoRedoReplay(session, file, opened, direct, undoneExtra = null) {
  const edits = session.ops.reduce((n, op) => n + (op[0] === 'undo' ? -1 : 1), 0);
  let undone = 0;
  while (session.action('action://notation/undo').done) undone += 1;
  // (item L9r9: `undoneExtra`, the entries the file undone may have besides the file opened)
  const diffStart = differing(saved(), opened).filter((entry) => !undoneExtra?.test(entry));
  let redone = 0;
  while (session.action('action://notation/redo').done) redone += 1;
  const diffEnd = differing(saved(), direct);
  if (undone !== redone || undone !== edits) fail(`${edits} changes on the stack, ${undone} undone and ${redone} redone`);
  if (diffStart.length) fail(`undone, ${diffStart.join(', ')} differ from the file opened`);
  if (diffEnd.length) fail(`redone, ${diffEnd.join(', ')} differ from the file the keys left`);
  if (!diffStart.length && !diffEnd.length) console.log(`  ${undone} changes undone: the file opened; redone: the file the keys left`);
  leve.open(file);
  replay(session.ops);
  const diffAgain = differing(saved(), direct);
  if (diffAgain.length) fail(`done again, ${diffAgain.join(', ')} differ from the file the keys left`);
  else console.log(`  opened again with its ${session.ops.length} changes done again (the Undo and the Redo too): the same file`);
}

// Item L9e: the 36 scenarios one after another on base.mscz, as the recorder pressed them (tools/record-note-input.ps1:
// Esc, Esc, the bar found, the keys, Esc), save the .mscx the real app saved (recorded.mscz, the <eid>s apart)
if (!wanted.length) {
  console.log('the 36 scenarios in order on base.mscz (item L9e)');
  leve.open(base);
  const opened = saved();
  const session = makeSession();
  const go = (bar) => {
    session.action('action://notation/cancel');
    session.action('action://notation/cancel');
    session.find(bar);
  };
  for (const scenario of allScenarios) {
    go(scenario.bar);
    for (const key of scenario.keys.split(' ')) {
      if (key.startsWith('find:')) go(Number(key.slice(5)));
      else if (!session.action(codeOf(key)).done) fail(`${scenario.name}: ${key} was not enabled`);
    }
    session.action('action://notation/cancel');
  }
  const direct = saved();
  const real = mainMscx(unzipSync(readFileSync(recorded)));
  if (sameMscx('in order', real, mainMscx(direct))) console.log(`  the .mscx as recorded.mscz's (${real.split('\n').length} lines, the <eid>s apart)`);
  undoRedoReplay(session, base, opened, direct);
}

// Item L9e: the slur, the tie and the dot on a selection, and the duration doubled and halved (slurs.json, one after
// another on base.mscz; `bar:N` is Esc, Esc, Ctrl+Home and Ctrl+Right N-1 times), against the .mscx the prototype saved
// with the same keys (slurs.prototype.mscz, tools/leve/run-prototype-keys.mjs); the toolbar marks the input's slur
if (!wanted.length) {
  console.log('the slurs, the ties and the dots on a selection, and W and Q, on base.mscz (item L9e)');
  const steps = JSON.parse(readFileSync(join(fixtures, 'slurs.json'), 'utf8'));
  leve.open(base);
  const opened = saved();
  const session = makeSession();
  const SELECT = { right: 'notation-move-right', 'shift+right': 'select-next-chord', 'shift+left': 'select-prev-chord', 'ctrl+home': 'first-element', 'ctrl+right': 'notation-move-right-quickly' };
  const select = (code) => {
    if (!session.select(code)) fail(`${code} did nothing`);
  };
  for (const step of steps) {
    let slurs = 0;
    for (const key of step.keys.split(' ')) {
      if (key.startsWith('bar:')) {
        session.action('action://notation/cancel');
        session.action('action://notation/cancel');
        select(SELECT['ctrl+home']);
        for (let k = 1; k < Number(key.slice(4)); k += 1) select(SELECT['ctrl+right']);
        continue;
      }
      if (SELECT[key]) {
        select(SELECT[key]);
        continue;
      }
      const code = codeOf(key);
      const reply = session.action(code);
      if (!reply.done) fail(`${step.name}: ${key} was not enabled`);
      const { checked } = reply.selection.bar;
      if (code === 'add-slur' && checked.includes('note-input')) {
        // In note input S starts the slur that follows the notes, and ends it pressed again (updateSlurState)
        slurs += 1;
        if (checked.includes('add-slur') !== (slurs % 2 === 1)) fail(`${step.name}: after S number ${slurs} the toolbar marks ${JSON.stringify(checked)}`);
      }
      if (['tie', 'pad-dot', 'double-duration', 'half-duration'].includes(code) && !checked.includes('note-input') && !reply.edited) fail(`${step.name}: ${key} did not edit`);
    }
    console.log(`  ${step.name}  [${step.keys}]`);
  }
  const direct = saved();
  const prototype = mainMscx(unzipSync(readFileSync(join(fixtures, 'slurs.prototype.mscz'))));
  if (sameMscx('the slurs', prototype, mainMscx(direct))) console.log(`  the .mscx as the prototype's (${prototype.split('\n').length} lines, the <eid>s apart)`);
  undoRedoReplay(session, base, opened, direct);
}

// Item L9f: the 25 tuplet scenarios one after another on base.mscz, as the recorder pressed them, save the .mscx the
// real app saved (tuplets.recorded.mscz, the <eid>s apart), and each scenario's bars are tuplets.golden.json's
if (!wanted.length) {
  console.log('the 25 tuplet scenarios in order on base.mscz (item L9f)');
  leve.open(base);
  const opened = saved();
  const session = makeSession();
  const go = (bar) => {
    session.action('action://notation/cancel');
    session.action('action://notation/cancel');
    session.find(bar);
  };
  for (const scenario of allTuplets) {
    go(scenario.bar);
    for (const key of scenario.keys.split(' ')) {
      if (key.startsWith('find:')) go(Number(key.slice(5)));
      else if (!session.action(codeOf(key)).done) fail(`${scenario.name}: ${key} was not enabled`);
    }
    session.action('action://notation/cancel');
  }
  const direct = saved();
  let same = 0;
  for (const scenario of allTuplets) {
    const got = bars(scenario.bar, scenario.bars);
    if (JSON.stringify(got) !== JSON.stringify(tupletGolden[scenario.name])) fail(`in order, ${scenario.name}: the bars are ${JSON.stringify(got)}`);
    else same += 1;
  }
  console.log(`  the bars as tuplets.golden.json's: ${same} of ${allTuplets.length}`);
  const real = mainMscx(unzipSync(readFileSync(tupletsRecorded)));
  if (sameMscx('the tuplets in order', real, mainMscx(direct))) console.log(`  the .mscx as tuplets.recorded.mscz's (${real.split('\n').length} lines, the <eid>s apart)`);
  undoRedoReplay(session, base, opened, direct);
}

// Item L9f: the tuplets on a selection, out of note input (NotationInteraction::addTupletToSelectedChordRests), pressed
// one after another on base.mscz (tuplets-selection.json, as slurs.json), against the .mscx the prototype saved with
// the same keys (tuplets-selection.prototype.mscz, tools/leve/run-prototype-keys.mjs); and the error of a value too
// short (a 1024th selected: "Cannot create tuplet", nothing changed), which the prototype's keys cannot enter
if (!wanted.length) {
  console.log('the tuplets on a selection, on base.mscz (item L9f)');
  const steps = JSON.parse(readFileSync(join(fixtures, 'tuplets-selection.json'), 'utf8'));
  leve.open(base);
  const opened = saved();
  const session = makeSession();
  const SELECT = { right: 'notation-move-right', 'shift+right': 'select-next-chord', 'shift+left': 'select-prev-chord', 'ctrl+home': 'first-element', 'ctrl+right': 'notation-move-right-quickly' };
  const select = (code) => {
    if (!session.select(code)) fail(`${code} did nothing`);
  };
  for (const step of steps) {
    for (const key of step.keys.split(' ')) {
      if (key.startsWith('bar:')) {
        session.action('action://notation/cancel');
        session.action('action://notation/cancel');
        select(SELECT['ctrl+home']);
        for (let k = 1; k < Number(key.slice(4)); k += 1) select(SELECT['ctrl+right']);
        continue;
      }
      if (SELECT[key]) {
        select(SELECT[key]);
        continue;
      }
      const code = codeOf(key);
      const reply = session.action(code);
      if (!reply.done) fail(`${step.name}: ${key} was not enabled`);
      if (TUPLETS.includes(code) && (!reply.edited || reply.error || reply.selection.bar.checked.includes('note-input'))) {
        fail(`${step.name}: ${key} out of note input: edited ${reply.edited}, error "${reply.error}"`);
      }
    }
    console.log(`  ${step.name}  [${step.keys}]`);
  }
  const direct = saved();
  const prototype = mainMscx(unzipSync(readFileSync(join(fixtures, 'tuplets-selection.prototype.mscz'))));
  if (sameMscx('the tuplets on a selection', prototype, mainMscx(direct))) console.log(`  the .mscx as the prototype's (${prototype.split('\n').length} lines, the <eid>s apart)`);
  undoRedoReplay(session, base, opened, direct);

  // Without a note or rest selected the tuplets are off (noteOrRestSelected); a 1024th selected cannot take one
  session.action('action://notation/cancel');
  session.action('action://notation/cancel');
  const off = json(call('leve_actions_enabled', 'number', ['string'], [TUPLETS.join(' ')]));
  if (Object.values(off).some(Boolean) || session.action('triplet').done) fail(`with nothing selected the tuplets are on: ${JSON.stringify(off)}`);
  session.click(30);
  for (const code of ['note-input-by-note-name', 'pad-note-1024', 'note-c', 'action://notation/cancel']) session.action(code);
  const before = saved();
  const tooShort = session.action('triplet');
  if (!tooShort.done || tooShort.edited || tooShort.error !== 'Cannot create tuplet' || differing(saved(), before).length) {
    fail(`a tuplet on a 1024th: ${JSON.stringify({ done: tooShort.done, edited: tooShort.edited, error: tooShort.error })}`);
  } else {
    console.log('  nothing selected: the tuplets off; on a 1024th: "Cannot create tuplet", nothing changed');
  }
}

// Item L9f2: Quiálteras > Outro..., the "Create tuplet" dialog (tuplets-custom.json: `other:<actual>:<normal>:<number>:
// <bracket>` is the action "tuplet-dialog", which answers with the dialog to open and the style's number and bracket, and
// then "custom-tuplet" with what the dialog gives, "<actual> <normal> <number> <bracket>"; the prototype's Qt dialog
// was given the same by its keys, tuplets-custom.prototype.mscz, tools/leve/run-prototype-keys.mjs), pressed one after
// another on base.mscz against the .mscx the prototype saved; and the dialog's answers
if (!wanted.length) {
  console.log('Tuplets > Other... on base.mscz (item L9f2)');
  const steps = JSON.parse(readFileSync(join(fixtures, 'tuplets-custom.json'), 'utf8'));
  leve.open(base);
  const opened = saved();
  const session = makeSession();
  const SELECT = { right: 'notation-move-right', 'shift+right': 'select-next-chord', 'shift+left': 'select-prev-chord', 'ctrl+home': 'first-element', 'ctrl+right': 'notation-move-right-quickly' };
  const select = (code) => {
    if (!session.select(code)) fail(`${code} did nothing`);
  };
  let dialogs = 0;
  for (const step of steps) {
    for (const key of step.keys.split(' ')) {
      if (key.startsWith('bar:')) {
        session.action('action://notation/cancel');
        session.action('action://notation/cancel');
        select(SELECT['ctrl+home']);
        for (let k = 1; k < Number(key.slice(4)); k += 1) select(SELECT['ctrl+right']);
        continue;
      }
      if (SELECT[key]) {
        select(SELECT[key]);
        continue;
      }
      if (key.startsWith('other:')) {
        const [, actual, normal, number, bracket] = key.split(':');
        const before = saved();
        const open = session.action('tuplet-dialog');
        // The dialog starts from the style's number and bracket (the score's: 0 and 0, Number and Auto)
        if (!open.done || open.edited || open.dialog !== 'othertupletdialog 0 0' || differing(saved(), before).length) {
          fail(`${step.name}: tuplet-dialog gave ${JSON.stringify({ done: open.done, edited: open.edited, dialog: open.dialog })}`);
        }
        const reply = session.action('custom-tuplet', '', [actual, normal, number, bracket].join(' '));
        if (!reply.done || !reply.edited || reply.error || reply.dialog) fail(`${step.name}: ${key}: done ${reply.done}, edited ${reply.edited}, error "${reply.error}"`);
        dialogs += 1;
        continue;
      }
      const code = codeOf(key);
      if (!session.action(code).done) fail(`${step.name}: ${key} was not enabled`);
    }
    console.log(`  ${step.name}  [${step.keys}]`);
  }
  const direct = saved();
  const prototype = mainMscx(unzipSync(readFileSync(join(fixtures, 'tuplets-custom.prototype.mscz'))));
  if (sameMscx('the custom tuplets', prototype, mainMscx(direct))) console.log(`  the .mscx as the prototype's (${prototype.split('\n').length} lines, the <eid>s apart), ${dialogs} dialogs`);
  undoRedoReplay(session, base, opened, direct);

  // The dialog's answers out of the cases: off with nothing selected (noteOrRestSelected); an args it does not take does
  // nothing (the page gives numbers of 1 to 9999 and the enums' values); a ratio at the edges is taken; a 1024th selected
  // gives "Cannot create tuplet" and nothing changes
  session.action('action://notation/cancel');
  session.action('action://notation/cancel');
  const off = json(call('leve_actions_enabled', 'number', ['string'], ['tuplet-dialog custom-tuplet']));
  if (Object.values(off).some(Boolean) || session.action('tuplet-dialog').done) fail(`with nothing selected the dialog is on: ${JSON.stringify(off)}`);
  // A ratio that gives no note value (3 in the time of 5): Score::addTuplet's MessageBox::warning, which the engine hands
  // to the page ("warnings", in English: the prototype aborts on it, so this follows the source), and nothing changes
  // (the first bar selected: each of its notes and rests warns)
  session.click(0);
  const beforeNoValue = saved();
  const noValue = session.action('custom-tuplet', '', '3 5 0 0');
  const titles = noValue.warnings.map((w) => w.title);
  if (!noValue.done || noValue.edited || !titles.length || titles.some((title) => !/^Cannot create tuplet with ratio 3\/5 for duration \d+\/\d+$/.test(title))
    || differing(saved(), beforeNoValue).length) {
    fail(`a ratio with no note value: ${JSON.stringify({ done: noValue.done, edited: noValue.edited, warnings: noValue.warnings })}`);
  } else {
    console.log(`  3 in the time of 5: not done, ${titles.length} warnings ("${titles[0]}"), nothing changed`);
  }
  session.action('action://notation/cancel');
  session.action('action://notation/cancel');
  session.click(30);
  for (const code of ['note-input-by-note-name', 'pad-note-1024', 'note-c', 'action://notation/cancel']) session.action(code);
  const still = saved();
  const wrong = ['', '3 2', '0 2 0 0', '3 0 0 0', '10000 2 0 0', '3 2 3 0', '3 2 0 3', '3 2 0 -1', 'a b c d'].filter((args) => session.action('custom-tuplet', '', args).done);
  if (wrong.length || differing(saved(), still).length) fail(`custom-tuplet took ${JSON.stringify(wrong)}`);
  const tooShort = session.action('custom-tuplet', '', '3 2 0 0');
  if (!tooShort.done || tooShort.edited || tooShort.error !== 'Cannot create tuplet' || differing(saved(), still).length) {
    fail(`a custom tuplet on a 1024th: ${JSON.stringify({ done: tooShort.done, edited: tooShort.edited, error: tooShort.error })}`);
  } else {
    console.log('  nothing selected: off; arguments out of range: not done; on a 1024th: "Cannot create tuplet", nothing changed');
  }
}

// Item L9r: the intervals (Alt+number), the four articulations (Shift+S, V, N and O), flip (X), the enharmonic
// spellings (J and Ctrl+J) and repeat (R), on a selection and in note input (notes-tools.json, as slurs.json), one after
// another on base.mscz against the .mscx the prototype saved with the same keys (notes-tools.prototype.mscz,
// tools/leve/run-prototype-keys.mjs); the toolbar marks the input's articulations; the errors with nothing to act on
if (!wanted.length) {
  console.log('intervals, articulations, flip, enharmonic spelling and repeat on base.mscz (item L9r)');
  const steps = JSON.parse(readFileSync(join(fixtures, 'notes-tools.json'), 'utf8'));
  leve.open(base);
  const opened = saved();
  const session = makeSession();
  const SELECT = { right: 'notation-move-right', 'shift+right': 'select-next-chord', 'shift+left': 'select-prev-chord', 'ctrl+home': 'first-element', 'ctrl+right': 'notation-move-right-quickly' };
  const select = (code) => {
    if (!session.select(code)) fail(`${code} did nothing`);
  };
  const EDITING = /^(interval|flip|enh-|repeat-sel)/;
  const titles = new Set();
  for (const step of steps) {
    for (const key of step.keys.split(' ')) {
      if (key.startsWith('bar:')) {
        session.action('action://notation/cancel');
        session.action('action://notation/cancel');
        select(SELECT['ctrl+home']);
        for (let k = 1; k < Number(key.slice(4)); k += 1) select(SELECT['ctrl+right']);
        continue;
      }
      if (SELECT[key]) {
        select(SELECT[key]);
        continue;
      }
      const code = codeOf(key);
      const reply = session.action(code);
      if (!reply.done) fail(`${step.name}: ${key} was not enabled`);
      const inInput = reply.selection.bar.checked.includes('note-input');
      if (EDITING.test(code) && !reply.edited) fail(`${step.name}: ${key} did not edit`);
      if (code.startsWith('add-') && !inInput && !reply.edited) fail(`${step.name}: ${key} did not edit`);
      // In note input an articulation is the next notes' (InputState::articulationIds), marked on the toolbar
      if (code.startsWith('add-') && inInput && (reply.edited || !reply.selection.bar.checked.includes(code))) {
        fail(`${step.name}: ${key} in note input: edited ${reply.edited}, the toolbar marks ${JSON.stringify(reply.selection.bar.checked)}`);
      }
      if (reply.edited) titles.add(json(call('leve_parts', 'number', [], [])).undo);
    }
    console.log(`  ${step.name}  [${step.keys}]`);
  }
  const direct = saved();
  const prototype = mainMscx(unzipSync(readFileSync(join(fixtures, 'notes-tools.prototype.mscz'))));
  if (sameMscx('the intervals, articulations, flip, enharmonics and repeat', prototype, mainMscx(direct))) {
    console.log(`  the .mscx as the prototype's (${prototype.split('\n').length} lines, the <eid>s apart)`);
  }
  const wantTitles = ['Add interval', 'Enter note', 'Toggle articulation', 'Flip direction', 'Change enharmonic spelling', 'Repeat selection'];
  if (wantTitles.some((title) => !titles.has(title))) fail(`the undo names: ${JSON.stringify([...titles])}`);
  else console.log(`  the undo names: ${[...titles].join(', ')}`);
  undoRedoReplay(session, base, opened, direct);

  // Flip is off without a selection (hasSelection); repeat with nothing selected is MuseScore's error
  // CANNOT_REPEAT_SELECTION, and an interval with no note selected (a bar rest) NO_NOTE_SELECTED, nothing changed
  session.action('action://notation/cancel');
  session.action('action://notation/cancel');
  const off = json(call('leve_actions_enabled', 'number', ['string'], ['flip interval3 repeat-sel enh-both add-staccato']));
  if (off.flip || !off.interval3 || !off['repeat-sel'] || !off['enh-both'] || !off['add-staccato'] || session.action('flip').done) {
    fail(`with nothing selected: ${JSON.stringify(off)}`);
  }
  const still = saved();
  const repeat = session.action('repeat-sel');
  session.click(40);
  const interval = session.action('interval3');
  if (differing(saved(), still).length || interval.edited || !interval.errors.includes('NO_NOTE_SELECTED') || repeat.edited || !repeat.errors.includes('CANNOT_REPEAT_SELECTION')) {
    fail(`a bar rest selected: interval ${JSON.stringify({ edited: interval.edited, errors: interval.errors })}, repeat ${JSON.stringify({ edited: repeat.edited, errors: repeat.errors })}`);
  } else {
    console.log(`  nothing selected: flip off; an interval on a bar rest: ${interval.errors.join(', ')}; repeat with nothing selected: ${repeat.errors.join(', ')}, nothing changed`);
  }
}

// Item L9r2: the other note input methods (note-methods.json, as notes-tools.json): by duration (M), re-pitch
// (Ctrl+Shift+I), rhythm and real-time (`do:`, no key), the real-time advance (Enter on the number pad), insert
// (Ctrl+I and the method) and the notes inserted (Ctrl+Shift and the letter), against the .mscx the prototype saved
// with the same keys (note-methods.prototype.mscz); the toolbar marks the method, the screen reader hears its name
if (!wanted.length) {
  console.log('the other note input methods on base.mscz (item L9r2)');
  const steps = JSON.parse(readFileSync(join(fixtures, 'note-methods.json'), 'utf8'));
  leve.open(base);
  const opened = saved();
  const session = makeSession();
  const SELECT = { right: 'notation-move-right', left: 'notation-move-left', 'ctrl+home': 'first-element', 'ctrl+right': 'notation-move-right-quickly' };
  const select = (code) => {
    if (!session.select(code)) fail(`${code} did nothing`);
  };
  const METHODS = ['note-input-by-note-name', 'note-input-by-duration', 'note-input-rhythm', 'note-input-repitch', 'note-input-realtime-auto', 'note-input-realtime-manual', 'note-input-timewise'];
  const titles = new Set();
  const announced = new Set();
  for (const step of steps) {
    for (const key of step.keys.split(' ')) {
      if (key.startsWith('bar:')) {
        session.action('action://notation/cancel');
        session.action('action://notation/cancel');
        select(SELECT['ctrl+home']);
        for (let k = 1; k < Number(key.slice(4)); k += 1) select(SELECT['ctrl+right']);
        continue;
      }
      // (in note input Left and Right move the input, as notation-move-left does)
      if (SELECT[key] && key !== 'left') {
        select(SELECT[key]);
        continue;
      }
      const code = codeOf(key);
      const reply = session.action(code);
      if (!reply.done) fail(`${step.name}: ${key} was not enabled`);
      if (reply.announce) announced.add(reply.announce);
      const { checked } = reply.selection.bar;
      const method = METHODS.find((m) => checked.includes(m));
      if (METHODS.includes(code) && checked.includes('note-input') && method !== code) fail(`${step.name}: after ${key} the toolbar marks ${method}`);
      if (reply.edited) titles.add(json(call('leve_parts', 'number', [], [])).undo);
    }
    console.log(`  ${step.name}  [${step.keys}]`);
  }
  const direct = saved();
  const prototype = mainMscx(unzipSync(readFileSync(join(fixtures, 'note-methods.prototype.mscz'))));
  if (sameMscx('the note input methods', prototype, mainMscx(direct))) {
    console.log(`  the .mscx as the prototype's (${prototype.split('\n').length} lines, the <eid>s apart)`);
  }
  const wantTitles = ['Enter note', 'Pad note', 'Add note to chord', 'Insert note', 'Realtime advance', 'Enter rest'];
  if (wantTitles.some((title) => !titles.has(title))) fail(`the undo names: ${JSON.stringify([...titles])}`);
  else console.log(`  the undo names: ${[...titles].join(', ')}`);
  const wantNames = ['Input by duration mode', 'Re-pitch existing notes mode', 'Rhythm-only input mode', 'Pedal real-time input mode', 'Metronome real-time input mode', 'Insert mode (grow measures)', 'Normal mode'];
  if (wantNames.some((name) => !announced.has(name))) fail(`the methods' names heard: ${JSON.stringify([...announced])}`);
  else console.log(`  the names heard: ${[...announced].join(', ')}`);
  undoRedoReplay(session, base, opened, direct);

  // The real-time advance is off out of note input (isNoteInputMode), and does nothing by note name
  session.action('action://notation/cancel');
  session.action('action://notation/cancel');
  const off = json(call('leve_actions_enabled', 'number', ['string'], ['realtime-advance note-input-rhythm toggle-insert-mode insert-c']));
  if (off['realtime-advance'] || !off['note-input-rhythm'] || !off['toggle-insert-mode'] || !off['insert-c'] || session.action('realtime-advance').done) {
    fail(`out of note input: ${JSON.stringify(off)}`);
  }
  const still = saved();
  session.click(40);
  session.action('note-input-by-note-name');
  const byName = session.action('realtime-advance');
  session.action('action://notation/cancel');
  if (!byName.done || byName.edited || differing(saved(), still).length) fail(`the real-time advance by note name: ${JSON.stringify({ done: byName.done, edited: byName.edited })}`);
  else console.log('  out of note input the real-time advance is off; by note name it does nothing');
}

// Item L9r3: the other actions on notes (notes-more.json on base.mscz, and piano-tools.json on piano-base.mscz, a piano
// with a dynamic and a hairpin: the staff above and below, the voice assignment and flip horizontally), as notes-tools.json,
// against the .mscx the prototype saved with the same keys (notes-more.prototype.mscz, piano-tools.prototype.mscz)
/** Item L9r13: Preferences > Note input's settings at the desktop's defaults (leve_note_input_prefs: all on) */
const NOTE_INPUT_FLAGS = 255;
for (const [stepsFile, baseFile, wantTitles, prefs] of [
  ['notes-more', base, ['Add tie', 'Toggle laissez vibrer', 'Pad note', 'Toggle augmentation dots', 'Increase duration', 'Decrease duration',
    'Extend to next note', 'Mirror notehead', 'Enter full-measure rest', 'Change pitch', 'Transpose diatonically', 'Transpose semitone']],
  ['piano-tools', join(fixtures, 'piano-base.mscz'), ['Move chord/rest to staff', 'Change voice assignment', 'Flip horizontally']],
  // Item L9r4: paste half, double and special, and swap with the clipboard (paste-more.json; all are "Paste")
  ['paste-more', base, ['Paste']],
  // Item L9r13: Preferences > Note input's "Apply accidentals, augmentation dots, and articulations" "To previous note
  // entered" (leve_note_input_prefs without the flag 1; the prototype with
  // --ini=score/addAccidentalDotsArticulationsToNextNoteEntered=false)
  ['accidentals-previous', base, ['Enter note', 'Toggle accidental', 'Toggle augmentation dots', 'Toggle articulation'], NOTE_INPUT_FLAGS - 1],
]) {
  if (wanted.length) break;
  console.log(`the other actions on notes, ${stepsFile}.json (item L9r3)`);
  const steps = JSON.parse(readFileSync(join(fixtures, `${stepsFile}.json`), 'utf8'));
  call('leve_note_input_prefs', 'number', ['number', 'number'], [prefs ?? NOTE_INPUT_FLAGS, 500]);
  leve.open(baseFile);
  const opened = saved();
  const session = makeSession();
  const SELECT = { right: 'notation-move-right', 'shift+right': 'select-next-chord', 'shift+left': 'select-prev-chord', 'ctrl+home': 'first-element', 'ctrl+right': 'notation-move-right-quickly' };
  const select = (code) => {
    if (!session.select(code)) fail(`${code} did nothing`);
  };
  const titles = new Set();
  for (const step of steps) {
    for (const key of step.keys.split(' ')) {
      if (key.startsWith('bar:')) {
        session.action('action://notation/cancel');
        session.action('action://notation/cancel');
        select(SELECT['ctrl+home']);
        for (let k = 1; k < Number(key.slice(4)); k += 1) select(SELECT['ctrl+right']);
        continue;
      }
      if (SELECT[key]) {
        select(SELECT[key]);
        continue;
      }
      const reply = session.action(codeOf(key));
      if (!reply.done) fail(`${step.name}: ${key} was not enabled`);
      if (reply.edited) titles.add(json(call('leve_parts', 'number', [], [])).undo);
    }
    console.log(`  ${step.name}  [${step.keys}]`);
  }
  const direct = saved();
  const prototype = mainMscx(unzipSync(readFileSync(join(fixtures, `${stepsFile}.prototype.mscz`))));
  if (sameMscx(stepsFile, prototype, mainMscx(direct))) console.log(`  the .mscx as the prototype's (${prototype.split('\n').length} lines, the <eid>s apart)`);
  if (wantTitles.some((title) => !titles.has(title))) fail(`the undo names: ${JSON.stringify([...titles])}`);
  else console.log(`  the undo names: ${[...titles].join(', ')}`);
  undoRedoReplay(session, baseFile, opened, direct);
  call('leve_note_input_prefs', 'number', ['number', 'number'], [NOTE_INPUT_FLAGS, 500]);
}
// Item L9r9: an image copied in another program and pasted (paste-image.json on base.mscz: on a note, a rest and each
// chord of a range; `image` is paste-image.png on the clipboard, as the page gives it: "image/png\n<base64>"), against
// the .mscx the prototype saved with the same keys and the same PNG on the system's clipboard. Qt saves the image again
// as PNG with its own encoder (QImageProvider::saveAsPng), so the picture's bytes and their MD4, which names it
// (<path>), differ: they are compared apart, the picture by its size in pixels
if (!wanted.length) {
  console.log('an image from another program pasted, paste-image.json (item L9r9)');
  const steps = JSON.parse(readFileSync(join(fixtures, 'paste-image.json'), 'utf8'));
  const png = readFileSync(join(fixtures, 'paste-image.png'));
  leve.open(base);
  const opened = saved();
  const session = makeSession();
  const SELECT = { 'shift+left': 'select-prev-chord', 'ctrl+home': 'first-element', 'ctrl+right': 'notation-move-right-quickly' };
  const select = (code) => {
    if (!session.select(code)) fail(`${code} did nothing`);
  };
  const titles = new Set();
  for (const step of steps) {
    for (const key of step.keys.split(' ')) {
      if (key.startsWith('bar:')) {
        session.action('action://notation/cancel');
        session.action('action://notation/cancel');
        select(SELECT['ctrl+home']);
        for (let k = 1; k < Number(key.slice(4)); k += 1) select(SELECT['ctrl+right']);
        continue;
      }
      if (key === 'image') {
        clipboard = `image/png\n${png.toString('base64')}`;
        continue;
      }
      if (SELECT[key]) {
        select(SELECT[key]);
        continue;
      }
      const reply = session.action(codeOf(key));
      if (!reply.done) fail(`${step.name}: ${key} was not enabled`);
      if (reply.edited) titles.add(json(call('leve_parts', 'number', [], [])).undo);
    }
    console.log(`  ${step.name}  [${step.keys}]`);
  }
  const direct = saved();
  const prototypeFiles = unzipSync(readFileSync(join(fixtures, 'paste-image.prototype.mscz')));
  const pictureOf = (files) => Object.keys(files).filter((name) => name.startsWith('Pictures/'));
  const [ourPicture] = pictureOf(direct);
  const [theirPicture] = pictureOf(prototypeFiles);
  const pathless = (mscx) => mscx.replace(/<path>[0-9a-f]{32}\.<\/path>/g, '<path/>');
  const images = (mainMscx(direct).match(/<Image>/g) ?? []).length;
  if (sameMscx('paste-image', pathless(mainMscx(prototypeFiles)), pathless(mainMscx(direct)))) {
    console.log(`  the .mscx as the prototype's (${mainMscx(direct).split('\n').length} lines, ${images} images; the <eid>s and the pictures' names apart)`);
  }
  const ihdr = (bytes) => (bytes ? `${Buffer.from(bytes).readUInt32BE(16)}x${Buffer.from(bytes).readUInt32BE(20)}` : 'none');
  const md4Name = `${ourPicture?.slice(9)}`;
  if (pictureOf(direct).length !== 1 || pictureOf(prototypeFiles).length !== 1) fail(`the pictures: ${pictureOf(direct)} and ${pictureOf(prototypeFiles)}`);
  else if (Buffer.compare(Buffer.from(direct[ourPicture]), png) !== 0) fail('the picture saved is not the PNG pasted');
  else if (ihdr(direct[ourPicture]) !== ihdr(prototypeFiles[theirPicture])) fail(`the picture's size: ${ihdr(direct[ourPicture])}, the prototype's ${ihdr(prototypeFiles[theirPicture])}`);
  else if (!mainMscx(direct).includes(`<path>${md4Name}</path>`) || !md4Name.endsWith('.')) fail(`the images' <path> is not the picture's name ${md4Name}`);
  else console.log(`  the picture: the PNG pasted, ${ihdr(direct[ourPicture])} as the prototype's, named by its MD4 and "." (${md4Name})`);
  if (!titles.has('Paste') || titles.size !== 2) fail(`the undo names: ${JSON.stringify([...titles])}`);
  else console.log(`  the undo names: ${[...titles].join(', ')}`);
  // Undone, the .mscx is the file opened's, but the picture stays in the .mscz (and in container.xml), as on the desktop:
  // an image taken out keeps its parent, and ImageStoreItem::isUsed asks only that (MscSaver writes every picture used)
  undoRedoReplay(session, base, opened, direct, /^(Pictures\/|META-INF\/container\.xml$)/);
  // Something else from another program (a text, no image) pastes nothing, as Score::cmdPaste ("Unsupported MIME data")
  clipboard = 'text/plain\nsome text';
  session.action('action://notation/cancel');
  select(SELECT['ctrl+home']);
  select(SELECT['ctrl+right']);
  const before = saved();
  const textPaste = session.action('action://notation/paste');
  if (textPaste.edited || differing(saved(), before).length) fail('a text pasted out of a text edit changed the score');
  else console.log('  a text from another program pastes nothing out of a text being edited');
  clipboard = '';
}
// Item L9r5: the tablature (tab-input.json on tab-base.mscz, an electric guitar's tablature) and the percussion
// (drum-input.json on drum-base.mscz, a drum set), against the .mscx the prototype saved with the same keys. A key is
// the action of its context, as the app's shortcuts (UiContextResolver::isShortcutContextAllowed): in note input on a
// tablature the digits and A to K are the frets, Up and Down the strings, Shift and a digit its durations and ";" its
// rest; a letter of the drumset is its drum (tryPercussionShortcut: "note-action", alone, with Shift or Ctrl+Shift)
const TAB_DURATIONS = { 7: '1', 6: '2', 5: '4', 4: '8', 3: '16', 2: '32', 1: '64', 0: '128' };
for (const [stepsFile, baseFile, wantTitles] of [
  ['tab-input', join(fixtures, 'tab-base.mscz'), ['Enter note at fret 3', 'Enter note at fret 2', 'Enter rest', 'Change pitch']],
  ['drum-input', join(fixtures, 'drum-base.mscz'), ['Enter note', 'Add note to chord', 'Insert note', 'Change pitch', 'Pad note']],
]) {
  if (wanted.length) break;
  console.log(`the tablature and the percussion, ${stepsFile}.json (item L9r5)`);
  const steps = JSON.parse(readFileSync(join(fixtures, `${stepsFile}.json`), 'utf8'));
  leve.open(baseFile);
  const opened = saved();
  const session = makeSession();
  const SELECT = { right: 'notation-move-right', left: 'notation-move-left', 'ctrl+home': 'first-element', 'ctrl+right': 'notation-move-right-quickly' };
  const select = (code) => {
    if (!session.select(code)) fail(`${code} did nothing`);
  };
  const titles = new Set();
  let state = json(call('leve_selection', 'number', [], []));
  for (const step of steps) {
    for (const key of step.keys.split(' ')) {
      if (key.startsWith('bar:')) {
        session.action('action://notation/cancel');
        session.action('action://notation/cancel');
        select(SELECT['ctrl+home']);
        for (let k = 1; k < Number(key.slice(4)); k += 1) select(SELECT['ctrl+right']);
        state = json(call('leve_selection', 'number', [], []));
        continue;
      }
      const bar = state.bar ?? {};
      const onTab = !!state.input && !!bar.tab;
      const drumKey = /^(ctrl\+shift\+|shift\+)?([a-z])$/.exec(key);
      const drum = drumKey && bar.drums?.[drumKey[2].toUpperCase()];
      let code;
      let args = '';
      if (drum !== undefined && drum !== null) {
        code = 'note-action';
        args = `${drum} ${drumKey[1] === 'shift+' ? 1 : drumKey[1] ? 2 : 0}`;
      } else if (onTab && /^\d$/.test(key)) code = `fret-${key}`;
      else if (onTab && /^[a-k]$/.test(key)) code = `fret-${'abcdefghjk'.indexOf(key)}`;
      else if (onTab && /^shift\+\d$/.test(key)) code = `pad-note-${TAB_DURATIONS[key.slice(-1)]}-TAB`;
      else if (onTab && key === ';') code = 'rest-TAB';
      else if (onTab && (key === 'up' || key === 'down')) code = key === 'up' ? 'string-above' : 'string-below';
      else if (key === 'left' && state.input) code = 'notation-move-left';
      else if (SELECT[key]) {
        select(SELECT[key]);
        state = json(call('leve_selection', 'number', [], []));
        continue;
      } else code = codeOf(key);
      const reply = session.action(code, '', args);
      if (!reply.done) fail(`${step.name}: ${key} (${code}) was not enabled`);
      if (reply.edited) titles.add(json(call('leve_parts', 'number', [], [])).undo);
      state = json(call('leve_selection', 'number', [], []));
    }
    console.log(`  ${step.name}  [${step.keys}]`);
  }
  const direct = saved();
  const prototype = mainMscx(unzipSync(readFileSync(join(fixtures, `${stepsFile}.prototype.mscz`))));
  if (sameMscx(stepsFile, prototype, mainMscx(direct))) console.log(`  the .mscx as the prototype's (${prototype.split('\n').length} lines, the <eid>s apart)`);
  if (wantTitles.some((title) => !titles.has(title))) fail(`the undo names: ${JSON.stringify([...titles])}`);
  else console.log(`  the undo names: ${[...titles].join(', ')}`);
  undoRedoReplay(session, baseFile, opened, direct);
}
// Item L9r6: the arrows on a lyric (Up and Down its verse, moveLyrics), a text and an articulation (nudge), text-
// arrows.json on text-base.mscz, against the .mscx the prototype saved with the same keys. Alt+Right and Alt+Left are
// next-element and prev-element; Left and Right (with Ctrl or not) are an action on a text selected, as the page sends
// them (the selection's "bar"."text"), else the selection's
if (!wanted.length) {
  const stepsFile = 'text-arrows';
  const baseFile = join(fixtures, 'text-base.mscz');
  console.log(`the arrows on lyrics, texts and articulations, ${stepsFile}.json (item L9r6)`);
  const steps = JSON.parse(readFileSync(join(fixtures, `${stepsFile}.json`), 'utf8'));
  leve.open(baseFile);
  const opened = saved();
  const session = makeSession();
  const SELECT = {
    'alt+right': 'next-element',
    'alt+left': 'prev-element',
    right: 'notation-move-right',
    left: 'notation-move-left',
    'ctrl+right': 'notation-move-right-quickly',
    'ctrl+left': 'notation-move-left-quickly',
  };
  const titles = new Set();
  let state = json(call('leve_selection', 'number', [], []));
  for (const step of steps) {
    for (const key of step.keys.split(' ')) {
      if (key.startsWith('bar:')) {
        session.action('action://notation/cancel');
        session.action('action://notation/cancel');
        session.select('first-element');
        for (let k = 1; k < Number(key.slice(4)); k += 1) session.select('notation-move-right-quickly');
        state = json(call('leve_selection', 'number', [], []));
        continue;
      }
      const sideways = /^(ctrl\+)?(left|right)$/.test(key);
      if (SELECT[key] && !(sideways && state.bar?.text)) {
        if (!session.select(SELECT[key])) fail(`${key} did nothing`);
        state = json(call('leve_selection', 'number', [], []));
        continue;
      }
      const code = SELECT[key] ?? codeOf(key);
      const reply = session.action(code);
      if (!reply.done) fail(`${step.name}: ${key} (${code}) was not enabled`);
      if (reply.edited) titles.add(json(call('leve_parts', 'number', [], [])).undo);
      state = json(call('leve_selection', 'number', [], []));
    }
    console.log(`  ${step.name}  [${step.keys}]`);
  }
  const direct = saved();
  const prototype = mainMscx(unzipSync(readFileSync(join(fixtures, `${stepsFile}.prototype.mscz`))));
  if (sameMscx(stepsFile, prototype, mainMscx(direct))) console.log(`  the .mscx as the prototype's (${prototype.split('\n').length} lines, the <eid>s apart)`);
  const wantTitles = ['Move lyrics', 'Nudge element', 'Change pitch'];
  if (wantTitles.some((title) => !titles.has(title))) fail(`the undo names: ${JSON.stringify([...titles])}`);
  else console.log(`  the undo names: ${[...titles].join(', ')}`);
  undoRedoReplay(session, baseFile, opened, direct);
}

// Item L9r12: the editing of a slur by its grips (startEditGrip after S on a note, startEditElement after selecting it,
// the keys while it is edited: editElement and handleKeyPress), slur-grips.json on base.mscz against the .mscx the
// prototype saved with the same keys. While the selection has grips the arrows (with Shift, Ctrl or not), Tab, Shift+Tab
// and Home are "edit-key", as the page sends them; otherwise as slurs.json's and text-arrows.json's
if (!wanted.length) {
  const stepsFile = 'slur-grips';
  console.log(`the grips of a slur, ${stepsFile}.json (item L9r12)`);
  const steps = JSON.parse(readFileSync(join(fixtures, `${stepsFile}.json`), 'utf8'));
  leve.open(base);
  const opened = saved();
  const session = makeSession();
  const SELECT = { right: 'notation-move-right', 'alt+right': 'next-element', 'alt+left': 'prev-element' };
  const titles = new Set();
  const selection = () => json(call('leve_selection', 'number', [], []));
  let state = selection();
  let grips = 0;
  for (const step of steps) {
    for (const key of step.keys.split(' ')) {
      if (key.startsWith('bar:')) {
        session.action('action://notation/cancel');
        session.action('action://notation/cancel');
        session.select('first-element');
        for (let k = 1; k < Number(key.slice(4)); k += 1) session.select('notation-move-right-quickly');
        state = selection();
        continue;
      }
      const edit = /^((?:ctrl\+)?(?:shift\+)?)(left|right|up|down)$/.exec(key);
      const editKey = edit
        ? `${edit[2]} ${(edit[1].includes('shift') ? 1 : 0) | (edit[1].includes('ctrl') ? 2 : 0)}`
        : key === 'tab' ? 'tab 0' : key === 'shift+tab' ? 'backtab 0' : key === 'home' ? 'home 0' : '';
      if (state.grips && editKey) {
        const reply = session.action('edit-key', '', editKey);
        if (!reply.done) fail(`${step.name}: ${key} (edit-key) was not enabled`);
        if (reply.edited) titles.add(json(call('leve_parts', 'number', [], [])).undo);
        state = reply.selection;
        grips += 1;
        continue;
      }
      if (SELECT[key]) {
        if (!session.select(SELECT[key])) fail(`${key} did nothing`);
        state = selection();
        continue;
      }
      const code = codeOf(key);
      const reply = session.action(code);
      if (!reply.done) fail(`${step.name}: ${key} (${code}) was not enabled`);
      if (code === 'add-slur' && !reply.selection.bar.checked.includes('note-input') && reply.selection.grips?.cur !== 1) {
        fail(`${step.name}: S on a note does not edit its end grip: ${JSON.stringify(reply.selection.grips)}`);
      }
      state = selection();
    }
    console.log(`  ${step.name}  [${step.keys}]`);
  }
  const direct = saved();
  const prototype = mainMscx(unzipSync(readFileSync(join(fixtures, `${stepsFile}.prototype.mscz`))));
  if (sameMscx(stepsFile, prototype, mainMscx(direct))) console.log(`  the .mscx as the prototype's (${prototype.split('\n').length} lines, the <eid>s apart)`);
  if (!titles.has('Keystroke edit')) fail(`the undo names: ${JSON.stringify([...titles])}`);
  else console.log(`  ${grips} keys on the grips; the undo names: ${[...titles].join(', ')}`);
  undoRedoReplay(session, base, opened, direct);

  // A press on a grip makes it the current one; a drag of the end grip moves it (one change, "Drag element(s)"); Esc
  // ends the editing and keeps the slur selected, a second Esc clears the selection
  // (a score of its own: the prototype's drag was on base.mscz as it is)
  leve.open(base);
  const drag = makeSession();
  drag.action('action://notation/cancel');
  drag.action('action://notation/cancel');
  drag.select('first-element');
  for (let k = 1; k < 12; k += 1) drag.select('notation-move-right-quickly');
  for (const code of ['note-input-by-note-name', 'pad-note-4', 'note-c', 'note-d', 'note-e', 'action://notation/cancel', 'notation-move-left', 'notation-move-left', 'add-slur']) drag.action(code);
  let g = selection().grips;
  if (!g || g.cur !== 1 || g.points.length !== 6 || !g.slur) fail(`the grips after S: ${JSON.stringify(g)}`);
  else {
    const before = saved();
    let reply = drag.action('edit-grip', '', `5 1.5 0 ${g.page} ${g.points[5][0]} ${g.points[5][1]}`);
    if (!reply.done || reply.edited || reply.selection.grips?.cur !== 5) fail(`a press on the middle grip: ${JSON.stringify(reply.selection.grips)}`);
    const [x, y] = g.points[1];
    reply = drag.action('edit-drag', '', `1 1.5 0 ${g.page} ${x} ${y} ${g.page} ${x + 36} ${y - 72} ${g.page} ${x + 72} ${y - 144}`);
    if (!reply.done || !reply.edited) fail('the drag of the end grip did not edit');
    const undo = json(call('leve_parts', 'number', [], [])).undo;
    g = reply.selection.grips;
    if (undo !== 'Drag element(s)' || !g || g.cur !== 1 || Math.abs(g.points[1][0] - x - 72) > 1 || Math.abs(g.points[1][1] - y + 144) > 1) {
      fail(`the drag of the end grip: ${undo}, ${JSON.stringify(g)}`);
    } else console.log(`  a grip pressed, the end grip dragged ("${undo}"), to where the pointer went`);
    if (saved() === before) fail('the drag did not change the score');
    // Item L9r19b: the prototype dragged the same grip with the mouse (slur-drag.json, 20 px right and 40 up at 100%:
    // a page unit is 1 / 3.6 of a pixel there) and saved slur-drag.prototype.mscz: the same .mscx
    const slurDrag = mainMscx(unzipSync(readFileSync(join(fixtures, 'slur-drag.prototype.mscz'))));
    if (sameMscx('the slur grip dragged', slurDrag, mainMscx(saved()))) console.log(`  the .mscx as the prototype's after the mouse drag (${slurDrag.split('\n').length} lines, the <eid>s apart)`);
    reply = drag.action('action://notation/cancel');
    if (reply.selection.grips || reply.selection.none) fail('Esc on a grip edited does not keep the slur selected without grips');
    reply = drag.action('action://notation/cancel');
    if (!reply.selection.none) fail('the second Esc does not clear the selection');
    else console.log('  Esc ends the editing, the slur still selected; a second Esc clears the selection');
  }
}

// Item L9r5: the tablature's actions are off out of a tablature (isTablatureStaff), the letters on it
// (noteInputActionAllowed), and a "note-action" with wrong args does nothing
if (!wanted.length) {
  leve.open(base);
  const session = makeSession();
  session.click(0);
  const off = json(call('leve_actions_enabled', 'number', ['string'], ['fret-0 fret-13 fret-14 string-above pad-note-4-TAB rest-TAB note-c']));
  if (off['fret-0'] || off['fret-13'] || off['fret-14'] || off['string-above'] || off['pad-note-4-TAB'] || !off['rest-TAB'] || !off['note-c']) {
    fail(`item L9r5 on a standard staff: ${JSON.stringify(off)}`);
  } else console.log('  on a standard staff: the frets, the strings and the tablature durations off, its rest and the letters on');
  leve.open(join(fixtures, 'tab-base.mscz'));
  makeSession().click(0);
  const on = json(call('leve_actions_enabled', 'number', ['string'], ['fret-0 fret-13 string-below pad-note-1024-TAB note-c chord-c insert-c']));
  if (!on['fret-0'] || !on['fret-13'] || !on['string-below'] || !on['pad-note-1024-TAB'] || on['note-c'] || on['chord-c'] || on['insert-c']) {
    fail(`item L9r5 on a tablature: ${JSON.stringify(on)}`);
  } else console.log('  on a tablature: the frets, the strings and its durations on, the letters off');
  leve.open(join(fixtures, 'drum-base.mscz'));
  const drums = makeSession();
  drums.click(0);
  const before = saved();
  const bad = ['', '38', '38 3', '200 0', 'x 0'].map((args) => drums.action('note-action', '', args));
  if (bad.some((reply) => reply.done || reply.edited) || differing(before, saved()).length) fail('item L9r5: a note-action with wrong args did something');
  else console.log('  a note-action with wrong args does nothing');
}

// Item L9r3: with nothing selected flip horizontally and the staff above and below are off (hasSelection)
if (!wanted.length) {
  leve.open(base);
  const off = json(call('leve_actions_enabled', 'number', ['string'], ['flip-horizontally move-up move-down lv chord-tie transpose-up mirror-note']));
  if (off['flip-horizontally'] || off['move-up'] || off['move-down'] || !off.lv || !off['chord-tie'] || !off['transpose-up'] || !off['mirror-note']) {
    fail(`item L9r3 with nothing selected: ${JSON.stringify(off)}`);
  } else console.log('  with nothing selected: flip horizontally and the staff above and below off, the others on');
  // Item L9r4: and swap off (hasSelection), the pastes on (isNotationPage); with nothing selected a paste does nothing and
  // says "No destination to paste" (Score::cmdPaste: MsError::NO_DEST)
  const swap = json(call('leve_actions_enabled', 'number', ['string'], ['notation-swap notation-paste-half notation-paste-double notation-paste-special']));
  if (swap['notation-swap'] || !swap['notation-paste-half'] || !swap['notation-paste-double'] || !swap['notation-paste-special']) {
    fail(`item L9r4 with nothing selected: ${JSON.stringify(swap)}`);
  } else console.log('  with nothing selected: swap off, the pastes on');
  const session = makeSession();
  const before = saved();
  const reply = session.action('notation-paste-half');
  if (reply.edited || differing(before, saved()).length) fail('item L9r4: a paste with nothing selected changed the score');
  else console.log(`  a paste with nothing selected changes nothing (errors: ${reply.errors.join(', ') || 'none'})`);
  // Item L9r4: after a swap the clipboard has the old selection (swapSelection: its MIME data, with the type of the
  // selection then), the same as a copy of it just before; and a paste of it puts the old notes back. (The prototype
  // can't show this: Qt for WebAssembly puts on the browser's clipboard only what a copy key gives, so its Ctrl+V after
  // a swap pastes the copy from before; paste-more.json does no paste after a swap.)
  const bar = (n) => {
    session.action('action://notation/cancel');
    session.action('action://notation/cancel');
    session.select('first-element');
    for (let k = 1; k < n; k += 1) session.select('notation-move-right-quickly');
  };
  const enter = (n, letters) => {
    bar(n);
    for (const code of ['note-input', 'pad-note-4', ...letters.map((l) => `note-${l}`), 'action://notation/cancel']) session.action(code);
    for (let k = 1; k < letters.length; k += 1) session.select('select-prev-chord');
  };
  const musicXmlNotes = (n) => JSON.stringify(bars(n, 1));
  enter(1, ['c', 'd', 'e', 'f']);
  const first = musicXmlNotes(1);
  session.action('action://notation/copy');
  const copied = clipboard;
  enter(3, ['g', 'a', 'b', 'c']);
  const third = musicXmlNotes(3);
  session.action('action://notation/copy');
  const old = clipboard;
  clipboard = copied;
  const swapped = session.action('notation-swap');
  const afterSwap = clipboard;
  bar(5);
  session.action('action://notation/paste');
  if (afterSwap !== old || !swapped.edited) fail('item L9r4: after a swap the clipboard is not the old selection');
  else if (musicXmlNotes(3) !== first || musicXmlNotes(5) !== third) fail(`item L9r4: swap and paste: ${musicXmlNotes(3)} / ${musicXmlNotes(5)}`);
  else console.log(`  after a swap the clipboard has the old selection (${old.slice(0, old.indexOf('\n'))}), and Ctrl+V pastes it`);
}

// Item L9g: the 14 scenarios of tools/engine-probe/keys/scenarios.json (saving, Undo and Redo, Esc, Delete, copy, cut
// and paste, Ctrl+A), each on base.mscz opened anew, as tools/engine-probe/keys/run-real.ps1 pressed them in the real
// app (and run-web.mjs in the prototype, the same in 14 of 14): the .mscx the real app saved (tests/fixtures/edit-keys/,
// the <eid>s and <linkedTo>s apart, as compare.mjs compares them); and each undone, redone and done again in the score
// opened anew, the paste with the clipboard it took
const editScenarios = JSON.parse(readFileSync(join(root, 'tools/engine-probe/keys/scenarios.json'), 'utf8'));
const editWanted = editScenarios.filter((s) => !wanted.length || wanted.includes(s.name));
if (editScenarios.length !== 14) throw new Error(`${editScenarios.length} scenarios in keys/scenarios.json, not 14`);
let editSame = 0;
if (editWanted.length) console.log('the 14 scenarios of tools/engine-probe/keys/scenarios.json on base.mscz (item L9g)');
for (const scenario of editWanted) {
  console.log(`  ${scenario.name}  [${scenario.keys}]`);
  leve.open(base);
  const opened = saved();
  const session = makeSession();
  clipboard = '';
  const SELECT = {
    'ctrl+home': 'first-element',
    right: 'notation-move-right',
    'ctrl+right': 'notation-move-right-quickly',
    'shift+left': 'select-prev-chord',
    'ctrl+a': 'notation-select-all',
  };
  for (const key of scenario.keys.split(' ').filter(Boolean)) {
    if (SELECT[key]) {
      if (!session.select(SELECT[key])) fail(`${key} did nothing`);
      continue;
    }
    const code = codeOf(key);
    const enabled = json(call('leve_actions_enabled', 'number', ['string'], [code]))[code];
    const reply = session.action(code);
    // (Delete with nothing selected and Undo with nothing to undo are off, as the page's keys then)
    if (reply.done !== enabled) fail(`${key}: done ${reply.done}, enabled ${enabled}`);
    if (!enabled && !(key === 'delete' && reply.selection.none) && key !== 'ctrl+z') fail(`${key} was not enabled`);
    if ((code === 'action://notation/copy' || code === 'action://notation/cut') && !reply.clipboard) fail(`${key} put nothing on the clipboard`);
    if ((code === 'action://notation/cut' || code === 'action://notation/paste') && !reply.edited) fail(`${key} did not edit`);
  }
  const direct = saved();
  const real = mainMscx(unzipSync(readFileSync(join(root, 'tests/fixtures/edit-keys', `${scenario.name}.mscz`))));
  if (sameMscx(scenario.name, real, mainMscx(direct))) {
    editSame += 1;
    console.log(`    the .mscx as the real app's (${real.split('\n').length} lines, the <eid>s apart)`);
  }
  // Undo to the file opened, Redo back to where the keys left it (some scenarios leave changes to redo), and the score
  // opened again with the changes kept done again (with the scenario's Undo and Redo, as the page keeps them)
  const keysOps = [...session.ops];
  const edits = keysOps.reduce((n, op) => n + (op[0] === 'undo' ? -1 : 1), 0);
  let undone = 0;
  while (session.action('action://notation/undo').done) undone += 1;
  const diffStart = differing(saved(), opened);
  for (let k = 0; k < edits; k += 1) if (!session.action('action://notation/redo').done) fail('Redo did nothing');
  const diffEnd = differing(saved(), direct);
  if (undone !== edits) fail(`${edits} changes on the stack, ${undone} undone`);
  if (diffStart.length) fail(`undone, ${diffStart.join(', ')} differ from the file opened`);
  if (diffEnd.length) fail(`redone, ${diffEnd.join(', ')} differ from the file the keys left`);
  leve.open(base);
  replay(keysOps);
  const diffAgain = differing(saved(), direct);
  if (diffAgain.length) fail(`done again, ${diffAgain.join(', ')} differ from the file the keys left`);
  if (!diffStart.length && !diffEnd.length && !diffAgain.length) {
    console.log(`    ${edits} changes undone: the file opened; redone and done again in the score opened anew (${keysOps.length}): the file the keys left`);
  }
}
if (editWanted.length) console.log(`  ${editSame} of ${editWanted.length} as the real app's`);

const loaded = Object.keys(engine.leveParts.loaded).sort();
console.log(`parts loaded: ${loaded.join(', ')}`);
if (!loaded.includes('edit') || loaded.includes('braille')) fail('the actions did not load the part "edit" alone (without "braille")');
noteTimes.sort((a, b) => a - b);
if (noteTimes.length) {
  console.log(`a letter (leve_action, with the layout): median ${noteTimes[noteTimes.length >> 1].toFixed(1)} ms, at most ${noteTimes.at(-1).toFixed(1)} ms (${noteTimes.length} notes)`);
}
console.log(failures ? `${failures} failures` : `all ${scenarios.length + tupletScenarios.length + editWanted.length} scenarios as the real app's`);
process.exit(failures ? 1 : 0);
