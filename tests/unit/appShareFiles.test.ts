import { describe, expect, it } from 'vitest';
import {
  APP_SHARE_DIR,
  SITE_SHARE_DIR,
  createAppShareFiles,
  siteUrlOf,
} from '../../tools/engine-probe/overlay/src/web/appjs/distr/appsharefiles.js';

// The plugins' pictures in the WebAssembly version (item 2i4): the plugins' text files are embedded in the app's data
// folder (/files/share), and their thumbnails are on the site (appshare/), downloaded into the same path when the Home
// page's Plugins section shows them.

function memoryFs() {
  const dirs = new Set<string>(['/', '/files', '/files/share']);
  const files = new Map<string, Uint8Array>();
  return {
    dirs,
    files,
    mkdir(path: string) {
      if (dirs.has(path)) throw new Error('EEXIST');
      dirs.add(path);
    },
    writeFile(path: string, bytes: Uint8Array) {
      if (!dirs.has(path.slice(0, path.lastIndexOf('/')))) throw new Error('ENOENT');
      files.set(path, bytes);
    },
  };
}

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe('appsharefiles.js (the page)', () => {
  it("maps a plugin's picture in the app's data folder to the site's copy, and nothing else", () => {
    expect(APP_SHARE_DIR).toBe('/files/share/');
    expect(siteUrlOf('/files/share/plugins/note_names/note_names.png')).toBe(SITE_SHARE_DIR + 'plugins/note_names/note_names.png');
    expect(siteUrlOf('/files/share/extensions/colornotes/color_notes.png')).toBe('appshare/extensions/colornotes/color_notes.png');
    // not a picture, not a plugin's folder, outside the data folder, or a way out of it
    expect(siteUrlOf('/files/share/plugins/note_names/notenames.qml')).toBeNull();
    expect(siteUrlOf('/files/share/templates/x/y.png')).toBeNull();
    expect(siteUrlOf('/files/share/plugins/x.png')).toBeNull();
    expect(siteUrlOf('/files/data/plugins/a/b.png')).toBeNull();
    expect(siteUrlOf('/files/share/plugins/../b.png')).toBeNull();
    expect(siteUrlOf('/files/share/plugins/a/../../x.png')).toBeNull();
    expect(siteUrlOf(undefined as unknown as string)).toBeNull();
  });

  it('downloads the picture from the site and writes it at the path the app asked, making its folders', async () => {
    const fs = memoryFs();
    const asked: string[] = [];
    const files = createAppShareFiles({
      fetch: async (url) => {
        asked.push(url);
        return { ok: true, status: 200, arrayBuffer: async () => PNG.buffer };
      },
      fs: () => fs,
    });
    const path = '/files/share/plugins/tuning/modal_tuning.png';
    expect(await files.load(path)).toEqual({ ok: true, bytes: PNG.length, error: '' });
    expect(asked).toEqual(['appshare/plugins/tuning/modal_tuning.png']);
    expect([...fs.files.get(path)!]).toEqual([...PNG]);
    expect(fs.dirs.has('/files/share/plugins/tuning')).toBe(true);
  });

  it('downloads a picture asked twice at once only once', async () => {
    const fs = memoryFs();
    let fetches = 0;
    const files = createAppShareFiles({
      fetch: async () => {
        fetches++;
        return { ok: true, status: 200, arrayBuffer: async () => PNG.buffer };
      },
      fs: () => fs,
    });
    const path = '/files/share/extensions/colornotes/color_notes.png';
    const [a, b] = await Promise.all([files.load(path), files.load(path)]);
    expect(a.ok && b.ok).toBe(true);
    expect(fetches).toBe(1);
    // once it is done, a later ask downloads it again (the app asks only for a picture not in the file system)
    await files.load(path);
    expect(fetches).toBe(2);
  });

  it('tells the app it failed when the site answers an error, the network is down, there is no file system yet, or the path is not one of the site', async () => {
    const fs = memoryFs();
    const path = '/files/share/plugins/lilyrics/lilyrics.png';
    const failing = createAppShareFiles({ fetch: async () => ({ ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) }), fs: () => fs });
    expect(await failing.load(path)).toMatchObject({ ok: false, error: 'Error: HTTP 404 for appshare/plugins/lilyrics/lilyrics.png' });
    const offline = createAppShareFiles({ fetch: async () => { throw new TypeError('Failed to fetch'); }, fs: () => fs });
    expect(await offline.load(path)).toMatchObject({ ok: false, error: 'TypeError: Failed to fetch' });
    const early = createAppShareFiles({ fetch: async () => ({ ok: true, status: 200, arrayBuffer: async () => PNG.buffer }), fs: () => null });
    expect(await early.load(path)).toMatchObject({ ok: false, error: 'no file system yet' });
    let fetched = false;
    const other = createAppShareFiles({ fetch: async () => { fetched = true; return { ok: true, status: 200, arrayBuffer: async () => PNG.buffer }; }, fs: () => fs });
    expect((await other.load('/files/data/extensions/config.json')).ok).toBe(false);
    expect(fetched).toBe(false);
    expect(fs.files.size).toBe(0);
  });
});
