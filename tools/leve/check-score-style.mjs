// Preferences > Score > "Style for full score" against the real app (item L3j of docs/LEVE.md). The files of
// tools/leve/score-style-real.ps1 (a MusicXML and a MIDI imported, a score of 4.7, one of 4.4 without a style and one
// of 3.01 opened) opened by the engine and saved as .mscz, once with the engine started with a style for full score
// (tests/fixtures/import-options/MuseJazz.mss, as the page gives it) and once without, against the .mscz MuseScore
// Studio 4.7.6 saved from the same file with the same line in MuseScore4.ini and without it. For each case and file:
// 1. the score's style as the engine saves it (score_style.mss), byte for byte with the desktop's;
// 2. the score, both exported to MusicXML by the engine and compared line by line (compare-musicxml.mjs), the
//    engine's .mscz opened again first, as the desktop's was.
// And says, here and in the desktop, which files the style for full score changes.
//   node tools/leve/check-score-style.mjs <dir of score-style-real.ps1>
import { existsSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { unzip } from './check-export.mjs';
import { compareMusicXml } from './compare-musicxml.mjs';
import { startEngine } from './engine.mjs';

const root = resolve(import.meta.dirname, '../..');
const [dir] = process.argv.slice(2);
if (!dir) {
  console.error('usage: node tools/leve/check-score-style.mjs <dir of score-style-real.ps1>');
  process.exit(2);
}
const FILES = [
  'tests/fixtures/import-options/testLayout.xml',
  'tests/fixtures/import-options/human_tempo.mid',
  'tests/fixtures/editor/real-wizard.mscz',
  'tests/fixtures/score-style/dynamics_compound.mscx',
  'tests/fixtures/score-style/testGraceBefore.mscx',
];
const CASES = { none: undefined, musejazz: join(root, 'tests/fixtures/import-options/MuseJazz.mss') };

let failures = 0;
const fail = (message) => {
  failures += 1;
  console.log(`  FAIL ${message}`);
};

const styles = { mine: {}, theirs: {} };
for (const [name, scoreStyle] of Object.entries(CASES)) {
  console.log(`${name}: ${scoreStyle ? 'style for full score MuseJazz.mss' : 'no style for full score'}`);
  // Letter paper, as on the computer where the desktop saved the files (a new or imported score gets it)
  const leve = await startEngine({ quiet: true, letter: true, scoreStyle });
  styles.mine[name] = {};
  styles.theirs[name] = {};
  for (const file of FILES) {
    const short = basename(file);
    const real = join(dir, name, short.replace(/\.[^.]+$/, '.mscz'));
    if (!existsSync(real)) {
      fail(`${short}: no ${real}`);
      continue;
    }
    // 1. The style
    leve.open(join(root, file));
    if (leve.call('leve_save_mscz', 'number', ['string'], ['/work/saved.mscz']) !== 1) throw new Error(`could not save ${short}`);
    const mine = unzip(leve.engine.FS.readFile('/work/saved.mscz'))['score_style.mss'];
    const theirs = unzip(readFileSync(real))['score_style.mss'];
    styles.mine[name][short] = mine;
    styles.theirs[name][short] = theirs;
    const sameStyle = mine && theirs && Buffer.compare(mine, theirs) === 0;
    if (!sameStyle) fail(`${short}: its style (${mine?.length ?? 0} bytes) is not the desktop's (${theirs?.length ?? 0} bytes)`);

    // 2. The score
    leve.call('leve_open', 'number', ['string'], ['/work/saved.mscz']);
    const mineXml = leve.musicXml();
    leve.open(real);
    const r = compareMusicXml(mineXml, leve.musicXml());
    const verdict = !r.differing ? 'equal' : r.numericOnly === r.differing ? `${r.differing} lines differ only in numbers` : `${r.differing} of ${r.lines} lines differ`;
    if (r.differing) fail(`${short}: MusicXML ${verdict}`);
    else if (sameStyle) console.log(`  ${short}: its style the same as the desktop's, byte for byte (${theirs.length} bytes); MusicXML equal (${r.lines} lines)`);
  }
}

// What the style for full score changes, here and in the desktop
for (const file of FILES) {
  const short = basename(file);
  const changes = (who) => styles[who].none[short] && styles[who].musejazz[short] && Buffer.compare(styles[who].none[short], styles[who].musejazz[short]) !== 0;
  const [mine, theirs] = [changes('mine'), changes('theirs')];
  console.log(`${short}: the style for full score ${theirs ? 'changes' : 'does not change'} its style in the desktop${mine === theirs ? ', and here too' : `, but ${mine ? 'changes' : 'does not change'} it here`}`);
  if (mine !== theirs) failures += 1;
}
console.log(failures ? `${failures} failure(s)` : 'all the same as the desktop');
process.exit(failures ? 1 : 0);
