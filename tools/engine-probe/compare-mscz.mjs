// Compares two .mscz files entry by entry, as keys/compare.mjs does for the key scenarios: the
// random <eid> values and the name of the .mscx inside are ignored.
// Usage: node tools/engine-probe/compare-mscz.mjs <real.mscz> <web.mscz>
import { strFromU8, unzipSync } from 'fflate';
import { readFileSync } from 'node:fs';

const load = (path) => {
  const out = {};
  for (const [file, data] of Object.entries(unzipSync(readFileSync(path)))) {
    if (file.endsWith('.mscx')) out['score.mscx'] = strFromU8(data).replace(/<eid>[^<]*<\/eid>/g, '<eid/>');
    else if (file === 'META-INF/container.xml') out[file] = strFromU8(data).replace(/full-path="[^"/]*\.mscx"/, 'full-path="score.mscx"');
    else out[file] = file.endsWith('.png') ? Buffer.from(data).toString('base64') : strFromU8(data);
  }
  return out;
};
const [a, b] = process.argv.slice(2).map(load);
for (const file of new Set([...Object.keys(a), ...Object.keys(b)])) {
  if (!(file in a) || !(file in b)) console.log(`${file}: only in ${file in a ? 'the first' : 'the second'}`);
  else if (a[file] === b[file]) console.log(`${file}: identical`);
  else {
    const la = a[file].split('\n');
    const lb = b[file].split('\n');
    const diff = [];
    for (let i = 0; i < Math.max(la.length, lb.length); i++) if (la[i] !== lb[i]) diff.push(i + 1);
    console.log(`${file}: ${file.endsWith('.png') ? 'differs' : `${diff.length} of ${la.length} lines differ (first: ${diff.slice(0, 5).join(', ')})`}`);
  }
}
