// Item L44b: draws with our engine the parts pausas_make.py wrote, with their multi-measure rests on: <name>.mscz, <name>.pdf
// and its pages as pictures, <name>/page-1.png and so on; and, before that, writes MuseScore's demos as MusicXML.
//   node tools/leve/conversao/pausas_draw.mjs demos|draw <the folder of pausas_make.py> [name...]
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { cacheDir, startEngine } from '../engine.mjs';
import { exportPages } from '../../../leve/src/exportPages.ts';
import { HarfBuzz } from '../../../leve/src/hb.ts';

const [what, folder, ...only] = process.argv.slice(2);
const leve = await startEngine({ quiet: true });
if (what === 'demos') {
  const demos = join(cacheDir, 'ms/demos');
  mkdirSync(join(folder, 'demos'), { recursive: true });
  for (const file of readdirSync(demos).filter((one) => /\.msc[xz]$/.test(one))) {
    leve.open(join(demos, file));
    writeFileSync(join(folder, 'demos', `${file.slice(0, -extname(file).length)}.musicxml`), leve.musicXml());
  }
} else {
  const scores = JSON.parse(readFileSync(join(folder, 'pages.json'), 'utf8'));
  const { default: createHb } = await import(pathToFileURL(join(cacheDir, 'hb/leve_hb.mjs')).href);
  const hb = await HarfBuzz.load(createHb);
  for (const [name, { old }] of Object.entries(scores)) {
    if (only.length && !only.includes(name)) continue;
    leve.open(join(folder, `${name}.musicxml`));
    if (leve.call('leve_save_mscz', 'number', ['string'], ['/work/page.mscz']) !== 1) throw new Error(`${name}: not saved`);
    const files = unzipSync(leve.engine.FS.readFile('/work/page.mscz'));
    const style = Object.keys(files).find((one) => one.endsWith('.mss'));
    const wanted = { createMultiMeasureRests: 1, ...(old && { oldStyleMultiMeasureRests: 1, mmRestOldStyleMaxMeasures: old }) };
    let text = strFromU8(files[style]);
    for (const [key, value] of Object.entries(wanted)) {
      text = text.replace(new RegExp(`\\s*<${key}>[^<]*</${key}>`), '').replace('</Style>', `<${key}>${value}</${key}>\n</Style>`);
    }
    files[style] = strToU8(text);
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
}
