import { describe, expect, it } from 'vitest';
import {
  COMPUTER_DIR,
  LET_GO_AFTER_MS,
  START_KINDS,
  computerFolderPath,
  createComputerFolders,
  kindOfPath,
  namedInSettings,
  readFolder,
  safeName,
  signatureOf,
  openProjectsDir,
  settingOf,
  sortKeptFolders,
  unescapeIni,
  writeFolder,
  type FolderFS,
  type FolderHandle,
  type FolderRecord,
} from '../../tools/engine-probe/overlay/src/web/appjs/distr/computerfolders.js';

// The folders of the computer chosen in Preferences > Folders in the WebAssembly version (item 2e5b1: Templates and
// Plugins). The page asks the browser's folder picker, reads what the app reads of the folder into the app's file system
// under /computer/<kind>/<name>, keeps the folder's handle, and reads it again at each visit, asking the user first when
// the browser wants that.

const DAY = LET_GO_AFTER_MS;
const bytes = (s: string) => new TextEncoder().encode(s);
const text = (b: Uint8Array) => new TextDecoder().decode(b);

type Tree = { [name: string]: string | Tree };

// A stand-in for a FileSystemDirectoryHandle over a tree of names; permission is what the test says
function folder(name: string, tree: Tree, permission = { query: 'granted', request: 'granted' }): FolderHandle & { permission: typeof permission; asked: number } {
  const handle = {
    kind: 'directory' as const,
    name,
    permission,
    asked: 0,
    async *values() {
      for (const [n, v] of Object.entries(tree)) {
        if (typeof v === 'string') {
          const data = bytes(v);
          yield { kind: 'file' as const, name: n, getFile: async () => ({ size: data.length, arrayBuffer: async () => data.buffer.slice(0) as ArrayBuffer }) };
        } else {
          yield folder(n, v, permission);
        }
      }
    },
    async queryPermission() {
      return handle.permission.query;
    },
    async requestPermission() {
      handle.asked++;
      if (handle.permission.request === 'throw') throw new DOMException('no click', 'SecurityError');
      handle.permission.query = handle.permission.request;
      return handle.permission.request;
    },
  };
  return handle;
}

// A stand-in for Emscripten's FS: paths to file contents, and the folders made
function memoryFS(): FolderFS & { files: Map<string, Uint8Array>; dirs: Set<string> } {
  const files = new Map<string, Uint8Array>();
  const dirs = new Set<string>(['/']);
  const DIR = 0o40000;
  return {
    files,
    dirs,
    mkdir(p) {
      if (dirs.has(p)) throw new Error('EEXIST');
      dirs.add(p);
    },
    writeFile(p, d) {
      files.set(p, d);
    },
    stat(p) {
      if (dirs.has(p)) return { mode: DIR };
      if (files.has(p)) return { mode: 0o100000 };
      throw new Error('ENOENT');
    },
    isDir: (mode) => (mode & DIR) === DIR,
    readdir(p) {
      const names = new Set<string>();
      for (const k of [...files.keys(), ...dirs]) if (k.startsWith(p + '/')) names.add(k.slice(p.length + 1).split('/')[0]);
      return ['.', '..', ...names];
    },
    unlink(p) {
      files.delete(p);
    },
    rmdir(p) {
      dirs.delete(p);
    },
  };
}

function memoryStore(initial: FolderRecord[] = []) {
  const records = new Map(initial.map((r) => [r.path, r]));
  return {
    records,
    list: async () => [...records.values()],
    put: async (r: FolderRecord) => {
      records.set(r.path, r);
    },
    delete: async (path: string) => {
      records.delete(path);
    },
  };
}

const quiet = { warn: () => {}, log: () => {} };
const PLUGINS = { 'My Note Names': { 'mynotenames.qml': 'import MuseScore 3.0\nMuseScore {}', 'note.png': 'png' }, '.git': { config: 'x' } };
const INI = (plugins: string) => `[application]\npaths\\myPlugins=${plugins}\n`;

describe('the path the app is given', () => {
  it('is /computer/<kind>/<the folder\'s name>, with no slash from the name', () => {
    expect(computerFolderPath('plugins', 'My Plugins')).toBe('/computer/plugins/My Plugins');
    expect(computerFolderPath('templates', 'a/b')).toBe('/computer/templates/a_b');
    expect(safeName('..')).toBe('folder');
    expect(kindOfPath('/computer/templates/x')).toBe('templates');
    expect(kindOfPath('/home/web_user/Documents/MuseScore4/Templates')).toBe(null);
    expect(COMPUTER_DIR).toBe('/computer');
  });

  it('is found in MuseScore4.ini as the app wrote it, also with Qt\'s escapes, and not as the start of a longer path', () => {
    expect(unescapeIni('paths\\myPlugins=/computer/plugins/M\\xfasica')).toBe('paths\\myPlugins=/computer/plugins/Música');
    expect(namedInSettings('/computer/plugins/Música', 'paths\\myPlugins=/computer/plugins/M\\xfasica\n')).toBe(true);
    expect(namedInSettings('/computer/plugins/A', INI('/computer/plugins/A'))).toBe(true);
    expect(namedInSettings('/computer/plugins/A', INI('/computer/plugins/AB'))).toBe(false);
    expect(namedInSettings('/computer/plugins/A, B', '[application]\npaths\\myPlugins="/computer/plugins/A, B"\n')).toBe(true);
    expect(namedInSettings('/computer/plugins/A', '')).toBe(false);
  });
});

describe('reading a folder', () => {
  it('reads every file at any depth but the hidden ones, sorted by path', async () => {
    const result = await readFolder(folder('Plugins', PLUGINS));
    expect(result.files.map((f) => f.path)).toEqual(['My Note Names/mynotenames.qml', 'My Note Names/note.png']);
    expect(text(result.files[0].data!)).toContain('MuseScore {}');
    expect(result.skipped).toBe(0);
  });

  it('stops at the limits, and counts what it left out', async () => {
    const result = await readFolder(folder('Docs', { a: '1234', b: '5678', c: { d: { e: 'deep' } } }), { files: 10, bytes: 6, depth: 1 });
    expect(result.files.map((f) => f.path)).toEqual(['a']);
    expect(result.skipped).toBe(2);
  });

  it('writes the files at the folder\'s path, in place of what was there', () => {
    const FS = memoryFS();
    writeFolder(FS, '/computer/plugins/P', [{ path: 'old.qml', data: bytes('old') }]);
    const n = writeFolder(FS, '/computer/plugins/P', [{ path: 'sub/new.qml', data: bytes('new') }]);
    expect(n).toBe(1);
    expect([...FS.files.keys()]).toEqual(['/computer/plugins/P/sub/new.qml']);
    expect(FS.dirs.has('/computer/plugins/P/sub')).toBe(true);
  });
});

describe('which kept folders stay', () => {
  const now = 10 * DAY;
  const rec = (path: string, kind: string, keptAt: number) => ({ path, kind, handle: folder('x', {}), keptAt });

  it('keeps the newest of each kind, the ones the settings name and the recent ones; lets the others go', () => {
    const old = rec('/computer/plugins/Old', 'plugins', now - 5 * DAY);
    const named = rec('/computer/plugins/Named', 'plugins', now - 4 * DAY);
    const newest = rec('/computer/plugins/New', 'plugins', now - 3 * DAY);
    const recent = rec('/computer/templates/T1', 'templates', now - 1000);
    const newestT = rec('/computer/templates/T2', 'templates', now - 500);
    const { keep, letGo } = sortKeptFolders([old, named, newest, recent, newestT], INI('/computer/plugins/Named'), now);
    expect(keep.map((r) => r.path)).toEqual(['/computer/plugins/Named', '/computer/plugins/New', '/computer/templates/T1', '/computer/templates/T2']);
    expect(letGo.map((r) => r.path)).toEqual(['/computer/plugins/Old']);
  });
});

describe('the page\'s folders', () => {
  it('a folder button picks a folder: read into the app\'s file system, kept, and its path given to the app', async () => {
    const FS = memoryFS();
    const store = memoryStore();
    const asked: unknown[] = [];
    const win = { showDirectoryPicker: async (options: unknown) => (asked.push(options), folder('My Plugins', PLUGINS)) };
    const folders = createComputerFolders({ store, win, fs: () => FS, now: () => 5, log: quiet });
    expect(await folders.pick('plugins')).toBe('/computer/plugins/My Plugins');
    expect(asked).toEqual([{ id: 'folders-plugins', mode: 'read', startIn: 'documents' }]);
    expect(text(FS.files.get('/computer/plugins/My Plugins/My Note Names/mynotenames.qml')!)).toContain('MuseScore');
    expect([...store.records.values()].map((r) => [r.path, r.kind, r.name, r.keptAt])).toEqual([['/computer/plugins/My Plugins', 'plugins', 'My Plugins', 5]]);
    // The next pick of that kind starts in that folder
    await folders.pick('plugins');
    expect((asked[1] as { startIn: { name: string } }).startIn.name).toBe('My Plugins');
  });

  it('item 2e5b3a: Instruments and score orders, and Musical symbol fonts, are read as the plugins are, and again at a later start', async () => {
    const FS = memoryFS();
    const store = memoryStore();
    const fonts: Tree = { Leipzig: { 'Leipzig.otf': 'otf', 'leipzig_metadata.json': '{}' } };
    let next = folder('Instruments', { 'My Instruments.xml': '<museScore/>' });
    const asked: { id: string }[] = [];
    const win = { showDirectoryPicker: async (options: { id: string }) => (asked.push(options), next) };
    const folders = createComputerFolders({ store, win, fs: () => FS, now: () => 5, log: quiet });
    expect(await folders.pick('instruments')).toBe('/computer/instruments/Instruments');
    next = folder('MusicFonts', fonts);
    expect(await folders.pick('musicfonts')).toBe('/computer/musicfonts/MusicFonts');
    expect(asked.map((o) => o.id)).toEqual(['folders-instruments', 'folders-musicfonts']);
    expect([...FS.files.keys()].sort()).toEqual([
      '/computer/instruments/Instruments/My Instruments.xml',
      '/computer/musicfonts/MusicFonts/Leipzig/Leipzig.otf',
      '/computer/musicfonts/MusicFonts/Leipzig/leipzig_metadata.json',
    ]);
    // The next visit: both read before the app starts, by the keys the real app writes
    const ini = '[application]\npaths\\userInstruments=/computer/instruments/Instruments\npaths\\myMusicFonts=/computer/musicfonts/MusicFonts\n';
    const later = createComputerFolders({ store, settingsText: () => ini, now: () => 6, log: quiet });
    expect(await later.load()).toEqual({ loaded: ['/computer/instruments/Instruments', '/computer/musicfonts/MusicFonts'], pending: [] });
    const FS2 = memoryFS();
    expect(later.writeLoaded(FS2)).toEqual(['/computer/instruments/Instruments (1 files)', '/computer/musicfonts/MusicFonts (2 files)']);
  });

  it('picks nothing when cancelled, for a folder it doesn\'t read yet, and in a browser without the folder picker', async () => {
    const store = memoryStore();
    const cancel = { showDirectoryPicker: async () => { throw new DOMException('cancelled', 'AbortError'); } };
    expect(await createComputerFolders({ store, win: cancel, log: quiet }).pick('templates')).toBe('');
    let shown = false;
    // Item 2e5b3b: the SoundFonts row (several folders, a dialog of its own) is not read yet
    const win = { showDirectoryPicker: async () => { shown = true; return folder('SoundFonts', {}); } };
    expect(await createComputerFolders({ store, win, log: quiet }).pick('soundfonts')).toBe('');
    expect(shown).toBe(false);
    expect(await createComputerFolders({ store, win: {}, log: quiet }).pick('plugins')).toBe('');
    expect(store.records.size).toBe(0);
  });

  it('at a later start, a kept folder the settings name is read again before the app starts, as it is then', async () => {
    const tree: Tree = { 'a.qml': 'MuseScore {}' };
    const handle = folder('P', tree);
    const store = memoryStore([{ path: '/computer/plugins/P', kind: 'plugins', name: 'P', handle, keptAt: 1 }]);
    tree['b.qml'] = 'MuseScore { }';
    const folders = createComputerFolders({ store, settingsText: () => INI('/computer/plugins/P'), now: () => 2 * DAY, log: quiet });
    expect(await folders.load()).toEqual({ loaded: ['/computer/plugins/P'], pending: [] });
    const FS = memoryFS();
    expect(folders.writeLoaded(FS)).toEqual(['/computer/plugins/P (2 files)']);
    expect([...FS.files.keys()].sort()).toEqual(['/computer/plugins/P/a.qml', '/computer/plugins/P/b.qml']);
  });

  it('a kept folder the settings don\'t name is not read, nor asked for', async () => {
    const handle = folder('P', { 'a.qml': 'x' }, { query: 'prompt', request: 'granted' });
    const store = memoryStore([{ path: '/computer/plugins/P', kind: 'plugins', handle, keptAt: 1 }]);
    const folders = createComputerFolders({ store, settingsText: () => INI('/home/web_user/Documents/MuseScore4/Plugins'), log: quiet });
    expect(await folders.load()).toEqual({ loaded: [], pending: [] });
    expect(store.records.size).toBe(1); // the newest plugins folder stays, for where the next pick starts
  });

  it('when the browser asks first, the folder waits for the page\'s button, and is read once allowed', async () => {
    const handle = folder('P', { 'a.qml': 'x' }, { query: 'prompt', request: 'granted' });
    const store = memoryStore([{ path: '/computer/plugins/P', kind: 'plugins', handle, keptAt: 1 }]);
    const FS = memoryFS();
    const folders = createComputerFolders({ store, fs: () => FS, settingsText: () => INI('/computer/plugins/P'), log: quiet });
    expect(await folders.load()).toEqual({ loaded: [], pending: ['/computer/plugins/P'] });
    expect(folders.pending()).toEqual(['/computer/plugins/P']);
    expect(await folders.allow()).toEqual({ read: ['/computer/plugins/P (1 files)'], refused: [], waiting: [] });
    expect(handle.asked).toBe(1);
    expect(FS.files.has('/computer/plugins/P/a.qml')).toBe(true);
    expect(folders.pending()).toEqual([]);
  });

  it('a folder refused is not read; one the browser wants another click for keeps waiting', async () => {
    const refused = folder('R', { 'a.qml': 'x' }, { query: 'prompt', request: 'denied' });
    const later = folder('T', { 'a.mscz': 'x' }, { query: 'prompt', request: 'throw' });
    const store = memoryStore([
      { path: '/computer/plugins/R', kind: 'plugins', handle: refused, keptAt: 1 },
      { path: '/computer/templates/T', kind: 'templates', handle: later, keptAt: 1 },
    ]);
    const FS = memoryFS();
    const ini = '[application]\npaths\\myPlugins=/computer/plugins/R\npaths\\myTemplates=/computer/templates/T\n';
    const folders = createComputerFolders({ store, fs: () => FS, settingsText: () => ini, log: quiet });
    await folders.load();
    expect(await folders.allow()).toEqual({ read: [], refused: ['/computer/plugins/R'], waiting: ['/computer/templates/T'] });
    expect(FS.files.size).toBe(0);
    expect(folders.pending()).toEqual(['/computer/templates/T']);
  });

  it('a kept folder that is gone leaves the app an empty folder, and the start goes on', async () => {
    const gone = { kind: 'directory' as const, name: 'G', async *values() { throw new DOMException('gone', 'NotFoundError'); }, queryPermission: async () => 'granted' };
    const store = memoryStore([{ path: '/computer/templates/G', kind: 'templates', handle: gone, keptAt: 1 }]);
    const folders = createComputerFolders({ store, settingsText: () => 'paths\\myTemplates=/computer/templates/G', log: quiet });
    expect(await folders.load()).toEqual({ loaded: [], pending: [] });
  });

  it('when the page comes back, a folder changed since is read again, without the app being told; one unchanged is not', async () => {
    const plugins: Tree = { 'a.qml': 'MuseScore {}' };
    const templates: Tree = { 'T.mscz': 'x' };
    const FS = memoryFS();
    let next = folder('P', plugins);
    const win = { showDirectoryPicker: async () => next };
    const folders = createComputerFolders({ store: memoryStore(), win, fs: () => FS, log: quiet });
    await folders.pick('plugins');
    next = folder('T', templates);
    await folders.pick('templates');
    expect(await folders.refresh()).toEqual([]);
    // A plugin added and the template changed in the system's file manager
    plugins['b.qml'] = 'MuseScore { }';
    templates['T.mscz'] = 'xy';
    expect(await folders.refresh()).toEqual(['/computer/plugins/P (2 files)', '/computer/templates/T (1 files)']);
    expect(FS.files.has('/computer/plugins/P/b.qml')).toBe(true);
    expect(text(FS.files.get('/computer/templates/T/T.mscz')!)).toBe('xy');
    // A plugin removed
    delete plugins['a.qml'];
    expect(await folders.refresh()).toEqual(['/computer/plugins/P (1 files)']);
    expect(FS.files.has('/computer/plugins/P/a.qml')).toBe(false);
    expect(await folders.refresh()).toEqual([]);
  });

  it('when the page comes back, a folder gone leaves an empty folder once, and one the browser now asks for is left as it is', async () => {
    const tree: Tree = { 'a.mscz': 'x' };
    const handle = folder('T', tree);
    const FS = memoryFS();
    const folders = createComputerFolders({ store: memoryStore(), win: { showDirectoryPicker: async () => handle }, fs: () => FS, log: quiet });
    await folders.pick('templates');
    handle.permission.query = 'prompt';
    tree['b.mscz'] = 'y';
    expect(await folders.refresh()).toEqual([]);
    handle.permission.query = 'granted';
    handle.values = async function* () {
      throw new DOMException('gone', 'NotFoundError');
    };
    expect(await folders.refresh()).toEqual(['/computer/templates/T (0 files)']);
    expect(FS.files.size).toBe(0);
    expect(FS.dirs.has('/computer/templates/T')).toBe(true);
    expect(await folders.refresh()).toEqual([]);
  });

  it("what a folder held: each file's path, size and time", async () => {
    const result = await readFolder(folder('P', PLUGINS), undefined, { contents: false });
    expect(result.files.map((f) => f.data)).toEqual([null, null]);
    expect(signatureOf(result.files)).toBe('My Note Names/mynotenames.qml\t33\t\nMy Note Names/note.png\t3\t');
  });

  it('IndexedDB blocked: nothing kept, the start goes on', async () => {
    const store = { list: async () => { throw new Error('blocked'); }, put: async () => { throw new Error('blocked'); }, delete: async () => {} };
    const FS = memoryFS();
    const win = { showDirectoryPicker: async () => folder('T', { 'a.mscz': 'x' }) };
    const folders = createComputerFolders({ store, win, fs: () => FS, log: quiet });
    expect(await folders.load()).toEqual({ loaded: [], pending: [] });
    expect(await folders.pick('templates')).toBe('/computer/templates/T');
    expect(FS.files.has('/computer/templates/T/a.mscz')).toBe(true);
  });
});

// Item 2e5b2: Scores and Styles, the folders where the app's file dialogs start. The page doesn't read them; it keeps the
// folder's handle and the browser's pickers start there when the app's dialog would (startIn with the handle).
describe('the folders where the dialogs start (Scores, Styles)', () => {
  it('a folder button picks one: kept and its path given to the app, nothing read', async () => {
    const FS = memoryFS();
    const store = memoryStore();
    const asked: unknown[] = [];
    let read = 0;
    const scores = folder('My Scores', { 'a.mscz': 'x' });
    const values = scores.values.bind(scores);
    scores.values = () => (read++, values());
    const win = { showDirectoryPicker: async (options: unknown) => (asked.push(options), scores) };
    const folders = createComputerFolders({ store, win, fs: () => FS, now: () => 7, log: quiet });
    expect([...START_KINDS]).toEqual(['scores', 'styles']);
    expect(await folders.pick('scores')).toBe('/computer/scores/My Scores');
    expect(asked).toEqual([{ id: 'folders-scores', mode: 'read', startIn: 'documents' }]);
    expect(read).toBe(0);
    expect(FS.files.size).toBe(0);
    expect([...store.records.values()].map((r) => [r.path, r.kind, r.keptAt])).toEqual([['/computer/scores/My Scores', 'scores', 7]]);
    // The folder's handle is where a dialog that starts in that folder starts; with or without a slash at the end
    expect(folders.startInFor('/computer/scores/My Scores')).toBe(scores);
    expect(folders.startInFor('/computer/scores/My Scores/')).toBe(scores);
    // Any other folder: the page's own place
    expect(folders.startInFor('/computer/scores/Other')).toBe(null);
    expect(folders.startInFor('/home/web_user/Documents/MuseScore4/Scores')).toBe(null);
    expect(folders.startInFor('')).toBe(null);
    expect(folders.startInFor(undefined)).toBe(null);
    // Nothing to read again when the page comes back
    expect(await folders.refresh()).toEqual([]);
    expect(read).toBe(0);
  });

  it('at a later start: kept, not read, not asked for, and the dialogs start there', async () => {
    const styles = folder('Styles', {}, { query: 'prompt', request: 'granted' });
    const store = memoryStore([{ path: '/computer/styles/Styles', kind: 'styles', name: 'Styles', handle: styles, keptAt: 1 }]);
    const ini = '[application]\npaths\\myStyles=/computer/styles/Styles\n';
    const folders = createComputerFolders({ store, settingsText: () => ini, now: () => 3 * DAY, log: quiet });
    expect(await folders.load()).toEqual({ loaded: [], pending: [] });
    expect(folders.pending()).toEqual([]);
    expect(styles.asked).toBe(0);
    expect(folders.startInFor('/computer/styles/Styles')).toBe(styles);
  });

  it('File > Open starts in the folder of the last score opened through it, else in the Scores folder', () => {
    const ini = (lines: string[]) => ['[cloud]', 'paths\\myScores=/not/this', '[application]', ...lines, '[project]', 'x=1'].join('\n');
    expect(openProjectsDir(ini(['paths\\myScores=/computer/scores/S']))).toBe('/computer/scores/S');
    expect(openProjectsDir(ini(['paths\\myScores=/computer/scores/S', 'paths\\lastOpenedProjectsPath=/kept/x']))).toBe('/kept/x');
    expect(openProjectsDir(ini([]))).toBe('');
    expect(openProjectsDir('')).toBe('');
    // Qt's quotes and escapes undone
    expect(settingOf('[application]\npaths\\myScores="/computer/scores/A, B"', 'application', 'paths\\myScores')).toBe('/computer/scores/A, B');
    expect(settingOf('[application]\r\npaths\\myScores=/computer/scores/M\\xfasica\r\n', 'application', 'paths\\myScores')).toBe('/computer/scores/Música');
  });

  it("the page's Open button: the Scores folder of the kept settings, until a score was opened through File > Open", async () => {
    const scores = folder('S', {});
    const store = memoryStore([{ path: '/computer/scores/S', kind: 'scores', name: 'S', handle: scores, keptAt: 1 }]);
    let ini = '[application]\npaths\\myScores=/computer/scores/S\n';
    const folders = createComputerFolders({ store, settingsText: () => ini, now: () => 2, log: quiet });
    await folders.load();
    expect(folders.openStartIn()).toBe(scores);
    ini += 'paths\\lastOpenedProjectsPath=/kept/abc\n';
    expect(folders.openStartIn()).toBe(null);
  });
});

