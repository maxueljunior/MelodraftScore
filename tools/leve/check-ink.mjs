// The pen mode's writing (docs/CANETA.md), checked in the engine: what leve/src/ink/inkWrite.ts writes against what the
// engine's own "Enter note" (put-note, the app's click) puts in the same place.
//   1. Height: every line and space from three ledger lines over the staff to three under it, in five clefs and seven keys,
//      also after an accidental in the same measure, in a transposing part and in an octave clef: the pitch and the
//      spelling of the note drawn, of the note moved there and of the one clicked are the same.
//   2. Writing: chords, rests, dots, accidentals, ties (also over a barline), beams over printed notes, erasing; each is one
//      Undo, which gives the file as it was, byte for byte (but the ids the engine makes anew).
//   3. Copying a range over rests by the engine's copy and paste.
//   node tools/leve/check-ink.mjs [height|write]
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { strFromU8, unzipSync } from 'fflate';
import { startEngine } from './engine.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const work = mkdtempSync(join(tmpdir(), 'ink-'));
const module = async (file) => {
  const outfile = join(work, `${file.replace(/\W/g, '-')}.mjs`);
  await build({ entryPoints: [join(root, 'leve/src', file)], bundle: true, format: 'esm', outfile, logLevel: 'error', minify: true });
  return import(pathToFileURL(outfile).href);
};
const { runPlugin } = await module('pluginRuntime.ts');
const { LOOK, MOVE, SELECT_AT, SELECT_RANGE, WRITE, readLook } = await module('ink/inkWrite.ts');

let failures = 0;
const check = (name, ok, more = '') => {
  if (!ok) failures += 1;
  console.log(`${ok ? '  ok  ' : '  FAIL'} ${name}${ok || !more ? '' : `: ${more}`}`);
};

const finish = () => {
  rmSync(work, { recursive: true, force: true });
  console.log(failures ? `${failures} failed` : 'all right');
  process.exit(failures ? 1 : 0);
};

const leve = await startEngine({ quiet: true });
const { call, engine } = leve;
const text = (pointer) => {
  if (!pointer) return null;
  const value = engine.UTF8ToString(pointer);
  call('leve_free', null, ['number'], [pointer]);
  return value;
};
let ids = {};
engine.leveRunPlugin = (args) =>
  runPlugin(JSON.parse(args), (request) => text(call('leve_action_plugin', 'number', ['string'], [request])), { log() {}, warn: console.warn, error: (said, error) => console.error(said, String(error?.stack ?? error).slice(0, 300)) }, () => {}, (given) => (ids = given));
const act = (code, args = '') => JSON.parse(text(call('leve_action', 'number', ['string', 'string', 'string', 'string'], [code, args, '', '-'])));
const ask = (source) => {
  ids = {};
  act('plugin-run', JSON.stringify({ source: '', func: '__leveInk', accept: source, ids: { out: { value: null } } }));
  return ids.out?.value;
};
const undo = () => call('leve_undo', 'number', ['number'], [1]);
const mscx = () => {
  if (call('leve_save_mscz', 'number', ['string'], ['/work/check.mscz']) !== 1) throw new Error('could not save');
  const files = unzipSync(engine.FS.readFile('/work/check.mscz'));
  return strFromU8(files[Object.keys(files).find((f) => f.endsWith('.mscx') && !f.includes('/'))]).replace(/\s*<eid>[^<]*<\/eid>/g, '');
};
/** The first measures as they are saved, short enough to read */
const said = (n = 1, file = mscx()) =>
  [...file.matchAll(/<Measure[\s\S]*?<\/Measure>/g)].slice(0, n).map(([m]) =>
    [...m.matchAll(/<(Chord|Rest)>([\s\S]*?)<\/\1>/g)].map(([, kind, body]) => {
      const base = /<durationType>(\w+)</.exec(body)[1];
      const dots = '.'.repeat(Number(/<dots>(\d)</.exec(body)?.[1] ?? 0));
      if (kind === 'Rest') return `r-${base}${dots}`;
      const notes = [...body.matchAll(/<Note>([\s\S]*?)<\/Note>/g)].map(([, note]) => `${/<pitch>(\d+)</.exec(note)[1]}${{ Sharp: '#', Flat: 'b', Natural: 'n' }[/accidental(\w+)/.exec(note)?.[1]] ?? ''}${/<Tie>/.test(note) ? '~' : ''}${/<prev>/.test(note) ? "'" : ''}`);
      return `${notes.join('+')}-${base}${dots}${/<BeamMode>(\w+)</.exec(body)?.[1] ?? ''}`;
    }).join(' '),
  ).join(' | ');

const score = ({ measures = 3, sign = 'G', line = 2, octave = 0, fifths = 0, beats = 4, type = 4, transpose = '', staves = 1 } = {}) => {
  const attributes = (i) => (i ? '' : `<attributes><divisions>8</divisions><key><fifths>${fifths}</fifths></key><time><beats>${beats}</beats><beat-type>${type}</beat-type></time>${staves > 1 ? '<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>' : `<clef><sign>${sign}</sign><line>${line}</line>${octave ? `<clef-octave-change>${octave}</clef-octave-change>` : ''}</clef>`}${transpose}</attributes>`);
  const long = (32 * beats) / type;
  const rest = (s) => `${s ? `<backup><duration>${long}</duration></backup>` : ''}<note><rest measure="yes"/><duration>${long}</duration><voice>${s * 4 + 1}</voice><staff>${s + 1}</staff></note>`;
  return `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Music</part-name></score-part></part-list><part id="P1">${Array.from({ length: measures }, (_, i) => `<measure number="${i + 1}">${attributes(i)}${Array.from({ length: staves }, (_, s) => rest(s)).join('')}</measure>`).join('')}</part></score-partwise>`;
};
let files = 0;
const open = (given) => {
  const file = join(work, `score-${(files += 1)}.musicxml`);
  writeFileSync(file, score(given));
  leve.open(file);
  act('view-mode-continuous');
};
const look = () => readLook(ask(LOOK(0, -1e6, 1e9)));
const noteAt = (tick, staff = 0) => look().flatMap((c) => (c.staff === staff ? c.els : [])).find((e) => e.tick === tick && e.voice === 0 && !e.rest);
const quarter = (tick, line, sign, staff = 0) => ({ k: 'note', staff, tick, num: 1, den: 4, heads: [{ line, ...(sign ? { sign } : {}) }] });
/** The engine's own note where a click is */
const clicked = (cell, tick, line) => {
  const el = cell.els.find((e) => e.tick === tick);
  act('put-note', `${cell.page} ${el.x + el.w / 2} ${cell.y + (line * cell.sp) / 2} 0 0`);
  return noteAt(tick);
};

// 1. Height
const part = process.argv[2];
const CLEFS = [['treble', { sign: 'G', line: 2 }], ['bass', { sign: 'F', line: 4 }], ['alto', { sign: 'C', line: 3 }], ['tenor', { sign: 'C', line: 4 }], ['treble 8vb', { sign: 'G', line: 2, octave: -1 }], ['treble, B flat part', { sign: 'G', line: 2, transpose: '<transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose>' }], ['bass, an octave down', { sign: 'F', line: 4, transpose: '<transpose><diatonic>0</diatonic><chromatic>0</chromatic><octave-change>-1</octave-change></transpose>' }]];
const KEYS = [0, 1, 3, 6, -1, -4, -7];
let places = 0;
for (const [name, clef] of part === 'write' ? [] : CLEFS) {
  const wrong = [];
  for (const fifths of KEYS) {
    open({ ...clef, fifths });
    act('note-input-by-note-name');
    act('pad-note-4');
    const where = [null, 'sharp', 'flat'].flatMap((context) => Array.from({ length: context ? 5 : 21 }, (_, i) => ({ context, line: -6 + i * (context ? 5 : 1), tick: context ? 480 : 0 })));
    const say = (e) => e && [e.notes[0].line, e.notes[0].pitch, e.notes[0].tpc].join('/');
    for (const w of where) {
      if (w.context) ask(WRITE([quarter(0, w.line, w.context)]));
      w.clicked = say(clicked(look()[0], w.tick, w.line));
      undo();
      if (w.context) undo();
    }
    // (the pen writes and moves with the note input off, as the mode turns it off)
    act('action://notation/cancel');
    for (const { context, line, tick, clicked: by } of where) {
      if (context) ask(WRITE([quarter(0, line, context)]));
      const drawn = ask(WRITE([quarter(tick, line)]));
      const a = say(noteAt(tick));
      undo();
      ask(WRITE([quarter(tick, line + 3)]));
      const moved = ask(MOVE([{ staff: 0, tick, voice: 0, line: line + 3 }], -3));
      const b = say(noteAt(tick));
      undo();
      undo();
      if (context) undo();
      places += 1;
      if (!by || by !== a || by !== b) wrong.push(`key ${fifths} line ${line}${context ? ` after a ${context}` : ''}: clicked ${by}, drawn ${a} ${drawn?.failed ?? ''}, moved ${b} ${moved?.failed ?? ''}`);
    }
  }
  check(`height, ${name}: drawn, moved and clicked are the same note`, !wrong.length, `${wrong.length} wrong, as ${wrong.slice(0, 4).join('; ')}`);
}
console.log(`       ${places} places`);
if (part === 'height') finish();

// 2. Writing
open({ fifths: 2, measures: 3 });
const start = mscx();
const does = (name, ops, wanted, n = 1) => {
  const before = mscx();
  const answer = ask(WRITE(ops));
  const got = said(n);
  check(name, got === wanted, `${got}, not ${wanted}${answer?.failed ? ` (${answer.failed})` : ''}`);
  undo();
  check('   … one Undo gives the file as it was', mscx() === before);
};
const n = (tick, num, den, ...heads) => ({ k: 'note', staff: 0, tick, num, den, heads: heads.map((h) => (Array.isArray(h) ? { line: h[0], sign: h[1] } : { line: h })) });
does('two eighths', [n(0, 1, 8, 4), n(240, 1, 8, 5)], '71-eighth 69-eighth r-quarter r-half');
does('a chord with accidentals', [n(0, 1, 2, [2, 'natural'], 4, [6, 'sharp'])], '68#+71+74n-half r-half');
does('a dotted eighth, two thirty-seconds, a rest', [n(0, 3, 16, 4), n(360, 1, 32, 3), n(420, 1, 32, 2), { k: 'rest', staff: 0, tick: 480, num: 1, den: 4 }], '71-eighth. 73-32nd 74-32nd r-quarter r-half');
does('an accidental the key has already', [n(0, 1, 4, [0, 'sharp'])], '78#-quarter r-quarter r-half');
does('an accidental counts in its measure', [n(0, 1, 4, [4, 'flat']), n(480, 1, 4, 4), n(960, 1, 4, [4, 'natural']), n(1440, 1, 4, 4)], '70b-quarter 70-quarter 71n-quarter 71-quarter');
does('a tie over the barline', [n(960, 1, 2, 3), n(1920, 1, 4, 3), { k: 'tie', staff: 0, tick: 960, line: 3, to: 1920 }], "r-half 73~-half | 73'-quarter r-quarter r-half", 2);
does('a tie carries its accidental over the barline', [n(1440, 1, 4, [3, 'natural']), n(1920, 1, 4, 3), { k: 'tie', staff: 0, tick: 1440, line: 3, to: 1920 }], "r-half r-quarter 72n~-quarter | 72'-quarter r-quarter r-half", 2);
does('eighths beamed over the middle of the measure', [n(480, 1, 8, 4), n(720, 1, 8, 4), n(960, 1, 8, 4), n(1200, 1, 8, 4)].map((o) => ({ ...o, beam: 1 })), 'r-quarter 71-eighth 71-eighth 71-eighthmid 71-eighth r-quarter');
ask(WRITE([n(0, 1, 4, 4), n(480, 1, 4, 3), n(960, 1, 4, 2), n(1440, 1, 4, 1)]));
does('a head added to a chord', [{ k: 'add', staff: 0, tick: 480, voice: 0, heads: [{ line: 5 }] }], '71-quarter 69+73-quarter 74-quarter 76-quarter');
does('a beam over printed quarters', [{ k: 'beam', staff: 0, ticks: [0, 480], num: 1, den: 8, end: 960 }], '71-eighth 73-eighth r-quarter 74-quarter 76-quarter');
does('two beams over four printed quarters', [{ k: 'beam', staff: 0, ticks: [0, 480, 960, 1440], num: 1, den: 16, end: 1920 }], '71-16th 73-16th 74-16th 76-16th r-quarter r-half');
does('an accidental for a printed note', [{ k: 'sign', staff: 0, tick: 0, voice: 0, line: 4, sign: 'flat' }], '70b-quarter 73-quarter 74-quarter 76-quarter');
does('a printed note made shorter', [{ k: 'len', staff: 0, tick: 0, voice: 0, num: 1, den: 8 }], '71-eighth r-eighth 73-quarter 74-quarter 76-quarter');
does('a note taken out', [{ k: 'erase', staff: 0, tick: 480, voice: 0 }], '71-quarter r-quarter 74-quarter 76-quarter');
undo();
check('all undone, the file opened', mscx() === start);

// 3. Copying
ask(WRITE([n(0, 1, 16, 4), n(120, 1, 16, 3), n(240, 1, 16, 2), n(360, 1, 16, 1)]));
const before = mscx();
check('a range selected', ask(SELECT_RANGE(0, 0, 480)) === true);
const { clipboard } = act('action://notation/copy');
check('a rest selected', ask(SELECT_AT(0, 480)) === true);
act('action://notation/paste', clipboard);
check('the copy is over the rests', said() === '71-16th 73-16th 74-16th 76-16th 71-16th 73-16th 74-16th 76-16th r-half', said());
undo();
check('   … one Undo gives the file as it was', mscx() === before);

// 4. The measure drawn: its barline and its time signature
const lengths = () => [...mscx().matchAll(/<Measure([^>]*)>([\s\S]*?)<\/Measure>/g)].map(([, attr, body]) => `${/len="([^"]+)/.exec(attr)?.[1] ?? ''}${/<TimeSig>/.test(body) ? `=${/<sigN>(\d+)/.exec(body)[1]}/${/<sigD>(\d+)/.exec(body)[1]}` : ''}`).join(' | ');
for (const staves of [1, 2]) {
  const sized = (name, given, first, ops, wanted, lens, count = 9) => {
    open({ staves, ...given });
    if (first.length) ask(WRITE(first));
    const was = mscx();
    const answer = ask(WRITE(ops));
    const rests = staves > 1 ? '' : said(count);
    const got = `${rests} (${lengths()})`;
    const want = `${staves > 1 ? '' : wanted} (${staves > 1 ? lens.concat(' | ', lens.replace(/=\S+/g, (m) => m)) : lens})`;
    check(`${name}, ${staves} staves`, got === want && !answer?.failed, `${got}, not ${want}${answer?.failed ? ` (${answer.failed})` : ''}`);
    // (the page is as the engine lays it out: every measure is there to be written)
    check('   … each measure can be looked at', look().length === staves * (mscx().split('<Measure').length - 1) / staves, String(look().length));
    undo();
    // (a barline with nothing of its own is the one the engine draws anyway: its Undo of a measure added leaves it out)
    const [a, b] = [was, mscx()].map((file) => file.replace(/\s*<BarLine>\s*<\/BarLine>/g, '').split('\n'));
    const at = a.findIndex((l, i) => l !== b[i]);
    check('   … one Undo gives the file as it was', at < 0 && a.length === b.length, `line ${at}: ${b.slice(at, at + 4).join('')}, not ${a.slice(at, at + 4).join('')}`);
  };
  const q4 = [0, 1, 2, 3].map((i) => quarter(5760 + 480 * i, 3));
  const notes = (count, from = 0) => Array.from({ length: count }, (_v, i) => n(from + 480 * i, 1, 4, 4));
  const size = (tick, num, once = true) => ({ k: 'size', staff: 0, tick, ticks: 480 * num, meter: [num, 4], once });
  const next = (tick) => ({ k: 'next', staff: 0, tick });
  const q = (count, more = '') => `${Array(count).fill('71-quarter').join(' ')}${more}`;
  const m = 'r-measure';
  sized('a time signature drawn', { measures: 4 }, q4, [{ k: 'meter', staff: 0, tick: 0, meter: [3, 4] }], [m, m, m, m, '72-quarter 72-quarter 72-quarter', '72-quarter r-half'].join(' | '), '=3/4 |  |  |  |  | ');
  sized('a time signature further on', { measures: 4 }, q4, [{ k: 'meter', staff: 0, tick: 1920, meter: [6, 8] }], [m, m, m, 'r-half 72-quarter', '72-quarter 72-quarter 72-quarter'].join(' | '), '=4/4 | =6/8 |  |  | ');
  sized('a measure made shorter, alone', { measures: 4 }, q4, [...notes(3), size(0, 3), next(0)], [q(3), m, m, '72-quarter 72-quarter 72-quarter 72-quarter'].join(' | '), '3/4=4/4 |  |  | ');
  sized('a measure made longer, alone', { measures: 4 }, q4, [size(1920, 5), ...notes(5, 1920), next(1920)], [m, q(5), m, '72-quarter 72-quarter 72-quarter 72-quarter'].join(' | '), '=4/4 | 5/4 |  | ');
  sized('the last measure, shorter: one more after it', { measures: 2 }, [], [...notes(3, 1920), size(1920, 3), next(1920)], [m, q(3), m].join(' | '), '=4/4 | 3/4 | ');
  sized('the last measure, longer, with a time signature', { measures: 2 }, [], [size(1920, 5, false), ...notes(5, 1920), next(1920)], [m, q(5), m].join(' | '), '=4/4 | =5/4 | ');
  sized('shorter, with a time signature from it on', { measures: 3 }, [], [...notes(3), size(0, 3, false), next(0)], [q(3), m, m, m].join(' | '), '=3/4 |  |  | ');
}

finish();
