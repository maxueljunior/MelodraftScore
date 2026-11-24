// Checks File > Export > SVG against the desktop app's file, byte for byte (item L6l): each score is exported by
// exportPages.ts in Node, as the page exports it, and each page's file is compared with the desktop's
// (`MuseScore4.exe -o <dir>/<name>.svg <score>`, which writes <name>-1.svg, <name>-2.svg…).
//   node tools/leve/check-svg.mjs --real <dir> [score ...] [--out dir] [--show N] [--no-ft]
// Prints, per page, whether the files are equal and, if not, how many lines differ and the first ones (--show, 3
// by default), cut where they part.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { cacheDir, startEngine } from './engine.mjs';
import { HarfBuzz } from '../../leve/src/hb.ts';
import { FreeType } from '../../leve/src/ft.ts';
import { exportPages } from '../../leve/src/exportPages.ts';
import { displayNameOf } from '../../leve/src/scoreVersion.ts';

const root = resolve(fileURLToPath(import.meta.url), '../../..');
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i < 0 ? fallback : args.splice(i, 2)[1];
};
const realDir = flag('--real', null);
const outDir = flag('--out', join(cacheDir, 'check-svg'));
const show = Number(flag('--show', '3'));
if (!realDir) {
  console.error('usage: node tools/leve/check-svg.mjs --real <dir> [score ...]');
  process.exit(2);
}
const scores = args.filter((a) => !a.startsWith('--'));
if (!scores.length) scores.push(join(root, 'tests/fixtures/canvas/triumph.mscz'));
mkdirSync(outDir, { recursive: true });

const resDir = join(cacheDir, 'res');
const leve = await startEngine({ quiet: true });
const { default: createHb } = await import(pathToFileURL(join(cacheDir, 'hb/leve_hb.mjs')).href);
const hb = await HarfBuzz.load(createHb);
// FreeType for the glyphs' points, as the page loads it to export an SVG (item L6l2); --no-ft for HarfBuzz's.
const noFt = args.includes('--no-ft');
const { default: createFt } = await import(pathToFileURL(join(cacheDir, 'hb/leve_ft.mjs')).href);
const ft = noFt ? undefined : await FreeType.load(createFt);

/** Where two lines part, with some of what comes before. */
function cut(a, b) {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  const from = Math.max(0, i - 40);
  return [`  app:   …${b.slice(from, i + 80)}`, `  light: …${a.slice(from, i + 80)}`];
}

let pagesEqual = 0;
let pagesAll = 0;
let allLines = 0;
let allSame = 0;
for (const scorePath of scores) {
  const name = basename(scorePath).replace(/\.[^.]+$/, '');
  leve.open(scorePath);
  const count = leve.pageCount();
  const pages = Array.from({ length: count }, (_, i) => JSON.parse(leve.pageJson(i)));
  const source = {
    pageCount: count,
    page: (i) => pages[i],
    svgPage: (i) => JSON.parse(leve.pageSvgJson(i)),
    faceFile: (family, bold, italic, type) => leve.fontFile({ family, bold, italic, type }),
    fontBytes: (file) => readFileSync(join(resDir, file)),
  };
  // The title: MasterScore::name(), "reunion.mscz" for a score saved before MuseScore 4 (item L6l4)
  const file = basename(scorePath);
  const scoreName = await displayNameOf(file, new Uint8Array(readFileSync(scorePath)), file);
  const svgs = await exportPages('svg', source, hb, { name, scoreName }, ft);
  svgs.forEach((svg, i) => {
    const file = `${name}-${i + 1}.svg`;
    writeFileSync(join(outDir, file), svg.bytes);
    const realPath = join(realDir, file);
    pagesAll += 1;
    if (!existsSync(realPath)) {
      console.log(`${file}: no desktop file`);
      return;
    }
    const app = readFileSync(realPath, 'utf8');
    const light = Buffer.from(svg.bytes).toString('utf8');
    if (app === light) {
      pagesEqual += 1;
      allLines += app.split('\n').length;
      allSame += app.split('\n').length;
      console.log(`${file}: equal (${app.length} bytes)`);
      return;
    }
    const a = light.split('\n');
    const b = app.split('\n');
    const differ = [];
    for (let j = 0; j < Math.max(a.length, b.length); j += 1) if (a[j] !== b[j]) differ.push(j);
    // The same lines in another order: elements of the same stacking, which std::sort leaves in any order (libc++
    // here, the Microsoft STL there; L6f).
    const left = new Map();
    for (const l of a) left.set(l, (left.get(l) ?? 0) + 1);
    const missing = [];
    for (const l of b) {
      if (left.get(l)) left.set(l, left.get(l) - 1);
      else missing.push(l);
    }
    const extra = a.filter((l) => {
      if (!left.get(l)) return false;
      left.set(l, left.get(l) - 1);
      return true;
    });
    const sameLines = b.length - missing.length;
    allLines += b.length;
    allSame += sameLines;
    console.log(
      `${file}: ${differ.length} of ${b.length} lines differ in place; ${missing.length} of the app's not in the light version's ` +
        `(light ${a.length} lines, ${light.length} bytes; app ${app.length} bytes)`,
    );
    // Each line the app has and the light version not, against the light version's line of the same class nearest
    // in the file.
    const classOf = (l) => /^<(\w+)(?: class="([^"]*)")?/.exec(l)?.slice(1).join(' ') ?? '';
    for (const l of missing.slice(0, show)) {
      const k = classOf(l);
      const near = extra.filter((e) => classOf(e) === k).sort((x, y) => commonPrefix(y, l) - commonPrefix(x, l))[0] ?? '';
      console.log(` ${k}`);
      for (const c of cut(near, l)) console.log(c);
    }
  });
}
function commonPrefix(x, y) {
  let i = 0;
  while (i < x.length && x[i] === y[i]) i += 1;
  return i;
}
console.log(`${pagesEqual} of ${pagesAll} pages equal; ${allSame} of ${allLines} of the app's lines in the light version's files`);
