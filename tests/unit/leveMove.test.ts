// Item L16: what the old address hands to the new one (leve/src/move.ts). The check keeps exactly the shape it knows
// (and leaves out the leave to write on the computer, which stays behind), and the file made at the old address reads
// back as the same data. The two windows, the storage and the addresses are checked in the browser (tests/e2e/leve.spec.ts).
import { describe, expect, it } from 'vitest';
import { checkMoved, fromFile, toFile, type Moved } from '../../leve/src/move';

const bytes = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;
const sample = (): Moved => ({
  scores: [
    { id: 'a.mscz\u00000\u00001', name: 'a.mscz', modified: 1, opened: 2, pages: 3, file: new Blob(['score a'], { type: 'application/zip' }), thumb: new Blob(['png']) },
    { id: 'b.mscx\u00000\u00001', name: 'b.mscx', modified: 5, opened: 6, file: new Blob(['score b']), folder: [{ path: 'Pictures/x.png', file: new Blob(['x']) }] },
  ],
  copies: [{ id: 'c', name: 'c.mscz', saved: 7, bytes: bytes('copy c') }],
  plugins: [{ path: 'plugins/hello.qml', blob: new Blob(['import MuseScore 3.0']) }],
  settings: [
    ['leve.shortcuts', '{"x":"Ctrl+1"}'],
    ['notavia-playback', '{"metronome":true}'],
  ],
});

/** The same data, with each file as its text, to compare */
async function plainOf(m: Moved) {
  const text = (b: Blob | undefined) => b?.text();
  return {
    scores: await Promise.all(
      m.scores.map(async (s) => ({ ...s, file: await text(s.file), thumb: await text(s.thumb), folder: s.folder && (await Promise.all(s.folder.map(async (f) => ({ path: f.path, file: await text(f.file) }))))})),
    ),
    copies: m.copies.map((c) => ({ ...c, bytes: new TextDecoder().decode(c.bytes) })),
    plugins: await Promise.all(m.plugins.map(async (p) => ({ path: p.path, blob: await text(p.blob) }))),
    settings: m.settings,
  };
}

describe('the move from the old address', () => {
  it('keeps what it knows, without the leave to write on the computer', () => {
    const data = sample() as unknown as { scores: Record<string, unknown>[]; copies: Record<string, unknown>[] };
    data.scores[0].handle = { kind: 'file' };
    data.scores[0].dir = { kind: 'directory' };
    data.copies[0].place = { handle: {}, size: 1, modified: 1 };
    const moved = checkMoved(data)!;
    expect(moved.scores).toHaveLength(2);
    expect('handle' in moved.scores[0] || 'dir' in moved.scores[0]).toBe(false);
    expect('place' in moved.copies[0]).toBe(false);
    expect(moved.settings).toEqual(sample().settings);
  });

  it('leaves out an entry of another shape, and is nothing when not this at all', () => {
    expect(checkMoved(null)).toBeNull();
    expect(checkMoved('scores')).toBeNull();
    expect(checkMoved({ scores: [], copies: [], plugins: [] })).toBeNull();
    const moved = checkMoved({
      scores: [{ id: 'x', name: 'x', modified: 1, opened: 1, file: 'not a file' }, { id: 'y', name: 'y', modified: NaN, opened: 1, file: new Blob([]) }],
      copies: [{ id: 'c', name: 'c', saved: 1, bytes: 'text' }],
      // a path out of the plugin folders, or climbing out of them
      plugins: [{ path: '../x.qml', blob: new Blob([]) }, { path: 'plugins/../../x.qml', blob: new Blob([]) }, { path: 'other/x.qml', blob: new Blob([]) }],
      // a key that is not the app's, the computer's folder (its leave stays behind), a value that is not text
      settings: [['token', 'x'], ['leve.pluginsFolder', 'Plugins'], ['leve.prefs.app', 1], ['leve.moveNotice', '1']],
    })!;
    expect(moved).toEqual({ scores: [], copies: [], plugins: [], settings: [] });
  });

  it('the file made at the old address reads back as the same data', async () => {
    const file = toFile(sample());
    const back = await fromFile(file);
    expect(back).not.toBeNull();
    expect(await plainOf(back!)).toEqual(await plainOf(sample()));
    expect(back!.scores[0].file.type).toBe('application/zip');
  });

  it('a file that is not one is refused', async () => {
    expect(await fromFile(new Blob(['PK\u0003\u0004 a zip']))).toBeNull();
    expect(await fromFile(new Blob([]))).toBeNull();
    // the right start with a description that does not fit in the file
    const head = new TextEncoder().encode('MELODRAFT-MOVE 1\n');
    expect(await fromFile(new Blob([head, new Uint8Array([0, 0, 1, 0]), '{}']))).toBeNull();
    // a part named past the end of the file
    const text = JSON.stringify({ scores: [{ id: 'a', name: 'a', modified: 1, opened: 1, file: { $blob: [0, 99, ''] } }], copies: [], plugins: [], settings: [] });
    const description = new TextEncoder().encode(text);
    const length = new Uint8Array(4);
    new DataView(length.buffer).setUint32(0, description.length);
    expect((await fromFile(new Blob([head, length, description, 'short'])))!.scores).toEqual([]);
  });
});
