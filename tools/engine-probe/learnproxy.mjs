// Item 2i3 of docs/PARIDADE.md: the playlists of the Home page's Learn section, for serve.mjs.
//
// The desktop app downloads them from Muse Group's Amazon S3 bucket (learn.cfg: started_playlist.json,
// advanced_playlist.json and their ".test" copies, under https://s3.amazonaws.com/extensions.musescore.org/4.0/learn/).
// The bucket's answers carry no CORS headers, so the page can't read them; it asks this server instead (learn/<name>,
// distr/learnplaylists.js), which fetches the same file from the same address and hands it on. Only those four
// names; an answer is kept for a few minutes, so many visits make one request; nothing about the visitor is sent on.

export const LEARN_UPSTREAM = 'https://s3.amazonaws.com/extensions.musescore.org/4.0/learn/';
export const PLAYLIST_NAME = /^(started|advanced)_playlist(\.test)?\.json$/;
const MAX_BYTES = 1 << 20;

// The playlist's name for a request path such as "learn/started_playlist.json", or null
export function learnPlaylistName(path) {
  const m = /^learn\/([^/]+)$/.exec(String(path).replace(/\\/g, '/'));
  return m && PLAYLIST_NAME.test(m[1]) ? m[1] : null;
}

// get(name) resolves to { status, body (Buffer), error }: 200 with the bucket's JSON, or 502 when it can't be had
export function createLearnProxy({ fetch: fetchFn = globalThis.fetch, now = () => Date.now(), ttlMs = 10 * 60 * 1000, timeoutMs = 10000, upstream = LEARN_UPSTREAM } = {}) {
  const kept = new Map(); // name -> { at, body }
  const pending = new Map(); // name -> Promise

  const download = async (name) => {
    try {
      const response = await fetchFn(upstream + name, { signal: AbortSignal.timeout(timeoutMs), headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = Buffer.from(await response.arrayBuffer());
      if (body.length > MAX_BYTES) throw new Error(`too large (${body.length} bytes)`);
      JSON.parse(body.toString('utf8'));
      kept.set(name, { at: now(), body });
      return { status: 200, body, error: '' };
    } catch (error) {
      return { status: 502, body: Buffer.alloc(0), error: String(error?.message ?? error) };
    }
  };

  const get = (name) => {
    if (!PLAYLIST_NAME.test(name)) return Promise.resolve({ status: 404, body: Buffer.alloc(0), error: 'not a playlist' });
    const copy = kept.get(name);
    if (copy && now() - copy.at < ttlMs) return Promise.resolve({ status: 200, body: copy.body, error: '' });
    if (!pending.has(name)) pending.set(name, download(name).finally(() => pending.delete(name)));
    return pending.get(name);
  };

  return { get };
}
