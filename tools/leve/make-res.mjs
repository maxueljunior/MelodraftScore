// Builds the engine's data folder (fonts, styles, instruments, articulation profiles) from MuseScore's Qt resource lists.
// The desktop app compiles these files into itself as ":/..." paths; the light engine reads them as /res/...
//   node tools/leve/make-res.mjs <MuseScore source> <output dir> <text fonts dir> [<text fonts dir> ...]
import { copyFileSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { copyBrailleTables } from './braille-tables.mjs';

const [source, out, ...textFonts] = process.argv.slice(2);
if (!source || !out || !textFonts.length) {
  console.error('usage: node make-res.mjs <MuseScore source> <output dir> <text fonts dir> [<text fonts dir> ...]');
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
// The liblouis tables of the Braille panel (item L3f, tools/leve/braille-tables.mjs), into braille/.
{
  const copied = copyBrailleTables(source, out);
  files += copied.files;
  bytes += copied.bytes;
}
// The free fonts the engine uses for Windows fonts (items L2j, L2k and L2l; tools/leve/setup.sh downloads them), and the
// fonts the web prototype falls back to that MuseScore's engraving resources have not got (item L2d: DejaVu Sans and
// Mono, the interface's icons, the video title's font), each folder as it is, into fonts/<folder>: the font files and
// their licences (the page never downloads a licence).
for (const dir of textFonts) {
  const to = join(out, 'fonts', basename(dir));
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(dir)) {
    copyFileSync(join(dir, name), join(to, name));
    files += 1;
    bytes += readFileSync(join(dir, name)).length;
  }
}
// Segoe UI's kerning for Selawik (item L2k2, tools/leve/segoe-kerning.mjs), next to Selawik's files.
{
  const table = resolve(import.meta.dirname, 'engine/fonts/segoe-kerning.txt');
  mkdirSync(join(out, 'fonts/selawik'), { recursive: true });
  copyFileSync(table, join(out, 'fonts/selawik/segoe-kerning.txt'));
  files += 1;
  bytes += readFileSync(table).length;
}
// The free fonts cut to the glyphs that draw a character of Segoe UI no piece of Selawik draws nearer (item L2k18,
// tools/leve/segoe-kerning.mjs: Noto Sans and Inter), with their licences, into fonts/segoe-parts.
{
  const parts = resolve(import.meta.dirname, 'engine/fonts/segoe-parts');
  mkdirSync(join(out, 'fonts/segoe-parts'), { recursive: true });
  for (const name of readdirSync(parts)) {
    copyFileSync(join(parts, name), join(out, 'fonts/segoe-parts', name));
    files += 1;
    bytes += readFileSync(join(parts, name)).length;
  }
}
console.log(`${files} files, ${(bytes / 1e6).toFixed(1)} MB, in ${out}`);
