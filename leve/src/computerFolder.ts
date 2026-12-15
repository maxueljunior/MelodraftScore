// Item L10r: Preferences > Folders > Plugins, a folder of the user's computer. The desktop reads the plugins from its
// Plugins folder; a page has no folder of its own, so the browser's folder picker gives it one (read only), and, as the
// prototype does (item 2e5b1 of docs/PARIDADE.md), the page keeps the folder and reads it again at each visit and at
// "Reload plugins". The folder's name is the setting (leve.pluginsFolder, which "Reset preferences" removes); the folder
// itself (a handle) is kept in IndexedDB. The browser may ask again to read it in a later visit (Chrome offers
// "Allow on every visit"): the page asks when a plugin of the folder runs, which is a click.
import { PLUGINS_FOLDER_STORE } from './plugins';

interface DirectoryPicker {
  showDirectoryPicker?(options: { id?: string; mode?: 'read' | 'readwrite' }): Promise<FileSystemDirectoryHandle>;
}
type Permitted = FileSystemDirectoryHandle & {
  queryPermission?(options: { mode: 'read' }): Promise<PermissionState>;
  requestPermission?(options: { mode: 'read' }): Promise<PermissionState>;
  entries(): AsyncIterable<[string, FileSystemHandle]>;
};

/** Whether this browser can give the page a folder (Chrome and Edge; not Firefox, Safari or a phone) */
export const canChooseFolder = (): boolean => typeof (window as unknown as DirectoryPicker).showDirectoryPicker === 'function';

const DB = 'notavia-leve-folders';
const HANDLES = 'handles';
const KEY = 'plugins';
let dbPromise: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(HANDLES);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}
async function keptHandle(): Promise<Permitted | undefined> {
  try {
    const d = await db();
    return await new Promise((resolve, reject) => {
      const request = d.transaction(HANDLES, 'readonly').objectStore(HANDLES).get(KEY);
      request.onsuccess = () => resolve(request.result as Permitted | undefined);
      request.onerror = () => reject(request.error);
    });
  } catch {
    return undefined;
  }
}

/** The folder's name as kept ("" for none) */
export function pluginsFolderName(): string {
  try {
    return localStorage.getItem(PLUGINS_FOLDER_STORE) ?? '';
  } catch {
    return '';
  }
}

/** Asks for a folder, in the browser's own window; null when the user cancels. The picker is the permission to read it. */
export async function chooseFolder(): Promise<FileSystemDirectoryHandle | null> {
  try {
    return await (window as unknown as DirectoryPicker).showDirectoryPicker!({ id: 'notavia-plugins', mode: 'read' });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null;
    console.warn('the folder picker was refused:', error);
    return null;
  }
}

/** Keeps the folder chosen (the setting is its name), or none (null: the setting emptied, as Clear does) */
export async function keepFolder(handle: FileSystemDirectoryHandle | null): Promise<boolean> {
  try {
    const d = await db();
    await new Promise<void>((resolve, reject) => {
      const t = d.transaction(HANDLES, 'readwrite');
      if (handle) t.objectStore(HANDLES).put(handle, KEY);
      else t.objectStore(HANDLES).delete(KEY);
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
    if (handle) localStorage.setItem(PLUGINS_FOLDER_STORE, handle.name);
    else localStorage.removeItem(PLUGINS_FOLDER_STORE);
    return true;
  } catch {
    return false;
  }
}

/** Whether a folder is kept (Reset preferences removed the setting, not the handle) */
export async function hasKeptFolder(): Promise<boolean> {
  return !!(await keptHandle());
}

/** A file of the folder, by its path from the plugins' folder as the app names it: "plugins/<folder>/<path in it>" */
export interface FolderFile {
  path: string;
  blob: File;
}

/** What is not read: a folder that holds neither a plugin's files nor its pictures, and a runaway tree */
const SKIPPED = /^(\.|node_modules$)/;
const MAX_FILES = 4000;
const MAX_DEPTH = 8;

async function walk(dir: Permitted, prefix: string, depth: number, out: FolderFile[]): Promise<void> {
  for await (const [name, entry] of dir.entries()) {
    if (out.length >= MAX_FILES || SKIPPED.test(name)) continue;
    if (entry.kind === 'file') {
      try {
        out.push({ path: prefix + name, blob: await (entry as FileSystemFileHandle).getFile() });
      } catch {
        // (a file that vanished or cannot be read)
      }
    } else if (depth < MAX_DEPTH) await walk(entry as Permitted, `${prefix}${name}/`, depth + 1, out);
  }
}

/** The folder's files, or null when there is none or the browser has not let the page read it (`ask`: it may ask the
 *  user, which a click allows; else only a permission already given is used). */
export async function readFolder(ask: boolean): Promise<FolderFile[] | null> {
  if (!pluginsFolderName()) return null;
  const handle = await keptHandle();
  if (!handle) return null;
  try {
    let state = (await handle.queryPermission?.({ mode: 'read' })) ?? 'granted';
    if (state !== 'granted' && ask) state = (await handle.requestPermission?.({ mode: 'read' })) ?? 'denied';
    if (state !== 'granted') return null;
    const out: FolderFile[] = [];
    await walk(handle, `plugins/${handle.name}/`, 0, out);
    return out;
  } catch {
    return null;
  }
}
