// Checks the note input by duration's preview and sound (item L9r8 of docs/LEVE.md), in Node, with the engine's
// functions, against the engine's own engraving and what it writes:
//  1. The preview (leve_action_preview: NotationInteraction::drawInputPreview, the input's notes at the cursor) after
//     each letter, arrow and accidental: there is one note, and once a duration enters it, the note written has the
//     preview's line (the same y, within 0.001) and, for a quarter, its notehead symbol; how far aside the preview is
//     drawn (it stands at the segment's x, as the desktop's) is told. The rest mode's preview is a rest.
//  2. The sound: each letter and arrow says "playInput" (and the others do not), and what it sends to the instrument's
//     off stream (leve_play_probe "input": PlaybackController::playNotes, the sound flushed) is one note, 500 ms long,
//     whose pitch is the pitch the next duration writes (read from the .mscx saved).
//  3. The real-time advance by the pedal ("realtime-advance") says "metronome": the input's tick before it advances, a
//     beat further at each advance, and the click (leve_play_probe "metronome <tick>": PlaybackModel::triggerMetronome)
//     goes to the metronome's off stream, flushed, at once (timestamp 0, as renderMetronome does), with the downbeat's
//     sound on the bar's first beat and the beat's on the others.
//  4. Item L9r13: Preferences > Note input's settings (leve_note_input_prefs): the playback duration, the chord, the
//     chord symbols and the score's dynamics heard or not; a note color changed says the score is drawn otherwise.
//   node tools/leve/check-input-preview.mjs [<score.mscz>]
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import { startEngine } from './engine.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const score = resolve(process.argv[2] ?? join(root, 'tests/fixtures/note-input/base.mscz'));

let failures = 0;
const fail = (message) => {
  failures += 1;
  console.log(`  FAIL ${message}`);
};

const leve = await startEngine({ quiet: true });
const { engine, call } = leve;
const text = (pointer) => {
  const value = pointer ? engine.UTF8ToString(pointer) : null;
  if (pointer) call('leve_free', null, ['number'], [pointer]);
  return value;
};
const action = (code) => {
  const reply = JSON.parse(text(call('leve_action', 'number', ['string', 'string', 'string', 'string'], [code, '', '', '-'])) ?? 'null');
  if (!reply) throw new Error(`no action ${code}`);
  return reply;
};
const preview = () => JSON.parse(text(call('leve_action_preview', 'number')) ?? 'null');
const probe = (step) => {
  const json = text(call('leve_play_probe', 'number', ['string'], [step]));
  if (json === null) throw new Error(`leve_play_probe("${step}") could not`);
  return JSON.parse(json);
};
/** The chords' pitches of the score's first staff, in order (each chord's <pitch>s, a rest as []) */
function writtenChords() {
  if (call('leve_save_mscz', 'number', ['string'], ['/work/l9r8.mscz']) !== 1) throw new Error('could not save');
  const entries = unzipSync(engine.FS.readFile('/work/l9r8.mscz'));
  const name = Object.keys(entries).find((entry) => entry.endsWith('.mscx') && !entry.includes('/'));
  const mscx = Buffer.from(entries[name]).toString('utf8');
  const staff = mscx.slice(mscx.indexOf('<Staff id="1">', mscx.indexOf('</Part>')));
  const chords = [];
  for (const m of staff.matchAll(/<(Chord|Rest)>([\s\S]*?)<\/\1>/g)) {
    chords.push(m[1] === 'Rest' ? [] : [...m[2].matchAll(/<pitch>(\d+)<\/pitch>/g)].map((p) => Number(p[1])));
  }
  return chords;
}
/** The off stream's last sending of each track, by "part:instrument" */
const offOf = () => new Map(probe('dump').tracks.map((t) => [`${t.part}:${t.instrument}`, t]));

leve.open(score);
probe('start');
text(call('leve_select_measure', 'number', ['number', 'number', 'number'], [0, 0, 4]));
const start = action('note-input-by-duration');
if (!start.selection.bar?.checked.includes('note-input-by-duration')) fail('the note input by duration did not start');
if (!preview()) fail('no preview at the start of the note input by duration');

// 1 and 2. Letters, arrows and accidentals choose the pitch; a quarter or an eighth enters it. Each entry: the keys
// that choose, then the duration.
const ENTRIES = [
  ['note-c', 'pad-note-4'],
  ['note-e', 'pitch-up', 'pad-note-4'],
  ['note-g', 'pitch-down-octave', 'pad-note-8'],
  ['note-a', 'pitch-up-octave', 'pitch-down', 'pad-note-8'],
  ['sharp', 'note-f', 'pad-note-4'],
  ['note-b', 'pitch-up-diatonic', 'pad-note-4'],
  ['flat', 'note-d', 'pitch-down', 'pad-note-4'],
  ['note-c', 'pad-note-2'],
];
const HEARD = /^(note-[a-g]|pitch-(up|down)(-octave|-diatonic)?)$/;
const QUARTER_HEAD = 'pad-note-4';
let heardCount = 0;
let asideMax = 0;
let previews = 0;
const expected = [];
for (const keys of ENTRIES) {
  let lastHeard = null;
  let lastPreview = null;
  for (const code of keys) {
    const before = offOf();
    const reply = action(code);
    const isDuration = code.startsWith('pad-note');
    if (!!reply.playInput !== HEARD.test(code)) fail(`${code}: playInput is ${!!reply.playInput}`);
    if (reply.playInput) {
      probe('input');
      const after = offOf();
      const sent = [...after.entries()].filter(([key, t]) => t.offSent > (before.get(key)?.offSent ?? 0));
      if (sent.length !== 1) fail(`${code}: ${sent.length} tracks heard`);
      else {
        const [, track] = sent[0];
        if (!track.offFlush) fail(`${code}: the sound was not flushed`);
        if (track.off.notes.length !== 1) fail(`${code}: ${track.off.notes.length} notes heard`);
        else {
          const [, nominalDuration, , , pitch] = track.off.notes[0];
          if (nominalDuration !== 500000) fail(`${code}: heard for ${nominalDuration} µs`);
          lastHeard = pitch;
          heardCount += 1;
        }
      }
    }
    if (!isDuration) {
      const p = preview();
      if (!p) fail(`${code}: no preview`);
      else if (p.notes.length !== 1) fail(`${code}: ${p.notes.length} preview notes`);
      else {
        lastPreview = p;
        previews += 1;
      }
    } else {
      // The note entered where the preview was: its line and, for a quarter, its notehead
      const heads = JSON.parse(text(call('leve_action_heads', 'number')));
      const [px, py] = lastPreview.notes[0].at;
      const onPage = heads.filter((h) => h.page === lastPreview.page && Math.abs(h.at[1] - py) < 1e-3);
      const near = onPage.sort((a, b) => Math.abs(a.at[0] - px) - Math.abs(b.at[0] - px))[0];
      if (!near) fail(`${keys.join(' ')}: no note written on the preview's line`);
      else {
        asideMax = Math.max(asideMax, Math.abs(near.at[0] - px));
        if (code === QUARTER_HEAD && near.sym !== lastPreview.notes[0].sym) fail(`${keys.join(' ')}: the preview's notehead is ${lastPreview.notes[0].sym}, the note's ${near.sym}`);
      }
      expected.push(lastHeard);
    }
  }
}
// The rest mode's preview: a rest of the input's duration, on no line of a note
action('pad-rest');
const restPreview = preview();
if (!restPreview || restPreview.notes.length !== 1) fail('no rest preview');
action('pad-rest');
const written = writtenChords().slice(0, ENTRIES.length);
for (let i = 0; i < ENTRIES.length; i += 1) {
  if (written[i]?.length !== 1 || written[i][0] !== expected[i]) fail(`${ENTRIES[i].join(' ')}: heard ${expected[i]}, written ${JSON.stringify(written[i])}`);
}
console.log(
  `${ENTRIES.length} notes entered: ${previews} previews, each one note; ${heardCount} pitches heard, each the one written; the preview ` +
    `at most ${asideMax.toFixed(2)} units aside from the note written; the rest mode's preview symbol ${restPreview?.notes[0]?.sym}`,
);

// 3. The real-time advance by the pedal
action('action://notation/cancel');
text(call('leve_select_measure', 'number', ['number', 'number', 'number'], [4, 0, 4]));
action('note-input-realtime-manual');
action('pad-note-4');
const ticks = [];
const clickPitches = [];
for (let i = 0; i < 4; i += 1) {
  const reply = action('realtime-advance');
  if (typeof reply.metronome !== 'number') {
    fail(`advance ${i + 1}: no metronome tick`);
    continue;
  }
  ticks.push(reply.metronome);
  const before = offOf();
  probe(`metronome ${reply.metronome}`);
  const after = offOf();
  const sent = [...after.entries()].filter(([key, t]) => t.offSent > (before.get(key)?.offSent ?? 0));
  if (sent.length !== 1) fail(`advance ${i + 1}: ${sent.length} tracks clicked`);
  else {
    const [key, track] = sent[0];
    const clicks = track.off.notes;
    if (!clicks.length) fail(`advance ${i + 1}: no click on ${key}`);
    else if (clicks[0][0] !== 0 || !track.offFlush) fail(`advance ${i + 1}: the click at ${clicks[0][0]} µs, flushed: ${track.offFlush}`);
    else clickPitches.push(clicks[0][4]);
    if (clicks.length && i === 0) console.log(`the click goes to the track ${key} (${clicks.length} event${clicks.length > 1 ? 's' : ''}, flushed: ${track.offFlush})`);
  }
}
for (let i = 1; i < ticks.length; i += 1) if (ticks[i] - ticks[i - 1] !== 480) fail(`the advances at ticks ${ticks.join(', ')}`);
if (ticks[0] % 1920 !== 0) fail(`the first advance is not on a downbeat: ${ticks[0]}`);
if (clickPitches.length === 4 && (clickPitches[0] === clickPitches[1] || new Set(clickPitches.slice(1)).size !== 1)) fail(`the clicks' pitches ${clickPitches.join(', ')}`);
if (ticks.length) console.log(`4 advances, the metronome at ticks ${ticks.join(', ')}; the clicks' pitches ${clickPitches.join(', ')}`);
if (action('note-input-by-note-name').metronome !== undefined) fail('a method said metronome');
const byName = action('note-c');
if (byName.playInput) fail('by note name, a letter said playInput');
if (preview()) fail('a preview by note name');

// 4. Item L9r13: Preferences > Note input's settings (leve_note_input_prefs). The note heard for the "Playback
// duration"; a chord heard only with "Play chord when editing", a chord symbol only with "Play chord symbols and
// Nashville numbers", and the score's dynamics with "Play preview notes with score dynamics" (PlaybackController::
// playElements, the probe's "element <kind>" as a selected element is heard).
const ALL_ON = 255;
const prefs = (flags, duration = 500) => call('leve_note_input_prefs', 'number', ['number', 'number'], [flags, duration]);
/** What `step` sent to an off stream: the tracks that got a sending, with their last one */
const heardBy = (step) => {
  const before = offOf();
  const reply = probe(step);
  const after = offOf();
  return { reply, sent: [...after.entries()].filter(([key, t]) => t.offSent > (before.get(key)?.offSent ?? 0)).map(([, t]) => t) };
};
prefs(ALL_ON, 1200);
action('action://notation/cancel');
text(call('leve_select_measure', 'number', ['number', 'number', 'number'], [8, 0, 4]));
action('note-input-by-duration');
action('note-e');
const longer = heardBy('input').sent[0]?.off.notes[0];
if (longer?.[1] !== 1200000) fail(`with a playback duration of 1200 ms the note was heard for ${longer?.[1]} µs`);
else console.log('the playback duration: the note heard for 1 200 000 µs with 1200 ms');
prefs(ALL_ON);
action('action://notation/cancel');
for (const [kind, flag, what] of [['chord', 32, 'Play chord when editing'], ['note', 32, 'a note with "Play chord when editing" off']]) {
  prefs(ALL_ON - flag);
  const off = heardBy(`element ${kind}`).sent.length;
  prefs(ALL_ON);
  const on = heardBy(`element ${kind}`).sent.length;
  const wantOff = kind === 'chord' ? 0 : 1;
  if (off !== wantOff || on !== 1) fail(`${what}: ${on} sendings on, ${off} off`);
  else console.log(`${what}: heard ${on ? 'on' : 'not on'}, ${off ? 'heard' : 'not heard'} off`);
}
// The score's dynamics: text-base.mscz's bar 5 starts with an f (generate-text-base.mjs)
leve.open(join(root, 'tests/fixtures/note-input/text-base.mscz'));
probe('start');
text(call('leve_select_measure', 'number', ['number', 'number', 'number'], [4, 0, 4]));
const levels = {};
for (const [flags, name] of [[ALL_ON, 'on'], [ALL_ON - 128, 'off']]) {
  prefs(flags);
  const before = offOf();
  probe('element note');
  const sent = [...offOf().entries()].filter(([key, t]) => t.offSent > (before.get(key)?.offSent ?? 0))[0]?.[1];
  levels[name] = { dynamics: sent?.off.dynamics.length, level: sent?.off.notes[0]?.[5] };
}
prefs(ALL_ON);
if (!(levels.on.dynamics > 0) || levels.off.dynamics !== 0) fail(`with score dynamics: ${JSON.stringify(levels)}`);
else console.log(`with score dynamics: ${levels.on.dynamics} dynamic level sent with the note (level ${levels.on.level}), none without (level ${levels.off.level})`);
// A chord symbol (a Band-in-a-Box import's chords, as MusicXML)
leve.open(join(root, 'tests/fixtures/bb-import/chords.SGU.musicxml'));
probe('start');
const harmony = {};
for (const [flags, name] of [[ALL_ON, 'on'], [ALL_ON - 64, 'off']]) {
  prefs(flags);
  const { reply, sent } = heardBy('element harmony');
  harmony[name] = reply ? sent.length : null;
}
prefs(ALL_ON);
if (harmony.on !== 1 || harmony.off !== 0) fail(`a chord symbol heard: ${JSON.stringify(harmony)}`);
else console.log('a chord symbol: heard with "Play chord symbols and Nashville numbers", not without');
// The colors (MScore::warnPitchRange, warnGuitarBends): a change says the score is drawn otherwise, and no change does
// not. (The page draws the score as printed, isPrinting, so it shows no warning colors yet: item L9r15.)
const colorSays = [prefs(ALL_ON - 8), prefs(ALL_ON - 8), prefs(ALL_ON - 16 - 8), prefs(ALL_ON)];
if (JSON.stringify(colorSays) !== '[1,0,1,1]') fail(`leve_note_input_prefs said ${JSON.stringify(colorSays)} for the colors changed`);
else console.log('the note colors: a change says the score is drawn otherwise, no change does not');

console.log(failures ? `${failures} failures` : 'all as expected');
process.exit(failures ? 1 : 0);
