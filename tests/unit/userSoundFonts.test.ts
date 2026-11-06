import { describe, expect, it } from 'vitest';
import {
  createUserSoundFonts,
  isSoundFontFileName,
  offeredFilePath,
  offeredFileUri,
  userSoundFontName,
  userSoundFontUrl,
} from '../../tools/engine-probe/overlay/src/web/appjs/distr/usersoundfonts.js';

// The user's SoundFonts in the WebAssembly version (item 1g): the page keeps them in IndexedDB; here a
// stand-in store with the same three calls. The app's side (the questions) is in
// websoundfontcontroller.cpp and was checked in the browser.

function memoryStore(initial: Record<string, Blob> = {}) {
  const files = new Map(Object.entries(initial));
  return {
    files,
    list: async () => [...files.keys()],
    get: async (name: string) => files.get(name) ?? null,
    put: async (name: string, blob: Blob) => {
      files.set(name, blob);
    },
  };
}

// What the app does with the address it is given: Uri::toLocalFile, then the file name
function appFileName(uri: string) {
  const path = uri.slice(uri.indexOf(':') + 3);
  const bytes: number[] = [];
  for (let i = 0; i < path.length; ++i) {
    if (path[i] === '%' && i + 2 < path.length) {
      bytes.push(parseInt(path.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(...new TextEncoder().encode(path[i]));
    }
  }
  const decoded = new TextDecoder().decode(new Uint8Array(bytes));
  return { path: decoded, name: decoded.slice(decoded.lastIndexOf('/') + 1) };
}

describe('user SoundFonts', () => {
  it('knows SoundFont files by their extension, as the desktop app does', () => {
    expect(isSoundFontFileName('Piano.sf2')).toBe(true);
    expect(isSoundFontFileName('FluidR3Mono_GM.SF3')).toBe(true);
    expect(isSoundFontFileName('score.mscz')).toBe(false);
    expect(isSoundFontFileName('sf2')).toBe(false);
  });

  it('gives the engine an address it reads the same file name from', () => {
    for (const name of ['FluidR3Mono_GM.sf3', 'My Piano (1).sf2', 'Órgão 100%.sf2', 'a?b#c.sf2']) {
      const url = userSoundFontUrl(name);
      expect(userSoundFontName(url)).toBe(name);
      // The engine names the font after the file name in the address (soundfontrepository.cpp)
      expect(appFileName(url).name).toBe(name);
    }
    expect(userSoundFontName('http://localhost:8091/sound/MS%20Basic.sf3')).toBeNull();
  });

  it('gives the app an address whose local path is where the page holds the file', () => {
    const name = 'My Piano.sf2';
    expect(appFileName(offeredFileUri(name)).path).toBe(offeredFilePath(name));
  });

  it('lists the SoundFonts kept on an earlier visit', async () => {
    const fonts = createUserSoundFonts({ store: memoryStore({ 'A.sf2': new Blob(['a']), 'B.sf3': new Blob(['b']) }) });
    expect(await fonts.ready).toEqual(['A.sf2', 'B.sf3']);
    expect(fonts.has('A.sf2')).toBe(true);
    expect(fonts.has('C.sf2')).toBe(false);
  });

  it('keeps an offered file only once the app says so, under the name the app gives', async () => {
    const store = memoryStore();
    const installed: string[] = [];
    const fonts = createUserSoundFonts({ store, onInstalled: (name) => installed.push(name) });
    await fonts.ready;

    const file = new File([new Uint8Array([1, 2, 3])], 'Piano.sf2');
    const uri = fonts.offer(file);
    expect(store.files.size).toBe(0);

    const src = appFileName(uri).path;
    expect(await fonts.install(src, 'Piano.sf2')).toBe(true);
    expect(fonts.has('Piano.sf2')).toBe(true);
    expect(installed).toEqual(['Piano.sf2']);
    expect([...new Uint8Array((await fonts.load('Piano.sf2'))!)]).toEqual([1, 2, 3]);

    // The same offer can't be installed twice, and an unknown one not at all
    expect(await fonts.install(src, 'Piano.sf2')).toBe(false);
    expect(await fonts.install('/parity-offered/Other.sf2', 'Other.sf2')).toBe(false);
    expect(await fonts.load('Other.sf2')).toBeNull();
  });

  it('replaces a kept SoundFont of the same name when the app says to overwrite', async () => {
    const store = memoryStore({ 'Piano.sf2': new Blob([new Uint8Array([9])]) });
    const fonts = createUserSoundFonts({ store });
    await fonts.ready;
    const uri = fonts.offer(new File([new Uint8Array([7, 7])], 'Piano.sf2'));
    expect(await fonts.install(appFileName(uri).path, 'Piano.sf2')).toBe(true);
    expect([...new Uint8Array((await fonts.load('Piano.sf2'))!)]).toEqual([7, 7]);
    expect(fonts.names()).toEqual(['Piano.sf2']);
  });

  it('reports a failure to keep the file, and does not list it', async () => {
    const store = memoryStore();
    store.put = async () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
    const installed: string[] = [];
    const fonts = createUserSoundFonts({ store, onInstalled: (name) => installed.push(name) });
    const uri = fonts.offer(new File(['x'], 'Big.sf2'));
    await expect(fonts.install(appFileName(uri).path, 'Big.sf2')).rejects.toThrow('full');
    expect(fonts.has('Big.sf2')).toBe(false);
    expect(installed).toEqual([]);
  });

  it('starts with none when the store cannot be read', async () => {
    const fonts = createUserSoundFonts({
      store: { list: async () => { throw new Error('blocked'); }, get: async () => null, put: async () => {} },
    });
    expect(await fonts.ready).toEqual([]);
  });
});
