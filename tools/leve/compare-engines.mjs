// Opens many scores with two builds of the engine and compares what they draw, byte for byte (item L4d).
//   node tools/leve/compare-engines.mjs <engine dir A> [<engine dir B>] [--imports] [--musescore] [--res <res dir A>]
// B is the engine the page uses (.cache/leve/engine/split) when not given. The scores: `--musescore`, every
// MuseScore file of tests/fixtures, the demos and MuseScore's engraving tests (as split-engine.mjs's first
// screen); `--imports`, every file of MuseScore's importer tests and of tests/fixtures/open-formats that the engine
// opens; both when neither is given. Each engine opens them all, in the same order, and draws every page; the draw
// commands of each page must be the same. With an engine in parts it also says which parts each file loaded.
// Item L2f: an engine that reads a whole font in place of its copy cut to the Latin, Greek and Cyrillic scripts (res/fonts/cut), for a
// text the copy does not cover, measures with the whole font from then on; so after each file where engine B did, both
// runs start a new engine, and the next files are measured with the cut copy again.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cacheDir, engineDir, startEngine } from './engine.mjs';
import { firstScreenScores } from './split-engine.mjs';

const root = resolve(fileURLToPath(import.meta.url), '../../..');
const args = process.argv.slice(2);
// Item L2k8: `--res`, the data engine A reads (render.mjs's), to compare a data file such as the table of Segoe UI with
// the same engine (B reads .cache/leve/res).
const resAt = args.indexOf('--res');
const resA = resAt >= 0 ? resolve(args[resAt + 1]) : undefined;
const dirs = args.filter((a, i) => !a.startsWith('--') && (resAt < 0 || i !== resAt + 1));
if (!dirs.length) {
  console.error('usage: node compare-engines.mjs <engine dir A> [<engine dir B>] [--imports] [--musescore]');
  process.exit(1);
}
const [dirA, dirB = engineDir] = dirs;
const both = !args.includes('--imports') && !args.includes('--musescore');

/** The importers' own test files, in the formats the engine opens (leve/src/protocol.ts, OPEN_SUFFIXES). */
function importFiles() {
  const found = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.(xml|musicxml|mxl|gp|gpx|gp3|gp4|gp5|gtp|ptb|mei|tef|mid|midi|kar|mgu|sgu|md|bww|bmw|cap|capx|ove|mnx)$/i.test(name)) found.push(path);
    }
  };
  for (const format of ['musicxml', 'guitarpro', 'mei', 'tabledit', 'midi', 'bb', 'bww', 'capella', 'ove', 'mnx']) walk(join(cacheDir, `ms/src/importexport/${format}/tests`));
  // MuseData has no tests in src/importexport: its files are in MuseScore's old test folder (item L4b).
  walk(join(cacheDir, 'ms/test/md'));
  // There too, most of Overture's (item L4b4).
  walk(join(cacheDir, 'ms/test/testoves'));
  walk(join(root, 'tests/fixtures/open-formats'));
  // The W3C examples of MNX's test (item L4c), .json files that mnxdom brings
  const examples = join(cacheDir, 'deps/mnxdom/third_party/w3c-mnx/examples');
  if (existsSync(examples)) for (const name of readdirSync(examples).sort()) if (name.endsWith('.json')) found.push(join(examples, name));
  return found;
}

const files = [...(both || args.includes('--musescore') ? firstScreenScores() : []), ...(both || args.includes('--imports') ? importFiles() : [])];
/** The kind of a file: MuseScore's own, or the importer's part it needs (split-engine.mjs, PARTS). */
const kindOf = (file) => {
  const suffix = file.split('.').pop().toLowerCase();
  if (['mscz', 'mscx', 'mscs'].includes(suffix)) return 'MuseScore';
  return { xml: 'musicxml', musicxml: 'musicxml', mxl: 'musicxml', mei: 'mei', tef: 'tabledit', mid: 'midi', midi: 'midi', kar: 'midi', mgu: 'bb', sgu: 'bb', md: 'musedata', bww: 'bww', bmw: 'bww', cap: 'capella', capx: 'capella', ove: 'ove', mnx: 'mnx', json: 'mnx' }[suffix] ?? 'guitarpro';
};

/** The fonts with a copy cut to the Latin, Greek and Cyrillic scripts (item L2f), by their path in res/. */
// Item L10m3: and the icons' font, cut to the icons the canvas shows (res/fonts/musescoreicon/cut)
const cutFonts = ['fonts', 'fonts/musescoreicon'].flatMap((dir) => {
  const cutDir = join(cacheDir, 'res', dir, 'cut');
  return existsSync(cutDir) ? readdirSync(cutDir).filter((name) => name !== 'coverage.txt').map((name) => `${dir}/${name}`) : [];
});

/** Opens each file and returns, per file, its pages' draw commands (or why it did not open) and the parts loaded.
 *  A new engine starts for each kind of file, so the parts each kind loads are its own; and after each file in
 *  `startAgainAfter`, or, without it, after each file for which the engine read a whole font with a cut copy (those
 *  are returned in `readWhole`). */
async function drawAll(dir, startAgainAfter = null, resDir = undefined) {
  const results = [];
  const readWhole = new Set();
  /** The files where a page drew a text its cut copy does not cover and the layout had not measured
   *  (LeveFontProvider::textDrawn): there should be none. */
  const drawnNotMeasured = new Set();
  let leve = null;
  let kind = null;
  for (const [i, file] of files.entries()) {
    if (kindOf(file) !== kind || (startAgainAfter ?? readWhole).has(i - 1)) {
      kind = kindOf(file);
      leve = await startEngine({ engineDir: dir, resDir, quiet: true });
    }
    const before = new Set(Object.keys(leve.engine.leveParts?.loaded ?? {}));
    const wholeBefore = cutFonts.filter((font) => leve.openedDataFiles.has(font));
    const logBefore = leve.log.length;
    try {
      leve.open(file);
      const pages = [];
      for (let i = 0; i < leve.pageCount(); i += 1) pages.push(leve.pageJson(i));
      results.push({ pages });
    } catch (error) {
      results.push({ error: String(error.message ?? error).slice(0, 100) });
      // An engine that stopped is not used again; the other one stops at the same file.
      if (!/could not open/.test(error.message ?? '')) leve = await startEngine({ engineDir: dir, resDir, quiet: true });
    }
    results.at(-1).parts = Object.keys(leve.engine.leveParts?.loaded ?? {}).filter((part) => !before.has(part));
    if (cutFonts.some((font) => leve.openedDataFiles.has(font) && !wholeBefore.includes(font))) readWhole.add(i);
    if (leve.log.slice(logBefore).some((line) => line.includes('a text drawn and not measured'))) drawnNotMeasured.add(i);
  }
  return { results, readWhole, drawnNotMeasured };
}

const started = Date.now();
const { results: b, readWhole, drawnNotMeasured } = await drawAll(dirB);
const { results: a } = await drawAll(dirA, readWhole, resA);
let same = 0;
let pages = 0;
const different = [];
const parts = new Map();
for (const [i, file] of files.entries()) {
  const [x, y] = [a[i], b[i]];
  const kind = kindOf(file);
  parts.set(kind, new Set([...(parts.get(kind) ?? []), ...y.parts]));
  if (x.error || y.error) {
    if (x.error !== y.error) different.push(`${file}: ${x.error ?? 'opens'} / ${y.error ?? 'opens'}`);
    else same += 1;
    continue;
  }
  const differs = x.pages.length !== y.pages.length || x.pages.some((json, n) => json !== y.pages[n]);
  if (differs) {
    // Item L10m3: where they first differ, the page and the commands around it
    const n = x.pages.findIndex((json, k) => json !== y.pages[k]);
    const [p, q] = [x.pages[n] ?? '', y.pages[n] ?? ''];
    let c = 0;
    while (c < p.length && p[c] === q[c]) c += 1;
    // and whether each page draws the same things, each with its state (pen, brush, font, transform), in another order
    const pieces = (json) => {
      const { item, states } = JSON.parse(json);
      const out = [];
      const walk = (node) => {
        for (const { state, ...data } of node.datas ?? []) out.push(JSON.stringify([states[state], data]));
        for (const child of node.children ?? []) walk(child);
      };
      walk(item);
      return out.sort().join('\n');
    };
    const reordered = x.pages.length === y.pages.length && x.pages.every((json, k) => pieces(json) === pieces(y.pages[k]));
    different.push(
      `${file}: the draw commands differ${reordered ? ' (the same things drawn, in another order)' : ''}, page ${n + 1}: ` +
        `A "${p.slice(Math.max(0, c - 60), c + 60)}", B "${q.slice(Math.max(0, c - 60), c + 60)}"`,
    );
  }
  else {
    same += 1;
    pages += x.pages.length;
  }
}
console.log(`${files.length} files, ${same} the same (${pages} pages), ${different.length} different, in ${((Date.now() - started) / 1000).toFixed(0)} s`);
console.log(`files that open in neither: ${a.filter((r, i) => r.error && b[i].error).length}`);
if (cutFonts.length) {
  console.log(`files for which engine B read a whole font with a cut copy (${cutFonts.join(', ')}), a new engine after each: ${readWhole.size}`);
  for (const i of [...readWhole].slice(0, 20)) console.log(`  ${files[i].replace(cacheDir, '.cache/leve').replace(root, '.')}`);
  console.log(`files where a page drew a text the cut copy does not cover and the layout had not measured: ${drawnNotMeasured.size}`);
  for (const i of [...drawnNotMeasured].slice(0, 20)) console.log(`  ${files[i].replace(cacheDir, '.cache/leve').replace(root, '.')}`);
}
for (const [kind, loaded] of parts) console.log(`  ${kind} files (${files.filter((f) => kindOf(f) === kind).length}) loaded the parts: ${[...loaded].join(', ') || 'none'}`);
for (const line of different) console.log(`  ${line.replace(cacheDir, '.cache/leve').replace(root, '.')}`);
process.exitCode = different.length ? 1 : 0;
