// Items L35b, L32b, L50, L51 and L61: draws with our engine the pages textos_make.py, escondidas_make.py, concerto_make.py, divididas_make.py or tablatura_make.py wrote
// (style: what else a page sets; tab: how a tablature is drawn; first: the number of its first measure; points: where the style puts something): <name>.mscz, <name>.pdf and its pages as pictures.
//   node tools/leve/conversao/textos_draw.mjs <the folder of textos_make.py> [name...]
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
for (const [name, { beside, bars, style: own, first = 1, points = {}, tab }] of Object.entries(JSON.parse(readFileSync(join(folder, 'pages.json'), 'utf8')))) {
  if (only.length && !only.includes(name)) continue;
  leve.open(join(folder, `${name}.musicxml`));
  if (leve.call('leve_save_mscz', 'number', ['string'], ['/work/page.mscz']) !== 1) throw new Error(`${name}: not saved`);
  const files = unzipSync(leve.engine.FS.readFile('/work/page.mscz'));
  const score = Object.keys(files).find((file) => file.endsWith('.mscx'));
  // (a book for the guitar has the fingering to the left of the head)
  if (beside) files[score] = strToU8(strFromU8(files[score]).replace(/<Fingering>(?!\s*<style>)/g, '<Fingering><style>guitar_fingering_lh</style>').replace(/(<Fingering><style>guitar_fingering_lh<\/style>[\s\S]*?)<placement>\w+<\/placement>/g, '$1'));
  if (first > 1) files[score] = strToU8(strFromU8(files[score]).replace(/<Measure[^>]*>/, `$&<noOffset>${first - 1}</noOffset>`));
  // (L61: a tablature of numbers only, as most are printed, unless it has stems; and how far apart its lines are)
  if (tab) {
    files[score] = strToU8(strFromU8(files[score]).replace(/<StaffType group="tablature">[\s\S]*?<\/StaffType>/g, (type) => {
      const spaced = type.replace(/<lineDistance>[^<]*/, `<lineDistance>${tab.distance}`);
      return tab.stems ? spaced : spaced.replace('<showRests>1</showRests>', '<showRests>0</showRests><stemless>1</stemless><timesig>0</timesig>');
    }));
  }
  const style = Object.keys(files).find((one) => one.endsWith('.mss'));
  const wanted = { showMeasureNumber: bars === 'no' ? 0 : 1, measureNumberSystem: bars === 'every' ? 0 : 1, measureNumberInterval: 1, ...own };
  let its = strFromU8(files[style]);
  for (const [key, value] of Object.entries(wanted)) its = its.replace(new RegExp(`\\s*<${key}>[^<]*</${key}>`), '').replace('</Style>', `<${key}>${value}</${key}>\n</Style>`);
  for (const [key, [x, y]] of Object.entries(points)) its = its.replace(new RegExp(`\\s*<${key} [^>]*/>`), '').replace('</Style>', `<${key} x="${x}" y="${y}"/>\n</Style>`);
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
