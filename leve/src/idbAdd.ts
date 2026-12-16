/** Puts in a store the entries whose key it has not got, all in one transaction: either all of them are kept or, when
 *  the browser refuses (no room), none. What is there is never written over. Gives how many were added. */
export function addMissing<T>(db: IDBDatabase, store: string, keyOf: (entry: T) => IDBValidKey, entries: T[]): Promise<number> {
  return new Promise((resolve, reject) => {
    let added = 0;
    const tx = db.transaction(store, 'readwrite');
    const s = tx.objectStore(store);
    for (const entry of entries) {
      const there = s.getKey(keyOf(entry));
      there.onsuccess = () => {
        if (there.result !== undefined) return;
        s.add(entry);
        added += 1;
      };
    }
    tx.oncomplete = () => resolve(added);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
