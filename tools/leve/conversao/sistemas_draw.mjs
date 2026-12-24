// Item L32: draws with our engine the pages sistemas_make.py wrote, each with the room between its systems that pages.json
// says (the engine's own is never less than 8.5 spaces; hymnals have half of it): <page>.mscz and <page>/page-1.png.
//   node tools/leve/conversao/sistemas_draw.mjs <the folder of sistemas_make.py> [page...]
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { startEngine } from '../engine.mjs';

const [folder, ...only] = process.argv.slice(2);
const pages = JSON.parse(readFileSync(join(folder, 'pages.json'), 'utf8'));
const leve = await startEngine({});
for (const [name, { between }] of Object.entries(pages)) {
  if (only.length && !only.includes(name)) continue;
  leve.open(join(folder, `${name}.musicxml`));
  if (leve.call('leve_save_mscz', 'number', ['string'], ['/work/page.mscz']) !== 1) throw new Error(`${name}: not saved`);
  const files = unzipSync(leve.engine.FS.readFile('/work/page.mscz'));
  const style = Object.keys(files).find((file) => file.endsWith('.mss'));
  const set = { enableVerticalSpread: 0, minSystemDistance: between / 10, maxSystemDistance: between / 10 + 0.5, hideInstrumentNameIfOneInstrument: 1 };
  let text = strFromU8(files[style]);
  for (const [key, value] of Object.entries(set)) {
    text = text.replace(new RegExp(`\\s*<${key}>[^<]*</${key}>`), '').replace('</Style>', `<${key}>${value}</${key}></Style>`);
  }
  files[style] = strToU8(text);
  writeFileSync(join(folder, `${name}.mscz`), zipSync(files));
  const drawn = spawnSync(process.execPath, ['tools/leve/render.mjs', join(folder, `${name}.mscz`), join(folder, name), '--png', '--pages', '1'], { encoding: 'utf8' });
  if (drawn.status) throw new Error(drawn.stderr);
  console.log(name, JSON.parse(drawn.stdout.trim().split('\n').find((line) => line.startsWith('{'))).pages, 'pages');
}
