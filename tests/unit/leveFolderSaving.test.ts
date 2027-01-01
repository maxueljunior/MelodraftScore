// @vitest-environment jsdom
// Item L79 of docs/LEVE.md: Save of a score in an uncompressed folder (leve/src/saving.ts, writeIntoFolder). Whatever fails,
// wherever it fails, the folder on the device is the one from before, byte by byte; without a failure it has what the engine
// wrote, what it does not write stays, and a part taken out of the score does not stay in Excerpts.
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Saving = typeof import('../../leve/src/saving');
let saving: Saving;
beforeEach(async () => {
  localStorage.clear();
  vi.resetModules();
  saving = await import('../../leve/src/saving');
});

const noRoom = () => new DOMException('No room', 'QuotaExceededError');
const revoked = () => new DOMException('Not allowed', 'NotAllowedError');
type Step = 'create' | 'open' | 'write' | 'close' | 'remove' | 'read';
type Tree = Map<string, Uint8Array | null>;

/** A disk as the File System Access API shows it: a stream writes beside the file, which is the old one until close(). */
class Disk {
  readonly tree: Tree = new Map();
  /** What is done, in order; `fail` is asked before each */
  readonly log: string[] = [];
  fail: (step: Step, path: string) => Error | null = () => null;
  constructor(files: Record<string, string>, private readonly foldsCase = false) {
    for (const [path, text] of Object.entries(files)) {
      for (let at = path.indexOf('/'); at > 0; at = path.indexOf('/', at + 1)) this.tree.set(path.slice(0, at), null);
      this.tree.set(path, new TextEncoder().encode(text));
    }
  }
  /** The name as the disk has it */
  private real(path: string): string {
    if (!this.foldsCase) return path;
    return [...this.tree.keys()].find((key) => key.toLowerCase() === path.toLowerCase()) ?? path;
  }
  private step(step: Step, path: string): void {
    this.log.push(`${step} ${path}`);
    const error = this.fail(step, path);
    if (error) throw error;
  }
  file(asked: string, name = asked.slice(asked.lastIndexOf('/') + 1)) {
    const path = this.real(asked);
    return {
      kind: 'file' as const,
      name,
      getFile: async () => {
        this.step('read', path);
        const bytes = this.tree.get(path);
        if (!bytes) throw new DOMException('gone', 'NotFoundError');
        return { size: bytes.length, arrayBuffer: async () => bytes.slice().buffer };
      },
      createWritable: async () => {
        this.step('open', path);
        let beside = new Uint8Array(0);
        return {
          write: async (bytes: Uint8Array) => {
            this.step('write', path);
            beside = bytes.slice();
          },
          close: async () => {
            this.step('close', path);
            this.tree.set(path, beside);
          },
          abort: async () => void this.log.push(`abort ${path}`),
        };
      },
    };
  }
  folder(asked = ''): FileSystemDirectoryHandle {
    const at = asked && this.real(asked);
    const inside = at ? `${at}/` : '';
    const get = (kind: 'file' | 'directory', name: string, create?: boolean) => {
      const path = this.real(inside + name);
      const there = this.tree.get(path);
      if (there === undefined) {
        if (!create) throw new DOMException(`no ${path}`, 'NotFoundError');
        this.step('create', path);
        this.tree.set(path, kind === 'file' ? new Uint8Array(0) : null);
      } else if ((there === null) !== (kind === 'directory')) throw new DOMException('another kind', 'TypeMismatchError');
      return path;
    };
    const entries = async function* (this: Disk) {
      for (const [path, bytes] of [...this.tree]) {
        const name = path.slice(inside.length);
        if (path.startsWith(inside) && name && !name.includes('/')) yield [name, bytes ? this.file(path) : this.folder(path)];
      }
    }.bind(this);
    return {
      kind: 'directory',
      name: at.slice(at.lastIndexOf('/') + 1) || 'Song',
      entries,
      getDirectoryHandle: async (name: string, options?: { create?: boolean }) => this.folder(get('directory', name, options?.create)),
      getFileHandle: async (name: string, options?: { create?: boolean }) => this.file(get('file', name, options?.create)),
      removeEntry: async (name: string, options?: { recursive?: boolean }) => {
        const path = this.real(inside + name);
        if (!this.tree.has(path)) throw new DOMException(`no ${path}`, 'NotFoundError');
        const under = [...this.tree.keys()].filter((key) => key.startsWith(`${path}/`));
        if (under.length && !options?.recursive) throw new DOMException('not empty', 'InvalidModificationError');
        this.step('remove', path);
        for (const key of [path, ...under]) this.tree.delete(key);
      },
    } as unknown as FileSystemDirectoryHandle;
  }
  /** Everything in it, to compare */
  get all(): Record<string, string | null> {
    return Object.fromEntries([...this.tree].sort(([a], [b]) => (a < b ? -1 : 1)).map(([path, bytes]) => [path, bytes && new TextDecoder().decode(bytes)]));
  }
}

const OLD = {
  'Song.mscx': 'old score',
  'score_style.mss': 'old style',
  'META-INF/container.xml': 'same',
  'Thumbnails/thumbnail.png': 'old picture',
  'Excerpts/0_Flute/0_Flute.mscx': 'old flute',
  'Excerpts/1_Piano/1_Piano.mscx': 'old piano',
  'notes.txt': 'of the person',
};
const NEW = {
  'Song.mscx': 'new score, longer',
  'score_style.mss': 'new style',
  'META-INF/container.xml': 'same',
  'Thumbnails/thumbnail.png': 'new picture',
  'Excerpts/0_Flute/0_Flute.mscx': 'new flute',
  'Excerpts/2_Oboe/2_Oboe.mscx': 'new oboe',
  'viewsettings.json': '{}',
};
const written = (files: Record<string, string>) => Object.entries(files).map(([path, text]) => ({ path: `Song/${path}`, bytes: new TextEncoder().encode(text) }));
const after = { ...new Disk({ ...NEW, 'notes.txt': 'of the person' }).all };

describe('a score saved in its folder', () => {
  it('has what the engine wrote, keeps the rest, and loses the part taken out', async () => {
    const disk = new Disk(OLD);
    await saving.writeIntoFolder(disk.folder(), written(NEW));
    expect(disk.all).toEqual(after);
    // The score itself is the last one to change, and nothing is removed before
    const steps = disk.log.filter((step) => /^(close|remove)/.test(step));
    expect(steps.filter((step) => step.startsWith('close')).at(-1)).toBe('close Song.mscx');
    expect(steps.findIndex((step) => step.startsWith('remove'))).toBeGreaterThan(steps.indexOf('close Song.mscx'));
    // All of it is written beside before anything changes
    expect(disk.log.findIndex((step) => step.startsWith('close'))).toBeGreaterThan(disk.log.findLastIndex((step) => step.startsWith('write')));
  });

  it('is written in a new folder, which does not stay if it fails', async () => {
    const disk = new Disk({ 'other.txt': 'x' });
    await saving.writeFolder(disk.folder(), written(NEW));
    expect(disk.all).toEqual({ 'other.txt': 'x', Song: null, ...Object.fromEntries(Object.entries(new Disk(NEW).all).map(([path, text]) => [`Song/${path}`, text])) });
    const full = new Disk({ 'other.txt': 'x' });
    full.fail = (step, path) => (step === 'write' && path.endsWith('0_Flute.mscx') ? noRoom() : null);
    await expect(saving.writeFolder(full.folder(), written(NEW))).rejects.toThrow('No room');
    expect(full.all).toEqual({ 'other.txt': 'x' });
  });

  const changing = Object.keys(NEW).filter((path) => path !== 'META-INF/container.xml');
  // (the order they are written in: the score last)
  const order = [...changing.filter((path) => path !== 'Song.mscx'), 'Song.mscx'];
  for (const [place, path] of [['first', order[0]], ['middle', order[3]], ['last', order.at(-1)!]] as const) {
    for (const step of ['open', 'write', 'close'] as const) {
      it(`no room at the ${step} of the ${place} file: the folder is the one from before`, async () => {
        const disk = new Disk(OLD);
        const before = disk.all;
        let once = false;
        disk.fail = (now, at) => (!once && now === step && at === path ? ((once = true), noRoom()) : null);
        const failure = await saving.writeIntoFolder(disk.folder(), written(NEW)).then(() => null, (error: unknown) => error);
        expect(once).toBe(true);
        expect(disk.all).toEqual(before);
        expect(failure).toBeInstanceOf(saving.FolderNotWritten);
        expect(failure).toMatchObject({ kept: true });
        expect((failure as Error).message).toContain('No room');
      });
    }
  }

  it('the same at every single step that can fail, one by one', async () => {
    const whole = new Disk(OLD);
    await saving.writeIntoFolder(whole.folder(), written(NEW));
    for (let n = 0; n < whole.log.length; n += 1) {
      const disk = new Disk(OLD);
      const before = disk.all;
      let count = 0;
      let failed = '';
      disk.fail = (step, path) => (count++ === n ? ((failed = `${step} ${path}`), noRoom()) : null);
      const failure = await saving.writeIntoFolder(disk.folder(), written(NEW)).then(() => null, (error: unknown) => error);
      // (not let read the new file back, the browser is trusted; and an empty folder that stays in Excerpts is no part)
      if (failure) expect(disk.all, failed).toEqual(before);
      else expect({ ...disk.all, 'Excerpts/1_Piano': undefined }, failed).toEqual({ ...after, 'Excerpts/1_Piano': undefined });
    }
  });

  it('with the leave to write gone halfway for good, it says that the folder has files of two versions', async () => {
    const disk = new Disk(OLD);
    let gone = false;
    disk.fail = (step, path) => {
      if (step === 'close' && path === 'Song.mscx') gone = true;
      return gone && step !== 'read' ? revoked() : null;
    };
    const failure = await saving.writeIntoFolder(disk.folder(), written(NEW)).then(() => null, (error: unknown) => error);
    expect(failure).toMatchObject({ kept: false });
    expect(disk.all['Song.mscx']).toBe('old score');
  });

  it('without leave from the start, or with a file that cannot be read, nothing is touched', async () => {
    for (const step of ['open', 'read'] as const) {
      const disk = new Disk(OLD);
      const before = disk.all;
      disk.fail = (now) => (now === step ? revoked() : null);
      await expect(saving.writeIntoFolder(disk.folder(), written(NEW))).rejects.toMatchObject({ kept: true });
      expect(disk.all).toEqual(before);
    }
  });

  it('a file where a folder goes, and a folder where a file goes, give their places, or stay if it fails', async () => {
    const odd = { 'Song.mscx/inside.txt': 'a', Excerpts: 'a file', 'notes.txt': 'of the person' };
    const disk = new Disk(odd);
    await saving.writeIntoFolder(disk.folder(), written(NEW));
    expect(disk.all).toEqual(after);
    const full = new Disk(odd);
    const before = full.all;
    full.fail = (step, path) => (step === 'write' && path === 'Song.mscx' ? noRoom() : null);
    await expect(saving.writeIntoFolder(full.folder(), written(NEW))).rejects.toMatchObject({ kept: true });
    expect(full.all).toEqual(before);
  });

  it('a part whose name only changed its capitals is not lost on a disk that does not tell them apart', async () => {
    const was = { 'Song.mscx': 'old', 'Excerpts/0_flute/0_flute.mscx': 'old flute' };
    const now = { 'Song.mscx': 'new', 'Excerpts/0_Flute/0_Flute.mscx': 'new flute' };
    for (const folds of [true, false]) {
      const disk = new Disk(was, folds);
      await saving.writeIntoFolder(disk.folder(), written(now));
      expect(disk.all).toEqual(new Disk(now).all);
      const full = new Disk(was, folds);
      const before = full.all;
      full.fail = (step, path) => (step === 'write' && path === 'Song.mscx' ? noRoom() : null);
      await expect(saving.writeIntoFolder(full.folder(), written(now))).rejects.toMatchObject({ kept: true });
      expect(full.all).toEqual(before);
    }
    // And where the disk tells them apart, a file of the person's with the score's name in capitals is another file
    const other = new Disk({ ...was, 'SONG.mscx': 'of the person' });
    await saving.writeIntoFolder(other.folder(), written(now));
    expect(other.all['SONG.mscx']).toBe('of the person');
  });
});
