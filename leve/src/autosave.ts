// Auto save (item L10r3 of docs/LEVE.md): the copy of a score with changes that the page keeps in this browser
// (IndexedDB), as the desktop's ProjectAutoSaver keeps "<file>.autosave" beside the file. One copy per score, the
// last one; it is removed when the score is saved or closed (ProjectAutoSaver::update), and offered back at the next
// visit, as the desktop offers the session of a run that quit unexpectedly (StartupScenario::restoreLastSession).
// Nothing leaves the device. If the browser refuses storage (a private window), nothing is kept and nothing is offered.

export interface Autosave {
  /** The score's id (main.ts's OpenScore.id): the same file opened again is the same entry. */
  id: string;
  /** The score's file name, with .mscz */
  name: string;
  /** When the copy was written. */
  saved: number;
  /** The .mscz. */
  bytes: ArrayBuffer;
  /** The .mscz on the device the score was opened from or saved in (item L10r7), as it stood: the restored score saves
   *  there again. A handle is kept in IndexedDB as it is (structured clone); the browser asks again for leave to write. */
  place?: { handle: FileSystemFileHandle; size: number; modified: number };
}

const DB = 'notavia-leve-autosave';
const STORE = 'copies';
/** Set while any copy is kept, so a visit with none does not even download this file (main.ts reads it). */
export const AUTOSAVE_FLAG = 'leve.autosave';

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

/** The operations in the order they were asked: a copy written and one removed right after never swap places. */
let line: Promise<unknown> = Promise.resolve();
function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const turn = line.then(async () => {
    const d = await db();
    return new Promise<T | undefined>((resolve, reject) => {
      const tx = d.transaction(STORE, mode);
      const request = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request ? request.result : undefined);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  });
  line = turn.catch(() => {});
  return turn;
}

function flag(on: boolean): void {
  try {
    if (on) localStorage.setItem(AUTOSAVE_FLAG, '1');
    else localStorage.removeItem(AUTOSAVE_FLAG);
  } catch {
    // (no storage for this site: the flag is only a shortcut)
  }
}

/** Keeps the copy of a score; false when the browser would not (no room, or storage turned off). */
export async function putAutosave(entry: Autosave): Promise<boolean> {
  try {
    await run('readwrite', (s) => s.put(entry));
    flag(true);
    return true;
  } catch {
    return false;
  }
}

/** The copies kept, the oldest first. */
export async function listAutosaves(): Promise<Autosave[]> {
  try {
    const all = (await run<Autosave[]>('readonly', (s) => s.getAll())) ?? [];
    return all.sort((a, b) => a.saved - b.saved);
  } catch {
    return [];
  }
}

/** Removes the copy of a score, or every copy when `id` is left out. */
export async function deleteAutosave(id?: string): Promise<void> {
  try {
    await run('readwrite', (s) => (id === undefined ? s.clear() : s.delete(id)));
    if (id === undefined || !(await run<number>('readonly', (s) => s.count()))) flag(false);
  } catch {
    // (nothing was kept)
  }
}

/** The bytes the copies take in this browser, for the registry's measure. */
export async function autosaveBytes(): Promise<number> {
  return (await listAutosaves()).reduce((sum, entry) => sum + entry.bytes.byteLength, 0);
}
