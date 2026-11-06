import { describe, expect, it } from 'vitest';
import {
  KEPT_DIR,
  baseName,
  createKeptScores,
  keptScorePath,
  readKeptFile,
  recentPathsFromJson,
} from '../../tools/engine-probe/overlay/src/web/appjs/distr/keptscores.js';

// File > Open recent in the WebAssembly version (item 2b): the page keeps a handle for each file it
// opened or saved with one, under the path the app lists the file by. Here a stand-in store with the
// same three calls, and stand-in handles: two handles are the same file when they share an id, as
// FileSystemHandle.isSameEntry says in the browser.

type Handle = {
  id: string;
  isSameEntry: (other: Handle) => Promise<boolean>;
  queryPermission?: () => Promise<string>;
  requestPermission?: () => Promise<string>;
  getFile: () => Promise<{ name: string }>;
};

function handle(id: string, opts: { permission?: string; afterAsk?: string; missing?: boolean; askThrows?: boolean } = {}): Handle {
  return {
    id,
    isSameEntry: async (other) => other.id === id,
    queryPermission: async () => opts.permission ?? 'granted',
    requestPermission: async () => {
      if (opts.askThrows) throw new DOMException('no gesture', 'SecurityError');
      return opts.afterAsk ?? 'granted';
    },
    getFile: async () => {
      if (opts.missing) throw new DOMException('gone', 'NotFoundError');
      return { name: id };
    },
  };
}

function memoryStore(initial: { path: string; handle: Handle }[] = []) {
  const entries = new Map(initial.map((e) => [e.path, e.handle]));
  return {
    entries,
    list: async () => [...entries].map(([path, h]) => ({ path, handle: h })),
    put: async (path: string, h: Handle) => {
      entries.set(path, h);
    },
    delete: async (path: string) => {
      entries.delete(path);
    },
  };
}

const quiet = { warn: () => {} };

describe('files kept for Open recent', () => {
  it('gives a file with a handle a path of its own, with its name last', async () => {
    const kept = createKeptScores({ store: memoryStore(), newId: () => 'a1', log: quiet });
    await kept.ready;
    const path = await kept.pathFor(handle('x'), 'Song.mscz');
    expect(path).toBe(`${KEPT_DIR}/a1/Song.mscz`);
    expect(baseName(path)).toBe('Song.mscz');
  });

  it('gives the same file the same path again, so that it stays one entry, and another file of that name another one', async () => {
    let n = 0;
    const store = memoryStore();
    const kept = createKeptScores({ store, newId: () => `id${++n}`, log: quiet });
    await kept.ready;
    const first = await kept.pathFor(handle('x'), 'Song.mscz');
    await kept.remember(first, handle('x'));
    expect(await kept.pathFor(handle('x'), 'Song.mscz')).toBe(first);
    const other = await kept.pathFor(handle('y'), 'Song.mscz');
    expect(other).not.toBe(first);
    expect(kept.has(first)).toBe(true);
    expect(store.entries.has(first)).toBe(true);
  });

  it('keeps the handles between visits, and lets go of the ones the app no longer lists', async () => {
    const a = keptScorePath('a', 'A.mscz');
    const b = keptScorePath('b', 'B.mscz');
    const store = memoryStore([{ path: a, handle: handle('a') }, { path: b, handle: handle('b') }]);
    const kept = createKeptScores({ store, recentPaths: recentPathsFromJson(JSON.stringify([a])), log: quiet });
    expect(await kept.ready).toEqual([a]);
    expect(kept.has(a)).toBe(true);
    expect(kept.has(b)).toBe(false);
    expect(store.entries.has(b)).toBe(false);
  });

  it('keeps every handle when there is no list from an earlier visit', async () => {
    const a = keptScorePath('a', 'A.mscz');
    const kept = createKeptScores({ store: memoryStore([{ path: a, handle: handle('a') }]), recentPaths: null, log: quiet });
    expect(await kept.ready).toEqual([a]);
  });

  it('returns the older path of a file saved again under another path, for the page to take out of the list', async () => {
    const opened = keptScorePath('a', 'Song.mscz');
    const savedAs = '/interactive/save/xyz/Song.mscz';
    const store = memoryStore();
    const kept = createKeptScores({ store, log: quiet });
    await kept.ready;
    expect(await kept.remember(opened, handle('x'))).toEqual([]);
    expect(await kept.remember(savedAs, handle('x'))).toEqual([opened]);
    expect(kept.has(opened)).toBe(false);
    expect([...store.entries.keys()]).toEqual([savedAs]);
  });

  it('reads the list the app writes: paths, or objects with a path for cloud scores', () => {
    expect(recentPathsFromJson('["/a/x.mscz",{"path":"/b/y.mscz","displayName":"Y"}]')).toEqual(['/a/x.mscz', '/b/y.mscz']);
    expect(recentPathsFromJson('')).toBeNull();
    expect(recentPathsFromJson('not json')).toBeNull();
    expect(recentPathsFromJson(null)).toBeNull();
  });

  it('still works for the visit when the browser blocks IndexedDB', async () => {
    const store = {
      list: async () => { throw new Error('blocked'); },
      put: async () => { throw new Error('blocked'); },
      delete: async () => { throw new Error('blocked'); },
    };
    const kept = createKeptScores({ store, log: quiet });
    expect(await kept.ready).toEqual([]);
    const path = keptScorePath('a', 'A.mscz');
    await kept.remember(path, handle('a'));
    expect(kept.has(path)).toBe(true);
  });
});

describe('reading a kept file again', () => {
  it('reads it when the browser already allows it', async () => {
    expect(await readKeptFile(handle('x'), { ask: false })).toEqual({ file: { name: 'x' } });
  });

  it('asks during a click, and reads it once the user allows it', async () => {
    expect(await readKeptFile(handle('x', { permission: 'prompt', afterAsk: 'granted' }), { ask: true })).toEqual({ file: { name: 'x' } });
  });

  it('needs a click when the browser would ask and there was none', async () => {
    expect(await readKeptFile(handle('x', { permission: 'prompt' }), { ask: false })).toEqual({ error: 'needs-click' });
    expect(await readKeptFile(handle('x', { permission: 'prompt', askThrows: true }), { ask: true })).toEqual({ error: 'needs-click' });
  });

  it('tells a refusal from a file that is gone', async () => {
    expect(await readKeptFile(handle('x', { permission: 'prompt', afterAsk: 'denied' }), { ask: true })).toEqual({ error: 'denied' });
    expect(await readKeptFile(handle('x', { missing: true }), { ask: false })).toEqual({ error: 'missing' });
  });
});
