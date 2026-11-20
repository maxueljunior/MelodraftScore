// Builds the engine's data folder (fonts, styles, instruments, articulation profiles) from MuseScore's Qt resource lists.
// The desktop app compiles these files into itself as ":/..." paths; the light engine reads them as /res/...
//   node tools/leve/make-res.mjs <MuseScore source> <output dir> <Liberation fonts dir>
import { copyFileSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const [source, out, liberation] = process.argv.slice(2);
if (!source || !out || !liberation) {
  console.error('usage: node make-res.mjs <MuseScore source> <output dir> <Liberation fonts dir>');
  process.exit(1);
}

const engraving = join(source, 'src/engraving');
const lists = [
  join(engraving, 'engraving.qrc'),
  ...readdirSync(join(engraving, 'data/fonts'))
    .filter((name) => name.endsWith('.qrc'))
    .map((name) => join(engraving, 'data/fonts', name)),
];

let files = 0;
let bytes = 0;
for (const list of lists) {
  const xml = readFileSync(list, 'utf8');
  for (const [, alias, path] of xml.matchAll(/<file(?:\s+alias="([^"]+)")?\s*>([^<]+)<\/file>/g)) {
    const from = resolve(dirname(list), path.trim());
    const to = join(out, alias ?? path.trim());
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(from, to);
    files += 1;
    bytes += readFileSync(from).length;
  }
}
// The articulation profiles playback reads (src/framework/mpe/CMakeLists.txt: qt_add_resources, prefix /mpe).
const mpe = join(source, 'src/framework/mpe/resources');
for (const name of readdirSync(mpe).filter((file) => file.endsWith('.json'))) {
  const to = join(out, 'mpe/resources', name);
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(join(mpe, name), to);
  files += 1;
  bytes += readFileSync(join(mpe, name)).length;
}
// The tables of Qt's codecs, for the Overture import's character set (items L4b4 and L4m, tools/leve/qt-codec-tables.mjs).
const codecs = resolve(import.meta.dirname, 'engine/codecs');
for (const name of readdirSync(codecs).filter((file) => file.endsWith('.bin'))) {
  mkdirSync(join(out, 'codecs'), { recursive: true });
  copyFileSync(join(codecs, name), join(out, 'codecs', name));
  files += 1;
  bytes += readFileSync(join(codecs, name)).length;
}
// Liberation Sans and Liberation Serif, for Arial and Times New Roman (item L2j; tools/leve/setup.sh downloads them),
// with their licence (SIL OFL 1.1, in Debian's copyright file).
mkdirSync(join(out, 'fonts/liberation'), { recursive: true });
for (const name of readdirSync(liberation).filter((file) => /^LiberationS(ans|erif)-.*\.ttf$|^copyright$/.test(file))) {
  copyFileSync(join(liberation, name), join(out, 'fonts/liberation', name));
  files += 1;
  bytes += readFileSync(join(liberation, name)).length;
}
console.log(`${files} files,${(bytes / 1e6).toFixed(1)} MB, in ${out}`);
