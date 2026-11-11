import { describe, expect, it } from 'vitest';
import {
  CLAIM_LOCK,
  LOCK_PREFIX,
  createAutoSaves,
  type AutoSaveRecord,
} from '../../tools/engine-probe/overlay/src/web/appjs/distr/keptautosave.js';

// Autosave in the WebAssembly version (item 2e3): the page keeps the autosave the app writes, under the id
// of its tab, and a tab holds a lock of the browser named after that id while it lives. Here a stand-in
// store with the same three calls, and stand-in locks: the names held, and requests run one at a time.

function memoryStore(initial: AutoSaveRecord[] = []) {
  const records = new Map(initial.map((r) => [r.id, r]));
  return {
    records,
    list: async () => [...records.values()],
    put: async (record: AutoSaveRecord) => {
      records.set(record.id, record);
    },
    delete: async (id: string) => {
      records.delete(id);
    },
  };
}

function browserLocks(heldByOthers: string[] = []) {
  const held = new Set(heldByOthers);
  let chain: Promise<unknown> = Promise.resolve();
  return {
    held,
    request(name: string, work: () => unknown) {
      if (name === CLAIM_LOCK) {
        const run = chain.then(work);
        chain = run.catch(() => {});
        return run;
      }
      held.add(name);
      return Promise.resolve(work());
    },
    query: async () => ({ held: [...held].map((name) => ({ name })) }),
  };
}

const record = (id: string, savedAt: number, name = 'Song'): AutoSaveRecord => ({
  id,
  path: `/mu/temp/${name}.mscz.autosave`,
  projectPath: `/mu/temp/${name}.mscz`,
  name,
  data: new Uint8Array([1, 2, 3]),
  savedAt,
});

const quiet = { warn: () => {} };

describe('the autosave kept between visits', () => {
  it('keeps the autosave under the tab, with a copy of the bytes', async () => {
    const store = memoryStore();
    const saves = createAutoSaves({ store, tabId: 'tab1', now: () => 42, log: quiet });
    const bytes = new Uint8Array([9, 8, 7]);
    const kept = saves.keep(bytes, '/files/data/new_project.mscz', '/files/data/new_project.mscz', 'Untitled score');
    bytes[0] = 0; // the app's memory is reused after the call
    await kept;
    expect([...store.records.keys()]).toEqual(['tab1']);
    expect(store.records.get('tab1')).toMatchObject({ path: '/files/data/new_project.mscz', name: 'Untitled score', savedAt: 42 });
    expect([...store.records.get('tab1')!.data]).toEqual([9, 8, 7]);
  });

  it('lets it go when the app removed it, in the order asked', async () => {
    const store = memoryStore();
    const saves = createAutoSaves({ store, tabId: 'tab1', log: quiet });
    saves.keep(new Uint8Array([1]), '/a.mscz.autosave', '/a.mscz', 'a');
    await saves.drop();
    expect(store.records.size).toBe(0);
  });

  it('holds the lock of its tab', () => {
    const locks = browserLocks();
    createAutoSaves({ store: memoryStore(), locks, tabId: 'tab1', log: quiet });
    expect(locks.held.has(LOCK_PREFIX + 'tab1')).toBe(true);
  });

  it('finds nothing to restore on a first visit', async () => {
    const saves = createAutoSaves({ store: memoryStore(), locks: browserLocks(), tabId: 'tab1', log: quiet });
    expect(await saves.claim()).toBeNull();
  });

  it('takes the autosave of a tab that is gone, and makes it its own', async () => {
    const store = memoryStore([record('gone', 5)]);
    const saves = createAutoSaves({ store, locks: browserLocks(), tabId: 'tab1', log: quiet });
    const claimed = await saves.claim();
    expect(claimed).toMatchObject({ id: 'tab1', projectPath: '/mu/temp/Song.mscz' });
    expect([...store.records.keys()]).toEqual(['tab1']);
  });

  it('leaves alone the autosave of a tab that is still open', async () => {
    const store = memoryStore([record('alive', 5)]);
    const saves = createAutoSaves({ store, locks: browserLocks([LOCK_PREFIX + 'alive']), tabId: 'tab1', log: quiet });
    expect(await saves.claim()).toBeNull();
    expect([...store.records.keys()]).toEqual(['alive']);
  });

  it('takes the last one written first, and gives two tabs opened together a different score each', async () => {
    const store = memoryStore([record('old', 1, 'Old'), record('new', 9, 'New')]);
    const locks = browserLocks();
    const a = createAutoSaves({ store, locks, tabId: 'tabA', log: quiet });
    const b = createAutoSaves({ store, locks, tabId: 'tabB', log: quiet });
    const [first, second] = await Promise.all([a.claim(), b.claim()]);
    expect(first?.name).toBe('New');
    expect(second?.name).toBe('Old');
    expect([...store.records.keys()].sort()).toEqual(['tabA', 'tabB']);
  });

  it('without the browser\'s locks, counts every other tab\'s autosave as left behind', async () => {
    const store = memoryStore([record('other', 5)]);
    const saves = createAutoSaves({ store, locks: null, tabId: 'tab1', log: quiet });
    expect((await saves.claim())?.id).toBe('tab1');
  });

  it('on No, lets go its autosave and the others left behind, not those of open tabs', async () => {
    const store = memoryStore([record('gone1', 5), record('gone2', 6), record('alive', 7)]);
    const saves = createAutoSaves({ store, locks: browserLocks([LOCK_PREFIX + 'alive']), tabId: 'tab1', log: quiet });
    await saves.claim();
    await saves.discard();
    expect([...store.records.keys()]).toEqual(['alive']);
  });

  it('goes on when the store can\'t be used', async () => {
    const broken = {
      list: async () => {
        throw new Error('no IndexedDB');
      },
      put: async () => {
        throw new Error('no IndexedDB');
      },
      delete: async () => {},
    };
    const saves = createAutoSaves({ store: broken, tabId: 'tab1', log: quiet });
    expect(await saves.claim()).toBeNull();
    await saves.keep(new Uint8Array([1]), '/a.autosave', '/a', 'a');
    await saves.drop();
  });
});
