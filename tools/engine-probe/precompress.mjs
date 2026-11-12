// Compresses the build once, ahead of time, so serve.mjs can send each file in the smallest
// encoding the browser accepts. Writes <file>.gz, <file>.br and <file>.zst next to each text file
// and the .wasm. Brotli at its highest level takes minutes for the .wasm, which is why it isn't done
// on request. A file whose compressed copy is already newer than it is skipped.
// Usage: node tools/engine-probe/precompress.mjs [dir]   (default .cache/phase0/out/web)
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { promisify } from 'node:util';
import zlib from 'node:zlib';

const dir = process.argv[2] ?? '.cache/phase0/out/web';
// Item 2e3e: and the braille tables (braille-tables/, liblouis's text files)
export const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.wasm', '.json', '.svg', '.qm', '.txt', '.diff', '.ctb', '.cti', '.dic', '.dis', '.mus', '.tbl', '.utb', '.uti']);

const ENCODINGS = [
  ['gz', promisify(zlib.gzip), { level: 9 }],
  ['br', promisify(zlib.brotliCompress), (size) => ({
    params: {
      [zlib.constants.BROTLI_PARAM_QUALITY]: 11,
      [zlib.constants.BROTLI_PARAM_SIZE_HINT]: size,
      // 24 is the largest window browsers accept; the "large window" mode isn't supported by them.
      [zlib.constants.BROTLI_PARAM_LGWIN]: 24,
      [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_GENERIC,
    },
  })],
  // Browsers limit the zstd window to 8 MB, so the level stays at 19 (level 20 and up use larger windows).
  ['zst', promisify(zlib.zstdCompress), { params: { [zlib.constants.ZSTD_c_compressionLevel]: 19, [zlib.constants.ZSTD_c_windowLog]: 23 } }],
];

const files = [];
const walk = (d) => {
  for (const entry of readdirSync(d, { withFileTypes: true })) {
    const path = join(d, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (COMPRESSIBLE.has(extname(entry.name)) && statSync(path).size > 1024) files.push(path);
  }
};
walk(dir);

const mtime = (path) => {
  try {
    return statSync(path).mtimeMs;
  } catch {
    return -1;
  }
};

const rows = [];
// A few at a time (item 2e3e): with the 421 braille tables, starting every compression at once ran out of memory
// (each zstd context at level 19 takes tens of MB)
const tasks = files.flatMap((file) => ENCODINGS.map((encoding) => [file, encoding]));
const pool = async (worker, n) => {
  let next = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (next < tasks.length) await worker(tasks[next++]);
  }));
};
await pool(async ([file, [ext, compress, options]]) => {
  const target = `${file}.${ext}`;
  const source = readFileSync(file);
  if (mtime(target) >= mtime(file)) {
    rows.push([relative(dir, file), ext, source.length, statSync(target).size, 'kept']);
    return;
  }
  const started = Date.now();
  const out = await compress(source, typeof options === 'function' ? options(source.length) : options);
  writeFileSync(target, out);
  rows.push([relative(dir, file), ext, source.length, out.length, `${((Date.now() - started) / 1000).toFixed(1)} s`]);
}, 4);

rows.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
console.log('| File | Encoding | Size (bytes) | Compressed (bytes) | Time |');
console.log('|---|---|---|---|---|');
for (const [file, ext, size, out, time] of rows) console.log(`| ${file} | ${ext} | ${size} | ${out} | ${time} |`);
