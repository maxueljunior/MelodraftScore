// Checks item L5r2 of docs/LEVE.md in the engine (Node): a MIDI keyboard's keys in the note input, the action
// "midi-input" and "midi-realtime-advance" of leveedit.cpp (NotationMidiInput::doProcessEvents and doRealtimeAdvance).
// This computer has no MIDI keyboard and no build of the prototype: the comparison is with the real app's files of item
// 2e4a (tests/fixtures/midi/notes and notesup: real-wizard.mscz, the Flute's first rest, N, 5, then C D E F typed, and
// C Up D E F), which the desktop's MIDI keys give too (the same Score::addMidiPitch as the letters' pitches, which
// keys/midi-check.mjs compared on the prototype), and with the desktop's code for the rest.
// - notes, notesup: N, 5 and the keys 72 74 76 78 (73 74 76 78; F is F♯ in the key signature), each pressed and released: the real app's .mscx;
// - start: a key with the rest selected and no N starts the note input and enters the note; with the setting off, not;
// - chord: two keys in one batch, and a key with Shift after one released, are one chord ("Add to chord" of the desktop:
//   activeMidiPitches, and Shift's chord);
// - duration: by duration a key is the input's note (nothing entered), and the duration then enters it; two keys held
//   one after the other are the input's chord;
// - realtime: the automatic real time: the key entered, the advance (with the key held, the note tied on), the key
//   released, and the advance without keys and without rests allowed not done (the clock stops);
// - each: Undo back to the file opened, Redo to the end, and the score opened again with the changes done again
//   (leve_action_replay, with the keys held kept in "saved") gives the same file.
//   node tools/leve/check-midi-input.mjs
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import { startEngine } from './engine.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const wizard = join(root, 'tests/fixtures/editor/real-wizard.mscz');
const realOf = (name) => unzipSync(readFileSync(join(root, 'tests/fixtures/midi', name, 'real-wizard.mscz')));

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

// midiInput.ts's flags
const WRITTEN = 1;
const START = 2;
const BY_DURATION = 4;
const SHIFT = 8;
const on = (pitch, velocity = 80) => (0x90 | (pitch << 8) | (velocity << 16)) >>> 0;
const off = (pitch) => (0x80 | (pitch << 8)) >>> 0;

function saved() {
  if (call('leve_save_mscz', 'number', ['string'], ['/work/check.mscz']) !== 1) throw new Error('could not save');
  return unzipSync(engine.FS.readFile('/work/check.mscz'));
}
const mscxOf = (entries) => Buffer.from(entries[Object.keys(entries).find((e) => e.endsWith('.mscx') && !e.includes('/'))]).toString('utf8');
const normal = (t) => t.replace(/<eid>[^<]*<\/eid>/g, '<eid/>').replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>');
function sameMscx(a, b, what) {
  const x = normal(mscxOf(a)).split(/\r?\n/);
  const y = normal(mscxOf(b)).split(/\r?\n/);
  const lines = [];
  for (let i = 0; i < Math.max(x.length, y.length); i += 1) if (x[i] !== y[i]) lines.push(`${i + 1}: ${x[i]?.trim()} | ${y[i]?.trim()}`);
  if (lines.length) fail(`${what}: ${lines.length} lines differ (${lines.slice(0, 4).join('; ')})`);
  return lines.length === 0 ? x.length : 0;
}
/** The Flute's notes (staff 1): pitch and whether tied on */
const notesOf = (entries) => {
  const staff = /<Staff id="1">[\s\S]*?<\/Staff>/.exec(mscxOf(entries))?.[0] ?? '';
  return [...staff.matchAll(/<Chord>([\s\S]*?)<\/Chord>/g)].map((m) => [...m[1].matchAll(/<pitch>(\d+)<\/pitch>/g)].map((p) => Number(p[1])));
};

function session() {
  const ops = [];
  return {
    ops,
    action(code, args = '') {
      const reply = json(call('leve_action', 'number', ['string', 'string', 'string', 'string'], [code, args, '', '-']));
      if (!reply) throw new Error(`leve_action does not know ${code}`);
      if (reply.edited) {
        if (code === 'action://notation/undo') ops.push(['undo']);
        else if (code === 'action://notation/redo') ops.push(['redo']);
        else if (typeof reply.saved !== 'string') fail(`${code} edited without "saved"`);
        else ops.push(['edit', reply.saved, code, args]);
      }
      return reply;
    },
    keys(flags, ...messages) {
      return this.action('midi-input', `${flags} ${messages.join(',')}`);
    },
    select(measure = 0) {
      return json(call('leve_select_measure', 'number', ['number', 'number', 'number'], [measure, 0, 0]));
    },
  };
}

/** Undo to the start, Redo to the end, and the changes done again on the score opened anew: the same files. */
function undoRedoReplay(s, opened, end, name) {
  let undone = 0;
  while (json(call('leve_action', 'number', ['string', 'string', 'string', 'string'], ['action://notation/undo', '', '', '-'])).edited) undone += 1;
  sameMscx(saved(), opened, `${name}: undone ${undone} times`);
  for (let i = 0; i < undone; i += 1) call('leve_action', 'number', ['string', 'string', 'string', 'string'], ['action://notation/redo', '', '', '-']);
  sameMscx(saved(), end, `${name}: redone`);
  leve.open(wizard);
  for (const op of s.ops) {
    if (call('leve_action_replay', 'number', ['string', 'string', 'string'], [op[1], op[2], op[3]]) !== 1) fail(`${name}: ${op[2]} done again did not edit`);
  }
  call('leve_note_input_end_all', null);
  sameMscx(saved(), end, `${name}: done again in the score opened anew`);
  return undone;
}

const results = {};

// notes and notesup: the real app's files
for (const [name, pitches] of [["notes", [72, 74, 76, 78]], ["notesup", [73, 74, 76, 78]]]) {
  leve.open(wizard);
  const opened = saved();
  const s = session();
  s.select(0);
  s.action('note-input-by-note-name');
  s.action('pad-note-4');
  for (const p of pitches) {
    const reply = s.keys(WRITTEN + START, on(p));
    if (!reply.done || !reply.edited) fail(`${name}: the key ${p} entered nothing`);
    s.keys(WRITTEN + START, off(p));
  }
  s.action('action://notation/cancel');
  const end = saved();
  const lines = sameMscx(end, realOf(name), `${name}: against the real app's file`);
  const undone = undoRedoReplay(s, opened, end, name);
  results[name] = `${lines} lines, ${undone} undone`;
}

// start: a key with the rest selected starts the note input; with the setting off, nothing
{
  leve.open(wizard);
  let s = session();
  s.select(0);
  const reply = s.keys(WRITTEN + START, on(72));
  s.keys(WRITTEN + START, off(72));
  if (!reply.selection.bar.checked.includes('note-input')) fail('start: the note input did not start');
  if (reply.announce !== 'Input by note name mode') fail(`start: it said "${reply.announce}"`);
  if (JSON.stringify(notesOf(saved())[0]) !== '[72]') fail(`start: the notes are ${JSON.stringify(notesOf(saved()))}`);
  // by the default method by duration: the key is the input's note
  leve.open(wizard);
  s = session();
  s.select(0);
  const byDuration = s.keys(WRITTEN + START + BY_DURATION, on(72));
  if (!byDuration.selection.bar.checked.includes('note-input-by-duration')) fail('start: not by duration with the default by duration');
  leve.open(wizard);
  s = session();
  s.select(0);
  const none = s.keys(WRITTEN, on(72));
  if (none.edited || none.selection.bar.checked.includes('note-input')) fail('start: with the setting off the note input started');
  results.start = 'ok';
}

// chord: two keys in a batch, and Shift
{
  leve.open(wizard);
  const opened = saved();
  const s = session();
  s.select(0);
  s.action('note-input-by-note-name');
  s.action('pad-note-4');
  s.keys(WRITTEN, on(72), on(76));
  s.keys(WRITTEN, off(72), off(76));
  s.keys(WRITTEN, on(74));
  s.keys(WRITTEN, off(74));
  s.keys(WRITTEN + SHIFT, on(77));
  s.keys(WRITTEN + SHIFT, off(77));
  // a key held while another is pressed: added to its chord
  s.keys(WRITTEN, on(60));
  s.keys(WRITTEN, on(64));
  s.keys(WRITTEN, off(60), off(64));
  s.action('action://notation/cancel');
  const end = saved();
  const chords = notesOf(end).slice(0, 3);
  if (JSON.stringify(chords) !== '[[72,76],[74,77],[60,64]]') fail(`chord: ${JSON.stringify(notesOf(end))}`);
  undoRedoReplay(s, opened, end, 'chord');
  results.chord = JSON.stringify(chords);
}

// duration: the key is the input's note, the duration enters it
{
  leve.open(wizard);
  const s = session();
  s.select(0);
  s.action('note-input-by-duration');
  const reply = s.keys(WRITTEN, on(74));
  if (reply.edited) fail('duration: the key entered a note by duration');
  if (!reply.playInput) fail('duration: the input notes are not to be heard');
  s.keys(WRITTEN, off(74));
  s.action('pad-note-4');
  // two keys pressed one after the other and held: the chord (m_holdingNotesInInputByDuration)
  s.keys(WRITTEN, on(72));
  s.keys(WRITTEN, on(76));
  s.keys(WRITTEN, off(72), off(76));
  s.action('pad-note-4');
  s.action('action://notation/cancel');
  const got = JSON.stringify(notesOf(saved()).slice(0, 2));
  if (got !== '[[74],[72,76]]') fail(`duration: ${got}`);
  results.duration = 'ok';
}

// realtime: the automatic real time, as midiInput.ts drives it
{
  leve.open(wizard);
  const opened = saved();
  const s = session();
  s.select(0);
  s.action('note-input-realtime-auto');
  s.action('pad-note-4');
  s.keys(WRITTEN, on(72));
  // the first key: doRealtimeAdvance at once (rests not allowed yet, a key held)
  let adv = s.action('midi-realtime-advance', '0 1');
  if (!adv.done || typeof adv.metronome !== 'number') fail('realtime: the first advance was not done, or no click');
  // the key still held after the delay: extended, tied on
  adv = s.action('midi-realtime-advance', '0 1');
  if (!adv.done) fail('realtime: the extension was not done');
  s.keys(WRITTEN, off(72));
  adv = s.action('midi-realtime-advance', '0 1');
  if (adv.done) fail('realtime: without keys and rests not allowed, the advance was done');
  s.action('action://notation/cancel');
  const end = saved();
  const mscx = mscxOf(end);
  const ties = (mscx.match(/<Tie\b|<Spanner type="Tie">/g) ?? []).length;
  if (!ties) fail('realtime: no tie for the key held');
  if (JSON.stringify(notesOf(end).slice(0, 2)) !== '[[72],[72]]') fail(`realtime: ${JSON.stringify(notesOf(end))}`);
  undoRedoReplay(s, opened, end, 'realtime');
  // out of the real time the advance is not done
  leve.open(wizard);
  const t = session();
  t.select(0);
  t.action('note-input-by-note-name');
  if (t.action('midi-realtime-advance', '1 1').done) fail('realtime: the advance was done by note name');
  results.realtime = `${notesOf(end).slice(0, 2).length} chords, ${ties} ties`;
}

console.log(JSON.stringify(results));
console.log(failures ? `${failures} failures` : 'the MIDI keys did what the desktop does');
process.exitCode = failures ? 1 : 0;
