// Checks the site image as Coolify would serve it (item 3e), with keys/coolify-local.sh up: through Traefik's
// HTTPS and its compress middleware, the .wasm and the scripts arrive as the very .br files of the build (so
// Traefik neither compressed them again nor decoded them), with the headers the app needs (COOP and COEP for
// SharedArrayBuffer, the type, no-cache with an ETag that answers 304); the big files (the complete source
// and the Qt sources) arrive whole; and a malformed address gets a 400 without stopping the server.
// With the middleware on (Coolify's default), Traefik gzips the .xz archives again; PROXY_GZIP=0 (with
// PROXY_GZIP=0 keys/coolify-local.sh up) expects them as they are.
// Usage: node tools/engine-probe/keys/site-image-check.mjs [httpsBase] [httpBase] [buildDir]
//   defaults https://localhost:8443 http://localhost:8093 .cache/phase0/out/web
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { join } from 'node:path';
import zlib from 'node:zlib';

const httpsBase = process.argv[2] ?? 'https://localhost:8443';
const httpBase = process.argv[3] ?? 'http://localhost:8093';
const build = process.argv[4] ?? '.cache/phase0/out/web';
const CHROME = 'gzip, deflate, br, zstd';
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

// The raw bytes as they came over the wire (sha, size) and, with decode, also the body after undoing the
// Content-Encoding as a browser does (decodedSha)
const DECODERS = { gzip: zlib.createGunzip, br: zlib.createBrotliDecompress, zstd: zlib.createZstdDecompress };
function get(url, { method = 'GET', headers = {}, rawPath, decode = false } = {}) {
  const u = new URL(url);
  const lib = u.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const req = lib.request({ host: u.hostname, port: u.port, path: rawPath ?? u.pathname, method, headers, rejectUnauthorized: false }, (res) => {
      const hash = createHash('sha256');
      const decoded = createHash('sha256');
      let size = 0;
      res.on('data', (c) => { hash.update(c); size += c.length; });
      const encoding = res.headers['content-encoding'];
      const body = decode && DECODERS[encoding] ? res.pipe(DECODERS[encoding]()) : res;
      if (decode) body.on('data', (c) => decoded.update(c));
      body.on('end', () => resolve({ status: res.statusCode, headers: res.headers, size, sha: hash.digest('hex'), decodedSha: decode ? decoded.digest('hex') : null, seconds: (Date.now() - started) / 1000 }));
      body.on('error', reject);
    });
    req.on('error', reject);
    req.end();
  });
}
const shaOf = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');

for (const name of ['MuseScoreStudio.wasm', 'MuseScoreStudio.js', 'MuseAudio.js']) {
  const r = await get(`${httpsBase}/${name}`, { headers: { 'Accept-Encoding': CHROME } });
  const br = join(build, `${name}.br`);
  check(`https ${name}: Content-Encoding br`, r.status === 200 && r.headers['content-encoding'] === 'br', `${r.status} ${r.headers['content-encoding']}`);
  check(`https ${name}: the bytes are the build's .br`, r.sha === shaOf(br) && r.size === statSync(br).size, `${r.size} bytes, ${r.seconds.toFixed(1)} s`);
  check(`https ${name}: COOP and COEP`, r.headers['cross-origin-opener-policy'] === 'same-origin' && r.headers['cross-origin-embedder-policy'] === 'require-corp');
  if (name.endsWith('.wasm')) check(`https ${name}: application/wasm`, r.headers['content-type'] === 'application/wasm', r.headers['content-type']);
  const again = await get(`${httpsBase}/${name}`, { method: 'HEAD', headers: { 'Accept-Encoding': CHROME, 'If-None-Match': r.headers.etag } });
  check(`https ${name}: no-cache, and 304 for the same ETag`, r.headers['cache-control'] === 'no-cache' && again.status === 304, `${r.headers.etag} -> ${again.status}`);
}

// A browser that takes no compression gets the file as it is (Traefik must not add its own)
const plain = await get(`${httpsBase}/MuseScoreStudio.wasm`, { method: 'HEAD', headers: { 'Accept-Encoding': 'identity' } });
check('https .wasm without compression: as it is', !plain.headers['content-encoding'] && Number(plain.headers['content-length']) === statSync(join(build, 'MuseScoreStudio.wasm')).size, `${plain.headers['content-length']} bytes`);

for (const path of ['source/MuseScore-4.7.6-web-source.tar.xz', 'source/qt-6.10.2/qtbase-everywhere-src-6.10.2.tar.xz', 'source/qt-6.10.2/qtdeclarative-everywhere-src-6.10.2.tar.xz']) {
  const r = await get(`${httpsBase}/${path}`, { headers: { 'Accept-Encoding': CHROME }, decode: true });
  const again = r.headers['content-encoding'];
  check(`https ${path}: whole, as a browser saves it`, r.status === 200 && r.decodedSha === shaOf(join(build, path)), `${(r.size / 1048576).toFixed(1)} MB in ${r.seconds.toFixed(1)} s`);
  // Only with the proxy's compression off (Coolify: "Enable gzip compression" unticked) does the archive go
  // as it is, with its size: compressing an .xz again saves nothing and leaves the download without a total.
  const expectAsIs = process.env.PROXY_GZIP === '0';
  check(`https ${path}: ${expectAsIs ? 'as it is, with Content-Length' : 'compressed again by the proxy (Coolify\'s default gzip)'}`,
    expectAsIs ? !again && Number(r.headers['content-length']) === r.size : Boolean(again), again ?? `Content-Length ${r.headers['content-length']}`);
}
const sums = await get(`${httpsBase}/source/qt-6.10.2/SHA256SUMS`);
check('https SHA256SUMS: text', sums.status === 200 && sums.headers['content-type']?.startsWith('text/plain'), sums.headers['content-type']);
const page = await get(`${httpsBase}/source.html`, { headers: { 'Accept-Encoding': CHROME } });
check('https source.html: 200', page.status === 200, `${page.headers['content-encoding'] ?? 'none'}`);

// Over plain http at the container itself, a malformed address (a lone %) is refused and the server stays up
const bad = await get(`${httpBase}/`, { rawPath: '/%E0%A4%A' });
const after = await get(`${httpBase}/`);
check('http malformed address: 400, and the server answers after it', bad.status === 400 && after.status === 200, `${bad.status} then ${after.status}`);
const badTls = await get(`${httpsBase}/`, { rawPath: '/%E0%A4%A' });
const afterTls = await get(`${httpsBase}/`);
check('https malformed address: refused, and the site answers after it', badTls.status >= 400 && badTls.status < 500 && afterTls.status === 200, `${badTls.status} then ${afterTls.status}`);

const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
