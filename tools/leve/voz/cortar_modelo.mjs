// Item L26b: the model that montar_modelo.py and pedacos.py made, in the parts the app downloads (leve/src/voice/whisper.worker.ts): Cloudflare
// Pages takes files of up to 25 MiB. Each part is packed (gzip), two thirds of it to download. They go to .cache/leve/voice/, outside Git, from
// where the app is served and built.
//   node cortar_modelo.mjs <model folder> <small|base>
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const PART = 16 * 1024 * 1024;
const [folder, size] = process.argv.slice(2);
const out = fileURLToPath(new URL(`../../../.cache/leve/voice/${size}/`, import.meta.url));
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const hash = createHash('sha256');
const index = { ...JSON.parse(readFileSync(join(folder, 'model.json'), 'utf8')), version: '', size: 0 };
for (const half of ['encoder', 'decoder']) {
  const bytes = readFileSync(join(folder, `${half}.onnx`));
  hash.update(bytes);
  index[half] = [];
  for (let from = 0, i = 0; from < bytes.length; from += PART, i += 1) {
    const part = bytes.subarray(from, from + PART);
    const file = `${half}.${i}.bin`;
    const packed = gzipSync(part, { level: 9 });
    writeFileSync(join(out, file), packed);
    index[half].push({ file, size: part.length, packed: packed.length });
    index.size += packed.length;
  }
}
copyFileSync(join(folder, 'vocabulary.json'), join(out, 'vocabulary.json'));
hash.update(readFileSync(join(folder, 'vocabulary.json')));
index.version = hash.digest('hex').slice(0, 12);
writeFileSync(join(out, 'index.json'), JSON.stringify(index));
console.log(size, index.version, `${(index.size / 1e6).toFixed(0)} MB in ${index.encoder.length + index.decoder.length} parts`);
