// Item L23a3: puts the page of the whole homr in the browser together in .cache/conversao/homr-web/ (outside Git):
// the page (homr-web/), onnxruntime-web, Pyodide with numpy, OpenCV and Pillow, homr's Python code with homr_patch.py
// (as on the conversion service) in homr.zip, its models (models/fp32, and models/int8 when homr_int8.py made them),
// and the tests: the images and the MusicXML that homr gave outside the browser (L23d3's last run, in
// .cache/conversao/l23d3/outfinal/). Prints what each part weighs, as is.
//   node tools/leve/conversao/homr-web-prepare.mjs
// Needs: .cache/conversao/py (homr 1.0.0, L23a), .cache/conversao/npm with onnxruntime-web 1.31.1 and pyodide 314.0.8
// (cd .cache/conversao/npm && npm install onnxruntime-web@1.31.1 pyodide@314.0.8). The packages of Pyodide come from
// its own distribution (cdn.jsdelivr.net/pyodide), checked against the sha256 of its pyodide-lock.json.
// Serve it with:  node tools/leve/serve.mjs .cache/conversao/homr-web   (homr-web-measure.mjs does it by itself)
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const cache = join(repo, '.cache/conversao');
const out = join(cache, 'homr-web');
const npm = join(cache, 'npm/node_modules');
const python = join(cache, process.platform === 'win32' ? 'py/Scripts/python.exe' : 'py/bin/python');
const homrPackage = join(cache, process.platform === 'win32' ? 'py/Lib/site-packages/homr' : 'py/lib/python3.12/site-packages/homr');
const int8 = join(cache, 'homr-int8');
const finals = join(cache, 'l23d3/outfinal');
const downloads = join(cache, 'pyodide-dl');
const PYODIDE = '314.0.8';
const PACKAGES = ['numpy', 'opencv-python', 'pillow', 'typing-extensions'];

for (const need of [join(npm, 'onnxruntime-web/dist'), join(npm, 'pyodide/pyodide.mjs'), homrPackage]) {
  if (!existsSync(need)) {
    console.error(`missing: ${need} (see the start of this file)`);
    process.exit(1);
  }
}
const pyodideVersion = JSON.parse(readFileSync(join(npm, 'pyodide/package.json'), 'utf8')).version;
if (pyodideVersion !== PYODIDE) throw new Error(`pyodide ${pyodideVersion}, expected ${PYODIDE}`);

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const page = fileURLToPath(new URL('homr-web/', import.meta.url));
for (const file of ['index.html', 'pagina.mjs', 'homr.worker.mjs', 'homr.css']) cpSync(join(page, file), join(out, file));
cpSync(fileURLToPath(new URL('web/style.css', import.meta.url)), join(out, 'style.css'));

// As the page of L23a: the app's policy (leve/public/_headers) without Analytics, and COOP and COEP for
// crossOriginIsolated (more than one thread for the models). 'unsafe-eval': Pyodide and the WebAssembly of both.
writeFileSync(join(out, '_headers'), `/*
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Embedder-Policy: require-corp
  Content-Security-Policy: default-src 'none'; script-src 'self' blob: 'unsafe-eval'; worker-src 'self' blob:; style-src 'self'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self' blob: data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
`);

mkdirSync(join(out, 'ort'));
for (const file of ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
  cpSync(join(npm, 'onnxruntime-web/dist', file), join(out, 'ort', file));
}

// Pyodide: its core from npm, the packages from its distribution (kept in .cache/conversao/pyodide-dl/).
mkdirSync(join(out, 'pyodide'));
for (const file of ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json']) {
  cpSync(join(npm, 'pyodide', file), join(out, 'pyodide', file));
}
const lock = JSON.parse(readFileSync(join(npm, 'pyodide/pyodide-lock.json'), 'utf8'));
mkdirSync(downloads, { recursive: true });
const wanted = new Set();
const add = (name) => {
  if (wanted.has(name)) return;
  wanted.add(name);
  for (const dep of lock.packages[name].depends) add(dep);
};
PACKAGES.forEach(add);
for (const name of wanted) {
  const { file_name: file, sha256 } = lock.packages[name];
  const local = join(downloads, file);
  if (!existsSync(local)) {
    const response = await fetch(`https://cdn.jsdelivr.net/pyodide/v${PYODIDE}/full/${file}`);
    if (!response.ok) throw new Error(`${file}: ${response.status}`);
    writeFileSync(local, Buffer.from(await response.arrayBuffer()));
  }
  const got = createHash('sha256').update(readFileSync(local)).digest('hex');
  if (got !== sha256) throw new Error(`${file}: sha256 ${got}, expected ${sha256}`);
  cpSync(local, join(out, 'pyodide', file));
}

// homr's Python code (no models, no compiled files), with homr_patch.py, and the two modules of the page.
const stage = join(cache, 'homr-web-stage');
rmSync(stage, { recursive: true, force: true });
cpSync(homrPackage, join(stage, 'homr'), {
  recursive: true,
  filter: (src) => statSync(src).isDirectory() ? !src.endsWith('__pycache__') : /\.(py|json)$/.test(src),
});
execFileSync(python, ['-I', fileURLToPath(new URL('servico/homr_patch.py', import.meta.url)), join(stage, 'homr')], { stdio: 'inherit' });
for (const file of ['onnxruntime.py', 'melodraft_homr.py']) cpSync(join(page, file), join(stage, file));
execFileSync(python, ['-I', '-c', 'import shutil, sys; shutil.make_archive(sys.argv[1], "zip", sys.argv[2])', join(out, 'homr'), stage]);
rmSync(stage, { recursive: true, force: true });

// The models: those homr runs on the processor (not the _fp16 ones), as homr names them.
const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? walk(path) : [path];
});
mkdirSync(join(out, 'models/fp32'), { recursive: true });
for (const path of walk(homrPackage).filter((p) => p.endsWith('.onnx') && !p.endsWith('_fp16.onnx'))) {
  cpSync(path, join(out, 'models/fp32', path.split(/[\\/]/).pop()));
}
if (existsSync(int8)) cpSync(int8, join(out, 'models/int8'), { recursive: true });

// The tests: the images homr read outside the browser (a PDF as the pages it made of it) and its MusicXML.
const labels = {
  demo_coral: 'demo: coral SATB (Amazing_grace)', demo_cordas: 'demo: quarteto de cordas (Fugue_1)',
  demo_metais: 'demo: metais (Brassed_Up)', demo_piano: 'demo: piano (All_Dudes)', sim_piano: 'demo: piano, foto simulada',
};
const tests = [];
for (const id of existsSync(finals) ? readdirSync(finals).sort() : []) {
  const dir = join(finals, id);
  // in order: in0, in1... (images) or in0, in0_1, in0_2... (the pages homr drew of a PDF)
  const order = (f) => f.match(/^in(\d+)(?:_(\d+))?\./).slice(1).map((n) => Number(n ?? 0));
  const images = readdirSync(dir).filter((f) => /^in\d+(_\d+)?\.(png|jpg)$/.test(f))
    .sort((a, b) => order(a)[0] - order(b)[0] || order(a)[1] - order(b)[1]);
  if (!images.length || !existsSync(join(dir, 'in0.musicxml'))) continue;
  mkdirSync(join(out, 'tests', id), { recursive: true });
  for (const image of images) cpSync(join(dir, image), join(out, 'tests', id, image));
  cpSync(join(dir, 'in0.musicxml'), join(out, 'tests', id, 'python.musicxml'));
  const [kind, name] = id.split('_', 2);
  const label = labels[id] ?? `${kind === 'photo' ? 'foto' : 'escaneada'}: ${name.replace(/^own-/, '').replace(/-p(\d+)$/, ', página $1')}`;
  tests.push({ id, label: `${label} (${images.length} ${images.length === 1 ? 'imagem' : 'imagens'})`, images });
}
// the photo the item's proof names first
tests.sort((a, b) => (b.id === 'photo_own-mister-gallagher-and-mister-shean-p1') - (a.id === 'photo_own-mister-gallagher-and-mister-shean-p1'));
writeFileSync(join(out, 'tests.json'), JSON.stringify(tests, null, 1));

const sizes = {};
for (const path of walk(out).filter((p) => !p.includes(`${join(out, 'tests')}`))) {
  sizes[path.slice(out.length + 1).replaceAll('\\', '/')] = +(statSync(path).size / 1e6).toFixed(2);
}
console.log(JSON.stringify({ tests: tests.map((t) => t.id), mb: sizes }, null, 1));
