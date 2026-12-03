// Checks the actions that write the score (item L9a of docs/LEVE.md) against the real app MuseScore Studio 4.7.6:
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
// stays in note input (item L7f); and the actions load the engine's part "edit" and not the Braille panel's.
//   node tools/leve/check-note-input.mjs [<scenario name>…]
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import { JSDOM } from 'jsdom';
import { startEngine } from './engine.mjs';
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
const wanted = process.argv.slice(2);
const scenarios = allScenarios.filter((s) => L9A.includes(s.name) && (!wanted.length || wanted.includes(s.name)));
if (!wanted.length && scenarios.length !== 22) throw new Error(`${scenarios.length} scenarios, not 22`);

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

/** The page's side of an action: leve_action, and the change kept to be done again when it edited */
function makeSession() {
  const ops = [];
  const times = [];
  return {
    ops,
    times,
    action(code, view = '') {
      const start = performance.now();
      const reply = json(call('leve_action', 'number', ['string', 'string', 'string', 'string'], [code, '', view, '-']));
      times.push([code, performance.now() - start]);
      if (!reply) throw new Error(`leve_action does not know ${code}`);
      if (reply.edited) {
        if (code === 'action://notation/undo') ops.push(['undo']);
        else if (code === 'action://notation/redo') ops.push(['redo']);
        else if (typeof reply.saved !== 'string') fail(`${code} edited without "saved"`);
        else ops.push(['edit', reply.saved, code, '']);
      }
      if (reply.errors.length) console.log(`    (${code}: errors ${reply.errors.join(', ')})`);
      return reply;
    },
    click(measure, modifiers = 0) {
      return json(call('leve_select_measure', 'number', ['number', 'number', 'number'], [measure, 0, modifiers]));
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
for (const scenario of scenarios) {
  console.log(`${scenario.name}  [${scenario.keys}]`);
  leve.open(recorded);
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
    session.click(bar - 1);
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
    if (/^note-[a-g]$/.test(code)) {
      if (!reply.edited) fail(`${code} did not edit`);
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
  const want = golden[scenario.name];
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
    leve.open(recorded);
    replay(ops);
    const again = saved();
    const diffAgain = differing(again, direct);
    if (diffAgain.length) fail(`${label} done again, ${diffAgain.join(', ')} differ from the file the keys left`);
    else console.log(`  opened again with ${label} done again (${ops.length}): the same file${eidsDiffer(again, direct) ? ' (the <eid>s apart)' : ', byte for byte'}`);
  }
}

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

const loaded = Object.keys(engine.leveParts.loaded).sort();
console.log(`parts loaded: ${loaded.join(', ')}`);
if (!loaded.includes('edit') || loaded.includes('braille')) fail('the actions did not load the part "edit" alone (without "braille")');
noteTimes.sort((a, b) => a - b);
if (noteTimes.length) {
  console.log(`a letter (leve_action, with the layout): median ${noteTimes[noteTimes.length >> 1].toFixed(1)} ms, at most ${noteTimes.at(-1).toFixed(1)} ms (${noteTimes.length} notes)`);
}
console.log(failures ? `${failures} failures` : `all ${scenarios.length} scenarios as the real app's`);
process.exit(failures ? 1 : 0);
