// The name Home shows for a recent score (leve/src/recent.ts, item L5l17 of docs/LEVE.md), as the desktop's start
// screen (RecentScoresModel::makeItem): the suffix of every file that is not a .mscz.
import { describe, expect, it, vi } from 'vitest';
import { putRecent, recentNameOf, readRecents, updateRecent, type Recent } from '../../leve/src/recent';

describe('recentNameOf', () => {
  it('drops the suffix of a .mscz, of any version and in any case (io::suffix in lower case)', () => {
    expect(recentNameOf('triumph.mscz')).toBe('triumph');
    expect(recentNameOf('reunion.mscz')).toBe('reunion');
    expect(recentNameOf('Old.MSCZ')).toBe('Old');
    // completeBaseName: only the last suffix goes
    expect(recentNameOf('a.b.mscz')).toBe('a.b');
  });

  it('keeps the suffix of every other file: imports, an .mscx and a backup', () => {
    expect(recentNameOf('song.musicxml')).toBe('song.musicxml');
    expect(recentNameOf('instrument_channels.mid')).toBe('instrument_channels.mid');
    expect(recentNameOf('parts.mscx')).toBe('parts.mscx');
    expect(recentNameOf('song.mscz~')).toBe('song.mscz~');
    expect(recentNameOf('no suffix')).toBe('no suffix');
  });
});

/** As much of IndexedDB as the recent list uses: the requests answered one by one, later, and one writing transaction at
 *  a time. */
function memoryDatabase(): { open: () => unknown } {
  const rows = new Map<string, Recent>();
  let last: Promise<void> = Promise.resolve();
  const transaction = () => {
    const tx: { oncomplete?: () => void; objectStore: () => unknown } = { objectStore: () => store };
    const waiting: (() => void)[] = [];
    const ask = (answer: () => unknown) => {
      const request: { result?: unknown; onsuccess?: () => void } = {};
      waiting.push(() => {
        request.result = answer();
        request.onsuccess?.();
      });
      return request;
    };
    const store = {
      get: (id: string) => ask(() => rows.get(id)),
      getAll: () => ask(() => [...rows.values()]),
      count: () => ask(() => rows.size),
      put: (entry: Recent) => ask(() => void rows.set(entry.id, entry)),
      delete: (id: string) => ask(() => void rows.delete(id)),
    };
    last = last.then(async () => {
      await Promise.resolve();
      for (let next = waiting.shift(); next; next = waiting.shift()) {
        next();
        await Promise.resolve();
      }
      tx.oncomplete?.();
    });
    return tx;
  };
  return {
    open: () => {
      const request: { result?: unknown; onsuccess?: () => void } = { result: { transaction } };
      queueMicrotask(() => request.onsuccess?.());
      return request;
    },
  };
}

describe('the recent list', () => {
  const entry = (id: string, opened: number, text: string): Recent => ({ id, name: `${id}.mscz`, modified: 1, opened, file: new Blob([text]) });

  it('keeps the file just saved and the picture made at the same time, whichever comes first', async () => {
    vi.stubGlobal('indexedDB', memoryDatabase());
    const thumb = new Blob(['picture']);
    await putRecent('a', () => entry('a', 1, 'before'));
    await Promise.all([updateRecent('a', { thumb }), putRecent('a', (old) => ({ ...entry('a', 2, 'saved'), thumb: old?.thumb }))]);
    const [a] = await readRecents();
    expect([await a.file.text(), a.thumb]).toEqual(['saved', thumb]);
    await Promise.all([putRecent('a', (old) => ({ ...entry('a', 3, 'saved again'), thumb: old?.thumb })), updateRecent('a', { thumb })]);
    const [again] = await readRecents();
    expect([await again.file.text(), again.thumb]).toEqual(['saved again', thumb]);
    // No entry, nothing to change; and the list keeps ten
    await updateRecent('gone', { thumb });
    for (let i = 0; i < 12; i++) await putRecent(`s${i}`, () => entry(`s${i}`, 10 + i, ''));
    expect((await readRecents()).map(({ id }) => id)).toEqual(['s11', 's10', 's9', 's8', 's7', 's6', 's5', 's4', 's3', 's2']);
    vi.unstubAllGlobals();
  });
});
