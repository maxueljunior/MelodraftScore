// Builds the Worker into dist-vitrine/worker.js: one file, with the page's style and script inside it as text.
//   node vitrine/build.mjs
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

const browsers = ['safari16', 'chrome111', 'firefox115'];
const text = async (path, options) => {
  const out = await build({ entryPoints: [here(path)], bundle: true, minify: true, write: false, charset: 'utf8', target: browsers, ...options });
  return { contents: out.outputFiles[0].text.trim(), loader: 'text' };
};

/** "page:style" and "page:script": the page's own files, small, as the text that index.ts imports. */
const page = {
  name: 'page',
  setup(b) {
    b.onResolve({ filter: /^page:/ }, ({ path }) => ({ path, namespace: 'page' }));
    b.onLoad({ filter: /^page:style$/, namespace: 'page' }, () => text('./src/client/style.css', { external: ['/archivo.woff2'] }));
    b.onLoad({ filter: /^page:script$/, namespace: 'page' }, () => text('./src/client/app.ts', { format: 'esm' }));
  },
};

export async function bundle() {
  const out = await build({
    entryPoints: [here('./src/index.ts')],
    bundle: true,
    minify: true,
    write: false,
    format: 'esm',
    target: 'es2022',
    charset: 'utf8',
    legalComments: 'none',
    plugins: [page],
  });
  return out.outputFiles[0].text;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const code = await bundle();
  mkdirSync(here('../dist-vitrine'), { recursive: true });
  writeFileSync(here('../dist-vitrine/worker.js'), code);
  console.log(`dist-vitrine/worker.js: ${(code.length / 1024).toFixed(1)} KB`);
}
