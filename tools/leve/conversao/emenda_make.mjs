// Item L43c: long PDFs of ours, drawn by our engine, whose whole score is known, to prove how the parts of a long PDF are
// joined (leve/src/convertJoin.ts; docs/LEVE-REGISTRO.md, L43c). Writes <out>/<name>.pdf and <name>.ref.musicxml:
//   node tools/leve/conversao/emenda_make.mjs <out>
// - goldberg: the demo of 119 pages, with a meter for almost each of its 32 pieces (its first 40 pages are enough);
// - graca: a hymn for four in 9/8, over and over: from the second page on nothing prints the meter;
// - dawn: twelve parts, over and over;
// - cordas: a string quartet, over and over, whose second violin and viola are silent, and hidden, in the last quarter: from
//   the middle of a page on (which homr itself reads badly), and in cordas2 from the top of one.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { cacheDir, startEngine } from '../engine.mjs';
import { exportPages } from '../../../leve/src/exportPages.ts';
import { HarfBuzz } from '../../../leve/src/hb.ts';

const [out = '.cache/conversao/l43c/pdf'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const { default: createHb } = await import(pathToFileURL(join(cacheDir, 'hb/leve_hb.mjs')).href);
const hb = await HarfBuzz.load(createHb);
const leve = await startEngine({ quiet: true });
const demo = (name) => join(cacheDir, 'ms/demos', name);

async function keep(name) {
  const source = {
    pageCount: leve.pageCount(),
    page: (i) => JSON.parse(leve.pageJson(i)),
    svgPage: (i) => JSON.parse(leve.pageSvgJson(i)),
    faceFile: (family, bold, italic, type) => leve.fontFile({ family, bold, italic, type }),
    fontBytes: (file) => readFileSync(join(cacheDir, 'res', file)),
  };
  const [pdf] = await exportPages('pdf', source, hb, { name, title: name });
  writeFileSync(join(out, `${name}.pdf`), pdf.bytes);
  writeFileSync(join(out, `${name}.ref.musicxml`), leve.musicXml());
  console.log(name, leve.pageCount(), 'pages');
}

/** The score `times` times over: its signs (repeats, endings, breaks) left out, its last bar line only at the end. */
function over(xml, times, silent = [], page = false) {
  let part = -1;
  return xml.replace(/(<part [^>]*>)([\s\S]*?)<\/part>/g, (_, open, body) => {
    part += 1;
    const measures = body.match(/<measure [\s\S]*?<\/measure>/g).map((m) => m.replace(/<barline[\s\S]*?<\/barline>|<print[^>]*\/>|<print[\s\S]*?<\/print>/g, ''));
    let n = 0;
    const all = Array.from({ length: times }, (__, k) =>
      measures.map((m, i) => {
        n += 1;
        let copy = m.replace(/<measure [^>]*>/, `<measure number="${n}">`);
        if (k && !i) copy = copy.replace(/<(key|time|clef|staves|transpose|staff-details)\b[\s\S]*?<\/\1>/g, '');
        if (k) copy = copy.replace(/<direction\b[\s\S]*?<\/direction>/g, (d) => (/<metronome|<words/.test(d) ? '' : d));
        // (a dynamic, too, would keep the staff in sight)
        if (silent.includes(part) && k >= times * 0.75) copy = copy.replace(/<direction\b[\s\S]*?<\/direction>/g, '').replace(/<note\b[\s\S]*<\/note>/, '<note><rest measure="yes"/><duration>1</duration><voice>1</voice></note>');
        if (page && !i && k === Math.ceil(times * 0.75)) copy = copy.replace(/<measure [^>]*>/, '$&<print new-page="yes"/>');
        return copy;
      }));
    return `${open}${all.flat().join('')}</part>`;
  });
}

leve.open(demo('goldberg.mscz'));
await keep('goldberg');
for (const [name, file, times, silent, page] of [['graca', 'Amazing_grace.mscz', 13, []], ['dawn', 'Dawn.mscx', 3, []], ['cordas', 'Dynamic_Strings.mscx', 9, [1, 2]], ['cordas2', 'Dynamic_Strings.mscx', 9, [1, 2], true]]) {
  leve.open(demo(file));
  const path = join(out, `${name}.musicxml`);
  writeFileSync(path, over(leve.musicXml(), times, silent, page));
  leve.open(path);
  if (silent.length) {
    leve.call('leve_save_mscz', 'number', ['string'], ['/work/long.mscz']);
    const files = unzipSync(leve.engine.FS.readFile('/work/long.mscz'));
    for (const at of Object.keys(files)) {
      if (/\.ms(cx|s)$/.test(at)) files[at] = strToU8(strFromU8(files[at]).replace(/<hideEmptyStaves>0<\/hideEmptyStaves>/g, '').replace(/<Style>/, '<Style><hideEmptyStaves>1</hideEmptyStaves>'));
    }
    writeFileSync(path.replace('musicxml', 'mscz'), zipSync(files));
    leve.open(path.replace('musicxml', 'mscz'));
  }
  await keep(name);
}
