// Writes a Brotli (.br) and a gzip (.gz) copy next to every text file of the built site, at the highest
// quality, so the server sends them as they are (Caddy's `precompressed br gzip`) instead of compressing on
// every request. A copy that is not smaller than its file is not written. Run on the build in the Dockerfile:
//   node scripts/precompress.mjs dist
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const TEXT = new Set(['.html', '.css', '.js', '.mjs', '.json', '.svg', '.xml', '.txt', '.webmanifest']);
const root = process.argv[2];
if (!root) {
  console.error('usage: node scripts/precompress.mjs <dir>');
  process.exit(2);
}

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });

let files = 0;
let before = 0;
let afterBr = 0;
for (const file of walk(root)) {
  if (!TEXT.has(extname(file).toLowerCase())) continue;
  const data = readFileSync(file);
  const br = brotliCompressSync(data, {
    params: {
      [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT,
      [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY,
      [constants.BROTLI_PARAM_SIZE_HINT]: data.length,
    },
  });
  const gz = gzipSync(data, { level: 9 });
  if (br.length < data.length) writeFileSync(file + '.br', br);
  if (gz.length < data.length) writeFileSync(file + '.gz', gz);
  files++;
  before += data.length;
  afterBr += Math.min(br.length, data.length);
}
console.log(`precompressed ${files} files: ${before} bytes, ${afterBr} in Brotli`);
