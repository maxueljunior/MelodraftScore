// Item L42b of docs/LEVE.md: "double-measures" (leveedit.cpp's doubleMeasures), the notes of measures that last half of
// their time made twice as long, on tests/fixtures/odd-measures/odd-measures.musicxml (written for it: a flute and a
// piano). What the page finds (leve/src/oddMeasures.ts) in it; then, for each measure to double, the .mscx is the one
// saved after the same steps by MuseScore's own actions (Measure properties' actual duration, the notes selected, Copy
// and Paste double duration, whose .mscx L9r4 and L10h5 compared with the real app's), but for the ties with the measures
// beside it, which the paste takes off and this puts back; the measures beside are as they were; one Undo is the score
// opened, Redo and the change kept done again (leve_action_replay) the score doubled; and what it can't do changes
// nothing.
//   node tools/leve/check-double-measures.mjs [<engine dir>]
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { strFromU8, unzipSync } from 'fflate';
import { startEngine } from './engine.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SCORE = join(root, 'tests/fixtures/odd-measures/odd-measures.musicxml');
const module = async (file) => {
  const { outputFiles } = await build({ entryPoints: [join(root, 'leve/src', file)], bundle: true, format: 'esm', write: false, logLevel: 'error' });
  return import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);
};
const { runPlugin } = await module('pluginRuntime.ts');
const { DOUBLE_MEASURES, doubleArgs, measureTimes, oddMeasures, readTimes } = await module('oddMeasures.ts');

let failures = 0;
const check = (name, ok, more = '') => {
  if (!ok) failures += 1;
  console.log(`${ok ? '  ok  ' : '  FAIL'} ${name}${ok || !more ? '' : `: ${more}`}`);
};

const leve = await startEngine({ quiet: true, ...(process.argv[2] ? { engineDir: resolve(process.argv[2]) } : {}) });
const { call, engine } = leve;
const text = (pointer) => {
  if (!pointer) return null;
  const value = engine.UTF8ToString(pointer);
  call('leve_free', null, ['number'], [pointer]);
  return value;
};
// (the plugins' interface, as the page's worker gives it)
let ids = {};
engine.leveRunPlugin = (args) => runPlugin(JSON.parse(args), (request) => text(call('leve_action_plugin', 'number', ['string'], [request])), { log() {}, warn: console.warn, error: console.error }, () => {}, (given) => (ids = given));
const act = (code, args = '') => JSON.parse(text(call('leve_action', 'number', ['string', 'string', 'string', 'string'], [code, args, '', '-'])));
const ask = (source) => {
  act('plugin-run', JSON.stringify({ source: '', func: '__leveAsk', accept: source, ids: { out: { value: null } } }));
  return ids.out.value;
};
const mscx = () => {
  if (call('leve_save_mscz', 'number', ['string'], ['/work/check.mscz']) !== 1) throw new Error('could not save');
  const files = unzipSync(engine.FS.readFile('/work/check.mscz'));
  return strFromU8(files[Object.keys(files).find((f) => f.endsWith('.mscx') && !f.includes('/'))]).replace(/\s*<eid>[^<]*<\/eid>/g, '');
};
/** The measures of each staff, as they are saved */
const measures = (file) => [...file.matchAll(/<Staff id="\d+">\s*(?:<VBox>[\s\S]*?<\/VBox>\s*)?<Measure[\s\S]*?<\/Staff>/g)].map(([staff]) => staff.match(/<Measure[\s\S]*?<\/Measure>/g));
const withoutTies = (file) => file.replace(/\s*<Spanner type="Tie">[\s\S]*?<\/Spanner>/g, '');
const ties = (file) => (file.match(/<Spanner type="Tie">/g) ?? []).length;
const difference = (a, b) => {
  const [x, y] = [a.split('\n'), b.split('\n')];
  const i = x.findIndex((line, k) => line !== y[k]);
  return `line ${i + 1}: ${JSON.stringify(x.slice(i, i + 3))} against ${JSON.stringify(y.slice(i, i + 3))}`;
};
const find = () => oddMeasures(readTimes(ask(measureTimes())));

/** The same by MuseScore's own actions, for a measure's staves */
function bySteps(measure, first, last) {
  const [tick, end] = ask(`let m = curScore.firstMeasure; for (let i = 0; i < ${measure}; i += 1) m = m.nextMeasure;
out.value = [m.tick.ticks, m.timesigNominal.ticks];`);
  JSON.parse(text(call('leve_select_action', 'number', ['string'], [`timeline 0 cell ${measure} ${first}`])));
  act('measure-properties', `tick=${tick}\nlen=4/4`);
  ask(`curScore.selection.selectRange(${tick}, ${tick + end / 2}, ${first}, ${last});`);
  const copied = act('action://notation/copy');
  if (!copied.clipboard) throw new Error('nothing copied');
  act('notation-paste-double', copied.clipboard);
}

leve.open(SCORE);
const opened = mscx();
const odd = find();
check('the measures found: 1, 2, 5, 7, 9 and 10', odd.map((m) => m.measure + 1).join() === '1,2,5,7,9,10', JSON.stringify(odd));
const half = odd.filter((m) => m.double.length);
check('the ones to double: 1, 2 and 7 in all the staves, 5 in the first and the third', doubleArgs(half) === '0 0 3 1 0 3 4 0 1 4 2 3 6 0 3', doubleArgs(half));

for (const one of [...half.map((m) => [m]), half]) {
  const name = one.length > 1 ? 'all of them' : `measure ${one[0].measure + 1}`;
  leve.open(SCORE);
  const reply = act(DOUBLE_MEASURES, doubleArgs(one));
  const ours = mscx();
  check(`${name}: done, with no error`, reply.done && reply.edited && !reply.errors.length, JSON.stringify([reply.done, reply.edited, reply.errors]));
  const touched = new Set(one.map((m) => m.measure));
  const before = measures(opened);
  const changed = new Set(measures(ours).flatMap((staff, s) => staff.flatMap((m, i) => (m === before[s][i] ? [] : [i]))));
  // (a tie goes on in the measure after with where it begins, which is now earlier or later)
  const beside = [...changed].filter((m) => !touched.has(m) && withoutTies(measures(ours).map((s) => s[m]).join()) !== withoutTies(before.map((s) => s[m]).join()));
  check(`${name}: the other measures as they were`, !beside.length, beside.map((m) => m + 1).join());
  check(`${name}: they fill their time`, !find().some((m) => touched.has(m.measure)));
  check(`${name}: as many ties as before`, ties(ours) === ties(opened), `${ties(ours)} against ${ties(opened)}`);
  act('action://notation/undo');
  check(`${name}: one Undo is the score opened`, mscx() === opened, difference(mscx(), opened));
  act('action://notation/redo');
  check(`${name}: Redo is the score doubled`, mscx() === ours, difference(mscx(), ours));
  leve.open(SCORE);
  call('leve_action_replay', 'number', ['string', 'string', 'string'], [reply.saved, DOUBLE_MEASURES, doubleArgs(one)]);
  check(`${name}: done again in the score opened again, the same`, mscx() === ours, difference(mscx(), ours));
  leve.open(SCORE);
  for (const { measure, double } of one) for (const [first, last] of double) bySteps(measure, first, last);
  const steps = mscx();
  check(`${name}: what MuseScore's own steps make`, withoutTies(steps) === withoutTies(ours), difference(withoutTies(ours), withoutTies(steps)));
}

// What it can't do
leve.open(SCORE);
for (const [name, args] of [['a measure that is not there', '99 0 1'], ['a staff that is not there', '0 0 9'], ['nothing', ''], ['one that can and one that can\'t', '0 0 3 99 0 1']]) {
  const reply = act(DOUBLE_MEASURES, args);
  check(`${name}: not done`, !reply.done);
  if (reply.edited) act('action://notation/undo');
  check(`${name}: the score as it was`, mscx() === opened);
}
console.log(failures ? `${failures} failures` : 'all as expected');
process.exitCode = failures ? 1 : 0;
