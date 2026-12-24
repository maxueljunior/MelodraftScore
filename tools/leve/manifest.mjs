// The list of the engine's data files that the web page downloads from (leve/), with what to download first.
//   manifest = { engine, parts: [names], files: { "fonts/FreeSerif.ttf": [size, hash], ... }, start: [paths],
//                audio: { engine: hash, soundFont: [index path, hash] }, fonts: hash of export/leve_hb.* and leve_ft.* }
// `engine` and each `hash` are short content hashes, put in the address of each download so a browser never
// mixes files from two builds. `start` is what the engine reads to start (leve_init), measured by starting it
// in Node: the page downloads those before starting it, and every other file only when the engine opens it.
// `parts` are the engine's parts (leve_engine.<part>.wasm, tools/leve/split-engine.mjs, item L4d), which the page
// downloads only for what needs them. `braille` is the hash of res/braille.json, the list of the liblouis tables in
// res/braille/, which are not in `files` (item L3f3).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cacheDir, engineDir, startEngine } from './engine.mjs';
import { soundFontParts } from './sound-parts.mjs';
import { brailleIndex } from './braille-tables.mjs';

export { engineDir };
export const resDir = join(cacheDir, 'res');
/** The engine's files: its JavaScript, its .wasm and its parts. */
export const engineFiles = () => readdirSync(engineDir).filter((name) => /^leve_engine(\.[a-z]+)?\.(js|wasm)$/.test(name)).sort();
/** The names of the engine's parts (leve_engine.<part>.wasm). */
export const engineParts = () => engineFiles().map((name) => /^leve_engine\.([a-z]+)\.wasm$/.exec(name)?.[1]).filter(Boolean);
/** HarfBuzz on its own (tools/leve/hb/levehb.cc), which File > Export downloads to write a PDF or an SVG (item L6b),
 *  and FreeType on its own (tools/leve/ft/leveft.c), which it downloads only to write an SVG (item L6l2): the site
 *  serves this folder as export/. */
export const hbDir = join(cacheDir, 'hb');
export const HB_FILES = ['leve_hb.mjs', 'leve_hb.wasm', 'leve_ft.mjs', 'leve_ft.wasm'];
/** The video encoder (tools/leve/video/levevideo.cpp) and the video writer's two resources, which File > Export downloads
 *  only to write an MP4 video (item L6g): the site serves this folder as video/. */
export const videoDir = join(cacheDir, 'video');
/** The model that hears what is dictated (item L26b), in parts: tools/leve/voz/cortar_modelo.mjs. */
export const voiceDir = join(cacheDir, 'voice');
export const VIDEO_FILES = ['leve_video.mjs', 'leve_video.wasm', 'MuseSans-Medium.ttf', 'video_made_with.mp4'];

const here = dirname(fileURLToPath(import.meta.url));

/** What playing downloads, by its path on the site: the audio engine (the web prototype's MuseAudio.js, built by
 *  tools/leve/setup.sh from MuseScore's source with the prototype's overlay), the prototype's worklet script, as
 *  it is, and the light version's addition to it (more of the sound font for a score opened later). The page
 *  joins the three into one script. */
export const AUDIO_FILES = {
  'audio/MuseAudio.js': join(cacheDir, 'ms-audio/build.artifacts/MuseAudio.js'),
  'audio/audio_worklet_processor.js': join(here, '../engine-probe/overlay/src/web/appjs/distr/audio_worklet_processor.js'),
  'audio/sound-parts-worklet.js': join(here, '../../leve/audio/sound-parts-worklet.js'),
};
/** MuseScore's sound font, and where it is cut by instrument (tools/leve/sound-parts.mjs): the site serves this
 *  folder as sound/, and the page downloads only the pieces a score needs (item L5d). */
export const SOUND_FONT = join(cacheDir, 'ms/share/sound/MS Basic.sf3');
export const soundDir = join(cacheDir, 'sound');

export const hashOf = (bytes) => createHash('sha1').update(bytes).digest('hex').slice(0, 10);

/** Every file under `dir`, as paths relative to it with forward slashes. */
export function listFiles(dir, base = dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full, base) : [relative(base, full).split('\\').join('/')];
  });
}

/** res/braille.json (item L3f3, braille-tables.mjs): the liblouis tables, listed apart from res/manifest.json, which
 *  the first screen downloads; the Braille panel downloads this list when it opens. */
export const buildBrailleIndex = () => brailleIndex(resDir, hashOf);

export async function buildManifest() {
  const files = {};
  for (const file of listFiles(resDir).sort()) {
    if (file.startsWith('braille/')) continue;
    const bytes = readFileSync(join(resDir, file));
    files[file] = [bytes.length, hashOf(bytes)];
  }
  const engine = hashOf(Buffer.concat(engineFiles().map((name) => readFileSync(join(engineDir, name)))));
  const leve = await startEngine({ quiet: true });
  const start = [...leve.openedDataFiles].filter((file) => file in files).sort();
  const manifest = { engine, parts: engineParts(), files, start, braille: hashOf(JSON.stringify(buildBrailleIndex())) };
  // What exporting a PDF or an SVG downloads, when it is built.
  if (HB_FILES.every((name) => existsSync(join(hbDir, name)))) {
    manifest.fonts = hashOf(Buffer.concat(HB_FILES.map((name) => readFileSync(join(hbDir, name)))));
  }
  // What exporting an MP4 video downloads, when it is built.
  if (VIDEO_FILES.every((name) => existsSync(join(videoDir, name)))) {
    manifest.video = hashOf(Buffer.concat(VIDEO_FILES.map((name) => readFileSync(join(videoDir, name)))));
  }
  // The audio engine and the sound font, when they are built: without them the app has no sound.
  if ([...Object.values(AUDIO_FILES), SOUND_FONT].every((file) => existsSync(file))) {
    const scripts = Object.values(AUDIO_FILES).map((file) => readFileSync(file));
    const { file } = soundFontParts(SOUND_FONT, join(soundDir, basename(SOUND_FONT, '.sf3')));
    const index = `${basename(file, '.sf3')}/index.json`;
    manifest.audio = { engine: hashOf(Buffer.concat(scripts)), soundFont: [`sound/${index}`, hashOf(readFileSync(join(soundDir, index)))] };
  }
  return manifest;
}
