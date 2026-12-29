// Item L42c: draws with our engine the pages exercicios_make.py wrote: <name>.mscz, <name>.pdf and its pages as pictures. The
// numbers go where pages.json says (over the note, over the clef or before the staff), some lines end in a horizontal frame,
// as the short ones of a book of exercises do, and the measures have their numbers or not.
//   node tools/leve/conversao/exercicios_draw.mjs <the folder of exercicios_make.py> [name...]
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { cacheDir, startEngine } from '../engine.mjs';
import { exportPages } from '../../../leve/src/exportPages.ts';
import { HarfBuzz } from '../../../leve/src/hb.ts';

const [folder, ...only] = process.argv.slice(2);
const leve = await startEngine({ quiet: true });
const { default: createHb } = await import(pathToFileURL(join(cacheDir, 'hb/leve_hb.mjs')).href);
const hb = await HarfBuzz.load(createHb);
for (const [name, { lines, place, bars }] of Object.entries(JSON.parse(readFileSync(join(folder, 'pages.json'), 'utf8')))) {
  if (only.length && !only.includes(name)) continue;
  leve.open(join(folder, `${name}.musicxml`));
  if (leve.call('leve_save_mscz', 'number', ['string'], ['/work/page.mscz']) !== 1) throw new Error(`${name}: not saved`);
  const files = unzipSync(leve.engine.FS.readFile('/work/page.mscz'));
  const score = Object.keys(files).find((file) => file.endsWith('.mscx'));
  let line = 0;
  let left = lines[0].measures;
  const [first, ...staffs] = strFromU8(files[score]).split(/(?=<Staff id="2">\s*<)/);
  const text = first.replace(/<Measure[ >][\s\S]*?<\/Measure>/g, (measure) => {
    if (line >= lines.length || --left) return measure;
    const { free } = lines[line];
    left = lines[++line]?.measures ?? Infinity;
    if (!free) return measure;
    const next = line < lines.length ? '<LayoutBreak><subtype>line</subtype></LayoutBreak>' : '';
    return `${measure.replace(/<LayoutBreak>[\s\S]*?<\/LayoutBreak>/g, '')}<HBox><width>${Math.round(free * 100)}</width>${next}</HBox>`;
  }).replace(/<StaffText>[\s\S]*?<\/StaffText>/g, (one) => {
    const said = one.match(/<text>([\s\S]*?)<\/text>/)?.[1].replace(/<[^>]*>/g, '') ?? '';
    const [x, y] = place[said] ?? [0, 0];
    return x ? one.replace(/<offset [^>]*>/g, '').replace('<StaffText>', `<StaffText><offset x="${x}" y="${y}"/>${y ? '<autoplace>0</autoplace>' : ''}`) : one;
  });
  files[score] = strToU8([text, ...staffs].join(''));
  const style = Object.keys(files).find((one) => one.endsWith('.mss'));
  const wanted = { showMeasureNumber: bars === 'no' ? 0 : 1, measureNumberSystem: bars === 'every' ? 0 : 1, measureNumberInterval: 1 };
  let its = strFromU8(files[style]);
  for (const [key, value] of Object.entries(wanted)) its = its.replace(new RegExp(`\\s*<${key}>[^<]*</${key}>`), '').replace('</Style>', `<${key}>${value}</${key}>\n</Style>`);
  files[style] = strToU8(its);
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
