// Opens many scores with two builds of the engine and compares what they draw, byte for byte (item L4d).
//   node tools/leve/compare-engines.mjs <engine dir A> [<engine dir B>] [--imports] [--musescore]
// B is the engine the page uses (.cache/leve/engine/split) when not given. The scores: `--musescore`, every
// MuseScore file of tests/fixtures, the demos and MuseScore's engraving tests (as split-engine.mjs's first
// screen); `--imports`, every file of MuseScore's importer tests and of tests/fixtures/open-formats that the engine
// opens; both when neither is given. Each engine opens them all, in the same order, and draws every page; the draw
// commands of each page must be the same. With an engine in parts it also says which parts each file loaded.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cacheDir, engineDir, startEngine } from './engine.mjs';
import { firstScreenScores } from './split-engine.mjs';

const root = resolve(fileURLToPath(import.meta.url), '../../..');
const args = process.argv.slice(2);
const dirs = args.filter((a) => !a.startsWith('--'));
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

/** Opens each file and returns, per file, its pages' draw commands (or why it did not open) and the parts loaded.
 *  A new engine starts for each kind of file, so the parts each kind loads are its own. */
async function drawAll(dir) {
  const results = [];
  let leve = null;
  let kind = null;
  for (const file of files) {
    if (kindOf(file) !== kind) {
      kind = kindOf(file);
      leve = await startEngine({ engineDir: dir, quiet: true });
    }
    const before = new Set(Object.keys(leve.engine.leveParts?.loaded ?? {}));
    try {
      leve.open(file);
      const pages = [];
      for (let i = 0; i < leve.pageCount(); i += 1) pages.push(leve.pageJson(i));
      results.push({ pages });
    } catch (error) {
      results.push({ error: String(error.message ?? error).slice(0, 100) });
      // An engine that stopped is not used again; the other one stops at the same file.
      if (!/could not open/.test(error.message ?? '')) leve = await startEngine({ engineDir: dir, quiet: true });
    }
    results.at(-1).parts = Object.keys(leve.engine.leveParts?.loaded ?? {}).filter((part) => !before.has(part));
  }
  return results;
}

const started = Date.now();
const a = await drawAll(dirA);
const b = await drawAll(dirB);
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
  if (differs) different.push(`${file}: the draw commands differ`);
  else {
    same += 1;
    pages += x.pages.length;
  }
}
console.log(`${files.length} files, ${same} the same (${pages} pages), ${different.length} different, in ${((Date.now() - started) / 1000).toFixed(0)} s`);
console.log(`files that open in neither: ${a.filter((r, i) => r.error && b[i].error).length}`);
for (const [kind, loaded] of parts) console.log(`  ${kind} files (${files.filter((f) => kindOf(f) === kind).length}) loaded the parts: ${[...loaded].join(', ') || 'none'}`);
for (const line of different) console.log(`  ${line.replace(cacheDir, '.cache/leve').replace(root, '.')}`);
process.exitCode = different.length ? 1 : 0;
