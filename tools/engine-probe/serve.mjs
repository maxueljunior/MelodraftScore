// Static server for the WebAssembly build. Files in tools/engine-probe/site come first,
// so the app opens on our own page instead of the build's demo page.
// Usage: node tools/engine-probe/serve.mjs <dir> [port]
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { gzipSync } from 'node:zlib';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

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
};

if (!existsSync(join(root, 'MuseScoreStudio.wasm'))) {
  console.error(`No WebAssembly build in ${root}. Build it first: bash tools/engine-probe/rebuild.sh <run name>`);
  process.exit(1);
}

const isFile = (path) => {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
};

// COMPRESS=gzip sends text and .wasm files gzipped, as an ordinary web host would. Each file is
// compressed once, on its first request, and kept in memory. Without it, files go out as they are.
const compress = process.env.COMPRESS === 'gzip';
const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.wasm', '.json', '.svg']);
const gzipped = new Map();
const gzipOf = (file) => {
  if (!gzipped.has(file)) gzipped.set(file, gzipSync(readFileSync(file), { level: 9 }));
  return gzipped.get(file);
};

// HOST=0.0.0.0 lets a phone or tablet on the same network open it, at this computer's address.
// That address is plain http, so the browser treats the page as not secure (see docs/EVIDENCE.md, section 8).
const host = process.env.HOST ?? '127.0.0.1';

createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  const name = path === '.' || path === '' ? 'index.html' : path;
  const file = [join(site, name), join(root, name)].find(isFile);
  if (!file) {
    res.writeHead(404).end();
    return;
  }
  const headers = {
    'Content-Type': types[extname(file)] ?? 'application/octet-stream',
    'Cross-Origin-Embedder-Policy': 'require-corp',
    'Cross-Origin-Opener-Policy': 'same-origin',
  };
  if (compress && COMPRESSIBLE.has(extname(file)) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) {
    const body = gzipOf(file);
    res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', 'Content-Length': body.length, Vary: 'Accept-Encoding' });
    res.end(body);
    return;
  }
  res.writeHead(200, { ...headers, 'Content-Length': statSync(file).size });
  createReadStream(file).pipe(res);
}).listen(port, host, () => console.log(`WebAssembly version: http://${host === '127.0.0.1' ? 'localhost' : host}:${port}${compress ? ' (gzip)' : ''}`));
