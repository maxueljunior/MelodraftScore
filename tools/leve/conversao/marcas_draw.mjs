// Item L35: pages of real scores with what is printed round the notes (dynamics, hairpins, articulations), to measure marcas.
// The scores are the OpenScore project's (CC0: github.com/OpenScore/StringQuartets and /Lieder), as .mscx files.
//   node tools/leve/conversao/marcas_draw.mjs <folder> [name...]
// <folder>/pages.json: { name: { score: 'sq01.mscx', font: 'Leland', seed: 1, least: 8 } }. For each: one page with at least so
// many marks, chosen by the seed, as <name>.pdf, <name>.mscz (the whole score), <name>.musicxml (the whole score too) and, in
// drawn.json, its page and its measures (from, to). The .musicxml has no mark which the score hides: it is not on the page.
//   node tools/leve/conversao/marcas_draw.mjs <folder> --references [name...]      only the .musicxml of those drawn, again
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { cacheDir, startEngine } from '../engine.mjs';
import { exportPages } from '../../../leve/src/exportPages.ts';
import { HarfBuzz } from '../../../leve/src/hb.ts';

const [folder, ...rest] = process.argv.slice(2);
const again = rest.includes('--references');
const only = rest.filter((one) => one !== '--references');
const { default: createHb } = await import(pathToFileURL(join(cacheDir, 'hb/leve_hb.mjs')).href);
const hb = await HarfBuzz.load(createHb);
const told = join(folder, 'drawn.json');
const drawn = existsSync(told) ? JSON.parse(readFileSync(told, 'utf8')) : {};
for (const [name, { score, font, seed, least = 8 }] of Object.entries(JSON.parse(readFileSync(join(folder, 'pages.json'), 'utf8')))) {
  if (only.length ? !only.includes(name) : !!drawn[name] !== again) continue;
  const leve = await startEngine({ quiet: true });
  const call = (f, ...args) => {
    if (leve.call(f, 'number', args.map((a) => (typeof a === 'number' ? 'number' : 'string')), args) !== 1) throw new Error(`${name}: ${f}`);
  };
  const exported = () => {
    call('leve_export', '/work/out.musicxml', 'musicxml', 1, 0);
    return leve.engine.FS.readFile('/work/out.musicxml', { encoding: 'utf8' });
  };
  const reference = () => {
    const files = unzipSync(readFileSync(join(folder, `${name}.mscz`)));
    const main = Object.keys(files).find((one) => one.endsWith('.mscx') && !one.includes('/'));
    files[main] = strToU8(strFromU8(files[main]).replace(/\s*<(Articulation|Dynamic|Fermata)>(?:(?!<\/\1>)[\s\S])*<\/\1>|\s*<Spanner type="HairPin">\s*<HairPin>[\s\S]*?<\/Spanner>/g,
      (one) => (/<visible>0<\/visible>/.test(one) ? '' : one)));
    const shown = join(folder, `${name}.shown.mscz`);
    writeFileSync(shown, zipSync(files));
    leve.open(shown);
    writeFileSync(join(folder, `${name}.musicxml`), exported());
    unlinkSync(shown);
  };
  if (again) {
    reference();
    console.log(name, 'its reference again');
    continue;
  }
  leve.open(join(folder, score));
  call('leve_save_mscz', '/work/page.mscz');
  const files = unzipSync(leve.engine.FS.readFile('/work/page.mscz'));
  const style = Object.keys(files).find((one) => one.endsWith('.mss'));
  let its = strFromU8(files[style]);
  for (const [key, value] of Object.entries({ musicalSymbolFont: font, musicalTextFont: `${font} Text` })) {
    its = its.replace(new RegExp(`\\s*<${key}>[^<]*</${key}>`), '').replace('</Style>', `<${key}>${value}</${key}>\n</Style>`);
  }
  files[style] = strToU8(its);
  const file = join(folder, `${name}.mscz`);
  writeFileSync(file, zipSync(files));
  leve.open(file);
  const xml = exported();
  // where each page begins, and how many marks are on it
  const parts = [...xml.matchAll(/<part\s[^>]*>([\s\S]*?)<\/part>/g)].map(([, part]) => part.match(/<measure\b[\s\S]*?<\/measure>/g));
  const firsts = [0, ...parts[0].flatMap((measure, i) => (i && /<print[^>]*new-page="yes"/.test(measure) ? [i] : []))];
  const marks = firsts.map((from, i) => parts.flatMap((part) => part.slice(from, firsts[i + 1])).join('')
    .match(/<dynamics\b|<wedge type="(?:cresc|dim)|<(?:staccato|accent|tenuto|strong-accent|staccatissimo|fermata)\b/g)?.length ?? 0);
  const pages = marks.flatMap((count, i) => (count >= least ? [i] : []));
  if (!pages.length || firsts.length > leve.pageCount()) {
    console.log(name, 'left out:', firsts.length, 'of', leve.pageCount(), 'pages', marks);
    continue;
  }
  const page = pages[(seed * 7919) % pages.length];
  const at = page + leve.pageCount() - firsts.length; // (a page with the title only comes before the first measure)
  const source = {
    pageCount: 1,
    page: () => JSON.parse(leve.pageJson(at)),
    svgPage: () => JSON.parse(leve.pageSvgJson(at)),
    faceFile: (family, bold, italic, type) => leve.fontFile({ family, bold, italic, type }),
    fontBytes: (one) => readFileSync(join(cacheDir, 'res', one)),
  };
  const [pdf] = await exportPages('pdf', source, hb, { name, title: '' });
  writeFileSync(join(folder, `${name}.pdf`), pdf.bytes);
  drawn[name] = { page: at + 1, pages: leve.pageCount(), measures: [firsts[page], firsts[page + 1] ?? parts[0].length], marks: marks[page] };
  reference();
  writeFileSync(told, JSON.stringify(drawn, null, 1));
  console.log(name, JSON.stringify(drawn[name]));
}
