// Preferences > Import against the real app (item L4e): each case of tools/engine-probe/keys/import-cases.json that
// the engine opens (MusicXML, MIDI, MEI, Overture, MNX and the import style), imported by the engine with the case's settings
// (leve_set_import_option, by the same keys the case writes to MuseScore4.ini) and by MuseScore Studio 4.7.6 with
// them (tools/engine-probe/keys/import-real.ps1 <dir>, which writes <dir>/<case>/<file>.mscz). Both are exported to
// MusicXML by the engine and compared line by line (compare-musicxml.mjs); the engine's import is saved and opened
// again first, as the real app's .mscz was. Also says how many lines each case changes from the defaults, so a
// setting the engine ignored would show.
//   node tools/leve/check-import-options.mjs <dir of import-real.ps1> [case ...]
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { compareMusicXml } from './compare-musicxml.mjs';
import { startEngine } from './engine.mjs';

const root = resolve(import.meta.dirname, '../..');
const fixtures = join(root, 'tests/fixtures/import-options');
const { cases } = JSON.parse(readFileSync(join(root, 'tools/engine-probe/keys/import-cases.json'), 'utf8'));
const [dir, ...only] = process.argv.slice(2);
if (!dir) {
  console.error('usage: node tools/leve/check-import-options.mjs <dir of import-real.ps1> [case ...]');
  process.exit(2);
}

/** The engine's settings for an ini section's lines ("musicXml\\importLayout=false" in [import]). */
function settingsOf(ini) {
  const settings = [];
  for (const [section, lines] of Object.entries(ini)) {
    for (const line of lines) {
      const [name, value] = line.split('=');
      settings.push([`${section}/${name.replace(/\\/g, '/')}`, value === 'true' ? '1' : value === 'false' ? '0' : value]);
    }
  }
  return settings;
}

const DEFAULTS = [
  ['import/style/styleFile', ''],
  ['import/musicXml/importLayout', '1'],
  ['import/musicXml/importBreaks', '1'],
  ['import/compatibility/apply_edwin_for_xml', '0'],
  ['import/musicXml/importInferTextType', '0'],
  ['io/midi/shortestNote', '120'],
  ['io/midi/roundTempo', '1'],
  ['import/mei/importMeiLayout', '1'],
  ['import/overture/charset', 'GBK'],
  ['import/mnx/requireExactSchemaValidation', '1'],
];
const OPENS = /\.(xml|musicxml|mxl|mid|midi|kar|mei|ove|mnx)$/i;

const leve = await startEngine({ quiet: true, letter: true });
const engineImport = (file, settings) => {
  for (const [key, value] of [...DEFAULTS, ...settings]) {
    if (key === 'import/style/styleFile' && value) {
      // As the page does: the style file in the engine's files
      leve.engine.FS.writeFile('/work/import-style.mss', readFileSync(value.replace('{fixtures}', fixtures)));
      leve.setImportOption(key, '/work/import-style.mss');
    } else leve.setImportOption(key, value);
  }
  leve.open(join(fixtures, file));
  leve.saveAndReopen();
  return leve.musicXml();
};

let failed = 0;
// "defaultstyle" (Preferences > Score, read when the engine starts) is checked by check-score-style.mjs, item L3j
for (const [name, testCase] of Object.entries(cases)) {
  if (only.length ? !only.includes(name) : !testCase.files.every((file) => OPENS.test(file)) || name === 'dialog' || name === 'defaultstyle') continue;
  const settings = settingsOf(testCase.ini);
  for (const file of testCase.files) {
    const real = join(dir, name, file.replace(/\.[^.]+$/, '.mscz'));
    if (!existsSync(real)) {
      // The app wrote nothing: it refused the file (an MNX file that is not valid MNX with exact validation on, item
      // L4c: exit code 1320 in import-real.ps1). Then the engine has to refuse it too.
      let refused = false;
      try {
        engineImport(file, settings);
      } catch (error) {
        refused = /could not open/.test(error.message);
      }
      console.log(`${name} ${file}: no ${real}; the engine ${refused ? 'refuses it too' : 'opens it'}`);
      if (!refused) failed += 1;
      continue;
    }
    const mine = engineImport(file, settings);
    // With the defaults the file may not open at all (MNX's exact validation, item L4c): then the setting opens it.
    let byDefault = mine;
    if (settings.length) {
      try {
        byDefault = engineImport(file, []);
      } catch (error) {
        if (!/could not open/.test(error.message)) throw error;
        byDefault = null;
      }
    }
    leve.open(real);
    const theirs = leve.musicXml();
    const r = compareMusicXml(mine, theirs);
    const changed = byDefault === null ? 'opens a file the defaults refuse' : `changes ${compareMusicXml(byDefault, mine).differing} lines`;
    const verdict = !r.differing ? 'equal' : r.numericOnly === r.differing ? `${r.differing} lines differ only in numbers` : `${r.differing} of ${r.lines} lines differ`;
    console.log(`${name} ${file}: ${verdict}${settings.length ? `; the setting ${changed}` : ''}`);
    if (r.differing) failed += 1;
  }
}
process.exit(failed ? 1 : 0);
