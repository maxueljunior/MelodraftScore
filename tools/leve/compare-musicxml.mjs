// Compares the engine's layout with a MusicXML file the desktop app exported from the same score.
// The engine exports with MuseScore's own exporter, so any line that differs is a difference in the
// score as read or in the layout (measure widths, system and staff distances, note and text positions).
//   node tools/leve/compare-musicxml.mjs <score.mscz> <reference.musicxml> [--out <file>] [--show N]
//   node tools/leve/compare-musicxml.mjs --fixtures     # the pairs kept in tests/fixtures
import { readFileSync, writeFileSync } from 'node:fs';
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
  const pairs = args.includes('--fixtures') ? FIXTURE_PAIRS : [args.filter((a) => !a.startsWith('--')).slice(0, 2)];
  if (pairs[0].length < 2) {
    console.error('usage: node compare-musicxml.mjs <score.mscz> <reference.musicxml> | --fixtures');
    process.exit(1);
  }

  const leve = await startEngine({ quiet: true });
  let failed = 0;
  for (const [score, reference] of pairs) {
    leve.open(score);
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
