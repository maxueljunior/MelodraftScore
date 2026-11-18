// The sound font cut by instrument (item L5d of docs/LEVE.md), so playing downloads only the sounds a score uses.
//   node tools/leve/sound-parts.mjs [font.sf3] [out dir]     (tools/leve/manifest.mjs runs it when the font changes)
//
// Nothing in the font changes. The audio engine still gets one file, "MS Basic.sf3", with the same size and every
// byte FluidSynth reads where it was: the page puts the pieces it downloaded at their own places in a buffer of
// the font's size, and leaves the rest empty. FluidSynth reads the whole header when the font is added, and the
// samples of a preset only when a channel selects it (MuseScore turns on synth.dynamic-sample-loading), each from
// its own byte range of the sample chunk. So a score whose presets' samples are all there sounds as with the
// whole font: the same bytes are decoded the same way.
//
// The pieces: group 0 is the header (everything outside the samples' bytes: RIFF, INFO and the preset data), and
// each other group holds the samples used by the very same set of presets (so a sample shared by several presets,
// as the pianos share theirs, is downloaded once). index.json lists, per preset, the groups its samples are in,
// and per group its file and the byte ranges of the font it fills.
//
// Item L5k: index.json also has each preset's name, as FluidSynth reads it, and for MS Basic the categories the
// desktop's mixer sorts its presets in (MS_BASIC_PRESET_CATEGORIES of MuseScore's msbasicpresetscategories.h): the
// mixer's sound menu reads them from here, when it first opens.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** What index.json holds changed (2: the presets' names and the categories): an older one is made again. */
const INDEX_VERSION = 2;
const MS_BASIC_CATEGORIES = join(dirname(fileURLToPath(import.meta.url)), '../../.cache/leve/ms/src/playback/qml/MuseScore/Playback/msbasicpresetscategories.h');

const hashOf = (bytes) => createHash('sha1').update(bytes).digest('hex').slice(0, 10);

/** The chunks of a SoundFont file: { "INFO/ifil": [data offset, size], "sdta/smpl": ..., "pdta/phdr": ... }. */
function chunks(font) {
  const found = {};
  const walk = (start, end, prefix) => {
    for (let at = start; at + 8 <= end; ) {
      const id = font.toString('latin1', at, at + 4);
      const size = font.readUInt32LE(at + 4);
      if (id === 'LIST') walk(at + 12, at + 8 + size, `${font.toString('latin1', at + 8, at + 12)}/`);
      else found[prefix + id] = [at + 8, size];
      at += 8 + size + (size & 1);
    }
  };
  if (font.toString('latin1', 0, 4) !== 'RIFF' || font.toString('latin1', 8, 12) !== 'sfbk') throw new Error('not a SoundFont');
  walk(12, 8 + font.readUInt32LE(4), '');
  return found;
}

/** Each preset's bank, program and the samples its instruments' zones play (generators 41 and 53 of the spec). */
function presetSamples(font, found) {
  const records = (name, size) => {
    const [at, length] = found[`pdta/${name}`];
    return Array.from({ length: length / size }, (_, i) => at + i * size);
  };
  // The name as FluidSynth reads it: 20 bytes, up to the first 0 (fluid_sffile.c, READSTR); an empty one is named
  // "Bank<b>,Pre<p>" (fluid_defpreset_import_sfont).
  const nameAt = (at) => {
    const bytes = font.subarray(at, at + 20);
    const end = bytes.indexOf(0);
    return bytes.toString('latin1', 0, end < 0 ? 20 : end);
  };
  const phdr = records('phdr', 38).map((at) => ({ name: nameAt(at), program: font.readUInt16LE(at + 20), bank: font.readUInt16LE(at + 22), bag: font.readUInt16LE(at + 24) }));
  const pbag = records('pbag', 4).map((at) => font.readUInt16LE(at));
  const pgen = records('pgen', 4).map((at) => [font.readUInt16LE(at), font.readUInt16LE(at + 2)]);
  const inst = records('inst', 22).map((at) => font.readUInt16LE(at + 20));
  const ibag = records('ibag', 4).map((at) => font.readUInt16LE(at));
  const igen = records('igen', 4).map((at) => [font.readUInt16LE(at), font.readUInt16LE(at + 2)]);
  const shdr = records('shdr', 46).map((at) => [font.readUInt32LE(at + 20), font.readUInt32LE(at + 24)]);
  const generators = (bags, gens, from, to, kind) => {
    const values = [];
    for (let bag = from; bag < to; bag += 1) for (let g = bags[bag]; g < bags[bag + 1]; g += 1) if (gens[g][0] === kind) values.push(gens[g][1]);
    return values;
  };
  // The last record of each list only closes the one before it.
  const presets = phdr.slice(0, -1).map((preset, p) => {
    const samples = new Set();
    for (const i of generators(pbag, pgen, preset.bag, phdr[p + 1].bag, 41)) {
      for (const s of generators(ibag, igen, inst[i], inst[i + 1], 53)) samples.add(s);
    }
    const name = preset.name || `Bank${preset.bank},Pre${preset.program}`;
    return { bank: preset.bank, program: preset.program, name, samples: [...samples].sort((a, b) => a - b) };
  });
  return { presets, sampleRanges: shdr.slice(0, -1) };
}

/**
 * MuseScore's MS_BASIC_PRESET_CATEGORIES (src/playback/qml/MuseScore/Playback/msbasicpresetscategories.h), as
 * [title, items]: an item is a preset [bank, program] or a category of its own [title, items]. Null without the
 * header (the menu then lists the presets by bank, as InputResourceItem does for another SoundFont).
 */
export function msBasicCategories(headerPath = MS_BASIC_CATEGORIES) {
  if (!existsSync(headerPath)) return null;
  const text = readFileSync(headerPath, 'utf8');
  const body = text.slice(text.indexOf('MS_BASIC_PRESET_CATEGORIES'));
  const tokens = [...body.matchAll(/u"([^"]*)"|Program\((\d+),\s*(\d+)\)|[{}]|;/g)];
  let at = tokens.findIndex((t) => t[0] === '{');
  const list = () => {
    const items = [];
    at += 1; // {
    while (tokens[at][0] !== '}') items.push(item());
    at += 1;
    return items;
  };
  const item = () => {
    at += 1; // {
    let result;
    if (tokens[at][1] !== undefined) {
      const title = tokens[at][1];
      at += 1;
      result = [title, list()];
    } else {
      result = [Number(tokens[at][2]), Number(tokens[at][3])];
      at += 1;
      if (tokens[at][1] !== undefined) throw new Error('a preset with a title of its own in MS_BASIC_PRESET_CATEGORIES');
    }
    if (tokens[at][0] !== '}') throw new Error('MS_BASIC_PRESET_CATEGORIES is not as expected');
    at += 1;
    return result;
  };
  return list();
}

/** Byte ranges [offset, length] of the font, merged where they touch. */
function merge(ranges) {
  const out = [];
  for (const [offset, length] of [...ranges].sort((a, b) => a[0] - b[0])) {
    const last = out[out.length - 1];
    if (last && last[0] + last[1] === offset) last[1] += length;
    else out.push([offset, length]);
  }
  return out;
}

/** Cuts `fontPath` into `outDir` (index.json and one .bin file per group); returns the index. */
export function cutSoundFont(fontPath, outDir) {
  const font = readFileSync(fontPath);
  const found = chunks(font);
  const [smplAt, smplSize] = found['sdta/smpl'];
  if (found['sdta/sm24']) throw new Error('24-bit samples (sm24) are not cut');
  const { presets, sampleRanges } = presetSamples(font, found);

  // Group the samples by the presets that use them.
  const users = new Map();
  presets.forEach((preset, p) => {
    for (const s of preset.samples) users.set(s, [...(users.get(s) ?? []), p]);
  });
  const bySet = new Map();
  for (const [s, ps] of users) {
    const key = ps.join(',');
    bySet.set(key, [...(bySet.get(key) ?? []), s]);
  }
  const groups = [[[0, smplAt], [smplAt + smplSize, font.length - smplAt - smplSize]]];
  const groupOf = new Map();
  for (const samples of bySet.values()) {
    const ranges = samples.map((s) => {
      const [start, end] = sampleRanges[s];
      if (end < start || end > smplSize) throw new Error(`sample ${s} is outside the sample chunk`);
      return [smplAt + start, end - start];
    });
    for (const s of samples) groupOf.set(s, groups.length);
    groups.push(merge(ranges.filter(([, length]) => length > 0)));
  }

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const files = groups.map((ranges) => {
    const bytes = Buffer.concat(ranges.map(([offset, length]) => font.subarray(offset, offset + length)));
    const name = `${hashOf(bytes)}.bin`;
    writeFileSync(join(outDir, name), bytes);
    return [name, bytes.length, ranges];
  });
  const index = {
    // The name the audio engine knows the font by, and the font's size and hash.
    file: basename(fontPath),
    size: font.length,
    hash: hashOf(font),
    version: INDEX_VERSION,
    // [bank, program, groups, name]; group 0, the header, is always downloaded.
    presets: presets.map(({ bank, program, samples, name }) => [bank, program, [...new Set(samples.map((s) => groupOf.get(s)))].sort((a, b) => a - b), name]),
    // [file, size, [[offset in the font, length]]]: the file holds the ranges one after the other.
    groups: files,
  };
  const categories = basename(fontPath) === 'MS Basic.sf3' ? msBasicCategories() : null;
  if (categories) index.categories = categories;
  writeFileSync(join(outDir, 'index.json'), JSON.stringify(index));
  return index;
}

/** The index in `outDir` when it was cut from this very font, else a new cut. */
export function soundFontParts(fontPath, outDir) {
  const indexFile = join(outDir, 'index.json');
  if (existsSync(indexFile)) {
    const index = JSON.parse(readFileSync(indexFile, 'utf8'));
    const complete = index.groups.every(([name]) => existsSync(join(outDir, name))) && readdirSync(outDir).length === index.groups.length + 1;
    if (complete && index.version === INDEX_VERSION && index.hash === hashOf(readFileSync(fontPath))) return index;
  }
  return cutSoundFont(fontPath, outDir);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [fontPath, outDir] = process.argv.slice(2);
  if (!fontPath || !outDir) {
    console.error('usage: node tools/leve/sound-parts.mjs <font.sf3> <out dir>');
    process.exit(1);
  }
  const index = cutSoundFont(fontPath, outDir);
  const sizes = index.groups.map(([, size]) => size);
  console.log(JSON.stringify({ presets: index.presets.length, groups: sizes.length, headerKB: Math.round(sizes[0] / 1e3), totalMB: sizes.reduce((a, b) => a + b, 0) / 1e6 }));
}
