// Compares each mixer variant's real-app export with what the web version played, and, as a control,
// with the real app's export of the unchanged score: a setting both apps apply the same way matches
// its own variant better than the unchanged score.
// Usage: node tools/engine-probe/compare-variants.mjs <real dir> <web dir> <baseline name> <variant...>
// Expects <real dir>/<name>.wav and <web dir>/<name>/record.wav.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [realDir, webDir, baseline, ...names] = process.argv.slice(2);
const compare = fileURLToPath(new URL('./compare-audio.mjs', import.meta.url));
const run = (a, b) => JSON.parse(execFileSync(process.execPath, [compare, a, b], { encoding: 'utf8' }));
const row = (r) => ({
  levelDb: `${r.levelDb.real} / ${r.levelDb.web}`,
  leftMinusRightDb: `${r.leftMinusRightDb.real} / ${r.leftMinusRightDb.web}`,
  envelope: r.envelopeCorrelation,
  chromaMedian: r.chroma.median,
  chromaP10: r.chroma.p10,
});
const out = {};
for (const name of names) {
  const web = join(webDir, name, 'record.wav');
  out[name] = { same: row(run(join(realDir, `${name}.wav`), web)), againstUnchanged: row(run(join(realDir, `${baseline}.wav`), web)) };
}
console.log(JSON.stringify(out, null, 1));
