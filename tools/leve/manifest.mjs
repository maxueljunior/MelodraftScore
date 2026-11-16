// The list of the engine's data files that the web page downloads from (leve/), with what to download first.
//   manifest = { engine, files: { "fonts/FreeSerif.ttf": [size, hash], ... }, start: [paths],
//                audio: { engine: hash, soundFont: [path, size, hash] } }
// `engine` and each `hash` are short content hashes, put in the address of each download so a browser never
// mixes files from two builds. `start` is what the engine reads to start (leve_init), measured by starting it
// in Node: the page downloads those before starting it, and every other file only when the engine opens it.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cacheDir, startEngine } from './engine.mjs';

export const engineDir = join(cacheDir, 'engine');
export const resDir = join(cacheDir, 'res');
export const ENGINE_FILES = ['leve_engine.js', 'leve_engine.wasm'];

/** What playing downloads, by its path on the site: the audio engine (the web prototype's MuseAudio.js, built by
 *  tools/leve/setup.sh from MuseScore's source with the prototype's overlay), the prototype's worklet script, as
 *  it is, and MuseScore's sound font. */
export const AUDIO_FILES = {
  'audio/MuseAudio.js': join(cacheDir, 'ms-audio/build.artifacts/MuseAudio.js'),
  'audio/audio_worklet_processor.js': join(
    dirname(fileURLToPath(import.meta.url)),
    '../engine-probe/overlay/src/web/appjs/distr/audio_worklet_processor.js',
  ),
  'sound/MS Basic.sf3': join(cacheDir, 'ms/share/sound/MS Basic.sf3'),
};
const SOUND_FONT = 'sound/MS Basic.sf3';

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
  const manifest = { engine, files, start };
  // The audio engine and the sound font, when they are built: without them the app has no sound.
  if (Object.values(AUDIO_FILES).every((file) => existsSync(file))) {
    const scripts = ['audio/MuseAudio.js', 'audio/audio_worklet_processor.js'].map((name) => readFileSync(AUDIO_FILES[name]));
    const font = readFileSync(AUDIO_FILES[SOUND_FONT]);
    manifest.audio = { engine: hashOf(Buffer.concat(scripts)), soundFont: [SOUND_FONT, font.length, hashOf(font)] };
  }
  return manifest;
}
