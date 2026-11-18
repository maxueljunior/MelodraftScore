// Checks the parts (item L7 of docs/LEVE.md):
// 1. File > Parts lists the rows of the desktop app, in its order (PartListModel: the parts and the ones not made
//    yet, sortExcerpts), as MuseScore4.exe --score-parts-pdf named them for the same files (written below).
// 2. Each part opens (leve_parts_open), is laid out and has pages; the score's own pages do not change meanwhile.
// 3. Playing on a part, its own mute and solo are sent to the audio engine: what its file says
//    (Excerpts/<name>/audiosettings.json), or, for a part without its own folder (a file with its parts inside the
//    .mscx), MasterNotation::initNotationSoloMuteState (the other parts' tracks muted). On the score, the score's.
// 4. Saving writes each part's mute and solo as the desktop does: the file's own, byte for byte, and after the
//    mixer changes a part's, the change (and only in that part).
// 5. Opening a part moves it to the end of the parts (MasterNotation::setExcerpts), and the saved file has them so.
// With --real <dir> (the JSON files of `MuseScore4.exe --score-parts-pdf <score> -o <dir>/<name>.json`), also each
// part's PDF against the desktop's: the same pages, and the words and music symbols poppler finds (pdftotext -bbox)
// in the same places.
//   node tools/leve/check-parts.mjs [--real <dir>]   (poppler's pdftotext; PDFTOTEXT=<path> picks one)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { unzip } from './check-export.mjs';
import { cacheDir, startEngine } from './engine.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const realAt = args.indexOf('--real');
const realDir = realAt >= 0 ? args[realAt + 1] : null;

/** Each score, and the rows of its Parts dialog as the desktop app gives them (--score-parts-pdf, "parts"). */
const SCORES = [
  ['tests/fixtures/folders/real/parts-from-folder.mscz', ['Flute', 'Piano']],
  ['tests/fixtures/editor/real-parts-dialog.mscz', ['Flute', 'Piano', 'Flauta 2']],
  ['tests/fixtures/editor/real-parts-edit.mscz', ['Flute', 'Piano']],
  ['tests/fixtures/editor/real-parts-openall.mscz', ['Flute', 'Piano']],
  ['tests/fixtures/editor/real-parts-reset.mscz', ['Flute', 'Piano']],
  // MuseScore's own test (src/engraving/tests/parts_data): the parts inside the .mscx, without folders of their own
  // Its PDF differs from the desktop's in the score itself too (item L2i): reported, not failed.
  ['tests/fixtures/parts/part-all-parts.mscx', ['Alto (1)', 'Tenor (1)', 'Alto', 'Tenor'], 'L2i'],
];

const leve = await startEngine({ quiet: true });
const { call, engine } = leve;
const text = (pointer) => {
  if (!pointer) return null;
  const value = engine.UTF8ToString(pointer);
  call('leve_free', null, ['number'], [pointer]);
  return value;
};
const parts = () => JSON.parse(text(call('leve_parts', 'number')));
const dump = () => JSON.parse(text(call('leve_play_dump', 'number')));
/** Each track's mute and solo as sent to the audio engine: "partId/instrumentId" → [muted, solo]. */
const sentMutes = () => Object.fromEntries(dump().tracks.filter((track) => track.out).map((track) => [`${track.part}/${track.instrument}`, [track.out.muted, track.out.solo]]));

let failures = 0;
const fail = (message) => {
  failures += 1;
  console.log(`  FAIL ${message}`);
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

let hb = null;
let exportPages = null;
if (realDir) {
  ({ exportPages } = await import(pathToFileURL(join(root, 'leve/src/exportPages.ts')).href));
  const { HarfBuzz } = await import(pathToFileURL(join(root, 'leve/src/hb.ts')).href);
  const { default: createHb } = await import(pathToFileURL(join(cacheDir, 'hb/leve_hb.mjs')).href);
  hb = await HarfBuzz.load(createHb);
}
const outDir = join(cacheDir, 'check-parts');
mkdirSync(outDir, { recursive: true });

/** The pages shown now as a PDF, by the app's own writer (exportPages.ts). */
async function pdfOfShown(name) {
  const count = call('leve_page_count', 'number');
  const source = {
    pageCount: count,
    page: (i) => JSON.parse(leve.pageJson(i)),
    svgPage: (i) => JSON.parse(leve.pageSvgJson(i)),
    faceFile: (family, bold, italic, type) => leve.fontFile({ family, bold, italic, type }),
    fontBytes: (file) => readFileSync(join(cacheDir, 'res', file)),
  };
  const [pdf] = await exportPages('pdf', source, hb, { name, title: name });
  const path = join(outDir, `${name}.pdf`);
  writeFileSync(path, pdf.bytes);
  return path;
}

/** The words poppler reads from a PDF, page by page: [text, xMin, yMin, xMax, yMax] in points. */
function wordsOf(pdf) {
  const html = execFileSync(process.env.PDFTOTEXT || 'pdftotext', ['-bbox', pdf, '-']).toString();
  const pages = [];
  for (const page of html.split('<page ').slice(1)) {
    const words = [];
    for (const m of page.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g)) {
      words.push([m[5], Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])]);
    }
    pages.push(words);
  }
  return pages;
}

/** Each word of `theirs` matched to the nearest one of `mine` with the same text: how many there are, and the
 *  largest distance between the boxes' corners, in points. */
function compareWords(mine, theirs) {
  let matched = 0;
  let worst = 0;
  const missing = [];
  const left = [...mine];
  for (const word of theirs) {
    let best = -1;
    let bestDistance = Infinity;
    left.forEach((other, i) => {
      if (other[0] !== word[0]) return;
      const d = Math.max(Math.abs(other[1] - word[1]), Math.abs(other[2] - word[2]));
      if (d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    });
    if (best >= 0 && bestDistance < 5) {
      matched += 1;
      worst = Math.max(worst, bestDistance);
      left.splice(best, 1);
    } else {
      missing.push(word);
    }
  }
  return { matched, of: theirs.length, mine: mine.length, worst, missing, extra: left };
}

/** The pages shown, as a PDF, against the desktop's PDF of the same notation (base64). */
async function comparePdf(label, name, theirsBase64, known) {
  const theirsPath = join(outDir, `${label}-desktop.pdf`);
  writeFileSync(theirsPath, Buffer.from(theirsBase64, 'base64'));
  const minePath = await pdfOfShown(`${label}-light`);
  const theirs = wordsOf(theirsPath);
  const mine = wordsOf(minePath);
  if (theirs.length !== mine.length) fail(`${name}: ${mine.length} page(s), the desktop's ${theirs.length}`);
  theirs.forEach((words, page) => {
    const r = compareWords(mine[page] ?? [], words);
    const line = `    ${name}, PDF page ${page + 1}: ${r.matched} of the desktop's ${r.of} words in place (${r.mine} here), the farthest ${r.worst.toFixed(2)} pt away`;
    const show = (list) => list.map(([w, x, y]) => `${[...w].map((c) => c.codePointAt(0).toString(16)).join('+')}@${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    if ((r.matched !== r.of || r.mine !== r.of) && known) console.log(`    known (item ${known}): ${line.trim()}`);
    else if (r.matched !== r.of || r.mine !== r.of) fail(`${line.trim()}; the desktop's only: ${show(r.missing)}; here only: ${show(r.extra)}`);
    else console.log(line);
  });
}

for (const [file, rows, known] of SCORES) {
  const path = resolve(root, file);
  console.log(basename(file));
  leve.open(path);
  const zip = path.endsWith('.mscz') ? unzip(readFileSync(path)) : {};
  const mainPages = Array.from({ length: leve.pageCount() }, (_, i) => leve.pageJson(i));
  const mainMutes = sentMutes();
  let state = parts();

  // 1. The dialog's rows
  const names = state.dialog.map((row) => row.name);
  if (!same(names, rows)) fail(`Parts dialog: ${JSON.stringify(names)}, the desktop's ${JSON.stringify(rows)}`);
  else console.log(`  dialog: ${names.join(', ')} (${state.dialog.filter((row) => row.excerpt < 0).length} not made yet)`);
  // The score is shown; a part the file says is open (its <open>, read460) has its tab, as in the desktop.
  const openInFile = Object.keys(zip)
    .filter((entry) => /^Excerpts\/[^/]+\/[^/]+\.mscx$/.test(entry))
    .sort()
    .map((entry) => /<open>1<\/open>/.test(zip[entry].toString('utf8')));
  if (state.view !== -1) fail('a part is shown when the score opens');
  if (path.endsWith('.mscz') && !same(state.excerpts.map((part) => part.open), openInFile)) {
    fail(`open parts ${JSON.stringify(state.excerpts.map((part) => part.open))}, the file's ${JSON.stringify(openInFile)}`);
  }

  // 2 and 3. Each part, opened, then shown
  const fileNames = state.excerpts.map((_, i) => i);
  for (const index of fileNames) {
    const name = parts().excerpts[index].name;
    call('leve_view', 'number', ['number'], [index]);
    const count = call('leve_page_count', 'number');
    if (!count) fail(`${name}: no pages`);
    const mutes = sentMutes();
    // What the part's own file says, or the rule for a part without one
    // Its folder, Excerpts/<number>_<name, spaces as _>/ (Excerpt::updateFileName)
    const folder = Object.keys(zip).find(
      (entry) =>
        /^Excerpts\/[^/]+\/[^/]+\.mscx$/.test(entry) &&
        zip[entry.replace(/[^/]+\.mscx$/, 'audiosettings.json')] &&
        entry.split('/')[1].replace(/^\d+_/, '') === name.replace(/ /g, '_'),
    );
    let expected;
    if (folder) {
      const own = JSON.parse(zip[folder.replace(/[^/]+\.mscx$/, 'audiosettings.json')].toString('utf8'));
      expected = Object.fromEntries(own.tracks.map((track) => [`${track.partId}/${track.instrumentId}`, [track.soloMuteState.mute, track.soloMuteState.solo]]));
    } else {
      expected = null;
    }
    const tracks = Object.keys(mutes);
    if (expected) {
      const wrong = tracks.filter((track) => expected[track] && !same(mutes[track], expected[track]));
      if (wrong.length) fail(`${name}: mute and solo ${JSON.stringify(mutes)}, its file ${JSON.stringify(expected)}`);
      else console.log(`  ${name}: ${count} page(s); mute and solo as its file: ${tracks.map((t) => `${t} ${mutes[t][0] ? 'muted' : 'plays'}`).join(', ')}`);
    } else {
      // initNotationSoloMuteState: only the tracks of the part's own instruments play
      const playing = tracks.filter((track) => !mutes[track][0]);
      if (playing.length < 1 || playing.length === tracks.length) fail(`${name}: without a file of its own, ${JSON.stringify(mutes)}`);
      else console.log(`  ${name}: ${count} page(s); no file of its own, so the others muted: ${tracks.map((t) => `${t} ${mutes[t][0] ? 'muted' : 'plays'}`).join(', ')}`);
    }

    if (realDir && hb) {
      const real = JSON.parse(readFileSync(join(realDir, `${basename(file).replace(/\.\w+$/, '')}.json`), 'utf8'));
      const at = real.parts.indexOf(name);
      if (at < 0) {
        fail(`${name}: not in the desktop's parts`);
      } else {
        await comparePdf(`${basename(file)}-${index}`, name, real.partsBin[at], known);
      }
    }
  }
  call('leve_view', 'number', ['number'], [-1]);
  if (realDir && hb) {
    const real = JSON.parse(readFileSync(join(realDir, `${basename(file).replace(/\.\w+$/, '')}.json`), 'utf8'));
    await comparePdf(`${basename(file)}-score`, 'the score', real.scoreBin, known);
  }
  const mainAgain = Array.from({ length: leve.pageCount() }, (_, i) => leve.pageJson(i));
  if (!same(mainAgain, mainPages)) fail('the score\'s pages changed after its parts were shown');
  if (!same(sentMutes(), mainMutes)) fail('the score\'s mute and solo changed after its parts were shown');

  // 4. Saving writes each part's own file as it was, then a part's change
  if (path.endsWith('.mscz')) {
    leve.open(path);
    call('leve_save_mscz', 'number', ['string'], ['/work/saved.mscz']);
    const saved = unzip(engine.FS.readFile('/work/saved.mscz'));
    for (const entry of Object.keys(zip).filter((e) => /^Excerpts\/.*\/(audiosettings|viewsettings)\.json$/.test(e))) {
      if (!saved[entry] || Buffer.compare(saved[entry], zip[entry]) !== 0) fail(`saved ${entry} is not the file's`);
    }
    state = parts();
    const first = state.excerpts[0];
    call('leve_view', 'number', ['number'], [0]);
    const mixer = JSON.parse(text(call('leve_mixer', 'number')));
    const playingTrack = mixer.channels.find((channel) => channel.kind === 'instrument' && !channel.muted);
    call('leve_mixer_set', 'number', ['string', 'string', 'number'], [playingTrack.id, 'solo', 1]);
    call('leve_save_mscz', 'number', ['string'], ['/work/saved.mscz']);
    const changed = unzip(engine.FS.readFile('/work/saved.mscz'));
    const partEntries = Object.keys(changed).filter((e) => /^Excerpts\/.*\/audiosettings\.json$/.test(e)).sort();
    const changedEntries = partEntries.filter((e) => !zip[e] || Buffer.compare(changed[e], zip[e]) !== 0);
    const soloInPart = changedEntries.length === 1 && changed[changedEntries[0]].toString().includes('"solo": true');
    const scoreSame = Buffer.compare(changed['audiosettings.json'], saved['audiosettings.json']) === 0;
    if (!soloInPart || !scoreSame) fail(`solo on ${first.name}: changed ${JSON.stringify(changedEntries)}, the score's file ${scoreSame ? 'the same' : 'changed'}`);
    else console.log(`  solo in ${first.name}'s mixer: saved in ${changedEntries[0]} only`);

    // 5. Opening the first part moves it to the end, and the save numbers the parts so
    if (state.excerpts.length > 1) {
      leve.open(path);
      const before = parts().excerpts.map((part) => part.name);
      // A part already open stays where it is (PartListModel::openExcerpts skips it): closed first
      call('leve_part_close', 'number', ['number'], [0]);
      call('leve_parts_open', 'number', ['string'], ['0']);
      const after = parts().excerpts.map((part) => part.name);
      const expectedOrder = [...before.slice(1), before[0]];
      call('leve_save_mscz', 'number', ['string'], ['/work/saved.mscz']);
      const files = Object.keys(unzip(engine.FS.readFile('/work/saved.mscz'))).filter((e) => /^Excerpts\/[^/]+\/[^/]+\.mscx$/.test(e)).sort();
      if (!same(after, expectedOrder)) fail(`opening ${before[0]}: parts ${JSON.stringify(after)}`);
      else console.log(`  opening ${before[0]} moves it to the end: ${after.join(', ')}; saved as ${files.map((f) => f.split('/')[1]).join(', ')}`);
    }
  }
}

console.log(failures ? `${failures} check(s) failed` : 'all parts checks passed');
process.exit(failures ? 1 : 0);
