// Preferences > Score > "Style for parts" against the real app (item L3h of docs/LEVE.md). The parts of
// tests/fixtures/editor/real-wizard.mscz, which has none made yet, made by the engine with Parts > Open all
// (leve_parts_open_rows: MasterScore::initExcerpt), once with the engine started with a style for parts
// (tests/fixtures/import-options/MuseJazz.mss, as the page gives it) and once without, against the parts MuseScore
// Studio 4.7.6 made with the same line in MuseScore4.ini and without it (tools/leve/part-style-real.ps1 <dir>; its
// --score-parts-pdf and --score-parts make every part not made yet with the same initExcerpt). For each case and part:
// 1. its style as the engine saves it (Excerpts/<n>_<name>/<n>_<name>.mss), byte for byte with the desktop's part
//    (score_style.mss of --score-parts, MscSaver::exportPart);
// 2. its pages as a PDF (the app's writer, exportPages.ts), word by word with the desktop's PDF of it
//    (--score-parts-pdf), the words and music symbols poppler finds in the same places (pdf-words.mjs).
// And the style for parts changes the parts: the two cases differ, here and in the desktop.
//   node tools/leve/check-part-style.mjs <dir of part-style-real.ps1>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { unzip } from './check-export.mjs';
import { cacheDir, startEngine } from './engine.mjs';
import { compareWords, wordsOf } from './pdf-words.mjs';

const root = resolve(import.meta.dirname, '../..');
const [dir] = process.argv.slice(2);
if (!dir) {
  console.error('usage: node tools/leve/check-part-style.mjs <dir of part-style-real.ps1>');
  process.exit(2);
}
const wizard = join(root, 'tests/fixtures/editor/real-wizard.mscz');
const CASES = { none: undefined, musejazz: join(root, 'tests/fixtures/import-options/MuseJazz.mss') };

const { exportPages } = await import(pathToFileURL(join(root, 'leve/src/exportPages.ts')).href);
const { HarfBuzz } = await import(pathToFileURL(join(root, 'leve/src/hb.ts')).href);
const { default: createHb } = await import(pathToFileURL(join(cacheDir, 'hb/leve_hb.mjs')).href);
const hb = await HarfBuzz.load(createHb);
const outDir = join(cacheDir, 'check-part-style');
mkdirSync(outDir, { recursive: true });

let failures = 0;
const fail = (message) => {
  failures += 1;
  console.log(`  FAIL ${message}`);
};

const styles = {};
for (const [name, partStyle] of Object.entries(CASES)) {
  console.log(`${name}: ${partStyle ? 'style for parts MuseJazz.mss' : 'no style for parts'}`);
  // Letter paper, as on the computer where the desktop made the parts (a part made gets the default page size)
  const leve = await startEngine({ quiet: true, letter: true, partStyle });
  const { call, engine } = leve;
  const text = (pointer) => {
    const value = engine.UTF8ToString(pointer);
    call('leve_free', null, ['number'], [pointer]);
    return value;
  };
  const parts = () => JSON.parse(text(call('leve_parts', 'number')));
  leve.open(wizard);
  call('leve_parts_load', 'number');
  call('leve_parts_open_rows', 'number', ['string'], [parts().dialog.map((_, i) => i).join(',')]);
  call('leve_save_mscz', 'number', ['string'], ['/work/saved.mscz']);
  const saved = unzip(engine.FS.readFile('/work/saved.mscz'));

  const real = JSON.parse(readFileSync(join(dir, name, 'real-wizard-parts.json'), 'utf8'));
  const realPdfs = JSON.parse(readFileSync(join(dir, name, 'real-wizard.json'), 'utf8'));
  const excerpts = parts().excerpts;
  if (JSON.stringify(excerpts.map((part) => part.name).sort()) !== JSON.stringify([...real.parts].sort())) {
    fail(`parts ${JSON.stringify(excerpts.map((part) => part.name))}, the desktop's ${JSON.stringify(real.parts)}`);
  }
  styles[name] = {};
  for (const [index, part] of excerpts.entries()) {
    // 1. The style
    const entry = Object.keys(saved).find((e) => new RegExp(`^Excerpts/\\d+_${part.name.replace(/ /g, '_')}/[^/]+\\.mss$`).test(e));
    const theirs = unzip(Buffer.from(real.partsBin[real.parts.indexOf(part.name)], 'base64'))['score_style.mss'];
    styles[name][part.name] = saved[entry];
    if (!entry || !theirs || Buffer.compare(saved[entry], theirs) !== 0) {
      fail(`${part.name}: its style (${entry ?? 'none'}, ${saved[entry]?.length ?? 0} bytes) is not the desktop's (${theirs?.length ?? 0} bytes)`);
    } else {
      console.log(`  ${part.name}: its style the same as the desktop's, byte for byte (${theirs.length} bytes)`);
    }

    // 2. The pages
    call('leve_view', 'number', ['number'], [index]);
    const source = {
      pageCount: call('leve_page_count', 'number'),
      page: (i) => JSON.parse(leve.pageJson(i)),
      svgPage: (i) => JSON.parse(leve.pageSvgJson(i)),
      faceFile: (family, bold, italic, type) => leve.fontFile({ family, bold, italic, type }),
      fontBytes: (file) => readFileSync(join(cacheDir, 'res', file)),
    };
    const [pdf] = await exportPages('pdf', source, hb, { name: part.name, title: part.name });
    const minePath = join(outDir, `${name}-${part.name}-light.pdf`);
    const theirsPath = join(outDir, `${name}-${part.name}-desktop.pdf`);
    writeFileSync(minePath, pdf.bytes);
    writeFileSync(theirsPath, Buffer.from(realPdfs.partsBin[realPdfs.parts.indexOf(part.name)], 'base64'));
    const mine = wordsOf(minePath);
    const desktop = wordsOf(theirsPath);
    if (mine.length !== desktop.length) fail(`${part.name}: ${mine.length} page(s), the desktop's ${desktop.length}`);
    desktop.forEach((words, page) => {
      const r = compareWords(mine[page] ?? [], words);
      const line = `${part.name}, PDF page ${page + 1}: ${r.matched} of the desktop's ${r.of} words in place (${r.mine} here), the farthest ${r.worst.toFixed(2)} pt away`;
      if (r.matched !== r.of || r.mine !== r.of) fail(line);
      else console.log(`  ${line}`);
    });
  }
}

// The style for parts changes the parts, here and in the desktop
for (const part of Object.keys(styles.none)) {
  if (!styles.musejazz[part] || Buffer.compare(styles.none[part], styles.musejazz[part]) === 0) fail(`${part}: the style for parts changed nothing`);
}
console.log(failures ? `${failures} failure(s)` : 'all the same as the desktop');
process.exit(failures ? 1 : 0);
