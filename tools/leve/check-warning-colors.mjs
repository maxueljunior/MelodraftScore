// Checks the warning colors of the canvas (item L9r15 of docs/LEVE.md), in Node, with the engine's functions. The page's
// canvas (leve_page_json with `canvas`) is painted as printed, with the warning colors of the desktop's screen: the
// notes outside of the instrument's range (MScore::warnPitchRange) and the guitar bends and hammer-ons/pull-offs outside
// of the playable range (MScore::warnGuitarBends), by Preferences > Note input (leve_note_input_prefs, flags 8 and 16).
// An export and printing (leve_page_json without `canvas`) have none. For every score of split-engine.mjs's first
// screen and of the Guitar Pro importer's tests, every page:
//  1. with the two colors on, the canvas draws the same commands as the export, in the same order, each the same but
//     for the color of its pen and brush; where the colors differ, the canvas's is a warning color (red, #808000);
//  2. with the two colors off, the canvas and the export are the same, byte for byte.
// Then a score made to have them: tests/fixtures/score-style/dynamics_compound.mscx with its first measure three octaves
// up has colored noteheads on the canvas, and none with "Color notes outside of usable pitch range" off.
//   node tools/leve/check-warning-colors.mjs [--quick]
import { existsSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cacheDir, startEngine } from './engine.mjs';
import { firstScreenScores } from './split-engine.mjs';

const root = resolve(fileURLToPath(import.meta.url), '../../..');
const quick = process.argv.includes('--quick');
const WARNINGS = new Set(['#ff0000', '#808000']);
const ALL_ON = 255;
const COLORS_OFF = ALL_ON - 8 - 16;

let failures = 0;
const fail = (message) => {
  failures += 1;
  if (failures <= 30) console.log(`  FAIL ${message}`);
};

const leve = await startEngine({ quiet: true });
const { engine, call } = leve;
const text = (pointer) => {
  const value = pointer ? engine.UTF8ToString(pointer) : null;
  if (pointer) call('leve_free', null, ['number'], [pointer]);
  return value;
};
const page = (index, canvas) => text(call('leve_page_json', 'number', ['number', 'number'], [index, canvas ? 1 : 0]));
const prefs = (flags) => call('leve_note_input_prefs', 'number', ['number', 'number'], [flags, 500]);

/** A page's commands in their order, one by one (the painter puts the commands of one state together, so a note
 *  colored apart splits its group), each with its state written out */
function commands(json) {
  const { states, item } = JSON.parse(json);
  const out = [];
  const walk = (node) => {
    out.push({ name: node.a_name });
    for (const data of node.datas ?? []) {
      const state = states?.[data.state];
      for (const [kind, list] of Object.entries(data)) {
        if (kind === 'state') continue;
        for (const command of Array.isArray(list) ? list : [list]) out.push({ kind, command, state });
      }
    }
    for (const child of node.children ?? []) walk(child);
  };
  walk(item);
  return out;
}
/**
 * The colors where two commands differ ([from, to], lower case), or null when they differ by more than colors. A
 * command's colors are those of its state's pen and brush, and of its own (a path's).
 */
function colorChanges(x, y, out = []) {
  if (x === y) return out;
  if (typeof x !== 'object' || typeof y !== 'object' || !x || !y || Array.isArray(x) !== Array.isArray(y)) return null;
  const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
  for (const key of keys) {
    if (key === 'color' && typeof x[key] === 'string' && typeof y[key] === 'string') {
      if (x[key].toLowerCase() !== y[key].toLowerCase()) out.push([x[key].toLowerCase(), y[key].toLowerCase()]);
    } else if (!colorChanges(x[key], y[key], out)) return null;
  }
  return out;
}

/**
 * The canvas's page against the export's: null when not the same but for the warning colors, else the colors the
 * canvas gives ({ '#ff0000': n }).
 */
let why = '';
function compare(exported, canvas) {
  const a = commands(exported);
  const b = commands(canvas);
  why = `${a.length} commands, ${b.length} on the canvas`;
  if (a.length !== b.length) return null;
  const colors = {};
  for (let i = 0; i < a.length; i += 1) {
    const x = JSON.stringify(a[i]);
    const y = JSON.stringify(b[i]);
    if (x === y) continue;
    why = `${x.slice(0, 300)}
    canvas: ${y.slice(0, 300)}`;
    const changes = colorChanges(a[i], b[i]);
    if (!changes) return null;
    for (const [, to] of changes) {
      if (!WARNINGS.has(to)) return null;
      colors[to] = (colors[to] ?? 0) + 1;
    }
  }
  return colors;
}

function guitarProFiles() {
  const dir = join(cacheDir, 'ms/src/importexport/guitarpro/tests/data');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => /\.(gp|gpx|gp3|gp4|gp5|gtp)$/i.test(name))
    .sort()
    .map((name) => join(dir, name));
}

const files = [...firstScreenScores(), ...guitarProFiles()];
const scores = quick ? files.filter((_, i) => i % 20 === 0) : files;
let opened = 0;
let pages = 0;
const colored = [];
const started = Date.now();
for (const file of scores) {
  try {
    leve.open(file);
  } catch {
    continue;
  }
  opened += 1;
  const name = relative(root, file).replaceAll('\\', '/');
  const count = leve.pageCount();
  const totals = {};
  prefs(ALL_ON);
  const exported = Array.from({ length: count }, (_, i) => page(i, false));
  for (let i = 0; i < count; i += 1) {
    const colors = compare(exported[i], page(i, true));
    if (!colors) fail(`${name}, page ${i + 1}: the canvas differs from the export by more than the warning colors:
    ${why}`);
    else for (const [color, n] of Object.entries(colors)) totals[color] = (totals[color] ?? 0) + n;
  }
  prefs(COLORS_OFF);
  for (let i = 0; i < count; i += 1) {
    if (page(i, true) !== exported[i]) fail(`${name}, page ${i + 1}: with the colors off, the canvas is not the export`);
    if (page(i, false) !== exported[i]) fail(`${name}, page ${i + 1}: the export changed with the colors`);
  }
  pages += count;
  if (Object.keys(totals).length) colored.push(`${name} ${JSON.stringify(totals)}`);
}
prefs(ALL_ON);
console.log(`${opened} scores, ${pages} pages, in ${Math.round((Date.now() - started) / 1000)} s; with warning colors on the canvas: ${colored.length}`);
for (const line of colored.slice(0, 40)) console.log(`  ${line}`);
if (colored.length > 40) console.log(`  ... and ${colored.length - 40} more`);
// Both colors, and a guitar bend's (tests/fixtures/staff-type/guitar-bends.mscz has only bends outside of the range)
if (!colored.some((line) => line.includes('#ff0000')) || !colored.some((line) => line.includes('#808000'))) fail('the two warning colors are not both on a canvas');
if (!colored.some((line) => line.startsWith('tests/fixtures/staff-type/guitar-bends.mscz'))) fail('no guitar bend colored');

// A score made to have them: the first measure of a score whose instrument has a range, three octaves up, and nothing
// selected
leve.open(join(root, 'tests/fixtures/score-style/dynamics_compound.mscx'));
text(call('leve_select_measure', 'number', ['number', 'number', 'number'], [0, 0, 0]));
for (const code of ['pitch-up-octave', 'pitch-up-octave', 'pitch-up-octave']) {
  if (!text(call('leve_action', 'number', ['string', 'string', 'string', 'string'], [code, '', '', '-']))) fail(`no action ${code}`);
}
text(call('leve_select_clear', 'number'));
const made = {};
for (const [flags, key] of [[ALL_ON, 'on'], [ALL_ON - 8, 'off']]) {
  prefs(flags);
  made[key] = compare(page(0, false), page(0, true));
}
prefs(ALL_ON);
if (!made.on || !Object.keys(made.on).length || !made.off || Object.keys(made.off).length) fail(`the first measure three octaves up: ${JSON.stringify(made)}`);
else console.log(`dynamics_compound.mscx, the first measure three octaves up: ${JSON.stringify(made.on)} on the canvas, none with the color off`);

console.log(failures ? `${failures} failures` : 'all as expected');
process.exit(failures ? 1 : 0);
