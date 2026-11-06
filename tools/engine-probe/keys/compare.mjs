// Compares the scores saved by the real app and by the WebAssembly version, file by file.
// The scores compared are the scenarios of scenarios.json, or, with --all, every .mscz in the real dir.
// Usage: node tools/engine-probe/keys/compare.mjs <real dir> <web dir> <report.json> [--all]
import { strFromU8, strToU8, unzipSync } from 'fflate';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [realDir, webDir, reportPath, all] = process.argv.slice(2);
const scenarios = all === '--all'
  ? readdirSync(realDir).filter((f) => f.endsWith('.mscz')).map((f) => ({ name: f.slice(0, -'.mscz'.length) }))
  : JSON.parse(readFileSync(fileURLToPath(new URL('./scenarios.json', import.meta.url)), 'utf8'));

function sameBytes(a, b) {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}

function diffLines(a, b) {
  const left = a.split(/\r?\n/);
  const right = b.split(/\r?\n/);
  const out = [];
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    if (left[i] !== right[i]) out.push({ line: i + 1, real: left[i]?.trim(), web: right[i]?.trim() });
  }
  return out;
}

const report = [];
for (const { name } of scenarios) {
  const realPath = join(realDir, `${name}.mscz`);
  const webPath = join(webDir, `${name}.mscz`);
  if (!existsSync(realPath) || !existsSync(webPath)) {
    report.push({ name, missing: { real: !existsSync(realPath), web: !existsSync(webPath) } });
    continue;
  }
  // The score inside the archive is named after the file, and only the real app's copy was renamed.
  const load = (path) => {
    const out = {};
    for (const [file, data] of Object.entries(unzipSync(readFileSync(path)))) {
      if (file.endsWith('.mscx')) {
        // Element ids are random in both apps, so they never match; <linkedTo> holds one of them.
        // Parts (Excerpts/<n>_<name>/<n>_<name>.mscx) keep their own path.
        out[file.includes('/') ? file : 'score.mscx'] = strToU8(strFromU8(data)
          .replace(/<eid>[^<]*<\/eid>/g, '<eid/>')
          .replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>'));
      } else if (file === 'META-INF/container.xml') {
        out[file] = strToU8(strFromU8(data).replace(/full-path="[^"/]*\.mscx"/, 'full-path="score.mscx"'));
      } else {
        out[file] = data;
      }
    }
    return out;
  };
  const real = load(realPath);
  const web = load(webPath);
  const files = {};
  for (const file of new Set([...Object.keys(real), ...Object.keys(web)])) {
    if (!real[file] || !web[file]) {
      files[file] = real[file] ? 'only in the real app' : 'only on the web';
    } else if (sameBytes(real[file], web[file])) {
      files[file] = 'identical';
    } else if (/\.(mscx|json|xml|mss)$/.test(file)) {
      const lines = diffLines(strFromU8(real[file]), strFromU8(web[file]));
      files[file] = { linesThatDiffer: lines.length, of: strFromU8(real[file]).split('\n').length, first: lines.slice(0, 12) };
    } else {
      files[file] = `differs (${real[file].length} and ${web[file].length} bytes)`;
    }
  }
  report.push({ name, files });
}

writeFileSync(reportPath, JSON.stringify(report, null, 2));
for (const entry of report) {
  if (entry.missing) {
    console.log(`${entry.name}: missing ${JSON.stringify(entry.missing)}`);
    continue;
  }
  const summary = Object.entries(entry.files).map(([file, result]) => {
    const short = typeof result === 'string' ? result : `${result.linesThatDiffer} of ${result.of} lines differ`;
    return `${file}: ${short}`;
  });
  console.log(`${entry.name}\n  ${summary.join('\n  ')}`);
}
