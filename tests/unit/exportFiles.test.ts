import { describe, expect, it } from 'vitest';
import {
  EXPORT_PICKER_ID,
  REPLACE,
  REPLACE_ALL,
  SKIP,
  SKIP_ALL,
  createExporter,
  exportPickerTypes,
  exportStatus,
  APP_FILE_SAVE_ID,
  appFileStatus,
  createAppFileSaver,
} from '../../tools/engine-probe/overlay/src/web/appjs/distr/exportfiles.js';
import { pickerTypesOf } from '../../tools/engine-probe/overlay/src/web/appjs/distr/keptpicks.js';

// File > Export in the WebAssembly version (item 2c): the app asks the page where to put an export,
// writes it, and hands the files over. Here stand-in pickers and a stand-in folder.

const bytes = (text: string) => new TextEncoder().encode(text);
const text = (data: Uint8Array) => new TextDecoder().decode(data);

function fileHandle(name: string, folder?: Map<string, Uint8Array>) {
  const h = {
    name,
    data: null as Uint8Array | null,
    async createWritable() {
      return {
        write: async (data: Uint8Array) => {
          h.data = data;
          folder?.set(name, data);
        },
        close: async () => {},
      };
    },
  };
  return h;
}

function folderHandle(name: string, existing: string[] = []) {
  const files = new Map<string, Uint8Array>(existing.map((n) => [n, bytes('old')]));
  return {
    name,
    files,
    async getFileHandle(fileName: string, opts?: { create?: boolean }) {
      if (!files.has(fileName) && !opts?.create) throw new DOMException('missing', 'NotFoundError');
      return fileHandle(fileName, files);
    },
  };
}

const PDF = { suggestedName: 'song.pdf', typeName: 'PDF files', suffixes: ['pdf'], oneFile: true };
const PNG_PAGES = { suggestedName: 'song.png', typeName: 'PNG images', suffixes: ['png'], oneFile: false };

describe('export picker types', () => {
  it('lists the format with its suffixes, as the desktop filter does', () => {
    expect(exportPickerTypes('MIDI files', ['mid', 'midi', 'kar'])).toEqual([
      { description: 'MIDI files', accept: { 'application/octet-stream': ['.mid', '.midi', '.kar'] } },
    ]);
  });
});

describe('one file', () => {
  it('asks with the save picker and the suggested name, then writes the picked file', async () => {
    const calls: any[] = [];
    const target = fileHandle('renamed.pdf');
    const exporter = createExporter({
      win: { showSaveFilePicker: async (opts: any) => { calls.push(opts); return target; } },
      startIn: () => 'documents',
    });
    expect(await exporter.pick(PDF)).toBe('renamed.pdf');
    expect(calls[0]).toMatchObject({ suggestedName: 'song.pdf', excludeAcceptAllOption: true, id: EXPORT_PICKER_ID, startIn: 'documents' });
    expect(calls[0].types[0].description).toBe('PDF files');
    const result = await exporter.write([{ name: 'renamed.pdf', data: bytes('%PDF') }]);
    expect(text(target.data!)).toBe('%PDF');
    expect(exportStatus(result)).toBe('Exported renamed.pdf');
  });

  it('gives an empty name when the user cancels, and writes nothing', async () => {
    const exporter = createExporter({
      win: { showSaveFilePicker: async () => { throw new DOMException('cancel', 'AbortError'); } },
    });
    expect(await exporter.pick(PDF)).toBe('');
    const result = await exporter.write([{ name: 'song.pdf', data: bytes('x') }]);
    expect(result.written).toEqual([]);
  });

  it('starts the next export where the last one went, as the desktop does', async () => {
    const starts: unknown[] = [];
    const first = fileHandle('a.pdf');
    const exporter = createExporter({
      win: { showSaveFilePicker: async (opts: any) => { starts.push(opts.startIn); return first; } },
      startIn: () => 'score-handle',
    });
    await exporter.pick(PDF);
    await exporter.pick(PDF);
    expect(starts).toEqual(['score-handle', first]);
  });

  it('asks for a click when the browser refuses the picker without one', async () => {
    let tries = 0;
    let retry: (() => void) | null = null;
    const exporter = createExporter({
      win: {
        showSaveFilePicker: async () => {
          tries += 1;
          if (tries === 1) throw new DOMException('no gesture', 'SecurityError');
          return fileHandle('song.pdf');
        },
      },
      needsClick: (_name, again) => { retry = again; },
    });
    const picked = exporter.pick(PDF);
    await new Promise((r) => setTimeout(r, 0));
    expect(retry).not.toBeNull();
    retry!();
    expect(await picked).toBe('song.pdf');
    expect(tries).toBe(2);
  });
});

describe('several files', () => {
  it('asks for a folder and writes the files with the names the app gave them', async () => {
    const folder = folderHandle('Exports');
    const exporter = createExporter({ win: { showDirectoryPicker: async (opts: any) => { expect(opts.mode).toBe('readwrite'); return folder; } } });
    expect(await exporter.pick(PNG_PAGES)).toBe('song.png');
    const result = await exporter.write([
      { name: 'song-1.png', data: bytes('p1') },
      { name: 'song-2.png', data: bytes('p2') },
    ]);
    expect([...folder.files.keys()]).toEqual(['song-1.png', 'song-2.png']);
    expect(exportStatus(result)).toBe('Exported 2 files to Exports');
  });

  it('asks the desktop question for each file already there, and follows Replace all and Skip all', async () => {
    const folder = folderHandle('Exports', ['song-1.png', 'song-2.png', 'song-3.png', 'song-4.png']);
    const asked: string[] = [];
    const answers = [SKIP, REPLACE, REPLACE_ALL];
    const exporter = createExporter({
      win: { showDirectoryPicker: async () => folder },
      askReplace: async (name) => { asked.push(name); return answers.shift()!; },
    });
    await exporter.pick(PNG_PAGES);
    const files = [1, 2, 3, 4, 5].map((n) => ({ name: `song-${n}.png`, data: bytes(`new${n}`) }));
    const result = await exporter.write(files);
    expect(asked).toEqual(['song-1.png', 'song-2.png', 'song-3.png']);
    expect(result.skipped).toEqual(['song-1.png']);
    expect(result.written).toEqual(['song-2.png', 'song-3.png', 'song-4.png', 'song-5.png']);
    expect(text(folder.files.get('song-1.png')!)).toBe('old');
    expect(text(folder.files.get('song-4.png')!)).toBe('new4');
  });

  it('skips the rest after Skip all, but still writes new files', async () => {
    const folder = folderHandle('Exports', ['a.png', 'b.png']);
    const asked: string[] = [];
    const exporter = createExporter({
      win: { showDirectoryPicker: async () => folder },
      askReplace: async (name) => { asked.push(name); return SKIP_ALL; },
    });
    await exporter.pick(PNG_PAGES);
    const result = await exporter.write([
      { name: 'a.png', data: bytes('1') },
      { name: 'b.png', data: bytes('2') },
      { name: 'c.png', data: bytes('3') },
    ]);
    expect(asked).toEqual(['a.png']);
    expect(result.skipped).toEqual(['a.png', 'b.png']);
    expect(result.written).toEqual(['c.png']);
    expect(exportStatus(result)).toBe('Exported c.png to Exports, skipped 2');
  });
});

describe('without pickers', () => {
  it('downloads every file', async () => {
    const downloads: string[] = [];
    const exporter = createExporter({ win: {}, download: (_d, name) => downloads.push(name) });
    expect(await exporter.pick(PNG_PAGES)).toBe('song.png');
    const result = await exporter.write([
      { name: 'song-1.png', data: bytes('1') },
      { name: 'song-2.png', data: bytes('2') },
    ]);
    expect(downloads).toEqual(['song-1.png', 'song-2.png']);
    expect(exportStatus(result)).toBe('Downloaded 2 files');
  });

  it('uses REPLACE as the desktop button order', () => {
    expect([REPLACE, REPLACE_ALL, SKIP, SKIP_ALL]).toEqual([1, 2, 3, 4]);
  });
});

// Item 2c2: Cancel in the audio export's progress dialog, after the place was picked. The desktop removes
// the file it had started; the browser's save picker has made an empty one.
describe('a cancelled export', () => {
  const removable = (name: string, size: number) => {
    const h = { name, removed: false, getFile: async () => ({ size }), remove: async () => { h.removed = true; } };
    return h;
  };

  it('removes the empty file the save picker made', async () => {
    const target = removable('song.mp3', 0);
    const exporter = createExporter({ win: { showSaveFilePicker: async () => target } });
    await exporter.pick({ ...PDF, suggestedName: 'song.mp3' });
    expect(await exporter.abandon()).toBe('song.mp3');
    expect(target.removed).toBe(true);
    // and a late write has nowhere to go
    expect((await exporter.write([{ name: 'song.mp3', data: bytes('x') }])).written).toEqual([]);
  });

  it('keeps a file that has something in it, and a folder', async () => {
    const full = removable('song.mp3', 12);
    const one = createExporter({ win: { showSaveFilePicker: async () => full } });
    await one.pick(PDF);
    expect(await one.abandon()).toBeNull();
    expect(full.removed).toBe(false);

    const folder = folderHandle('out');
    const several = createExporter({ win: { showDirectoryPicker: async () => folder } });
    await several.pick(PNG_PAGES);
    expect(await several.abandon()).toBeNull();
  });
});

describe('a file of the app saved where the user picks (item 2e5a: Preferences > Shortcuts > Export)', () => {
  const FILTER = ['MuseScore Studio shortcuts file (*.xml)'];
  const request = { title: 'Export shortcuts', filters: FILTER, downloadName: 'shortcuts.xml', data: bytes('<Shortcuts/>') };

  it('asks with the save picker, with the filter and no name (as the desktop dialog), and writes the bytes there', async () => {
    const asked: any[] = [];
    const picked = fileHandle('mine.xml');
    const win = { showSaveFilePicker: async (o: any) => { asked.push(o); return picked; } };
    const saver = createAppFileSaver({ win, download: () => { throw new Error('no download'); }, typesOf: pickerTypesOf });
    expect(await saver.save(request)).toEqual({ written: 'mine.xml' });
    expect(text(picked.data!)).toBe('<Shortcuts/>');
    expect(asked).toEqual([{
      types: [{ description: 'MuseScore Studio shortcuts file', accept: { 'application/octet-stream': ['.xml'] } }],
      excludeAcceptAllOption: true,
      id: APP_FILE_SAVE_ID,
      startIn: 'documents',
    }]);
    expect(asked[0].suggestedName).toBeUndefined();
    expect(appFileStatus({ written: 'mine.xml' })).toBe('Saved mine.xml');
  });

  it('starts where startIn says for the request (item 2e5b2: Format > Save style in the Styles folder)', async () => {
    const asked: any[] = [];
    const styles = { kind: 'directory', name: 'Styles' };
    const win = { showSaveFilePicker: async (o: any) => { asked.push(o); return fileHandle('s.mss'); } };
    const startIn = (r: { dir?: string }) => (r.dir === '/computer/styles/Styles' ? styles : 'documents');
    const saver = createAppFileSaver({ win, download: () => {}, typesOf: pickerTypesOf, startIn });
    await saver.save({ ...request, dir: '/computer/styles/Styles' });
    await saver.save(request);
    expect(asked.map((o) => o.startIn)).toEqual([styles, 'documents']);
  });

  it('writes nothing when the user cancels', async () => {
    const win = { showSaveFilePicker: async () => { throw new DOMException('cancelled', 'AbortError'); } };
    const saver = createAppFileSaver({ win, download: () => { throw new Error('no download'); }, typesOf: pickerTypesOf });
    expect(await saver.save(request)).toEqual({ cancelled: true });
    expect(appFileStatus({ cancelled: true })).toBe('');
  });

  it('downloads the bytes as shortcuts.xml in a browser without the picker', async () => {
    const downloads: [string, string][] = [];
    const saver = createAppFileSaver({ win: {}, download: (d, n) => downloads.push([n, text(d)]), typesOf: pickerTypesOf });
    expect(await saver.save(request)).toEqual({ downloaded: 'shortcuts.xml' });
    expect(downloads).toEqual([['shortcuts.xml', '<Shortcuts/>']]);
  });

  it('asks for a click when the browser refused the picker without one, and asks again from it', async () => {
    let calls = 0;
    const picked = fileHandle('later.xml');
    const win = {
      showSaveFilePicker: async () => {
        calls++;
        if (calls === 1) throw new DOMException('no gesture', 'SecurityError');
        return picked;
      },
    };
    let retry: (() => void) | null = null;
    const saver = createAppFileSaver({ win, download: () => {}, typesOf: pickerTypesOf, needsClick: (_n, r) => { retry = r; } });
    const result = saver.save(request);
    await new Promise((r) => setTimeout(r, 0));
    expect(retry).not.toBeNull();
    retry!();
    expect(await result).toEqual({ written: 'later.xml' });
    expect(calls).toBe(2);
  });
});
