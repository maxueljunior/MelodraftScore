// Item L79 of docs/LEVE.md: the copies of auto save (leve/src/autosave.ts) with more than one tab of the browser open. A tab
// only offers, and only removes, the copies of tabs that are gone; and a copy the browser did not write is told apart from a
// browser that gives this site no storage. Each tab here is the module loaded again, over the same storage and locks.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Autosave } from '../../leve/src/autosave';

type Module = typeof import('../../leve/src/autosave');
interface Tab extends Module {
  close(): void;
}

const FLAG = 'leve.autosave';
let rows: Map<string, Autosave>;
let flags: Map<string, string>;
let locks: Map<string, object>;
/** What the browser does now: no room to write, or no storage for this site */
let trouble: 'room' | 'refused' | 'lost' | null;
let canTell: boolean;

/** As much of IndexedDB as the copies use. A transaction is whole or nothing. */
function memoryDatabase() {
  let last: Promise<void> = Promise.resolve();
  const transaction = (_store: string, mode: string) => {
    if (trouble === 'lost') {
      trouble = null;
      throw new DOMException('The connection was lost', 'InvalidStateError');
    }
    const tx: { oncomplete?: () => void; onabort?: () => void; error?: unknown; objectStore: () => unknown } = { objectStore: () => store };
    const waiting: (() => void)[] = [];
    const ask = (answer: () => unknown) => {
      const request: { result?: unknown; onsuccess?: () => void } = {};
      waiting.push(() => {
        request.result = answer();
        request.onsuccess?.();
      });
      return request;
    };
    let draft = new Map<string, Autosave>();
    const store = {
      get: (id: string) => ask(() => draft.get(id)),
      getKey: (id: string) => ask(() => (draft.has(id) ? id : undefined)),
      getAll: () => ask(() => [...draft.values()]),
      count: () => ask(() => draft.size),
      put: (entry: Autosave) => ask(() => void draft.set(entry.id, entry)),
      add: (entry: Autosave) => ask(() => void draft.set(entry.id, entry)),
      delete: (id: string) => ask(() => void draft.delete(id)),
    };
    last = last.then(async () => {
      await Promise.resolve();
      draft = new Map(rows);
      for (let next = waiting.shift(); next; next = waiting.shift()) {
        next();
        await Promise.resolve();
      }
      if (mode === 'readwrite' && trouble === 'room') {
        tx.error = new DOMException('No room', 'QuotaExceededError');
        tx.onabort?.();
        return;
      }
      if (mode === 'readwrite') rows = draft;
      tx.oncomplete?.();
    });
    return tx;
  };
  return {
    open: () => {
      if (trouble === 'refused') throw new DOMException('Storage is blocked', 'SecurityError');
      const request: { result?: unknown; onsuccess?: () => void } = { result: { transaction } };
      queueMicrotask(() => request.onsuccess?.());
      return request;
    },
  };
}

beforeEach(() => {
  rows = new Map();
  flags = new Map();
  locks = new Map();
  trouble = null;
  canTell = true;
  vi.stubGlobal('indexedDB', memoryDatabase());
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('localStorage', { getItem: (k: string) => flags.get(k) ?? null, setItem: (k: string, v: string) => void flags.set(k, v), removeItem: (k: string) => void flags.delete(k) });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  return () => vi.unstubAllGlobals();
});

/** Another tab of the browser. */
async function tab(): Promise<Tab> {
  vi.resetModules();
  const mine: string[] = [];
  const manager = {
    request: async (name: string, _options: object, work: (lock: object) => Promise<void>) => {
      locks.set(name, {});
      mine.push(name);
      await work({});
    },
    query: async () => ({ held: [...locks.keys()].map((name) => ({ name })), pending: [] }),
  };
  const module = await import('../../leve/src/autosave');
  // (the browser's own locks, as this tab sees them; taken at its first use)
  const as = <A extends unknown[], R>(work: (...args: A) => Promise<R>) => (...args: A) => {
    vi.stubGlobal('navigator', canTell ? { locks: manager } : {});
    return work(...args);
  };
  return {
    ...module,
    putAutosave: as(module.putAutosave),
    leftAutosaves: as(module.leftAutosaves),
    refuseAutosaves: as(module.refuseAutosaves),
    takeAutosave: as(module.takeAutosave),
    deleteAutosave: as(module.deleteAutosave),
    close: () => mine.splice(0).forEach((name) => locks.delete(name)),
  };
}
const copy = (id: string, saved = 1, text = id): Autosave => ({ id, name: `${id}.mscz`, saved, bytes: new TextEncoder().encode(text).buffer as ArrayBuffer });
const names = (copies: Autosave[]) => copies.map(({ name }) => name);
const textOf = ({ bytes }: Autosave) => new TextDecoder().decode(bytes);

describe('the copies of auto save, in two tabs', () => {
  it('the copy of a tab that is open is not offered in another, nor removed by its No', async () => {
    const a = await tab();
    const b = await tab();
    const gone = await tab();
    await gone.putAutosave(copy('old'));
    gone.close();
    expect(await a.putAutosave(copy('mine', 2))).toBe('kept');
    const offered = await b.leftAutosaves();
    expect(names(offered)).toEqual(['old.mscz']);
    await b.refuseAutosaves(offered);
    expect(names([...rows.values()])).toEqual(['mine.mscz']);
    expect(flags.get(FLAG)).toBe('1');
    // The tab itself is not asked about its own
    expect(await a.leftAutosaves()).toEqual([]);
    // It closes without saving: now it is offered, and No removes it
    a.close();
    const later = await b.leftAutosaves();
    expect(names(later)).toEqual(['mine.mscz']);
    await b.refuseAutosaves(later);
    expect(rows.size).toBe(0);
    expect(flags.has(FLAG)).toBe(false);
  });

  it('No removes only what was asked about, as it was then', async () => {
    const [a, b, c] = [await tab(), await tab(), await tab()];
    await a.putAutosave(copy('one'));
    a.close();
    const offered = await b.leftAutosaves();
    const other = await tab();
    await other.putAutosave(copy('two'));
    other.close();
    // (two tabs asking about the same copy: Yes in one, then No in the other)
    const same = await c.leftAutosaves();
    expect(await c.takeAutosave(same.find(({ name }) => name === 'one.mscz')!, 'one')).toBe(true);
    await b.refuseAutosaves(offered);
    expect(names([...rows.values()]).sort()).toEqual(['one.mscz', 'two.mscz']);
    // And Yes in both opens it once
    expect(await b.takeAutosave(offered[0], 'one')).toBe(false);
    await c.deleteAutosave('one');
    expect(names([...rows.values()])).toEqual(['two.mscz']);
  });

  it('the same file open in two tabs has a copy in each', async () => {
    const [a, b] = [await tab(), await tab()];
    await a.putAutosave(copy('song', 1, 'from a'));
    await b.putAutosave(copy('song', 2, 'from b'));
    await b.putAutosave(copy('song', 3, 'from b again'));
    expect([...rows.values()].map(textOf).sort()).toEqual(['from a', 'from b again']);
    await b.deleteAutosave('song');
    expect([...rows.values()].map(textOf)).toEqual(['from a']);
    a.close();
    expect((await b.leftAutosaves()).map(b.scoreOf)).toEqual(['song']);
  });

  it('a copy of a version before, with no tab, is offered and can be refused', async () => {
    rows.set('song', copy('song'));
    flags.set(FLAG, '1');
    const a = await tab();
    const offered = await a.leftAutosaves();
    expect(offered.map(a.scoreOf)).toEqual(['song']);
    await a.refuseAutosaves(offered);
    expect(rows.size).toBe(0);
  });

  it('where the browser cannot tell which tabs are open, all are offered and none of another tab is removed', async () => {
    canTell = false;
    const [a, b] = [await tab(), await tab()];
    await a.putAutosave(copy('song'));
    rows.set('before', copy('before', 0));
    const offered = await b.leftAutosaves();
    expect(names(offered)).toEqual(['before.mscz', 'song.mscz']);
    await b.refuseAutosaves(offered);
    expect(names([...rows.values()])).toEqual(['song.mscz']);
  });

  it('a mark with no copy behind it goes', async () => {
    flags.set(FLAG, '1');
    expect(await (await tab()).leftAutosaves()).toEqual([]);
    expect(flags.has(FLAG)).toBe(false);
  });
});

describe('a copy the browser does not write', () => {
  it('no room: it says so, the one before is as it was, and the next one is kept when there is room', async () => {
    const a = await tab();
    await a.putAutosave(copy('song', 1, 'first'));
    trouble = 'room';
    expect(await a.putAutosave(copy('song', 2, 'second'))).toBe('failed');
    expect([...rows.values()].map(textOf)).toEqual(['first']);
    // (a copy offered that cannot be taken for lack of room still opens, and stays)
    a.close();
    const b = await tab();
    expect(await b.takeAutosave((await b.leftAutosaves())[0], 'song')).toBe(true);
    expect([...rows.values()].map(textOf)).toEqual(['first']);
    trouble = null;
    expect(await a.putAutosave(copy('song', 3, 'third'))).toBe('kept');
    expect([...rows.values()].map(textOf)).toEqual(['third']);
  });

  it('no storage for this site is another thing, and is tried again', async () => {
    const a = await tab();
    trouble = 'refused';
    expect(await a.putAutosave(copy('song'))).toBe('refused');
    trouble = null;
    expect(await a.putAutosave(copy('song'))).toBe('kept');
  });

  it('a connection lost in the background is opened again', async () => {
    const a = await tab();
    await a.putAutosave(copy('song'));
    trouble = 'lost';
    expect(await a.putAutosave(copy('song', 2, 'again'))).toBe('kept');
    expect([...rows.values()].map(textOf)).toEqual(['again']);
  });
});
