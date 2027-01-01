// Auto save (item L10r3 of docs/LEVE.md): the copy of a score with changes that the page keeps in this browser
// (IndexedDB), as the desktop's ProjectAutoSaver keeps "<file>.autosave" beside the file. One copy per score, the
// last one; it is removed when the score is saved or closed (ProjectAutoSaver::update), and offered back at the next
// visit, as the desktop offers the session of a run that quit unexpectedly (StartupScenario::restoreLastSession).
// Nothing leaves the device. If the browser refuses storage (a private window), nothing is kept and nothing is offered.
//
// Item L79: the browser's tabs share the copies, so each copy has in its id the tab that keeps it (a page loaded: a tab
// loaded again, or duplicated, is another one). A tab holds a Web Lock with its name for as long as it lives, frozen in the
// background too; the browser lets go of it when the tab closes, breaks or is discarded. So a tab only writes and removes
// its own copies, and is only offered those of tabs that are gone.

import type { CloudPlace } from './cloudShared';
import { addMissing } from './idbAdd';

export interface Autosave {
  /** The score's id (main.ts's OpenScore.id) and the tab that keeps the copy (idIn). Before item L79, the score's id alone;
   *  one brought from the old address (keptData.ts) is of a tab that is not here. */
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
  /** Item L84c: or where it lives in Google Drive or OneDrive, with the version it was changed from */
  cloud?: CloudPlace;
}

const DB = 'notavia-leve-autosave';
const STORE = 'copies';
/** Set while any copy is kept, so a visit with none does not even download this file (main.ts reads it). */
export const AUTOSAVE_FLAG = 'leve.autosave';

/** This tab, until it is closed or loaded again. */
const TAB = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
const BETWEEN = '\u0001tab\u0001';
const LOCK = 'melodraft-tab-';
const idIn = (score: string, tab = TAB): string => `${score}${BETWEEN}${tab}`;
/** The score a copy is of. */
export const scoreOf = ({ id }: Pick<Autosave, 'id'>): string => (id.includes(BETWEEN) ? id.slice(0, id.lastIndexOf(BETWEEN)) : id);
/** The tab that keeps it; '' when it does not say (a version before item L79). */
const tabOf = ({ id }: Pick<Autosave, 'id'>): string => (id.includes(BETWEEN) ? id.slice(id.lastIndexOf(BETWEEN) + BETWEEN.length) : '');

let held: Promise<void> | null = null;
/** Says to the other tabs that this one is here, before its first copy. Without Web Locks nobody can tell: see `gone`. */
function beHere(): Promise<void> {
  held ??= new Promise((resolve) => {
    const hold = () =>
      navigator.locks.request(LOCK + TAB, { ifAvailable: true }, () => {
        resolve();
        return new Promise<void>(() => {});
      });
    try {
      hold().catch(() => resolve());
      // (a page that comes back with the browser's Back may have lost it)
      addEventListener('pageshow', (event) => {
        if ((event as PageTransitionEvent).persisted) hold().catch(() => {});
      });
    } catch {
      resolve();
    }
  });
  return held;
}
/** Whether the tab of a copy is gone for sure; null when this browser cannot tell. */
async function gone(): Promise<((copy: Autosave) => boolean) | null> {
  try {
    const { held: now = [], pending = [] } = await navigator.locks.query();
    const here = new Set([...now, ...pending].map(({ name }) => name));
    return (copy) => tabOf(copy) !== TAB && !here.has(LOCK + tabOf(copy));
  } catch {
    return null;
  }
}

/** The browser gives this site no storage at all (a private window of some, or storage blocked by the person). */
class Refused extends Error {}

let dbPromise: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB, 1);
    } catch (error) {
      reject(new Refused(String(error)));
      return;
    }
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => {
      // (closed by the browser: the next turn opens it again)
      request.result.onclose = () => (dbPromise = null);
      resolve(request.result);
    };
    request.onerror = () => reject(['SecurityError', 'InvalidStateError'].includes(request.error?.name ?? '') ? new Refused(String(request.error)) : request.error);
  }).catch((error: unknown) => {
    // (asked for again the next time: there may be room by then)
    dbPromise = null;
    throw error;
  });
  return dbPromise;
}
async function begin(mode: IDBTransactionMode): Promise<IDBTransaction> {
  try {
    return (await db()).transaction(STORE, mode);
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'InvalidStateError')) throw error;
    // (the connection was lost in the background)
    dbPromise = null;
    return (await db()).transaction(STORE, mode);
  }
}

/** The operations in the order they were asked: a copy written and one removed right after never swap places. */
let line: Promise<unknown> = Promise.resolve();
function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const turn = line.then(async () => {
    const tx = await begin(mode);
    return new Promise<T | undefined>((resolve, reject) => {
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
const none = async (): Promise<boolean> => !(await run<number>('readonly', (s) => s.count()));
/** The flag goes with the last copy of any tab. Counted again after: another tab may have kept one meanwhile. */
async function unflag(): Promise<void> {
  if (!(await none())) return;
  flag(false);
  if (!(await none())) flag(true);
}

/** Keeps the copy of a score (`id`, the score's). 'failed': the browser did not write it (no room...), and the one before, if
 *  any, is as it was; 'refused': it gives this site no storage. */
export async function putAutosave(entry: Autosave): Promise<'kept' | 'failed' | 'refused'> {
  try {
    await beHere();
    await run('readwrite', (s) => s.put({ ...entry, id: idIn(entry.id) }));
    flag(true);
    return 'kept';
  } catch (error) {
    console.warn('the copy was not kept:', error);
    return error instanceof Refused ? 'refused' : 'failed';
  }
}

/** The copies kept, the oldest first. */
export async function listAutosaves(): Promise<Autosave[]> {
  try {
    return await readAutosaves();
  } catch {
    return [];
  }
}

/** The same, but it throws when the browser cannot read them: none then really is none. */
export async function readAutosaves(): Promise<Autosave[]> {
  const all = (await run<Autosave[]>('readonly', (s) => s.getAll())) ?? [];
  return all.sort((a, b) => a.saved - b.saved);
}

/** The copies to offer: those of tabs that are gone, and where the browser cannot tell, all but this tab's. Throws as
 *  readAutosaves does. */
export async function leftAutosaves(): Promise<Autosave[]> {
  const all = await readAutosaves();
  if (!all.length) await unflag();
  const left = await gone();
  return all.filter((copy) => (left ? left(copy) : tabOf(copy) !== TAB));
}

/** The person does not want these copies back: they go, and no other. One that another tab took meanwhile stays, and so does
 *  one whose tab may be open, where the browser cannot tell. */
export async function refuseAutosaves(copies: Autosave[]): Promise<void> {
  try {
    const left = (await gone()) ?? ((copy: Autosave) => !tabOf(copy));
    await run('readwrite', (s) => {
      for (const copy of copies.filter(left)) {
        const now = s.get(copy.id) as IDBRequest<Autosave | undefined>;
        now.onsuccess = () => {
          if (now.result?.saved === copy.saved) s.delete(copy.id);
        };
      }
    });
    await unflag();
  } catch {
    // (they stay for the next visit)
  }
}

/** A copy offered becomes this tab's, as the score `score`, before it opens. False when it is no longer there: another tab
 *  took it, or it was refused there. */
export async function takeAutosave(copy: Autosave, score: string): Promise<boolean> {
  let there = true;
  try {
    await beHere();
    await run('readwrite', (s) => {
      const now = s.get(copy.id) as IDBRequest<Autosave | undefined>;
      now.onsuccess = () => {
        there = now.result?.saved === copy.saved;
        if (!there) return;
        s.delete(copy.id);
        s.put({ ...now.result!, id: idIn(score) });
      };
    });
  } catch {
    // (not taken, but as it was: it opens, and is offered again at the next visit)
  }
  return there;
}

/** Adds the copies brought from the old address (keptData.ts) whose id is not here. Gives how many were added; throws when
 *  the browser refuses. */
export async function addAutosaves(entries: Autosave[]): Promise<number> {
  const added = await addMissing(await db(), STORE, (entry) => entry.id, entries);
  if (added) flag(true);
  return added;
}

/** Removes the copy this tab keeps of a score (its id). */
export async function deleteAutosave(score: string): Promise<void> {
  try {
    await run('readwrite', (s) => s.delete(idIn(score)));
    await unflag();
  } catch {
    // (nothing was kept)
  }
}

/** The bytes the copies take in this browser, for the registry's measure. */
export async function autosaveBytes(): Promise<number> {
  return (await listAutosaves()).reduce((sum, entry) => sum + entry.bytes.byteLength, 0);
}
