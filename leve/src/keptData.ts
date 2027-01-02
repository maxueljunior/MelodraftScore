// What a person has in this browser at one address, taken to another (item L16 of docs/LEVE.md): the recent scores, the
// copies of scores not saved, the plugins installed and the settings. It is gathered, written as one file (a zip, so
// what is in it can be taken out by hand too), read and checked, and added where it arrives: only what is missing
// there, never over what is there. The file is also what passes between the two windows (moving.ts, bring.ts).
//
// What stays behind: the leave to write in files and folders of the computer (a browser gives it to one address only),
// the sounds (downloaded again) and what is only true of one address (NOT_TAKEN).
import type { Autosave } from './autosave';
import type { Recent } from './recent';
import { KEPT_SUFFIX } from './addresses';
import { crc32, readZip, writeZip } from './keptZip';
import { DEFAULT_WORKSPACE, MAX_NAME, WORKSPACE_STORES, validSnapshot, type Snapshot } from './workspaces';

/** A setting's text, as its module writes it in localStorage. */
type Shape = 'object' | 'list' | 'flag' | 'number' | 'text';
/** Every setting kept in localStorage that is taken (tests/unit/leveKeptData.test.ts fails when the app keeps one that is
 *  neither here nor in NOT_TAKEN). */
export const TAKEN: Record<string, Shape> = {
  'leve.prefs.app': 'object',
  'leve.prefs.import': 'object',
  'leve.prefs.mscoreErrors': 'list',
  'leve.appearance': 'object',
  'leve.shortcuts': 'object',
  'leve.midiMappings': 'text',
  'leve.workspaces': 'object',
  'leve.toolbar.noteInput': 'list',
  'leve.palettesOpen': 'list',
  'leve.palettesShown': 'list',
  'leve.paletteTree': 'text',
  'leve.paletteSingleClick': 'flag',
  'leve.paletteSingle': 'flag',
  'leve.paletteDrag': 'flag',
  'leve.paletteScale': 'number',
  'leve.keySignatures': 'text',
  'leve.timeSignatures': 'text',
  'leve.defaultSoundProfile': 'text',
  'leve.export': 'object',
  'leve.metricUnit': 'number',
  'leve.timelineHeight': 'number',
  'leve.originalShare': 'number',
  'leve.plugins': 'list',
  'leve.guide': 'object',
  'leve.support': 'object',
  'leve.vitrine': 'text',
  'leve.noteInputTipHidden': 'number',
  'notavia-playback': 'object',
  'notavia-mixer': 'object',
  'notavia-sound-flags-warning': 'text',
};
/** The settings of a plugin's window, one for each plugin. */
const PLUGIN_SETTINGS = 'leve.plugin.';
/** What is not taken, and why. */
export const NOT_TAKEN: Record<string, string> = {
  'leve.cloud': 'which of Google Drive and OneDrive were used: each address asks for its own leave',
  'leve.cloudLeave': 'the leave to use Google Drive or OneDrive, of one tab alone (cloudShared.ts)',
  'leve.cloudOpen': 'the score of there a tab had open, for when it is loaded again',
  'leve.autosave': 'says that copies are kept: set again when they are added',
  'leve.userPlugins': 'the list read from the plugins installed: read again where they arrive',
  'leve.pluginsFolder': 'the name of a folder that only this address may read',
  'leve.audio.outputDevice': 'the browser gives a device another id at each address',
  'leve.deviceOfDay': 'a number made anew each day (deviceId.ts)',
  'leve.moveNotice': 'the notice of the old address was closed',
  'leve.askHintTest': 'for the browser test',
  'leve.newsTest': 'for the browser test',
  'leve.writeRefused': 'what this browser does with a file it gave (saving.ts): found again by the next save',
  'leve.again': 'how far a window is in its tries to load a version that is not all there yet (guard.ts)',
  'leve.newer': 'the version a window was loaded again for (notice.ts)',
};

const shapeOf = (key: string): Shape | undefined => (Object.hasOwn(TAKEN, key) ? TAKEN[key] : key.startsWith(PLUGIN_SETTINGS) ? 'object' : undefined);
function hasShape(text: unknown, shape: Shape): text is string {
  if (typeof text !== 'string') return false;
  if (shape === 'text') return true;
  if (shape === 'flag') return text === 'true' || text === 'false';
  if (shape === 'number') return text !== '' && Number.isFinite(Number(text));
  try {
    const value = JSON.parse(text) as unknown;
    return shape === 'list' ? Array.isArray(value) : typeof value === 'object' && value !== null && !Array.isArray(value);
  } catch {
    return false;
  }
}

export interface PluginFile {
  path: string;
  blob: Blob;
}
export interface KeptData {
  /** (without the handles of files and folders) */
  recents: Recent[];
  copies: Autosave[];
  plugins: PluginFile[];
  settings: Record<string, string>;
}
export const isEmpty = (data: KeptData): boolean => !data.recents.length && !data.copies.length && !data.plugins.length && !Object.keys(data.settings).length;

// --- Gathering

/** The settings kept here that are taken, each as its module wrote it; one that is not readable stays behind. */
export function gatherSettings(storage: Storage): Record<string, string> {
  const settings: Record<string, string> = {};
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i)!;
    const shape = shapeOf(key);
    const text = storage.getItem(key);
    if (shape && hasShape(text, shape)) settings[key] = text;
  }
  return settings;
}

/** A plugin's place: its folder, or a .qml alone at the top. */
export const pluginUnit = (path: string): string => path.split('/').slice(0, 2).join('/');

/** Everything kept at this address. `unread`: the scores and plugins the browser listed and could not read. Throws when it
 *  cannot even list them, so that "nothing kept" is never said of what could not be read. */
export async function gather(): Promise<{ data: KeptData; unread: string[] }> {
  const [{ readRecents }, { readAutosaves }, { installedFiles }] = await Promise.all([import('./recent'), import('./autosave'), import('./userPlugins')]);
  const unread: string[] = [];
  const recents: Recent[] = [];
  const copy = async (blob: Blob): Promise<Blob> => new Blob([await blob.arrayBuffer()], { type: blob.type });
  for (const { id, name, modified, opened, pages, file, folder, thumb } of await readRecents()) {
    try {
      const entry: Recent = { id, name, modified, opened, file: await copy(file) };
      if (pages !== undefined) entry.pages = pages;
      if (folder) entry.folder = await Promise.all(folder.map(async (other) => ({ path: other.path, file: await copy(other.file) })));
      // (a picture that cannot be read is made again when the score opens)
      if (thumb) entry.thumb = await copy(thumb).catch(() => undefined);
      recents.push(entry);
    } catch {
      unread.push(name);
    }
  }
  const copies = (await readAutosaves()).map(({ id, name, saved, bytes }) => ({ id, name, saved, bytes }));
  const read: PluginFile[] = [];
  const broken = new Set<string>();
  for (const { path, blob } of await installedFiles()) {
    try {
      if (!validPluginPath(path)) throw new Error('not a path of a plugin');
      read.push({ path, blob: await copy(blob) });
    } catch {
      broken.add(pluginUnit(path));
    }
  }
  // (a plugin goes whole or not at all)
  const plugins = read.filter(({ path }) => !broken.has(pluginUnit(path)));
  unread.push(...[...broken].map((unit) => unit.split('/').pop()!));
  let settings: Record<string, string> = {};
  try {
    settings = gatherSettings(localStorage);
  } catch {
    // (no storage here: nothing was kept)
  }
  return { data: { recents, copies, plugins, settings }, unread };
}

// --- The file

const FORMAT = 'melodraft-kept';
const VERSION = 1;
const INDEX = 'melodraft.json';
/** The index: each entry with the name of its file in the zip in place of its bytes. */
interface Index {
  format: typeof FORMAT;
  version: number;
  recents: { id: string; name: string; modified: number; opened: number; pages?: number; file: string; thumb?: string; folder?: { path: string; file: string }[] }[];
  copies: { id: string; name: string; saved: number; file: string }[];
  plugins: { path: string; file: string }[];
  settings: Record<string, string>;
}

/** A name for a file in the zip, which any system can unpack (through UTF-8 and back: a name cut in the middle of a
 *  character would not be found again) */
// eslint-disable-next-line no-control-regex
const safeName = (name: string): string => new TextDecoder().decode(new TextEncoder().encode(name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(-100)));

export async function packKept(data: KeptData): Promise<Uint8Array<ArrayBuffer>> {
  const files: { name: string; bytes: Uint8Array }[] = [];
  const put = async (name: string, content: Blob | ArrayBuffer): Promise<string> => {
    files.push({ name, bytes: new Uint8Array(content instanceof ArrayBuffer ? content : await content.arrayBuffer()) });
    return name;
  };
  const index: Index = { format: FORMAT, version: VERSION, recents: [], copies: [], plugins: [], settings: data.settings };
  for (const [i, { id, name, modified, opened, pages, file, thumb, folder }] of data.recents.entries()) {
    const dir = `scores/${i + 1}`;
    index.recents.push({
      id,
      name,
      modified,
      opened,
      ...(pages === undefined ? {} : { pages }),
      file: await put(`${dir}/${safeName(name)}`, file),
      ...(thumb ? { thumb: await put(`pictures/${i + 1}.png`, thumb) } : {}),
      ...(folder ? { folder: await Promise.all(folder.map(async (other, n) => ({ path: other.path, file: await put(`${dir}/folder/${n + 1} ${safeName(other.path)}`, other.file) }))) } : {}),
    });
  }
  for (const [i, { id, name, saved, bytes }] of data.copies.entries()) index.copies.push({ id, name, saved, file: await put(`not saved/${i + 1}/${safeName(name)}`, bytes) });
  for (const [i, { path, blob }] of data.plugins.entries()) index.plugins.push({ path, file: await put(`plugins/${i + 1} ${safeName(path)}`, blob) });
  return writeZip([{ name: INDEX, bytes: new TextEncoder().encode(JSON.stringify(index)) }, ...files]);
}

export const keptFileName = (now: Date): string => `melodraft-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}.${KEPT_SUFFIX}`;

/** Where a plugin's file is: in one of the two folders userPlugins.ts keeps, with no way out of them. */
const validPluginPath = (path: string): boolean => /^(extensions|plugins)\/./.test(path) && path.length <= 1000 && path.split('/').every((part) => part && part !== '.' && part !== '..');

/** Reads what packKept wrote, each value checked before anything is kept. Throws when it is not such a file, when one
 *  of its files is missing or damaged, or when a value is not what the app would have written. */
export function readKept(bytes: Uint8Array): KeptData {
  const files = readZip(bytes);
  const json = files.get(INDEX);
  if (!json) throw new Error('not a file of this app');
  const index = JSON.parse(new TextDecoder().decode(json)) as Partial<Index> | null;
  if (index?.format !== FORMAT || index.version !== VERSION) throw new Error('not a file of this version');

  const list = (value: unknown): Record<string, unknown>[] => {
    if (!Array.isArray(value) || !value.every((entry) => typeof entry === 'object' && entry !== null)) throw new Error('not a list');
    return value as Record<string, unknown>[];
  };
  const text = (value: unknown, max = 1000): string => {
    if (typeof value !== 'string' || !value || value.length > max) throw new Error('not a text');
    return value;
  };
  const number = (value: unknown): number => {
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('not a number');
    return value;
  };
  // (a copy: the bytes are views of the whole file, which can then be let go)
  const file = (name: unknown): Uint8Array<ArrayBuffer> => {
    const found = files.get(text(name));
    if (!found) throw new Error('a file is missing');
    return found.slice();
  };

  const recents = list(index.recents).map((entry): Recent => ({
    id: text(entry.id, 2000),
    name: text(entry.name),
    modified: number(entry.modified),
    opened: number(entry.opened),
    ...(entry.pages === undefined ? {} : { pages: number(entry.pages) }),
    file: new Blob([file(entry.file)]),
    ...(entry.thumb === undefined ? {} : { thumb: new Blob([file(entry.thumb)], { type: 'image/png' }) }),
    ...(entry.folder === undefined ? {} : { folder: list(entry.folder).map((other) => ({ path: text(other.path), file: new Blob([file(other.file)]) })) }),
  }));
  const copies = list(index.copies).map((entry): Autosave => ({ id: text(entry.id, 2000), name: text(entry.name), saved: number(entry.saved), bytes: file(entry.file).buffer }));
  const plugins = list(index.plugins).map((entry): PluginFile => {
    const path = text(entry.path);
    if (!validPluginPath(path)) throw new Error('not a path of a plugin');
    return { path, blob: new Blob([file(entry.file)]) };
  });
  if (typeof index.settings !== 'object' || index.settings === null || Array.isArray(index.settings)) throw new Error('not settings');
  const settings: Record<string, string> = {};
  for (const [key, value] of Object.entries(index.settings)) {
    const shape = shapeOf(key);
    // (one this version does not know is left out; one it knows has to be right)
    if (!shape) continue;
    if (!hasShape(value, shape)) throw new Error(`not a setting: ${key}`);
    settings[key] = value;
  }
  return { recents, copies, plugins, settings };
}

// --- Adding where it arrives

/** How many of each were added, and whether the browser had no room for some setting. */
export interface Added {
  scores: number;
  copies: number;
  plugins: number;
  settings: number;
  noRoom: boolean;
}

const sequences = (value: string): string[] => value.split(/;\s*/).filter(Boolean);
const parsed = <T>(text: string | null | undefined, fallback: T): T => {
  try {
    return (JSON.parse(text ?? 'null') as T | null) ?? fallback;
  } catch {
    return fallback;
  }
};

/** The workspaces that arrive beside the ones here, which stay as they are, with the one in use. The window's own
 *  (Default) is here already, so one that arrives changed is added under a name of its own. */
function joinWorkspaces(here: string | null, arriving: string): string | null {
  type Kept = { current?: unknown; saved?: Record<string, Snapshot> };
  const own = parsed<Kept>(here, {});
  const saved: Record<string, Snapshot> = { ...own.saved };
  const known = new Set(Object.values(saved).map((snapshot) => JSON.stringify(snapshot)));
  let added = false;
  for (const [name, snapshot] of Object.entries(parsed<Kept>(arriving, {}).saved ?? {})) {
    if (!validSnapshot(snapshot) || known.has(JSON.stringify(snapshot))) continue;
    let free = name;
    for (let n = 2; free === DEFAULT_WORKSPACE || Object.hasOwn(saved, free); n += 1) free = `${name.slice(0, MAX_NAME - 4)} ${n}`;
    saved[free] = snapshot;
    added = true;
  }
  return added ? JSON.stringify({ current: typeof own.current === 'string' ? own.current : DEFAULT_WORKSPACE, saved }) : null;
}

/** The settings not set here yet. The window's (the workspaces, the palettes and the toolbar go together) arrive only
 *  where none of them is, else as more workspaces; of the shortcuts, those of actions that have none set here, unless
 *  another action here has the same keys. */
export function addSettings(settings: Record<string, string>, storage: Storage): { added: number; noRoom: boolean } {
  let added = 0;
  let noRoom = false;
  const set = (key: string, value: string) => {
    try {
      storage.setItem(key, value);
      added += 1;
    } catch {
      noRoom = true;
    }
  };
  const windowKeys = ['leve.workspaces', ...WORKSPACE_STORES];
  const windowSet = windowKeys.some((key) => storage.getItem(key) !== null);
  for (const [key, value] of Object.entries(settings)) {
    const here = storage.getItem(key);
    if (windowKeys.includes(key)) {
      if (!windowSet) set(key, value);
      else if (key === 'leve.workspaces') {
        const joined = joinWorkspaces(here, value);
        if (joined) set(key, joined);
      }
    } else if (here === null) set(key, value);
    else if (key === 'leve.shortcuts') {
      const own = parsed<Record<string, string>>(here, {});
      const taken = new Set(Object.values(own).filter((v) => typeof v === 'string').flatMap(sequences));
      const more = Object.entries(parsed<Record<string, string>>(value, {})).filter(([code, keys]) => typeof keys === 'string' && !Object.hasOwn(own, code) && !sequences(keys).some((k) => taken.has(k)));
      if (more.length) set(key, JSON.stringify({ ...own, ...Object.fromEntries(more) }));
    }
  }
  return { added, noRoom };
}

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((byte, i) => byte === b[i]);

/** What arrives, made ready to go beside what is here. An entry keeps its id while the score is saved, so the same id may
 *  hold other work at each address: then both are kept, the one that arrives under an id made from its content, which is
 *  the same if it arrives again. */
export async function beside<T extends { id: string }>(here: T[], arriving: T[], contentOf: (entry: T) => Promise<Uint8Array>): Promise<T[]> {
  const own = new Map(here.map((entry) => [entry.id, entry]));
  return Promise.all(
    arriving.map(async (entry) => {
      const there = own.get(entry.id);
      if (!there) return entry;
      const content = await contentOf(entry);
      // (one here that cannot be read is not known to be the same)
      const same = await contentOf(there).then((other) => sameBytes(content, other), () => false);
      return same ? entry : { ...entry, id: `${entry.id}\u0000${crc32(content).toString(16)}` };
    }),
  );
}
const recentContent = async ({ file, folder }: Recent): Promise<Uint8Array> => new Uint8Array(await new Blob([file, ...(folder ?? []).flatMap((other) => [`\u0000${other.path}\u0000`, other.file])]).arrayBuffer());
const copyContent = ({ bytes }: Autosave): Promise<Uint8Array> => Promise.resolve(new Uint8Array(bytes));

/** Adds to this browser what it has not got. Throws when the browser refuses the scores or the plugins (no room, or no
 *  storage): what was added before stays, and nothing that was here changed. */
export async function addKept(data: KeptData): Promise<Added> {
  const [{ addRecents, readRecents }, { addAutosaves, readAutosaves }] = await Promise.all([import('./recent'), import('./autosave')]);
  const scores = await addRecents(await beside(await readRecents(), data.recents, recentContent));
  const copies = await addAutosaves(await beside(await readAutosaves(), data.copies, copyContent));
  const { added: settings, noRoom } = addSettings(data.settings, localStorage);
  let plugins = 0;
  if (data.plugins.length) {
    // (after the settings: where no plugin was ever turned on or off, the whole list of those on arrives with them)
    const { addInstalled } = await import('./userPlugins');
    plugins = await addInstalled(data.plugins, parsed<string[]>(data.settings['leve.plugins'], []));
  }
  return { scores, copies, plugins, settings, noRoom };
}
