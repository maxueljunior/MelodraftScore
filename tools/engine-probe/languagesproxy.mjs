// Item 7f3 of docs/PARIDADE.md: the files of Edit > Preferences > General > "Check for language updates", for serve.mjs.
//
// The desktop app downloads them from the address of its languages.cfg (http://extensions.musescore.org/4.7/languages/,
// Muse Group's server): details.json, the list of the newest translations with each file's SHA-1, and locale_<code>.zip,
// a language's .qm files. That server answers on plain http only and without CORS headers, so the page can't read it;
// it asks this server instead (languages/<name>, distr/languageupdates.js), which fetches the same file from the same
// address and hands it on. Only those two kinds of name; an answer is kept for a few minutes, so many visits make one
// request; nothing about the visitor is sent on.

export const LANGUAGES_UPSTREAM = 'http://extensions.musescore.org/4.7/languages/';
export const LANGUAGE_FILE_NAME = /^(details\.json|locale_[A-Za-z]{2,3}(_[A-Za-z]{2,4})?(@[A-Za-z]+)?\.zip)$/;
const MAX_BYTES = 16 << 20;
const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04];

// The file's name for a request path such as "languages/details.json", or null
export function languageFileName(path) {
  const m = /^languages\/([^/]+)$/.exec(String(path).replace(/\\/g, '/'));
  return m && LANGUAGE_FILE_NAME.test(m[1]) ? m[1] : null;
}

export const contentTypeOf = (name) => (name.endsWith('.zip') ? 'application/zip' : 'application/json');

// get(name) resolves to { status, body (Buffer), error }: 200 with the server's file, 404 when it has no such file (a
// language it doesn't list), or 502 when it can't be had. At most maxKept answers are kept, the oldest let go first.
export function createLanguagesProxy({ fetch: fetchFn = globalThis.fetch, now = () => Date.now(), ttlMs = 10 * 60 * 1000, timeoutMs = 30000, upstream = LANGUAGES_UPSTREAM, maxKept = 12 } = {}) {
  const kept = new Map(); // name -> { at, body }, oldest first
  const pending = new Map(); // name -> Promise

  const download = async (name) => {
    try {
      const response = await fetchFn(upstream + name, { signal: AbortSignal.timeout(timeoutMs) });
      if (response.status === 404 || response.status === 403) {
        // S3 answers 403 for a name it doesn't have
        return { status: 404, body: Buffer.alloc(0), error: `HTTP ${response.status}` };
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = Buffer.from(await response.arrayBuffer());
      if (body.length > MAX_BYTES) throw new Error(`too large (${body.length} bytes)`);
      if (name.endsWith('.zip')) {
        if (!ZIP_MAGIC.every((b, i) => body[i] === b)) throw new Error('not a zip file');
      } else {
        JSON.parse(body.toString('utf8'));
      }
      kept.delete(name);
      kept.set(name, { at: now(), body });
      while (kept.size > maxKept) kept.delete(kept.keys().next().value);
      return { status: 200, body, error: '' };
    } catch (error) {
      return { status: 502, body: Buffer.alloc(0), error: String(error?.message ?? error) };
    }
  };

  const get = (name) => {
    if (!LANGUAGE_FILE_NAME.test(name)) return Promise.resolve({ status: 404, body: Buffer.alloc(0), error: 'not a language file' });
    const copy = kept.get(name);
    if (copy && now() - copy.at < ttlMs) return Promise.resolve({ status: 200, body: copy.body, error: '' });
    if (!pending.has(name)) pending.set(name, download(name).finally(() => pending.delete(name)));
    return pending.get(name);
  };

  return { get };
}
