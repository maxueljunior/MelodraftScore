import { describe, expect, it } from 'vitest';
import {
  LANGUAGES_SITE_DIR,
  LANGUAGES_UPSTREAM,
  USER_LOCALE_DIR,
  appFileUrlOf,
  createLanguageUpdates,
  siteUrlOf,
  writeKeptLanguageFiles,
} from '../../tools/engine-probe/overlay/src/web/appjs/distr/languageupdates.js';
import { LOCALE_DIR } from '../../tools/engine-probe/overlay/src/web/appjs/distr/localefiles.js';
import {
  LANGUAGES_UPSTREAM as SERVER_UPSTREAM,
  contentTypeOf,
  createLanguagesProxy,
  languageFileName,
} from '../../tools/engine-probe/languagesproxy.mjs';

// "Check for language updates" in the WebAssembly version (item 7f3): the app asks for the files of languages.cfg's
// folder (Muse Group's server, plain http and no CORS), the page fetches the site's copy (languages/<name>), the site's
// server fetches the same file from there, and the files the app writes into its user folder are kept between visits.

function memoryFs() {
  const files = new Map<string, Uint8Array>();
  const times = new Map<string, number>();
  return {
    files,
    times,
    mkdir: () => {},
    writeFile: (path: string, bytes: Uint8Array) => { files.set(path, bytes); times.set(path, 1); },
    readFile: (path: string) => { const f = files.get(path); if (!f) throw new Error('ENOENT'); return f; },
    stat: (path: string) => ({ mtime: new Date(times.get(path) ?? 0) }),
    utime: (path: string, _a: number, m: number) => { times.set(path, m); },
  };
}

function memoryStore() {
  const records = new Map<string, any>();
  return { records, list: async () => [...records.values()], put: async (r: any) => { records.set(r.path, r); } };
}

// A response with a streamed body, in chunks
function streamed(bytes: Uint8Array, headers: Record<string, string>, chunk = 3) {
  let at = 0;
  return {
    ok: true,
    status: 200,
    headers: { get: (n: string) => headers[n] ?? null },
    body: {
      getReader: () => ({
        read: async () => {
          if (at >= bytes.length) return { done: true, value: undefined };
          const value = bytes.slice(at, at + chunk);
          at += chunk;
          return { done: false, value };
        },
      }),
    },
  };
}

describe('languageupdates.js (the page)', () => {
  it("maps languages.cfg's list and zips to the site's copy, and nothing else", () => {
    expect(LANGUAGES_UPSTREAM).toBe(SERVER_UPSTREAM);
    expect(siteUrlOf(LANGUAGES_UPSTREAM + 'details.json')).toBe(LANGUAGES_SITE_DIR + 'details.json');
    for (const code of ['pt_BR', 'de', 'ca@valencia', 'uz@Latn', 'zh_HK', 'hi_IN', 'ast']) {
      expect(siteUrlOf(`${LANGUAGES_UPSTREAM}locale_${code}.zip`)).toBe(`${LANGUAGES_SITE_DIR}locale_${code}.zip`);
    }
    expect(siteUrlOf(LANGUAGES_UPSTREAM + '../details.json')).toBeNull();
    expect(siteUrlOf(LANGUAGES_UPSTREAM + 'locale_../x.zip')).toBeNull();
    expect(siteUrlOf('https://example.org/details.json')).toBeNull();
    expect(siteUrlOf(undefined)).toBeNull();
    expect(appFileUrlOf(`${LOCALE_DIR}/musescore_ca@valencia.qm`)).toBe('locale/musescore_ca%40valencia.qm');
    expect(appFileUrlOf(`${LOCALE_DIR}/../x.qm`)).toBeNull();
    expect(appFileUrlOf('/tmp/musescore_de.qm')).toBeNull();
  });

  it('downloads a zip through the site with its progress, and writes it where the app reads it', async () => {
    const fs = memoryFs();
    const asked: string[] = [];
    const zip = new Uint8Array([0x50, 0x4b, 3, 4, 9, 9, 9, 9]);
    const updates = createLanguageUpdates({
      fetch: async (url) => { asked.push(url); return streamed(zip, { 'X-File-Size': String(zip.length) }); },
      fs: () => fs,
      store: memoryStore(),
    });
    const progress: [number, number][] = [];
    const result = await updates.load(LANGUAGES_UPSTREAM + 'locale_pt_BR.zip', '/tmp/language-update-2-locale_pt_BR.zip', (c, t) => progress.push([c, t]));
    expect(result).toEqual({ ok: true, bytes: 8, error: '' });
    expect(asked).toEqual(['languages/locale_pt_BR.zip']);
    expect(progress).toEqual([[3, 8], [6, 8], [8, 8]]);
    expect([...fs.files.get('/tmp/language-update-2-locale_pt_BR.zip')!]).toEqual([...zip]);
  });

  it("fetches the site's own copy of an app file the visit didn't download, with the site's time of change", async () => {
    const fs = memoryFs();
    const asked: string[] = [];
    const updates = createLanguageUpdates({
      fetch: async (url) => { asked.push(url); return streamed(new Uint8Array([1, 2]), { 'Last-Modified': 'Wed, 22 Oct 2026 13:11:18 GMT' }); },
      fs: () => fs,
      store: memoryStore(),
    });
    const path = `${LOCALE_DIR}/musescore_de.qm`;
    expect((await updates.load('', path, null)).ok).toBe(true);
    expect(asked).toEqual(['locale/musescore_de.qm']);
    expect(fs.times.get(path)).toBe(Date.parse('Wed, 22 Oct 2026 13:11:18 GMT'));
  });

  it('tells the app it failed for an error, the network down, an address not of languages.cfg or a wrong path', async () => {
    const fs = memoryFs();
    const failing = createLanguageUpdates({ fetch: async () => ({ ok: false, status: 502 }), fs: () => fs, store: memoryStore() });
    expect(await failing.load(LANGUAGES_UPSTREAM + 'details.json', '/tmp/a')).toMatchObject({ ok: false, error: 'Error: HTTP 502 for languages/details.json' });
    const offline = createLanguageUpdates({ fetch: async () => { throw new TypeError('Failed to fetch'); }, fs: () => fs, store: memoryStore() });
    expect(await offline.load(LANGUAGES_UPSTREAM + 'details.json', '/tmp/a')).toMatchObject({ ok: false, error: 'TypeError: Failed to fetch' });
    let fetched = false;
    const other = createLanguageUpdates({ fetch: async () => { fetched = true; return streamed(new Uint8Array(1), {}); }, fs: () => fs, store: memoryStore() });
    expect((await other.load('https://example.org/details.json', '/tmp/a')).ok).toBe(false);
    expect((await other.load(LANGUAGES_UPSTREAM + 'details.json', '/files/data/a')).ok).toBe(false);
    expect((await other.load('', '/files/data/locale/musescore_de.qm')).ok).toBe(false);
    expect(fetched).toBe(false);
    expect(fs.files.size).toBe(0);
    const early = createLanguageUpdates({ fetch: async () => streamed(new Uint8Array(1), {}), fs: () => null, store: memoryStore() });
    expect((await early.load(LANGUAGES_UPSTREAM + 'details.json', '/tmp/a')).ok).toBe(false);
  });

  it('keeps the files the app wrote into its user folder, and puts them back with their time at the next start', async () => {
    const fs = memoryFs();
    const store = memoryStore();
    const updates = createLanguageUpdates({ fetch: async () => streamed(new Uint8Array(0), {}), fs: () => fs, store });
    fs.writeFile(`${USER_LOCALE_DIR}/musescore_pt_BR.qm`, new Uint8Array([5, 6]));
    fs.times.set(`${USER_LOCALE_DIR}/musescore_pt_BR.qm`, 1794623000000);
    fs.writeFile(`${USER_LOCALE_DIR}/instruments_pt_BR.qm`, new Uint8Array([7]));
    fs.writeFile('/files/data/other.txt', new Uint8Array([1]));
    const kept = await updates.keep([`${USER_LOCALE_DIR}/musescore_pt_BR.qm`, `${USER_LOCALE_DIR}/instruments_pt_BR.qm`, '/files/data/other.txt']);
    expect(kept).toEqual([`${USER_LOCALE_DIR}/musescore_pt_BR.qm`, `${USER_LOCALE_DIR}/instruments_pt_BR.qm`]);
    expect(store.records.get(`${USER_LOCALE_DIR}/musescore_pt_BR.qm`).modified).toBe(1794623000000);

    // The next visit
    const next = createLanguageUpdates({ fetch: async () => streamed(new Uint8Array(0), {}), fs: () => null, store });
    const files = await next.restore();
    expect(files.map((f) => f.path)).toEqual([`${USER_LOCALE_DIR}/musescore_pt_BR.qm`, `${USER_LOCALE_DIR}/instruments_pt_BR.qm`]);
    const fs2 = memoryFs();
    expect(writeKeptLanguageFiles(fs2, files)).toEqual(files.map((f) => f.path));
    expect([...fs2.files.get(`${USER_LOCALE_DIR}/musescore_pt_BR.qm`)!]).toEqual([5, 6]);
    expect(fs2.times.get(`${USER_LOCALE_DIR}/musescore_pt_BR.qm`)).toBe(1794623000000);

    const blocked = createLanguageUpdates({ fetch: async () => streamed(new Uint8Array(0), {}), fs: () => null, store: { list: async () => { throw new Error('blocked'); }, put: async () => {} }, log: {} });
    expect(await blocked.restore()).toEqual([]);
  });
});

describe('languagesproxy.mjs (the server)', () => {
  it('answers only the list and the zips of languages.cfg', () => {
    expect(languageFileName('languages/details.json')).toBe('details.json');
    expect(languageFileName('languages\\locale_pt_BR.zip')).toBe('locale_pt_BR.zip');
    expect(languageFileName('languages/locale_ca@valencia.zip')).toBe('locale_ca@valencia.zip');
    expect(languageFileName('languages/other.json')).toBeNull();
    expect(languageFileName('languages/../details.json')).toBeNull();
    expect(languageFileName('details.json')).toBeNull();
    expect(contentTypeOf('locale_de.zip')).toBe('application/zip');
    expect(contentTypeOf('details.json')).toBe('application/json');
  });

  it("fetches the server's file, keeps it for a while (one request for many visits) and fetches it again after", async () => {
    let clock = 0;
    const asked: string[] = [];
    const zip = new Uint8Array([0x50, 0x4b, 3, 4, 1]);
    const proxy = createLanguagesProxy({
      now: () => clock,
      ttlMs: 1000,
      fetch: async (url) => { asked.push(url); return { ok: true, status: 200, arrayBuffer: async () => zip.buffer as ArrayBuffer }; },
    });
    const [a, b] = await Promise.all([proxy.get('locale_de.zip'), proxy.get('locale_de.zip')]);
    expect(a.status).toBe(200);
    expect([...a.body]).toEqual([...zip]);
    expect([...b.body]).toEqual([...zip]);
    clock = 999;
    await proxy.get('locale_de.zip');
    expect(asked).toEqual([SERVER_UPSTREAM + 'locale_de.zip']);
    clock = 1000;
    await proxy.get('locale_de.zip');
    expect(asked.length).toBe(2);
  });

  it('keeps only the newest answers', async () => {
    const asked: string[] = [];
    const proxy = createLanguagesProxy({
      maxKept: 2,
      fetch: async (url) => { asked.push(url); return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array([0x50, 0x4b, 3, 4]).buffer as ArrayBuffer }; },
    });
    for (const code of ['de', 'fr', 'it', 'de']) await proxy.get(`locale_${code}.zip`);
    expect(asked.length).toBe(4); // de was let go when it was kept
    await proxy.get('locale_it.zip');
    expect(asked.length).toBe(4);
  });

  it("answers 404 for a language the server doesn't have, 502 when it fails or sends something else, and asks again", async () => {
    let answer: { ok: boolean; status: number; body: Uint8Array } = { ok: false, status: 403, body: new Uint8Array(0) };
    const proxy = createLanguagesProxy({
      fetch: async () => ({ ok: answer.ok, status: answer.status, arrayBuffer: async () => answer.body.buffer as ArrayBuffer }),
    });
    expect((await proxy.get('locale_xx.zip')).status).toBe(404);
    answer = { ok: false, status: 500, body: new Uint8Array(0) };
    expect(await proxy.get('details.json')).toMatchObject({ status: 502, error: 'HTTP 500' });
    answer = { ok: true, status: 200, body: new TextEncoder().encode('<html>') };
    expect((await proxy.get('details.json')).status).toBe(502);
    expect(await proxy.get('locale_de.zip')).toMatchObject({ status: 502, error: 'not a zip file' });
    answer = { ok: true, status: 200, body: new TextEncoder().encode('{"de":{}}') };
    expect((await proxy.get('details.json')).status).toBe(200);
    expect((await proxy.get('../x')).status).toBe(404);
  });
});
