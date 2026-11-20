// Compares the engine's layout with a MusicXML file the desktop app exported from the same score.
// The engine exports with MuseScore's own exporter, so any line that differs is a difference in the
// score as read or in the layout (measure widths, system and staff distances, note and text positions).
//   node tools/leve/compare-musicxml.mjs <score.mscz> <reference.musicxml> [--out <file>] [--show N]
//   node tools/leve/compare-musicxml.mjs --fixtures     # the pairs kept in tests/fixtures
// The score can be in any format the engine imports. With MusicXML, the engine imports it with MuseScore's
// importer, lays it out, and exports it again; the reference is what the desktop app exported after importing
// the same file. The app made those references by importing, saving a .mscz and exporting that, so the engine
// does the same (the save drops what an import sets without marking it as changed from the style, such as
// a text's alignment; --direct skips the save):
//   node tools/leve/compare-musicxml.mjs --imports      # the MusicXML sources kept in tests/fixtures
//   node tools/leve/compare-musicxml.mjs --midi         # MIDI files, without the save (as the app's -o; midiPairs)
//   node tools/leve/compare-musicxml.mjs --bb           # Band-in-a-Box files, the same way (importPairs, item L4b)
//   node tools/leve/compare-musicxml.mjs --musedata     # MuseData files, the same way
//   node tools/leve/compare-musicxml.mjs --bww          # Bagpipe Music Writer files, the same way (item L4b2)
//   node tools/leve/compare-musicxml.mjs --capella      # Capella files (.cap, .capx), the same way (item L4b3)
//   node tools/leve/compare-musicxml.mjs --ove          # Overture files (.ove), the same way (item L4b4)
//   node tools/leve/compare-musicxml.mjs --mnx          # MNX files (.mnx, .json), the same way (item L4c)
// --letter gives imported scores Letter paper, as the desktop app does in the US (--imports and --midi always do).
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startEngine } from './engine.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/** Scores saved by MuseScore Studio 4.7.6 on Windows, each with its own MusicXML export. */
export const FIXTURE_PAIRS = [
  ['tests/fixtures/note-input/base.mscz', 'tests/fixtures/note-input/base.musicxml'],
  ['tests/fixtures/search-fixture.mscz', 'tests/fixtures/search-fixture.roundtrip.musicxml'],
  ['tests/fixtures/rich-fixture.mscz', 'tests/fixtures/rich-fixture.export.musicxml'],
  ['tests/fixtures/note-input/recorded.mscz', 'tests/fixtures/note-input/recorded.export.musicxml'],
  ['tests/fixtures/note-input/tuplets.recorded.mscz', 'tests/fixtures/note-input/tuplets.recorded.export.musicxml'],
].map((pair) => pair.map((file) => resolve(root, file)));

/** MusicXML files the desktop app imported (to make the .mscz of FIXTURE_PAIRS), with the app's export of the result.
 *  That app ran with Letter paper (its exports give Letter's page size), the default size an import gets. */
export const IMPORT_PAIRS = [
  ['tests/fixtures/note-input/base.source.musicxml', 'tests/fixtures/note-input/base.musicxml'],
  ['tests/fixtures/search-fixture.musicxml', 'tests/fixtures/search-fixture.roundtrip.musicxml'],
  ['tests/fixtures/rich-fixture.source.musicxml', 'tests/fixtures/rich-fixture.export.musicxml'],
].map((pair) => pair.map((file) => resolve(root, file)));

/** MIDI files with the MusicXML the desktop app (4.7.6, its default import options, Letter paper) exported from
 *  each with `MuseScore4.exe -o <file>.musicxml <file>`, which imports and exports without saving (item L4a): the
 *  references are tests/fixtures/midi-import/<file>.musicxml, the files MuseScore's MIDI tests (in .cache/leve/ms,
 *  from tools/leve/setup.sh) and two of tests/fixtures. */
export function midiPairs() {
  return importPairs('midi', [
    resolve(root, '.cache/leve/ms/src/importexport/midi/tests/midiimport_data'),
    resolve(root, 'tests/fixtures/open-formats'),
    resolve(root, 'tests/fixtures/import-options'),
  ]);
}

/** The same for the other formats the desktop app imports (item L4b): the references, made with
 *  tools/leve/import-real.ps1, are tests/fixtures/<format>-import/<file>.musicxml, of the files of MuseScore's tests. */
export const IMPORT_FOLDERS = {
  bb: [resolve(root, '.cache/leve/ms/src/importexport/bb/tests/data')],
  musedata: [resolve(root, '.cache/leve/ms/test/md')],
  bww: [resolve(root, '.cache/leve/ms/src/importexport/bww/tests/data'), resolve(root, 'tests/fixtures/open-formats')],
  capella: [resolve(root, '.cache/leve/ms/src/importexport/capella/tests/data'), resolve(root, 'tests/fixtures/open-formats')],
  // Most are in MuseScore's old test folder (test/testoves), four in the module's tests
  ove: ['bdat', 'ove3', 'structure'].map((dir) => resolve(root, '.cache/leve/ms/test/testoves', dir)).concat(resolve(root, '.cache/leve/ms/src/importexport/ove/tests/data')),
  // The project files of the MNX test, and the W3C examples it reads from mnxdom (item L4c)
  mnx: [
    resolve(root, '.cache/leve/ms/src/importexport/mnx/tests/data/project_examples'),
    resolve(root, '.cache/leve/deps/mnxdom/third_party/w3c-mnx/examples'),
    resolve(root, 'tests/fixtures/open-formats'),
  ],
};

export function importPairs(format, folders = IMPORT_FOLDERS[format]) {
  return readdirSync(resolve(root, `tests/fixtures/${format}-import`)).filter((name) => name.endsWith('.musicxml')).map((name) => {
    const source = name.replace(/\.musicxml$/, '');
    const folder = folders.find((dir) => existsSync(resolve(dir, source)));
    return [folder ? resolve(folder, source) : source, resolve(root, `tests/fixtures/${format}-import`, name)];
  });
}

const NUMBER = /-?\d+(?:\.\d+)?/g;
/** The date of the export and the platform it ran on are not part of the score. */
const IGNORED = /<encoding-date>|name="creationDate"|name="platform"/;

/**
 * @returns {{ lines: number, differing: number, numericOnly: number, largest: number, samples: string[] }}
 * `numericOnly` counts differing lines that are the same but for their numbers, and `largest` is the
 * biggest of those differences, in tenths of a staff space (MusicXML's unit for positions).
 */
export function compareMusicXml(mine, reference) {
  const a = mine.split(/\r?\n/);
  const b = reference.split(/\r?\n/);
  const result = { lines: b.length, differing: 0, numericOnly: 0, largest: 0, samples: [] };
  if (a.length !== b.length) {
    result.differing = Math.abs(a.length - b.length);
    result.samples.push(`line count: engine ${a.length}, desktop ${b.length}`);
  }
  for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
    if (a[i] === b[i] || IGNORED.test(b[i])) continue;
    result.differing += 1;
    if (a[i].replace(NUMBER, '#') === b[i].replace(NUMBER, '#')) {
      result.numericOnly += 1;
      const x = a[i].match(NUMBER).map(Number);
      const y = b[i].match(NUMBER).map(Number);
      x.forEach((value, n) => (result.largest = Math.max(result.largest, Math.abs(value - y[n]))));
    }
    result.samples.push(`${i + 1}: engine  ${a[i].trim()}\n${' '.repeat(String(i + 1).length)}  desktop ${b[i].trim()}`);
  }
  return result;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const flag = (name, fallback) => {
    const i = args.indexOf(name);
    return i < 0 ? fallback : args.splice(i, 2)[1];
  };
  const out = flag('--out', '');
  const show = Number(flag('--show', '6'));
  const pairs = args.includes('--fixtures')
    ? FIXTURE_PAIRS
    : args.includes('--imports')
      ? IMPORT_PAIRS
      : args.includes('--midi')
        ? midiPairs()
        : ['bb', 'musedata', 'bww', 'capella', 'ove', 'mnx'].some((f) => args.includes(`--${f}`))
          ? importPairs(['bb', 'musedata', 'bww', 'capella', 'ove', 'mnx'].find((f) => args.includes(`--${f}`)))
          : [args.filter((a) => !a.startsWith('--')).slice(0, 2)];
  if (pairs[0].length < 2) {
    console.error('usage: node compare-musicxml.mjs <score> <reference.musicxml> | --fixtures | --imports | --midi');
    process.exit(1);
  }

  const midi = ['--midi', '--bb', '--musedata', '--bww', '--capella', '--ove', '--mnx'].some((a) => args.includes(a));
  const leve = await startEngine({ quiet: true, letter: args.includes('--imports') || midi || args.includes('--letter') });
  let failed = 0;
  for (const [score, reference] of pairs) {
    leve.open(score);
    if (!/\.msc[zx]$/i.test(score) && !args.includes('--direct') && !midi) leve.saveAndReopen();
    const xml = leve.musicXml();
    if (out) writeFileSync(out, xml);
    const r = compareMusicXml(xml, readFileSync(reference, 'utf8'));
    const name = score.slice(root.length + 1);
    console.log(
      `${name}: ${r.differing} of ${r.lines} lines differ` +
        (r.differing ? ` (${r.numericOnly} only in numbers, largest ${r.largest.toFixed(2)} tenths)` : ''),
    );
    for (const sample of r.samples.slice(0, show)) console.log(sample);
    if (r.differing) failed += 1;
  }
  process.exit(failed ? 2 : 0);
}
