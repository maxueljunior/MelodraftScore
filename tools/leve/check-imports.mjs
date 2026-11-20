// Opens the files of MuseScore's importer tests and compares each with the .mscx its test expects (items L4, L4f, L4a,
// L4c).
//   node tools/leve/check-imports.mjs [musicxml|guitarpro|mei|tabledit|midi|mnx ...] [--test-options] [--out <dir>]
//     [--direct] [--roundtrip]
// For each source with a reference: the engine imports it as the app does (leve_open), saves a .mscz and opens it
// again (as compare-musicxml.mjs --imports; --direct skips the save), and exports MusicXML; it opens the reference
// and exports MusicXML; the two are compared line by line (compare-musicxml.mjs). The tests import with their own
// settings, so a difference is not by itself a fault of the engine (docs/LEVE-REGISTRO.md, L4f, has the causes).
// --test-options undoes what the tests set differently from the app: MusicXML's "Infer text type" on, and each Guitar
// Pro reference given gp-style.mss, the style the app's reader loads and the test does not, and each MIDI file the
// import operations its test sets (midiTestOperations: simplify durations, voices, staff split...). --out writes both
// exports of each file that differs (<name>.engine.xml, <name>.ref.xml).
// MNX (item L4c): the project files of its test and the W3C examples mnxdom brings (.cache/leve/deps/mnxdom), with
// the .mscx the test expects of each. --roundtrip does the test's round trip too: the engine exports the imported
// score to MNX (with the test's export settings), opens that file, and that is compared with the same reference
// (the files the test does not round-trip, MNX_NO_ROUNDTRIP, are left out).
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareMusicXml } from './compare-musicxml.mjs';
import { cacheDir, startEngine } from './engine.mjs';

/** Each importer's test sources with the reference its test compares with. */
export function referencePairs(format) {
  const pairs = [];
  const walk = (folder) => {
    for (const name of readdirSync(folder).sort()) {
      const path = join(folder, name);
      if (statSync(path).isDirectory()) {
        walk(path);
        continue;
      }
      let reference = null;
      if (format === 'musicxml' && /\.(xml|musicxml|mxl)$/i.test(name)) reference = path.replace(/\.(xml|musicxml|mxl)$/i, '_ref.mscx');
      else if (format === 'guitarpro' && /\.(gp|gpx|gp3|gp4|gp5|gtp|ptb)$/i.test(name)) reference = `${path}-ref.mscx`;
      else if (format === 'mei' && /\.mei$/i.test(name)) reference = path.replace(/\.mei$/i, '.mscx');
      else if (format === 'tabledit' && /\.tef$/i.test(name)) reference = path.replace(/\.tef$/i, '.mscx');
      else if (format === 'midi' && /\.mid$/i.test(name)) reference = path.replace(/\.mid$/i, '-ref.mscx');
      else if (format === 'mnx' && /\.mnx$/i.test(name)) reference = path.replace(/\.mnx$/i, '_ref.mscx');
      if (reference && existsSync(reference)) pairs.push([path, reference]);
    }
  };
  walk(join(cacheDir, `ms/src/importexport/${format}/tests`));
  if (format === 'mnx') {
    // The W3C examples (mnx_tests.cpp: MNX_W3C_EXAMPLES_PATH), with their references in mscx_reference_examples
    const examples = join(cacheDir, 'deps/mnxdom/third_party/w3c-mnx/examples');
    for (const name of existsSync(examples) ? readdirSync(examples).sort() : []) {
      const reference = join(cacheDir, 'ms/src/importexport/mnx/tests/data/mscx_reference_examples', name.replace(/\.json$/, '_ref.mscx'));
      if (name.endsWith('.json') && existsSync(reference)) pairs.push([join(examples, name), reference]);
    }
  }
  return pairs;
}

/** What MuseScore's MNX test does not round-trip (mnx_tests.cpp, MNX_NO_ROUNDTRIP), by the file's name. */
const MNX_NO_ROUNDTRIP = ['dynamics', 'clarinet38MissingTime', 'multimeasure-rests', 'organ-layout', 'ottavas'];

/** The export settings MuseScore's MNX test sets for a file's round trip (exportBeamsEnabledForW3c,
 *  exportRestPositionsEnabledForW3c; the project files keep the defaults), as leve_export's second option: bit 0
 *  "Export beams", bit 1 "Export rest positions". */
function mnxTestExportOptions(source) {
  if (!source.endsWith('.json')) return 1;
  const name = basename(source, '.json');
  return (['dotted-notes', 'grace-note', 'rest-positions', 'tie-target-type'].includes(name) ? 0 : 1) | (name === 'rest-positions' ? 2 : 0);
}

/**
 * The MIDI import operations each of MuseScore's MIDI tests sets (src/importexport/midi/tests/midiimport_tests.cpp),
 * by the file's name without .mid, in the engine's form (leve_set_midi_test_operations): "name=value" in the order
 * the test sets them, with "!" for setDefaultValue(value, false). Read from the test's code: its helpers
 * (dontSimplify, noTempoText...) and the lines each test adds before calling one.
 */
export function midiTestOperations() {
  const source = readFileSync(join(cacheDir, 'ms/src/importexport/midi/tests/midiimport_tests.cpp'), 'utf8');
  const enums = { Q_4: 0, Q_8: 1, Q_16: 2, Q_32: 3, Q_64: 4, Q_128: 5, Q_256: 6, Q_512: 7, Q_1024: 8, V_1: 0, V_2: 1, V_3: 2, V_4: 3, NONE: 0, SWING: 1, SHUFFLE: 2 };
  const setsIn = (code, simplify) =>
    [...code.matchAll(/trackOpers\.(\w+)\.setDefaultValue\(([^,)]+)(?:,\s*(true|false))?\)/g)].map(([, name, value, redefine]) => {
      const v = value.trim();
      const number = v === 'true' ? 1 : v === 'false' ? 0 : v === 'simplify' ? (simplify ? 1 : 0) : enums[v.split('::').pop()];
      if (number === undefined) throw new Error(`midiimport_tests.cpp: unknown value ${v}`);
      return `${name}=${number}${redefine === 'false' ? '!' : ''}`;
    });
  const helpers = {};
  for (const [, name, body] of source.matchAll(/void (\w+)\(const char\* file(?:, bool simplify = false)?\)\s*\{([\s\S]*?)\n {4}\}/g)) helpers[name] = body;
  const result = {};
  for (const [, body] of source.matchAll(/TEST_F\(MidiImportTests, \w+\) \{([\s\S]*?)\n\}/g)) {
    const call = /\b(dontSimplify|noTempoText|staffSplit|simplification|voiceSeparation|importThenCompareWithRef)\((?:"([^"]+)"|midiFile\.toStdString\(\)\.c_str\(\))(, true)?\)/.exec(body);
    if (!call) continue;
    const file = call[2] ?? /midiFile\(u?"([^"]+)"\)/.exec(body)[1];
    const own = setsIn(body.slice(0, call.index));
    const helper = call[1] === 'importThenCompareWithRef' ? [] : setsIn(helpers[call[1]], Boolean(call[3]));
    result[file] = [...own, ...helper].join(',');
  }
  return result;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const outIndex = args.indexOf('--out');
  const out = outIndex < 0 ? '' : args.splice(outIndex, 2)[1];
  const formats = args.filter((a) => !a.startsWith('--'));
  if (out) mkdirSync(out, { recursive: true });
  const start = async () => {
    const leve = await startEngine({ quiet: true });
    if (args.includes('--test-options')) leve.setInferTextType(true);
    return leve;
  };
  for (const format of formats.length ? formats : ['musicxml', 'guitarpro', 'mei', 'tabledit', 'midi', 'mnx']) {
    const roundTrip = format === 'mnx' && args.includes('--roundtrip');
    const pairs = referencePairs(format).filter(([source]) => !roundTrip || !MNX_NO_ROUNDTRIP.includes(basename(source).replace(/\.(mnx|json)$/, '')));
    const midiOperations = format === 'midi' && args.includes('--test-options') ? midiTestOperations() : null;
    const gpStyle = format === 'guitarpro' && args.includes('--test-options')
      ? readFileSync(join(cacheDir, 'res/engraving/styles/gp-style.mss'), 'utf8').match(/<Style>[\s\S]*<\/Style>/)[0]
      : '';
    let leve = await start();
    const count = { equal: 0, numbers: 0, other: 0, failed: 0 };
    const other = [];
    for (const [source, reference] of pairs) {
      const name = basename(source);
      try {
        // Each MIDI test sets its own import operations; a file no test imports (the ones with an .xml) gets none.
        if (midiOperations) leve.call('leve_set_midi_test_operations', null, ['string'], [midiOperations[name.replace(/\.mid$/i, '')] ?? '']);
        leve.open(source);
        if (roundTrip) {
          // The test's round trip: MNX with an indent of 2 (its dump(2)), opened again
          const written = '/work/roundtrip.mnx';
          if (leve.call('leve_export', 'number', ['string', 'string', 'number', 'number'], [written, 'mnx', 2, mnxTestExportOptions(source)]) !== 1) throw new Error('could not export MNX');
          if (leve.call('leve_open', 'number', ['string'], [written]) !== 1) throw new Error('could not open the exported MNX');
        }
        if (!args.includes('--direct')) leve.saveAndReopen();
        const mine = leve.musicXml();
        if (gpStyle) {
          // The app's GuitarProReader loads gp-style.mss after the import, the test does not: the reference gets it.
          leve.engine.FS.writeFile('/work/styled-ref.mscx', readFileSync(reference, 'utf8').replace('<Score>', `<Score>\n${gpStyle}`));
          if (leve.call('leve_open', 'number', ['string'], ['/work/styled-ref.mscx']) !== 1) throw new Error('could not open the reference');
        } else leve.open(reference);
        const theirs = leve.musicXml();
        // A part without a name is "Part <its MNX id>" (MnxImporter), and the export gives the part a new EID as its id
        // (random outside MuseScore's test mode, which counts them): in the round trip that generated name is left out.
        const unnamed = (xml) => (roundTrip ? xml.replace(/(<(?:part-name|instrument-name)[^>]*>)Part [^<]*</g, '$1Part <') : xml);
        const r = compareMusicXml(unnamed(mine), unnamed(theirs));
        if (!r.differing) count.equal += 1;
        else if (r.numericOnly === r.differing) count.numbers += 1;
        else {
          count.other += 1;
          other.push(`${name}: ${r.differing - r.numericOnly} of ${r.lines} lines differ in more than numbers`);
        }
        if (out && r.differing) {
          writeFileSync(join(out, `${name}.engine.xml`), mine);
          writeFileSync(join(out, `${name}.ref.xml`), theirs);
        }
      } catch (error) {
        count.failed += 1;
        other.push(`${name}: ${String(error.message ?? error).slice(0, 100)}`);
        leve = await start();
      }
    }
    console.log(`${format}${roundTrip ? ' (round trip)' : ''}: ${pairs.length} with a reference, ${count.equal} equal, ${count.numbers} only numbers differ, ${count.other} other differences, ${count.failed} failed`);
    for (const line of other) console.log(`  ${line}`);
  }
}
