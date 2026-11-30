// Starts the light engine in Node with its data folder, for the tools in this folder.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const cacheDir = resolve(here, '../../.cache/leve');
/** The page's own source (leve/src/), which the tools here share: draw.ts and fonts.ts. */
export const appSourceDir = resolve(here, '../../leve/src');

/**
 * One of the page's TypeScript files as JavaScript a browser runs, for the tools that draw in Chromium.
 * Node imports these files itself (it erases the types); a browser needs them erased first.
 * @param {string} name e.g. 'draw.ts'
 * @param {{ classic?: boolean }} [options] `classic` also drops `export` and `import`, for a plain <script>.
 */
export function browserScript(name, { classic = false } = {}) {
  const emit = process.emitWarning; // stripTypeScriptTypes is "experimental" in Node 22 and says so each time
  process.emitWarning = () => {};
  try {
    const code = stripTypeScriptTypes(readFileSync(join(appSourceDir, name), 'utf8'));
    // A classic script has no modules: the files it is given share one scope, so their imports go.
    return classic ? code.replace(/^import [^;]*;$/gm, '').replace(/^export /gm, '') : code;
  } finally {
    process.emitWarning = emit;
  }
}

/** The engine the page downloads: the build's engine in parts (tools/leve/split-engine.mjs, item L4d). The build
 *  itself, whole, is in .cache/leve/engine. */
export const engineDir = join(cacheDir, 'engine', 'split');

/**
 * @param {{ engineDir?: string, resDir?: string, quiet?: boolean, letter?: boolean, moduleOptions?: object, scoreStyle?: string, partStyle?: string }} [options]
 * `quiet` drops the engine's own log lines (warnings about fonts and so on). `letter` makes Letter the default
 * page size of new and imported scores, as the desktop app does in the countries that use it (else A4).
 * `moduleOptions` go to Emscripten's module as they are (e.g. `wasmBinary`). `scoreStyle` and `partStyle`, style
 * files on disk, are Preferences > Score's "Style for full score" and "Style for parts" (items L3j and L3h), given
 * once as the page gives them when the engine starts.
 * In Node a part of the engine is loaded when a function of it is first called (leveparts.js); `engine.leveParts`
 * says which were.
 */
export async function startEngine({ engineDir: dir = engineDir, resDir = join(cacheDir, 'res'), quiet = false, letter = false, moduleOptions = {}, scoreStyle, partStyle } = {}) {
  const { default: createLeveEngine } = await import(pathToFileURL(join(dir, 'leve_engine.js')).href);
  const log = [];
  const engine = await createLeveEngine({
    print: (t) => (quiet ? log.push(t) : console.log(t)),
    printErr: (t) => (quiet ? log.push(t) : console.error(t)),
    preRun: [(m) => (m.ENV.PAPERSIZE = letter ? 'letter' : 'a4')],
    ...moduleOptions,
  });

  /** Copies the data folder into the engine's in-memory file system, as a web page would after downloading it. */
  const copyTree = (from, to) => {
    engine.FS.mkdirTree(to);
    for (const name of readdirSync(from)) {
      const source = join(from, name);
      if (statSync(source).isDirectory()) copyTree(source, `${to}/${name}`);
      else engine.FS.writeFile(`${to}/${name}`, readFileSync(source));
    }
  };
  copyTree(resDir, '/res');

  // Which data files the engine really reads: what a page would have to download.
  const openedDataFiles = new Set();
  const open = engine.FS.open;
  engine.FS.open = (path, ...rest) => {
    if (typeof path === 'string' && path.startsWith('/res/')) openedDataFiles.add(path.slice(5));
    return open(path, ...rest);
  };

  const call = (name, ret, types = [], values = []) => engine.ccall(name, ret, types, values);
  if (call('leve_init', 'number') !== 1) throw new Error('the engine did not start');
  engine.FS.mkdirTree('/work');
  if (scoreStyle || partStyle) {
    if (scoreStyle) engine.FS.writeFile('/work/score-style.mss', readFileSync(scoreStyle));
    if (partStyle) engine.FS.writeFile('/work/part-style.mss', readFileSync(partStyle));
    call('leve_set_default_styles', 'number', ['string', 'string'], [scoreStyle ? '/work/score-style.mss' : '', partStyle ? '/work/part-style.mss' : '']);
  }

  /** Takes a string the engine allocated and frees it. */
  const text = (pointer) => {
    if (!pointer) return null;
    const value = engine.UTF8ToString(pointer);
    call('leve_free', null, ['number'], [pointer]);
    return value;
  };

  return {
    engine,
    call,
    log,
    openedDataFiles,
    /** Opens and lays out a score file from disk. */
    open(scorePath) {
      const file = `/work/${basename(scorePath)}`;
      engine.FS.writeFile(file, readFileSync(scorePath));
      if (call('leve_open', 'number', ['string'], [file]) !== 1) {
        // What the importer said (item L4c; an engine from before it has no leve_open_error)
        const said = engine._leve_open_error ? text(call('leve_open_error', 'number')) : '';
        // ... and its code (item L4o3: engravingerrors.h's Err)
        const code = engine._leve_open_error_code ? call('leve_open_error_code', 'number') : 0;
        throw Object.assign(new Error(`could not open ${scorePath}${code ? ` [${code}]` : ''}${said ? `: ${said}` : ''}`), { code, said });
      }
    },
    pageCount: () => call('leve_page_count', 'number'),
    pageJson: (index) => text(call('leve_page_json', 'number', ['number'], [index])),
    /** A page painted as the desktop's SvgWriter paints it, each element named (item L6f). */
    pageSvgJson: (index) => text(call('leve_page_svg_json', 'number', ['number'], [index])),
    /** A tag of the score's information, such as workTitle ('' when it has none). */
    metaTag: (tag) => text(call('leve_meta_tag', 'number', ['string'], [tag])) ?? '',
    musicXml: () => text(call('leve_export_musicxml', 'number')),
    /** The MusicXML import's "Infer text type", for the scores opened after it (off, as in the desktop app). */
    setInferTextType: (on) => call('leve_set_import_option', 'number', ['string', 'string'], ['import/musicXml/importInferTextType', on ? '1' : '0']),
    /** A setting of Preferences > Import by the desktop app's key (item L4e), for the scores imported after it. */
    setImportOption(key, value) {
      if (call('leve_set_import_option', 'number', ['string', 'string'], [key, String(value)]) !== 1) throw new Error(`no import setting ${key}`);
    },
    /** Saves the open score as .mscz in the engine's file system and opens that file again. */
    saveAndReopen() {
      const file = '/work/saved.mscz';
      if (call('leve_save_mscz', 'number', ['string'], [file]) !== 1) throw new Error('could not save the score');
      if (call('leve_open', 'number', ['string'], [file]) !== 1) throw new Error('could not open the saved score');
    },
    /**
     * The font file the engine measures a family and style with, under the data folder.
     * @returns {{ file: string, bold: boolean, italic: boolean, substituted: boolean }}
     */
    fontFile: ({ family, bold, italic, type = 0 }) =>
      JSON.parse(text(call('leve_font_file', 'number', ['string', 'number', 'number', 'number'], [family, bold ? 1 : 0, italic ? 1 : 0, type]))),
    heapMB: () => Math.round(engine.HEAPU8.length / 1e6),
  };
}
