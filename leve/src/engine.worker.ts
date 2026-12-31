/// <reference lib="webworker" />
// The engine (MuseScore's engraving code in WebAssembly, tools/leve/engine/) runs here, off the page's thread.
//
// Its data files (fonts, styles, tables: res/ on the site, listed in res/manifest.json) are downloaded on demand, each
// from the folder of its hash (item L29: v/<hash>/…, leve/vite.config.ts).
// Before the engine starts, the worker downloads only what it reads to start (manifest.start). Every other file
// is in the engine's file system from the beginning with its real size, but empty: the first time the engine
// opens it, the worker downloads it then and there, with a synchronous request (allowed in a worker; it blocks
// only this thread). So the engine reads exactly the files the open score needs, without any list kept by hand.
// To spare the waits one after the other on a slow network, before opening a score the worker asks the engine
// which files it will open (leve_wanted_files) and downloads those all at once.
import {
  fontStylesOf,
  imageBytes,
  isQtImage,
  isSvg,
  segoeKerningFileOf,
  segoePairs,
  segoePartFilesByChar,
  segoePartFilesOfPage,
  wholeFontOf,
  withPainterFont,
  type DrawFont,
  type DrawItem,
  type DrawPage,
  type DrawPixmap,
  type DrawState,
  type FaceFile,
} from './draw';
import type { PatternTileAt } from './svgLayer';
import type { SvgFaceOf } from './svgImage';
import type { FilterAt } from './svgFilter';
import { again, fetchAgain, fetchFirst, fetchOnce, NotArrived, offline } from './fetchAgain';
import { fontForBrowser } from './fonts';
import { runPlugin, setPluginWindows, type PluginMessage, type PluginRun } from './pluginRuntime';
import { localeTables, namesLocale, setLocaleTables } from './qmlLocale';
import { displayNameOf, looksUpInstrumentsByName, zipEntries } from './scoreVersion';
import {
  OPEN_SUFFIXES,
  suffixOf,
  type DrawnPage,
  type EngineRequest,
  type EngineResponse,
  type EngineResult,
  type EngineStats,
  type AudioFormat,
  type ExportProgressEvent,
  type ExportRow,
  type HeldScores,
  type ImportOptions,
  type InstrumentSettings,
  type InstrumentsCatalog,
  type ScoreOrders,
  type SelectionState,
  type ContextMenuState,
  type TimelineData,
  type LayoutState,
  type UndoHistory,
  type SelectionFilterState,
  type SelectDialogData,
  type StaffSettings,
  type MetersEvent,
  type MixerState,
  type DrumCell,
  type DrumPreview,
  type KitNoteheads,
  type SymbolIcons,
  type DynamicIcons,
  type SymbolFonts,
  type PaletteCells,
  type SigEditor,
  type KeyCanvas,
  type NoteGroupsDrawn,
  type OpenedScore,
  type OpenWarning,
  type PageFont,
  type PageSize,
  type PartOp,
  type PartsKept,
  type PartsState,
  type PianoKeys,
  type ShownNotation,
  type BrailleIndex,
  type BraillePrefs,
  type BrailleText,
  type PlayCommand,
  type PlayEvent,
  type PlayState,
  type RasterizedMessage,
  type RasterizeEvent,
  type ResManifest,
  type ShadowNote,
  type TemplateList,
  type TemplatePreview,
  type VideoPlan,
  type WriteFormat,
  type WrittenFile,
  EMPTY_SELECTION,
} from './protocol';
import type { TrackSounds } from './soundParts';

interface FsNode {
  contents: Uint8Array | null;
  usedBytes: number;
}
interface Engine {
  FS: {
    mkdirTree(path: string): void;
    writeFile(path: string, data: Uint8Array): void;
    readFile(path: string): Uint8Array;
    unlink(path: string): void;
    lookupPath(path: string): { node: FsNode };
    open: (path: unknown, ...rest: unknown[]) => unknown;
    readdir(path: string): string[];
    stat(path: string): { mode: number };
    isDir(mode: number): boolean;
    rmdir(path: string): void;
    rename(from: string, to: string): void;
  };
  ccall(name: string, returnType: string | null, argTypes?: string[], args?: unknown[]): number;
  UTF8ToString(pointer: number): string;
  HEAPU8: Uint8Array;
  /** MuseScore's web RPC channel (webrpcchannel.cpp): it calls the first to send a message to the audio engine,
   *  and the second is its entry for a message that came from it. */
  main_worker_rpcSend?: (data: Uint8Array) => void;
  main_worker_rpcListen: (data: Uint8Array) => void;
  /** Called by the engine when the playback state changed (leveplayback.cpp). */
  onPlayChange?: () => void;
  /** Called by the engine, while the page shows the mixer's meters, when a channel's signal changed: its id and
   *  the pressure of each side in dBFS (NaN for a side that did not change). */
  onMeter?: (channel: string, left: number, right: number) => void;
  /** Called by the engine while the audio engine writes an exported file, and when the export ends (item L6c). */
  onExportProgress?: (current: number, total: number, stage: number) => void;
  onExportDone?: (id: number, ok: number, message: string) => void;
  /** Item L10q: called by the engine's action "plugin-run" (leveplugins.cpp) with its args: runs the plugin's script
   *  (pluginRuntime.ts), whose requests go to leve_action_plugin while it runs; 1 when it ran. */
  leveRunPlugin?: (args: string) => number;
  /** The engine's parts (tools/leve/engine/leveparts.js, item L4d). */
  leveParts: LeveParts;
  /** Asked by the engine (item L3q2): whether the data file at `file` (its path under res/) is here already. While it
   *  reads a score a first time (leve_wanted_files), it reads none that is not: it notes them instead. */
  leveResReady?: (file: string) => boolean;
}
interface LeveParts {
  load(name: string): Promise<void>;
  loaded: Record<string, unknown>;
  late: string[];
  exports: WebAssembly.Exports | null;
  loadNow(name: string, index: string): void;
  url(name: string): string;
  instantiate(name: string, module: WebAssembly.Module): void;
}
interface EngineOptions {
  print(text: string): void;
  printErr(text: string): void;
  locateFile(path: string): string;
  preRun: ((module: Engine & { ENV: Record<string, string> }) => void)[];
  /** Emscripten's: makes the engine's instance itself, and gives it to `done` (item L3p). */
  instantiateWasm?(imports: WebAssembly.Imports, done: (instance: WebAssembly.Instance, module: WebAssembly.Module) => void): object;
  /** Set by leveparts.js on this same object (Emscripten's Module is the options object). */
  leveParts?: LeveParts;
}
type CreateEngine = (options: EngineOptions) => Promise<Engine>;

/** The countries where the desktop app gives new and imported scores Letter paper, not A4
 *  (EngravingConfiguration::defaultPageSize, by the system's country). Here the country is the browser language's. */
const LETTER_COUNTRIES = ['US', 'CA', 'MX', 'CL', 'CO', 'CR', 'PA', 'GT', 'DO', 'PH'];
const usesLetter = () => {
  const region = (navigator.languages?.[0] ?? navigator.language ?? '').split(/[-_]/)[1]?.toUpperCase() ?? '';
  return LETTER_COUNTRIES.includes(region);
};

let engine: Engine | null = null;
let base = '';
let manifest: ResManifest;
/** Data files not downloaded yet, by their node in the engine's file system. */
const missing = new Map<FsNode, string>();
let loaded = 0;
/** Fonts already sent to the page, which keeps them registered. */
const sentFonts = new Set<string>();
/** The score open in the engine. `key`: the page's name for it (item L7e), 0 for one opened without (the tools). */
interface Opened {
  key: number;
  file: string;
  pageCount: number;
  /** Item L9b: the pages' sizes the page was last given (shown(), redrawn()) */
  sizes?: PageSize[];
  workTitle: string;
}
let opened: Opened | null = null;
/** Item L10q3: while the page's action runs, the message boxes a plugin's window showed (null otherwise: a plugin run
 *  again as a score opens again shows none) */
let pluginMessages: PluginMessage[] | null = null;
/** Item L10q6: the controls of a plugin's window as the script run by the action left them (null outside an action) */
let pluginIds: { ids?: Record<string, unknown> } | null = null;
/** Item L10q20: the windows of users' plugins, once one ran */
let pluginWindows: typeof import('./pluginSession') | null = null;
/** Item L7e: the scores the engine keeps open besides that one, by their keys (leve_score_park), each with its files
 *  moved from SCORE_DIR to a folder of its own in KEPT_DIR. */
const keptScores = new Map<number, Opened>();
/** The scores read from their files in this worker (each opening, also a tab opened again with its changes). */
let scoresRead = 0;
/** Item L7o: the times the Braille keys done again with one layout did not come out as pressed, and the score was
 *  opened again and the keys done again key by key (item L7i); and the keys done again whose layout waited. */
let keysDoneAgainAlone = 0;
let keysWaited = 0;

const resUrl = (file: string) => `${base}v/${manifest.files[file][1]}/res/${file}`;

// The engine's parts (item L4d): tools/leve/split-engine.mjs moves the code of each importer, exporter and of
// playback out of the engine into a file of its own, engine/leve_engine.<part>.wasm. The worker downloads a part
// before the engine needs it, while other things download; the engine itself would load it when one of its
// functions is first called, but waiting, as it waits for a data file.

/** The part each format needs, to open a file with that suffix or to write it (split-engine.mjs, PARTS). */
const OPEN_PARTS: Record<string, string> = {
  musicxml: 'musicxml',
  xml: 'musicxml',
  mxl: 'musicxml',
  gp: 'guitarpro',
  gpx: 'guitarpro',
  gp3: 'guitarpro',
  gp4: 'guitarpro',
  gp5: 'guitarpro',
  gtp: 'guitarpro',
  ptb: 'guitarpro',
  mei: 'mei',
  tef: 'tabledit',
  mid: 'midi',
  midi: 'midi',
  kar: 'midi',
  mgu: 'bb',
  sgu: 'bb',
  md: 'musedata',
  bmw: 'bww',
  bww: 'bww',
  cap: 'capella',
  capx: 'capella',
  ove: 'ove',
  scw: 'ove',
  mnx: 'mnx',
  json: 'mnx',
};
const WRITE_PARTS: Partial<Record<WriteFormat, string>> = { musicxml: 'musicxml', xml: 'musicxml', mxl: 'musicxml', mid: 'midi', mei: 'mei', mnx: 'mnx', lrc: 'lrc', brf: 'braille' };

/** Each part's compiled code, once downloaded: an engine started again (item L4k) loads it from here. */
const partsCompiling: Record<string, Promise<WebAssembly.Module>> = {};

/** Loads one of the engine's parts, if the engine has it and it is not loaded yet. A part that does not come is
 *  asked for again by the engine when it needs it. */
async function loadPart(name: string | undefined): Promise<void> {
  if (!engine || !name || !manifest.parts?.includes(name)) return;
  try {
    const parts = engine.leveParts;
    if (parts.loaded[name]) return;
    const module = await (partsCompiling[name] ??= again(() => compileApart(parts.url(name))).catch((error: unknown) => {
      delete partsCompiling[name];
      throw error;
    }));
    parts.instantiate(name, module);
  } catch {
    // the engine asks for it again
  }
}

// The engine compiled apart (item L3p). Compiling leve_engine.wasm as it downloads (WebAssembly.compileStreaming)
// leaves about 27 MB of malloc in the worker that compiled it, which the browser only collects some 30 seconds
// later, just when a score has opened. So a worker that lives only for that compiles it and hands over the compiled
// module, and is closed: what it leaves goes with it. The download is still compiled as it comes.

/** The short-lived worker's whole script: it compiles the file at the address it is given, and sends the module
 *  with the server's answer and the browser's record of what it downloaded (for leveStats). */
const COMPILER = `onmessage = async ({ data: url }) => {
  let module, status = 0;
  try {
    const response = await fetch(url, { credentials: 'same-origin' });
    status = response.status;
    // (a server that does not say application/wasm: the bytes then, as Emscripten does)
    if (response.ok) module = await (/^application.wasm/.test(response.headers.get('content-type')) ? WebAssembly.compileStreaming(response) : response.arrayBuffer().then((bytes) => WebAssembly.compile(bytes)));
  } catch (e) {
    module = String(e);
  }
  const resources = performance.getEntriesByType('resource').map((r) =>
    ({ name: r.name, initiatorType: r.initiatorType, transferSize: r.transferSize, decodedBodySize: r.decodedBodySize }));
  postMessage({ module, status, resources });
};`;

/** What the short-lived workers downloaded (leveStats' resources). */
const apartResources: EngineStats['resources'] = [];

/** Compiles the WebAssembly file at `url` here, as the engine itself would. */
const compileHere = (url: string): Promise<WebAssembly.Module> =>
  fetchOnce(
    url,
    async (response) => (/^application.wasm/.test(response.headers.get('content-type') ?? '') ? WebAssembly.compileStreaming(response) : WebAssembly.compile(await response.arrayBuffer())),
    { credentials: 'same-origin' },
  );

/** Compiles the WebAssembly file at `url` in a worker of its own, closed once it has sent the module; here, where a
 *  worker cannot start one or cannot send a module. */
function compileApart(url: string): Promise<WebAssembly.Module> {
  if (typeof Worker !== 'function') return compileHere(url);
  return new Promise((resolve, reject) => {
    let worker: Worker;
    const script = URL.createObjectURL(new Blob([COMPILER], { type: 'text/javascript' }));
    try {
      worker = new Worker(script);
    } catch {
      URL.revokeObjectURL(script);
      compileHere(url).then(resolve, reject);
      return;
    }
    const end = (module: unknown, status = 0) => {
      worker.terminate();
      URL.revokeObjectURL(script);
      if (module instanceof WebAssembly.Module) resolve(module);
      // (the server does not have it, now: item L29)
      else if (status >= 400) reject(new NotArrived(url, status));
      else compileHere(url).then(resolve, reject);
    };
    worker.onmessage = ({ data }) => {
      apartResources.push(...(data.resources ?? []));
      end(data.module, data.status);
    };
    worker.onmessageerror = () => end(null);
    worker.onerror = (event) => {
      event.preventDefault();
      end(null);
    };
    worker.postMessage(url);
  });
}

/** The engine's imports with its parts' placeholders, as leveparts.js gives them (Module.instantiateWasm there): a
 *  placeholder called before its part loads the part then and there. */
function withParts(imports: WebAssembly.Imports, parts: () => LeveParts): WebAssembly.Imports {
  const PREFIX = 'leve-part:';
  return new Proxy(imports, {
    get(target, space) {
      if (typeof space !== 'string' || !space.startsWith(PREFIX)) return target[space as string];
      const name = space.slice(PREFIX.length);
      return new Proxy(
        {},
        {
          get:
            (_, index) =>
            (...args: unknown[]) => {
              // (item L4o: the engine is half way through the call that needs the part)
              if (!tryHere(() => parts().loadNow(name, String(index)))) throw new DownloadInEngine(`could not download the engine's part ${name}`);
              return (parts().exports![`${name}.table`] as WebAssembly.Table).get(Number(index))(...args);
            },
        },
      );
    },
  });
}

/** Item L4o: a download the engine waited for that did not come (a data file it opened, or one of its parts). It is
 *  thrown from inside a call into the engine, which it leaves half way, as a break does (item L4k): so the engine is
 *  started again. */
class DownloadInEngine extends Error {}

/** Set while the worker itself reads a data file (engineFontBytes): a download that fails then leaves the engine as
 *  it was. */
let readingHere = 0;

/** The waits before each new try of a download the engine is stopped for, in milliseconds (item L29). */
const TRY_HERE_MS = [500, 1500];
/** What `get` gives, a download the engine waits for in the middle of a call, asked for again after each wait when it throws;
 *  null when it never came. The thread itself waits, turning: nothing else can stop it here (Atomics.wait needs a shared
 *  memory, which the page has not). */
function tryHere<T>(get: () => T): { got: T } | null {
  for (let tries = 0; ; tries += 1) {
    try {
      return { got: get() };
    } catch {
      if (tries >= TRY_HERE_MS.length || offline()) return null;
    }
    const until = performance.now() + TRY_HERE_MS[tries];
    while (performance.now() < until);
  }
}

/** Downloads a data file the engine is opening, while it waits. */
function loadNow(node: FsNode, file: string): void {
  let status = 0;
  const came = tryHere(() => {
    const request = new XMLHttpRequest();
    request.open('GET', resUrl(file), false);
    request.responseType = 'arraybuffer';
    status = 0;
    // (with no answer, the network's, this throws)
    request.send();
    status = request.status;
    if (status !== 200) throw new Error();
    return new Uint8Array(request.response as ArrayBuffer);
  });
  if (came) return put(node, came.got, file);
  const message = `could not download ${file} (${status})`;
  throw readingHere ? new Error(message) : new DownloadInEngine(message);
}

/** Downloads, all at once, the data files in `files` the engine does not have yet, while it waits for none of them. */
async function loadAhead(files: string[]): Promise<void> {
  const e = engine!;
  await Promise.all(
    files.map(async (file) => {
      if (!(file in manifest.files)) return;
      const { node } = e.FS.lookupPath(`/res/${file}`);
      if (!missing.has(node)) return;
      // A font the engine has read: its file stays empty here (releaseFonts), and the engine never opens it again
      // (item L2s).
      if (FONT_FILE.test(file) && engineHasFont(file, e)) return;
      try {
        const bytes = await fetchAgain(resUrl(file), (response) => response.arrayBuffer());
        if (missing.has(node)) put(node, new Uint8Array(bytes), file);
      } catch {
        // it did not come: the engine asks for it once more when it opens it (loadNow)
      }
    }),
  );
}

function put(node: FsNode, bytes: Uint8Array, file: string): void {
  node.contents = bytes;
  node.usedBytes = bytes.length;
  missing.delete(node);
  loaded += 1;
  if (FONT_FILE.test(file)) heldFonts.set(node, file);
}

// The fonts once only (item L3n). The engine reads a font file whole into its own memory, and keeps it there for
// good (LeveFontProvider::face; with triumph, 6.9 MB of fonts, FreeSerif alone 3.3 MB). So once it has, the worker
// lets go of its own copy in the file system: the page's copy and the exports' come from the engine's memory
// (engineFont). Should anything open the file again, it is downloaded again, as a file never opened; but the
// downloads ahead skip it, since the engine itself never opens it again (item L2s).
const FONT_FILE = /\.(?:ttf|otf)$/i;
/** Font files whose bytes the worker's file system still holds. */
const heldFonts = new Map<FsNode, string>();

/** Whether the engine has read the font file `file` (LeveFontProvider keeps each file it read, and never opens it
 *  again). */
function engineHasFont(file: string, e: Engine = engine!): boolean {
  return e.ccall('leve_font_data', 'number', ['string'], [file]) !== 0;
}

/** The bytes of a font file in the engine's memory, or null when the engine has not read it. A view of that memory:
 *  good only until the next call into the engine (its memory can grow and move). */
function engineFont(file: string, e: Engine = engine!): Uint8Array | null {
  const at = e.ccall('leve_font_data', 'number', ['string'], [file]) >>> 0;
  if (!at) return null;
  const size = e.ccall('leve_font_data_size', 'number', ['string'], [file]);
  return e.HEAPU8.subarray(at, at + size);
}

/** Lets go of the worker's copy of each font file the engine has read (after every request). Item L2f: also of a
 *  copy cut to some characters (wholeFontOf) the engine read and then gave up for the whole font, which it has read in
 *  its place. */
function releaseFonts(): void {
  if (!engine) return;
  for (const [node, file] of heldFonts) {
    const whole = wholeFontOf(file);
    if (!engineHasFont(file) && (whole === file || !engineHasFont(whole))) continue;
    // As a file not downloaded yet: empty, with its real size.
    node.contents = new Uint8Array(0);
    missing.set(node, file);
    heldFonts.delete(node);
  }
}

/** Where the styles for full score and for parts of Preferences > Score are (leve_set_default_styles, items L3j
 *  and L3h). */
const SCORE_STYLE = '/work/score-style.mss';
const PART_STYLE = '/work/part-style.mss';

/** What starting the engine again needs (item L4k): the engine's JavaScript, its compiled code and how the page
 *  started it. */
let createEngine: CreateEngine | null = null;
let engineCode: Promise<WebAssembly.Module> | null = null;
let startedWith: { log: boolean; scoreStyle?: string; partStyle?: string } = { log: false };

/** The instruments' names in the app's language (item L5l11), as the page gave them before the Instruments dialog or an
 *  import (item L5l12): kept, so that an engine started again (item L4k) names the instruments of the actions it does
 *  again, and of what it imports, as the first did. */
let instrumentTexts: string | null = null;
const INSTRUMENT_TEXTS = '/work/instruments.txt';
/** Gives the engine the instruments' names (leve_instruments_translate), through a file: too long for the stack. */
function translateInstruments(e: Engine): number {
  if (instrumentTexts === null) return 0;
  e.FS.writeFile(INSTRUMENT_TEXTS, new TextEncoder().encode(instrumentTexts));
  const count = e.ccall('leve_instruments_translate', 'number', ['string'], [INSTRUMENT_TEXTS]) as number;
  e.FS.unlink(INSTRUMENT_TEXTS);
  return count;
}

/** The status bar's texts in the app's language (item L5j2: locales/status.<code>.data.ts), as the page gave them at
 *  the first selection: kept, so that an engine started again says the selection in that language too. */
let statusTexts: string | null = null;
const STATUS_TEXTS = '/work/status.txt';
/** Item L10g: the palettes' texts in the app's language, given when the Palettes panel first opens: with the status
 *  bar's, which the engine translates the palettes with (the contexts "palette" and "action") */
let paletteTexts: string | null = null;
/** The files the palettes' tree reads when the engine builds it (the cells' elements, laid out), downloaded together
 *  before, and not one by one while the engine waits (measured: the panel opened with and without a score; those the
 *  engine has already are skipped) */
const PALETTE_FILES = [
  'fonts/leland/Leland.otf', 'fonts/leland/metadata.json', 'fonts/leland/LelandText.otf', 'fonts/bravura/Bravura.otf',
  'fonts/bravura/metadata.json', 'fonts/bravura/BravuraText.otf', 'fonts/bravura/symcodes.txt', 'fonts/fallback.txt',
  'fonts/edwin/Edwin-Roman.otf', 'fonts/edwin/Edwin-Bold.otf', 'fonts/edwin/Edwin-Italic.otf',
  'fonts/musescoreicon/MusescoreIcon.ttf', 'fonts/cut/FreeSans.ttf', 'data/harmony_to_diagram.xml',
  // Item L10m3: the icons' font is opened as its cut copy first, and read whole for a cell's icon the copy has not got
  'fonts/musescoreicon/cut/MusescoreIcon.ttf',
];
/** Item L10g5: the user's palette tree as the workspace keeps it (PaletteTree::write's XML), where the engine reads it
 *  when it makes the tree (leve::USER_PALETTES); kept here, so that an engine started again has it too. Null: the
 *  default tree. */
let userPalettes: string | null = null;
const USER_PALETTES = '/work/palettes.xml';
function putUserPalettes(e: Engine): void {
  if (userPalettes !== null) e.FS.writeFile(USER_PALETTES, new TextEncoder().encode(userPalettes));
  else {
    try {
      e.FS.unlink(USER_PALETTES);
    } catch {
      // (none there)
    }
  }
}
/** Item L10g6: the Master palette's editors' palettes the user changed (PaletteConfiguration's keySignaturesDirPath and
 *  timeSignaturesDirPath: Palette::writeToFile's files), where the engine reads them when it first makes the editors'
 *  palettes (leve::KEY_SIGNATURES and TIME_SIGNATURES) */
const KEY_SIGNATURES = '/work/keysigs';
const TIME_SIGNATURES = '/work/timesigs';
function putSigFiles(e: Engine, files: { keys: Uint8Array | null; times: Uint8Array | null }): void {
  if (files.keys) e.FS.writeFile(KEY_SIGNATURES, files.keys);
  if (files.times) e.FS.writeFile(TIME_SIGNATURES, files.times);
}
function translateStatus(e: Engine): number {
  if (statusTexts === null && paletteTexts === null) return 0;
  const texts = [statusTexts, paletteTexts].filter((t) => t !== null).join('\n');
  e.FS.writeFile(STATUS_TEXTS, new TextEncoder().encode(texts));
  const count = e.ccall('leve_status_translate', 'number', ['string'], [STATUS_TEXTS]) as number;
  e.FS.unlink(STATUS_TEXTS);
  return count;
}

/** The hash of res/manifest.json, which the build puts here (leve/vite.config.ts). */
declare const __LEVE_MANIFEST__: string;
const engineUrl = (file: string) => `${base}v/${manifest.engine}/engine/${file}`;

async function init(pageBase: string, log = false, scoreStyle?: string, partStyle?: string): Promise<EngineResult['init']> {
  if (engine) return { ready: true, audio: manifest.audio ?? null, video: manifest.video ?? null };
  base = pageBase;
  // Item L29: what does not come here is asked for again by the page, with a new worker (engineClient.ts), so each file is
  // asked for once. The list has its hash in this code: it is always the one this code was made with.
  manifest = await fetchOnce(`${base}v/${__LEVE_MANIFEST__}/res/manifest.json`, (response) => response.json() as Promise<ResManifest>);
  // The engine's code, its JavaScript and the files it reads to start come down together.
  engineCode = compileApart(engineUrl('leve_engine.wasm'));
  engineCode.catch(() => {}); // (seen in startEngine)
  const script = engineUrl('leve_engine.js');
  const [create, first] = await Promise.all([
    import(/* @vite-ignore */ script).then(
      (m: { default: CreateEngine }) => m.default,
      (error: unknown) => {
        // (what a browser says of a script that did not come)
        throw error instanceof TypeError ? new NotArrived(script, 0) : error;
      },
    ),
    Promise.all(manifest.start.map(async (file) => [file, new Uint8Array(await fetchOnce(resUrl(file), (response) => response.arrayBuffer()))] as const)),
  ]);
  createEngine = create;
  startedWith = { log, scoreStyle, partStyle };
  engine = await startEngine(new Map(first));
  return { ready: true, audio: manifest.audio ?? null, video: manifest.video ?? null };
}

/** Puts `files` (data files, by their name in res/) in the engine's file system, empty and not downloaded yet: the
 *  engine sees their sizes, and each is downloaded when the engine opens it. */
function addDataFiles(e: Engine, files: ResManifest['files']): void {
  const directories = new Set<string>();
  for (const [file, [size]] of Object.entries(files)) {
    const path = `/res/${file}`;
    const dir = path.slice(0, path.lastIndexOf('/'));
    if (!directories.has(dir)) {
      e.FS.mkdirTree(dir);
      directories.add(dir);
    }
    e.FS.writeFile(path, new Uint8Array(0));
    const { node } = e.FS.lookupPath(path);
    node.usedBytes = size;
    missing.set(node, file);
  }
}

/** Makes an engine and starts it, with `files` (data files already downloaded, by their name) in its file system. */
async function startEngine(files: Map<string, Uint8Array>): Promise<Engine> {
  const { log, scoreStyle, partStyle } = startedWith;
  let failed!: (reason: unknown) => void;
  const failure = new Promise<never>((_, reject) => (failed = reject));
  const options: EngineOptions = {
    print: log ? (line) => console.log('[engine]', line) : () => {},
    printErr: log ? (line) => console.log('[engine]', line) : () => {},
    locateFile: engineUrl,
    preRun: [(module) => (module.ENV.PAPERSIZE = usesLetter() ? 'letter' : 'a4')],
    instantiateWasm(imports, done) {
      const parts = () => options.leveParts!;
      engineCode!
        .then((module) => WebAssembly.instantiate(module, withParts(imports, parts)).then((instance) => ({ module, instance })))
        .then(({ module, instance }) => {
          parts().exports = instance.exports;
          done(instance, module);
        }, failed);
      return {};
    },
  };
  const e = await Promise.race([createEngine!(options), failure]);

  addDataFiles(e, manifest.files);
  for (const [file, bytes] of files) if (file in manifest.files) put(e.FS.lookupPath(`/res/${file}`).node, bytes, file);
  e.leveResReady = (file) => {
    if (!(file in manifest.files)) return true;
    try {
      return !missing.has(e.FS.lookupPath(`/res/${file}`).node);
    } catch {
      return true;
    }
  };

  const open = e.FS.open;
  e.FS.open = (path: unknown, ...rest: unknown[]) => {
    if (typeof path === 'string' && path.startsWith('/res/') && missing.size) {
      let node: FsNode | null = null;
      try {
        node = e.FS.lookupPath(path).node;
      } catch {
        // not a data file: the engine gets its usual answer
      }
      const file = node && missing.get(node);
      if (node && file) loadNow(node, file);
    }
    return open(path, ...rest);
  };

  if (e.ccall('leve_init', 'number') !== 1) throw new Error('the engine did not start');
  e.FS.mkdirTree('/work');
  putUserPalettes(e);
  translateInstruments(e);
  translateStatus(e);
  // Item L10q: a plugin run (also one done again when a score opens again) calls the worker back to run its script
  // (item L10q3: the message boxes of a plugin's window go to the page with the action's windows)
  e.leveRunPlugin = (args) =>
    runPlugin(
      JSON.parse(args) as PluginRun,
      (request) => onHeap(e, request, (pointer) => text(e.ccall('leve_action_plugin', 'number', ['number'], [pointer]))),
      console,
      (message) => pluginMessages?.push(message),
      (ids) => {
        if (pluginIds) pluginIds.ids = ids;
      },
    );
  // The default styles, read once as the desktop reads them when it starts (DefaultStyle::init): every score opened
  // or imported after it starts from the style for full score (EngravingProject::create), and every part made from
  // the style for parts. Their fonts are downloaded when a score or a part first lays them out.
  if (scoreStyle !== undefined || partStyle !== undefined) {
    if (scoreStyle !== undefined) e.FS.writeFile(SCORE_STYLE, new TextEncoder().encode(scoreStyle));
    if (partStyle !== undefined) e.FS.writeFile(PART_STYLE, new TextEncoder().encode(partStyle));
    e.ccall('leve_set_default_styles', 'number', ['string', 'string'], [
      scoreStyle !== undefined ? SCORE_STYLE : '',
      partStyle !== undefined ? PART_STYLE : '',
    ]);
  }
  return e;
}

// --- An engine that broke (item L4k). A WebAssembly trap (a division by zero, where the desktop app crashes: two
// MuseData files of MuseScore's tests, item L4b) or an abort leaves the engine half way: its stack pointer, the
// statics it was changing (ScoreLoad's count) and what it had allocated stay as they were. So it is not used again:
// a clean engine takes its place, from the code compiled at the start and with the data files already downloaded,
// and the old one, its memory with it, is let go. The page opens its score again (as a tab that comes back does).

/** Whether `error` came from the engine breaking, not from a request it refused. A C++ exception that nothing in the
 *  engine caught (a WebAssembly exception, item L4c: only the MNX module catches them) left it half way too, and so
 *  did a download it waited for that failed (item L4o). */
function engineBroke(error: unknown): boolean {
  return (
    error instanceof DownloadInEngine ||
    error instanceof WebAssembly.RuntimeError ||
    (typeof WebAssembly.Exception === 'function' && error instanceof WebAssembly.Exception) ||
    (error instanceof RangeError && /call stack/i.test(error.message))
  );
}

/** The app's playback settings (playCommand "settings" and "soundfont-lowpass"), given again to a new engine. */
const appCommands = new Map<PlayCommand, number>();
/** Item L9r13: Preferences > Note input's settings (leve_note_input_prefs: flags and duration), given again to a new
 *  engine. */
let noteInputPrefs: [number, number] | null = null;
/** Item L9r19: the grid of Edit grid (leve_set_grid), given again to a new engine. */
let gridSize: [number, number] | null = null;
/** The memory of each engine that broke, to see that it is let go. */
const brokenEngines: WeakRef<ArrayBufferLike>[] = [];
/** The worker's end of the link to the audio engine (playInit). */
let audioPort: MessagePort | null = null;

async function restart(): Promise<void> {
  const old = engine;
  if (!old) return;
  engine = null;
  // (item L10q20: the elements a plugin's window held were that engine's: the window goes on from what the page has)
  pluginWindows?.forgetWindows();
  brokenEngines.push(new WeakRef(old.HEAPU8.buffer));
  // The data files it had, for the new one, and the fonts it read into its own memory (a lookup in a map: it still
  // answers that). What it did not have is downloaded when the new one opens it.
  const files = new Map<string, Uint8Array>();
  for (const file of Object.keys(manifest.files)) {
    try {
      const { node } = old.FS.lookupPath(`/res/${file}`);
      if (!missing.has(node) && node.contents) {
        files.set(file, node.contents.subarray(0, node.usedBytes));
      } else if (FONT_FILE.test(file)) {
        const bytes = engineFont(file, old);
        if (bytes) files.set(file, bytes.slice());
      }
    } catch {
      // not there: downloaded when opened
    }
  }
  missing.clear();
  heldFonts.clear();
  loaded = 0;
  opened = null;
  // (and the scores it kept: the page opens each one again when its tab comes back)
  keptScores.clear();
  exportNotation = -2;
  brailleStarted = false;
  brailleApplied = null;
  // The audio engine keeps the old engine's tracks: the page starts a new one at the next Play.
  playing = false;
  released = false;
  if (audioPort) {
    audioPort.onmessage = null;
    audioPort.close();
    audioPort = null;
  }
  scope.clearTimeout(playFlush);
  playFlush = 0;
  meterChanged.clear();
  for (const done of exportsWaiting.values()) done('the engine stopped');
  exportsWaiting.clear();
  exportedFiles.clear();
  videoOn = false;
  for (const request of waitingPages.splice(0)) scope.postMessage({ id: request.id, ok: false, error: 'the engine stopped' } satisfies EngineResponse);
  const start = async () => {
    missing.clear();
    heldFonts.clear();
    loaded = 0;
    const e = await startEngine(files);
    for (const [command, value] of appCommands) e.ccall('leve_play_command', null, ['string', 'number'], [command, value]);
    if (noteInputPrefs) e.ccall('leve_note_input_prefs', 'number', ['number', 'number'], noteInputPrefs);
    if (gridSize) e.ccall('leve_set_grid', null, ['number', 'number'], gridSize);
    engine = e;
    startAgain = null;
    if (metersOn) {
      await loadPart('playback');
      e.ccall('leve_mixer_meters', null, ['number'], [1]);
    }
  };
  startAgain = start;
  await start();
}

/** Item L4o: a new engine that did not start (a download it waited for failed too, the network gone): the next
 *  request starts it again, with the same files. */
let startAgain: (() => Promise<void>) | null = null;

function text(pointer: number): string | null {
  if (!engine || !pointer) return null;
  const value = engine.UTF8ToString(pointer);
  engine.ccall('leve_free', null, ['number'], [pointer]);
  return value;
}

/** Item L9g: `value` as a C string in the engine's heap for `use`, then freed. ccall puts a "string" argument on the
 *  stack (1 MB), and the clipboard a paste takes (a whole score copied) can be larger. */
function onHeap<T>(e: Engine, value: string, use: (pointer: number) => T): T {
  const bytes = new TextEncoder().encode(value);
  const pointer = e.ccall('malloc', 'number', ['number'], [bytes.length + 1]);
  if (!pointer) throw new Error('no memory for an argument');
  e.HEAPU8.set(bytes, pointer);
  e.HEAPU8[pointer + bytes.length] = 0;
  try {
    return use(pointer);
  } finally {
    e.ccall('free', null, ['number'], [pointer]);
  }
}

/** Item L9g: MuseScore's clipboard (what NotationInteraction::copySelection puts on the system's): the engine's last
 *  copy or cut, "<MIME type>\n<data>", for every score this worker's engine opens (the app's tabs); "" before any. */
let clipboard = '';
/** Item L9r4: the actions that paste MuseScore's clipboard (and the swap, which also puts the old selection on it) */
const TAKES_CLIPBOARD = new Set([
  'action://notation/paste',
  'notation-paste-half',
  'notation-paste-double',
  'notation-paste-special',
  'notation-swap',
]);

/** A page's draw commands: for the page's canvas (`canvas`, item L9b), as if nothing were selected (the selection is
 *  drawn over it), or else as the desktop exports it, with the selection there is. */
function pageJson(index: number, canvas = false): string {
  const json = text(engine!.ccall('leve_page_json', 'number', ['number', 'number'], [index, canvas ? 1 : 0]));
  if (json === null) throw new Error(`no page ${index + 1}`);
  return json;
}

function close(): void {
  // What plays stops, and the score's tracks leave the audio engine (or, the audio engine let go, where its playback
  // stood is forgotten, item L5v).
  if (playing || released) engine!.ccall('leve_play_reset', null);
  removeAll(SCORE_DIR);
  opened = null;
}

// --- Item L7e: more than one score open in the engine (leve_score_park, leve_score_resume, leve_score_drop in
// tools/leve/engine/main.cpp). The score open is kept under its key when another opens or comes back, with its files
// moved aside: each score opens from SCORE_DIR, as before (its file's path is in the score, a header's $F), and is back
// there while it is the one open, so that saving reads its own file (writeProjectExtras).

/** Where the scores kept have their files, each in a folder named by its key. */
const KEPT_DIR = '/work/kept';

/** The score open is kept (one opened without a key is closed, as before). */
function park(): void {
  const e = engine!;
  if (opened && opened.key && e.ccall('leve_score_park', 'number', ['number'], [opened.key]) === 1) {
    // Its Braille panel and six-key input with it, in note input or not (item L7f), once the panel started
    if (e.leveParts.loaded.braille) e.ccall('leve_braille_keep', null, ['number'], [opened.key]);
    e.FS.mkdirTree(KEPT_DIR);
    removeAll(`${KEPT_DIR}/${opened.key}`);
    if (exists(SCORE_DIR)) e.FS.rename(SCORE_DIR, `${KEPT_DIR}/${opened.key}`);
    keptScores.set(opened.key, opened);
    opened = null;
    return;
  }
  close();
}

const exists = (path: string) => {
  try {
    engine!.FS.stat(path);
    return true;
  } catch {
    return false;
  }
};

/** The scores the engine holds, for the page, and what it has allocated. */
const held = (): HeldScores['held'] => ({
  open: opened?.key ?? 0,
  kept: [...keptScores.keys()],
  usedMB: engine ? engine.ccall('leve_heap_used_kb', 'number') / 1024 : 0,
});

/** The score kept under `key` is the open one again (the one open is kept), or null when it is not kept. */
function useScore(key: number): (ShownNotation & HeldScores) | null {
  if (!engine) throw new Error('the engine has not started');
  if (opened?.key === key) return { ...shown(), held: held() };
  const state = keptScores.get(key);
  if (!state) return null;
  park();
  keptScores.delete(key);
  if (engine.ccall('leve_score_resume', 'number', ['number'], [key]) !== 1) {
    if (engine.leveParts.loaded.braille) engine.ccall('leve_braille_drop', null, ['number'], [key]);
    removeAll(`${KEPT_DIR}/${key}`);
    return null;
  }
  // Its Braille panel as it was, and its note input where it was (item L7f)
  if (engine.leveParts.loaded.braille) engine.ccall('leve_braille_back', null, ['number'], [key]);
  removeAll(SCORE_DIR);
  if (exists(`${KEPT_DIR}/${key}`)) engine.FS.rename(`${KEPT_DIR}/${key}`, SCORE_DIR);
  opened = state;
  return { ...shown(), held: held() };
}

/** The engine lets the score `key` go: one kept, or the one open (then none is). */
function dropScore(key: number): void {
  const e = engine;
  if (!e || !key) return;
  if (opened?.key === key) park();
  if (!keptScores.has(key)) return;
  // The Braille panel forgets the elements it has (they may be this score's), once it started (item L3f)
  // (and the panel kept with it, item L7f)
  if (e.leveParts.loaded.braille) {
    e.ccall('leve_braille_forget', null);
    e.ccall('leve_braille_drop', null, ['number'], [key]);
  }
  e.ccall('leve_score_drop', 'number', ['number'], [key]);
  removeAll(`${KEPT_DIR}/${key}`);
  keptScores.delete(key);
}

/** No score left: the engine lets them all go. */
function closeAll(): void {
  if (!engine) return;
  if (opened?.key) dropScore(opened.key);
  else close();
  for (const key of [...keptScores.keys()]) dropScore(key);
}

/** What opening any score reads: the instrument list, the score orders (leve_open) and the default text font,
 *  which leve_wanted_files opens first. And the fallback music font's symbol codes (item L2m, 1 KB with Brotli): what a <sym>
 *  in a text (most scores), MusicXML's import (text2syms) and MEI's ask Bravura for, which the engine reads from
 *  this table instead of the font, as it reads them, so before leve_wanted_files could tell. And the symbols each
 *  music font has not got (item L2o), which leve_wanted_files reads to guess that the layout will open Bravura. And what
 *  each text font's copy cut to the Latin, Greek and Cyrillic scripts covers (item L2t, 0.9 KB with Brotli), which
 *  leve_wanted_files reads to ask for the whole font, without the copy, for a text the copy does not cover. And what
 *  each font of the prototype has (item L2d, fonts/fallback.txt, 4 KB with Brotli), which leve_wanted_files reads for a
 *  text with a character beyond Latin Extended-B to ask for the fonts it falls back to (many scores have one: a dash,
 *  a quote, a flat). */
const OPEN_FILES = [
  'engraving/instruments/instruments.xml',
  'engraving/instruments/orders.xml',
  'fonts/edwin/Edwin-Roman.otf',
  'fonts/bravura/symcodes.txt',
  'fonts/fallbacksyms.txt',
  'fonts/cut/coverage.txt',
  'fonts/fallback.txt',
];

/** Item L2p: what reading a score opens before leve_wanted_files can tell, since its own first reading opens it. The
 *  default chord list, chords_std.xml (2 KB with Brotli: the style's chordDescriptionFile, Score::checkChordList):
 *  an imported file is read with the default style, and a MuseScore file reads it when it has no chord list of its
 *  own (chordlist.xml: MscLoader; triumph has one). And Guitar Pro's style (GuitarProReader::read, 0.5 KB). Item
 *  L3q2: and Overture's table of the GB18030 characters (43 KB), which reading every .ove of the sweep opened, with
 *  the default character set of Preferences > Import (GBK). */
const CHORD_LIST = 'engraving/styles/chords_std.xml';
const READ_FIRST: Record<string, string[]> = {
  ...Object.fromEntries(['gp', 'gpx', 'gp3', 'gp4', 'gp5', 'gtp', 'ptb'].map((suffix) => [suffix, ['engraving/styles/gp-style.mss']])),
  ove: ['codecs/gb18030-2.bin'],
};

function readFirst(suffix: string, bytes: Uint8Array, folder: WrittenFile[]): string[] {
  const OWN_CHORD_LIST = 'chordlist.xml';
  let own = false;
  if (suffix === 'mscz' || suffix === 'mscz~') own = zipEntries(bytes).some((entry) => entry.name === OWN_CHORD_LIST);
  else if (suffix === 'mscx') own = folder.some((file) => file.path.replace(/^\.?\//, '') === OWN_CHORD_LIST);
  // A single-file score (MscIoMode::XmlFile) has its files inside it, by name
  else if (suffix === 'mscs') own = new TextDecoder().decode(bytes).includes(OWN_CHORD_LIST);
  return [...(own ? [] : [CHORD_LIST]), ...(READ_FIRST[suffix] ?? [])];
}

/** The scores already read once to learn their data files, by name and size. */
const probed = new Set<string>();

/** The data files opening `file` will most likely read, by reading it a first time (leve_wanted_files); and (item
 *  L3q2) those that reading opens itself and that are not here yet (leve_wanted_missed), which it did not read. */
function wantedFiles(file: string): { files: string[]; missed: string[] } {
  try {
    const files = JSON.parse(text(engine!.ccall('leve_wanted_files', 'number', ['string'], [file])) ?? '[]') as string[];
    const missed = JSON.parse(text(engine!.ccall('leve_wanted_missed', 'number')) ?? '[]') as string[];
    return { files, missed };
  } catch {
    // Only a guess: without it, the engine downloads each file when it opens it.
    return { files: [], missed: [] };
  }
}

/** Item L3q2: how many times a score is read to learn its files, at most. A score from MuseScore 3 reads a style of
 *  that version's defaults, a chord list and its music font (reunion.mscz: and the fallback one, for its dynamics),
 *  which the first reading notes, all together; the second reads them and makes the guess. */
const WANTED_READINGS = 3;

/** Downloads, all at once, the data files opening `file` will most likely read: the files its first reading noted
 *  (it did not have them) come first, and it is read again with them, until it notes none. */
async function loadWanted(file: string): Promise<void> {
  for (let reading = 1; ; reading += 1) {
    const { files, missed } = wantedFiles(file);
    if (!missed.length || reading === WANTED_READINGS) {
      await loadAhead([...missed, ...files]);
      return;
    }
    await loadAhead(missed);
  }
}

/** The open score is in a folder of its own: an .mscx is read with the files next to it (MscReader::DirReader takes
 *  the file's folder for the score's, and the main file by the file's name). */
const SCORE_DIR = '/work/score';

/** Where the import style file of Preferences > Import is (leve_set_import_option, item L4e). */
const IMPORT_STYLE = '/work/import-style.mss';

/** Preferences > Import, for the imports after it: every setting, and the import style file or none. */
function setImportOptions(prefs: ImportOptions): void {
  for (const [key, value] of prefs.options) engine!.ccall('leve_set_import_option', 'number', ['string', 'string'], [key, value]);
  if (prefs.style !== undefined) {
    engine!.FS.mkdirTree('/work');
    engine!.FS.writeFile(IMPORT_STYLE, new TextEncoder().encode(prefs.style));
  }
  engine!.ccall('leve_set_import_option', 'number', ['string', 'string'], ['import/style/styleFile', prefs.style !== undefined ? IMPORT_STYLE : '']);
}

/** Item L45b: the instruments of a MIDI, MEI or MNX file MuseScore wrote, just read, known by all the file tells of
 *  them. Should that fail, the score is read again as the importer leaves it. */
function knowAgain(known: typeof import('./knownInstruments') | null, file: string, suffix: string, bytes: ArrayBuffer): void {
  try {
    known?.knowInstruments(engine!, suffix, new Uint8Array(bytes), instrumentTexts);
  } catch (error) {
    console.warn('the instruments of the file were not known again', error);
    if (engine!.ccall('leve_open', 'number', ['string'], [file]) !== 1) throw error;
  }
}

async function openScore(
  name: string,
  bytes: ArrayBuffer,
  mixer?: string,
  folder: WrittenFile[] = [],
  parts?: PartsKept,
  prefs?: ImportOptions,
  key = 0,
  newScore?: string,
): Promise<OpenedScore & HeldScores> {
  if (!engine) throw new Error('the engine has not started');
  // The score open is kept under its key (item L7e); a copy of this one the engine still keeps goes
  park();
  if (key) dropScore(key);
  removeAll(SCORE_DIR);
  if (newScore !== undefined) return makeScore(name, newScore, mixer, parts, key);
  if (prefs) setImportOptions(prefs);
  const suffix = suffixOf(name);
  if (!OPEN_SUFFIXES.includes(suffix)) throw new Error(`.${suffix} files do not open yet`);
  // The engine picks the importer by the suffix, as MuseScore does.
  const file = `${SCORE_DIR}/score.${suffix}`;
  engine.FS.mkdirTree(SCORE_DIR);
  if (suffix === 'mscx') {
    // In the order of their names, as the desktop's file system lists them: the engine lists the parts (Excerpts/)
    // in the order the files were written, and numbers them so when it saves.
    const byName = [...folder].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    for (const other of byName) {
      // Only paths inside the folder; the main file is the one given.
      const parts = other.path.split('/').filter((part) => part && part !== '.' && part !== '..');
      if (!parts.length || (parts.length === 1 && parts[0].toLowerCase() === 'score.mscx')) continue;
      if (parts.length > 1) engine.FS.mkdirTree(`${SCORE_DIR}/${parts.slice(0, -1).join('/')}`);
      engine.FS.writeFile(`${SCORE_DIR}/${parts.join('/')}`, other.bytes);
    }
  }
  // Item L45b: downloaded only for these; without it, the instruments are the importer's
  const known = /^(midi?|kar|mei|mnx|json)$/i.test(suffix) ? await import('./knownInstruments').catch(() => null) : null;
  engine.FS.writeFile(file, known ? known.wholeParts(suffix, new Uint8Array(bytes)) : new Uint8Array(bytes));
  // The engine waits for each data file it opens, one after the other. So the files are downloaded before,
  // all at once: first what every score reads (and the part that reads this format), then what this one will.
  await Promise.all([loadAhead([...OPEN_FILES, ...readFirst(suffix, new Uint8Array(bytes), folder)]), loadPart(OPEN_PARTS[suffix]), mixer ? loadPart('playback') : null]);
  // Once per file: a tab that comes back opens its score again, with its files already here.
  const probeKey = `${name}|${bytes.byteLength}`;
  if (!probed.has(probeKey)) {
    probed.add(probeKey);
    await loadWanted(file);
  }
  scoresRead += 1;
  const status = engine.ccall('leve_open', 'number', ['string'], [file]);
  if (status === -1) throw new Error(`.${suffix} files do not open yet`);
  if (status !== 1) {
    // What the importer said, for the desktop's window for a file it cannot read (item L4c); '' for its default text.
    // (item L4o: with the file's name where it says the engine's path, as the desktop says the user's path)
    const readError = (text(engine.ccall('leve_open_error', 'number')) ?? '').split(file).join(name);
    // ... and its code, by which the desktop picks its window (item L4o3)
    const readCode = engine.ccall('leve_open_error_code', 'number') as number;
    throw Object.assign(new Error(`could not open ${name}`), { readError, readCode });
  }
  // An SVG image without a viewBox, width or height has the size of its drawing's bounds, which the page measures
  // (item L4t2): the score opens again with them, before anything else reads it.
  if ((await measureSvgImages()) && engine.ccall('leve_open', 'number', ['string'], [file]) !== 1) throw new Error(`could not open ${name}`);
  // Opening changed the mixer of a file that had one, as the desktop's audio engine does when it adds the tracks (a
  // Muse Sounds sound the web has not becomes MS Basic, item L5q): the score is not saved
  const mixerChanged = engine.ccall('leve_open_mixer_changed', 'number') === 1;
  // The score shown first is marked open, as the desktop's (item L5l13): one the file had not open is not saved
  const markedOpen = engine.ccall('leve_open_marked_open', 'number') === 1;
  knowAgain(known, file, suffix, bytes);
  const workTitle = text(engine.ccall('leve_meta_tag', 'number', ['string'], ['workTitle'])) ?? '';
  // What the desktop app would have said in a window while it read the file (item L4l)
  const warnings = JSON.parse(text(engine.ccall('leve_open_warnings', 'number')) ?? '[]') as OpenWarning[];
  // The name the desktop shows on the tab (NotationProject::displayName, item L5l15): "reunion.mscz" for an import
  const displayName = await displayNameOf(name, new Uint8Array(bytes), name);
  opened = { key, file, pageCount: 0, workTitle };
  const main = mainSizes();
  await putBack(parts, mixer, () => {
    if (engine!.ccall('leve_open', 'number', ['string'], [file]) !== 1) return false;
    knowAgain(known, file, suffix, bytes);
    return true;
  }, name);
  return { ...shown(), workTitle, mainSizes: main, warnings, mixerChanged, markedOpen, displayName, held: held() };
}

/** Item L10a: File > New. The engine makes the new score of `options` (the page's NewScoreOptions as JSON,
 *  leve_new_score), as the desktop's New score dialog does, and it is the score open, as one opened from a file. Named
 *  `name` (its title with ".mscz"); a tab that comes back is made again from the same options, with what was done. */
async function makeScore(name: string, options: string, mixer?: string, parts?: PartsKept, key = 0): Promise<OpenedScore & HeldScores> {
  const e = engine!;
  // What making it reads: the instrument list and the orders, the default text font, the chord list (checkChordList)
  await Promise.all([loadAhead([...OPEN_FILES, CHORD_LIST]), mixer ? loadPart('playback') : null]);
  // Item L10a2: made from a template (its index in res/templates.json): the engine reads the template's folder
  const chosen = JSON.parse(options) as { template?: number | string };
  if (typeof chosen.template === 'number') {
    const file = await templateFile(chosen.template);
    await loadWanted(file);
    options = JSON.stringify({ ...chosen, template: file });
  }
  scoresRead += 1;
  const make = () => e.ccall('leve_new_score', 'number', ['string'], [options]) === 1;
  if (!make()) throw new Error(`could not make ${name}`);
  const markedOpen = e.ccall('leve_open_marked_open', 'number') === 1;
  const workTitle = text(e.ccall('leve_meta_tag', 'number', ['string'], ['workTitle'])) ?? '';
  opened = { key, file: '', pageCount: 0, workTitle };
  const main = mainSizes();
  await putBack(parts, mixer, make, name);
  // NotationProject::displayName of a new score: its title (the dialog gives "Untitled score" for none)
  return { ...shown(), workTitle, mainSizes: main, warnings: [], mixerChanged: false, markedOpen, displayName: workTitle || name.replace(/\.mscz$/, ''), held: held() };
}

/** Item L10a2: MuseScore's score templates (tools/leve/templates.mjs: res/templates.json), read the first time the New
 *  score dialog's tab "Create from template" asks for them. */
type TemplatePack = TemplateList & { templates: { category: number; title: string; path: string; files: Record<string, string> }[] };
let templatePack: Promise<TemplatePack> | null = null;
const TEMPLATES_FILE = 'templates.json';
const TEMPLATES_DIR = '/work/templates';

function templates(): Promise<TemplatePack> {
  templatePack ??= (async () => {
    await loadAhead([TEMPLATES_FILE]);
    return JSON.parse(new TextDecoder().decode(engine!.FS.readFile(`/res/${TEMPLATES_FILE}`))) as TemplatePack;
  })();
  // (a download that failed is tried again the next time)
  templatePack.catch(() => (templatePack = null));
  return templatePack;
}

/** The template `index`'s .mscx in the engine's file system, its folder written there the first time (as a folder the
 *  user opens, item L4i: MscReader's DirReader reads the files next to it). */
async function templateFile(index: number): Promise<string> {
  const pack = await templates();
  const template = pack.templates[index];
  if (!template) throw new Error(`no template ${index}`);
  const dir = `${TEMPLATES_DIR}/${index}`;
  const file = `${dir}/${template.path}`;
  const e = engine!;
  let written = true;
  try {
    e.FS.lookupPath(file);
  } catch {
    written = false;
  }
  if (!written) {
    for (const [path, content] of Object.entries(template.files)) {
      const at = `${dir}/${path}`;
      e.FS.mkdirTree(at.slice(0, at.lastIndexOf('/')));
      e.FS.writeFile(at, new TextEncoder().encode(content));
    }
  }
  return file;
}

/** The dialog's preview of the template `index` (TemplatePaintView): its first page, drawn by the engine without
 *  touching the score open. */
async function templatePreview(index: number): Promise<{ result: TemplatePreview; transfer: Transferable[] } | null> {
  const file = await templateFile(index);
  await loadWanted(file);
  const e = engine!;
  const json = text(e.ccall('leve_template_preview', 'number', ['string'], [file]));
  if (json === null) return null;
  const drawn = await drawnFrom(json);
  const size: [number, number] = [e.ccall('leve_template_preview_size', 'number', ['number'], [0]) as number, e.ccall('leve_template_preview_size', 'number', ['number'], [1]) as number];
  return { result: { ...drawn.result, size }, transfer: drawn.transfer };
}

/** A score opened again (`parts`: what the page kept of it, item L7) gets back what was done to it, then its mixer;
 *  `again` opens or makes it once more from the start, for keys that must each be done with their own layout. */
async function putBack(parts: PartsKept | undefined, mixer: string | undefined, again: () => boolean, name: string): Promise<void> {
  const e = engine!;
  // The parts as the page left them (item L7): opened and closed again in the same order, their mute and solo, and
  // the one shown. A new score shows itself (a score from before version 4 opens with its parts' tabs open).
  // The mixer changed while the score was open before comes back in place of the file's, after those changes (which
  // add and remove the tracks of the instruments they add and remove, item L5l10), so it is the mixer as it was left.
  // The Braille panel's keys that changed the score (item L3f2) are done again by its part, with its tables (for the
  // braille the panel makes as it goes); then no notation is in note input, as a score just opened
  const braille = parts?.ops.some((op) => op[0] === 'braille');
  if (braille) await brailleReady(braillePrefs);
  // Item L9a: the actions that wrote the score are done again by the engine's part "edit"; then too no notation is in
  // note input
  const edits = parts?.ops.some((op) => op[0] === 'edit');
  if (edits) await loadPart('edit');
  // (item L10q16: and one that names a locale, Qt.locale("it"): every locale's data)
  if (parts?.ops.some((op) => op[0] === 'edit' && op[1] === 'plugin-run' && namesLocale(String(op[3])))) setLocaleTables(await localeTables());
  if (parts && !replayOps(parts.ops, true)) {
    // Item L7i: a key done again with one layout did not change the score as when it was pressed (the one layout may
    // have made another undo stack): the score is opened again and the keys done again each with its layout, as before
    if (!again()) throw new Error(`could not open ${name}`);
    keysDoneAgainAlone += 1;
    replayOps(parts.ops, false);
  }
  if (braille || edits) e.ccall('leve_note_input_end_all', null);
  if (mixer) e.ccall('leve_mixer_restore', null, ['string'], [mixer]);
  if (parts) {
    parts.mixer?.forEach((json, index) => json && e.ccall('leve_part_mixer_restore', null, ['number', 'string'], [index, json]));
    e.ccall('leve_view', 'number', ['number'], [parts.view]);
  }
}

function partsState(): PartsState {
  return JSON.parse(text(engine!.ccall('leve_parts', 'number')) ?? '{"view":-1,"excerpts":[],"dialog":[],"potential":[]}') as PartsState;
}

/** The things done to a score opened again, in order (PartOp). Item L7i: with `oneLayout`, each sequence of the Braille
 *  panel's keys is done with one layout at its end (leve_braille_replay with mode 1, and 2 for a key that went on from
 *  the one before it, "chained"; leve_braille_replay_end): false when a key did not change the score as when pressed,
 *  and then the page does them all again, each key with its layout (mode 0). Item L7n: a key marked "beamsKept" (1)
 *  waits near beams too, and one marked 0 is laid out as pressed. Item L7o: the same with "scoreKept", in a score with
 *  a tablature; and false also when a layout that waited wrote in the score. Item L7p: and with "layoutsKept" (2), by
 *  guitar bends and small symbols too, the frettings its layouts wrote in the undo stack written by its commands (its
 *  "layouts"). */
function replayOps(ops: PartOp[], oneLayout: boolean): boolean {
  const e = engine!;
  let keys = false;
  let asPressed = true;
  try {
    ops.forEach((op, index) => {
      if (op[0] !== 'braille') {
        if (keys) asPressed = e.ccall('leve_braille_replay_end', 'number') === 1 && asPressed;
        keys = false;
        partOp(op);
        return;
      }
      const mode = !oneLayout ? 0 : keys && op[3] === 1 && ops[index - 1]?.[0] === 'braille' ? 2 : 1;
      // (item L7o: 2 when the key's layout waited)
      if (partOp(op, mode) === 2) keysWaited += 1;
      keys = oneLayout;
    });
  } finally {
    if (keys) asPressed = e.ccall('leve_braille_replay_end', 'number') === 1 && asPressed;
  }
  return asPressed;
}

/** One thing done to the parts (PartOp), by the engine's functions (tools/leve/engine/main.cpp). Returns its answer.
 *  `brailleMode`: how a Braille panel's key is done again (leve_braille_replay, item L7i): 0 with its own layout. */
function partOp(op: PartOp, brailleMode = 0): number {
  const e = engine!;
  const n = (name: string, ...args: (number | string)[]) =>
    e.ccall(name, 'number', args.map((arg) => (typeof arg === 'number' ? 'number' : 'string')), args) as number;
  switch (op[0]) {
    case 'undo':
      return n('leve_undo', 1);
    case 'redo':
      return n('leve_undo', 0);
    case 'undoTo':
      return n('leve_undo_to', op[1]);
    case 'open':
      return n('leve_parts_open', op[1].join(','));
    case 'close':
      return n('leve_part_close', op[1]);
    case 'show':
      return n('leve_view', op[1]);
    case 'load':
      return n('leve_parts_load');
    case 'openRows':
      return n('leve_parts_open_rows', op[1].join(','));
    case 'create':
      return n('leve_part_create', op[1]);
    case 'duplicate':
      return n('leve_part_duplicate', op[1], op[2]);
    case 'rename':
      return n('leve_part_rename', op[1], op[2]);
    case 'reset':
      return n('leve_part_reset', op[1]);
    case 'remove':
      return n('leve_part_remove', op[1]);
    case 'order':
      return n('leve_parts_order', op[1].join(','));
    case 'names':
      return n('leve_parts_names', op[1].map(([part, name]) => `${part}\t${name}`).join('\n'));
    case 'visible':
      return n('leve_part_visible', op[1], op[2] ? 1 : 0);
    case 'timelineShow':
      return n('leve_timeline_show', op[1]);
    case 'staffVisible':
      return n('leve_staff_visible', op[1], op[2] ? 1 : 0);
    case 'staffAdd':
      return n('leve_staff_add', op[1]);
    case 'layoutMove':
      return n('leve_layout_move', op[1] ? 1 : 0, op[2].join(','), op[3], op[4] ? 1 : 0);
    case 'layoutRemove':
      return n('leve_layout_remove', op[1] ? 1 : 0, op[2].join(','));
    case 'partAdd':
      return n('leve_part_add_to_view', op[1], op[2]);
    case 'instrumentSet':
      return n('leve_instrument_set', op[1], op[2], op[3]);
    case 'partFormat':
      return n('leve_part_reset_formatting', op[1]);
    case 'staffSet':
      return n('leve_staff_set', op[1], op[2], op[3]);
    case 'staffLinked':
      return n('leve_staff_add_linked', op[1]);
    case 'sysAdd':
      return n('leve_system_add', op[1]);
    case 'sysRemove':
      return n('leve_system_remove', op[1].join(','));
    case 'sysMove':
      return n('leve_system_move', op[1], op[2], op[3]);
    case 'sysVisible':
      return n('leve_system_visible', op[1], op[2], op[3] ? 1 : 0);
    case 'partsSet':
      return n('leve_parts_set', op[1]);
    case 'instrumentReplace':
      return n('leve_instrument_replace', op[1], op[2]);
    case 'instrumentChange':
      return n('leve_instrument_change', op[1], op[2], op[3]);
    case 'scoreOrder':
      return n('leve_score_order_set', op[1]);
    case 'braille':
      return n('leve_braille_replay', op[1], op[2], brailleMode, op[4] ?? -1, op[5] ?? -1, op[6] ?? '');
    case 'edit':
      // (item L9g: a paste's arguments are the clipboard, which can be larger than the stack)
      return onHeap(e, op[3], (args) => e.ccall('leve_action_replay', 'number', ['string', 'string', 'number'], [op[1], op[2], args]));
  }
}

/** The size of each page of the notation drawn now (`count` of them). Every page of a MuseScore score has the style's
 *  page size, so the first page gives them all (item L10m5: by leve_page_size, its "a_viewport" without drawing it). */
function pageSizes(count: number): PageSize[] {
  if (!count) return [];
  const [width, height] = JSON.parse(text(engine!.ccall('leve_page_size', 'number', ['number'], [0]))!) as [number, number];
  return Array.from({ length: count }, () => ({ width, height }));
}

/** The score's own pages, whichever notation is shown. */
function mainSizes(): PageSize[] {
  return withNotation(-1, () => pageSizes(engine!.ccall('leve_page_count', 'number')));
}

/** The pages of the notation shown. Item L9b: the page draws them all now, so the engine tells it from here on of the
 *  pages laid out after (leve_pages_laid_out). */
function shown(): ShownNotation {
  text(engine!.ccall('leve_pages_laid_out', 'number'));
  const pageCount = engine!.ccall('leve_page_count', 'number');
  opened!.pageCount = pageCount;
  opened!.sizes = pageSizes(pageCount);
  return { pageCount, pageSizes: opened!.sizes, parts: partsState() };
}

/** Item L9b: the notation shown after a change, with the pages to draw again: those the engine's layouts laid out
 *  (`pages`, an answer's or leve_pages_laid_out's when not given), as many as before; or, with "all", the notation shown
 *  whole. Item L10m5: as large as before, but in a continuous view, whose one page takes the size of its music. */
function redrawn(pages?: number[] | 'all'): ShownNotation {
  const laidOut = pages ?? (JSON.parse(text(engine!.ccall('leve_pages_laid_out', 'number')) ?? '"all"') as number[] | 'all');
  if (laidOut === 'all' || !opened!.sizes) return shown();
  if (laidOut.length) opened!.sizes = pageSizes(opened!.pageCount);
  return { pageCount: opened!.pageCount, pageSizes: opened!.sizes, parts: partsState(), pages: laidOut };
}

// --- File > Export of the score and its parts (item L7b): the engine writes, draws and plays the notation chosen
// (leve_export_notation), -1 the score itself or an ExportRow's, and the notation shown again with -2.

/** The notation chosen now (the video keeps its own while it is made). */
let exportNotation = -2;

function setExportNotation(notation: number, prepare = false): void {
  const ok = engine!.ccall('leve_export_notation', 'number', ['number', 'number'], [notation, prepare ? 1 : 0]);
  exportNotation = notation;
  if (ok !== 1) {
    engine!.ccall('leve_export_notation', 'number', ['number', 'number'], [-2, 0]);
    exportNotation = -2;
    throw new Error('the score has no such part');
  }
}

/** Runs `run` with the notation `notation` chosen, and the one chosen before after it. */
function withNotation<T>(notation: number, run: () => T): T {
  const before = exportNotation;
  setExportNotation(notation);
  try {
    return run();
  } finally {
    setExportNotation(before);
  }
}

function exportRows(): ExportRow[] {
  if (!engine || !opened) throw new Error('no score is open');
  return JSON.parse(text(engine.ccall('leve_export_rows', 'number')) ?? '[]') as ExportRow[];
}

/** ExportProjectScenario::exportScores before it writes: each notation made ready, and its pages. */
function exportBegin(notations: number[]): number[] {
  if (!engine || !opened) throw new Error('no score is open');
  const before = exportNotation;
  try {
    return notations.map((notation) => {
      setExportNotation(notation, true);
      return engine!.ccall('leve_page_count', 'number') as number;
    });
  } finally {
    setExportNotation(before);
  }
}

/** Everything under `dir` (files only), by their path below `under`. */
function filesUnder(dir: string, under: string): WrittenFile[] {
  const e = engine!;
  const found: WrittenFile[] = [];
  for (const name of e.FS.readdir(dir)) {
    if (name === '.' || name === '..') continue;
    const path = `${dir}/${name}`;
    if (e.FS.isDir(e.FS.stat(path).mode)) found.push(...filesUnder(path, under));
    else found.push({ path: path.slice(under.length + 1), bytes: e.FS.readFile(path).slice() });
  }
  return found;
}

function removeAll(path: string): void {
  const e = engine!;
  let mode: number;
  try {
    mode = e.FS.stat(path).mode;
  } catch {
    return;
  }
  if (!e.FS.isDir(mode)) {
    e.FS.unlink(path);
    return;
  }
  for (const name of e.FS.readdir(path)) if (name !== '.' && name !== '..') removeAll(`${path}/${name}`);
  e.FS.rmdir(path);
}

/** Writes the open score (or the notation `notation` of File > Export) in a format, in a folder of its own, and hands
 *  back what was written. Item L10u2: `thumbnail`, the PNG of page 1 an .mscz or .mscx gets (leve_thumbnail). */
async function write(
  format: WriteFormat,
  name: string,
  options: [number, number] = [0, 0],
  notation = -1,
  thumbnail?: Uint8Array,
): Promise<{ result: { files: WrittenFile[] }; transfer: Transferable[] }> {
  if (!engine || !opened) throw new Error('no score is open');
  await loadPart(WRITE_PARTS[format]);
  // The engine's file system takes any name but "/"; the name only names the file (and the folder of an .mscx).
  const base = name.replace(/[/\\\0]/g, '_') || 'score';
  const out = '/work/out';
  removeAll(out);
  engine.FS.mkdirTree(format === 'mscx' ? `${out}/${base}` : out);
  const path = format === 'mscx' ? `${out}/${base}/${base}.mscx` : `${out}/${base}.${format}`;
  const thumbnailPath = '/work/thumbnail.png';
  if (format === 'mscz' || format === 'mscx') {
    if (thumbnail?.length) engine.FS.writeFile(thumbnailPath, thumbnail);
    engine.ccall('leve_thumbnail', null, ['string'], [thumbnail?.length ? thumbnailPath : '']);
    removeAll(thumbnailPath);
  }
  try {
    const ok = withNotation(notation, () => engine!.ccall('leve_export', 'number', ['string', 'string', 'number', 'number'], [path, format, ...options]));
    // Item L10o: File > Save selection's (option 1 of .mscz and .mscx) with the score's selection empty
    if (ok === -1) throw new Error(EMPTY_SELECTION);
    if (ok !== 1) throw new Error(`could not write the .${format} file`);
    const files = filesUnder(out, out);
    return { result: { files }, transfer: files.map((file) => file.bytes.buffer) };
  } finally {
    removeAll(out);
  }
}

// --- File > Export as PDF or SVG (item L6b): drawn from the pages' draw commands with the engine's font files.
// HarfBuzz (export/leve_hb.*) and the writers are downloaded the first time, and stay.

/** The address of a file of export/, and its script, imported once it and its WebAssembly are there (item L29). */
const exportUrl = (file: string) => `${base}v/${manifest.fonts}/export/${file}`;
const exportScript = (name: string) => fetchFirst([exportUrl(`${name}.mjs`), exportUrl(`${name}.wasm`)]).then(() => import(/* @vite-ignore */ exportUrl(`${name}.mjs`)));

let harfBuzz: Promise<import('./hb').HarfBuzz> | null = null;

function loadHarfBuzz(): Promise<import('./hb').HarfBuzz> {
  harfBuzz ??= Promise.all([import('./hb'), exportScript('leve_hb')]).then(([{ HarfBuzz }, m]: [typeof import('./hb'), { default: import('./hb').CreateHarfBuzz }]) =>
    HarfBuzz.load(m.default, exportUrl),
  );
  return harfBuzz.catch((error: unknown) => {
    harfBuzz = null;
    throw error;
  });
}

// FreeType (export/leve_ft.*, item L6l2): the glyphs' points as the desktop's SVG has them, downloaded only for SVG.
let freeType: Promise<import('./ft').FreeType> | null = null;

function loadFreeType(): Promise<import('./ft').FreeType> {
  freeType ??= Promise.all([import('./ft'), exportScript('leve_ft')]).then(([{ FreeType }, m]: [typeof import('./ft'), { default: import('./ft').CreateFreeType }]) =>
    FreeType.load(m.default, exportUrl),
  );
  return freeType.catch((error: unknown) => {
    freeType = null;
    throw error;
  });
}

/** leve_font_file: the file the engine measures a family and style with. */
function engineFaceFile(family: string, bold: boolean, italic: boolean, type: number): FaceFile | null {
  return JSON.parse(text(engine!.ccall('leve_font_file', 'number', ['string', 'number', 'number', 'number'], [family, bold ? 1 : 0, italic ? 1 : 0, type])) ?? 'null') as FaceFile | null;
}

/** A font file's bytes, from the engine's memory (item L3n). A file the engine never opened is read through FS.open,
 *  so it is downloaded here. */
function engineFontBytes(file: string): Uint8Array {
  const bytes = engineFont(file)?.slice();
  if (bytes) return bytes;
  readingHere += 1;
  try {
    return engine!.FS.readFile(`/res/${file}`);
  } finally {
    readingHere -= 1;
  }
}

// --- An SVG image on the screen as the desktop draws it (items L4y, L4w2): the browser draws no textArea (it is SVG
// Tiny 1.2's), and draws markers, symbols, <image>s, patterns, filters and masks (L4w7) otherwise than QSvgRenderer,
// so the page gets the image with those as Qt draws them (svgImage.ts's drawnAsQt), and a <text> as paths in the
// app's fonts (items L4z3, L4z5); and with what it draws past its viewBox, which Qt does not clip (item L4w9).
// svgImage.ts is downloaded only for a page with an SVG image, and HarfBuzz and the fonts only when it has a text.
// Each image once (the last ones are kept). An image only Qt reads (item L4t) goes to the page as a PNG of what Qt
// decodes.

type Overflow = [number, number, number, number];
/** `far`: a drawing cut at OVERFLOW_LIMIT (item L4t6): the file and its bounds, for unclipped up to the page's edge where
 *  the image is, and the files made so (by those limits). */
const areaImages = new Map<
  string,
  { data: string; tiles?: PatternTileAt[]; filters?: FilterAt[]; overflow?: Overflow; far?: { file: string; bounds: Overflow; made: Map<string, { data: string; overflow: Overflow }> } }
>();
const DRAWN_AS_QT = /<(?:[\w.-]+:)?(?:textArea|marker|symbol|image|pattern|filter|mask)[\s/>]|<(?:[\w.-]+:)?svg[\s/>][\s\S]*<(?:[\w.-]+:)?svg[\s/>]/;
/** A textArea, or a <text>, which the browser would draw in fonts of its own (items L4z3, L4z5): drawn here as paths. */
const TEXT = /<(?:[\w.-]+:)?text(?:Area)?[\s/>]/;
const AREA_IMAGES = 32;
/** The SVG images with a text (item L4t6): drawn in the painter's font, so kept by that font and the device's dpi. */
const textImages = new Set<string>();
/** svgImage.ts's: how far an SVG image's drawing is drawn past its box (item L4w9), unless the page's edge is further. */
const OVERFLOW_LIMIT = 4;
/** The desktop's screen: NotationPaintView's painter is on an image of the default 96 logical dpi. */
const SCREEN_DPI = 96;

/** Item L4t6: each SVG image with a text, with the painter's font for a device of `dpi` (draw.ts's withPainterFont). */
function withPainterFonts(page: DrawPage, dpi: number): void {
  const walk = (item: DrawItem) => {
    for (const d of item.datas ?? []) {
      for (const p of d.pixmaps ?? []) {
        if (!p.data || !isSvg(imageBytes(p.data.slice(0, 16)))) continue;
        const svg = new TextDecoder().decode(imageBytes(p.data));
        const font = TEXT.test(svg) ? page.states[d.state]?.font : undefined;
        const file = font ? withPainterFont(svg, font, dpi) : null;
        if (file !== null) p.data = base64Of(new TextEncoder().encode(file));
      }
    }
    for (const child of item.children ?? []) walk(child);
  };
  walk(page.item);
}

function base64Of(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

async function withTextAreas(page: DrawPage, dpi = SCREEN_DPI): Promise<void> {
  const pixmaps: [DrawPixmap, DrawState | undefined][] = [];
  const walk = (item: DrawItem) => {
    for (const d of item.datas ?? []) for (const p of d.pixmaps ?? []) if (p.data) pixmaps.push([p, page.states[d.state]]);
    for (const child of item.children ?? []) walk(child);
  };
  walk(page.item);
  for (const [pixmap, state] of pixmaps) {
    let data = pixmap.data!;
    const font = state?.font;
    // An SVG image with a text, in the painter's font (item L4t6), and kept by that.
    const painted = (svg: string) => {
      const file = font ? withPainterFont(svg, font, dpi) : null;
      return file === null ? data : base64Of(new TextEncoder().encode(file));
    };
    if (textImages.has(data)) data = painted(new TextDecoder().decode(imageBytes(data)));
    let shown = areaImages.get(data);
    if (shown === undefined && !textImages.has(pixmap.data!) && isSvg(imageBytes(data.slice(0, 16)))) {
      const svg = new TextDecoder().decode(imageBytes(data));
      if (TEXT.test(svg)) {
        textImages.add(data);
        if (textImages.size > AREA_IMAGES * 2) textImages.delete(textImages.values().next().value!);
        data = painted(svg);
        shown = areaImages.get(data);
      }
    }
    if (shown === undefined) {
      shown = { data };
      if (isQtImage(imageBytes(data.slice(0, 16)))) {
        // An image only Qt reads (item L4t): the page gets a PNG of it, as qtImage.ts decodes it (downloaded only now).
        const png = await (await import('./qtImage')).qtImagePng(imageBytes(data)).catch(() => null);
        if (png) {
          let binary = '';
          for (let i = 0; i < png.length; i += 0x8000) binary += String.fromCharCode(...png.subarray(i, i + 0x8000));
          shown = { data: btoa(binary) };
        }
      } else if (isSvg(imageBytes(data.slice(0, 16)))) {
        const svg = new TextDecoder().decode(imageBytes(data));
        const tiles: PatternTileAt[] = [];
        const filters: FilterAt[] = [];
        const { out, bounds } = await qtImage(svg, pixmap.pmSize, tiles, filters);
        // Its drawing past its box too, as Qt draws it without a clip (item L4w9).
        const wide = bounds ? (await import('./svgImage')).unclipped(out ?? svg, bounds) : null;
        const file = wide?.svg ?? out;
        if (file !== null) {
          shown = { data: base64Of(new TextEncoder().encode(file)), tiles: tiles.length ? tiles : undefined, filters: filters.length ? filters : undefined, overflow: wide?.overflow };
          // Cut at OVERFLOW_LIMIT: drawn up to the page's edge where it is (item L4t6).
          if (wide?.cut && bounds) shown.far = { file: out ?? svg, bounds, made: new Map() };
        }
      }
      areaImages.set(data, shown);
      if (areaImages.size > AREA_IMAGES) areaImages.delete(areaImages.keys().next().value!);
    }
    pixmap.data = shown.data;
    if (shown.far && state) {
      const limit = pageLimit(page, pixmap, state);
      if (limit) {
        const key = limit.map((v) => v.toFixed(3)).join();
        let made = shown.far.made.get(key);
        if (!made) {
          const wide = (await import('./svgImage')).unclipped(shown.far.file, shown.far.bounds, limit);
          if (wide) made = { data: base64Of(new TextEncoder().encode(wide.svg)), overflow: wide.overflow };
          if (made) shown.far.made.set(key, made);
          if (shown.far.made.size > 4) shown.far.made.delete(shown.far.made.keys().next().value!);
        }
        if (made) {
          pixmap.data = made.data;
          pixmap.overflow = made.overflow;
        }
      }
    }
    // The pattern tiles, which the page makes again at the resolution it draws at (item L4w3).
    if (shown.tiles) pixmap.tiles = shown.tiles;
    // The filters the page draws as Qt at its pixels (item L4w4).
    if (shown.filters) pixmap.filters = shown.filters;
    // How far the drawing passes the box (item L4w9).
    if (shown.overflow && !pixmap.overflow) pixmap.overflow = shown.overflow;
  }
}

/** How far a pixmap may be drawn past its box up to the page's edge (item L4t6), on each side in its box's width or
 *  height, where that is further than OVERFLOW_LIMIT on some side; null where not (or its state turns it). */
function pageLimit(page: DrawPage, pixmap: DrawPixmap, state: DrawState): Overflow | null {
  const t = state.transform;
  if (!pixmap.point || t[1] || t[3] || !(t[0] > 0) || !(t[4] > 0)) return null;
  const [w, h] = pixmap.pmSize;
  // the box on the page, in the page's units (the transform and the points are times 1000)
  const [sx, sy] = [t[0] / 1000, t[4] / 1000];
  const x0 = (sx * pixmap.point[0]) / 1000 + t[6] / 1000;
  const y0 = (sy * pixmap.point[1]) / 1000 + t[7] / 1000;
  const [vx, vy, vw, vh] = page.a_viewport.map((v) => v / 1000);
  const limit: Overflow = [(x0 - vx) / (sx * w), (y0 - vy) / (sy * h), (vx + vw - x0) / (sx * w) - 1, (vy + vh - y0) / (sy * h) - 1].map((v) =>
    Math.max(OVERFLOW_LIMIT, v),
  ) as Overflow;
  return limit.some((v) => v > OVERFLOW_LIMIT) && limit.every(Number.isFinite) ? limit : null;
}

/** Item L3q: runs `draw` with the faces of an SVG image's texts. A font file not here yet gets no face in that run,
 *  and is noted; if any was, they are downloaded all at once, and `draw` runs again. Else each would come in the run,
 *  one after the other, while the worker waits (loadNow, which stays for a file the download ahead did not bring). */
async function withImageFaces<T>(draw: (faceOf: SvgFaceOf) => T): Promise<T> {
  const [hb, { faces }] = await Promise.all([loadHarfBuzz(), import('./hb')]);
  const notHere = (file: string) => {
    if (engineHasFont(file)) return false;
    try {
      return missing.has(engine!.FS.lookupPath(`/res/${file}`).node);
    } catch {
      return false;
    }
  };
  const wanted = new Set<string>();
  const fonts = faces(engineFaceFile, engineFontBytes, hb);
  try {
    let drawn: { value: T } | null = null;
    let failed: unknown = null;
    try {
      drawn = {
        value: draw((font, text) => {
          // (as faces does: bold is Qt's weight 75 or more)
          const file = engineFaceFile(font.family, font.weight >= 75, Boolean(font.italic), font.type ?? 0)?.file;
          if (file && notHere(file)) {
            wanted.add(file);
            return null;
          }
          // Item L4z2: the whole font, for a text its cut copy does not cover.
          const whole = fonts.fileOf(font, text)?.file;
          if (whole && whole !== file && notHere(whole)) {
            wanted.add(whole);
            return null;
          }
          return fonts.faceOf(font, text);
        }),
      };
    } catch (error) {
      failed = error;
    }
    if (!wanted.size) {
      if (drawn) return drawn.value;
      throw failed;
    }
    await loadAhead([...wanted]);
  } finally {
    fonts.close();
  }
  const again = faces(engineFaceFile, engineFontBytes, hb);
  try {
    return draw((font, text) => again.faceOf(font, text));
  } finally {
    again.close();
  }
}

/** Item L4t2: the bounds of the drawing of each SVG image the engine read without a viewBox, width or height
 *  (leve_svg_unmeasured), as QSvgNode::bounds measures them (svgImage.ts's qtBounds, downloaded only now, and HarfBuzz
 *  and the fonts for a text), given to the engine (leve_svg_measured; 0 by 0 where the file is not read: the image
 *  stays without a size). True when there was any: the score has to be opened again to have them. */
async function measureSvgImages(): Promise<boolean> {
  const e = engine!;
  if (typeof (e as unknown as Record<string, unknown>)._leve_svg_unmeasured !== 'function') return false;
  const files = JSON.parse(text(e.ccall('leve_svg_unmeasured', 'number')) ?? '[]') as string[];
  for (const [index, svg] of files.entries()) {
    let bounds: [number, number, number, number] | null = null;
    try {
      const { qtBounds, loadLineBreaks } = await import('./svgImage');
      if (!TEXT.test(svg)) bounds = qtBounds(svg);
      else if (manifest.fonts) {
        // (with Segoe UI's kerning, the bounds' root font: item L4t7)
        await loadLineBreaks(svg, true);
        bounds = await withImageFaces((faceOf) => qtBounds(svg, faceOf));
      }
    } catch {
      bounds = null;
    }
    e.ccall('leve_svg_measured', null, ['number', 'number', 'number', 'number', 'number'], [index, ...(bounds ?? [0, 0, 0, 0])]);
  }
  return files.length > 0;
}

/** The file as the desktop draws it (drawnAsQt; `out` null where nothing changes), its pattern tiles in `tiles` and
 *  the filters the page draws in `filters`, and the box around its drawing (item L4w9, drawnBounds; null where the
 *  reader does not read it). Every SVG image downloads svgImage.ts, for the box. */
async function qtImage(svg: string, size: [number, number], tiles: PatternTileAt[], filters: FilterAt[]): Promise<{ out: string | null; bounds: [number, number, number, number] | null }> {
  try {
    if (TEXT.test(svg)) {
      if (!engine || !manifest.fonts) return { out: null, bounds: null };
      const { drawnAsQt, drawnBounds, loadLineBreaks } = await import('./svgImage');
      await loadLineBreaks(svg);
      // (each run with its own tiles and filters: a run done again leaves none of the first's)
      const run = await withImageFaces((faceOf) => {
        const at = { tiles: [] as PatternTileAt[], filters: [] as FilterAt[] };
        return { out: drawnAsQt(svg, faceOf, size, at.tiles, at.filters), bounds: drawnBounds(svg, faceOf), ...at };
      });
      tiles.push(...run.tiles);
      filters.push(...run.filters);
      return { out: run.out, bounds: run.bounds };
    }
    const { drawnAsQt, drawnBounds } = await import('./svgImage');
    return { out: DRAWN_AS_QT.test(svg) ? drawnAsQt(svg, undefined, size, tiles, filters) : null, bounds: drawnBounds(svg) };
  } catch {
    return { out: null, bounds: null };
  }
}

/** The file with its textAreas as paths; null where none is laid out. */
async function textAreaImage(svg: string): Promise<string | null> {
  if (!engine || !manifest.fonts) return null;
  try {
    const { textAreasAsPaths, loadLineBreaks } = await import('./svgImage');
    await loadLineBreaks(svg);
    return await withImageFaces((faceOf) => textAreasAsPaths(svg, faceOf));
  } catch {
    return null;
  }
}

/** Item L10o: the open score's work title as it is now (File > Project properties changes it, and its undo) */
function workTitleNow(): string {
  return (engine && text(engine.ccall('leve_meta_tag', 'number', ['string'], ['workTitle']))) ?? '';
}

/** `notations`: the notations drawn, one after the other (the score itself is -1; several only in one PDF,
 *  UnitType::MULTI_PART). `title`: the PDF's title, the work title by default; `scoreName`: the SVG's. */
async function drawFiles(
  format: 'pdf' | 'svg',
  name: string,
  options: number[],
  notations: number[] = [-1],
  title?: string,
  scoreName?: string,
): Promise<{ result: { files: WrittenFile[] }; transfer: Transferable[] }> {
  if (!engine || !opened) throw new Error('no score is open');
  if (!manifest.fonts) throw new Error('the export of PDF and SVG is not built (tools/leve/setup.sh)');
  const e = engine;
  const workTitle = title ?? workTitleNow();
  const [{ exportPages }, { setSvgRasterizer }] = await Promise.all([import('./exportPages'), import('./pdf')]);
  setSvgRasterizer(rasterizeOnPage);
  const [hb, ft] = await Promise.all([loadHarfBuzz(), format === 'svg' ? loadFreeType() : undefined]);
  // The pages of the notations written, whichever is shown: each page is its notation's (PdfWriter::writeList puts
  // them one after the other). Nothing else runs meanwhile: the worker answers one request at a time.
  const pages: [notation: number, index: number][] = [];
  for (const notation of notations) {
    const count = withNotation(notation, () => e.ccall('leve_page_count', 'number') as number);
    for (let index = 0; index < count; index += 1) pages.push([notation, index]);
  }
  // An SVG image's text in the painter's font (item L4t6), its size by the device's dpi: the PDF's resolution
  // (QPdfWriter::setResolution), the SVG's 1200 (SvgGenerator's, engraving::DPI).
  const dpi = format === 'pdf' && options[0] > 0 ? options[0] : 1200;
  const painted = (page: DrawPage): DrawPage => {
    if (page) withPainterFonts(page, dpi);
    return page;
  };
  const files = await exportPages(
    format,
    {
      pageCount: pages.length,
      page: (at) => painted(withNotation(pages[at][0], () => JSON.parse(pageJson(pages[at][1])) as DrawPage)),
      svgPage: (at) =>
        painted(withNotation(pages[at][0], () => JSON.parse(text(e.ccall('leve_page_svg_json', 'number', ['number'], [pages[at][1]])) ?? 'null') as DrawPage)),
      faceFile: engineFaceFile,
      fontBytes: engineFontBytes,
    },
    hb,
    // The export dialog's options: PDF's are the resolution, the transparent background and grayscale; SVG's the
    // transparent background and the masking compatibility (saving.ts, Choices).
    format === 'pdf'
      ? { name, title: workTitle, scoreName, transparent: options[1] === 1, grayscale: options[2] === 1 }
      : { name, title: workTitle, scoreName, transparent: options[0] === 1 },
    ft,
  );
  return { result: { files }, transfer: files.map((file) => file.bytes.buffer) };
}

/** A page of the notation shown, or of the notation File > Export writes (`notation`). `dpi`: the logical dpi of the
 *  device it is drawn for (item L4t6), the desktop's screen's by default. Item L10m5: with `region` ([x, y, width,
 *  height] in its units), only its elements there (leve_page_region_json), for the screen. Item L10n: `print`, for the
 *  Navigator, as printing (its view is read-only: NotationPainting::paintView paints it as printing). */
async function drawPage(
  index: number,
  notation?: number,
  dpi?: number,
  region?: [number, number, number, number],
  print = false,
): Promise<{ result: DrawnPage; transfer: Transferable[] }> {
  if (!engine || !opened) throw new Error('no score is open');
  const json =
    notation !== undefined ? withNotation(notation, () => pageJson(index))
    : region ?
      text(
        engine.ccall('leve_page_region_json', 'number', ['number', 'number', 'number', 'number', 'number', 'number'], [index, ...region, print ? 0 : 1]),
      )
    : pageJson(index, !print);
  if (json === null) throw new Error(`no page ${index + 1}`);
  return drawnFrom(json, dpi);
}

/** A page's draw commands (or the selection's over it, item L5j) with the fonts they use: those the page has not had
 *  yet with their bytes. */
async function drawnFrom(json: string, dpi?: number): Promise<{ result: DrawnPage; transfer: Transferable[] }> {
  const e = engine!;
  const page = JSON.parse(json) as DrawPage;
  const fonts: PageFont[] = [];
  const transfer: Transferable[] = [];
  for (const style of fontStylesOf(page)) {
    const used = JSON.parse(
      text(
        e.ccall('leve_font_file', 'number', ['string', 'number', 'number', 'number'], [
          style.family,
          style.bold ? 1 : 0,
          style.italic ? 1 : 0,
          style.type,
        ]),
      ) ?? 'null',
    ) as { file: string; bold: boolean; italic: boolean } | null;
    if (!used) continue;
    const key = `${style.family}|${used.file}`;
    if (fonts.some((font) => font.key === key)) continue;
    const font: PageFont = { key, family: style.family, bold: used.bold, italic: used.italic };
    if (!sentFonts.has(key)) {
      // The page's copy, made once, straight from the engine's memory (items L3m and L3n: each copy of FreeSerif is
      // 3.3 MB, and the allocator keeps the room of a freed one for a while). A file the engine never opened comes
      // from the file system, downloaded here without waiting (item L3q: the engine is not in a call, so one that does
      // not come fails this page only, and does not start the engine again as a download it waited for does, L4o).
      let bytes = engineFont(used.file);
      if (!bytes) {
        await loadAhead([used.file]);
        const { node } = e.FS.lookupPath(`/res/${used.file}`);
        if (missing.has(node)) throw new Error(`could not download ${used.file}`);
        bytes = node.contents!.subarray(0, node.usedBytes);
      }
      font.bytes = fontForBrowser(bytes);
      transfer.push(font.bytes.buffer);
      sentFonts.add(key);
      // Item L2k2: a file of Selawik with the pairs of Segoe UI's kerning the engine measured its texts with (the table
      // the engine read with it)
      const table = segoeKerningFileOf(used.file);
      if (table) {
        try {
          font.kerning = segoePairs(new TextDecoder().decode(engineFontBytes(table)), used.file);
        } catch {
          // the table did not come: drawn without kerning, as before
        }
      }
    }
    fonts.push(font);
  }
  // Item L2k18: the files of other fonts the engine knows not whose glyphs draw a text's character (Noto Sans and Inter,
  // cut: draw.ts's segoePartFace), only for a page with such a character, under their file as the family; the canvas
  // keeps them (noteFace). One that does not come leaves the character as it was (in the engine's font).
  for (const file of segoePartFilesOfPage(page, segoePartFilesOfFont)) {
    const key = `${file}|${file}`;
    const font: PageFont = { key, family: file, bold: false, italic: false };
    if (!sentFonts.has(key)) {
      await loadAhead([file]);
      const { node } = e.FS.lookupPath(`/res/${file}`);
      if (missing.has(node)) continue;
      font.bytes = fontForBrowser(node.contents!.subarray(0, node.usedBytes));
      transfer.push(font.bytes.buffer);
      sentFonts.add(key);
    }
    fonts.push(font);
  }
  await withTextAreas(page, dpi);
  return { result: { page, fonts }, transfer };
}

/** Item L2k18: for a text's font whose file is Selawik's, the characters whose parts are glyphs of a file the engine knows
 *  not (draw.ts's segoePartFilesByChar, from the table the engine read with the file), by style and by file; null for
 *  another font, or where the table did not come. */
const partFilesByStyle = new Map<string, Map<string, string[]> | null>();
const partFilesByFile = new Map<string, Map<string, string[]> | null>();
function segoePartFilesOfFont(font: DrawFont): Map<string, string[]> | null {
  const style = `${font.family}|${font.weight >= 75}|${Boolean(font.italic)}|${font.type ?? 0}`;
  if (!partFilesByStyle.has(style)) {
    const file = engineFaceFile(font.family, font.weight >= 75, Boolean(font.italic), font.type ?? 0)?.file;
    const table = file ? segoeKerningFileOf(file) : null;
    if (file && table && !partFilesByFile.has(file)) {
      try {
        partFilesByFile.set(file, segoePartFilesByChar(segoePairs(new TextDecoder().decode(engineFontBytes(table)), file)));
      } catch {
        // the table did not come: as before
        return null;
      }
    }
    partFilesByStyle.set(style, file ? (partFilesByFile.get(file) ?? null) : null);
  }
  return partFilesByStyle.get(style)!;
}

// --- The selection (item L5j): a click on a page selects what it hits (leve_select). The playback hears of it
// (leve_play_selection) once its code is downloaded; before, the engine keeps it for the first Play.

function selectionOf(json: string | null): SelectionState {
  return JSON.parse(
    json ?? '{"none":true,"range":false,"count":0,"changed":false,"pages":[],"rects":[],"pen":0,"play":false,"show":null,"info":""}',
  ) as SelectionState;
}

function selectionReply(json: string | null): EngineResult['select'] {
  return brailleSelection(selectionOf(json));
}

/** The reply to a request that changed the selection: the selection, and the playback state once the playback hears
 *  of it. */
function brailleSelection(selection: SelectionState): EngineResult['select'] {
  if (!engine!.leveParts.loaded.playback) return { selection, play: null };
  engine!.ccall('leve_play_selection', null);
  return { selection, play: playState() };
}

// --- The Braille panel (item L3f): its code is the engine's braille part, and liblouis reads its tables, data files in
// res/braille. Both are downloaded when the panel first opens, all at once. Item L3f3: res/braille has every table
// Preferences > Braille offers, listed apart (res/braille.json, downloaded then too); only the ones the panel reads and
// the one chosen for lyrics come, with the tables they include.

/** The panel started in this engine (an engine started again starts it again, with the welcome). */
let brailleStarted = false;
/** Preferences > Braille as the page last gave them (the desktop's defaults before): a score opened again with the
 *  panel's keys done again starts the panel with these (item L3f2). */
let braillePrefs: BraillePrefs = { table: 'Unified English uncontracted braille [en-ueb-g1.ctb]', direction: 0 };
/** What the panel started in this engine has, null before. */
let brailleApplied: BraillePrefs | null = null;
let brailleIndex: Promise<BrailleIndex> | null = null;
/** One start or change of the panel at a time. */
let brailleWork: Promise<unknown> = Promise.resolve();

/** The tables the panel always reads (braille-tables.mjs, BRAILLE_TABLES, without the default for lyrics). */
const BRAILLE_BASE = ['unicode.dis', 'en-us-g2.ctb', 'ascii-to-unicode.dis'];
/** The file of a choice for lyrics ("… [en-ueb-g1.ctb]": en-ueb-g1.ctb), as updateTableForLyricsFromPreferences reads it. */
const tableFile = (choice: string): string => /\[([^\]]+)\]/.exec(choice)?.[1] ?? '';

/** The tables `names` and those they include, as data files ("braille/<name>"). */
function brailleTables(names: string[], index: BrailleIndex): string[] {
  const files = new Set<string>();
  const add = (name: string) => {
    const file = `braille/${name}`;
    if (!name || files.has(file) || !(file in index.files)) return;
    files.add(file);
    for (const included of index.includes[name] ?? []) add(included);
  };
  names.forEach(add);
  return [...files];
}

/** res/braille.json, its tables put in the engine's file system (and kept in the list of data files, for an engine
 *  started again). */
async function brailleTableIndex(e: Engine): Promise<BrailleIndex> {
  brailleIndex ??= fetchAgain(`${base}v/${manifest.braille}/res/braille.json`, (response) => response.json() as Promise<BrailleIndex>);
  let index: BrailleIndex;
  try {
    index = await brailleIndex;
  } catch (error) {
    brailleIndex = null;
    throw error;
  }
  const added = Object.fromEntries(Object.entries(index.files).filter(([file]) => !(file in manifest.files)));
  if (Object.keys(added).length) {
    Object.assign(manifest.files, added);
    if (e === engine) addDataFiles(e, added);
  }
  return index;
}

function brailleReady(prefs: BraillePrefs): Promise<Engine> {
  const run = brailleWork.then(() => brailleStart(prefs));
  brailleWork = run.catch(() => {});
  return run;
}

async function brailleStart(prefs: BraillePrefs): Promise<Engine> {
  const e = engine;
  if (!e) throw new Error('the engine has not started');
  braillePrefs = prefs;
  const index = await brailleTableIndex(e);
  if (!brailleStarted || !brailleApplied) {
    const tables = brailleTables([...BRAILLE_BASE, tableFile(prefs.table)], index);
    await Promise.all([loadPart('braille'), loadAhead(tables)]);
    if (e !== engine) throw new Error('the engine stopped');
    text(e.ccall('leve_braille_init', 'number', ['string', 'string'], ['/res/braille', prefs.table]));
    brailleStarted = true;
    brailleApplied = { table: prefs.table, direction: 0 };
  }
  // Preferences > Braille changed (brailleTableChanged, intervalDirectionChanged): the new table's tables first
  const applied = brailleApplied;
  if (prefs.table !== applied.table || prefs.direction !== applied.direction) {
    const table = prefs.table !== applied.table ? prefs.table : '';
    if (table) await loadAhead(brailleTables([tableFile(table)], index));
    if (e !== engine) throw new Error('the engine stopped');
    e.ccall('leve_braille_preferences', null, ['string', 'number'], [table, prefs.direction]);
    brailleApplied = { ...prefs };
  }
  return e;
}

// --- Playback. The audio engine (MuseAudio.js) runs in the page's AudioWorklet; the engine here talks to it with
// MuseScore's own RPC messages, over a MessagePort the page hands over at the first "play".

let playing = false;
/** Item L5v: the page let an audio engine go, and the engine keeps where the score's playback stood. */
let released = false;
let playFlush = 0;
let lastFlush = 0;

function playState(): PlayState {
  return JSON.parse(text(engine!.ccall('leve_play_state', 'number')) ?? '{"started":false,"loaded":false,"status":"stopped"}') as PlayState;
}

/** Tells the page the playback state, at most once per screen frame (the position changes far more often). */
function schedulePlayEvent(): void {
  if (playFlush) return;
  playFlush = scope.setTimeout(
    () => {
      playFlush = 0;
      lastFlush = performance.now();
      const event: PlayEvent = { event: 'play', state: playState() };
      scope.postMessage(event);
    },
    Math.max(0, 16 - (performance.now() - lastFlush)),
  );
}

// The mixer's meters: while the page shows them, the signal changes the audio engine streams (each a few times per
// audio block at most) go to the page at most once per screen frame, only the channels that changed since.
let metersOn = false;
let audioMessages = 0;
/** The elements heard with the audio engine there (item L5j2: 'playElement'), for the browser test. */
let elementsHeard = 0;
/** Item L9r8: the input's notes heard ('playInputNotes') and the metronome's clicks ('playMetronome'). */
let inputNotesHeard = 0;
let metronomeClicks = 0;
/** Item L9r17: the drums heard by the Percussion panel's Preview mode ('playDrum'). */
let drumsHeard = 0;
let signalMessages = 0;
const meterLevels = new Map<string, [number, number]>();
const meterChanged = new Set<string>();
let meterFlush = 0;

function meterChange(channel: string, left: number, right: number): void {
  if (!metersOn) return;
  const level = meterLevels.get(channel) ?? [-100, -100];
  if (!Number.isNaN(left)) level[0] = left;
  if (!Number.isNaN(right)) level[1] = right;
  meterLevels.set(channel, level);
  meterChanged.add(channel);
  if (meterFlush) return;
  meterFlush = scope.setTimeout(() => {
    meterFlush = 0;
    if (!metersOn || !meterChanged.size) return;
    const event: MetersEvent = { event: 'meters', levels: Object.fromEntries([...meterChanged].map((id) => [id, meterLevels.get(id)!])) };
    meterChanged.clear();
    scope.postMessage(event);
  }, 16);
}

function setMeters(on: boolean): void {
  metersOn = on;
  meterChanged.clear();
  if (!on) meterLevels.clear();
  engine?.ccall('leve_mixer_meters', null, ['number'], [on ? 1 : 0]);
}

async function playInit(port: MessagePort): Promise<{ ready: true }> {
  const e = engine;
  if (!e) throw new Error('the engine has not started');
  if (playing) throw new Error('the audio engine is already linked');
  await loadPart('playback');
  // What making the playback events reads (the articulation profiles), all at once.
  await loadAhead(JSON.parse(text(e.ccall('leve_play_files', 'number')) ?? '[]') as string[]);
  // Each message is a Uint8Array of its own (a copy the engine made), so its buffer is handed over, not copied.
  e.main_worker_rpcSend = (data) => port.postMessage(data, [data.buffer]);
  e.onPlayChange = schedulePlayEvent;
  e.onMeter = meterChange;
  e.onExportProgress = (current, total, stage) => scope.postMessage({ event: 'exportProgress', current, total, stage } satisfies ExportProgressEvent);
  e.onExportDone = (id, ok, message) => {
    exportsWaiting.get(id)?.(ok === 1 ? null : message || 'the audio engine could not write the file');
    exportsWaiting.delete(id);
  };
  e.ccall('leve_play_init', 'number');
  playing = true;
  audioPort = port;
  // Only now: the audio engine's first message ("running") must find the engine listening.
  port.onmessage = ({ data }: MessageEvent<Uint8Array | ExportedAudio>) => {
    // An exported file (item L6c): the web prototype's audio engine sends its bytes on this port, just before its
    // answer to SaveSoundTrack (engineplayback.cpp in tools/engine-probe/overlay).
    if (!(data instanceof Uint8Array)) {
      if (data?.type === 'PARITY_EXPORTED_AUDIO') exportedFiles.set(data.path, data.ok && data.buffer ? new Uint8Array(data.buffer) : null);
      return;
    }
    audioMessages += 1;
    // webrpcchannel.cpp: a stream's message starts with 2, then the stream's name (StreamName: AudioSignalStream is
    // 103, AudioMasterSignalStream 104), each a one-byte MessagePack number.
    if (data[0] === 2 && (data[1] === 103 || data[1] === 104)) signalMessages += 1;
    e.main_worker_rpcListen(data);
    // MuseScore's classes answer through queued calls, which an event loop delivers in the desktop app.
    e.ccall('leve_play_pump', null);
  };
  return { ready: true };
}

/** Item L5v: the page lets the audio engine go (nothing plays), and closes its AudioContext after this answer. The
 *  engine drops the score's sequence and its side of the link (what it sends meanwhile goes to the old audio engine,
 *  before the port closes) and keeps the rest; the next Play links a new one (playInit, playStart). */
function playRelease(): { released: boolean } {
  if (!engine || !playing) return { released: false };
  engine.ccall('leve_play_release', null);
  playing = false;
  released = true;
  if (audioPort) {
    audioPort.onmessage = null;
    audioPort.close();
    audioPort = null;
  }
  for (const done of exportsWaiting.values()) done('the audio engine was let go');
  exportsWaiting.clear();
  exportedFiles.clear();
  meterChanged.clear();
  meterLevels.clear();
  return { released: true };
}

// --- File > Export of audio (item L6c): the audio engine renders the score offline, in the AudioWorklet, with the
// score's mixer, writes the file with its encoders in its own file system, and sends the bytes here.

interface ExportedAudio {
  type: 'PARITY_EXPORTED_AUDIO';
  path: string;
  ok: boolean;
  buffer: ArrayBuffer;
}
/** SoundTrackType, as leve_play_export takes it. */
const SOUND_TRACK_TYPES: Record<AudioFormat, number> = { mp3: 0, ogg: 1, flac: 2, wav: 3, aac: 4 };
const exportedFiles = new Map<string, Uint8Array | null>();
const exportsWaiting = new Map<number, (error: string | null) => void>();
let exportCount = 0;

async function exportAudio(
  format: AudioFormat,
  name: string,
  [sampleRate, sampleFormat, bitRate]: [number, number, number],
  [leading, trailing] = [0, 0],
  notation = -1,
) {
  if (!engine || !opened) throw new Error('no score is open');
  if (!playing) throw new Error('the audio engine is not linked');
  const base = name.replace(/[/\\\0]/g, '_') || 'score';
  // A folder per export: a file that comes after its export was cancelled is not taken for the next one's.
  const path = `/export/${++exportCount}/${base}.${format}`;
  // The notation written plays with its own mute and solo (AbstractAudioWriter: setNotation, item L7b).
  const id = withNotation(notation, () =>
    engine!.ccall('leve_play_export', 'number', ['string', 'number', 'number', 'number', 'number', 'number', 'number', 'number'], [
      path,
      SOUND_TRACK_TYPES[format],
      sampleRate,
      sampleFormat,
      bitRate,
      0,
      leading,
      trailing,
    ]),
  );
  if (!id) throw new Error('the audio engine is not linked, or busy with another export');
  const error = await new Promise<string | null>((resolve) => exportsWaiting.set(id, resolve));
  const bytes = exportedFiles.get(path);
  exportedFiles.clear();
  if (error) throw new Error(error);
  if (!bytes) throw new Error(`the audio engine did not send the .${format} file`);
  const result: EngineResult['exportAudio'] = { files: [{ path: `${base}.${format}`, bytes }] };
  return { result, transfer: [bytes.buffer] };
}

// --- File > Export > MP4 video (item L6g): the engine lays the score out as the video shows it, says what each frame
// shows, and draws the video's pages; the page draws the frames and the encoder makes the video. Meanwhile the view's
// own page requests wait (they would get the video's pages), and go on once the score is as it was.

let videoOn = false;
let waitingPages: EngineRequest[] = [];

function videoBegin(data: Extract<EngineRequest, { type: 'videoBegin' }>): VideoPlan {
  if (!engine || !opened) throw new Error('no score is open');
  // The video is of the notation chosen (VideoWriter::write of a notation, item L7b), whichever is shown: its pages
  // until videoEnd.
  setExportNotation(data.notation ?? -1);
  const json = text(
    engine.ccall('leve_video_begin', 'number', ['number', 'number', 'number', 'number', 'number', 'number'], [
      data.flexible ? 1 : 0,
      data.width,
      data.height,
      data.fps,
      data.leading,
      data.trailing,
    ]),
  );
  if (json === null) {
    setExportNotation(-2);
    throw new Error('the score has no pages, or a video is being made');
  }
  videoOn = true;
  return JSON.parse(json) as VideoPlan;
}

function videoEnd(): void {
  if (!videoOn) return;
  videoOn = false;
  engine?.ccall('leve_video_end', null);
  if (engine) setExportNotation(-2);
  const waiting = waitingPages;
  waitingPages = [];
  for (const request of waiting) queue = queue.then(() => handle(request));
}

function playCommand(command: PlayCommand, value = 0): PlayState {
  if (!engine) throw new Error('the engine has not started');
  const app = command === 'settings' || command === 'soundfont-lowpass';
  if (!opened && !app) throw new Error('no score is open');
  engine.ccall('leve_play_command', null, ['string', 'number'], [command, value]);
  if (app) appCommands.set(command, value);
  return playState();
}

function mixerState(): MixerState {
  return JSON.parse(text(engine!.ccall('leve_mixer', 'number')) ?? '{"channels":[],"effects":[]}') as MixerState;
}

function stats(): EngineStats {
  return {
    wasmHeapBytes: engine?.HEAPU8.length ?? 0,
    dataFilesLoaded: loaded,
    dataFiles: manifest ? Object.keys(manifest.files).length : 0,
    resources: apartResources.concat(performance.getEntriesByType('resource').map((entry) => {
      const r = entry as PerformanceResourceTiming;
      return { name: r.name, initiatorType: r.initiatorType, transferSize: r.transferSize, decodedBodySize: r.decodedBodySize };
    })),
    audioMessages,
    signalMessages,
    elementsHeard,
    inputNotesHeard,
    metronomeClicks,
    drumsHeard,
    engineParts: engine ? Object.keys(engine.leveParts.loaded) : [],
    lateParts: engine ? engine.leveParts.late.slice() : [],
    enginesReplaced: brokenEngines.length,
    brokenEnginesHeld: brokenEngines.filter((memory) => memory.deref()).length,
    scoresRead,
    scoresKept: keptScores.size,
    keysDoneAgainAlone,
    keysWaited,
  };
}

const scope = self as unknown as DedicatedWorkerGlobalScope;

/** The SVG images a PDF has asked the page to draw (item L4r), by their RasterizeEvent's number. */
const rasterizing = new Map<number, (rgba: Uint8ClampedArray | null) => void>();
let nextRaster = 0;
/** An SVG image's pixels, drawn by the page: a worker has no SVG decoder (pdf.ts, setSvgRasterizer). */
async function rasterizeOnPage(bytes: Uint8Array, width: number, height: number): Promise<Uint8ClampedArray | null> {
  // A textArea, which the page would not draw, laid out here (item L4y), and a <text>, which it would draw in fonts of
  // its own (items L4z3, L4z5).
  const svg = new TextDecoder().decode(bytes);
  const out = TEXT.test(svg) ? await textAreaImage(svg) : null;
  if (out !== null) bytes = new TextEncoder().encode(out);
  return new Promise((resolve) => {
    const raster = nextRaster++;
    rasterizing.set(raster, resolve);
    scope.postMessage({ event: 'rasterize', raster, bytes, width, height } satisfies RasterizeEvent);
  });
}

// Item L29: the build puts this before each import() of the worker's pieces (exportPages.ts, pdf.ts, hb.ts…; leve/vite.config.ts,
// workerPieces): a piece's files are taken first, asked for again when they do not come. One download for each, also when
// two pieces that share it are asked for together (Safari would do both), and another the next time when it did not come.
const pieceFiles = new Map<string, Promise<unknown>>();
Object.assign(scope, {
  levePiece: (files: string[], from: string): Promise<unknown> =>
    Promise.all(
      files.map((file) => {
        const url = new URL(file, from).href;
        let taken = pieceFiles.get(url);
        if (!taken) {
          pieceFiles.set(url, (taken = fetchFirst([url])));
          taken.catch(() => pieceFiles.delete(url));
        }
        return taken;
      }),
    ),
});

// One request at a time, in order: an "open" sent right after "init" waits for the engine to start.
let queue = Promise.resolve();
scope.onmessage = ({ data }: MessageEvent<EngineRequest | RasterizedMessage>) => {
  // The page's answer to a RasterizeEvent, for the request that is waiting for it.
  if (data.type === 'rasterized') {
    rasterizing.get(data.raster)?.(data.rgba);
    rasterizing.delete(data.raster);
    return;
  }
  // Cancel in the audio export's progress cannot wait for the export it cancels.
  if (data.type === 'exportAudioAbort') {
    engine?.ccall('leve_play_export_abort', null);
    scope.postMessage({ id: data.id, ok: true, result: { aborted: true } } satisfies EngineResponse);
    return;
  }
  queue = queue.then(() => handle(data));
};

/** The requests that run the engine's playback code: what Play asks for first (playSounds) and the mixer's. */
const PLAYBACK_REQUESTS = new Set<EngineRequest['type']>(['videoBegin', 'playSounds', 'mixer', 'mixerSet', 'mixerSound', 'mixerSoundFlags', 'mixerFx', 'mixerMeters', 'mixerSettings']);

async function handle(data: EngineRequest): Promise<void> {
  const reply = (response: EngineResponse, transfer: Transferable[] = []) => scope.postMessage(response, transfer);
  try {
    if (!engine && startAgain && data.type !== 'init') await startAgain();
    if (PLAYBACK_REQUESTS.has(data.type)) await loadPart('playback');
    switch (data.type) {
      case 'init':
        reply({ id: data.id, ok: true, result: await init(data.base, data.log, data.scoreStyle, data.partStyle) });
        break;
      case 'open':
        // A file of MuseScore 1 looks its instruments up by their names, in the app's language (item L5l14): the page
        // gives them first, and sends the file again
        if (data.askNames && instrumentTexts === null && (await looksUpInstrumentsByName(new Uint8Array(data.bytes), data.name.replace(/~$/, '')))) {
          reply({ id: data.id, ok: true, result: { needsNames: true } });
          break;
        }
        reply({ id: data.id, ok: true, result: await openScore(data.name, data.bytes, data.mixer, data.folder, data.parts, data.import, data.key, data.newScore) });
        break;
      case 'use':
        reply({ id: data.id, ok: true, result: useScore(data.key) });
        break;
      case 'drop':
        dropScore(data.key);
        reply({ id: data.id, ok: true, result: { held: held() } });
        break;
      case 'page': {
        if (videoOn) {
          waitingPages.push(data);
          break;
        }
        const { result, transfer } = await drawPage(data.index, data.notation, data.dpi, data.region, data.print);
        reply({ id: data.id, ok: true, result }, transfer);
        break;
      }
      case 'exportRows':
        reply({ id: data.id, ok: true, result: { rows: exportRows(), mainPages: engine!.ccall('leve_export_main_pages', 'number') as number } });
        break;
      case 'exportEnd':
        // Item L10m2: the notations the export laid out in the page view are in their view modes again; the one shown
        // drawn again, when its pages changed back
        if (!engine || !opened) throw new Error('no score is open');
        reply({ id: data.id, ok: true, result: engine.ccall('leve_export_end', 'number') === 1 ? redrawn() : null });
        break;
      case 'exportBegin':
        reply({ id: data.id, ok: true, result: { pageCounts: exportBegin(data.notations) } });
        break;
      case 'partsOpen':
        if (!engine || !opened) throw new Error('no score is open');
        if (engine.ccall('leve_parts_open', 'number', ['string'], [data.excerpts.join(',')]) !== 1) throw new Error('the score has no such part');
        reply({ id: data.id, ok: true, result: shown() });
        break;
      case 'partClose':
        if (!engine || !opened) throw new Error('no score is open');
        engine.ccall('leve_part_close', 'number', ['number'], [data.excerpt]);
        reply({ id: data.id, ok: true, result: shown() });
        break;
      case 'view':
        if (!engine || !opened) throw new Error('no score is open');
        if (engine.ccall('leve_view', 'number', ['number'], [data.excerpt]) !== 1) throw new Error('the score has no such part');
        reply({ id: data.id, ok: true, result: shown() });
        break;
      case 'partsMixer': {
        if (!engine || !opened) throw new Error('no score is open');
        const e = engine;
        reply({ id: data.id, ok: true, result: partsState().excerpts.map((_, index) => text(e.ccall('leve_part_mixer', 'number', ['number'], [index])) ?? '') });
        break;
      }
      case 'parts': {
        if (!engine || !opened) throw new Error('no score is open');
        const value = partOp(data.op);
        // The Layout panel's eye (item L5l): PlaybackController::onPartChanged, playback code, run only when it can do
        // something (the mute asked for, or a score playing to pause), so hiding needs no download otherwise
        // A staff's eye (item L5l2) that showed its instrument too (value 2 or 3) does the same for the instrument, and
        // so does an instrument added to the part shown (item L5l3: the notation's partList onItemAdded)
        // The Instruments dialog's OK (item L5l10) does the same for each instrument it added to the score (onItemAdded:
        // the dialog's list is the score's order, its new ones without a part), and "Replace instrument" for the one
        // it replaced, and the instrument settings for a name changed (onItemChanged: NotationParts::setInstrumentName and
        // setInstrumentAbbreviature notify the part changed)
        let muted = false;
        const op = data.op;
        const changedParts = !value
          ? []
          : op[0] === 'visible' || op[0] === 'partAdd' || op[0] === 'instrumentReplace' || op[0] === 'instrumentChange' || (op[0] === 'instrumentSet' && op[2] <= 1)
            ? [op[1]]
            : op[0] === 'staffVisible'
              ? value & 2 ? [op[3]] : []
              // (item L10n3: the Timeline's eye answers with the instrument's index plus 1)
              : op[0] === 'timelineShow'
                ? [value - 1]
              : op[0] === 'partsSet'
                ? (JSON.parse(op[1]) as { instruments: { part: number }[] }).instruments.flatMap((item, index) => (item.part < 0 ? [index] : []))
                : [];
        if (changedParts.length && (data.mute || playing)) {
          await loadPart('playback');
          for (const part of changedParts) {
            if (engine!.ccall('leve_play_part_changed', 'number', ['number', 'number'], [part, data.mute ? 1 : 0]) === 1) muted = true;
          }
        }
        // Item L9b: after Edit > Undo and Redo (item L7c), the pages their layouts laid out are drawn again
        // (item L10i3: and after a row of the History panel)
        const undone = op[0] === 'undo' || op[0] === 'redo' || op[0] === 'undoTo';
        reply({ id: data.id, ok: true, result: { ...(undone ? redrawn() : shown()), value, muted } });
        break;
      }
      case 'layout':
        if (!engine || !opened) throw new Error('no score is open');
        reply({ id: data.id, ok: true, result: JSON.parse(text(engine.ccall('leve_layout', 'number')) ?? '{"parts":[]}') as LayoutState });
        break;
      case 'undoHistory':
        if (!engine || !opened) throw new Error('no score is open');
        reply({ id: data.id, ok: true, result: JSON.parse(text(engine.ccall('leve_undo_history', 'number')) ?? '{"names":[],"index":0}') as UndoHistory });
        break;
      case 'selectionFilter':
        // Item L10i4
        if (!engine || !opened) throw new Error('no score is open');
        reply({ id: data.id, ok: true, result: JSON.parse(text(engine.ccall('leve_selection_filter', 'number')) ?? 'null') as SelectionFilterState | null });
        break;
      case 'selectDialog':
        // Item L10i5
        if (!engine || !opened) throw new Error('no score is open');
        reply({ id: data.id, ok: true, result: JSON.parse(text(engine.ccall('leve_select_dialog', 'number')) ?? 'null') as SelectDialogData | null });
        break;
      case 'layoutSettings': {
        if (!engine || !opened) throw new Error('no score is open');
        const fn = data.staff ? 'leve_staff_settings' : 'leve_instrument_settings';
        const settings = JSON.parse(text(engine.ccall(fn, 'number', ['number'], [data.index])) ?? '{}') as InstrumentSettings | StaffSettings;
        reply({ id: data.id, ok: true, result: 'mainScore' in settings ? settings : null });
        break;
      }
      case 'instruments':
        // Item L10a: also with no score, for File > New
        if (!engine) throw new Error('the engine has not started');
        reply({ id: data.id, ok: true, result: JSON.parse(text(engine.ccall('leve_instruments', 'number')) ?? '{}') as InstrumentsCatalog });
        break;
      case 'templates': {
        // Item L10a2: the list only (the files stay here, for the preview and the new score)
        if (!engine) throw new Error('the engine has not started');
        const pack = await templates();
        reply({ id: data.id, ok: true, result: { categories: pack.categories, templates: pack.templates.map(({ category, title }) => ({ category, title })) } satisfies TemplateList });
        break;
      }
      case 'templatePreview': {
        if (!engine) throw new Error('the engine has not started');
        const preview = await templatePreview(data.index);
        if (preview) reply({ id: data.id, ok: true, result: preview.result }, preview.transfer);
        else reply({ id: data.id, ok: true, result: null });
        break;
      }
      case 'scoreOrders':
        if (!engine || !opened) throw new Error('no score is open');
        reply({ id: data.id, ok: true, result: JSON.parse(text(engine.ccall('leve_score_orders', 'number')) ?? '{"orders":[]}') as ScoreOrders });
        break;
      case 'instrumentTexts': {
        // Kept, and given to the engine now or when it starts (item L5l12: before an import, which looks them up)
        let count = 0;
        if (data.texts !== instrumentTexts) {
          instrumentTexts = data.texts;
          if (engine) count = translateInstruments(engine);
        }
        reply({ id: data.id, ok: true, result: count });
        break;
      }
      case 'videoBegin':
        reply({ id: data.id, ok: true, result: videoBegin(data) });
        break;
      case 'videoPage': {
        if (!videoOn) throw new Error('no video is being made');
        const { result, transfer } = await drawPage(data.index, undefined, data.dpi);
        reply({ id: data.id, ok: true, result }, transfer);
        break;
      }
      case 'videoEnd':
        videoEnd();
        reply({ id: data.id, ok: true, result: { ended: true } });
        break;
      case 'close':
        // No tab left: every score the engine holds goes (item L7e)
        closeAll();
        reply({ id: data.id, ok: true, result: { closed: true } });
        break;
      case 'stats':
        reply({ id: data.id, ok: true, result: stats() });
        break;
      case 'write': {
        const { result, transfer } =
          data.format === 'pdf' || data.format === 'svg'
            ? await drawFiles(data.format, data.name, data.options ?? [], data.notations ?? [data.notation ?? -1], data.title, data.scoreName)
            : await write(data.format, data.name, data.options as [number, number] | undefined, data.notation ?? -1, data.thumbnail);
        reply({ id: data.id, ok: true, result }, transfer);
        break;
      }
      case 'playInit':
        reply({ id: data.id, ok: true, result: await playInit(data.port) });
        break;
      case 'playRelease':
        reply({ id: data.id, ok: true, result: playRelease() });
        break;
      case 'playStart':
        if (!engine || !playing) throw new Error('the audio engine is not linked');
        engine.ccall('leve_play_start', null, ['number', 'number'], [data.sampleRate, data.samplesPerChannel]);
        reply({ id: data.id, ok: true, result: { started: true } });
        break;
      case 'playCommand':
        reply({ id: data.id, ok: true, result: playCommand(data.command, data.value) });
        break;
      case 'midiInput':
        if (!engine || !opened) throw new Error('no score is open');
        // (nothing to hear before the audio engine is linked, which loaded the playback code)
        if (playing) engine.ccall('leve_play_midi_input', null, ['string', 'number'], [data.messages.map((m) => m >>> 0).join(','), data.flags]);
        reply({ id: data.id, ok: true, result: playState() });
        break;
      case 'exportAudio':
        // Started in turn, answered when the audio engine is done: the page's next requests do not wait for it.
        void exportAudio(data.format, data.name, data.options, data.silence, data.notation ?? -1).then(
          ({ result, transfer }) => reply({ id: data.id, ok: true, result }, transfer),
          (error: unknown) => reply({ id: data.id, ok: false, error: error instanceof Error ? error.message : String(error) }),
        );
        break;
      case 'exportAudioAbort':
        break;
      case 'playSounds':
        if (!engine || !opened) throw new Error('no score is open');
        reply({ id: data.id, ok: true, result: JSON.parse(text(engine.ccall('leve_play_sounds', 'number')) ?? '[]') as TrackSounds[] });
        break;
      case 'playState':
        if (!engine) throw new Error('the engine has not started');
        reply({ id: data.id, ok: true, result: playState() });
        break;
      case 'select':
        if (!engine || !opened) throw new Error('no score is open');
        reply({
          id: data.id,
          ok: true,
          result: selectionReply(
            text(
              engine.ccall('leve_select', 'number', ['number', 'number', 'number', 'number', 'number', 'number'], [
                data.page,
                data.x,
                data.y,
                data.width,
                data.modifiers,
                data.playing ? 1 : 0,
              ]),
            ),
          ),
        });
        break;
      case 'selectClear':
        if (!engine || !opened) throw new Error('no score is open');
        reply({ id: data.id, ok: true, result: selectionReply(text(engine.ccall('leve_select_clear', 'number'))) });
        break;
      case 'selection':
        if (!engine || !opened) throw new Error('no score is open');
        reply({ id: data.id, ok: true, result: selectionReply(text(engine.ccall('leve_selection', 'number'))) });
        break;
      case 'timeline': {
        // Item L10n2: View > Timeline's rows (leve_timeline_json)
        if (!engine || !opened) throw new Error('no score is open');
        const json = text(engine.ccall('leve_timeline_json', 'number'));
        reply({ id: data.id, ok: true, result: json === null ? null : (JSON.parse(json) as TimelineData | null) });
        break;
      }
      case 'contextMenu': {
        // Item L10i
        if (!engine || !opened) throw new Error('no score is open');
        const json = text(engine.ccall('leve_context_menu', 'number', ['number'], [data.press ? 1 : 0]));
        reply({ id: data.id, ok: true, result: json === null ? null : (JSON.parse(json) as ContextMenuState) });
        break;
      }
      case 'selectAction': {
        if (!engine || !opened) throw new Error('no score is open');
        const json = text(engine.ccall('leve_select_action', 'number', ['string'], [data.code]));
        if (json === null) throw new Error(`no selection action ${data.code}`);
        reply({ id: data.id, ok: true, result: selectionReply(json) });
        break;
      }
      case 'selectDouble':
        if (!engine || !opened) throw new Error('no score is open');
        reply({
          id: data.id,
          ok: true,
          result: selectionReply(
            text(
              engine.ccall('leve_select_double', 'number', ['number', 'number', 'number', 'number', 'number'], [
                data.page,
                data.x,
                data.y,
                data.width,
                data.modifiers,
              ]),
            ),
          ),
        });
        break;
      case 'selectLasso': {
        if (!engine || !opened) throw new Error('no score is open');
        const json = text(
          engine.ccall('leve_select_lasso', 'number', ['string', 'number', 'number', 'number'], [
            [`${data.at.page} ${data.at.x} ${data.at.y}`, ...data.rects.map((r) => `${r.page} ${r.x1} ${r.y1} ${r.x2} ${r.y2}`)].join(' '),
            data.width,
            data.start ? 1 : 0,
            data.end ? 1 : 0,
          ]),
        );
        // null: the drag started on an element, and is no lasso
        reply({ id: data.id, ok: true, result: json === null ? null : selectionReply(json) });
        break;
      }
      case 'selectionSave':
        if (!engine || !opened) throw new Error('no score is open');
        reply({ id: data.id, ok: true, result: text(engine.ccall('leve_selection_save', 'number')) ?? '' });
        break;
      case 'selectionRestore':
        if (!engine || !opened) throw new Error('no score is open');
        reply({ id: data.id, ok: true, result: engine.ccall('leve_selection_restore', 'number', ['string'], [data.saved]) === 1 });
        break;
      case 'statusTexts':
        if (data.texts !== statusTexts) {
          statusTexts = data.texts;
          if (engine) translateStatus(engine);
        }
        reply({ id: data.id, ok: true, result: null });
        break;
      case 'braille': {
        const e = await brailleReady(data.prefs);
        reply({ id: data.id, ok: true, result: JSON.parse(text(e.ccall('leve_braille', 'number', ['number'], [data.change])) ?? 'null') as BrailleText });
        break;
      }
      case 'noteInputState': {
        // Item L7g: the panel's, only once it started (its part is there); a score it never saw is in no note input of
        // its. Item L9c: else the actions', once one loaded the part "edit" (a score no action reached is in none).
        let saved = '';
        if (engine && opened && brailleStarted) saved = text(engine.ccall('leve_braille_state', 'number')) ?? '';
        if (engine && opened && !saved && engine.leveParts.loaded.edit) saved = text(engine.ccall('leve_action_state', 'number')) ?? '';
        reply({ id: data.id, ok: true, result: saved });
        break;
      }
      case 'noteInputResume': {
        if (!engine || !opened) throw new Error('no score is open');
        // The panel's keeps its own lines (leve::brailleSave's "P"); the actions' only the selection and the input state
        if (data.saved.includes('\nP ')) {
          const e = await brailleReady(braillePrefs);
          reply({ id: data.id, ok: true, result: e.ccall('leve_braille_resume', 'number', ['string'], [data.saved]) === 1 });
        } else {
          await loadPart('edit');
          reply({ id: data.id, ok: true, result: engine.ccall('leve_action_replay', 'number', ['string', 'string', 'string'], [data.saved, '', '']) === 1 });
        }
        break;
      }
      case 'action': {
        if (!engine || !opened) throw new Error('no score is open');
        await loadPart('edit');
        // Item L9g: a paste takes the clipboard, which the engine's copy and cut give. Item L9r4: also the pastes with a
        // scale and the swap; the page gives the system's clipboard when it could read it (another window's copy), and
        // then it is MuseScore's clipboard here too, as the desktop has only the system's
        if (TAKES_CLIPBOARD.has(data.code) && data.clipboard !== undefined) clipboard = data.clipboard;
        const args = TAKES_CLIPBOARD.has(data.code) ? clipboard : (data.args ?? '');
        // Item L10q20: a user's plugin's window: what keeps its script between its runs, and (item L10q12) the image
        // writers of Canvas.toDataURL for one that calls it
        if (data.code === 'plugin-run' && args.includes('"rootNames"')) {
          pluginWindows ??= await import('./pluginSession');
          setPluginWindows(pluginWindows);
          if (args.includes('toDataURL')) pluginWindows.setImageWriters(await import('./qmlImageWriters'));
        }
        // (item L10q16: every locale's data, for a plugin that names one)
        if (data.code === 'plugin-run' && namesLocale(args)) setLocaleTables(await localeTables());
        const e = engine;
        const messages: PluginMessage[] = [];
        pluginMessages = messages;
        const ran: { ids?: Record<string, unknown> } = {};
        pluginIds = ran;
        let json: string | null;
        try {
          json = onHeap(e, args, (pointer) =>
            text(e.ccall('leve_action', 'number', ['string', 'number', 'string', 'string'], [data.code, pointer, data.view, data.errors])),
          );
        } finally {
          pluginMessages = null;
          pluginIds = null;
        }
        if (json === null) throw new Error(`no action ${data.code}`);
        const parsed = JSON.parse(json) as {
          done: boolean;
          edited: boolean;
          selection: SelectionState;
          errors: string[];
          announce: string;
          error: string;
          dialog: string;
          warnings: { title: string; text: string }[];
          pages: number[] | 'all';
          saved?: string;
          clipboard?: string;
          plainText?: string;
          systemText?: string;
          playInput?: boolean;
          metronome?: number;
          outsideStack?: boolean;
          midiKeys?: PianoKeys;
        };
        if (parsed.clipboard !== undefined) clipboard = parsed.clipboard;
        // (item L10q20: a window's run is done again by the requests it made: its functions and elements are this worker's)
        const { __replay: replay, ...windowIds } = ran.ids ?? {};
        // Item L9a: an action that changed the score is kept to be done again (Undo and Redo as the parts' are), and
        // item L9b: the pages its layouts laid out are drawn again (also when it did not change the score)
        // (item L10c: an Undo or Redo while a text was edited is kept with what it read, the text's editing)
        const op: PartOp | null = !parsed.edited
          ? null
          : parsed.saved !== undefined
            ? ['edit', parsed.saved, data.code, replay ? JSON.stringify({ source: '', func: '', replay }) : args]
            : data.code === 'action://notation/undo'
              ? ['undo']
              : data.code === 'action://notation/redo'
                ? ['redo']
                : null;
        const pages = parsed.pages;
        const edit = op ? { op, shown: redrawn(pages) } : pages === 'all' || pages.length ? { op: null, shown: redrawn(pages) } : null;
        reply({
          id: data.id,
          ok: true,
          result: {
            done: parsed.done,
            selection: brailleSelection(parsed.selection),
            announce: parsed.announce,
            edit,
            errors: parsed.errors,
            error: parsed.error,
            dialog: parsed.dialog,
            warnings: [...parsed.warnings, ...messages],
            copied: parsed.clipboard,
            copiedText: parsed.plainText,
            systemText: parsed.systemText,
            playInput: parsed.playInput,
            metronome: parsed.metronome,
            outsideStack: parsed.outsideStack,
            midiKeys: parsed.midiKeys,
            pluginIds: ran.ids && windowIds,
          },
        });
        break;
      }
      case 'pluginClosed': {
        // Item L10q20: a user's plugin's window closed: its script and the elements it held go
        const known = pluginWindows?.forgetWindow(data.window) === true;
        if (known && engine) text(engine.ccall('leve_action_plugin', 'number', ['string'], [`forget\n${data.window}`]));
        reply({ id: data.id, ok: true, result: known });
        break;
      }
      case 'shadowNote': {
        // Item L9h: the note input's shadow note under the mouse (leve_action_shadow, in the part "edit")
        if (!engine || !opened) throw new Error('no score is open');
        await loadPart('edit');
        const json = text(engine.ccall('leve_action_shadow', 'number', ['number', 'number', 'number'], [data.page, data.x, data.y]));
        if (json === null) {
          reply({ id: data.id, ok: true, result: null });
          break;
        }
        const { result, transfer } = await drawnFrom(json);
        const { shadow: rect, at, drum } = result.page as DrawPage & Pick<ShadowNote, 'at' | 'drum'> & { shadow: [number, number, number, number] };
        reply({ id: data.id, ok: true, result: { ...result, index: data.page, rect, at, drum: drum ?? null } }, transfer);
        break;
      }
      case 'shadowPitch': {
        // Item L9k2: the shadow note of a piano key under the mouse (leve_action_shadow_pitch, in the part "edit"), on
        // the page leve_action_shadow_pitch names
        if (!engine || !opened) throw new Error('no score is open');
        await loadPart('edit');
        const json = text(engine.ccall('leve_action_shadow_pitch', 'number', ['number'], [data.pitch]));
        if (json === null) {
          reply({ id: data.id, ok: true, result: null });
          break;
        }
        const { result, transfer } = await drawnFrom(json);
        const drawn = result.page as DrawPage & Pick<ShadowNote, 'at' | 'drum'> & { shadow: [number, number, number, number]; page: number };
        reply({ id: data.id, ok: true, result: { ...result, index: drawn.page, rect: drawn.shadow, at: drawn.at, drum: drawn.drum ?? null } }, transfer);
        break;
      }
      case 'inputPreview': {
        // Item L9r8: the note input's preview by duration (leve_action_preview, in the part "edit")
        if (!engine || !opened) throw new Error('no score is open');
        await loadPart('edit');
        const json = text(engine.ccall('leve_action_preview', 'number', []));
        if (json === null) {
          reply({ id: data.id, ok: true, result: null });
          break;
        }
        const { result, transfer } = await drawnFrom(json);
        const drawn = result.page as DrawPage & { preview: [number, number, number, number]; page: number };
        reply({ id: data.id, ok: true, result: { ...result, index: drawn.page, rect: drawn.preview } }, transfer);
        break;
      }
      case 'inputRuler': {
        // Item L9r14: the ruler of the note input by duration (leve_action_ruler, in the part "edit")
        if (!engine || !opened) throw new Error('no score is open');
        await loadPart('edit');
        const json = text(engine.ccall('leve_action_ruler', 'number', []));
        if (json === null) {
          reply({ id: data.id, ok: true, result: null });
          break;
        }
        const { result, transfer } = await drawnFrom(json);
        const drawn = result.page as DrawPage & { ruler: [number, number, number, number]; page: number };
        reply({ id: data.id, ok: true, result: { ...result, index: drawn.page, rect: drawn.ruler } }, transfer);
        break;
      }
      case 'percussion': {
        // Item L9r10: the Percussion panel's pads (leve_action_percussion, in the part "edit")
        if (!engine || !opened) throw new Error('no score is open');
        await loadPart('edit');
        const json = text(engine.ccall('leve_action_percussion', 'number', []));
        reply({ id: data.id, ok: true, result: json === null ? null : JSON.parse(json) });
        break;
      }
      case 'drumPreviews': {
        // Item L9r20: each pad's notation preview (leve_action_drum_preview, in the part "edit")
        if (!engine || !opened) throw new Error('no score is open');
        await loadPart('edit');
        const previews: DrumPreview[] = [];
        const transfer: Transferable[] = [];
        for (const pitch of data.pitches) {
          const json = text(
            engine.ccall('leve_action_drum_preview', 'number', ['number', 'number', 'number', 'number'], [pitch, data.width, data.height, data.lines]),
          );
          if (json === null) continue;
          const drawn = await drawnFrom(json);
          previews.push({ ...drawn.result, pitch, size: [data.width, data.height] });
          transfer.push(...drawn.transfer);
        }
        reply({ id: data.id, ok: true, result: previews }, transfer);
        break;
      }
      case 'drumCells': {
        // Item L9r23: the legacy percussion panel's cells (DrumsetPalette::updateDrumset: the drums in the order of the
        // pitches; leve_action_drum_cell, in the part "edit")
        if (!engine || !opened) throw new Error('no score is open');
        await loadPart('edit');
        const cells: DrumCell[] = [];
        const transfer: Transferable[] = [];
        for (let pitch = 0; pitch < 128; pitch++) {
          const json = text(engine.ccall('leve_action_drum_cell', 'number', ['number', 'number', 'number'], [pitch, data.width, data.height]));
          if (json === null) continue;
          const drawn = await drawnFrom(json);
          const meta = drawn.result.page as DrawPage & Pick<DrumCell, 'name' | 'shortcut' | 'voice' | 'look'>;
          cells.push({ ...drawn.result, pitch, name: meta.name, shortcut: meta.shortcut, voice: meta.voice, look: meta.look, size: [data.width, data.height] });
          transfer.push(...drawn.transfer);
        }
        reply({ id: data.id, ok: true, result: cells }, transfer);
        break;
      }
      case 'editStrings': {
        // Item L9r11: what Edit strings starts from (leve_action_strings, in the part "edit")
        if (!engine || !opened) throw new Error('no score is open');
        await loadPart('edit');
        const json = text(engine.ccall('leve_action_strings', 'number', []));
        reply({ id: data.id, ok: true, result: json === null ? null : JSON.parse(json) });
        break;
      }
      case 'inspector': {
        // Item L10h: the Properties panel (leve_action_inspector, in the part "edit")
        if (!engine || !opened) throw new Error('no score is open');
        await loadPart('edit');
        reply({ id: data.id, ok: true, result: JSON.parse(text(engine.ccall('leve_action_inspector', 'number', [])) ?? 'null') });
        break;
      }
      case 'propertyDialog': {
        // Item L10h5: what a properties dialog starts from (leve_action_dialog, in the part "edit")
        if (!engine || !opened) throw new Error('no score is open');
        await loadPart('edit');
        reply({ id: data.id, ok: true, result: JSON.parse(text(engine.ccall('leve_action_dialog', 'number', ['string'], [data.request])) ?? 'null') });
        break;
      }
      case 'workTitle':
        if (!engine || !opened) throw new Error('no score is open');
        reply({ id: data.id, ok: true, result: workTitleNow() });
        break;
      case 'staffPreview': {
        // Item L10h5: Edit staff type's preview (leve_action_staff_preview, in the part "edit"): the sample score's file
        if (!engine || !opened) throw new Error('no score is open');
        await loadPart('edit');
        const path = `/work/${data.name}_sample.mscx`;
        engine.FS.writeFile(path, new TextEncoder().encode(data.sample));
        const json = text(engine.ccall('leve_action_staff_preview', 'number', ['string', 'string', 'number'], [path, data.args, data.scale]));
        engine.FS.unlink(path);
        if (json === null) {
          reply({ id: data.id, ok: true, result: null });
          break;
        }
        const { result, transfer } = await drawnFrom(json);
        reply({ id: data.id, ok: true, result: { ...result, example: (result.page as DrawPage & { example: [number, number] }).example } }, transfer);
        break;
      }
      case 'kit': {
        // Item L9r18: what Customize kit starts from (leve_action_kit, in the part "edit")
        if (!engine || !opened) throw new Error('no score is open');
        await loadPart('edit');
        const json = text(engine.ccall('leve_action_kit', 'number', []));
        reply({ id: data.id, ok: true, result: json === null ? null : JSON.parse(json) });
        break;
      }
      case 'kitLoad': {
        // Item L9r21: Customize kit's Load… (leve_action_kit_load, in the part "edit")
        if (!engine || !opened) throw new Error('no score is open');
        await loadPart('edit');
        const json = text(
          engine.ccall('leve_action_kit_load', 'number', ['string', 'string', 'number'], [data.args, data.xml, data.force ? 1 : 0]),
        );
        reply({ id: data.id, ok: true, result: json === null ? null : JSON.parse(json) });
        break;
      }
      case 'kitSave': {
        // Item L9r21: Customize kit's Save as… (leve_action_kit_save, in the part "edit")
        if (!engine || !opened) throw new Error('no score is open');
        await loadPart('edit');
        reply({ id: data.id, ok: true, result: text(engine.ccall('leve_action_kit_save', 'number', [])) });
        break;
      }
      case 'kitNoteheads': {
        // Item L9r21: Edit noteheads' lists and icons (leve_action_kit_noteheads, in the part "edit"; the SMuFL ranges
        // downloaded first)
        if (!engine) throw new Error('the engine has not started');
        await Promise.all([loadPart('edit'), loadAhead(['fonts/smufl/ranges.json'])]);
        const json = text(engine.ccall('leve_action_kit_noteheads', 'number', ['number', 'string'], [data.size, data.color]));
        if (json === null) {
          reply({ id: data.id, ok: true, result: null });
          break;
        }
        const { result, transfer } = await drawnFrom(json);
        const drawn = result.page as DrawPage & Pick<KitNoteheads, 'icons' | 'syms' | 'groups'>;
        reply({ id: data.id, ok: true, result: { ...result, icons: drawn.icons, syms: drawn.syms, groups: drawn.groups } }, transfer);
        break;
      }
      case 'symbolRanges': {
        // Item L10c4: Insert special characters' "Musical symbols" list (leve_action_symbol_ranges, in the part "edit";
        // the SMuFL ranges downloaded first)
        if (!engine) throw new Error('the engine has not started');
        await Promise.all([loadPart('edit'), loadAhead(['fonts/smufl/ranges.json'])]);
        const json = text(engine.ccall('leve_action_symbol_ranges', 'number', []));
        reply({ id: data.id, ok: true, result: json === null ? [] : JSON.parse(json) });
        break;
      }
      case 'symbolIcons': {
        // Item L10c4: the icons of Insert special characters' music symbols (leve_action_symbol_icons, in the part "edit")
        if (!engine) throw new Error('the engine has not started');
        await Promise.all([loadPart('edit'), loadAhead(['fonts/smufl/ranges.json'])]);
        const json = text(
          engine.ccall(
            'leve_action_symbol_icons',
            'number',
            ['number', 'number', 'number', 'number', 'string'],
            [data.range, data.first, data.count, data.size, data.color],
          ),
        );
        if (json === null) {
          reply({ id: data.id, ok: true, result: null });
          break;
        }
        const { result, transfer } = await drawnFrom(json);
        const drawn = result.page as DrawPage & Pick<SymbolIcons, 'icons' | 'syms'>;
        reply({ id: data.id, ok: true, result: { ...result, icons: drawn.icons, syms: drawn.syms } }, transfer);
        break;
      }
      case 'dynamicIcons': {
        // Item L10c5: the DynamicPopup's buttons (leve_action_dynamic_icons, in the part "edit")
        if (!engine) throw new Error('the engine has not started');
        await loadPart('edit');
        const json = text(engine.ccall('leve_action_dynamic_icons', 'number', ['string'], [data.color]));
        if (json === null) {
          reply({ id: data.id, ok: true, result: null });
          break;
        }
        const { result, transfer } = await drawnFrom(json);
        const drawn = result.page as DrawPage & Pick<DynamicIcons, 'icons' | 'buttons'>;
        reply({ id: data.id, ok: true, result: { ...result, icons: drawn.icons, buttons: drawn.buttons } }, transfer);
        break;
      }
      case 'palettes': {
        // Item L10g: the Palettes panel's tree (leve_action_palettes, in the part "edit")
        if (!engine) throw new Error('the engine has not started');
        await Promise.all([loadPart('edit'), loadAhead(PALETTE_FILES)]);
        if (data.texts !== null && data.texts !== paletteTexts) {
          paletteTexts = data.texts;
          translateStatus(engine);
        }
        // Item L10g5: the user's tree the page kept, read when the tree is made (with the actions given)
        if (data.tree !== undefined && data.actions) {
          userPalettes = data.tree;
          putUserPalettes(engine);
        }
        // Item L10g6: the Master palette's editors' palettes the user changed, read when the editors' palettes are made
        if (data.sigFiles) putSigFiles(engine, data.sigFiles);
        const json = text(
          engine.ccall('leve_action_palettes', 'number', ['string', 'number'], [data.actions, data.editors ? 2 : data.master ? 1 : 0]),
        );
        reply({ id: data.id, ok: true, result: json === null ? null : JSON.parse(json).palettes });
        break;
      }
      case 'sigEditor': {
        // Item L10g6: the Master palette's editors (leve_action_sig_editor, in the part "edit"); after "save", the files
        // written, which the page keeps
        if (!engine) throw new Error('the engine has not started');
        await loadPart('edit');
        const json = text(engine.ccall('leve_action_sig_editor', 'number', ['string'], [data.command]));
        const answer = json === null ? null : (JSON.parse(json) as Record<string, unknown>);
        const result: SigEditor = { answer };
        if (data.command === 'save' && answer) {
          if (answer.keys) result.keys = engine.FS.readFile(KEY_SIGNATURES).slice();
          if (answer.times) result.times = engine.FS.readFile(TIME_SIGNATURES).slice();
        }
        reply({ id: data.id, ok: true, result });
        break;
      }
      case 'keyCanvas': {
        // Item L10g6: an event of a key signature's canvas, then the canvas drawn (leve_action_key_canvas, in the part
        // "edit")
        if (!engine) throw new Error('the engine has not started');
        await loadPart('edit');
        const json = text(
          engine.ccall(
            'leve_action_key_canvas',
            'number',
            ['number', 'string', 'number', 'number'],
            [data.canvas, data.command, data.width, data.height],
          ),
        );
        if (json === null) {
          reply({ id: data.id, ok: true, result: null });
          break;
        }
        const { result, transfer } = await drawnFrom(json);
        const drawn = result.page as DrawPage & Pick<KeyCanvas, 'keyCanvas' | 'done'>;
        reply({ id: data.id, ok: true, result: { ...result, keyCanvas: drawn.keyCanvas, done: drawn.done } }, transfer);
        break;
      }
      case 'noteGroups': {
        // Item L10g10: an example of the beam groups of "Create time signature" drawn (leve_action_note_groups, in the
        // part "edit")
        if (!engine) throw new Error('the engine has not started');
        await loadPart('edit');
        const json = text(
          engine.ccall(
            'leve_action_note_groups',
            'number',
            ['number', 'number', 'number', 'number'],
            [data.which, data.view, data.scale, data.target],
          ),
        );
        if (json === null) {
          reply({ id: data.id, ok: true, result: null });
          break;
        }
        const { result, transfer } = await drawnFrom(json);
        const drawn = result.page as DrawPage & Pick<NoteGroupsDrawn, 'noteGroups'>;
        reply({ id: data.id, ok: true, result: { ...result, noteGroups: drawn.noteGroups } }, transfer);
        break;
      }
      case 'paletteEdit': {
        // Item L10g5: an edit of the user's palette tree (leve_action_palette_edit, in the part "edit"); the engine keeps
        // the tree after it in USER_PALETTES, which is the page's to keep too
        if (!engine) throw new Error('the engine has not started');
        await loadPart('edit');
        const MPAL = '/work/palette.mpal';
        let command = data.command;
        if (/^(save|load) /.test(command)) command += ` ${MPAL}`;
        if (data.file) engine.FS.writeFile(MPAL, data.file);
        const done = engine.ccall('leve_action_palette_edit', 'number', ['string'], [command]) === 1;
        let file: Uint8Array | undefined;
        if (done && command.startsWith('save ')) file = engine.FS.readFile(MPAL).slice();
        if (command.startsWith('save ') || data.file) {
          try {
            engine.FS.unlink(MPAL);
          } catch {
            // (not written)
          }
        }
        if (done && !command.startsWith('save ')) userPalettes = new TextDecoder().decode(engine.FS.readFile(USER_PALETTES));
        const json = done ? text(engine.ccall('leve_action_palettes', 'number', ['string', 'number'], ['', 0])) : null;
        reply({
          id: data.id,
          ok: true,
          result: { done, palettes: json === null ? null : JSON.parse(json).palettes, xml: done ? userPalettes : null, file },
        });
        break;
      }
      case 'symbolFonts': {
        // Item L10g9: the Master palette's Symbols' music fonts (leve_action_symbol_fonts, in the part "edit")
        if (!engine) throw new Error('the engine has not started');
        await loadPart('edit');
        const json = text(engine.ccall('leve_action_symbol_fonts', 'number', []));
        reply({ id: data.id, ok: true, result: json === null ? null : JSON.parse(json) });
        break;
      }
      case 'symbolPalette': {
        // Item L10g9: the Master palette's Symbols of a range, a font, a search and the system flag
        // (leve_action_symbol_palette, in the part "edit"); the font's files downloaded first, with the ranges
        if (!engine) throw new Error('the engine has not started');
        await loadPart('edit');
        const fonts = (JSON.parse(text(engine.ccall('leve_action_symbol_fonts', 'number', [])) ?? '{"fonts":[]}') as SymbolFonts).fonts;
        const file = fonts[data.font]?.[1];
        const files = ['fonts/smufl/ranges.json', ...PALETTE_FILES];
        if (file) files.push(file, `${file.slice(0, file.lastIndexOf('/'))}/metadata.json`);
        await loadAhead(files);
        const json = text(
          engine.ccall(
            'leve_action_symbol_palette',
            'number',
            ['number', 'number', 'string', 'number'],
            [data.range, data.font, data.search, data.system ? 1 : 0],
          ),
        );
        reply({ id: data.id, ok: true, result: json === null ? null : JSON.parse(json) });
        break;
      }
      case 'palettePool': {
        // Item L10g5: the "More" popup of a palette (leve_action_palette_pool, in the part "edit")
        if (!engine) throw new Error('the engine has not started');
        await loadPart('edit');
        const json = text(engine.ccall('leve_action_palette_pool', 'number', ['number', 'number'], [data.palette, data.master]));
        reply({ id: data.id, ok: true, result: json === null ? null : JSON.parse(json) });
        break;
      }
      case 'paletteCells': {
        // Item L10g: a palette's cells (leve_action_palette_cells, in the part "edit")
        if (!engine) throw new Error('the engine has not started');
        await loadPart('edit');
        const json = text(
          engine.ccall(
            'leve_action_palette_cells',
            'number',
            ['number', 'number', 'number', 'number', 'string', 'number', 'number', 'number'],
            [
              data.palette,
              data.width,
              data.height,
              data.scale,
              data.color,
              data.symbols ? 3 : data.editors ? 2 : data.master ? 1 : 0,
              data.first ?? 0,
              data.count ?? 0,
            ],
          ),
        );
        if (json === null) {
          reply({ id: data.id, ok: true, result: null });
          break;
        }
        const { result, transfer } = await drawnFrom(json);
        const drawn = result.page as DrawPage & Pick<PaletteCells, 'cells'>;
        reply({ id: data.id, ok: true, result: { ...result, cells: drawn.cells } }, transfer);
        break;
      }
      case 'dropTarget': {
        // Item L10g4: what a cell dragged over the score shows (leve_action_drop_target, in the part "edit")
        if (!engine || !opened) throw new Error('no score is open');
        await loadPart('edit');
        const json = text(
          engine.ccall(
            'leve_action_drop_target',
            'number',
            ['number', 'number', 'number', 'number', 'number', 'string'],
            [data.page, data.x, data.y, data.keys, data.pixel, data.source],
          ),
        );
        if (json === null) {
          reply({ id: data.id, ok: true, result: null });
          break;
        }
        // (with nothing drawn, only {"accepted"})
        if (!json.includes('"drop"')) {
          reply({ id: data.id, ok: true, result: { accepted: !!(JSON.parse(json) as { accepted?: boolean }).accepted, drawn: null } });
          break;
        }
        const { result, transfer } = await drawnFrom(json);
        const drawn = result.page as DrawPage & { accepted: boolean; page: number; drop: [number, number, number, number] };
        reply({ id: data.id, ok: true, result: { accepted: drawn.accepted, drawn: { ...result, index: drawn.page, rect: drawn.drop } } }, transfer);
        break;
      }
      case 'dragPicture': {
        // Item L10g8: the element dragged out of the score, drawn alone (leve_action_drag_picture, in the part "edit")
        if (!engine || !opened) throw new Error('no score is open');
        await loadPart('edit');
        const json = text(engine.ccall('leve_action_drag_picture', 'number', []));
        if (json === null) {
          reply({ id: data.id, ok: true, result: null });
          break;
        }
        const { result, transfer } = await drawnFrom(json);
        const drawn = result.page as DrawPage & { page: number; drop: [number, number, number, number] };
        reply({ id: data.id, ok: true, result: { ...result, index: drawn.page, rect: drawn.drop } }, transfer);
        break;
      }
      case 'kitExample': {
        // Item L9r21: Customize kit's picture of the drum (leve_action_kit_example, in the part "edit")
        if (!engine) throw new Error('the engine has not started');
        await loadPart('edit');
        const json = text(
          engine.ccall(
            'leve_action_kit_example',
            'number',
            ['number', 'number', 'string', 'number', 'number', 'string', 'number', 'number', 'string'],
            [data.pitch, data.line, data.head, data.voice, data.stem, data.quarter, data.width, data.height, data.color],
          ),
        );
        if (json === null) {
          reply({ id: data.id, ok: true, result: null });
          break;
        }
        const { result, transfer } = await drawnFrom(json);
        reply({ id: data.id, ok: true, result: { ...result, size: [data.width, data.height] } }, transfer);
        break;
      }
      case 'playInputNotes':
        if (!engine || !opened) throw new Error('no score is open');
        // (nothing to hear before the audio engine is linked, as 'playElement')
        if (playing) {
          engine.ccall('leve_play_input_notes', null);
          inputNotesHeard += 1;
        }
        reply({ id: data.id, ok: true, result: null });
        break;
      case 'noteInputPrefs': {
        if (!engine) throw new Error('the engine has not started');
        noteInputPrefs = [data.flags, data.duration];
        const redraw = engine.ccall('leve_note_input_prefs', 'number', ['number', 'number'], noteInputPrefs) === 1;
        reply({ id: data.id, ok: true, result: { redraw } });
        break;
      }
      case 'grid':
        if (!engine) throw new Error('the engine has not started');
        gridSize = [data.horizontal, data.vertical];
        engine.ccall('leve_set_grid', null, ['number', 'number'], gridSize);
        reply({ id: data.id, ok: true, result: null });
        break;
      case 'playDrum':
        // Item L9r17: a pad heard in the Percussion panel's Preview mode (nothing before the audio engine is linked)
        if (!engine || !opened) throw new Error('no score is open');
        if (playing) {
          engine.ccall('leve_play_drum', null, ['number'], [data.pitch]);
          drumsHeard += 1;
        }
        reply({ id: data.id, ok: true, result: null });
        break;
      case 'playMetronome':
        if (!engine || !opened) throw new Error('no score is open');
        if (playing) {
          engine.ccall('leve_play_metronome', null, ['number'], [data.tick]);
          metronomeClicks += 1;
        }
        reply({ id: data.id, ok: true, result: null });
        break;
      case 'braillePreferences':
        // Kept for when the panel starts; the panel started hears of it now
        if (engine && brailleStarted) await brailleReady(data.prefs);
        else braillePrefs = data.prefs;
        reply({ id: data.id, ok: true, result: null });
        break;
      case 'brailleCursor': {
        if (!engine || !brailleStarted) throw new Error('the Braille panel has not started');
        const json = JSON.parse(text(engine.ccall('leve_braille_cursor', 'number', ['number'], [data.pos])) ?? 'null') as {
          braille: BrailleText;
          selection: SelectionState | null;
        };
        reply({ id: data.id, ok: true, result: { braille: json.braille, selection: json.selection ? brailleSelection(json.selection) : null } });
        break;
      }
      case 'brailleKeys': {
        if (!engine || !brailleStarted) throw new Error('the Braille panel has not started');
        const json = text(engine.ccall('leve_braille_keys', 'number', ['string', 'string', 'string'], [data.keys, data.view, data.errors]));
        const parsed =
          json === null
            ? null
            : (JSON.parse(json) as {
                braille: BrailleText;
                selection: SelectionState;
                announce: string;
                edited: boolean;
                saved?: string;
                chained?: boolean;
                beamsKept?: boolean;
                scoreKept?: boolean;
                layoutsKept?: boolean;
                layouts?: string;
                errors: string[];
                pages?: number[] | 'all';
              });
        // Item L3f2: keys that changed the score are kept to be done again (with what the panel kept before them), and
        // the notation is drawn again. Item L7i: marked 1 when they go on from the keys before them (`chained`), which
        // are then done again with them with one layout. Item L7n: and then 1 when their layout changed no stem's
        // beamCorrection, 0 when it changed one (`beamsKept`): done again, their layout waits near beams too, or is
        // done as pressed. Item L7o: and 1 when their layout wrote nothing in the score that no layout puts back, 0
        // when it wrote (`scoreKept`): the same, in a score with a tablature. Item L7p: 2 in place of 1 when what each
        // layout left written at its end, and the size of each symbol on a note, is as before it (`layoutsKept`): the
        // same, with small symbols too; and then the layouts it went through, when they wrote in the undo stack the
        // fretting of a note tied or bent back on a tablature (`layouts`): done again, its commands write them
        const kept = parsed?.layoutsKept !== undefined ? (parsed.layoutsKept ? 2 : 0) : parsed?.scoreKept !== undefined ? (parsed.scoreKept ? 1 : 0) : undefined;
        const op: PartOp | null =
          parsed?.edited && parsed.saved !== undefined
            ? kept !== undefined
              ? parsed.layouts
                ? ['braille', parsed.saved, data.keys, parsed.chained ? 1 : 0, parsed.beamsKept ? 1 : 0, kept, parsed.layouts]
                : ['braille', parsed.saved, data.keys, parsed.chained ? 1 : 0, parsed.beamsKept ? 1 : 0, kept]
              : parsed.beamsKept !== undefined
                ? ['braille', parsed.saved, data.keys, parsed.chained ? 1 : 0, parsed.beamsKept ? 1 : 0]
                : parsed.chained
                  ? ['braille', parsed.saved, data.keys, 1]
                  : ['braille', parsed.saved, data.keys]
            : null;
        // Item L9b: the pages the keys' layouts laid out, drawn again (also after keys that did not change the score)
        const pages = parsed?.pages ?? 'all';
        const edit = op ? { op, shown: redrawn(pages) } : parsed && (pages === 'all' || pages.length) ? { op: null, shown: redrawn(pages) } : null;
        reply({
          id: data.id,
          ok: true,
          result: parsed && {
            braille: parsed.braille,
            selection: brailleSelection(parsed.selection),
            announce: parsed.announce,
            edit,
            errors: parsed.errors,
          },
        });
        break;
      }
      case 'playElement':
        if (!engine || !opened) throw new Error('no score is open');
        // (nothing to hear before the audio engine is linked, which loaded the playback code)
        if (playing) {
          engine.ccall('leve_play_element', null);
          elementsHeard += 1;
        }
        reply({ id: data.id, ok: true, result: null });
        break;
      case 'selectionPage': {
        if (!engine || !opened) throw new Error('no score is open');
        // (item L10m6: with a region, only the part of the page asked for, as the page's own draw commands)
        const json = data.region
          ? text(engine.ccall('leve_selection_region_json', 'number', ['number', 'number', 'number', 'number', 'number'], [data.index, ...data.region]))
          : text(engine.ccall('leve_selection_page_json', 'number', ['number'], [data.index]));
        if (json === null) {
          reply({ id: data.id, ok: true, result: null });
          break;
        }
        const { result, transfer } = await drawnFrom(json);
        reply({ id: data.id, ok: true, result }, transfer);
        break;
      }
      case 'continuousPanel': {
        // Item L10m4: the panel of the horizontal continuous view (leve_continuous_panel)
        if (!engine || !opened) throw new Error('no score is open');
        const json = text(engine.ccall('leve_continuous_panel', 'number', ['number', 'number'], [data.x, data.width]));
        if (json === null) {
          reply({ id: data.id, ok: true, result: null });
          break;
        }
        const head = JSON.parse(json) as { none?: true; width: number; keep: [number, number] | null };
        if (head.none) {
          reply({ id: data.id, ok: true, result: { none: true, width: head.width, keep: head.keep } });
          break;
        }
        const { result, transfer } = await drawnFrom(json);
        const drawn = result.page as DrawPage & { width: number; keep: [number, number] | null; rect: [number, number, number, number]; bg: [number, number, number, number] };
        reply({ id: data.id, ok: true, result: { ...result, width: drawn.width, keep: drawn.keep, rect: drawn.rect, bg: drawn.bg } }, transfer);
        break;
      }
      case 'mixer':
        if (!engine || !opened) throw new Error('no score is open');
        reply({ id: data.id, ok: true, result: mixerState() });
        break;
      case 'mixerSet':
        if (!engine || !opened) throw new Error('no score is open');
        if (engine.ccall('leve_mixer_set', 'number', ['string', 'string', 'number'], [data.channel, data.field, data.value]) !== 1) {
          throw new Error(`the score has no channel ${data.channel}`);
        }
        reply({ id: data.id, ok: true, result: { mixer: mixerState(), play: playState() } });
        break;
      case 'mixerSound':
        if (!engine || !opened) throw new Error('no score is open');
        if (
          engine.ccall('leve_mixer_sound', 'number', ['string', 'string', 'number', 'number', 'string'], [data.channel, data.font, data.bank, data.program, data.name]) !== 1
        ) {
          throw new Error(`the score has no track ${data.channel}`);
        }
        reply({ id: data.id, ok: true, result: { mixer: mixerState(), play: playState() } });
        break;
      case 'mixerSoundFlags':
        if (!engine || !opened) throw new Error('no score is open');
        reply({ id: data.id, ok: true, result: engine.ccall('leve_mixer_sound_flags', 'number', ['string'], [data.channel]) === 1 });
        break;
      case 'mixerFx':
        if (!engine || !opened) throw new Error('no score is open');
        if (
          engine.ccall('leve_mixer_fx', 'number', ['string', 'string', 'number', 'string', 'number'], [
            data.channel,
            data.slots.join(','),
            data.order,
            data.effect ?? '',
            data.active === undefined ? -1 : data.active ? 1 : 0,
          ]) !== 1
        ) {
          throw new Error(`the channel ${data.channel} has no effect slot ${data.order}`);
        }
        reply({ id: data.id, ok: true, result: { mixer: mixerState(), play: playState() } });
        break;
      case 'mixerMeters':
        if (!engine) throw new Error('the engine has not started');
        setMeters(data.on);
        reply({ id: data.id, ok: true, result: { on: data.on } });
        break;
      case 'mixerSettings':
        if (!engine || !opened) throw new Error('no score is open');
        reply({ id: data.id, ok: true, result: text(engine.ccall('leve_mixer_settings', 'number')) ?? '' });
        break;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (engineBroke(error) && engine) {
      try {
        await restart();
      } catch (again) {
        console.warn('the engine did not start again:', again);
      }
      reply({ id: data.id, ok: false, error: message, restarted: true, ...(error instanceof DownloadInEngine ? { download: true as const } : {}) });
    } else {
      const { readError, readCode } = (error ?? {}) as { readError?: unknown; readCode?: unknown };
      reply({
        id: data.id,
        ok: false,
        error: message,
        ...(typeof readError === 'string' ? { readError, readCode: typeof readCode === 'number' ? readCode : 0 } : {}),
        ...(error instanceof NotArrived ? { missing: true as const } : {}),
      });
    }
  } finally {
    releaseFonts();
  }
}
