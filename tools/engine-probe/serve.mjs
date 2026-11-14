// Static server for the WebAssembly build. Files in tools/engine-probe/site come first,
// so the app opens on our own page instead of the build's demo page.
// Usage: node tools/engine-probe/serve.mjs <dir> [port]
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as createSecureServer } from 'node:https';
import { gzipSync } from 'node:zlib';
import { basename, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLearnProxy, learnPlaylistName } from './learnproxy.mjs';
import { contentTypeOf, createLanguagesProxy, languageFileName } from './languagesproxy.mjs';

const root = process.argv[2] ?? '.cache/phase0/out/web';
const port = Number(process.argv[3] ?? 8091);
const site = fileURLToPath(new URL('./site', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.diff': 'text/x-diff; charset=utf-8',
  '.xz': 'application/x-xz',
  '.gz': 'application/gzip',
};

if (!existsSync(join(root, 'MuseScoreStudio.wasm'))) {
  console.error(`No WebAssembly build in ${root}. Build it first: bash tools/engine-probe/rebuild.sh <run name>`);
  process.exit(1);
}

const statOf = (path) => {
  try {
    const s = statSync(path);
    return s.isFile() ? s : null;
  } catch {
    return null;
  }
};

// COMPRESS lists the encodings the server may use, as a web host would: "zstd,br,gzip" (the default),
// "gzip", "br,gzip", or "none" to send files as they are. Of the ones allowed and accepted by the
// browser, the smallest copy wins. Brotli and zstd copies come from precompress.mjs, because
// compressing the .wasm at their best level takes minutes; gzip is made on the first request if
// there is no copy on disk, and kept in memory.
// Chrome accepts br and zstd only on HTTPS and on localhost. On a plain-http network address,
// such as a phone on the same Wi-Fi, it accepts gzip only.
const allowed = (process.env.COMPRESS ?? 'zstd,br,gzip').split(',').map((s) => s.trim()).filter((s) => s && s !== 'none');
// Item 2e3e: and the braille tables (braille-tables/, liblouis's text files)
const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.wasm', '.json', '.svg', '.qm', '.txt', '.diff', '.ctb', '.cti', '.dic', '.dis', '.mus', '.tbl', '.utb', '.uti']);
const SUFFIX = { gzip: 'gz', br: 'br', zstd: 'zst' };
const gzipped = new Map();

function encodings(file, stat, acceptEncoding) {
  if (!COMPRESSIBLE.has(extname(file))) return [];
  const accepted = new Set(acceptEncoding.split(',').map((s) => s.trim().split(';')[0]));
  const out = [];
  for (const name of allowed) {
    if (!accepted.has(name)) continue;
    const copy = statOf(`${file}.${SUFFIX[name]}`);
    if (copy && copy.mtimeMs >= stat.mtimeMs) out.push({ name, path: `${file}.${SUFFIX[name]}`, size: copy.size });
    else if (name === 'gzip') {
      const key = `${file}@${stat.mtimeMs}`;
      if (!gzipped.has(key)) gzipped.set(key, gzipSync(readFileSync(file), { level: 9 }));
      out.push({ name, body: gzipped.get(key), size: gzipped.get(key).length });
    }
  }
  return out.sort((a, b) => a.size - b.size);
}

// HOST=0.0.0.0 lets a phone or tablet on the same network open it, at this computer's address.
// That address is plain http, so the browser treats the page as not secure (see docs/EVIDENCE.md, section 8).
const host = process.env.HOST ?? '127.0.0.1';

// TLS_CERT and TLS_KEY (PEM files) serve over HTTPS instead, as a published site must be: then Chrome
// accepts Brotli and zstd at any address, not only on localhost. A test certificate: make-test-cert.sh.
const tls = process.env.TLS_CERT && process.env.TLS_KEY
  ? { cert: readFileSync(process.env.TLS_CERT), key: readFileSync(process.env.TLS_KEY) }
  : null;
const scheme = tls ? 'https' : 'http';

// A file that fails to read (or a build replaced while it is sent) closes that one response, not the server.
const send = (path, res) => createReadStream(path).on('error', () => res.destroy()).pipe(res);

const learn = createLearnProxy();
const languages = createLanguagesProxy();

const handler = (req, res) => {
  // A malformed address (such as a lone "%") must not stop the server: decodeURIComponent throws on it.
  let path;
  try {
    path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  } catch {
    res.writeHead(400).end();
    return;
  }
  const name = path === '.' || path === '' ? 'index.html' : path;
  // Item 2i3: the Learn page's playlists, fetched from Muse Group's bucket for the page (learnproxy.mjs)
  const playlist = learnPlaylistName(name);
  if (playlist) {
    learn.get(playlist).then(({ status, body, error }) => {
      if (error) console.warn(`learn/${playlist}: ${error}`);
      res.writeHead(status, {
        'Content-Type': types['.json'],
        'Cross-Origin-Embedder-Policy': 'require-corp',
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cache-Control': 'no-cache',
        'Content-Length': body.length,
      });
      res.end(req.method === 'HEAD' ? undefined : body);
    });
    return;
  }
  // Item 7f3: the files of "Check for language updates", fetched from Muse Group's server for the page (languagesproxy.mjs).
  // X-File-Size gives the page the size for its progress bar, also when a proxy in front compresses the answer.
  const languageFile = languageFileName(name);
  if (languageFile) {
    languages.get(languageFile).then(({ status, body, error }) => {
      if (error) console.warn(`languages/${languageFile}: ${error}`);
      res.writeHead(status, {
        'Content-Type': contentTypeOf(languageFile),
        'Cross-Origin-Embedder-Policy': 'require-corp',
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cache-Control': 'no-cache, no-transform',
        'Content-Length': body.length,
        'X-File-Size': body.length,
      });
      res.end(req.method === 'HEAD' ? undefined : body);
    });
    return;
  }
  const file = [join(site, name), join(root, name)].find(statOf);
  if (!file) {
    res.writeHead(404).end();
    return;
  }
  const stat = statOf(file);
  const encoding = encodings(file, stat, req.headers['accept-encoding'] ?? '')[0];
  // The browser keeps its copy and asks each time whether it changed ("no-cache" means revalidate,
  // not "don't store"). An unchanged file costs one small request and a 304, not a new download.
  // The file names never change between builds, so a long max-age would keep an old .wasm.
  const etag = `"${stat.size.toString(36)}-${Math.floor(stat.mtimeMs).toString(36)}${encoding ? `-${encoding.name}` : ''}"`;
  const headers = {
    'Content-Type': types[extname(file)] ?? (basename(file) === 'SHA256SUMS' ? types['.txt'] : 'application/octet-stream'),
    'Cross-Origin-Embedder-Policy': 'require-corp',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cache-Control': 'no-cache',
    ETag: etag,
    'Last-Modified': stat.mtime.toUTCString(),
    ...(COMPRESSIBLE.has(extname(file)) && allowed.length ? { Vary: 'Accept-Encoding' } : {}),
  };
  if (req.headers['if-none-match']?.split(',').map((s) => s.trim().replace(/^W\//, '')).includes(etag)) {
    res.writeHead(304, headers).end();
    return;
  }
  if (encoding) {
    res.writeHead(200, { ...headers, 'Content-Encoding': encoding.name, 'Content-Length': encoding.size });
    if (req.method === 'HEAD') res.end();
    else if (encoding.body) res.end(encoding.body);
    else send(encoding.path, res);
    return;
  }
  res.writeHead(200, { ...headers, 'Content-Length': stat.size });
  if (req.method === 'HEAD') res.end();
  else send(file, res);
};

// In a container (deploy/Dockerfile) node is process 1, which has no default handler for SIGTERM: without
// these, "docker stop" waits 10 s and then kills it.
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => process.exit(0));

(tls ? createSecureServer(tls, handler) : createServer(handler)).listen(port, host, () =>
  console.log(`WebAssembly version: ${scheme}://${host === '127.0.0.1' ? 'localhost' : host}:${port} (compression: ${allowed.join(', ') || 'none'})`));
