// Checks what the engine writes (leve_export, item L6a of docs/LEVE.md):
// 1. Each score of compare-musicxml.mjs --fixtures and triumph, saved as .mscz and as an uncompressed .mscx folder,
//    then opened again, exports the same MusicXML as the score itself: the save keeps the whole score.
// 2. The .mxl holds the same MusicXML as the .musicxml (only compressed), and the .mxl and .musicxml files open again.
// 3. The MIDI files of tests/fixtures/playback that the desktop app exported (MuseScore4.exe -o, kept in
//    tests/fixtures/midi): the engine's MIDI file of the same score, byte for byte, and note for note
//    (pitch, start, length, channel, velocity) when the bytes differ.
// 4. LRC and MEI (item L6d), against MuseScore's own tests: each score of src/importexport/lyricsexport/tests gives
//    its reference .lrc, simple and enhanced, byte for byte; each .mei of src/importexport/mei/tests, opened and
//    exported again without the layout (as MeiWriter::writeScore in the test), gives the same .mei but for the
//    export's date. The MEI files that do not are listed (`--mei` lists each one's first lines that differ).
//    MNX: each score of src/importexport/mnx/tests/data/mscx_reference_examples (MuseScore's import of the W3C
//    examples) exports, and the JSON reads back with the parts, measures and events of the W3C example it came from.
//    (The module's own test is a round trip through the MNX import, which the engine does not have yet: item L4c.)
// 5. Braille (item L6h): each score of src/braille/tests/data gives its reference .brf, byte for byte
//    (braille_tests.cpp). `--brf` shows the lines of the ones that do not.
// 6. An uncompressed folder the desktop app saved, opened as the page opens one (item L6e), against the .mscz the
//    desktop app saved from it.
//   node tools/leve/check-export.mjs [--mei] [--brf]
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { FIXTURE_PAIRS, compareMusicXml } from './compare-musicxml.mjs';
import { cacheDir, startEngine } from './engine.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SCORES = [...FIXTURE_PAIRS.map(([score]) => score), resolve(root, 'tests/fixtures/canvas/triumph.mscz')];
const MIDI = [
  ['tests/fixtures/playback/mixer.mscz', 'tests/fixtures/midi/mixer.mid'],
  ['tests/fixtures/playback/tempo.mscz', 'tests/fixtures/midi/tempo.mid'],
].map((pair) => pair.map((file) => resolve(root, file)));

/** The files of a zip archive, by name (stored or deflated, as MuseScore's ZipWriter writes them). */
export function unzip(bytes) {
  const data = Buffer.from(bytes);
  const files = {};
  let end = data.length - 22;
  while (end >= 0 && data.readUInt32LE(end) !== 0x06054b50) end -= 1;
  let at = data.readUInt32LE(end + 16);
  for (let n = data.readUInt16LE(end + 10); n > 0; n -= 1) {
    const method = data.readUInt16LE(at + 10);
    const size = data.readUInt32LE(at + 20);
    const nameLength = data.readUInt16LE(at + 28);
    const local = data.readUInt32LE(at + 42);
    const name = data.toString('utf8', at + 46, at + 46 + nameLength);
    const start = local + 30 + data.readUInt16LE(local + 26) + data.readUInt16LE(local + 28);
    const raw = data.subarray(start, start + size);
    files[name] = method === 8 ? inflateRawSync(raw) : raw;
    at += 46 + nameLength + data.readUInt16LE(at + 30) + data.readUInt16LE(at + 32);
  }
  return files;
}

/** The notes of a Standard MIDI File: [track, channel, pitch, velocity, start tick, length in ticks], sorted. */
export function midiNotes(bytes) {
  const data = Buffer.from(bytes);
  let pos = 14;
  const vlq = () => {
    let value = 0;
    for (;;) {
      const b = data[pos++];
      value = (value << 7) | (b & 0x7f);
      if (!(b & 0x80)) return value;
    }
  };
  const notes = [];
  for (let track = 0; pos < data.length; track += 1) {
    const end = pos + 8 + data.readUInt32BE(pos + 4);
    pos += 8;
    const on = new Map();
    let tick = 0;
    let running = 0;
    while (pos < end) {
      tick += vlq();
      let status = data[pos];
      if (status & 0x80) pos += 1;
      else status = running;
      if (status === 0xff) {
        pos += 1;
        // (the length is read first: "pos += vlq()" would add it to where the length itself began)
        const length = vlq();
        pos += length;
      } else if (status === 0xf0 || status === 0xf7) {
        const length = vlq();
        pos += length;
      } else {
        running = status;
        const kind = status & 0xf0;
        const a = data[pos++];
        const b = kind === 0xc0 || kind === 0xd0 ? 0 : data[pos++];
        const key = `${status & 15}:${a}`;
        if (kind === 0x90 && b > 0) on.set(key, { tick, velocity: b });
        else if (kind === 0x80 || kind === 0x90) {
          const start = on.get(key);
          if (start) notes.push([track, status & 15, a, start.velocity, start.tick, tick - start.tick]);
          on.delete(key);
        }
      }
    }
    pos = end;
  }
  return notes.sort((x, y) => x[4] - y[4] || x[0] - y[0] || x[2] - y[2]).map((n) => n.join(' '));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const leve = await startEngine({ quiet: true });
  const { engine } = leve;
  const write = (path, format, a = 0, b = 0) => {
    if (leve.call('leve_export', 'number', ['string', 'string', 'number', 'number'], [path, format, a, b]) !== 1) {
      throw new Error(`could not write ${path}`);
    }
  };
  const reopen = (path) => {
    if (leve.call('leve_open', 'number', ['string'], [path]) !== 1) throw new Error(`could not open ${path}`);
  };
  let failed = 0;
  const report = (name, what, xml, direct) => {
    const r = compareMusicXml(xml, direct);
    if (r.differing) failed += 1;
    return `${what} ${r.differing ? `${r.differing} lines differ` : 'same'}`;
  };

  for (const score of SCORES) {
    const name = score.slice(root.length + 1);
    leve.open(score);
    write('/work/out.musicxml', 'musicxml', 1, 0);
    const direct = leve.musicXml();
    const file = engine.FS.readFile('/work/out.musicxml', { encoding: 'utf8' });
    const parts = [file === direct ? '.musicxml file same' : (failed++, '.musicxml file differs')];
    write('/work/out.mxl', 'mxl', 1, 0);
    const mxl = unzip(engine.FS.readFile('/work/out.mxl'));
    const inMxl = mxl['score.xml']?.toString('utf8');
    parts.push(inMxl === direct && mxl['META-INF/container.xml'] ? '.mxl holds it' : (failed++, '.mxl differs'));
    write('/work/out.mscz', 'mscz');
    write('/work/folder/out/out.mscx', 'mscx');
    reopen('/work/out.mxl');
    reopen('/work/out.musicxml');
    reopen('/work/out.mscz');
    parts.push(report(name, '.mscz reopened:', leve.musicXml(), direct));
    const saved = Object.keys(unzip(engine.FS.readFile('/work/out.mscz'))).sort().join(', ');
    reopen('/work/folder/out/out.mscx');
    parts.push(report(name, '.mscx folder reopened:', leve.musicXml(), direct));
    console.log(`${name}: ${parts.join('; ')}\n  in the .mscz: ${saved}`);
  }

  // A folder the desktop app saved (tests/fixtures/folders/parts, with two parts), opened as the page opens one
  // (engine.worker.ts: the main file as score/score.mscx, the other files next to it), saved as .mscz: each entry the
  // same bytes as the .mscz the desktop app saved from the same folder (folders/real/parts-from-folder.mscz), but the
  // main file's name in META-INF/container.xml; and page 1 the same draw commands. Opened alone, it is not.
  {
    const folder = resolve(root, 'tests/fixtures/folders/parts');
    const put = (from, to) => {
      engine.FS.mkdirTree(to);
      for (const name of readdirSync(from)) {
        const source = resolve(from, name);
        if (statSync(source).isDirectory()) put(source, `${to}/${name}`);
        else engine.FS.writeFile(`${to}/${name === 'parts.mscx' ? 'score.mscx' : name}`, readFileSync(source));
      }
    };
    put(folder, '/work/score');
    reopen('/work/score/score.mscx');
    const page = leve.pageJson(0);
    write('/work/out.mscz', 'mscz');
    const mine = unzip(engine.FS.readFile('/work/out.mscz'));
    const real = resolve(root, 'tests/fixtures/folders/real/parts-from-folder.mscz');
    const theirs = unzip(readFileSync(real));
    const named = (entry) => (entry === 'parts-from-folder.mscx' ? 'out.mscx' : entry);
    const differ = Object.keys(theirs).filter((entry) => entry !== 'META-INF/container.xml' && !(mine[named(entry)] && Buffer.compare(mine[named(entry)], theirs[entry]) === 0));
    const extra = Object.keys(mine).filter((entry) => !(entry in theirs) && entry !== 'out.mscx');
    leve.open(real);
    const samePage = leve.pageJson(0) === page;
    engine.FS.mkdirTree('/work/alone');
    engine.FS.writeFile('/work/alone/score.mscx', readFileSync(resolve(folder, 'parts.mscx')));
    reopen('/work/alone/score.mscx');
    const aloneDiffers = leve.pageJson(0) !== page;
    if (differ.length || extra.length || !samePage || !aloneDiffers) failed += 1;
    console.log(
      `folders/parts opened as a folder: ${Object.keys(theirs).length - differ.length} of ${Object.keys(theirs).length} entries of the desktop's .mscz the same` +
        `${differ.length ? ` (differ: ${differ.join(', ')})` : ''}${extra.length ? `, more: ${extra.join(', ')}` : ''}; page 1 ${samePage ? 'the same' : 'differs'}; ` +
        `the main file alone ${aloneDiffers ? 'draws page 1 otherwise' : 'draws the same (the check proves nothing)'}`,
    );
  }

  for (const [score, reference] of MIDI) {
    leve.open(score);
    write('/work/out.mid', 'mid', 1, 1);
    const mine = engine.FS.readFile('/work/out.mid');
    const theirs = readFileSync(reference);
    const name = score.slice(root.length + 1);
    if (Buffer.compare(Buffer.from(mine), theirs) === 0) {
      console.log(`${name}: MIDI the same bytes as the desktop's (${theirs.length} bytes, ${midiNotes(theirs).length} notes)`);
      continue;
    }
    const a = midiNotes(mine);
    const b = midiNotes(theirs);
    const differ = b.filter((note, i) => a[i] !== note).length + Math.abs(a.length - b.length);
    if (differ) failed += 1;
    console.log(`${name}: MIDI bytes differ (${mine.length} and ${theirs.length}); notes: ${b.length} in the desktop's, ${differ} differ`);
  }
  // LRC: the module's test scores and references (lrc_tests.cpp: "simple" without, "enhanced" with the format).
  const lrcDir = resolve(cacheDir, 'ms/src/importexport/lyricsexport/tests/data');
  const lrcTests = readdirSync(lrcDir).filter((name) => name.endsWith('.mscx'));
  let lrcSame = 0;
  for (const name of lrcTests) {
    leve.open(resolve(lrcDir, name));
    write('/work/out.lrc', 'lrc', name.includes('enhanced') ? 1 : 0);
    const mine = engine.FS.readFile('/work/out.lrc', { encoding: 'utf8' });
    const theirs = readFileSync(resolve(lrcDir, name.replace('.mscx', '_ref.lrc')), 'utf8');
    if (mine === theirs) lrcSame += 1;
    else console.log(`${name}: LRC differs from the reference\n${mine}`);
  }
  if (lrcSame !== lrcTests.length) failed += 1;
  console.log(`LRC: ${lrcSame} of ${lrcTests.length} the same bytes as MuseScore's test references`);

  // MEI: open, export without the layout, compare with the file it came from (mei_tests.cpp), but the date.
  const meiDir = resolve(cacheDir, 'ms/src/importexport/mei/tests/data');
  const meiTests = readdirSync(meiDir).filter((name) => name.endsWith('.mei'));
  const undated = (text) => text.split('\n').filter((line) => !line.includes('<date isodate='));
  const differing = [];
  for (const name of meiTests) {
    leve.open(resolve(meiDir, name));
    write('/work/out.mei', 'mei', 0, 0);
    const mine = undated(engine.FS.readFile('/work/out.mei', { encoding: 'utf8' }));
    const theirs = undated(readFileSync(resolve(meiDir, name), 'utf8'));
    const lines = theirs.filter((line, i) => mine[i] !== line).length + Math.max(0, mine.length - theirs.length);
    if (lines) differing.push(`${name} (${lines} lines)`);
    if (lines && process.argv.includes('--mei')) {
      const at = theirs.findIndex((line, i) => mine[i] !== line);
      console.log(`${name}:\n  theirs: ${theirs.slice(at, at + 3).join('\n          ')}\n  mine:   ${mine.slice(at, at + 3).join('\n          ')}`);
    }
  }
  console.log(`MEI: ${meiTests.length - differing.length} of ${meiTests.length} the same as the file exported again${differing.length ? `; differ: ${differing.join(', ')}` : ''}`);
  // MNX: what the W3C example has, counted, against what the export has (parts, their measures and events).
  const mnxDir = resolve(cacheDir, 'ms/src/importexport/mnx/tests/data/mscx_reference_examples');
  const w3cDir = resolve(cacheDir, 'deps/mnxdom/third_party/w3c-mnx/examples');
  const counts = (doc) => {
    let events = 0;
    const walk = (node) => {
      if (Array.isArray(node)) node.forEach(walk);
      else if (node && typeof node === 'object') {
        if (node.type === 'event' || (node.duration && node.notes)) events += 1;
        Object.values(node).forEach(walk);
      }
    };
    walk(doc.parts);
    return `${doc.parts?.length} parts, ${doc.global?.measures?.length} measures, ${events} events`;
  };
  let mnxSame = 0;
  const mnxTests = readdirSync(mnxDir).filter((name) => name.endsWith('_ref.mscx'));
  for (const name of mnxTests) {
    leve.open(resolve(mnxDir, name));
    write('/work/out.mnx', 'mnx', 2, 1);
    const mine = JSON.parse(engine.FS.readFile('/work/out.mnx', { encoding: 'utf8' }));
    const example = resolve(w3cDir, name.replace('_ref.mscx', '.json'));
    const theirs = JSON.parse(readFileSync(example, 'utf8'));
    if (counts(mine) === counts(theirs)) mnxSame += 1;
    else console.log(`${name}: MNX ${counts(mine)}; the W3C example ${counts(theirs)}`);
  }
  if (!mnxTests.length) failed += 1;
  console.log(`MNX: ${mnxTests.length} of ${mnxTests.length} exported; ${mnxSame} with the parts, measures and events of their W3C example`);

  // Braille: the module's test scores and their references (braille_tests.cpp, brailleSaveTest).
  const brfDir = resolve(cacheDir, 'ms/src/braille/tests/data');
  const brfTests = readdirSync(brfDir).filter((name) => name.endsWith('.mscx'));
  const brfDiffer = [];
  for (const name of brfTests) {
    leve.open(resolve(brfDir, name));
    write('/work/out.brf', 'brf', 0, 0);
    const mine = engine.FS.readFile('/work/out.brf', { encoding: 'utf8' });
    const theirs = readFileSync(resolve(brfDir, name.replace('.mscx', '_ref.brf')), 'utf8');
    if (mine === theirs) continue;
    brfDiffer.push(name);
    if (process.argv.includes('--brf')) console.log(`${name}:\n  theirs: ${JSON.stringify(theirs)}\n  mine:   ${JSON.stringify(mine)}`);
  }
  if (brfDiffer.length || !brfTests.length) failed += 1;
  console.log(`Braille: ${brfTests.length - brfDiffer.length} of ${brfTests.length} the same bytes as MuseScore's test references${brfDiffer.length ? `; differ: ${brfDiffer.join(', ')}` : ''}`);
  process.exit(failed ? 2 : 0);
}
