// Item L10q4: the user's plugins. The desktop lists, besides its own, the extensions in its user folder (each a folder
// with a manifest.json, unpacked there from a .mext by ExtensionInstaller) and the QML plugins in the folder of
// Preferences > Folders > Plugins (ExtPluginsLoader: every .qml whose head is a MuseScore plugin's), read again at the
// start and at "Reload plugins" (ExtensionsProvider::reloadExtensions). A page has no folder of its own: the files
// installed (from a file, a folder, or a .mext dropped on the window, as the desktop takes one) are kept in this
// browser (IndexedDB), under "extensions/" and "plugins/" as the desktop keeps them in its two folders, and read the
// same way; the list read is kept by plugins.ts for the menu. Remove deletes the plugin's files
// (ExtensionInstaller::uninstallExtension: a QML plugin's .qml, an extension's folder). Downloaded with Home > Plugins
// or when a user's plugin runs.
import { zipEntries } from './scoreVersion';
import { jsLibrary, qmlImports } from './qmlScript';
import { PLUGINS_FOLDER_STORE, enabledPlugins, keepUserPlugins, setEnabled, userPlugins, type Plugin, type PluginAction } from './plugins';
import { addMissing } from './idbAdd';

const DB = 'notavia-leve-plugins';
const FILES = 'files';
interface Stored {
  path: string;
  blob: Blob;
}

let dbPromise: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(FILES, { keyPath: 'path' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}
function tx<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return db().then(
    (d) =>
      new Promise<T | undefined>((resolve, reject) => {
        const t = d.transaction(FILES, mode);
        const request = work(t.objectStore(FILES));
        t.oncomplete = () => resolve(request ? request.result : undefined);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      }),
  );
}
// Item L10r: the files of the computer's folder (Preferences > Folders > Plugins), as the last visit or reload read them
let computer: Stored[] = [];
/** Whether the folder was read in this visit (it is not when the browser wants to ask the user first) */
let computerRead = false;
/** Reads the computer's folder again; `ask`: the browser may ask the user to allow it (a click) */
async function readComputer(ask: boolean): Promise<void> {
  const { readFolder } = await import('./computerFolder');
  const files = await readFolder(ask);
  computer = files ?? [];
  computerRead = !!files;
}
const inComputer = (path: string): boolean => computer.some((f) => f.path === path);
const allFiles = async (): Promise<Stored[]> => [...((await tx<Stored[]>('readonly', (s) => s.getAll())) ?? []), ...computer];
const fileAt = async (path: string): Promise<Blob | undefined> => {
  const own = (await tx<Stored>('readonly', (s) => s.get(path)))?.blob;
  if (own) return own;
  if (!computerRead && path.startsWith('plugins/') && localStorage.getItem(PLUGINS_FOLDER_STORE)) await readComputer(true);
  return computer.find((f) => f.path === path)?.blob;
};
const putFiles = (files: Stored[]) =>
  tx('readwrite', (s) => {
    for (const f of files) s.put(f);
  });
const deletePaths = (paths: string[]) =>
  tx('readwrite', (s) => {
    for (const p of paths) s.delete(p);
  });

const dirOf = (path: string): string => path.slice(0, path.lastIndexOf('/') + 1);
const baseName = (path: string): string => path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]*$/, '');
/** A path joined to a folder, its "." and ".." resolved */
function resolvePath(dir: string, relative: string): string {
  const parts: string[] = [];
  for (const part of `${dir}${relative}`.split('/')) {
    if (part === '..') parts.pop();
    else if (part && part !== '.') parts.push(part);
  }
  return parts.join('/');
}
const isDev = (path: string): boolean => path.includes('dev_test_');

/** ExtensionsLoader::parseManifest: a manifest.json's plugin, or an error (a required key missing, bad JSON) */
export function parseExtensionManifest(text: string, dir: string): Plugin | string {
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(text) as Record<string, unknown>;
  } catch (error) {
    return `failed parse json, err: ${String(error)}`;
  }
  if (!obj || typeof obj !== 'object') return 'failed parse json';
  for (const key of ['uri', 'type', 'title', 'actions']) if (!(key in obj)) return `${key} is required but not specified`;
  const str = (v: unknown): string => (typeof v === 'string' ? v : v === undefined || v === null ? '' : String(v));
  const type = str(obj.type);
  const actions: PluginAction[] = [];
  const paths: Record<string, string> = {};
  const list = Array.isArray(obj.actions) ? (obj.actions as Record<string, unknown>[]) : [];
  for (const [i, a] of list.entries()) {
    const path = str(a?.path);
    if (!path) return 'action `path` is required but not specified';
    const code = 'code' in a ? str(a.code) : String(i);
    const actionType = 'type' in a ? str(a.type) : type;
    paths[code] = resolvePath(dir, path);
    // (item L10q8: a "form" action's window is drawn from its QML, qmlWindow.ts)
    const runs = actionType === 'macros' || (actionType === 'form' && /\.qml$/i.test(path));
    actions.push({ code, title: str(a.title), type: actionType, func: 'func' in a ? str(a.func) : 'main', ...(runs ? { runs: true as const } : {}) });
  }
  const thumbnail = str(obj.thumbnail);
  return {
    uri: str(obj.uri),
    title: str(obj.title),
    description: str(obj.description),
    version: str(obj.version),
    category: str(obj.category),
    picture: '',
    loaded: 0,
    actions,
    removable: true,
    paths,
    ...(thumbnail ? { thumb: resolvePath(dir, thumbnail) } : {}),
  };
}

/** ExtPluginsLoader::parseManifest: a QML file's plugin (the properties at the head of its MuseScore object, read line
 *  by line as the desktop reads them), or null when it is not a MuseScore plugin. `path` is under "plugins/". */
export function parseQmlManifest(content: string, path: string): Plugin | null {
  const bracket = content.indexOf('{');
  if (bracket <= 0 || !content.includes('MuseScore')) return null;
  const dropQuotes = (s: string): string => {
    while (s.endsWith(';')) s = s.slice(0, -1);
    if (s.length < 3) return '';
    if (s.startsWith('qsTr("') && s.endsWith('")')) return s.slice(6, -2);
    if (s.startsWith('"') && s.endsWith('"')) return s.slice(1, -1);
    return s;
  };
  let title = '';
  let description = '';
  let type = 'macros';
  let category = '';
  let thumbnail = '';
  let version = '';
  let found = 0;
  let inside = false;
  let previous = 0;
  let current = content.indexOf('\n');
  while (current !== -1) {
    let line = content.slice(previous, current).trim();
    // (the properties of 4.4 written for 3.6 too)
    if (line.startsWith('//4.4 ')) line = line.slice(6);
    if (line.startsWith('/')) {
      // a comment
    } else if (line.endsWith('{')) {
      if (inside) break;
      inside = true;
    } else if (line.startsWith('title:')) {
      title = dropQuotes(line.slice(6).trim());
      found++;
    } else if (line.startsWith('description:')) {
      description = dropQuotes(line.slice(12).trim());
      found++;
    } else if (line.startsWith('pluginType:')) {
      const pluginType = dropQuotes(line.slice(11).trim());
      if (pluginType === 'dialog' || pluginType === 'dock') type = 'form';
      found++;
    } else if (line.startsWith('categoryCode:')) {
      category = dropQuotes(line.slice(13).trim());
      found++;
    } else if (line.startsWith('thumbnailName:')) {
      thumbnail = dropQuotes(line.slice(14).trim());
      found++;
    } else if (line.startsWith('requiresScore:')) {
      found++;
    } else if (line.startsWith('version:')) {
      version = dropQuotes(line.slice(8).trim());
      found++;
    }
    if (found === 7) break;
    previous = current + 1;
    current = content.indexOf('\n', previous);
  }
  const dir = dirOf(path);
  return {
    // (ExtPluginsLoader's makeUri: the path in the plugins' folder, in lower case)
    uri: `musescore://extensions/v1/${path.slice('plugins/'.length)}`.toLowerCase(),
    title: title || baseName(path),
    description,
    version,
    category,
    picture: '',
    loaded: 0,
    // (a QML plugin's only action: "main", with the plugin's title; item L10q8: one with a window, "form", has it drawn
    // from its QML)
    actions: [{ code: 'main', title: '', type, func: 'main', runs: true as const }],
    removable: true,
    legacy: true,
    paths: { main: path },
    ...(thumbnail ? { thumb: resolvePath(dir, thumbnail) } : {}),
  };
}

/** ExtensionsProvider::reloadExtensions for the user's folders: the extensions (each manifest.json under
 *  "extensions/"), then the QML plugins (each .qml under "plugins/"), each by its path; kept for the menu */
export async function reloadUserPlugins(): Promise<Plugin[]> {
  await readComputer(false);
  let files: Stored[];
  try {
    files = await allFiles();
  } catch {
    return userPlugins();
  }
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const list: Plugin[] = [];
  for (const f of files) {
    if (!f.path.startsWith('extensions/') || !f.path.endsWith('/manifest.json')) continue;
    const m = parseExtensionManifest(await f.blob.text(), dirOf(f.path));
    if (typeof m === 'string') {
      console.error(`failed parse manifest: ${f.path}, err: ${m}`);
      continue;
    }
    if (m.uri && !/^[a-z]+:\/\/extensions\/dev\//.test(m.uri)) list.push({ ...m, path: f.path });
  }
  for (const f of files) {
    if (!f.path.startsWith('plugins/') || !f.path.endsWith('.qml') || isDev(f.path)) continue;
    const m = parseQmlManifest(await f.blob.text(), f.path);
    // (item L10r: one of the computer's folder is read only, and listed whenever the folder is read)
    if (m) list.push(inComputer(f.path) ? { ...m, removable: undefined, computer: true } : m);
  }
  // The browser has not let this visit read the folder yet: the plugins it had at the last visit stay listed, and the
  // folder is read when one of them runs (fileAt)
  if (!computerRead && localStorage.getItem(PLUGINS_FOLDER_STORE)) list.push(...userPlugins().filter((p) => p.computer));
  list.forEach((p, i) => (p.loaded = i));
  keepUserPlugins(list);
  return list;
}

/** A file given to install: its path in what was chosen ("My plugin/plugin.qml", or "plugin.qml" alone) */
export interface GivenFile {
  path: string;
  file: Blob;
}
/** What installing asks the user (the desktop's IInteractive) */
export interface InstallUi {
  error(title: string, text: string): Promise<void>;
  info(title: string): Promise<void>;
  /** A question with Cancel and OK: true for OK */
  question(title: string, text: string): Promise<boolean>;
  texts: { installFailed: string; noManifest: string; alreadyInstalled: string; cannotUpdate: string; cannotUninstall: string; updateExtension: string; anotherVersion: string };
}

const uuid = (): string => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;

/** The entries of a zip (a .mext), unpacked; null when it is not one */
async function unzip(bytes: Uint8Array): Promise<GivenFile[] | null> {
  const entries = zipEntries(bytes);
  if (!entries.length) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: GivenFile[] = [];
  for (const { name, method, size, local } of entries) {
    if (name.endsWith('/') || local + 30 > bytes.length) continue;
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = bytes.subarray(start, start + size) as Uint8Array<ArrayBuffer>;
    if (method === 0) out.push({ path: name, file: new Blob([data]) });
    else if (method === 8) {
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      out.push({ path: name, file: new Blob([await new Response(stream).arrayBuffer()]) });
    } else return null;
  }
  return out;
}

/** ExtensionInstaller::installExtension of an extension's files (a .mext unpacked, or a folder with a manifest.json at
 *  its top), as `name` (the .mext's or the folder's name): its manifest checked, then unpacked to the user's
 *  extensions as <name>_<uuid>, or not when the same version is there, and asked before replacing another version.
 *  Gives the title installed, or null. */
async function installExtension(name: string, files: GivenFile[], ui: InstallUi): Promise<string | null> {
  const manifest = files.find((f) => f.path === 'manifest.json');
  if (!manifest) {
    await ui.error(ui.texts.installFailed, ui.texts.noManifest);
    return null;
  }
  const m = parseExtensionManifest(await manifest.file.text(), '');
  if (typeof m === 'string') {
    console.error(`failed parse manifest: ${name}, err: ${m}`);
    return null;
  }
  const existing = (await reloadUserPlugins()).find((p) => p.uri === m.uri && !p.legacy);
  const builtIn = !existing && (await import('./pluginCatalog')).PLUGINS.some((p) => p.uri === m.uri);
  if (existing || builtIn) {
    const version = existing?.version ?? (await import('./pluginCatalog')).PLUGINS.find((p) => p.uri === m.uri)!.version;
    if (version === m.version) {
      await ui.info(ui.texts.alreadyInstalled);
      return null;
    }
    if (builtIn) {
      await ui.error(ui.texts.cannotUpdate, ui.texts.cannotUninstall);
      return null;
    }
    const text = ui.texts.anotherVersion.replace('%1', existing!.title).replace('%2', existing!.version).replace('%3', m.version);
    if (!(await ui.question(ui.texts.updateExtension, text))) return null;
    await removeUserPlugin(existing!, false);
  }
  const dir = `extensions/${name}_${uuid()}/`;
  await putFiles(files.map((f) => ({ path: dir + f.path, blob: f.file })));
  return m.title;
}

/** Installs what the user chose: each .mext as the desktop installs one; a folder with a manifest.json as an extension;
 *  the other files copied into the plugins' folder as they are (a .qml alone at its top, a folder as a folder, the
 *  same path replaced), as one copies them into the desktop's Plugins folder. Gives the titles of the plugins
 *  installed (the QML plugins found among the files copied). */
export async function installPlugins(given: GivenFile[], ui: InstallUi): Promise<string[]> {
  const titles: string[] = [];
  const rest: GivenFile[] = [];
  for (const f of given) {
    if (!/\.mext$/i.test(f.path)) {
      rest.push(f);
      continue;
    }
    const files = await unzip(new Uint8Array(await f.file.arrayBuffer()));
    if (!files) {
      await ui.error(ui.texts.installFailed, ui.texts.noManifest);
      continue;
    }
    const title = await installExtension(baseName(f.path), files, ui);
    if (title) titles.push(title);
  }
  // The folders that have a manifest.json at their top: extensions
  const extensionDirs = rest.filter((f) => f.path.endsWith('manifest.json') && (f.path === 'manifest.json' || f.path.endsWith('/manifest.json'))).map((f) => dirOf(f.path));
  const inExtension = (f: GivenFile): string | undefined => extensionDirs.filter((d) => f.path.startsWith(d)).sort((a, b) => b.length - a.length)[0];
  for (const dir of [...new Set(extensionDirs)]) {
    const files = rest.filter((f) => inExtension(f) === dir).map((f) => ({ path: f.path.slice(dir.length), file: f.file }));
    const title = await installExtension(dir ? baseName(dir.slice(0, -1)) : 'extension', files, ui);
    if (title) titles.push(title);
  }
  const copied = rest.filter((f) => inExtension(f) === undefined && !f.path.split('/').some((part) => part.startsWith('.')));
  if (copied.length) {
    await putFiles(copied.map((f) => ({ path: `plugins/${f.path}`, blob: f.file })));
    for (const f of copied) {
      if (!f.path.endsWith('.qml') || isDev(f.path)) continue;
      const m = parseQmlManifest(await f.file.text(), `plugins/${f.path}`);
      if (m) titles.push(m.title);
    }
  }
  await reloadUserPlugins();
  return titles;
}

/** The files of the plugins installed in this browser, for the new address (keptData.ts). */
export const installedFiles = async (): Promise<{ path: string; blob: Blob }[]> => (await tx<Stored[]>('readonly', (s) => s.getAll())) ?? [];

/** Adds the plugins brought from the old address: each whole (a folder, or a .qml alone), and only when there is none in
 *  its place here, nor, for an extension, one with its address (the folder's name is made when it is installed). The
 *  ones that were on there (`on`: their addresses) are turned on. Gives how many plugins; throws when the browser refuses. */
export async function addInstalled(files: { path: string; blob: Blob }[], on: string[]): Promise<number> {
  const unitOf = (path: string): string => path.split('/').slice(0, 2).join('/');
  const here = new Set((await installedFiles()).map((f) => unitOf(f.path)));
  const extensions = new Set((await reloadUserPlugins()).filter((p) => !p.legacy).map((p) => p.uri));
  const units = new Map<string, Stored[]>();
  for (const { path, blob } of files) {
    const unit = unitOf(path);
    if (!here.has(unit)) units.set(unit, [...(units.get(unit) ?? []), { path, blob }]);
  }
  for (const [unit, own] of units) {
    const manifest = own.find((f) => f.path === `${unit}/manifest.json`);
    if (!manifest || !unit.startsWith('extensions/')) continue;
    const m = parseExtensionManifest(await manifest.blob.text(), '');
    if (typeof m !== 'string' && extensions.has(m.uri)) units.delete(unit);
  }
  if (!units.size) return 0;
  await addMissing(await db(), FILES, (f) => f.path, [...units.values()].flat());
  const added = (await reloadUserPlugins()).filter((p) => units.has(unitOf(p.path ?? p.paths?.main ?? '')));
  const already = enabledPlugins();
  for (const { uri } of added) if (on.includes(uri) && !already.has(uri)) setEnabled(uri, true);
  return added.length;
}

/** ExtensionInstaller::uninstallExtension: a QML plugin's file, or an extension's folder, deleted; then the list read
 *  again (`reload`) */
export async function removeUserPlugin(plugin: Plugin, reload = true): Promise<void> {
  if (!plugin.removable) return;
  const files = await allFiles();
  if (plugin.legacy) await deletePaths([plugin.paths?.main ?? '']);
  else {
    const manifest = plugin.path ?? '';
    const dir = dirOf(manifest);
    if (dir.startsWith('extensions/')) await deletePaths(files.filter((f) => f.path.startsWith(dir)).map((f) => f.path));
  }
  if (reload) await reloadUserPlugins();
}

/** The script of a user's plugin's action, read from its file, as pluginScripts.ts gives the app's: a QML plugin's
 *  with the JavaScript files it imports (`libs`); item L10q8: `form` for one with a window. Null when its file is gone. */
export async function userScript(plugin: Plugin, action: PluginAction): Promise<{ source: string; qml: boolean; libs?: string; form?: true } | null> {
  const path = plugin.paths?.[action.code];
  if (!path) return null;
  const blob = await fileAt(path).catch(() => undefined);
  if (!blob) return null;
  const source = (await blob.text()).replace(/\r\n/g, '\n');
  if (!path.endsWith('.qml')) return { source, qml: false };
  const libs: string[] = [];
  for (const { path: relative, name } of qmlImports(source)) {
    const lib = await fileAt(resolvePath(dirOf(path), relative)).catch(() => undefined);
    if (lib) libs.push(jsLibrary(name, (await lib.text()).replace(/\r\n/g, '\n')));
  }
  return { source, qml: true, ...(libs.length ? { libs: libs.join('\n') } : {}), ...(action.type === 'form' ? { form: true as const } : {}) };
}

const pictures = new Map<string, string>();
/** Item L10q9: a file next to a user's plugin's action (an Image's source in its QML), as an address the page can
 *  show; null when it has none */
export async function userFileUrl(plugin: Plugin, action: PluginAction, relative: string): Promise<string | null> {
  const path = plugin.paths?.[action.code];
  if (!path) return null;
  const at = resolvePath(dirOf(path), relative);
  const known = pictures.get(at);
  if (known) return known;
  const blob = await fileAt(at).catch(() => undefined);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  pictures.set(at, url);
  return url;
}

/** A user's plugin's picture (its thumbnail file), as an address the page can show; null when it has none */
export async function userPicture(plugin: Plugin): Promise<string | null> {
  if (!plugin.thumb) return null;
  const known = pictures.get(plugin.thumb);
  if (known) return known;
  const blob = await fileAt(plugin.thumb).catch(() => undefined);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  pictures.set(plugin.thumb, url);
  return url;
}
