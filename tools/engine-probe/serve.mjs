// Static server for the WebAssembly build. Files in tools/engine-probe/site come first,
// so the app opens on our own page instead of the build's demo page.
// Usage: node tools/engine-probe/serve.mjs <dir> [port]
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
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

createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  const name = path === '.' || path === '' ? 'index.html' : path;
  const file = [join(site, name), join(root, name)].find(isFile);
  if (!file) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, {
    'Content-Type': types[extname(file)] ?? 'application/octet-stream',
    'Cross-Origin-Embedder-Policy': 'require-corp',
    'Cross-Origin-Opener-Policy': 'same-origin',
  });
  createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`WebAssembly version: http://localhost:${port}`));
