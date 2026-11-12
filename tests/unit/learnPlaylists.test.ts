import { describe, expect, it } from 'vitest';
import {
  LEARN_SITE_DIR,
  LEARN_UPSTREAM,
  createLearnPlaylists,
  siteUrlOf,
} from '../../tools/engine-probe/overlay/src/web/appjs/distr/learnplaylists.js';
import { LEARN_UPSTREAM as SERVER_UPSTREAM, createLearnProxy, learnPlaylistName } from '../../tools/engine-probe/learnproxy.mjs';

// The Home page's Learn section in the WebAssembly version (item 2i3): the app asks for the playlists of learn.cfg (on
// Muse Group's S3 bucket, which a page of another site can't read), the page fetches the site's copy (learn/<name>), and
// the site's server fetches the same file from the bucket.
const PLAYLIST = JSON.stringify({
  default: [{ title: 'Fretboard diagrams tutorial', author: 'MuseScore', url: 'https://www.youtube.com/watch?v=x', thumbnailUrl: 'https://i.ytimg.com/vi/x/mqdefault.jpg', durationSecs: 58 }],
});

function memoryFs() {
  const files = new Map<string, Uint8Array>();
  return { files, writeFile: (path: string, bytes: Uint8Array) => files.set(path, bytes) };
}

describe('learnplaylists.js (the page)', () => {
  it("maps each of learn.cfg's four addresses to the site's copy, and nothing else", () => {
    expect(LEARN_UPSTREAM).toBe(SERVER_UPSTREAM);
    for (const name of ['started_playlist.json', 'advanced_playlist.json', 'started_playlist.test.json', 'advanced_playlist.test.json']) {
      expect(siteUrlOf(LEARN_UPSTREAM + name)).toBe(LEARN_SITE_DIR + name);
    }
    expect(siteUrlOf(LEARN_UPSTREAM + '../secret.json')).toBeNull();
    expect(siteUrlOf(LEARN_UPSTREAM + 'other.json')).toBeNull();
    expect(siteUrlOf('https://example.org/started_playlist.json')).toBeNull();
    expect(siteUrlOf(undefined)).toBeNull();
  });

  it('downloads the playlist from the site and writes it where the app reads it', async () => {
    const fs = memoryFs();
    const asked: string[] = [];
    const playlists = createLearnPlaylists({
      fetch: async (url) => {
        asked.push(url);
        return { ok: true, status: 200, text: async () => PLAYLIST };
      },
      fs: () => fs,
    });
    const result = await playlists.load(LEARN_UPSTREAM + 'started_playlist.json', '/tmp/learn-playlist-1.json');
    expect(result).toEqual({ ok: true, bytes: new TextEncoder().encode(PLAYLIST).length, error: '' });
    expect(asked).toEqual(['learn/started_playlist.json']);
    expect(new TextDecoder().decode(fs.files.get('/tmp/learn-playlist-1.json'))).toBe(PLAYLIST);
  });

  it('tells the app it failed when the site answers an error, the network is down, or the address is not one of learn.cfg', async () => {
    const fs = memoryFs();
    const failing = createLearnPlaylists({ fetch: async () => ({ ok: false, status: 502, text: async () => '' }), fs: () => fs });
    expect((await failing.load(LEARN_UPSTREAM + 'started_playlist.json', '/tmp/a.json')).ok).toBe(false);
    const offline = createLearnPlaylists({ fetch: async () => { throw new TypeError('Failed to fetch'); }, fs: () => fs });
    expect(await offline.load(LEARN_UPSTREAM + 'started_playlist.json', '/tmp/a.json')).toMatchObject({ ok: false, error: 'TypeError: Failed to fetch' });
    let fetched = false;
    const other = createLearnPlaylists({ fetch: async () => { fetched = true; return { ok: true, status: 200, text: async () => '' }; }, fs: () => fs });
    expect((await other.load('https://example.org/x.json', '/tmp/a.json')).ok).toBe(false);
    expect((await other.load(LEARN_UPSTREAM + 'started_playlist.json', '/files/data/x.json')).ok).toBe(false);
    expect(fetched).toBe(false);
    expect(fs.files.size).toBe(0);
    const early = createLearnPlaylists({ fetch: async () => ({ ok: true, status: 200, text: async () => PLAYLIST }), fs: () => null });
    expect((await early.load(LEARN_UPSTREAM + 'started_playlist.json', '/tmp/a.json')).ok).toBe(false);
  });
});

describe('learnplaylists.js (the thumbnails)', () => {
  it("downloads a video's thumbnail with the browser's fetch, without cookies, and writes its bytes for the app", async () => {
    const fs = memoryFs();
    const asked: { url: string; init: any }[] = [];
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00]);
    const playlists = createLearnPlaylists({
      fetch: async (url, init) => {
        asked.push({ url, init });
        return { ok: true, status: 200, arrayBuffer: async () => jpeg.buffer as ArrayBuffer };
      },
      fs: () => fs,
    });
    const result = await playlists.loadThumbnail('https://i.ytimg.com/vi/x/mqdefault.jpg', '/tmp/learn-thumbnail-3');
    expect(result).toEqual({ ok: true, bytes: 5, error: '' });
    expect(asked).toEqual([{ url: 'https://i.ytimg.com/vi/x/mqdefault.jpg', init: { mode: 'cors', credentials: 'omit' } }]);
    expect([...fs.files.get('/tmp/learn-thumbnail-3')!]).toEqual([...jpeg]);
  });

  it('fails without writing for an error, an address that is not https, or a path outside /tmp', async () => {
    const fs = memoryFs();
    const failing = createLearnPlaylists({ fetch: async () => ({ ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) }), fs: () => fs });
    expect(await failing.loadThumbnail('https://i.ytimg.com/vi/x/mqdefault.jpg', '/tmp/a')).toMatchObject({ ok: false, error: 'Error: HTTP 404 for https://i.ytimg.com/vi/x/mqdefault.jpg' });
    expect((await failing.loadThumbnail('http://i.ytimg.com/vi/x/mqdefault.jpg', '/tmp/a')).ok).toBe(false);
    expect((await failing.loadThumbnail('https://i.ytimg.com/vi/x/mqdefault.jpg', '/files/a')).ok).toBe(false);
    expect(fs.files.size).toBe(0);
  });
});

describe('learnproxy.mjs (the server)', () => {
  it('answers only the four playlists of learn.cfg', () => {
    expect(learnPlaylistName('learn/started_playlist.json')).toBe('started_playlist.json');
    expect(learnPlaylistName('learn\\advanced_playlist.test.json')).toBe('advanced_playlist.test.json');
    expect(learnPlaylistName('learn/other.json')).toBeNull();
    expect(learnPlaylistName('learn/../started_playlist.json')).toBeNull();
    expect(learnPlaylistName('started_playlist.json')).toBeNull();
    expect(learnPlaylistName('index.html')).toBeNull();
  });

  it("fetches the bucket's file, keeps it for a while (one request for many visits) and fetches it again after", async () => {
    let clock = 0;
    const asked: string[] = [];
    const proxy = createLearnProxy({
      now: () => clock,
      ttlMs: 1000,
      fetch: async (url) => {
        asked.push(url);
        return { ok: true, status: 200, arrayBuffer: async () => new TextEncoder().encode(PLAYLIST).buffer as ArrayBuffer };
      },
    });
    const [a, b] = await Promise.all([proxy.get('started_playlist.json'), proxy.get('started_playlist.json')]);
    expect(a.status).toBe(200);
    expect(a.body.toString('utf8')).toBe(PLAYLIST);
    expect(b.body.toString('utf8')).toBe(PLAYLIST);
    clock = 999;
    await proxy.get('started_playlist.json');
    expect(asked).toEqual([SERVER_UPSTREAM + 'started_playlist.json']);
    clock = 1000;
    await proxy.get('started_playlist.json');
    expect(asked.length).toBe(2);
  });

  it('answers 502 when the bucket fails or sends something that is not JSON, and asks again next time', async () => {
    let answer: { ok: boolean; status: number; text: string } = { ok: false, status: 403, text: '' };
    const proxy = createLearnProxy({
      fetch: async () => ({ ok: answer.ok, status: answer.status, arrayBuffer: async () => new TextEncoder().encode(answer.text).buffer as ArrayBuffer }),
    });
    expect(await proxy.get('started_playlist.json')).toMatchObject({ status: 502, error: 'HTTP 403' });
    answer = { ok: true, status: 200, text: '<html>' };
    expect((await proxy.get('started_playlist.json')).status).toBe(502);
    answer = { ok: true, status: 200, text: PLAYLIST };
    expect((await proxy.get('started_playlist.json')).status).toBe(200);
    expect((await proxy.get('../x')).status).toBe(404);
  });
});
