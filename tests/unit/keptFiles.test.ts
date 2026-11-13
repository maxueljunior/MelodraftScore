import { describe, expect, it } from 'vitest';
import {
  BINARY_MARK,
  EXTENSIONS_CONFIG_JSON,
  MIDI_MAPPINGS_XML,
  SHORTCUTS_XML,
  STORAGE_PREFIX,
  WORKSPACES_DIR,
  keepFiles,
  restoreKeptFiles,
  saveKeptFiles,
} from '../../tools/engine-probe/overlay/src/web/appjs/distr/keptfiles.js';
import { RECENT_FILES_JSON } from '../../tools/engine-probe/overlay/src/web/appjs/distr/keptscores.js';

// The settings file of the WebAssembly version, kept in localStorage between visits (item 1f).
// The fake file system has the calls of Emscripten's FS that keptfiles.js uses; QSettings writes
// through them as below (a temporary file, closed, then renamed over MuseScore4.ini).

const DIR = '/home/web_user/.config/MuseScore';
const INI = `${DIR}/MuseScore4.ini`;
const DEFAULT_MWS = `${WORKSPACES_DIR}/Default.mws`;
const TABLET_MWS = `${WORKSPACES_DIR}/Tablet.mws`;
const DIR_MODE = 0o040000;
const FILE_MODE = 0o100000;

function fakeFS() {
  const dirs = new Set(['/', '/home', '/home/web_user']);
  const files = new Map<string, string | Uint8Array>();
  const parent = (p: string) => p.slice(0, p.lastIndexOf('/')) || '/';
  const fs = {
    dirs,
    files,
    mkdir(p: string) {
      if (dirs.has(p) || !dirs.has(parent(p))) throw new Error('EEXIST or ENOENT');
      dirs.add(p);
    },
    writeFile(p: string, text: string | Uint8Array) {
      if (!dirs.has(parent(p))) throw new Error('ENOENT');
      files.set(p, text);
      fs.close({ path: p });
    },
    readFile(p: string, _opts?: { encoding: string }) {
      if (!files.has(p)) throw new Error('ENOENT');
      return files.get(p)! as any;
    },
    readdir(p: string) {
      if (!dirs.has(p)) throw new Error('ENOENT');
      const names = [...dirs, ...files.keys()].filter((x) => x !== p && parent(x) === p).map((x) => x.slice(p.length + 1));
      return ['.', '..', ...names];
    },
    stat(p: string) {
      if (dirs.has(p)) return { mode: DIR_MODE };
      if (files.has(p)) return { mode: FILE_MODE };
      throw new Error('ENOENT');
    },
    isDir: (mode: number) => (mode & 0o170000) === DIR_MODE,
    isFile: (mode: number) => (mode & 0o170000) === FILE_MODE,
    close(_stream: { path: string }) {},
    rename(from: string, to: string) {
      files.set(to, files.get(from)!);
      files.delete(from);
    },
    unlink(p: string) {
      files.delete(p);
    },
  };
  return fs;
}

function fakeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, String(v)); },
    removeItem: (k: string) => { map.delete(k); },
    clear: () => map.clear(),
  };
}

// What QSettings does on sync: lock, write a temporary file, rename it over the file, unlock.
function qsettingsWrite(fs: ReturnType<typeof fakeFS>, text: string) {
  for (const d of ['/home/web_user/.config', DIR]) if (!fs.dirs.has(d)) fs.mkdir(d);
  fs.writeFile(`${INI}.lock`, '');
  fs.writeFile(`${INI}.Ab12Cd`, text);
  fs.rename(`${INI}.Ab12Cd`, INI);
  fs.unlink(`${INI}.lock`);
}

describe('settings kept between visits', () => {
  it('keeps the file the app writes, without the lock file, once the write is over', () => {
    const fs = fakeFS();
    const storage = fakeStorage();
    const queued: (() => void)[] = [];
    keepFiles(fs, storage, { schedule: (fn) => queued.push(fn), win: null });
    qsettingsWrite(fs, '[application]\nplayback\\countInEnabled=true\n');
    expect(queued).toHaveLength(1); // one copy for the whole write
    expect(storage.length).toBe(0);
    queued.shift()!();
    expect(storage.length).toBe(1);
    expect(storage.getItem(STORAGE_PREFIX + INI)).toBe('[application]\nplayback\\countInEnabled=true\n');
  });

  it('puts the file back before the app starts, on the next visit', () => {
    const storage = fakeStorage();
    storage.setItem(STORAGE_PREFIX + INI, '[application]\nplayback\\metronomeEnabled=true\n');
    storage.setItem('unrelated', 'x');
    const fs = fakeFS();
    expect(restoreKeptFiles(fs, storage)).toEqual([INI]);
    expect(fs.readFile(INI)).toBe('[application]\nplayback\\metronomeEnabled=true\n');
    expect(fs.dirs.has(DIR)).toBe(true);
  });

  it('ignores files outside the kept directories', () => {
    const fs = fakeFS();
    const storage = fakeStorage();
    const queued: (() => void)[] = [];
    keepFiles(fs, storage, { schedule: (fn) => queued.push(fn), win: null });
    fs.mkdir('/tmp');
    fs.writeFile('/tmp/score.mscz', 'data');
    expect(queued).toHaveLength(0);
    storage.setItem(`${STORAGE_PREFIX}/tmp/x`, 'old');
    expect(restoreKeptFiles(fs, storage)).toEqual([]);
  });

  it('forgets the file when the app removes it, as a reset of the preferences does', () => {
    const fs = fakeFS();
    const storage = fakeStorage();
    qsettingsWrite(fs, '[application]\nx=1\n');
    saveKeptFiles(fs, storage);
    fs.unlink(INI);
    expect(saveKeptFiles(fs, storage)).toEqual({ written: [], removed: [INI] });
    expect(storage.length).toBe(0);
  });

  it('writes nothing when the file did not change', () => {
    const fs = fakeFS();
    const storage = fakeStorage();
    qsettingsWrite(fs, '[application]\nx=1\n');
    expect(saveKeptFiles(fs, storage).written).toEqual([INI]);
    expect(saveKeptFiles(fs, storage).written).toEqual([]);
  });

  it('keeps the list of recent files too, a single file outside the settings directory (item 2b)', () => {
    const fs = fakeFS();
    const storage = fakeStorage();
    const json = RECENT_FILES_JSON;
    let dir = '';
    for (const part of json.split('/').slice(1, -1)) {
      dir += `/${part}`;
      if (!fs.dirs.has(dir)) fs.mkdir(dir);
    }
    fs.writeFile(json, '["/mu/files/a1/Song.mscz"]');
    fs.writeFile(`${dir}/other.txt`, 'not kept');
    expect(saveKeptFiles(fs, storage).written).toEqual([json]);
    const next = fakeFS();
    expect(restoreKeptFiles(next, storage)).toEqual([json]);
    expect(next.readFile(json)).toBe('["/mu/files/a1/Song.mscz"]');
  });

  it("takes another tab's copy into the file system, without copying it back", () => {
    const fs = fakeFS();
    const storage = fakeStorage();
    const queued: (() => void)[] = [];
    let onStorage: ((e: { key: string | null; newValue: string | null }) => void) | null = null;
    const win = { addEventListener: (type: string, fn: typeof onStorage) => { if (type === 'storage') onStorage = fn; } };
    keepFiles(fs, storage, { schedule: (fn) => queued.push(fn), win });
    onStorage!({ key: STORAGE_PREFIX + INI, newValue: '[application]\nfromOtherTab=true\n' });
    expect(fs.readFile(INI)).toBe('[application]\nfromOtherTab=true\n');
    expect(queued).toHaveLength(0);
    onStorage!({ key: STORAGE_PREFIX + INI, newValue: null });
    expect(fs.files.has(INI)).toBe(false);
  });

  it('keeps the workspaces, zip files, byte for byte (item 2f6)', () => {
    const fs = fakeFS();
    const storage = fakeStorage();
    const queued: (() => void)[] = [];
    keepFiles(fs, storage, { schedule: (fn) => queued.push(fn), win: null });
    for (const d of ['/files', '/files/data', WORKSPACES_DIR]) fs.mkdir(d);
    const bytes = new Uint8Array(70000);
    for (let i = 0; i < bytes.length; ++i) bytes[i] = (i * 7) % 256; // every byte, NUL and 0xFF too
    fs.writeFile(DEFAULT_MWS, bytes);
    expect(queued).toHaveLength(1);
    queued.shift()!();
    const kept = storage.getItem(STORAGE_PREFIX + DEFAULT_MWS)!;
    expect(kept.startsWith(BINARY_MARK)).toBe(true);

    const next = fakeFS();
    expect(restoreKeptFiles(next, storage)).toEqual([DEFAULT_MWS]);
    expect(Array.from(next.readFile(DEFAULT_MWS) as Uint8Array)).toEqual(Array.from(bytes));
  });

  it('forgets a workspace the app removed (Edit workspaces, the delete button)', () => {
    const fs = fakeFS();
    const storage = fakeStorage();
    for (const d of ['/files', '/files/data', WORKSPACES_DIR]) fs.mkdir(d);
    fs.writeFile(DEFAULT_MWS, new Uint8Array([0x50, 0x4b, 3, 4]));
    fs.writeFile(TABLET_MWS, new Uint8Array([0x50, 0x4b, 3, 4, 0]));
    expect(saveKeptFiles(fs, storage).written).toHaveLength(2);
    fs.unlink(TABLET_MWS);
    expect(saveKeptFiles(fs, storage)).toEqual({ written: [], removed: [TABLET_MWS] });
  });

  it('keeps the MIDI mappings file, as text, and forgets it when Reset preferences removes it (item 2e4c)', () => {
    const fs = fakeFS();
    const storage = fakeStorage();
    const queued: (() => void)[] = [];
    keepFiles(fs, storage, { schedule: (fn) => queued.push(fn), win: null });
    for (const d of ['/files', '/files/data']) fs.mkdir(d);
    const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<MidiMapping>\n  <Event>\n    <key>play</key>\n'
      + '    <EventType>1</EventType>\n    <EventValue>60</EventValue>\n    </Event>\n  </MidiMapping>\n';
    fs.writeFile(MIDI_MAPPINGS_XML, xml);
    expect(MIDI_MAPPINGS_XML).toBe('/files/data/midi_mappings.xml');
    expect(queued).toHaveLength(1);
    queued.shift()!();
    expect(storage.getItem(STORAGE_PREFIX + MIDI_MAPPINGS_XML)).toBe(xml);

    const next = fakeFS();
    expect(restoreKeptFiles(next, storage)).toEqual([MIDI_MAPPINGS_XML]);
    expect(next.readFile(MIDI_MAPPINGS_XML)).toBe(xml);

    fs.unlink(MIDI_MAPPINGS_XML);
    queued.shift()!();
    expect(storage.getItem(STORAGE_PREFIX + MIDI_MAPPINGS_XML)).toBeNull();
  });

  it('keeps the shortcuts file, as text, puts it back before the app starts, and forgets it when Reset preferences removes it (item 2e5a)', () => {
    const fs = fakeFS();
    const storage = fakeStorage();
    const queued: (() => void)[] = [];
    keepFiles(fs, storage, { schedule: (fn) => queued.push(fn), win: null });
    for (const d of ['/files', '/files/data']) fs.mkdir(d);
    const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<Shortcuts>\n  <SC>\n    <key>flip</key>\n'
      + '    <seq>Ctrl+Alt+K</seq>\n    </SC>\n  </Shortcuts>\n';
    fs.writeFile(SHORTCUTS_XML, xml);
    expect(SHORTCUTS_XML).toBe('/files/data/shortcuts.xml');
    expect(queued).toHaveLength(1);
    queued.shift()!();
    expect(storage.getItem(STORAGE_PREFIX + SHORTCUTS_XML)).toBe(xml);

    const next = fakeFS();
    expect(restoreKeptFiles(next, storage)).toEqual([SHORTCUTS_XML]);
    expect(next.readFile(SHORTCUTS_XML)).toBe(xml);

    fs.unlink(SHORTCUTS_XML);
    queued.shift()!();
    expect(storage.getItem(STORAGE_PREFIX + SHORTCUTS_XML)).toBeNull();
  });

  it('keeps the plugins\' configuration file (which plugins are enabled), as text, and puts it back before the app starts (item 2i4)', () => {
    const fs = fakeFS();
    const storage = fakeStorage();
    const queued: (() => void)[] = [];
    keepFiles(fs, storage, { schedule: (fn) => queued.push(fn), win: null });
    for (const d of ['/files', '/files/data', '/files/data/extensions']) fs.mkdir(d);
    const json = '[\n    {\n        "actions": [\n            {\n                "code": "main",\n                "exec_point": "manually"\n'
      + '            }\n        ],\n        "uri": "musescore://extensions/colornotes"\n    }\n]\n';
    fs.writeFile(EXTENSIONS_CONFIG_JSON, json);
    expect(EXTENSIONS_CONFIG_JSON).toBe('/files/data/extensions/config.json');
    expect(queued).toHaveLength(1);
    queued.shift()!();
    expect(storage.getItem(STORAGE_PREFIX + EXTENSIONS_CONFIG_JSON)).toBe(json);

    const next = fakeFS();
    expect(restoreKeptFiles(next, storage)).toEqual([EXTENSIONS_CONFIG_JSON]);
    expect(next.readFile(EXTENSIONS_CONFIG_JSON)).toBe(json);
  });

  it('keeps no other file of the app\'s data folder (only the workspaces, the MIDI mappings, the shortcuts and the plugins\' configuration), nor an exported one', () => {
    const fs = fakeFS();
    const storage = fakeStorage();
    for (const d of ['/files', '/files/data', '/files/data/extensions', '/interactive', '/interactive/shortcuts-export']) fs.mkdir(d);
    fs.writeFile('/files/data/other.xml', 'x');
    fs.writeFile('/files/data/extensions/other.json', 'v');
    fs.writeFile('/interactive/shortcuts-export/shortcuts.xml', 'z');
    fs.writeFile(MIDI_MAPPINGS_XML, 'y');
    fs.writeFile(SHORTCUTS_XML, 'w');
    fs.writeFile(EXTENSIONS_CONFIG_JSON, 'u');
    expect(saveKeptFiles(fs, storage).written).toEqual([MIDI_MAPPINGS_XML, SHORTCUTS_XML, EXTENSIONS_CONFIG_JSON]);
  });
});
