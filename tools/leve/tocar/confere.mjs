// "Play and write" (item L71) in the engine: every piece of pecas.mjs, its measures written one by one as the app does
// (leve/src/live/liveFigures.ts and liveWrite.ts), then all of it put together in one step. What is read back from the
// score has to be the piece: the same notes, starts and lengths, in measures that add up; one Undo has to give the file as
// it was, and one Redo what was written.
//   node tools/leve/tocar/confere.mjs [piece]
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { strFromU8, unzipSync } from 'fflate';
import { startEngine } from '../engine.mjs';
import { AJUSTE, notesOf, PROVA } from './pecas.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const work = mkdtempSync(join(tmpdir(), 'tocar-'));
const module = async (file) => {
  const outfile = join(work, `${file.replace(/\W/g, '-')}.mjs`);
  await build({ entryPoints: [join(root, 'leve/src', file)], bundle: true, format: 'esm', outfile, logLevel: 'error', minify: true });
  return import(pathToFileURL(outfile).href);
};
const { runPlugin } = await module('pluginRuntime.ts');
const { figures, readBeat } = await module('live/liveFigures.ts');
const { AHEAD, PAGE, placeOf, readBars, SOUNDS, transposeOf, WHERE, WRITE_LIVE } = await module('live/liveWrite.ts');
const { LOOK, readLook } = await module('ink/inkWrite.ts');

let failures = 0;
const check = (name, ok, more = '') => {
  if (!ok) failures += 1;
  console.log(`${ok ? '  ok  ' : '  FAIL'} ${name}${ok || !more ? '' : `: ${more}`}`);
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
  act('plugin-run', JSON.stringify({ source: '', func: '__leveLive', accept: source, ids: { out: { value: null } } }));
  return ids.out?.value;
};
const undo = () => call('leve_undo', 'number', ['number'], [1]);
const redo = () => call('leve_undo', 'number', ['number'], [0]);
const mscx = () => {
  if (call('leve_save_mscz', 'number', ['string'], ['/work/check.mscz']) !== 1) throw new Error('could not save');
  const files = unzipSync(engine.FS.readFile('/work/check.mscz'));
  return strFromU8(files[Object.keys(files).find((f) => f.endsWith('.mscx') && !f.includes('/'))]).replace(/\s*<eid>[^<]*<\/eid>/g, '');
};
const score = ({ measures = 2, fifths = 0, meter = [4, 4], staves = 2, transpose = '', filled = false }) => {
  const long = (32 * meter[0]) / meter[1];
  const attributes = `<attributes><divisions>8</divisions><key><fifths>${fifths}</fifths></key><time><beats>${meter[0]}</beats><beat-type>${meter[1]}</beat-type></time>${staves > 1 ? '<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>' : '<clef><sign>G</sign><line>2</line></clef>'}${transpose}</attributes>`;
  // (what there already is: triplets and a long note)
  const old = (s) => (filled && meter[1] === 4 ? Array.from({ length: 3 }, (_, i) => `<note><pitch><step>B</step><octave>${s ? 2 : 4}</octave></pitch><duration>${i === 2 ? 6 : 5}</duration><voice>${s * 4 + 1}</voice><type>quarter</type><time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification><staff>${s + 1}</staff>${i === 0 ? '<notations><tuplet type="start"/></notations>' : i === 2 ? '<notations><tuplet type="stop"/></notations>' : ''}</note>`).join('') + `<note><rest/><duration>${long - 16}</duration><voice>${s * 4 + 1}</voice><type>${long - 16 === 16 ? 'half' : 'quarter'}</type><staff>${s + 1}</staff></note>` : `<note><rest measure="yes"/><duration>${long}</duration><voice>${s * 4 + 1}</voice><staff>${s + 1}</staff></note>`);
  return `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${Array.from({ length: measures }, (_, i) => `<measure number="${i + 1}">${i ? '' : attributes}${Array.from({ length: staves }, (_, s) => `${s ? `<backup><duration>${long}</duration></backup>` : ''}${old(s)}`).join('')}</measure>`).join('')}</part></score-partwise>`;
};
let count = 0;
const open = (given) => {
  const file = join(work, `score-${(count += 1)}.musicxml`);
  writeFileSync(file, score(given));
  leve.open(file);
};
/** The notes of the score, those tied joined, and whether each measure adds up */
const readBack = () => {
  const notes = [];
  let bad = 0;
  const cells = readLook(ask(LOOK(0, -1e6, 1e9, Array.from({ length: 99 }, (_, i) => i))));
  for (const cell of cells) {
    let at = cell.tick;
    for (const e of cell.els.filter((o) => o.voice === 0)) {
      if (Math.abs(e.tick - at) > 1) bad += 1;
      at = e.tick + e.ticks;
      for (const n of e.rest ? [] : e.notes) {
        const before = n.tied && notes.findLast((o) => o.pitch === n.pitch && o.staff === cell.staff && Math.abs(o.at + o.ticks - e.tick) < 1 && o.tied);
        if (before) before.ticks += e.ticks;
        else notes.push({ staff: cell.staff, pitch: n.pitch, at: e.tick, ticks: e.ticks, tied: n.tied });
      }
    }
    if (Math.abs(at - cell.tick - cell.ticks) > 1) bad += 1;
  }
  return { bad, notes, said: cells.map((c) => c.els.map((e) => `${e.rest ? 'r' : e.notes.map((n) => n.pitch).join('+')}/${e.base}${'.'.repeat(e.dots)}${e.tuplet ? 't' : ''}`).join(' ')) };
};
/** A measure's sounds from a piece's notes */
const sounds = ({ notes, bar, beat }, m, staff) => {
  const from = m * bar;
  const mine = notes.filter((n) => n.staff === staff && n.at < from + bar && n.at + n.ticks > from);
  const starts = [...new Set(mine.map((n) => Math.max(n.at, from)))].sort((a, b) => a - b);
  const list = starts.map((at) => {
    const here = mine.filter((n) => Math.max(n.at, from) === at);
    return { at: at - from, ticks: Math.min(from + bar, here[0].at + here[0].ticks) - at, pitches: here.map((n) => n.pitch), from: here.filter((n) => n.at < from).map((n) => n.pitch) };
  });
  const thirds = [...new Set(list.flatMap((s) => (s.at % 60 || (s.at + s.ticks) % 60 ? [Math.floor(s.at / beat)] : [])))];
  return { list, thirds };
};

for (const filled of [false, true]) {
  for (const piece of [...AJUSTE, ...PROVA].filter((p) => !process.argv[2] || p.name === process.argv[2])) {
    const played = notesOf(piece);
    open({ meter: piece.meter, filled, fifths: 1 });
    const before = mscx();
    const meter = { ticks: played.bar, num: piece.meter[0], den: piece.meter[1] };
    const all = [];
    const last = [null, null];
    let failed = '';
    for (let m = 0; m < played.measures; m += 1) {
      const ops = piece.staves.flatMap((_, staff) => {
        const { list, thirds } = sounds(played, m, staff);
        const made = figures(staff, m * played.bar, list, thirds, meter, played.bar, last[staff]);
        last[staff] = made.last;
        return made.ops;
      });
      all.push(...ops);
      const answer = ask(WRITE_LIVE(ops, (m + 1) * played.bar));
      if (answer?.failed) failed ||= `measure ${m + 1}: ${answer.failed}`;
    }
    const same = () => {
      const got = readBack();
      const key = (n) => `${n.staff} ${n.at} ${n.pitch} ${n.ticks}`;
      const want = new Set(played.notes.map(key));
      // (a staff nobody played keeps what it had)
      const wrong = got.notes.filter((n) => n.staff < piece.staves.length && !want.has(key(n)));
      const missing = played.notes.length - (got.notes.filter((n) => n.staff < piece.staves.length).length - wrong.length);
      return failed || (got.bad ? `${got.bad} measures do not add up; ` : '') + (wrong.length || missing > 0 ? `${wrong.length} wrong, ${missing} missing, as ${JSON.stringify(wrong.slice(0, 3))} in ${got.said.slice(0, 4).join(' | ')}` : '');
    };
    const name = `${piece.name}${filled ? ' over music' : ''}`;
    const one = same();
    check(`${name}: written measure by measure`, !one, one);
    call('leve_undo_to', 'number', ['number'], [0]);
    const answer = ask(WRITE_LIVE(all, played.measures * played.bar));
    const together = answer?.failed ?? same();
    check(`${name}: put together`, !together, together);
    const written = mscx();
    undo();
    // (a barline with nothing of its own is the one the engine draws anyway: the Undo of a measure added leaves it out)
    const lines = (file) => file.replace(/\s*<BarLine>\s*<\/BarLine>/g, '').split('\n');
    const [was, now] = [lines(before), lines(mscx())];
    const odd = now.findIndex((l, i) => l !== was[i]);
    check(`${name}: one Undo gives the file as it was`, odd < 0 && was.length === now.length, `line ${odd}: ${now.slice(odd - 2, odd + 5).join('')}, not ${was.slice(odd - 2, odd + 5).join('')}`);
    redo();
    check(`${name}: one Redo gives what was written`, mscx() === written);
    if (process.argv[2]) console.log(readBack().said.join('\n'));
  }
}

// Where a key goes, before the engine writes it: the line of the note the engine puts there
for (const [name, transpose, fifths] of [['no transposition', '', 0], ['B flat part', '<transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose>', 2], ['four flats', '', -4], ['horn in F', '<transpose><diatonic>-4</diatonic><chromatic>-7</chromatic></transpose>', 1]]) {
  open({ staves: 1, fifths, transpose, measures: 3 });
  const was = mscx();
  const [bar] = readBars(ask(AHEAD(0, 1, null)));
  const semis = transposeOf(ask(SOUNDS([0], 0))[0], bar.staves[0].clef);
  check(`${name}: the look changes nothing`, mscx() === was);
  const wrong = [];
  for (let key = 55; key < 85; key += 1) {
    ask(WRITE_LIVE([{ k: 'put', staff: 0, at: 0, num: 1, den: 4, pitches: [key + semis] }], 0));
    const n = readLook(ask(LOOK(0, -1e6, 1e9)))[0].els[0].notes[0];
    const { line } = placeOf(key, bar.staves[0].key, bar.staves[0].clef);
    if (line !== n.line) wrong.push(`${key}: ${line}, the engine ${n.line}`);
    undo();
  }
  check(`${name}: each key's line (${semis} semitones)`, !wrong.length, wrong.slice(0, 4).join('; '));
}
open({ measures: 5 });
const page = readBars(ask(PAGE(0)));
check('the measures of the page', page.length === 5 && page[4].last && !page[0].last && page[1].staves.length === 2 && page[0].start > page[0].x0 && page[0].tempo === 120 && page[2].number === 3, JSON.stringify(page).slice(0, 600));
check('nothing selected: nowhere', ask(WHERE) === null);

rmSync(work, { recursive: true, force: true });
console.log(failures ? `${failures} failed` : 'all right');
process.exit(failures ? 1 : 0);
