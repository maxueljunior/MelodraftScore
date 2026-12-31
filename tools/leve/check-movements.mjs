// Item L78 of docs/LEVE.md: the measures counted by movement (leve/src/movements.ts), with the engine, on a score of three
// movements made for it (tests/movementsScore.mjs) with a part of its flute: the movements found; the numbers of the score and
// of the part, whole and by movement; that nothing else changes on the page, nor how long it plays; one Undo; the choice taken
// back; the score saved and opened again; and one whose section breaks were there before.
//   node tools/leve/check-movements.mjs [<score> ...]: what is found in other scores, and how long it takes
import { writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { strFromU8, unzipSync } from 'fflate';
import { movementsScore } from '../../tests/movementsScore.mjs';
import { startEngine } from './engine.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const module = async (file) => {
  const { outputFiles } = await build({ entryPoints: [join(root, 'leve/src', file)], bundle: true, format: 'esm', write: false, logLevel: 'error' });
  return import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);
};
const { runPlugin } = await module('pluginRuntime.ts');
const { countByMovement, lookAtMovements } = await module('movements.ts');
const { countMeasures } = await module('numberMeasures.ts');

let failures = 0;
const check = (name, got, wanted) => {
  const [a, b] = [JSON.stringify(got), JSON.stringify(wanted)];
  if (a !== b) failures += 1;
  console.log(`${a === b ? '  ok  ' : '  FAIL'} ${name}${a === b ? '' : `: ${a?.slice(0, 600)}\n         wanted ${b?.slice(0, 600)}`}`);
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
engine.leveRunPlugin = (args) => runPlugin(JSON.parse(args), (request) => text(call('leve_action_plugin', 'number', ['string'], [request])), { log() {}, warn: console.warn, error: console.error }, () => {}, (given) => (ids = given));
const act = (code, args = '') => JSON.parse(text(call('leve_action', 'number', ['string', 'string', 'string', 'string'], [code, args, '', '-'])));
const run = async (source) => {
  ids = {};
  act('plugin-run', JSON.stringify({ source: '', func: '__leveAsk', accept: source, ids: { out: { value: null } } }));
  return ids.out?.value ?? null;
};
const files = () => {
  if (call('leve_save_mscz', 'number', ['string'], ['/work/check.mscz']) !== 1) throw new Error('could not save');
  const all = unzipSync(engine.FS.readFile('/work/check.mscz'));
  return Object.fromEntries(Object.entries(all).filter(([name]) => name.endsWith('.mscx')).map(([name, bytes]) => [name.includes('/') ? 'part' : 'score', strFromU8(bytes).replace(/\s*<eid>[^<]*<\/eid>/g, '')]));
};
/** The count, as Measure::no has it: a "*" for one out of it */
const NUMBERS = `const list = []; for (let m = curScore.firstMeasure; m; m = m.nextMeasure) list.push(m.irregular ? m.no + '*' : String(m.no + 1)); out.value = list.join(' ');`;
const difference = (a, b) => {
  const [x, y] = [a.split('\n'), b.split('\n')];
  const i = x.findIndex((line, k) => line !== y[k]);
  return i < 0 ? null : [x.slice(i, i + 3), y.slice(i, i + 3)];
};
const breaksIn = (file) => (file.match(/<subtype>section<\/subtype>/g) ?? []).length;
/** What is drawn, but for the numbers of the measures: a painter's commands, each in its place */
const drawn = () => Array.from({ length: leve.pageCount() }, (_, i) => {
  const { item, states } = JSON.parse(leve.pageJson(i));
  return item.children.map(({ datas }) => datas.filter(({ texts, state }) => !(texts && states[state].font.italic)).map(({ state, ...data }) => JSON.stringify(data)));
});
/** What is on one of them and not on the other */
const changed = (a, b) => (a.length === b.length ? [] : [`${a.length} pages, then ${b.length}`]).concat(a.flatMap((page, i) => {
  const [was, is] = [page.flat(), b[i]?.flat() ?? []];
  const [old, now] = [new Set(was), new Set(is)];
  return [...was.filter((one) => !now.has(one)), ...is.filter((one) => !old.has(one))];
}));
const played = () => text(call('leve_play_dump', 'number'));
const exported = () => [...leve.musicXml().matchAll(/<part id="P1">[\s\S]*?<\/part>/g)].flatMap(([part]) => [...part.matchAll(/<measure number="(\w+)"( implicit="yes")?/g)].map(([, n, out]) => n + (out ? '*' : ''))).join(' ');
const range = (n) => Array.from({ length: n }, (_, i) => i + 1).join(' ');
const FIRST = '0* 1 2 3 4 5 6 6* 7 8 9 10';

if (process.argv.length > 2) {
  for (const file of process.argv.slice(2)) {
    leve.open(resolve(file));
    const from = performance.now();
    const found = await lookAtMovements(run);
    console.log(`${file}: ${found.starts.length + 1} movement(s), from ${JSON.stringify(found.starts.map((m) => m + 1))}, by movement ${found.each}, ${Math.round(performance.now() - from)} ms`);
    if (!found.starts.length || found.each) continue;
    const page = drawn();
    const sound = played();
    await countByMovement(run, true, {});
    console.log(`  by movement: ${changed(page, drawn()).length} other things changed on ${page.length} pages, played ${played() === sound ? 'the same' : 'in another way'}; ${await run(NUMBERS)}`);
  }
  process.exit(0);
}

const path = join(root, '.cache/l78/check.musicxml');
writeFileSync(path, countMeasures(movementsScore()));
leve.open(path);
call('leve_part_create', 'number', ['string'], ['Flute']);
call('leve_view', 'number', ['number'], [0]);
call('leve_view', 'number', ['number'], [-1]);
const opened = files();
const [page, sound] = [drawn(), played()];
check('the movements', await lookAtMovements(run), { starts: [12, 18], each: false, written: [[0, 0, 1], [0, 0, 1]] });
const whole = `${FIRST} 11 12 13 14 15 16 16* 17 18 19 20 21 22 23`;
check('counted whole', await run(NUMBERS), whole);
const before = {};
const each = await countByMovement(run, true, before);
check('by movement', [each.starts, each.each], [[12, 18], true]);
const byEach = `${FIRST} ${range(6)} 0* ${range(7)}`;
check('counted by movement', await run(NUMBERS), byEach);
const counted = files();
check('section breaks', breaksIn(counted.score), 2);
check('with no pause', (counted.score.match(/<pause>0<\/pause>/g) ?? []).length, 2);
check('nothing else changes on the pages', changed(page, drawn()), []);
check('nor in what is played', played() === sound, true);
check('in MusicXML too', exported(), byEach.replace('6*', 'X1*'));
call('leve_view', 'number', ['number'], [0]);
check('and in a part', await run(NUMBERS), byEach);
call('leve_view', 'number', ['number'], [-1]);
act('action://notation/undo');
check('one Undo is the score opened', [difference(files().score, opened.score), difference(files().part, opened.part)], [null, null]);
act('action://notation/redo');
check('Redo', difference(files().score, counted.score), null);
await countByMovement(run, false, before);
check('counted whole again', await run(NUMBERS), whole);
check('and the score as it was opened', [difference(files().score, opened.score), difference(files().part, opened.part)], [null, null]);
await countByMovement(run, true, before);
// Saved and opened again, with nothing kept of before
const saved = join(root, '.cache/l78/check.mscz');
files();
writeFileSync(saved, engine.FS.readFile('/work/check.mscz'));
leve.open(saved);
const again = files();
check('saved and opened again', [await run(NUMBERS), (await lookAtMovements(run)).each], [byEach, true]);
const later = {};
check('taken back there', (await countByMovement(run, false, later)).each, false);
check('counted whole there', await run(NUMBERS), whole);
await countByMovement(run, true, later);
check('and by movement once more', [await run(NUMBERS), difference(files().score, again.score)], [byEach, null]);
// A break the score had goes on, with its pause; the count begins again only in some, and each choice says it for all
leve.open(path);
await run("curScore.startCmd('x'); let m = curScore.firstMeasure; for (let i = 0; i < 11; i += 1) m = m.nextMeasure; const e = newElement(Element.LAYOUT_BREAK); e.layoutBreakType = LayoutBreak.SECTION; m.add(e); curScore.endCmd();");
const some = await lookAtMovements(run);
check('one break of the person', [some.each, some.written], [null, [[2, 0, 1], [0, 0, 1]]]);
const own = {};
check('by movement', [(await countByMovement(run, true, own)).each, await run(NUMBERS)], [true, byEach]);
check('whole', [(await countByMovement(run, false, own)).each, await run(NUMBERS)], [false, whole]);
check('its break is there', [breaksIn(files().score), (files().score.match(/<pause>/g) ?? []).length], [2, 1]);
console.log(failures ? `${failures} failures` : 'all as expected');
process.exitCode = failures ? 1 : 0;
