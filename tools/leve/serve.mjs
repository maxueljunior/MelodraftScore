// A plain static server for the built light version (dist-leve/), compressing with Brotli as a web host would.
//   node tools/leve/serve.mjs [dir] [--port N] [--no-brotli]
// Compressed copies are kept in .cache/leve/br/ (keyed by content), so only the first run is slow.
// `serve()` is also used by the browser test and by measure-app.mjs, which read `sent` to know what was downloaded.
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants } from 'node:zlib';
import { cacheDir } from './engine.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm',
  '.xml': 'application/xml',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.otf': 'font/otf',
  '.ttf': 'font/ttf',
  '.mp4': 'video/mp4',
};
const brDir = join(cacheDir, 'br');

function brotli(bytes) {
  const file = join(brDir, `${createHash('sha1').update(bytes).digest('hex')}.br`);
  if (existsSync(file)) return readFileSync(file);
  const out = brotliCompressSync(bytes, {
    params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: bytes.length },
  });
  mkdirSync(brDir, { recursive: true });
  writeFileSync(file, out);
  return out;
}

/**
 * @param {string} dir
 * @param {{ port?: number, compress?: boolean }} [options]
 * @returns {Promise<{ url: string, sent: { path: string, bytes: number, encoding: string }[], close: () => Promise<void> }>}
 */
export async function serve(dir, { port = 0, compress = true } = {}) {
  const root = resolve(dir);
  const sent = [];
  const server = createServer((request, response) => {
    let path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = resolve(join(root, path));
    if (!file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile()) {
      response.writeHead(404).end();
      return;
    }
    let body = readFileSync(file);
    const headers = { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' };
    let encoding = 'identity';
    if (compress && /\bbr\b/.test(request.headers['accept-encoding'] ?? '') && !['.png', '.sf3', '.mp4'].includes(extname(file))) {
      body = brotli(body);
      headers['content-encoding'] = encoding = 'br';
    }
    sent.push({ path, bytes: body.length, encoding });
    response.writeHead(200, headers).end(body);
  });
  await new Promise((done) => server.listen(port, '127.0.0.1', done));
  return {
    url: `http://127.0.0.1:${server.address().port}/`,
    sent,
    close: () => new Promise((done) => server.close(() => done())),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const i = args.indexOf('--port');
  const port = i < 0 ? 4174 : Number(args.splice(i, 2)[1]);
  const compress = !args.includes('--no-brotli');
  const dir = args.find((a) => !a.startsWith('--')) ?? 'dist-leve';
  const { url } = await serve(dir, { port, compress });
  console.log(`${dir} at ${url}${compress ? ' (Brotli)' : ''}`);
}
