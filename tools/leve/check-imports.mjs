// Opens the files of MuseScore's importer tests and compares each with the .mscx its test expects (items L4, L4f).
//   node tools/leve/check-imports.mjs [musicxml|guitarpro|mei|tabledit ...] [--test-options] [--out <dir>] [--direct]
// For each source with a reference: the engine imports it as the app does (leve_open), saves a .mscz and opens it
// again (as compare-musicxml.mjs --imports; --direct skips the save), and exports MusicXML; it opens the reference
// and exports MusicXML; the two are compared line by line (compare-musicxml.mjs). The tests import with their own
// settings, so a difference is not by itself a fault of the engine (docs/LEVE-REGISTRO.md, L4f, has the causes).
// --test-options undoes what the tests set differently from the app: MusicXML's "Infer text type" on, and each Guitar
// Pro reference given gp-style.mss, the style the app's reader loads and the test does not. --out writes both
// exports of each file that differs (<name>.engine.xml, <name>.ref.xml).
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
      if (reference && existsSync(reference)) pairs.push([path, reference]);
    }
  };
  walk(join(cacheDir, `ms/src/importexport/${format}/tests`));
  return pairs;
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
  for (const format of formats.length ? formats : ['musicxml', 'guitarpro', 'mei', 'tabledit']) {
    const pairs = referencePairs(format);
    const gpStyle = format === 'guitarpro' && args.includes('--test-options')
      ? readFileSync(join(cacheDir, 'res/engraving/styles/gp-style.mss'), 'utf8').match(/<Style>[\s\S]*<\/Style>/)[0]
      : '';
    let leve = await start();
    const count = { equal: 0, numbers: 0, other: 0, failed: 0 };
    const other = [];
    for (const [source, reference] of pairs) {
      const name = basename(source);
      try {
        leve.open(source);
        if (!args.includes('--direct')) leve.saveAndReopen();
        const mine = leve.musicXml();
        if (gpStyle) {
          // The app's GuitarProReader loads gp-style.mss after the import, the test does not: the reference gets it.
          leve.engine.FS.writeFile('/work/styled-ref.mscx', readFileSync(reference, 'utf8').replace('<Score>', `<Score>\n${gpStyle}`));
          if (leve.call('leve_open', 'number', ['string'], ['/work/styled-ref.mscx']) !== 1) throw new Error('could not open the reference');
        } else leve.open(reference);
        const theirs = leve.musicXml();
        const r = compareMusicXml(mine, theirs);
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
    console.log(`${format}: ${pairs.length} with a reference, ${count.equal} equal, ${count.numbers} only numbers differ, ${count.other} other differences, ${count.failed} failed`);
    for (const line of other) console.log(`  ${line}`);
  }
}
