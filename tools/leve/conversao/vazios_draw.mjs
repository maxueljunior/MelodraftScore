// Item L44: draws with our engine the music vazios_make.py wrote: <name>.mscz, <name>.pdf and its pages as pictures,
// <name>/page-1.png and so on. The kind 'bare' loses the brace of its piano (its bar lines still go through both staves).
//   node tools/leve/conversao/vazios_draw.mjs <the folder of vazios_make.py> [name...]
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { cacheDir, startEngine } from '../engine.mjs';
import { exportPages } from '../../../leve/src/exportPages.ts';
import { HarfBuzz } from '../../../leve/src/hb.ts';

const [folder, ...only] = process.argv.slice(2);
const scores = JSON.parse(readFileSync(join(folder, 'pages.json'), 'utf8'));
const { default: createHb } = await import(pathToFileURL(join(cacheDir, 'hb/leve_hb.mjs')).href);
const hb = await HarfBuzz.load(createHb);
const leve = await startEngine({ quiet: true });
for (const [name, { kind }] of Object.entries(scores)) {
  if (only.length && !only.includes(name)) continue;
  leve.open(join(folder, `${name}.musicxml`));
  if (leve.call('leve_save_mscz', 'number', ['string'], ['/work/page.mscz']) !== 1) throw new Error(`${name}: not saved`);
  const files = unzipSync(leve.engine.FS.readFile('/work/page.mscz'));
  const edit = (end, change) => {
    const file = Object.keys(files).find((one) => one.endsWith(end));
    files[file] = strToU8(change(strFromU8(files[file])));
  };
  if (kind === 'bare') edit('.mscx', (score) => score.replace(/\s*<bracket type="1"[^>]*\/>/g, ''));
  const file = join(folder, `${name}.mscz`);
  writeFileSync(file, zipSync(files));
  leve.open(file);
  const source = {
    pageCount: leve.pageCount(),
    page: (i) => JSON.parse(leve.pageJson(i)),
    svgPage: (i) => JSON.parse(leve.pageSvgJson(i)),
    faceFile: (family, bold, italic, type) => leve.fontFile({ family, bold, italic, type }),
    fontBytes: (font) => readFileSync(join(cacheDir, 'res', font)),
  };
  const [pdf] = await exportPages('pdf', source, hb, { name, title: '' });
  writeFileSync(join(folder, `${name}.pdf`), pdf.bytes);
  const drawn = spawnSync(process.execPath, ['tools/leve/render.mjs', file, join(folder, name), '--png'], { encoding: 'utf8' });
  if (drawn.status) throw new Error(drawn.stderr);
  console.log(name, source.pageCount, 'pages');
}
