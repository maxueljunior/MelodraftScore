// Runs a TypeScript tool of this folder in Node, bundled in memory by Vite's bundler:
//   node tests/ink/run.mjs measure [hands] [from] [--apart] [--errors]
import { rolldown } from 'rolldown';
import { mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [name, ...args] = process.argv.slice(2);
const out = join(mkdtempSync(join(import.meta.dirname, '../../.cache/ink-')), 'tool.mjs');
const bundle = await rolldown({ input: name.startsWith('/') ? name : resolve(import.meta.dirname, `${name}.ts`), platform: 'node', external: /^@playwright/ });
await bundle.write({ file: out, format: 'esm' });
process.argv = [process.argv[0], out, ...args];
try {
  await import(pathToFileURL(out).href);
} finally {
  rmSync(resolve(out, '..'), { recursive: true });
}
