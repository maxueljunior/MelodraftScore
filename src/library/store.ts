/** Recently opened scores, kept in this browser only. */

export interface StoredScore {
  name: string;
  bytes: Uint8Array;
  lastOpened: number;
}

const DB_NAME = 'score-library';
const STORE = 'scores';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'name' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open the score library.'));
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = run(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error ?? new Error('The score library could not be updated.'));
      transaction.onabort = () => reject(transaction.error ?? new Error('The score library could not be updated.'));
    });
  } finally {
    db.close();
  }
}

export async function listScores(): Promise<StoredScore[]> {
  const scores = await withStore<StoredScore[]>('readonly', (store) => store.getAll());
  return scores.sort((a, b) => b.lastOpened - a.lastOpened);
}

export async function saveScore(score: StoredScore): Promise<void> {
  await withStore('readwrite', (store) => store.put(score));
}

export async function removeScore(name: string): Promise<void> {
  await withStore('readwrite', (store) => store.delete(name));
}
