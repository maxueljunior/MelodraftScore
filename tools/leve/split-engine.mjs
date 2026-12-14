// The engine in parts (item L4d): the code of each importer, exporter and of playback leaves the engine's .wasm
// for a file of its own, which the page downloads only when it opens, writes or plays what needs it.
//   node tools/leve/split-engine.mjs [--force]
// tools/leve/setup.sh runs it after each build of the engine (.cache/leve/engine/leve_engine.*). It writes the
// engine the page and the tools use, in .cache/leve/engine/split/: leve_engine.js, leve_engine.wasm (the engine
// without the parts) and leve_engine.<part>.wasm, plus parts.json (what went where, and the sizes).
//
// It is binaryen's wasm-split on the linked engine: the same program, with one memory, one function table and the
// same static data, only its functions in more than one file, so what the engine computes cannot change. A part's
// functions are, in the engine without it, placeholders that load the part when called (leveparts.js). Then the
// static data only a part's code reaches goes into the part's file, at the same addresses (item L4h, moveData):
// WebAssembly writes it into the engine's memory when the part comes, before any of its functions runs.
// Which functions are each part's:
//  1. those only the part's object files define (llvm-nm on the objects the engine is linked from, by their
//     mangled names in the engine's symbol map), and those its `functions` name (the engine's own glue, where
//     binaryen may have inlined the part's way in);
//  2. but none the engine runs to start, open, lay out, draw and save a score, and for the playback settings that
//     need no audio: every function called while the engine does that with the scores of tests/fixtures, the demos
//     and MuseScore's engraving tests stays (a profile, by wasm-split --instrument). So the first screen never
//     waits for a part;
//  3. then also every other function that only the part calls (directly: not exported, not in the function table),
//     which can only run from there;
//  4. and back to the engine, every function of a part that the engine or another part calls directly (binaryen
//     merges functions with the same code, under one of their names), and what it calls.
// Then the checks: the profile's run again, with the engine in parts, loads no part, and draws the same with the
// parts' data in the engine filled with 0xa5; and each part, loaded by its placeholders, does its work (PART_WORK)
// and loads no other. parts.json lists, for each part, the calls into it
// from the engine (each from the part's own code, run only once the part is there; see 4).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { cacheDir, startEngine } from './engine.mjs';
import { fontStylesOf } from '../../leve/src/draw.ts';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const buildDir = join(cacheDir, 'engine');
export const splitDir = join(buildDir, 'split');
const bin = join(cacheDir, 'emsdk/upstream/bin');
/** The engine's WebAssembly features, as Emscripten 4.0.7 gives them to binaryen (exceptions: the MNX module's and
 *  FreeType's longjmp, item L4c). */
const FEATURES = [
  '--mvp-features',
  '--enable-bulk-memory',
  '--enable-bulk-memory-opt',
  '--enable-call-indirect-overlong',
  '--enable-exception-handling',
  '--enable-multivalue',
  '--enable-mutable-globals',
  '--enable-nontrapping-float-to-int',
  '--enable-reference-types',
  '--enable-sign-ext',
];

/** The size (bytes of code) up to which a function in the table of a part without virtual functions stays in the
 *  engine (`noVirtuals`, see 4 below): an accessor's. */
const SHORT_IN_TABLE = 24;

/**
 * The parts, by the object files whose functions are theirs (paths in the engine's build folder) and by the names
 * (demangled) of the engine's own functions that are theirs. The page asks for a part by its name
 * (leve/src/engine.worker.ts: OPEN_PARTS, WRITE_PARTS and PLAYBACK_REQUESTS).
 */
export const PARTS = [
  {
    name: 'musicxml',
    objects: /\/iex_musicxml\.dir\/|\/importexport\/musicxml\/internal\/musicxmlreader\.cpp\.o$/,
    functions: /^(leve_export_musicxml$|leve::writeMusicXml\()/,
  },
  { name: 'guitarpro', objects: /\/iex_guitarpro\.dir\// },
  { name: 'tabledit', objects: /\/iex_tabledit\.dir\// },
  { name: 'mei', objects: /\/leve_iex_mei\.dir\//, functions: /^(LeveMeiReader::read\(|leve::writeMei\()/ },
  // MNX: the export and the import (item L4c), with mnxdom, nlohmann's JSON and the schema validator they share
  { name: 'mnx', objects: /\/leve_iex_mnx\.dir\// },
  {
    name: 'midi',
    // The export, and the import (item L4a: the leve_iex_midi module, with beatroot)
    objects:
      /\/importexport\/midi\/internal\/(midiexport\/exportmidi|midishared\/midifile)\.cpp\.o$|\/engraving\.dir\/compat\/midi\/|\/leve_iex_midi\.dir\/|\/beatroot\.dir\//,
    functions: /^(leve::writeMidi\(|LeveMidiReader::)/,
  },
  // Band-in-a-Box and MuseData import (item L4b)
  { name: 'bb', objects: /\/iex_bb\.dir\// },
  { name: 'musedata', objects: /\/iex_musedata\.dir\// },
  // Bagpipe Music Writer import (item L4b2)
  { name: 'bww', objects: /\/iex_bww\.dir\// },
  // Capella import (item L4b3), with rtf2html, which only it uses (the text objects of .cap files)
  { name: 'capella', objects: /\/(iex_capella|rtf2html)\.dir\// },
  // Overture import (item L4b4), with levetextcodec.cpp (its tables are data files, res/codecs)
  { name: 'ove', objects: /\/leve_iex_ove\.dir\// },
  { name: 'lrc', objects: /\/importexport\/lyricsexport\/internal\/lrcwriter\.cpp\.o$/, functions: /^leve::writeLrc\(/ },
  // The Braille export (item L6h) and the Braille panel (item L3f): braille.cpp's panel functions, the braille codes,
  // liblouis and its wrapper, and the panel's code (levebraille.cpp), with its six-key input (item L3f2: its state and
  // parser, and the note input only it calls, levenoteinput.cpp, by 3 above). One part: the panel's code calls
  // braille.cpp's, and a function of a part that another part calls goes back to the engine (see 4 above).
  {
    name: 'braille',
    objects:
      /\/braille\/internal\/(braille|braillecode|brailleinput|brailleinputparser|louis)\.cpp\.o$|\/leve_liblouis\.dir\/|\/leve_engine\.dir\/levebraille\.cpp\.o$/,
    functions: /^(leve::writeBraille\(|leve_braille(_|$))/,
    // (item L3f2: its code has no virtual functions; see 4 below)
    noVirtuals: true,
  },
  // The actions that write the score (item L9a): leveedit.cpp and leve_action, with the note input only they call
  // (levenoteinput.cpp, by 3 above; what the Braille panel calls too goes back to the engine, by 4). Item L10g: and the
  // palettes (levepalette.cpp, with MuseScore's palettecreator.cpp in it). Item L10h: the Properties panel
  // (leveinspector.cpp); item L10h5: and the properties dialogs (levedialogs.cpp);
  // item L10j: and the style (levestyle.cpp); item L10q: and the plugins' runtime (leveplugins.cpp)
  {
    name: 'edit',
    objects: /\/leve_engine\.dir\/(leveedit|levepalette|leveinspector|levedialogs|levestyle|leveplugins)\.cpp\.o$/,
    functions: /^leve_action(_|$)/,
    noVirtuals: true,
  },
  {
    name: 'playback',
    objects:
      /\/leve_engine\.dir\/(leveplayback|levearticulationprofiles)\.cpp\.o$|\/framework\/audio\/|\/engraving\.dir\/playback\//,
    functions: /^leve_(play|mixer)(_|$)/,
  },
];

/** What the engine does with a score before anything that needs a part: what the page does to open, show and save
 *  it, and the playback settings, which need no audio. `leve` is from startEngine. */
export function firstScreenWork(leve, scorePath, drawn) {
  const { call, engine } = leve;
  const file = `/work/${basename(scorePath)}`;
  engine.FS.writeFile(file, readFileSync(scorePath));
  const text = (pointer) => {
    const value = pointer ? engine.UTF8ToString(pointer) : null;
    if (pointer) call('leve_free', null, ['number'], [pointer]);
    return value;
  };
  text(call('leve_wanted_files', 'number', ['string'], [file]));
  if (call('leve_open', 'number', ['string'], [file]) !== 1) return false;
  text(call('leve_play_state', 'number'));
  const fonts = new Set();
  const pages = call('leve_page_count', 'number');
  for (let i = 0; i < pages; i += 1) {
    const page = text(call('leve_page_json', 'number', ['number'], [i]));
    drawn?.update(drawnCommands(page));
    for (const style of fontStylesOf(JSON.parse(page))) {
      const key = `${style.family}|${style.bold}|${style.italic}|${style.type}`;
      if (fonts.has(key)) continue;
      fonts.add(key);
      text(call('leve_font_file', 'number', ['string', 'number', 'number', 'number'], [style.family, style.bold ? 1 : 0, style.italic ? 1 : 0, style.type]));
    }
  }
  // Item L7e: the score kept while another tab is shown, and shown again (a tab switch waits for no part).
  call('leve_score_park', 'number', ['number'], [1]);
  call('leve_score_resume', 'number', ['number'], [1]);
  // The transport's settings and loop, and the speed, before any Play (main.ts: toggle, setSpeed).
  for (const [command, value] of [['settings', 4 + 8], ['metronome', 0], ['countin', 0], ['repeat', 0], ['play-chord-symbols', 0], ['loop', 0], ['loop-in', 0], ['loop-out', 0], ['loop', 0], ['tempo', 1.5], ['tempo', 1], ['settings', 4 + 8]]) {
    call('leve_play_command', null, ['string', 'number'], [command, value]);
    text(call('leve_play_state', 'number'));
  }
  // Save, Save as (.mscz and the .mscx folder).
  engine.FS.mkdirTree('/work/out/folder');
  call('leve_export', 'number', ['string', 'string', 'number', 'number'], ['/work/out/saved.mscz', 'mscz', 0, 0]);
  call('leve_export', 'number', ['string', 'string', 'number', 'number'], ['/work/out/folder/folder.mscx', 'mscx', 0, 0]);
  // Item L7e: and its tab closed while another is shown
  call('leve_score_park', 'number', ['number'], [2]);
  call('leve_score_drop', 'number', ['number'], [2]);
  return true;
}

/** A page's draw commands (leve_page_json) in an order of their own: each with its state written out, sorted. A page
 *  that draws the same things in another order gives the same text: a few scores (lyrics) draw lines in an order
 *  that comes from memory addresses, and changes from one engine to the next (L6h). */
function drawnCommands(page) {
  const { states, item } = JSON.parse(page);
  const out = [];
  const walk = (node) => {
    for (const data of node.datas ?? []) out.push(JSON.stringify({ ...data, state: states?.[data.state] }));
    for (const child of node.children ?? []) walk(child);
  };
  walk(item);
  return out.sort().join('\n');
}

/** For each part, something only it does, which split-engine.mjs runs on the engine in parts to see that the part
 *  loads when needed and works. Each returns true when it did it. */
const PART_WORK = {
  musicxml: (leve) => openAndDraw(leve, join(root, 'tests/fixtures/open-formats/testHello.mxl')) && writes(leve, 'musicxml', 1, 0),
  guitarpro: (leve) => openAndDraw(leve, join(root, 'tests/fixtures/open-formats/keysig.gp4')),
  tabledit: (leve) => openAndDraw(leve, join(root, 'tests/fixtures/open-formats/bass.tef')),
  mei: (leve) => openAndDraw(leve, join(root, 'tests/fixtures/open-formats/score-03.mei')) && writes(leve, 'mei', 1, 0),
  mnx: (leve) =>
    openAndDraw(leve, join(root, 'tests/fixtures/open-formats/tupletSimple.mnx')) &&
    openAndDraw(leve, join(root, 'tests/fixtures/canvas/triumph.mscz')) &&
    writes(leve, 'mnx', 4, 1),
  midi: (leve) => openAndDraw(leve, join(cacheDir, 'ms/src/importexport/midi/tests/midiimport_data/human_tempo.mid')) && writes(leve, 'mid', 1, 1),
  bb: (leve) => openAndDraw(leve, join(cacheDir, 'ms/src/importexport/bb/tests/data/chords.SGU')),
  musedata: (leve) => openAndDraw(leve, join(cacheDir, 'ms/test/md/mozart-k581.md')),
  bww: (leve) => openAndDraw(leve, join(cacheDir, 'ms/src/importexport/bww/tests/data/testDoublings.bww')),
  capella: (leve) =>
    openAndDraw(leve, join(cacheDir, 'ms/src/importexport/capella/tests/data/testTuplet2.cap')) &&
    openAndDraw(leve, join(cacheDir, 'ms/src/importexport/capella/tests/data/testTuplet2.capx')),
  ove: (leve) => openAndDraw(leve, join(root, 'tests/fixtures/open-formats/cond-bar-number.ove')),
  lrc: (leve) => openAndDraw(leve, join(cacheDir, 'ms/src/importexport/lyricsexport/tests/data/lrc_enhanced_test1.mscx')) && writes(leve, 'lrc', 1, 0),
  braille: (leve) => {
    if (!openAndDraw(leve, join(cacheDir, 'ms/src/braille/tests/data/testVoices_Example_11.1.1.1_MBC2015.mscx')) || !writes(leve, 'brf', 0, 0)) return false;
    // The panel (item L3f): started, a measure's first note selected, and its braille shown
    const text = (pointer) => {
      const value = pointer ? leve.engine.UTF8ToString(pointer) : '';
      if (pointer) leve.call('leve_free', null, ['number'], [pointer]);
      return value;
    };
    const table = 'Unified English uncontracted braille [en-ueb-g1.ctb]';
    const welcome = JSON.parse(text(leve.call('leve_braille_init', 'number', ['string', 'string'], ['/res/braille', table])));
    text(leve.call('leve_select_measure', 'number', ['number', 'number', 'number'], [0, 0, 4]));
    const shown = JSON.parse(text(leve.call('leve_braille', 'number', ['number'], [0])));
    const braille = /[⠀-⣿]/;
    // The six-key input (item L3f2): N, then the octave mark (dot 5) and a quarter C (dots 1, 4, 5 and 6) enter a note
    const keys = (seq) => JSON.parse(text(leve.call('leve_braille_keys', 'number', ['string', 'string', 'string'], [seq, '', '-'])) || 'null');
    const input = keys('N');
    keys('K');
    const note = keys('F+J+K+L');
    // Item L7f: the score kept with its panel, in note input, and back: still in note input, and a D is entered
    leve.call('leve_score_park', 'number', ['number'], [7]);
    leve.call('leve_braille_keep', null, ['number'], [7]);
    leve.call('leve_score_resume', 'number', ['number'], [7]);
    leve.call('leve_braille_back', null, ['number'], [7]);
    const kept = JSON.parse(text(leve.call('leve_braille', 'number', ['number'], [2])));
    const next = keys('F+K+L');
    leve.call('leve_braille_drop', null, ['number'], [7]);
    const back = keys('N');
    return (
      braille.test(welcome.text) &&
      braille.test(shown.text) &&
      shown.text !== welcome.text &&
      shown.end > shown.start &&
      input?.braille.mode === 2 &&
      note?.edited === true &&
      kept.mode === 2 &&
      next?.edited === true &&
      back?.braille.mode === 1
    );
  },
  // Item L9a: a measure clicked, N, a C entered, undone, and Esc (leve_action)
  edit: (leve) => {
    if (!openAndDraw(leve, join(root, 'tests/fixtures/note-input/base.mscz'))) return false;
    const text = (pointer) => {
      const value = pointer ? leve.engine.UTF8ToString(pointer) : '';
      if (pointer) leve.call('leve_free', null, ['number'], [pointer]);
      return value;
    };
    const action = (code) => JSON.parse(text(leve.call('leve_action', 'number', ['string', 'string', 'string', 'string'], [code, '', '', '-'])) || 'null');
    text(leve.call('leve_select_measure', 'number', ['number', 'number', 'number'], [0, 0, 0]));
    const start = action('note-input-by-note-name');
    const note = action('note-c');
    const undo = action('action://notation/undo');
    const end = action('action://notation/cancel');
    return (
      start?.announce === 'Input by note name mode' &&
      start.selection.bar.checked.includes('note-input-by-note-name') &&
      note?.edited === true &&
      typeof note.saved === 'string' &&
      undo?.edited === true &&
      end?.announce === 'Normal mode'
    );
  },
  playback: (leve) => {
    if (!openAndDraw(leve, join(root, 'tests/fixtures/playback/tempo.mscz'))) return false;
    const pointer = leve.call('leve_play_dump', 'number');
    const notes = (leve.engine.UTF8ToString(pointer).match(/"notes"/g) ?? []).length;
    leve.call('leve_free', null, ['number'], [pointer]);
    return notes > 0;
  },
};
function openAndDraw(leve, scorePath) {
  leve.open(scorePath);
  return leve.pageCount() > 0 && leve.pageJson(0).length > 0;
}
function writes(leve, format, option, option2) {
  const path = `/work/written.${format}`;
  return leve.call('leve_export', 'number', ['string', 'string', 'number', 'number'], [path, format, option, option2]) === 1 && leve.engine.FS.stat(path).size > 0;
}

/** The scores of the first screen's work: MuseScore files of all kinds and ages (1133; one with
 *  an image since item L4g). */
export function firstScreenScores() {
  const found = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.(mscz|mscx|mscs)$/.test(name)) found.push(path);
    }
  };
  walk(join(root, 'tests/fixtures'));
  walk(join(cacheDir, 'ms/demos'));
  walk(join(cacheDir, 'ms/src/engraving/tests'));
  return found;
}

// --- The engine's .wasm: what wasm-split and the profile need of it.

function readLeb(bytes, at) {
  let value = 0;
  let shift = 0;
  let byte;
  do {
    byte = bytes[at.p++];
    value += (byte & 0x7f) * 2 ** shift;
    shift += 7;
  } while (byte & 0x80);
  return value;
}

/** The function imports' count, the exports, the functions in the table (elements), and each body's size. */
export function readWasm(bytes) {
  const at = { p: 8 };
  const out = { functionImports: 0, exports: [], inTable: new Set(), bodies: [] };
  const skipName = () => {
    const length = readLeb(bytes, at);
    at.p += length;
  };
  const constExpr = () => {
    for (;;) {
      const op = bytes[at.p++];
      if (op === 0x0b) return;
      if (op === 0x41 || op === 0x23 || op === 0xd2) readLeb(bytes, at);
      else if (op === 0xd0) at.p += 1;
      else throw new Error(`unknown instruction ${op} in a constant expression`);
    }
  };
  while (at.p < bytes.length) {
    const id = bytes[at.p++];
    const size = readLeb(bytes, at);
    const end = at.p + size;
    if (id === 2) {
      for (let n = readLeb(bytes, at); n > 0; n -= 1) {
        skipName();
        skipName();
        const kind = bytes[at.p++];
        if (kind === 0) {
          readLeb(bytes, at);
          out.functionImports += 1;
        } else if (kind === 1) {
          at.p += 1;
          if (readLeb(bytes, at) & 1) readLeb(bytes, at);
          readLeb(bytes, at);
        } else if (kind === 2) {
          if (readLeb(bytes, at) & 1) readLeb(bytes, at);
          readLeb(bytes, at);
        } else if (kind === 3) at.p += 2;
        else throw new Error(`unknown import kind ${kind}`);
      }
    } else if (id === 7) {
      for (let n = readLeb(bytes, at); n > 0; n -= 1) {
        const length = readLeb(bytes, at);
        const name = Buffer.from(bytes.subarray(at.p, at.p + length)).toString();
        at.p += length;
        out.exports.push({ name, kind: bytes[at.p++], index: readLeb(bytes, at) });
      }
    } else if (id === 9) {
      for (let n = readLeb(bytes, at); n > 0; n -= 1) {
        const flags = readLeb(bytes, at);
        if (flags === 0 || flags === 2) {
          if (flags === 2) readLeb(bytes, at);
          constExpr();
          if (flags === 2) at.p += 1;
          for (let k = readLeb(bytes, at); k > 0; k -= 1) out.inTable.add(readLeb(bytes, at));
        } else if (flags === 1 || flags === 3) {
          // passive or declared: counted as in the table all the same
          at.p += 1;
          for (let k = readLeb(bytes, at); k > 0; k -= 1) out.inTable.add(readLeb(bytes, at));
        } else {
          throw new Error(`element segment kind ${flags} is not read here`);
        }
      }
    } else if (id === 10) {
      for (let n = readLeb(bytes, at); n > 0; n -= 1) {
        const length = readLeb(bytes, at);
        out.bodies.push(length);
        at.p += length;
      }
    }
    at.p = end;
  }
  return out;
}

const leb = (value) => {
  const out = [];
  do {
    let byte = value % 128;
    value = Math.floor(value / 128);
    if (value) byte |= 0x80;
    out.push(byte);
  } while (value);
  return Buffer.from(out);
};
const withLength = (bytes) => Buffer.concat([leb(bytes.length), bytes]);

/** The .wasm with a name section that names each defined function by its index among them, as binaryen calls
 *  them in a file without names: wasm-split keeps the names, so each pass finds its functions by the same names. */
function withIndexNames(bytes, functionImports, count) {
  const entries = [leb(count)];
  for (let i = 0; i < count; i += 1) entries.push(leb(functionImports + i), withLength(Buffer.from(String(i))));
  const subsection = Buffer.concat([Buffer.from([1]), withLength(Buffer.concat(entries))]);
  return Buffer.concat([bytes, Buffer.from([0]), withLength(Buffer.concat([withLength(Buffer.from('name')), subsection]))]);
}

const run = (tool, args, options = {}) => execFileSync(join(bin, tool), args, { maxBuffer: 1 << 30, ...options }).toString();

/** The objects the engine is linked from, by build.ninja: each with the part it belongs to (or null). */
function linkedObjects() {
  const lines = readFileSync(join(buildDir, 'build.ninja'), 'utf8').split('\n');
  const inputs = (target) => {
    const i = lines.findIndex((line) => line.startsWith(`build ${target}:`));
    if (i < 0) throw new Error(`build.ninja has no ${target}`);
    const explicit = lines[i].slice(lines[i].indexOf(':') + 1).split(/ \| | \|\| /)[0];
    return { line: i, objects: explicit.trim().split(/\s+/).slice(1).filter((name) => name.endsWith('.o')) };
  };
  const link = inputs('leve_engine.js');
  const libraries = lines
    .slice(link.line + 1)
    .find((line) => line.trim().startsWith('LINK_LIBRARIES'))
    .split('=')[1]
    .trim()
    .split(/\s+/)
    .filter((name) => name.endsWith('.a'));
  const objects = [...link.objects];
  for (const library of new Set(libraries)) objects.push(...inputs(library).objects);
  return objects.map((path) => ({ path, part: PARTS.find((part) => part.objects.test(`/${path}`))?.name ?? null }));
}

/** Each function symbol the objects define, with the parts whose objects define it (null for the rest). */
function definedBy(objects) {
  const parts = new Map();
  for (let i = 0; i < objects.length; i += 100) {
    const batch = objects.slice(i, i + 100);
    const partOf = new Map(batch.map((o) => [o.path, o.part]));
    const listing = run('llvm-nm', ['--defined-only', '-A', ...batch.map((o) => o.path)], { cwd: buildDir, stdio: ['ignore', 'pipe', 'ignore'] });
    for (const line of listing.split('\n')) {
      const m = /^(.*?\.o): [0-9a-f]+ [TtWw] (.*)$/.exec(line);
      if (!m) continue;
      if (!parts.has(m[2])) parts.set(m[2], new Set());
      parts.get(m[2]).add(partOf.get(m[1]));
    }
  }
  return parts;
}

/** The engine's symbol map: each defined function's mangled name, by its index among the defined functions. */
function functionNames(functionImports) {
  const names = [];
  for (const line of readFileSync(join(buildDir, 'leve_engine.js.symbols'), 'utf8').split('\n')) {
    const i = line.indexOf(':');
    if (i < 0) continue;
    const index = Number(line.slice(0, i)) - functionImports;
    if (index >= 0) names[index] = line.slice(i + 1).replace(/\\([0-9a-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  }
  return names;
}

function demangle(names) {
  const out = run('llvm-cxxfilt', [], { input: names.map((name) => name ?? '').join('\n') }).split('\n');
  return names.map((name, i) => out[i] ?? name);
}

/** Direct calls, by binaryen's call graph: callers of each defined function. */
function callers(wasmPath, count) {
  const dot = run('wasm-opt', [wasmPath, ...FEATURES, '--print-call-graph']);
  const result = Array.from({ length: count }, () => new Set());
  for (const m of dot.matchAll(/^ {2}"(\d+)" -> "(\d+)"; \/\/ call$/gm)) result[Number(m[2])].add(Number(m[1]));
  return result;
}

const brotli = (bytes) =>
  zlib.brotliCompressSync(bytes, {
    params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_LGWIN]: 24, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: bytes.length },
  }).length;

/** Runs the first screen's work on every score with an engine, and returns how many scores opened. `drawn`, a list,
 *  gets a hash of each score's draw commands. */
function firstScreenRun(leve, scores, drawn) {
  let opened = 0;
  for (const score of scores) {
    const hash = createHash('sha256');
    if (firstScreenWork(leve, score, hash)) opened += 1;
    drawn?.push(hash.digest('hex'));
  }
  return opened;
}

/** The functions the first screen's work calls, by their index among the defined functions. Kept, for the same
 *  engine and scores, in `kept` (a split made again for another reason does not run it again). */
async function profile(work, scores, kept) {
  if (existsSync(kept)) return { called: new Set(JSON.parse(readFileSync(kept, 'utf8'))), opened: scores.length };
  const instrumented = join(work, 'instrumented.wasm');
  run('wasm-split', ['--instrument', join(buildDir, 'leve_engine.wasm'), ...FEATURES, '-o', instrumented]);
  const leve = await startEngine({ engineDir: buildDir, quiet: true, moduleOptions: { wasmBinary: readFileSync(instrumented) } });
  const opened = firstScreenRun(leve, scores);
  const size = 4 * readWasm(readFileSync(instrumented)).bodies.length + 64;
  const at = leve.engine._malloc(size);
  const written = leve.engine.leveParts.exports.__write_profile(at, size);
  const file = join(work, 'first-screen.profile');
  writeFileSync(file, leve.engine.HEAPU8.slice(at, at + written));
  const called = new Set();
  for (const m of run('wasm-split', [`--print-profile=${file}`, join(buildDir, 'leve_engine.wasm'), ...FEATURES]).matchAll(/^\+ (\d+)$/gm)) {
    called.add(Number(m[1]));
  }
  for (const name of readdirSync(buildDir)) if (name.startsWith('split-profile-')) rmSync(join(buildDir, name));
  writeFileSync(kept, JSON.stringify([...called]));
  return { called, opened };
}

// --- 6: the static data that only a part's code reaches goes into the part (item L4h). wasm-split moves functions
// only; the data stays at the addresses the linker gave it, in one memory, so a part can bring its own: its file gets
// an active data segment for each such range, which WebAssembly writes into the engine's memory when the part is
// instantiated, before any of its functions runs. The engine's file leaves those ranges out (zero until then).

/** The sections of a .wasm: id, where the section (with its header) starts, where its body starts and ends. */
function wasmSections(bytes) {
  const at = { p: 8 };
  const out = [];
  while (at.p < bytes.length) {
    const start = at.p;
    const id = bytes[at.p++];
    const size = readLeb(bytes, at);
    out.push({ id, start, body: at.p, end: at.p + size });
    at.p += size;
  }
  return out;
}

/** The data segments of a .wasm, all active in memory 0 at a constant address (as the linker writes them). */
function dataSegments(bytes) {
  const section = wasmSections(bytes).find((s) => s.id === 11);
  if (!section) return [];
  const at = { p: section.body };
  const segments = [];
  for (let n = readLeb(bytes, at); n > 0; n -= 1) {
    if (readLeb(bytes, at) !== 0 || bytes[at.p++] !== 0x41) throw new Error('a data segment that is not active at a constant address');
    const address = readSleb32(bytes, at);
    if (bytes[at.p++] !== 0x0b) throw new Error('a data segment whose address is not a constant');
    const length = readLeb(bytes, at);
    segments.push({ address, bytes: bytes.subarray(at.p, at.p + length) });
    at.p += length;
  }
  return segments;
}

function readSleb32(bytes, at) {
  let value = 0;
  let shift = 0;
  let byte;
  do {
    byte = bytes[at.p++];
    if (shift < 32) value |= (byte & 0x7f) << shift;
    shift += 7;
  } while (byte & 0x80);
  if (shift < 32 && byte & 0x40) value |= -1 << shift;
  return value;
}

const sleb = (value) => {
  const out = [];
  for (;;) {
    const byte = value & 0x7f;
    value >>= 7;
    if ((value === 0 && !(byte & 0x40)) || (value === -1 && byte & 0x40)) return Buffer.from([...out, byte]);
    out.push(byte | 0x80);
  }
};

/** The .wasm with its data segments (and the data count, when it has one) replaced by `segments`. A data section is
 *  put after the code (the custom sections after it stay after it). */
function withDataSegments(bytes, segments) {
  const body = Buffer.concat([
    leb(segments.length),
    ...segments.flatMap((s) => [Buffer.from([0, 0x41]), sleb(s.address), Buffer.from([0x0b]), withLength(Buffer.from(s.bytes))]),
  ]);
  const data = Buffer.concat([Buffer.from([11]), withLength(body)]);
  const pieces = [Buffer.from(bytes.subarray(0, 8))];
  for (const s of wasmSections(bytes)) {
    if (s.id === 11) continue;
    pieces.push(s.id === 12 ? Buffer.concat([Buffer.from([12]), withLength(leb(segments.length))]) : Buffer.from(bytes.subarray(s.start, s.end)));
    if (s.id === 10) pieces.push(data);
  }
  return Buffer.concat(pieces);
}

/**
 * Calls `found(value)` for each address in [low, high) that a .wasm's code names: each i32.const, and each load's and
 * store's offset (an array at a constant address is read as `offset=<address>` of the index). And the globals'
 * initial values. Every instruction the engine's features allow is decoded, so nothing is skipped.
 */
function addressesIn(bytes, low, high, found) {
  const at = { p: 0 };
  const u = () => readLeb(bytes, at);
  const s32 = () => readSleb32(bytes, at);
  const skipLeb = () => {
    while (bytes[at.p++] & 0x80);
  };
  const check = (value) => {
    if (value >= low && value < high) found(value);
  };
  const blockType = () => {
    const b = bytes[at.p];
    if (b === 0x40 || (b >= 0x6f && b <= 0x7f) || b === 0x69 || b === 0x6e || b === 0x70) at.p += 1;
    else s32();
  };
  const sections = wasmSections(bytes);
  const globals = sections.find((s) => s.id === 6);
  if (globals) {
    at.p = globals.body;
    for (let n = u(); n > 0; n -= 1) {
      at.p += 2; // type and mutability
      const op = bytes[at.p++];
      if (op === 0x41) check(s32() >>> 0);
      else if (op === 0x42) skipLeb();
      else if (op === 0x43) at.p += 4;
      else if (op === 0x44) at.p += 8;
      else if (op === 0x23 || op === 0xd2) u();
      else if (op === 0xd0) at.p += 1;
      if (bytes[at.p++] !== 0x0b) throw new Error('a global whose initial value is not a constant');
    }
  }
  const code = sections.find((s) => s.id === 10);
  at.p = code.body;
  for (let n = u(); n > 0; n -= 1) {
    const end = u() + at.p;
    for (let locals = u(); locals > 0; locals -= 1) {
      u();
      const type = bytes[at.p++];
      if (type === 0x63 || type === 0x64) s32();
    }
    while (at.p < end) {
      const op = bytes[at.p++];
      if (op === 0x41) check(s32() >>> 0);
      else if (op >= 0x28 && op <= 0x3e) {
        if (u() & 0x40) u(); // memory index
        check(u());
      } else if (op >= 0x45 && op <= 0xc4) continue;
      else {
        switch (op) {
          case 0x00: case 0x01: case 0x05: case 0x0a: case 0x0b: case 0x0f: case 0x19: case 0x1a: case 0x1b: case 0xd1:
            break;
          case 0x02: case 0x03: case 0x04: case 0x06:
            blockType();
            break;
          case 0x1f: // try_table
            blockType();
            for (let k = u(); k > 0; k -= 1) {
              const kind = bytes[at.p++];
              if (kind === 0 || kind === 1) u();
              u();
            }
            break;
          case 0x07: case 0x08: case 0x09: case 0x0c: case 0x0d: case 0x10: case 0x12: case 0x18: case 0x20: case 0x21:
          case 0x22: case 0x23: case 0x24: case 0x25: case 0x26: case 0x3f: case 0x40: case 0xd2:
            u();
            break;
          case 0x0e:
            for (let k = u(); k >= 0; k -= 1) u();
            break;
          case 0x11: case 0x13:
            u();
            u();
            break;
          case 0x1c:
            for (let k = u(); k > 0; k -= 1) if ([0x63, 0x64].includes(bytes[at.p++])) s32();
            break;
          case 0x42:
            skipLeb();
            break;
          case 0x43:
            at.p += 4;
            break;
          case 0x44:
            at.p += 8;
            break;
          case 0xd0:
            s32();
            break;
          case 0xfc: {
            const sub = u();
            // memory.init and data.drop name data segments by their index, which moving data changes
            if (sub === 8 || sub === 9) throw new Error('code that names a data segment (memory.init, data.drop)');
            if (sub === 10 || sub === 12 || sub === 14) {
              u();
              u();
            } else if (sub === 9 || sub === 11 || sub === 13 || (sub >= 15 && sub <= 17)) u();
            else if (sub > 7) throw new Error(`instruction 0xfc ${sub} is not read here`);
            break;
          }
          default:
            throw new Error(`instruction 0x${op.toString(16)} is not read here`);
        }
      }
    }
    if (at.p !== end) throw new Error('a function was not read to its end');
  }
}

/** A linker map's data (not .bss, which is not in the file): each input section with its address, size, section
 *  name, and whether it is the strings the linker merged from all the objects (<internal>). */
function mapData(map) {
  const lines = map.split('\n');
  const start = lines.findIndex((line) => / DATA$/.test(line));
  const end = lines.findIndex((line, i) => i > start && / \.bss$/.test(line));
  if (start < 0 || end < 0) throw new Error('the linker map has no data');
  const out = [];
  for (const line of lines.slice(start + 1, end)) {
    const m = /^\s*([0-9a-f]+)\s+[0-9a-f]+\s+([0-9a-f]+)\s{9}(\S.*):\((.*)\)$/.exec(line);
    if (m) out.push({ address: parseInt(m[1], 16), size: parseInt(m[2], 16), section: m[4], merged: m[3] === '<internal>' });
  }
  return out;
}

/** The pieces of data: the map's input sections, with the merged strings cut at each NUL of `memory` (the data at
 *  `base`), so each string is a piece of its own. */
function dataPieces(sections, memory, base) {
  const pieces = [];
  for (const { address, size, section, merged } of sections) {
    if (!merged) {
      pieces.push({ address, size, section });
      continue;
    }
    let from = address;
    for (let a = address; a < address + size; a += 1) {
      if (memory[a - base]) continue;
      pieces.push({ address: from, size: a + 1 - from, section: 'string' });
      from = a + 1;
    }
    if (from < address + size) pieces.push({ address: from, size: address + size - from, section: 'string' });
  }
  return pieces.sort((a, b) => a.address - b.address);
}

/**
 * Moves into each part the static data that only its code reaches, in the engine in parts in `dir`. A piece of data
 * (an input section of the linker's map, or one of its merged strings) is a part's when that part's code names it
 * (an address in it, as an i32.const or a load's offset) and nothing else does: not the engine's code (its static
 * initializers included, which run at start), not another part's, and no data that stays in the engine or is another
 * part's, by any aligned word in it that is an address in the piece. Only .rodata and .data pieces move (not em_js).
 * A piece no one names stays. The engine's code naming an address up to 16 bytes from a piece (other than a string)
 * keeps it too: a constant the compiler folded from an address and an offset, such as an array's end.
 * Returns, per part, the ranges it got, and the engine's file with those ranges filled with 0xa5 (`poisoned`), for
 * the checks: run with it, the engine must draw the same until a part comes.
 */
function moveData(dir, parts, map) {
  const enginePath = join(dir, 'leve_engine.wasm');
  const engineBytes = readFileSync(enginePath);
  const segments = dataSegments(engineBytes);
  const sections = mapData(map);
  const base = Math.min(...segments.map((s) => s.address), ...sections.map((s) => s.address));
  const top = Math.max(...segments.map((s) => s.address + s.bytes.length), ...sections.map((s) => s.address + s.size));
  const memory = new Uint8Array(top - base);
  for (const s of segments) memory.set(s.bytes, s.address - base);
  const pieces = dataPieces(sections, memory, base);
  const starts = pieces.map((p) => p.address);
  const pieceAt = (address) => {
    let low = 0;
    let high = starts.length - 1;
    let found = -1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      if (starts[mid] <= address) {
        found = mid;
        low = mid + 1;
      } else high = mid - 1;
    }
    return found >= 0 && address < pieces[found].address + pieces[found].size ? found : -1;
  };
  for (const p of pieces) {
    p.code = new Set();
    p.from = new Set();
  }
  const MARGIN = 16;
  addressesIn(engineBytes, base, top, (value) => {
    for (let a = value - MARGIN; a <= value + MARGIN; a += 1) {
      const i = pieceAt(a);
      if (i >= 0 && (a === value || pieces[i].section !== 'string')) pieces[i].code.add(null);
    }
  });
  for (const part of parts) {
    addressesIn(readFileSync(join(dir, `leve_engine.${part}.wasm`)), base, top, (value) => {
      const i = pieceAt(value);
      if (i >= 0) pieces[i].code.add(part);
    });
  }
  // A word in the data names the piece it is in, and the piece that ends there (a table's end, as a {begin, end}).
  const words = new DataView(memory.buffer);
  for (const [i, p] of pieces.entries()) {
    for (let a = (p.address + 3) & ~3; a + 4 <= p.address + p.size; a += 4) {
      const value = words.getUint32(a - base, true);
      for (const j of new Set([pieceAt(value), pieceAt(value - 1)])) if (j >= 0 && j !== i) pieces[j].from.add(i);
    }
  }
  // undefined: not decided; null: the engine's
  for (const p of pieces) {
    const by = [...p.code];
    const movable = /^\.(rodata|data)\b/.test(p.section) || p.section === 'string';
    p.owner = !movable || by.includes(null) || by.length > 1 || (!by.length && !p.from.size) ? null : by[0];
  }
  for (let changed = true; changed; ) {
    changed = false;
    for (const p of pieces) {
      if (p.owner === null) continue;
      let owner = p.owner;
      for (const i of p.from) {
        const by = pieces[i].owner;
        if (by === null || (by !== undefined && owner !== undefined && by !== owner)) {
          owner = null;
          break;
        }
        owner ??= by;
      }
      if (owner !== p.owner) {
        p.owner = owner;
        changed = true;
      }
    }
  }
  // Reached only from data that is reached from nothing else: the engine's.
  for (const p of pieces) if (p.owner === undefined) p.owner = null;

  /** Ranges [from, to) of the pieces a test picks, neighbours joined. */
  const ranges = (test) => {
    const out = [];
    for (const p of pieces) {
      if (!test(p)) continue;
      const last = out.at(-1);
      if (last && last[1] === p.address) last[1] += p.size;
      else out.push([p.address, p.address + p.size]);
    }
    return out;
  };
  /** Segments of the memory's bytes in `ranges`, without runs of 16 zeros or more (memory starts as zeros). */
  const segmentsOf = (list) => {
    const out = [];
    for (const [from, to] of list) {
      let a = from;
      while (a < to) {
        while (a < to && !memory[a - base]) a += 1;
        let b = a;
        let zeros = 0;
        while (b < to && zeros < 16) {
          zeros = memory[b - base] ? 0 : zeros + 1;
          b += 1;
        }
        const last = b - zeros;
        if (last > a) out.push({ address: a, bytes: memory.subarray(a - base, last - base) });
        a = b;
      }
    }
    return out;
  };
  const moved = {};
  const all = [];
  for (const part of parts) {
    const list = ranges((p) => p.owner === part);
    moved[part] = { ranges: list, bytes: list.reduce((sum, [from, to]) => sum + to - from, 0) };
    all.push(...list);
    const partPath = join(dir, `leve_engine.${part}.wasm`);
    const partBytes = readFileSync(partPath);
    if (!WebAssembly.Module.imports(new WebAssembly.Module(partBytes)).some((i) => i.kind === 'memory')) throw new Error(`the part ${part} has no memory`);
    if (dataSegments(partBytes).length) throw new Error(`the part ${part} already has data`);
    if (list.length) writeFileSync(partPath, withDataSegments(partBytes, segmentsOf(list)));
  }
  // The engine keeps the rest of each of its segments.
  all.sort((a, b) => a[0] - b[0]);
  const keep = [];
  for (const s of segments) {
    let from = s.address;
    const to = s.address + s.bytes.length;
    for (const [a, b] of all) {
      if (b <= from || a >= to) continue;
      if (a > from) keep.push([from, a]);
      from = Math.max(from, b);
    }
    if (from < to) keep.push([from, to]);
  }
  const engineSegments = segmentsOf(keep);
  writeFileSync(enginePath, withDataSegments(engineBytes, engineSegments));
  // The bytes the parts write (their zeros are the engine's zeros too), filled with 0xa5.
  const poison = segmentsOf(all).map((s) => ({ address: s.address, bytes: new Uint8Array(s.bytes.length).fill(0xa5) }));
  const poisoned = withDataSegments(engineBytes, [...engineSegments, ...poison].sort((a, b) => a.address - b.address));
  return { moved, poisoned };
}

async function main() {
  const force = process.argv.includes('--force');
  const inputs = ['leve_engine.js', 'leve_engine.wasm', 'leve_engine.js.symbols', 'leve_engine.map'].map((name) => join(buildDir, name));
  for (const file of inputs) if (!existsSync(file)) throw new Error(`${file} is missing: run bash tools/leve/setup.sh`);
  const key = createHash('sha256')
    .update(Buffer.concat([...inputs.map((file) => readFileSync(file)), readFileSync(fileURLToPath(import.meta.url))]))
    .digest('hex');
  if (!force && existsSync(join(splitDir, 'parts.json')) && JSON.parse(readFileSync(join(splitDir, 'parts.json'), 'utf8')).key === key) {
    console.log('the engine in parts is up to date');
    return;
  }
  const work = join(buildDir, 'split-work');
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });

  const wasmPath = join(buildDir, 'leve_engine.wasm');
  const wasm = readWasm(readFileSync(wasmPath));
  const count = wasm.bodies.length;
  const names = functionNames(wasm.functionImports);
  const readable = demangle(names);
  const defined = definedBy(linkedObjects());

  const scores = firstScreenScores();
  const started = Date.now();
  const profileKey = createHash('sha256')
    .update(readFileSync(wasmPath))
    .update(readFileSync(fileURLToPath(import.meta.url)))
    .update(scores.join('\n'))
    .digest('hex')
    .slice(0, 16);
  const { called, opened } = await profile(work, scores, join(buildDir, `split-profile-${profileKey}.json`));
  console.log(`first screen: ${opened} of ${scores.length} scores, ${called.size} functions called (${((Date.now() - started) / 1000).toFixed(0)} s)`);

  // 1 and 2: by the objects and by name (`rule`), but not what the first screen calls (`owner`).
  const rule = new Array(count).fill(null);
  const named = new Set();
  for (let i = 0; i < count; i += 1) {
    const byName = PARTS.find((part) => part.functions?.test(readable[i] ?? ''));
    const parts = defined.get(names[i]);
    rule[i] = byName ? byName.name : parts?.size === 1 && [...parts][0] !== null ? [...parts][0] : null;
    if (byName) named.add(byName.name);
  }
  // A name that no longer matches (a function renamed in main.cpp) would leave its part's way in to the engine.
  for (const part of PARTS) if (part.functions && !named.has(part.name)) throw new Error(`no function of the engine is named as the part ${part.name} says`);
  const owner = rule.map((part, i) => (called.has(i) ? null : part));
  const exported = new Set(wasm.exports.filter((e) => e.kind === 0).map((e) => e.index - wasm.functionImports));
  const inTable = new Set([...wasm.inTable].map((index) => index - wasm.functionImports));
  const callersOf = callers(wasmPath, count);
  // 3: what only one part calls, and nothing calls from elsewhere.
  const fixed = (i) => called.has(i) || exported.has(i) || inTable.has(i);
  for (let changed = true; changed; ) {
    changed = false;
    for (let i = 0; i < count; i += 1) {
      if (owner[i] !== null || fixed(i) || !callersOf[i].size) continue;
      const parts = new Set([...callersOf[i]].map((caller) => owner[caller]));
      if (parts.size === 1 && !parts.has(null)) {
        owner[i] = [...parts][0];
        changed = true;
      }
    }
  }
  // 4: but a function of a part that the rest of the engine, or another part, calls directly goes back to the
  // engine, and so, in turn, does what it calls. Binaryen merges functions with the same code into one, under one
  // of their names (e.g. std::set<AudioFxCategory>::insert is also what the layout calls for a std::set<int>): by
  // its name it is a part's, by its callers it is everyone's. The part's own way in stays: a call from a function
  // of the part's own code that runs before it is needed (e.g. leve_play_command's "play" while the settings are
  // the first screen's), through the table (a virtual function), or from JavaScript. Destructors of static arrays
  // (__cxx_global_array_dtor) never run: the engine never exits.
  const neverRuns = (i) => /^__cxx_global_array_dtor/.test(readable[i] ?? '');
  // And first (item L3f2): in a part whose code has no virtual functions (`noVirtuals`), a short function in the table
  // is there as a virtual function of the engine or of another part merged with it, called through the table under
  // the part's name (the Overture import called BrailleInputState::setArticulation so, as one of its classes' virtual
  // setters with the same code): it goes back.
  const noVirtuals = new Set(PARTS.filter((part) => part.noVirtuals).map((part) => part.name));
  for (let i = 0; i < count; i += 1) {
    if (noVirtuals.has(owner[i]) && inTable.has(i) && wasm.bodies[i] <= SHORT_IN_TABLE) {
      owner[i] = null;
      rule[i] = null;
    }
  }
  for (let changed = true; changed; ) {
    changed = false;
    for (let i = 0; i < count; i += 1) {
      const part = owner[i];
      if (part === null) continue;
      const shared = [...callersOf[i]].some((caller) => owner[caller] !== part && rule[caller] !== part && !neverRuns(caller));
      if (shared) {
        owner[i] = null;
        rule[i] = null;
        changed = true;
      }
    }
  }

  // The calls from the engine into a part (each one goes through the table, and loads the part if it is not there).
  const report = { key, parts: {} };
  for (const part of PARTS) {
    const funcs = [];
    const callersOutside = new Map();
    for (let i = 0; i < count; i += 1) {
      if (owner[i] !== part.name) continue;
      funcs.push(i);
      for (const caller of callersOf[i]) {
        if (owner[caller] === part.name) continue;
        const from = owner[caller] ?? 'engine';
        const label = `${from}: ${(readable[caller] ?? String(caller)).slice(0, 120)}${process.env.SPLIT_DEBUG ? ` -> ${(readable[i] ?? String(i)).slice(0, 150)}` : ''}`;
        callersOutside.set(label, (callersOutside.get(label) ?? 0) + 1);
      }
    }
    report.parts[part.name] = {
      functions: funcs.length,
      codeBytes: funcs.reduce((sum, i) => sum + wasm.bodies[i], 0),
      calledFrom: Object.fromEntries([...callersOutside].sort((a, b) => b[1] - a[1])),
    };
    writeFileSync(join(work, `${part.name}.funcs`), funcs.map(String).join('\n') + '\n');
  }

  // 5: wasm-split, one part at a time, each with its placeholders; then the files without the function names, and
  // with binaryen's StackIR optimized as Emscripten's last step writes them (-O3).
  let current = join(work, 'named.wasm');
  writeFileSync(current, withIndexNames(readFileSync(wasmPath), wasm.functionImports, count));
  const outputs = [];
  for (const [n, part] of PARTS.entries()) {
    if (!report.parts[part.name].functions) continue;
    const next = join(work, `engine-${n}.wasm`);
    const piece = join(work, `leve_engine.${part.name}.wasm`);
    run('wasm-split', [
      '--split',
      current,
      ...FEATURES,
      `--split-funcs=@${join(work, `${part.name}.funcs`)}`,
      `--placeholder-namespace=leve-part:${part.name}`,
      '--import-namespace=primary',
      `--export-prefix=${part.name}.`,
      '-g',
      '-o1',
      next,
      '-o2',
      piece,
    ]);
    outputs.push(piece);
    current = next;
  }
  rmSync(splitDir, { recursive: true, force: true });
  mkdirSync(splitDir, { recursive: true });
  const finish = (from, name) => run('wasm-opt', [from, ...FEATURES, '--generate-stack-ir', '--optimize-stack-ir', '--optimize-level=3', '--shrink-level=0', '-o', join(splitDir, name)], { stdio: ['ignore', 'pipe', 'ignore'] });
  finish(current, 'leve_engine.wasm');
  for (const piece of outputs) finish(piece, basename(piece));
  copyFileSync(join(buildDir, 'leve_engine.js'), join(splitDir, 'leve_engine.js'));
  const pieceNames = outputs.map((piece) => basename(piece).split('.')[1]);

  // 6: each part's static data (item L4h).
  const { moved, poisoned } = moveData(splitDir, pieceNames, readFileSync(join(buildDir, 'leve_engine.map'), 'utf8'));
  for (const name of pieceNames) report.parts[name].dataBytes = moved[name].bytes;

  const sizes = (bytes) => ({ wasm: bytes.length, brotli: brotli(bytes) });
  report.before = sizes(readFileSync(wasmPath));
  report.engine = sizes(readFileSync(join(splitDir, 'leve_engine.wasm')));
  for (const piece of outputs) Object.assign(report.parts[basename(piece).split('.')[1]], sizes(readFileSync(join(splitDir, basename(piece)))));

  // The checks. leveparts.js finds each part's table by its name (wasm-split's, from --export-prefix), and each
  // placeholder by its index in it.
  const primary = new WebAssembly.Module(readFileSync(join(splitDir, 'leve_engine.wasm')));
  const tables = new Set(WebAssembly.Module.exports(primary).filter((e) => e.kind === 'table').map((e) => e.name));
  for (const piece of outputs) {
    const name = basename(piece).split('.')[1];
    const placeholders = WebAssembly.Module.imports(primary).filter((i) => i.module === `leve-part:${name}`).map((i) => Number(i.name)).sort((a, b) => a - b);
    if (!tables.has(`${name}.table`) || placeholders.some((index, n) => index !== n)) throw new Error(`the part ${name} has no table of its own`);
  }
  // The first screen's work, with the engine in parts, loads none of them; and with the parts' data in the engine
  // filled with 0xa5 (`poisoned`), it draws the same: the engine reads none of it before its part comes. Each score's
  // draw commands are compared in an order of their own (drawnCommands); and the plain engine runs twice, so a score
  // that still changes from one plain engine to the next is not compared (and parts.json lists it).
  const runs = [];
  for (const wasmBinary of [undefined, poisoned, undefined]) {
    const leve = await startEngine({ engineDir: splitDir, quiet: true, moduleOptions: wasmBinary ? { wasmBinary } : {} });
    const drawn = [];
    firstScreenRun(leve, scores, drawn);
    runs.push(drawn);
    const loaded = Object.keys(leve.engine.leveParts.loaded);
    if (loaded.length) throw new Error(`the first screen loaded parts: ${leve.engine.leveParts.late.join(', ')}`);
  }
  const [plain, withPoison, again] = runs;
  const read = scores.filter((_, i) => plain[i] === again[i] && withPoison[i] !== plain[i]);
  if (read.length) throw new Error(`the first screen read a part's data, with ${read.join(', ')}`);
  report.firstScreenUnstable = scores.filter((_, i) => plain[i] !== again[i]).map((score) => basename(score));
  // Each part, loaded by its placeholders (in Node nothing loads a part before), does its work and loads only itself,
  // with its data written over the poisoned engine's.
  for (const [part, work] of Object.entries(PART_WORK)) {
    if (!outputs.some((piece) => basename(piece) === `leve_engine.${part}.wasm`)) continue;
    const engine = await startEngine({ engineDir: splitDir, quiet: true, moduleOptions: { wasmBinary: poisoned } });
    if (!work(engine)) throw new Error(`the part ${part} did not do its work`);
    const parts = Object.keys(engine.engine.leveParts.loaded);
    if (parts.join() !== part) throw new Error(`${part}'s work loaded the parts ${parts.join(', ')}`);
  }

  writeFileSync(join(splitDir, 'parts.json'), JSON.stringify(report, null, 1));
  rmSync(work, { recursive: true, force: true });
  const kb = (bytes) => `${(bytes / 1000).toFixed(0)} KB`;
  console.log(`engine: ${kb(report.before.brotli)} -> ${kb(report.engine.brotli)} with Brotli`);
  for (const part of PARTS) {
    const r = report.parts[part.name];
    if (r.brotli) console.log(`  ${part.name}: ${r.functions} functions, ${kb(r.dataBytes)} of data, ${kb(r.brotli)}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
