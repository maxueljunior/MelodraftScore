// Item L42: draws with our engine the pages compassos_make.py wrote: <page>.mscz and <page>/page-1.png. A line that pages.json
// leaves partly free ends in a horizontal frame, as the short lines of a book of exercises do.
//   node tools/leve/conversao/compassos_draw.mjs <the folder of compassos_make.py> [page...]
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { startEngine } from '../engine.mjs';

const [folder, ...only] = process.argv.slice(2);
const pages = JSON.parse(readFileSync(join(folder, 'pages.json'), 'utf8'));
const leve = await startEngine({});
for (const [name, { lines, hidden }] of Object.entries(pages)) {
  if (only.length && !only.includes(name)) continue;
  leve.open(join(folder, `${name}.musicxml`));
  if (leve.call('leve_save_mscz', 'number', ['string'], ['/work/page.mscz']) !== 1) throw new Error(`${name}: not saved`);
  const files = unzipSync(leve.engine.FS.readFile('/work/page.mscz'));
  const score = Object.keys(files).find((file) => file.endsWith('.mscx'));
  let line = 0;
  let left = lines[0].measures;
  const text = strFromU8(files[score]).replace(/<Measure[ >][\s\S]*?<\/Measure>/g, (measure) => {
    if (line >= lines.length || --left) return measure;
    const { free } = lines[line];
    left = lines[++line]?.measures ?? Infinity;
    if (!free) return measure;
    const next = line < lines.length ? '<LayoutBreak><subtype>line</subtype></LayoutBreak>' : '';
    // (in staff spaces: a line has about 100)
    return `${measure.replace(/<LayoutBreak>[\s\S]*?<\/LayoutBreak>/g, '')}<HBox><width>${Math.round(free * 100)}</width>${next}</HBox>`;
  });
  // (L62: the importer loses show-number="none", and the number would be drawn again)
  const plain = (tuplet) => (tuplet.includes('<Number>') ? tuplet : tuplet.replace('<Tuplet>', '<Tuplet><numberType>2</numberType><bracketType>2</bracketType>'));
  files[score] = strToU8(hidden ? text.replace(/<Tuplet>[\s\S]*?<\/Tuplet>/g, plain) : text);
  writeFileSync(join(folder, `${name}.mscz`), zipSync(files));
  const drawn = spawnSync(process.execPath, ['tools/leve/render.mjs', join(folder, `${name}.mscz`), join(folder, name), '--png', '--pages', '1'], { encoding: 'utf8' });
  if (drawn.status) throw new Error(drawn.stderr);
  console.log(name, JSON.parse(drawn.stdout.trim().split('\n').find((l) => l.startsWith('{'))).pages, 'pages');
}
