// Reads and rewrites audiosettings.json inside .mscz files, to compare the web version's with the real app's.
//   node audiosettings.mjs show <a.mscz> [b.mscz...]           prints each file's audiosettings.json
//   node audiosettings.mjs diff <real.mscz> <web.mscz>          byte comparison, then what differs as data
//   node audiosettings.mjs order <in.mscz> <out.mscz> <i,j,k>   writes a copy with the tracks in that order
//   node audiosettings.mjs set <in.mscz> <out.mscz> <json>      writes a copy with that audiosettings.json
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { readFileSync, writeFileSync } from 'node:fs';

const NAME = 'audiosettings.json';
const read = (path) => unzipSync(readFileSync(path));
const settingsOf = (path) => {
  const entry = read(path)[NAME];
  if (!entry) throw new Error(`${path} has no ${NAME}`);
  return strFromU8(entry);
};
const rewrite = (inPath, outPath, text) => {
  const files = read(inPath);
  files[NAME] = strToU8(text);
  writeFileSync(outPath, zipSync(files));
};
// Qt writes JSON with 4 spaces and sorted keys, and doubles with up to 17 digits.
const qtJson = (value) => JSON.stringify(value, (key, v) => (v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v), 4)
  .replace(/\[\]/g, '[\n    ]').replace(/\{\}/g, '{\n    }');

function differences(a, b, path = '') {
  if (typeof a !== typeof b || Array.isArray(a) !== Array.isArray(b) || a === null || b === null || typeof a !== 'object') {
    return a === b ? [] : [{ path, real: a, web: b }];
  }
  const out = [];
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) out.push(...differences(a[key], b[key], `${path}/${key}`));
  return out;
}
const trackKey = (t) => `${t.partId}/${t.instrumentId}`;

const [command, ...args] = process.argv.slice(2);
if (command === 'show') {
  for (const path of args) console.log(`== ${path}\n${settingsOf(path)}`);
} else if (command === 'diff') {
  const [realText, webText] = args.map(settingsOf);
  console.log(realText === webText ? 'identical bytes' : 'bytes differ');
  const real = JSON.parse(realText);
  const web = JSON.parse(webText);
  console.log(`track order: real ${real.tracks.map(trackKey).join(' ')} | web ${web.tracks.map(trackKey).join(' ')}`);
  // Matched by track, so the order alone doesn't hide other differences.
  const byKey = (list) => Object.fromEntries(list.map((t) => [trackKey(t), t]));
  const found = differences({ ...real, tracks: byKey(real.tracks) }, { ...web, tracks: byKey(web.tracks) });
  console.log(found.length ? found.map((d) => `${d.path}: real ${JSON.stringify(d.real)} web ${JSON.stringify(d.web)}`).join('\n') : 'same data');
} else if (command === 'order') {
  const [inPath, outPath, order] = args;
  const settings = JSON.parse(settingsOf(inPath));
  settings.tracks = order.split(',').map((i) => settings.tracks[Number(i)]);
  rewrite(inPath, outPath, `${qtJson(settings)}\n`);
} else if (command === 'set') {
  const [inPath, outPath, json] = args;
  rewrite(inPath, outPath, json.endsWith('\n') ? json : `${json}\n`);
} else {
  console.error('usage: show | diff | order | set');
  process.exit(1);
}
