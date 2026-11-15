// The list of the engine's data files that the web page downloads from (leve/), with what to download first.
//   manifest = { engine, files: { "fonts/FreeSerif.ttf": [size, hash], ... }, start: [paths] }
// `engine` and each `hash` are short content hashes, put in the address of each download so a browser never
// mixes files from two builds. `start` is what the engine reads to start (leve_init), measured by starting it
// in Node: the page downloads those before starting it, and every other file only when the engine opens it.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { cacheDir, startEngine } from './engine.mjs';

export const engineDir = join(cacheDir, 'engine');
export const resDir = join(cacheDir, 'res');
export const ENGINE_FILES = ['leve_engine.js', 'leve_engine.wasm'];

const hashOf = (bytes) => createHash('sha1').update(bytes).digest('hex').slice(0, 10);

/** Every file under `dir`, as paths relative to it with forward slashes. */
export function listFiles(dir, base = dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full, base) : [relative(base, full).split('\\').join('/')];
  });
}

export async function buildManifest() {
  const files = {};
  for (const file of listFiles(resDir).sort()) {
    const bytes = readFileSync(join(resDir, file));
    files[file] = [bytes.length, hashOf(bytes)];
  }
  const engine = hashOf(Buffer.concat(ENGINE_FILES.map((name) => readFileSync(join(engineDir, name)))));
  const leve = await startEngine({ quiet: true });
  const start = [...leve.openedDataFiles].filter((file) => file in files).sort();
  return { engine, files, start };
}
