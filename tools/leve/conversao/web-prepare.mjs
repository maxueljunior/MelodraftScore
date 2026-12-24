// Item L23a: puts the measuring page together in .cache/conversao/web/ (outside Git): the page (web/), onnxruntime-web,
// the models of homr (from the Python environment of homr_record.py) and of Transkun (transkun_export.py), and the
// recorded inputs and outputs. Then prints what each part weighs, as is and with Brotli (rule 5 of docs/LEVE.md).
//   node tools/leve/conversao/web-prepare.mjs
// Serve it with:  node tools/leve/serve.mjs .cache/conversao/web [--https]   (--https: for the iPhone, item L23a2)
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants } from 'node:zlib';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const cache = join(repo, '.cache/conversao');
const out = join(cache, 'web');
const ortDist = join(cache, 'npm/node_modules/onnxruntime-web/dist');
const homrPackage = join(cache, 'py/Lib/site-packages/homr');
const homrRecorded = join(cache, 'homr-rec');
const transkunDir = join(cache, 'transkun-rec');

if (!existsSync(ortDist)) {
  console.error('onnxruntime-web missing: cd .cache/conversao/npm && npm install onnxruntime-web');
  process.exit(1);
}
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(fileURLToPath(new URL('web/', import.meta.url)), out, { recursive: true });

// The app's own policy (leve/public/_headers), without Analytics, and the two headers for crossOriginIsolated, which
// onnxruntime-web needs for more than one thread. The app itself has no Cross-Origin-Opener-Policy (see its _headers).
writeFileSync(join(out, '_headers'), `/*
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
  Content-Security-Policy: default-src 'none'; script-src 'self' blob: 'unsafe-eval'; worker-src 'self' blob:; style-src 'self'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self' blob: data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
`);

mkdirSync(join(out, 'ort'));
for (const file of ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm',
  'ort.webgpu.min.mjs', 'ort-wasm-simd-threaded.asyncify.mjs', 'ort-wasm-simd-threaded.asyncify.wasm']) {
  cpSync(join(ortDist, file), join(out, 'ort', file));
}

const tests = [];
const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? walk(path) : [path];
});

if (existsSync(homrRecorded)) {
  mkdirSync(join(out, 'models/homr'), { recursive: true });
  for (const path of walk(homrPackage).filter((p) => p.endsWith('.onnx') && !p.endsWith('_fp16.onnx'))) {
    const base = path.split(/[\\/]/).pop();
    const name = base.startsWith('segnet') ? 'segnet' : base.startsWith('encoder') ? 'encoder'
      : base.startsWith('decoder') ? 'decoder' : base.split('-')[0].split('.')[0];
    cpSync(path, join(out, 'models/homr', `${name}.onnx`));
  }
  mkdirSync(join(out, 'data/homr'), { recursive: true });
  cpSync(join(homrRecorded, 'decoder.json'), join(out, 'data/homr/decoder.json'));
  const labels = { piano: 'piano (All_Dudes)', coral: 'coral SATB (Amazing_grace)', cordas: 'quarteto de cordas (Fugue_1)', metais: 'metais (Brassed_Up)' };
  for (const doc of readdirSync(homrRecorded)) {
    const dir = join(homrRecorded, doc);
    if (!statSync(dir).isDirectory() || !existsSync(join(dir, 'manifest.json'))) continue;
    mkdirSync(join(out, 'data/homr', doc));
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.bin') || f === 'manifest.json')) {
      cpSync(join(dir, file), join(out, 'data/homr', doc, file));
    }
    const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
    tests.push({ id: `homr-${doc}`, kind: 'homr', doc, label: `homr: ${labels[doc] ?? doc}, ${manifest.segnet.length} página(s)` });
  }
}

if (existsSync(join(transkunDir, 'tests.json'))) {
  mkdirSync(join(out, 'models/transkun'), { recursive: true });
  for (const name of ['transkun.onnx', 'attributes.onnx']) cpSync(join(transkunDir, name), join(out, 'models/transkun', name));
  cpSync(join(transkunDir, 'data'), join(out, 'data/transkun'), { recursive: true });
  for (const test of JSON.parse(readFileSync(join(transkunDir, 'tests.json'), 'utf8'))) {
    // and the same with only the first two segments of 8 s, for a phone: the time per segment is what counts there
    tests.push(test, { ...test, id: `${test.id}-2`, segments: 2, label: `${test.label.replace(/ \(.*\)$/, '')}, só os 2 primeiros trechos de 8 s` });
  }
}
writeFileSync(join(out, 'tests.json'), JSON.stringify(tests, null, 1));

// What each part weighs: as is and with Brotli (quality 11 as serve.mjs; slow, so kept by content in brotli-sizes.json).
const known = existsSync(join(cache, 'brotli-sizes.json')) ? JSON.parse(readFileSync(join(cache, 'brotli-sizes.json'), 'utf8')) : {};
const brotli = (bytes) => {
  const key = createHash('sha1').update(bytes).digest('hex');
  known[key] ??= brotliCompressSync(bytes, {
    params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: bytes.length, [constants.BROTLI_PARAM_LGWIN]: 24 },
  }).length;
  return known[key];
};
const sizes = {};
for (const dir of ['ort', 'models/homr', 'models/transkun']) {
  if (!existsSync(join(out, dir))) continue;
  for (const file of readdirSync(join(out, dir))) {
    const bytes = readFileSync(join(out, dir, file));
    sizes[`${dir}/${file}`] = { mb: +(bytes.length / 1e6).toFixed(2), brotli_mb: +(brotli(bytes) / 1e6).toFixed(2) };
  }
}
writeFileSync(join(cache, 'brotli-sizes.json'), JSON.stringify(known));
writeFileSync(join(cache, 'web-sizes.json'), JSON.stringify(sizes, null, 1));
console.log(JSON.stringify({ tests: tests.map((t) => t.id), sizes }, null, 1));
