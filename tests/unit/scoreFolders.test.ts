import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  FOLDER_DIRS,
  FOLDER_FILES,
  crc32,
  folderMainName,
  folderNameOf,
  folderOfAppPath,
  giveFolderToApp,
  isScoreFolderName,
  readScoreFolder,
  readScoreFolderFromInput,
  writeScoreFolder,
  zipFolder,
} from '../../tools/engine-probe/overlay/src/web/appjs/distr/scorefolders.js';

// Uncompressed score folders (.mscx) in the WebAssembly version (item 2g): the page reads from the folder the user
// picked what the app reads (MscReader's DirReader), and writes what the app saved into it, as NotationProject::doSave
// moves its entries in. Here a stand-in for the browser's folder handles, over a tree of names: a folder is a Map, a
// file a Uint8Array, with the calls the page uses.

type Tree = Map<string, Tree | Uint8Array>;

const bytes = (text: string) => new TextEncoder().encode(text);
const text = (data: Uint8Array) => new TextDecoder().decode(data);

function notFound(): never {
  throw new DOMException('not there', 'NotFoundError');
}

function fileHandle(parent: Tree, name: string) {
  return {
    kind: 'file' as const,
    name,
    getFile: async () => {
      const data = parent.get(name);
      if (!(data instanceof Uint8Array)) notFound();
      return { name, arrayBuffer: async () => data.slice().buffer };
    },
    createWritable: async () => {
      const chunks: Uint8Array[] = [];
      return {
        write: async (data: Uint8Array) => {
          chunks.push(data);
        },
        close: async () => {
          parent.set(name, chunks.length ? chunks[chunks.length - 1] : new Uint8Array(0));
        },
      };
    },
  };
}

function dirHandle(tree: Tree, name = 'root'): any {
  return {
    kind: 'directory',
    name,
    async getFileHandle(child: string, opts: { create?: boolean } = {}) {
      const entry = tree.get(child);
      if (entry === undefined) {
        if (!opts.create) notFound();
        tree.set(child, new Uint8Array(0));
      } else if (!(entry instanceof Uint8Array)) {
        throw new DOMException('a folder', 'TypeMismatchError');
      }
      return fileHandle(tree, child);
    },
    async getDirectoryHandle(child: string, opts: { create?: boolean } = {}) {
      let entry = tree.get(child);
      if (entry === undefined) {
        if (!opts.create) notFound();
        entry = new Map();
        tree.set(child, entry);
      } else if (entry instanceof Uint8Array) {
        throw new DOMException('a file', 'TypeMismatchError');
      }
      return dirHandle(entry, child);
    },
    async removeEntry(child: string) {
      if (!tree.has(child)) notFound();
      tree.delete(child);
    },
    async* entries() {
      for (const [child, entry] of tree) {
        yield [child, entry instanceof Uint8Array ? fileHandle(tree, child) : dirHandle(entry, child)];
      }
    },
  };
}

function treeOf(files: Record<string, string>): Tree {
  const root: Tree = new Map();
  for (const [path, content] of Object.entries(files)) {
    const parts = path.split('/');
    let at = root;
    for (const part of parts.slice(0, -1)) {
      if (!at.has(part)) at.set(part, new Map());
      at = at.get(part) as Tree;
    }
    at.set(parts[parts.length - 1], bytes(content));
  }
  return root;
}

function flatten(tree: Tree, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, entry] of tree) {
    if (entry instanceof Uint8Array) out[prefix + name] = text(entry);
    else Object.assign(out, flatten(entry, `${prefix}${name}/`));
  }
  return out;
}

// The folder the real app saves with "Uncompressed MuseScore folder" (MuseScore4.exe -o parts/parts.mscx, item 2g)
const SAVED = {
  'parts.mscx': 'score',
  'score_style.mss': 'style',
  'audiosettings.json': 'audio',
  'viewsettings.json': 'view',
  'automation.json': 'automation',
  'META-INF/container.xml': 'container',
  'Thumbnails/thumbnail.png': 'png',
  'Excerpts/0_Flute/0_Flute.mscx': 'flute',
  'Excerpts/0_Flute/0_Flute.mss': 'flute style',
  'Excerpts/1_Piano/1_Piano.mscx': 'piano',
};

describe('names and paths', () => {
  it('knows the main file of a folder by its suffix', () => {
    expect(isScoreFolderName('Song.mscx')).toBe(true);
    expect(isScoreFolderName('Song.MSCX')).toBe(true);
    expect(isScoreFolderName('Song.mscz')).toBe(false);
    expect(isScoreFolderName(undefined)).toBe(false);
  });

  it('takes the folder name from the name typed with the folder type, and back', () => {
    expect(folderNameOf('Song.mscx')).toBe('Song');
    expect(folderMainName('Song')).toBe('Song.mscx');
  });

  it('gives the folder of the app path of the main file (the container the app reads)', () => {
    expect(folderOfAppPath('/mu/files/ab12/Song/Song.mscx')).toBe('/mu/files/ab12/Song');
  });

  it('reads what MscReader reads: the files at the top it names and four folders', () => {
    expect(FOLDER_FILES).toEqual(['score_style.mss', 'chordlist.xml', 'audio.ogg', 'audiosettings.json', 'viewsettings.json', 'automation.json']);
    expect(FOLDER_DIRS).toEqual(['META-INF', 'Thumbnails', 'Pictures', 'Excerpts']);
  });
});

describe('readScoreFolder', () => {
  it('reads the main file first, then what the app reads, and nothing else of the folder', async () => {
    const tree = treeOf({ ...SAVED, 'other.mscz': 'x', 'notes.txt': 'y', 'Music/a.mscx': 'z' });
    const files = await readScoreFolder(dirHandle(tree, 'parts'), 'parts.mscx');
    expect(files?.[0]).toEqual({ name: 'parts.mscx', data: bytes('score') });
    const read = Object.fromEntries((files ?? []).map((f) => [f.name, text(f.data)]));
    expect(read).toEqual(SAVED);
  });

  it('is null when the main file is not in the folder', async () => {
    expect(await readScoreFolder(dirHandle(treeOf(SAVED)), 'other.mscx')).toBeNull();
  });

  it('reads a folder from before MuseScore 4, which is the main file alone', async () => {
    const files = await readScoreFolder(dirHandle(treeOf({ 'old.mscx': 'v3', 'Documents.txt': 'x' })), 'old.mscx');
    expect(files?.map((f) => f.name)).toEqual(['old.mscx']);
  });
});

describe('readScoreFolderFromInput', () => {
  const input = (files: Record<string, string>) => Object.entries(files).map(([path, content]) => ({
    name: path.split('/').pop(),
    webkitRelativePath: path,
    arrayBuffer: async () => bytes(content).buffer,
  }));

  it('takes the folder picked with <input webkitdirectory>: its name, and the files the app reads, main first', async () => {
    const list = input({ 'parts/score_style.mss': 'style', 'parts/parts.mscx': 'score', 'parts/Excerpts/0_Flute/0_Flute.mscx': 'flute', 'parts/x.txt': 'no' });
    const read = await readScoreFolderFromInput(list, 'parts.mscx');
    expect(read?.folderName).toBe('parts');
    expect(read?.files.map((f) => f.name)).toEqual(['parts.mscx', 'score_style.mss', 'Excerpts/0_Flute/0_Flute.mscx']);
  });

  it('is null when the main file is not at the top of the folder', async () => {
    expect(await readScoreFolderFromInput(input({ 'other/Excerpts/parts.mscx': 's' }), 'parts.mscx')).toBeNull();
  });
});

describe('writeScoreFolder', () => {
  const files = (record: Record<string, string>) => Object.entries(record).map(([name, content]) => ({ name, data: bytes(content) }));

  it('writes every file the app saved, making the folders inside', async () => {
    const tree: Tree = new Map();
    expect(await writeScoreFolder(dirHandle(tree), files(SAVED))).toBe(Object.keys(SAVED).length);
    expect(flatten(tree)).toEqual(SAVED);
  });

  it('as the desktop moves each saved entry in: a folder of it is replaced whole, a file overwritten, the rest stays', async () => {
    // A part removed since (1_Piano), an old thumbnail, and a file of the user's next to the score
    const tree = treeOf({ ...SAVED, 'mine.txt': 'keep', 'Thumbnails/old.png': 'old' });
    const saved = { 'parts.mscx': 'score 2', 'META-INF/container.xml': 'container', 'Excerpts/0_Flute/0_Flute.mscx': 'flute 2', 'Thumbnails/thumbnail.png': 'png 2' };
    await writeScoreFolder(dirHandle(tree), files(saved));
    expect(flatten(tree)).toEqual({
      'parts.mscx': 'score 2',
      'score_style.mss': 'style',
      'audiosettings.json': 'audio',
      'viewsettings.json': 'view',
      'automation.json': 'automation',
      'META-INF/container.xml': 'container',
      'Thumbnails/thumbnail.png': 'png 2',
      'Excerpts/0_Flute/0_Flute.mscx': 'flute 2',
      'mine.txt': 'keep',
    });
  });
});

describe('zipFolder', () => {
  it('is a zip of the files, which a .mscz is', () => {
    const zipped = zipFolder(Object.entries(SAVED).map(([name, content]) => ({ name, data: bytes(content) })));
    const back = unzipSync(zipped);
    expect(Object.fromEntries(Object.entries(back).map(([name, data]) => [name, text(data)]))).toEqual(SAVED);
  });

  it('computes the CRC-32 of the zip format', () => {
    expect(crc32(bytes('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array(0))).toBe(0);
  });
});

describe('giveFolderToApp', () => {
  it('removes what the app had of the folder, then writes each file under it', () => {
    const calls: unknown[][] = [];
    const heap = new Uint8Array(64);
    let next = 8;
    const Module = {
      HEAPU8: heap,
      _malloc: (n: number) => {
        const at = next;
        next += n;
        return at;
      },
      _free: () => {},
      ccall: (name: string, _ret: unknown, _types: unknown, args: unknown[]) => {
        if (name === 'writeAppFile') {
          const [ptr, len, path] = args as [number, number, string];
          calls.push([name, path, text(heap.slice(ptr, ptr + len))]);
        } else {
          calls.push([name, ...args]);
        }
      },
    };
    giveFolderToApp(Module, '/mu/files/ab/parts', [{ name: 'parts.mscx', data: bytes('score') }, { name: 'META-INF/container.xml', data: bytes('c') }]);
    expect(calls).toEqual([
      ['removeAppFolder', '/mu/files/ab/parts'],
      ['writeAppFile', '/mu/files/ab/parts/parts.mscx', 'score'],
      ['writeAppFile', '/mu/files/ab/parts/META-INF/container.xml', 'c'],
    ]);
  });
});
