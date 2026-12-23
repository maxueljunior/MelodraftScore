// A plain static server for the built light version (dist-leve/), compressing with Brotli as a web host would.
//   node tools/leve/serve.mjs [dir] [--port N] [--no-brotli] [--https] [--converter=http://127.0.0.1:8124]
// Compressed copies are kept in .cache/leve/br/ (keyed by content), so only the first run is slow.
// `serve()` is also used by the browser test and by measure-app.mjs, which read `sent` to know what was downloaded.
// `--https` (item L7i, npm run iphone:leve): on https, to the whole network, with this computer's own certificate
// (https-cert.mjs), for an iPhone on the same Wi-Fi; and on http at the next port, a page that gives the iPhone the
// certificate to install and scores to open (for items L7h and L5u: some of tests/fixtures, MuseScore's bigger demo
// scores this computer has in .cache/, and any put in .cache/leve/iphone/), and sends the rest to the app.
// `--converter=` (item L23u): Convert file with a conversion service run on this computer (the container of
// tools/leve/conversao/servico/), through this server: the published one answers only the published app, and never an
// address of the network. The app served has the service's address changed to this server's /converter.
import { createHash } from 'node:crypto';
import { createServer, request as ask } from 'node:http';
import { createServer as createSecureServer } from 'node:https';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants } from 'node:zlib';
import { cacheDir } from './engine.mjs';
import { httpsCert } from './https-cert.mjs';
import { localHeaders } from './pages-headers.mjs';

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
const CONVERTER_ADDRESS = 'https://convert.melodraft.com'; // (leve/src/addresses.ts)
const APP_ADDRESS = 'https://app.melodraft.com';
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

const closing = (server) => new Promise((done) => server.close(() => done()));

/**
 * @param {string} dir
 * @param {{ port?: number, compress?: boolean, https?: boolean, converter?: string }} [options]
 * @returns {Promise<{ url: string, certificateUrl?: string, addresses?: string[], sent: { path: string, bytes: number, encoding: string }[], close: () => Promise<unknown> }>}
 */
export async function serve(dir, { port = 0, compress = true, https = false, converter } = {}) {
  // (a service of this computer only: what the phone sends must not go to the published one as if from the app)
  if (converter && !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(converter)) throw new Error('--converter takes a service of this computer, as http://127.0.0.1:8124');
  const root = resolve(dir);
  const sent = [];
  const secure = https ? httpsCert() : null;
  // Item L19: under the published app's headers, its Content-Security-Policy above all (a folder may have none)
  const published = existsSync(join(root, '_headers')) ? localHeaders(join(root, '_headers')) : () => ({});
  const handle = (request, response) => {
    if (converter && request.url.startsWith('/converter/')) {
      toConverter(converter, request, response);
      return;
    }
    let path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = resolve(join(root, path));
    if (!file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile()) {
      response.writeHead(404).end();
      return;
    }
    let body = readFileSync(file);
    if (converter && extname(file) === '.js') body = Buffer.from(body.toString('utf8').replaceAll(CONVERTER_ADDRESS, '/converter'));
    // (what has its hash in its address is kept, as from the published site: the app takes the files of a piece before it
    // imports them, item L29; not with --converter, which changes what is in them)
    const cache = !converter && /^\/(assets|v)\//.test(path) ? 'public, max-age=31536000, immutable' : 'no-cache';
    const headers = { ...published(path), 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': cache };
    let encoding = 'identity';
    if (compress && /\bbr\b/.test(request.headers['accept-encoding'] ?? '') && !['.png', '.sf3', '.mp4'].includes(extname(file))) {
      body = brotli(body);
      headers['content-encoding'] = encoding = 'br';
    }
    sent.push({ path, bytes: body.length, encoding });
    response.writeHead(200, headers).end(body);
  };
  const server = secure ? createSecureServer({ key: secure.key, cert: secure.cert }, handle) : createServer(handle);
  await new Promise((done) => server.listen(port, secure ? '0.0.0.0' : '127.0.0.1', done));
  const at = server.address().port;
  if (!secure) return { url: `http://127.0.0.1:${at}/`, sent, close: () => closing(server) };
  const helper = certificatePage(secure.ca, at, testScores());
  await new Promise((done) => helper.listen(at + 1, '0.0.0.0', done));
  const host = secure.addresses[0] ?? '127.0.0.1';
  return {
    url: `https://${host}:${at}/`,
    certificateUrl: `http://${host}:${at + 1}/`,
    addresses: secure.addresses,
    sent,
    close: () => Promise.all([closing(server), closing(helper)]),
  };
}

/** A request of Convert file, to the service of this computer, as Cloudflare brings one of the app's (each phone its own
 *  person: the service counts by address). */
function toConverter(converter, request, response) {
  const headers = { ...request.headers, origin: APP_ADDRESS, 'x-forwarded-for': '173.245.48.1', 'cf-connecting-ip': request.socket.remoteAddress?.replace(/^::ffff:/, '') ?? '127.0.0.1' };
  delete headers.host;
  const there = ask(`${converter}${request.url.slice('/converter'.length)}`, { method: request.method, headers }, (answer) => {
    response.writeHead(answer.statusCode ?? 502, answer.headers);
    answer.pipe(response);
  });
  there.on('error', () => {
    if (response.headersSent) response.destroy();
    else response.writeHead(502, { 'content-type': 'application/json' }).end('{"error":"internal"}');
  });
  response.on('close', () => there.destroy());
  request.pipe(there);
}

/** Item L7i: scores for the measures on the iPhone, as { name: path }: some of tests/fixtures, MuseScore's demo scores
 *  this computer has (goldberg: 119 pages), and the files in .cache/leve/iphone/. */
function testScores() {
  const found = {};
  const repo = fileURLToPath(new URL('../../', import.meta.url));
  for (const path of [
    'tests/fixtures/canvas/triumph.mscz',
    'tests/fixtures/canvas/reunion.mscz',
    'tests/fixtures/playback/repeats.mscz',
    '.cache/phase0/cmp/scores/goldberg.mscz',
    '.cache/phase0/cmp/scores/All_Dudes.mscz',
    '.cache/phase0/cmp/scores/Amazing_grace.mscz',
  ]) {
    if (existsSync(join(repo, path))) found[basename(path)] = join(repo, path);
  }
  const own = join(cacheDir, 'iphone');
  if (existsSync(own)) for (const name of readdirSync(own)) if (statSync(join(own, name)).isFile()) found[name] = join(own, name);
  return found;
}

const escapeHtml = (text) => text.replace(/[<>&"]/g, (char) => `&#${char.charCodeAt(0)};`);

/** Item L7i: on http, the page that gives the iPhone the certificate to install (Safari cannot open the https address
 *  before it trusts it), the scores to test with, and the way to the app; any other address goes to the app on https. */
function certificatePage(ca, httpsPort, scores) {
  return createServer((request, response) => {
    const host = (request.headers.host ?? '127.0.0.1').replace(/:\d+$/, '');
    const app = `https://${host}:${httpsPort}/#medir`;
    const path = new URL(request.url, 'http://x').pathname;
    if (path === '/notavia-local.crt') {
      response.writeHead(200, { 'content-type': 'application/x-x509-ca-cert', 'content-disposition': 'attachment; filename="notavia-local.crt"' }).end(ca);
      return;
    }
    const score = path.startsWith('/partituras/') ? scores[decodeURIComponent(path.slice('/partituras/'.length))] : undefined;
    if (score) {
      const name = basename(score).replace(/"/g, '');
      response.writeHead(200, { 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename="${name}"` }).end(readFileSync(score));
      return;
    }
    if (path !== '/') {
      response.writeHead(302, { location: app }).end();
      return;
    }
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' }).end(`<!doctype html>
<html lang="pt-BR">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Melodraft no iPhone</title>
<style>
  body { font: 17px/1.45 -apple-system, system-ui, sans-serif; margin: 24px; max-width: 34em; color: #0d1120; background: #eeeae0; }
  h1 { font-size: 25px; margin: 0 0 12px; }
  h2 { font-size: 20px; margin: 32px 0 8px; }
  ol { padding-left: 1.2em; }
  li { margin: 6px 0; }
  a { display: block; margin: 14px 0; padding: 14px 16px; min-height: 44px; box-sizing: border-box; color: #0d1120; font-weight: 700; text-decoration: none; border: 1px solid #0d1120; background: #f7f5ee; }
  a.go { background: #ff7a33; border-color: #ec6420; }
  a:focus-visible { outline: 2px solid #1f3e9e; outline-offset: 2px; }
</style>
<h1>Melodraft no iPhone</h1>
<ol>
  <li>Toque em <b>Baixar o certificado</b> e em <b>Permitir</b>.</li>
  <li>Abra <b>Ajustes</b>, toque em <b>Perfil Baixado</b> e em <b>Instalar</b>.</li>
  <li>Em <b>Ajustes &gt; Geral &gt; Sobre &gt; Ajustes de Confiança de Certificados</b>, ligue <b>Notavia local</b>.</li>
  <li>Volte aqui e toque em <b>Abrir o Melodraft</b>.</li>
</ol>
<a href="/notavia-local.crt">Baixar o certificado</a>
<a class="go" href="${app}">Abrir o Melodraft</a>
<h2>Partituras para testar</h2>
<p>Toque numa partitura e em <b>Baixar</b>: ela vai para o app Arquivos, em Downloads. No Melodraft, abra pelo botão de abrir.</p>
${Object.keys(scores)
  .map((name) => `<a href="/partituras/${encodeURIComponent(name)}">${escapeHtml(name)}</a>`)
  .join('\n')}
</html>
`);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const i = args.indexOf('--port');
  const port = i < 0 ? 4174 : Number(args.splice(i, 2)[1]);
  const compress = !args.includes('--no-brotli');
  const https = args.includes('--https');
  // (item L23a2: PowerShell's npm drops the `--` before it, and npm then keeps the option for itself, in this variable)
  const converter = args.find((a) => a.startsWith('--converter='))?.slice('--converter='.length) ?? process.env.npm_config_converter;
  const dir = args.find((a) => !a.startsWith('--')) ?? 'dist-leve';
  const served = await serve(dir, { port, compress, https, converter });
  console.log(`${dir} at ${served.url}${compress ? ' (Brotli)' : ''}`);
  if (converter) console.log(`Converter arquivo: pelo serviço deste computador, ${converter}`);
  if (https) {
    console.log(`\nNo iPhone, no Safari, na mesma rede Wi-Fi: ${served.certificateUrl}`);
    console.log(`Depois de confiar no certificado: ${served.url}#medir`);
    if (served.addresses.length > 1) console.log(`(outros endereços deste computador: ${served.addresses.slice(1).join(', ')})`);
  }
}
