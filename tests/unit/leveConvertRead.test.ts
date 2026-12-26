// Item L43d of docs/LEVE.md: the files read to their end before they are sent (leve/src/convertRead.ts), with files that a
// device hands over, cuts, never brings or that are gone; and which answers of the service are worth sending again for.
import { describe, expect, it } from 'vitest';
import { NotHanded, readToSend, stillThere } from '../../leve/src/convertRead';
import { cameBroken } from '../../leve/src/convertRules';

const file = (size: number, name = 'a.pdf') => new File([Uint8Array.from({ length: size }, (_, i) => i % 251)], name, { type: 'application/pdf' });
/** A file whose pieces are what `part` says of them */
const odd = (size: number, part: (at: number, to: number) => Promise<ArrayBuffer>) =>
  Object.assign(file(size), { slice: (at: number, to: number) => ({ size: to - at, arrayBuffer: () => part(at, to) }) }) as unknown as File;
const bytes = async (f: Blob) => [...new Uint8Array(await f.arrayBuffer())];

describe('the files read before they are sent (item L43d)', () => {
  it('gives copies with the same bytes, names and types, in pieces', async () => {
    const files = [file(10, 'um.pdf'), file(8, 'dois.pdf'), file(3)];
    const read = await readToSend(files, { size: 4 });
    for (const [i, f] of files.entries()) {
      expect(read[i]).not.toBe(f);
      expect([read[i].name, read[i].type, await bytes(read[i])]).toEqual([f.name, f.type, await bytes(f)]);
    }
  });

  it('holds no more than one piece of what is too large to copy, reads it all the same, and sends it as it is', async () => {
    const [asked, held] = [[] as number[], { now: 0, most: 0 }];
    const large = odd(100, async (at, to) => {
      held.most = Math.max(held.most, ++held.now);
      await Promise.resolve();
      asked.push(at);
      held.now -= 1;
      return new ArrayBuffer(to - at);
    });
    const small = file(5);
    const read = await readToSend([small, large, small], { keep: 12, size: 30 });
    expect(read[1]).toBe(large);
    expect([read[0], read[2]]).not.toContain(small);
    expect([asked, held.most]).toEqual([[0, 30, 60, 90], 1]);
  });

  it('says that the device did not hand it over: gone, shorter than it says, never coming, or with nothing in it', async () => {
    const gone = odd(10, () => Promise.reject(new DOMException('gone', 'NotFoundError')));
    const late = odd(10, () => new Promise(() => {}));
    const cut = odd(10, async (at) => new ArrayBuffer(at ? 1 : 4));
    for (const f of [gone, late, cut]) await expect(readToSend([file(3), f], { size: 4, waitMs: 30 })).rejects.toBeInstanceOf(NotHanded);
    expect(await Promise.all([gone, late, file(0), file(2)].map((f) => stillThere([file(1), f], 30)))).toEqual([false, false, false, true]);
  });
});

it('sends again only what came broken, never what was refused or not answered (item L43d)', () => {
  expect([undefined, null, 'bad_request', 'no_file'].map((e) => cameBroken(400, e))).toEqual([true, true, true, true]);
  for (const [status, error] of [
    [0, undefined], [-1, undefined], [202, undefined], [500, 'internal'], [502, undefined], [408, 'too_slow'], [413, 'body_too_large'], [415, 'unsupported_format'],
    [422, 'too_many_pages'], [422, 'invalid_file'], [429, 'daily_limit'], [429, 'one_at_a_time'], [503, 'queue_full'], [503, 'busy'],
  ] as const) expect(cameBroken(status, error), `${status} ${error}`).toBe(false);
});
