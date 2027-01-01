// The recent scores, kept in this browser (IndexedDB) with the file itself, so a click opens one again without
// asking for it. Nothing leaves the device. If the browser refuses storage (a private window, for example),
// the list is just empty.
import type { CloudPlace } from './cloudShared';
import { addMissing } from './idbAdd';

export interface Recent {
  /** The file's name, size and last change: the same file opened again is the same entry. */
  id: string;
  name: string;
  /** When the file was last changed (from the file), and when it was last opened here. */
  modified: number;
  opened: number;
  pages?: number;
  file: Blob;
  /** For a score in an uncompressed folder (item L6e): the other files of its folder that MuseScore reads (paths in
   *  the folder), and the folder itself, where Save writes back, when the browser gave one. */
  folder?: { path: string; file: Blob }[];
  dir?: FileSystemDirectoryHandle;
  /** The file on the device, when the browser gave one (its open or save dialog, item L6k): File > Save of the score
   *  opened again from the list writes there. `modified` is then that file's last change, as the page left it. */
  handle?: FileSystemFileHandle;
  /** A small picture of the first page. */
  thumb?: Blob;
  /** Item L84c: the score lives in Google Drive or OneDrive: the service's id of its file, its name and its version there.
   *  `file` is that version, as this page saved or opened it. */
  cloud?: CloudPlace;
}

/** MuseScore's list has no limit, but it keeps only paths; here each entry keeps the whole file, so the list
 *  keeps the last 10 (docs/LEVE.md, decisions of L3b). */
export const MAX_RECENT = 10;
const DB = 'notavia-leve';
const STORE = 'recent';

let dbPromise: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return db().then(
    (d) =>
      new Promise<T | undefined>((resolve, reject) => {
        const tx = d.transaction(STORE, mode);
        const request = work(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(request ? request.result : undefined);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

/** The name Home shows for an entry, as the desktop's start screen (RecentScoresModel::makeItem, item L5l17): the file's
 *  name with its suffix, but for a .mscz of any version (io::suffix, in lower case), shown without it. Unlike the tab
 *  (NotationProject::displayName, item L5l15), a .mscz from before MuseScore 4 loses its suffix here too. The search
 *  looks in this name, as the desktop's filter on the same role. */
export function recentNameOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot >= 0 && name.slice(dot + 1).toLowerCase() === 'mscz' ? name.slice(0, dot) : name;
}

export const recentId = (file: File): string => `${file.name}\u0000${file.size}\u0000${file.lastModified}`;

/** The recent scores, the last opened first. */
export async function listRecent(): Promise<Recent[]> {
  try {
    return await readRecents();
  } catch {
    return [];
  }
}

/** The same, but it throws when the browser cannot read them: an empty list then really is one (keptData.ts). */
export async function readRecents(): Promise<Recent[]> {
  const all = (await run<Recent[]>('readonly', (s) => s.getAll())) ?? [];
  return all.sort((a, b) => b.opened - a.opened);
}

export async function getRecent(id: string): Promise<Recent | undefined> {
  try {
    return await run<Recent>('readonly', (s) => s.get(id));
  } catch {
    return undefined;
  }
}

/** Puts a score at the top of the list (or changes its entry), and drops the oldest past MAX_RECENT. `entryOf` gives the
 *  entry from the one that is there, or undefined to leave the list as it is. A list that the scores of the old address
 *  made longer (addRecents) keeps its length: only the one the new entry takes the place of goes.
 *  All in one transaction, from reading the entry to writing it: so a picture that is ready while the score is being
 *  saved does not bring back the file from before, and scores another window adds meanwhile are not taken for the ones
 *  past the end. */
export async function putRecent(id: string, entryOf: (old: Recent | undefined) => Recent | undefined): Promise<void> {
  try {
    await run('readwrite', (s) => {
      const there = s.get(id) as IDBRequest<Recent | undefined>;
      there.onsuccess = () => {
        const entry = entryOf(there.result);
        if (!entry) return;
        const count = s.count();
        s.put(entry);
        const all = s.getAll() as IDBRequest<Recent[]>;
        all.onsuccess = () => {
          const most = Math.max(MAX_RECENT, count.result);
          for (const old of all.result.sort((a, b) => b.opened - a.opened).slice(most)) s.delete(old.id);
        };
      };
    });
  } catch (error) {
    console.warn('the recent list could not be saved:', error);
  }
}

/** Adds the scores brought from the old address (keptData.ts) whose id the list has not got; none that is here is dropped
 *  for them. Gives how many; throws when the browser refuses. */
export async function addRecents(entries: Recent[]): Promise<number> {
  return addMissing(await db(), STORE, (entry) => entry.id, entries);
}

/** Changes some fields of an entry, if it is still there. */
export async function updateRecent(id: string, change: Partial<Recent>): Promise<void> {
  await putRecent(id, (entry) => entry && { ...entry, ...change });
}

export async function clearRecent(): Promise<void> {
  try {
    await run('readwrite', (s) => {
      s.clear();
    });
  } catch {
    // Nothing stored, nothing to clear.
  }
}
