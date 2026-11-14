import { describe, expect, it } from 'vitest';
import {
  LET_GO_AFTER_MS,
  PICKED_DIR,
  createPickedFiles,
  isScoreFieldFilter,
  isScoreFilter,
  pickFile,
  pickedFolder,
  pickedPath,
  pickerTypesOf,
  sortKept,
  writePicked,
  type PickedRecord,
} from '../../tools/engine-probe/overlay/src/web/appjs/distr/keptpicks.js';

// A file picked for a field of the app in the WebAssembly version (item 2e2b2: the image of the page or of the
// background in Preferences > Appearance). The page asks the browser's picker with the field's filter, gives the app
// the file under a path of its own and keeps it in IndexedDB; at the next start the file goes back to that path while
// the settings name it.

const IMAGE_FILTER = ['Images (*.jpg *.jpeg *.png *.bmp *.tif *.tiff)', 'All (*)'];

function memoryStore(initial: PickedRecord[] = []) {
  const records = new Map(initial.map((r) => [r.path, r]));
  return {
    records,
    list: async () => [...records.values()],
    put: async (record: PickedRecord) => {
      records.set(record.path, record);
    },
    delete: async (path: string) => {
      records.delete(path);
    },
  };
}

const quiet = { warn: () => {}, log: () => {} };
const DAY = LET_GO_AFTER_MS;

describe('the filter of the field, for the browser\'s picker', () => {
  it('takes Qt\'s name filters: the images as one group, and "All" as the browser\'s own "All files"', () => {
    const { types, all, accept } = pickerTypesOf(IMAGE_FILTER);
    expect(types).toEqual([{ description: 'Images', accept: { 'image/*': ['.jpg', '.jpeg', '.png', '.bmp', '.tif', '.tiff'] } }]);
    expect(all).toBe(true);
    expect(accept).toEqual(['.jpg', '.jpeg', '.png', '.bmp', '.tif', '.tiff']);
  });

  it('keeps a translated name, and files that are not images under a generic type', () => {
    const { types, all } = pickerTypesOf(['Arquivos de estilo do MuseScore (*.mss)']);
    expect(types).toEqual([{ description: 'Arquivos de estilo do MuseScore', accept: { 'application/octet-stream': ['.mss'] } }]);
    expect(all).toBe(false);
  });

  it('tells File > Open\'s filter (MuseScore files) from any other', () => {
    expect(isScoreFilter(['All supported files (*.mscz *.mxl)', 'MuseScore files (*.mscz)'])).toBe(true);
    expect(isScoreFilter(IMAGE_FILTER)).toBe(false);
    // An app built before item 2e2b2 gives no filter: that was always File > Open
    expect(isScoreFilter(undefined)).toBe(true);
    expect(isScoreFilter([])).toBe(true);
  });

  it('tells the score asked for by Preferences > General > "Start with score" from File > Open (item 2e2c)', () => {
    const START_SCORE = ['MuseScore file (*.mscz)', 'All (*)'];
    expect(isScoreFilter(START_SCORE)).toBe(false);
    expect(isScoreFieldFilter(START_SCORE)).toBe(true);
    expect(isScoreFieldFilter(['All supported files (*.mscz *.mxl)', 'MuseScore files (*.mscz)'])).toBe(false);
    expect(isScoreFieldFilter(IMAGE_FILTER)).toBe(false);
    expect(isScoreFieldFilter(undefined)).toBe(false);
    const { types, all } = pickerTypesOf(START_SCORE);
    expect(types).toEqual([{ description: 'MuseScore file', accept: { 'application/octet-stream': ['.mscz'] } }]);
    expect(all).toBe(true);
  });
});

describe('where a picked file goes', () => {
  it('goes into its own folder under the app\'s data folder, with its own name', () => {
    expect(pickedPath('abc123', 'wood.png')).toBe(`${PICKED_DIR}/abc123/wood.png`);
    expect(pickedPath('abc123', 'a/b.png')).toBe(`${PICKED_DIR}/abc123/a_b.png`);
    expect(pickedFolder(`${PICKED_DIR}/abc123/wood.png`)).toBe(`${PICKED_DIR}/abc123`);
    expect(pickedFolder('/home/web_user/wood.png')).toBeNull();
  });
});

describe('the picked files kept between visits', () => {
  const ini = (path: string) => `[ui]\ncanvas\\foreground\\useColor=false\ncanvas\\foreground\\wallpaper=${path}\n`;

  it('keeps a file the settings name, and one picked less than a day ago; lets go the others', () => {
    const named: PickedRecord = { path: pickedPath('aaa', 'paper.png'), blob: new Uint8Array([1]), keptAt: 0 };
    const recent: PickedRecord = { path: pickedPath('bbb', 'new.png'), blob: new Uint8Array([2]), keptAt: 10 * DAY - 1000 };
    const old: PickedRecord = { path: pickedPath('ccc', 'old.png'), blob: new Uint8Array([3]), keptAt: 0 };
    const { keep, letGo } = sortKept([named, recent, old], ini(named.path), 10 * DAY);
    expect(keep.map((r) => r.path)).toEqual([named.path, recent.path]);
    expect(letGo.map((r) => r.path)).toEqual([old.path]);
  });

  it('finds the file by its folder, however the settings file writes its name', () => {
    const r: PickedRecord = { path: pickedPath('aaa', 'pão.png'), blob: new Uint8Array([1]), keptAt: 0 };
    expect(sortKept([r], ini(`${PICKED_DIR}/aaa/p\\xe3o.png`), 10 * DAY).keep).toHaveLength(1);
  });

  it('keeps the file picked, under the path the app is given, and gives it back at the next start', async () => {
    const store = memoryStore();
    let settings = '';
    let clock = 5 * DAY;
    const picked = createPickedFiles({ store, settingsText: () => settings, now: () => clock, log: quiet });
    const file = new File([new Uint8Array([137, 80, 78, 71])], 'paper5.png', { type: 'image/png' });
    const path = await picked.keep(file, 'id1');
    expect(path).toBe(`${PICKED_DIR}/id1/paper5.png`);
    expect(store.records.get(path)?.keptAt).toBe(5 * DAY);

    // OK in Preferences wrote the path into MuseScore4.ini; days later, the next visit
    settings = ini(path);
    clock = 30 * DAY;
    const files = await createPickedFiles({ store, settingsText: () => settings, now: () => clock, log: quiet }).load();
    expect(files.map((f) => f.path)).toEqual([path]);
    expect([...files[0].data]).toEqual([137, 80, 78, 71]);

    // Another image picked, or Reset appearance to default: the old one is let go
    settings = '';
    expect(await createPickedFiles({ store, settingsText: () => settings, now: () => clock, log: quiet }).load()).toEqual([]);
    expect(store.records.size).toBe(0);
  });

  it('gives the path even when the browser keeps nothing (the file lasts for the visit)', async () => {
    const store = { list: async () => [], put: async () => { throw new Error('blocked'); }, delete: async () => {} };
    const picked = createPickedFiles({ store, log: quiet });
    expect(await picked.keep(new File([new Uint8Array([1])], 'a.png'), 'x')).toBe(`${PICKED_DIR}/x/a.png`);
  });

  it('writes the files back into the file system, with their folders', () => {
    const dirs: string[] = [];
    const files = new Map<string, Uint8Array>();
    const FS = {
      mkdir: (p: string) => {
        dirs.push(p);
      },
      writeFile: (p: string, d: Uint8Array) => {
        files.set(p, d);
      },
    };
    const path = pickedPath('id1', 'a.png');
    expect(writePicked(FS, [{ path, data: new Uint8Array([1, 2]) }])).toEqual([path]);
    expect(dirs).toEqual(['/files', '/files/data', '/files/data/picked', '/files/data/picked/id1']);
    expect([...files.get(path)!]).toEqual([1, 2]);
  });
});

describe('the browser\'s picker', () => {
  it('asks Chrome\'s picker with the filter, starting in Pictures, with "All files" kept', async () => {
    let asked: unknown = null;
    const file = new File([new Uint8Array([1])], 'wood.jpg');
    const win = {
      showOpenFilePicker: async (options: unknown) => {
        asked = options;
        return [{ getFile: async () => file }];
      },
    };
    const picked = await pickFile({ win, filters: IMAGE_FILTER, pickWithInput: async () => null });
    expect(picked?.file).toBe(file);
    expect(asked).toEqual({
      types: [{ description: 'Images', accept: { 'image/*': ['.jpg', '.jpeg', '.png', '.bmp', '.tif', '.tiff'] } }],
      excludeAcceptAllOption: false, id: 'app-file', startIn: 'pictures',
    });
  });

  it('asks for a style file (Preferences > Score and Import, item 2e3d) with only the field\'s filter, as the real dialog', async () => {
    const STYLE_FILTER = ['MuseScore style file (*.mss)'];
    expect(isScoreFilter(STYLE_FILTER)).toBe(false);
    expect(isScoreFieldFilter(STYLE_FILTER)).toBe(false);
    let asked: unknown = null;
    const file = new File([new Uint8Array([1])], 'MuseJazz.mss');
    const win = {
      showOpenFilePicker: async (options: unknown) => {
        asked = options;
        return [{ getFile: async () => file }];
      },
    };
    const picked = await pickFile({ win, filters: STYLE_FILTER, pickWithInput: async () => null });
    expect(picked?.file).toBe(file);
    expect(asked).toEqual({
      types: [{ description: 'MuseScore style file', accept: { 'application/octet-stream': ['.mss'] } }],
      excludeAcceptAllOption: true, id: 'app-file', startIn: 'documents',
    });
    // Item 2e5b2: Format > Load style, its dialog in the Styles folder, a folder of the computer the page keeps
    const styles = { kind: 'directory', name: 'Styles' };
    await pickFile({ win, filters: STYLE_FILTER, pickWithInput: async () => null, startIn: styles });
    expect((asked as { startIn: unknown }).startIn).toBe(styles);
  });

  it('gives nothing when the user cancels', async () => {
    const win = {
      showOpenFilePicker: async () => {
        throw Object.assign(new Error('cancelled'), { name: 'AbortError' });
      },
    };
    expect(await pickFile({ win, filters: IMAGE_FILTER, pickWithInput: async () => null })).toBeNull();
  });

  it('uses a file input where there is no showOpenFilePicker (Firefox, Safari), with the suffixes', async () => {
    let accept: string[] = [];
    const file = new File([new Uint8Array([1])], 'wood.png');
    const picked = await pickFile({ win: {}, filters: IMAGE_FILTER, pickWithInput: async (a) => {
      accept = a;
      return file;
    } });
    expect(picked?.file).toBe(file);
    expect(accept).toEqual(['.jpg', '.jpeg', '.png', '.bmp', '.tif', '.tiff']);
  });
});
