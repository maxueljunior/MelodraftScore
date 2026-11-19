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
// 6. Making and editing parts (item L7a): Open all, the dialog's Duplicate, Create new part, Rename and Delete, and
//    Reset, as the prototype's item 5d did them in the real app, give the files the real app saved, byte for byte.
// 7. Undo and redo (item L7c): undoing each of those flows saves the file of before it, redoing it the file of after
//    it, the undo stack names each change, and the file opened again with it all done again is the same.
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

// Letter paper, as on the computer where the desktop made the files compared (a part made gets the default page size)
const leve = await startEngine({ quiet: true, letter: true });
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

// 6. Making and editing parts (item L7a): the flows of the prototype's item 5d (docs/EVIDENCE.md, "The basic editor,
// part 4: parts"), done here with the engine's functions, give the files the real app 4.7.6 saved after the same
// clicks: each entry byte for byte (the thumbnail apart: the engine writes back the file's own).
const call6 = (name, types, args) => call(name, 'number', types, args);
const rowsNow = () => parts().dialog.map((row) => row.name);
function rowOf(name) {
  const row = parts().dialog.findIndex((r) => r.name === name);
  if (row < 0) throw new Error(`no row ${name}: ${JSON.stringify(rowsNow())}`);
  return row;
}
// What differs on its own, whatever the parts: each element's <eid> (random, also between two saves of the desktop),
// the place of the thumbnail in META-INF/container.xml (L6a), and the two empty meta tags the desktop adds to a file
// without them when it reads it (NotationProject::doLoad reads the cloud tags with std::map's operator[]: item L6n).
const KNOWN_L6N = /^ *<metaTag name="(audioComUrl|sourceRevisionId)"><\/metaTag>\n/gm;
function normalized(entry, bytes) {
  let text = bytes.toString('utf8');
  if (entry.endsWith('.mscx')) text = text.replace(/<eid>[^<]*<\/eid>/g, '<eid/>');
  if (entry === 'META-INF/container.xml') text = text.split('\n').sort().join('\n');
  return text;
}
function compareSaved(label, savedPath, realFile) {
  const mine = unzip(engine.FS.readFile(savedPath));
  const theirs = unzip(readFileSync(resolve(root, realFile)));
  const names = [...new Set([...Object.keys(mine), ...Object.keys(theirs)])].filter((e) => !e.startsWith('Thumbnails/')).sort();
  let known = 0;
  const different = names.filter((e) => {
    if (!mine[e] || !theirs[e]) return true;
    if (Buffer.compare(mine[e], theirs[e]) === 0) return false;
    const a = normalized(e, mine[e]);
    const b = normalized(e, theirs[e]);
    if (a === b) return false;
    if (a.replace(KNOWN_L6N, '') === b.replace(KNOWN_L6N, '')) {
      known += 1;
      console.log(`    known (item L6n): ${e} without the desktop's empty audioComUrl and sourceRevisionId meta tags`);
      return false;
    }
    return true;
  });
  if (different.length) {
    for (const entry of different) {
      const why = !mine[entry] ? 'only in the desktop’s' : !theirs[entry] ? 'only here' : `${mine[entry].length} bytes here, ${theirs[entry].length} there`;
      fail(`${label}: ${entry} differs from ${basename(realFile)} (${why})`);
    }
  } else {
    console.log(`  ${label}: the ${names.length} entries the same as ${basename(realFile)}${known ? ` (${known} known)` : ''} (the <eid>s apart)`);
  }
}
console.log('making and editing parts (item L7a)');
{
  const wizard = resolve(root, 'tests/fixtures/editor/real-wizard.mscz');
  // "Open all": the Parts button, Open all
  leve.open(wizard);
  call6('leve_parts_load', [], []);
  call6('leve_parts_open_rows', ['string'], [parts().dialog.map((_, i) => i).join(',')]);
  call6('leve_save_mscz', ['string'], ['/work/real-wizard.mscz']);
  compareSaved('Open all', '/work/real-wizard.mscz', 'tests/fixtures/editor/real-parts-openall.mscz');

  // "The dialog": Flute's … > Duplicate, named "Flauta 2"; Create new part, "Vazia"; Piano's … > Rename, "Teclado";
  // Flauta 2's … > Delete answered No (nothing); Vazia's … > Delete (empty: no question); Flauta 2, Open selected
  leve.open(wizard);
  call6('leve_parts_load', [], []);
  const copyRow = call6('leve_part_duplicate', ['number', 'string'], [rowOf('Flute'), '(copy)']);
  if (rowsNow()[copyRow] !== 'Flute (copy)') fail(`Duplicate: ${JSON.stringify(rowsNow())}`);
  if (call6('leve_part_rename', ['number', 'string'], [copyRow, 'Flauta 2']) !== 1) fail('renaming the copy did not change the score');
  const newRow = call6('leve_part_create', ['string'], ['Part']);
  if (rowsNow()[newRow] !== 'Part' || newRow !== rowsNow().length - 1) fail(`Create new part: ${JSON.stringify(rowsNow())}`);
  if (call6('leve_part_rename', ['number', 'string'], [newRow, 'Vazia']) !== 1) fail('renaming the new part did not change the score');
  if (call6('leve_part_rename', ['number', 'string'], [rowOf('Piano'), 'Teclado']) !== 2) fail('renaming Piano (not made yet) changed the score');
  if (call6('leve_part_rename', ['number', 'string'], [rowOf('Teclado'), 'flauta 2']) !== 0) fail('a name another row has, in another case, was taken');
  const empty = parts().dialog[rowOf('Vazia')];
  if (!empty.empty || !empty.custom || !empty.inited) fail(`Vazia: ${JSON.stringify(empty)}`);
  call6('leve_part_remove', ['number'], [rowOf('Vazia')]);
  const rows = rowsNow();
  if (!same(rows, ['Flute', 'Flauta 2', 'Teclado'])) fail(`the dialog's rows ${JSON.stringify(rows)}`);
  call6('leve_parts_open_rows', ['string'], [String(rowOf('Flauta 2'))]);
  const after = parts();
  if (after.view !== 0 || after.excerpts.length !== 1 || after.excerpts[0].name !== 'Flauta 2') fail(`after Open selected: ${JSON.stringify(after)}`);
  call6('leve_save_mscz', ['string'], ['/work/real-wizard.mscz']);
  compareSaved('The dialog', '/work/real-wizard.mscz', 'tests/fixtures/editor/real-parts-dialog.mscz');
  // Opened again, the rows are sorted again: the part the user made at the end
  call6('leve_parts_load', [], []);
  if (!same(rowsNow(), ['Flute', 'Teclado', 'Flauta 2'])) fail(`the dialog opened again: ${JSON.stringify(rowsNow())}`);

  // "Opened again, Reset": real-parts-edit.mscz, the Parts button, Flute's … > Reset answered Yes, Close, the Flute tab
  leve.open(resolve(root, 'tests/fixtures/editor/real-parts-edit.mscz'));
  call6('leve_parts_load', [], []);
  const flute = parts().dialog[rowOf('Flute')];
  if (!flute.inited || flute.custom || flute.empty) fail(`Flute: ${JSON.stringify(flute)}`);
  call6('leve_part_reset', ['number'], [rowOf('Flute')]);
  const reset = parts();
  // The tabs keep their order; the file's has the part reset at the end
  if (!same(reset.excerpts.map((p) => [p.name, p.open, p.file]), [['Flute', true, 1], ['Piano', false, 0]])) fail(`after Reset: ${JSON.stringify(reset.excerpts)}`);
  call6('leve_view', ['number'], [0]);
  if (!call('leve_page_count', 'number')) fail('the part reset has no pages');
  call6('leve_save_mscz', ['string'], ['/work/real-parts-edit.mscz']);
  compareSaved('Reset', '/work/real-parts-edit.mscz', 'tests/fixtures/editor/real-parts-reset.mscz');
}

// 7. Undo and redo (item L7c): after each flow of part 6, Edit > Undo back to the start saves the file saved before
// the flow, and Redo to the end the file saved after it (the one compared with the real app above); the undo stack
// names each change as the desktop's Edit menu does, and is clean only where the score was opened. And doing it all
// again on the file opened again (as the page does when a tab comes back) gives the same parts and the same file.
console.log('undo and redo of the parts (item L7c)');
{
  const save = () => {
    // One name for every save: the main .mscx inside is named after the file
    call6('leve_save_mscz', ['string'], ['/work/undo.mscz']);
    return unzip(engine.FS.readFile('/work/undo.mscz'));
  };
  const stack = () => {
    const { undo, redo, index, clean } = parts();
    return { undo, redo, index, clean };
  };
  /** The entries of two saved files that differ (the <eid>s and the thumbnail apart). */
  const differing = (a, b) =>
    [...new Set([...Object.keys(a), ...Object.keys(b)])]
      .filter((e) => !e.startsWith('Thumbnails/'))
      .filter((e) => !a[e] || !b[e] || (Buffer.compare(a[e], b[e]) !== 0 && normalized(e, a[e]) !== normalized(e, b[e])));
  function sameFile(label, mine, theirs) {
    const different = differing(mine, theirs);
    if (different.length) fail(`${label}: ${different.join(', ')} differ`);
    else console.log(`  ${label}: the same file (${Object.keys(mine).length} entries)`);
  }
  /** Undoes (or redoes) every change, checking each name on the way; returns the names. */
  function walk(redo) {
    const names = [];
    while (call6('leve_undo', ['number'], [redo ? 0 : 1]) === 1) names.push(redo ? stack().undo : stack().redo);
    return names;
  }

  const flows = [
    {
      label: 'Open all',
      file: 'tests/fixtures/editor/real-wizard.mscz',
      run: () => {
        call6('leve_parts_load', [], []);
        call6('leve_parts_open_rows', ['string'], [parts().dialog.map((_, i) => i).join(',')]);
      },
      names: ['Add/remove parts'],
    },
    {
      label: 'The dialog',
      file: 'tests/fixtures/editor/real-wizard.mscz',
      run: () => {
        call6('leve_parts_load', [], []);
        const copyRow = call6('leve_part_duplicate', ['number', 'string'], [rowOf('Flute'), '(copy)']);
        call6('leve_part_rename', ['number', 'string'], [copyRow, 'Flauta 2']);
        const newRow = call6('leve_part_create', ['string'], ['Part']);
        call6('leve_part_rename', ['number', 'string'], [newRow, 'Vazia']);
        call6('leve_part_rename', ['number', 'string'], [rowOf('Piano'), 'Teclado']);
        call6('leve_part_remove', ['number'], [rowOf('Vazia')]);
        call6('leve_parts_open_rows', ['string'], [String(rowOf('Flauta 2'))]);
      },
      names: ['Add/remove parts', 'Rename part', 'Add/remove parts', 'Rename part', 'Add/remove parts'],
    },
    {
      label: 'Reset',
      file: 'tests/fixtures/editor/real-parts-edit.mscz',
      run: () => {
        call6('leve_parts_load', [], []);
        call6('leve_part_reset', ['number'], [rowOf('Flute')]);
        call6('leve_view', ['number'], [0]);
      },
      // Undone, Flute's own part comes back with a new notation (MasterNotation::updateExcerpts): its mute and solo
      // as initNotationSoloMuteState gives them, which in this file are the file's own
      names: ['Reset part'],
    },
  ];
  for (const flow of flows) {
    leve.open(resolve(root, flow.file));
    const start = stack();
    if (!same(start, { undo: null, redo: null, index: 0, clean: true })) fail(`${flow.label}: the stack when opened ${JSON.stringify(start)}`);
    const before = save();
    flow.run();
    const after = save();
    const done = parts();
    if (done.clean || done.index !== flow.names.length || done.undo !== flow.names.at(-1)) fail(`${flow.label}: the stack after it ${JSON.stringify(stack())}`);
    const undone = walk(false);
    if (!same(undone, [...flow.names].reverse())) fail(`${flow.label}: undone ${JSON.stringify(undone)}, not ${JSON.stringify([...flow.names].reverse())}`);
    const back = stack();
    if (!same(back, { undo: null, redo: flow.names[0], index: 0, clean: true })) fail(`${flow.label}: the stack undone ${JSON.stringify(back)}`);
    if (parts().view !== -1 && !parts().excerpts[parts().view]) fail(`${flow.label}: the part shown is gone`);
    sameFile(`${flow.label}, undone`, save(), before);
    const redone = walk(true);
    if (!same(redone, flow.names)) fail(`${flow.label}: redone ${JSON.stringify(redone)}`);
    const end = parts();
    if (end.clean || end.redo !== null || end.index !== flow.names.length) fail(`${flow.label}: the stack redone ${JSON.stringify(stack())}`);
    if (!same(end.excerpts.map((p) => p.name).sort(), done.excerpts.map((p) => p.name).sort())) fail(`${flow.label}: the parts redone ${JSON.stringify(end.excerpts)}`);
    sameFile(`${flow.label}, redone`, save(), after);

    // Half undone, then the file opened again and everything done again in the same order: the same parts, stack and file
    call6('leve_undo', ['number'], [1]);
    const half = { parts: parts(), file: save() };
    leve.open(resolve(root, flow.file));
    flow.run();
    walk(false);
    walk(true);
    call6('leve_undo', ['number'], [1]);
    const again = parts();
    if (!same(again, half.parts)) fail(`${flow.label}: done again, the parts ${JSON.stringify(again)}, not ${JSON.stringify(half.parts)}`);
    sameFile(`${flow.label}, done again on the file opened again`, save(), half.file);
  }
}

console.log(failures ? `${failures} check(s) failed` : 'all parts checks passed');
process.exit(failures ? 1 : 0);
