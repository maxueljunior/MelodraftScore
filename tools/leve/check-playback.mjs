// Checks what the engine sends the audio engine to play (item L5 of docs/LEVE.md), without any sound:
// 1. The articulation profiles as the engine reads them (levearticulationprofiles.cpp, MuseScore's reader without
//    Qt) against the JSON files themselves, read here: every pattern, with every number.
// 2. The notes of the playback events (MuseScore's PlaybackModel, what a track of the audio engine gets) against
//    the MIDI file the desktop app exported for the same score (MuseScore4.exe -o, kept in tests/fixtures/midi):
//    the same notes, each with the same pitch, starting at the same tick. The lengths are not compared one to one:
//    the MIDI export and the playback events shorten notes by different rules in MuseScore itself; the nominal
//    length of each event is compared with the note's written length instead.
//   node tools/leve/check-playback.mjs
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { midiNotes } from './check-export.mjs';
import { cacheDir, startEngine } from './engine.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const leve = await startEngine({ quiet: true });
const text = (pointer) => {
  const value = leve.engine.UTF8ToString(pointer);
  leve.call('leve_free', null, ['number'], [pointer]);
  return value;
};
const dump = () => JSON.parse(text(leve.call('leve_play_dump', 'number')));
let failed = false;
const fail = (line) => {
  failed = true;
  console.log(`DIFFERENT: ${line}`);
};

// The articulation types: their numbers from MuseScore's enum (mpetypes.h, from -1), and the name each has in the
// profile files (articulationstringutils.h). A name that is not in that table is read as "Undefined" (-1).
const source = (file) => readFileSync(join(cacheDir, 'ms/src/framework/mpe', file), 'utf8');
const header = source('mpetypes.h');
const enumAt = header.indexOf('enum class ArticulationType');
const numberOf = new Map(
  header
    .slice(header.indexOf('{', enumAt) + 1, header.indexOf('};', enumAt))
    .split('\n')
    .map((line) => line.trim().match(/^([A-Za-z0-9_]+)\b/)?.[1])
    .filter(Boolean)
    .map((name, index) => [name, index - 1]),
);
const table = source('internal/articulationstringutils.h');
const typeOf = new Map([...table.matchAll(/\{ ArticulationType::(\w+), "(\w+)" \}/g)].map(([, type, name]) => [name, numberOf.get(type)]));

// 1. The profiles
leve.open(join(root, 'tests/fixtures/playback/tempo.mscz'));
const first = dump();
for (const [file, read] of Object.entries(first.profiles)) {
  const profile = JSON.parse(readFileSync(join(cacheDir, 'res', file), 'utf8'));
  const wanted = {};
  // In the order of the names, as MuseScore reads them (the keys of a JSON object, sorted): of the patterns
  // read as "Undefined", the last one stays.
  for (const [name, segments] of Object.entries(profile.patterns).sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    // One entry per position (a later one with the same position does not replace the first, as in std::map::emplace).
    const byPosition = new Map();
    for (const segment of segments) {
      if (byPosition.has(segment.patternPosition)) continue;
      const pairs = (list) => {
        const seen = new Map();
        for (const offset of list ?? []) if (!seen.has(offset.offsetPosition)) seen.set(offset.offsetPosition, offset.offsetValue);
        return [...seen].sort((a, b) => a[0] - b[0]).flat();
      };
      byPosition.set(segment.patternPosition, [
        segment.patternPosition,
        segment.arrangementPattern?.durationFactor ?? 0,
        segment.arrangementPattern?.timestampOffset ?? 0,
        pairs(segment.pitchPattern?.pitchOffsets),
        pairs(segment.expressionPattern?.dynamicOffsets),
      ]);
    }
    wanted[typeOf.get(name) ?? -1] = [...byPosition.values()].sort((a, b) => a[0] - b[0]);
  }
  const same = JSON.stringify(Object.entries(wanted).sort((a, b) => a[0] - b[0])) === JSON.stringify(Object.entries(read).sort((a, b) => a[0] - b[0]));
  const segments = Object.values(wanted).reduce((sum, list) => sum + list.length, 0);
  if (same) console.log(`${file}: ${Object.keys(wanted).length} patterns, ${segments} segments, read the same as the file`);
  else fail(`${file}: the engine read ${Object.keys(read).length} patterns, the file has ${Object.keys(wanted).length}`);
}

// 2. The notes, against the desktop app's MIDI files
for (const name of ['tempo', 'mixer']) {
  leve.open(join(root, `tests/fixtures/playback/${name}.mscz`));
  const { tracks, total } = dump();
  // MIDI: [track, channel, pitch, velocity, start tick, length]
  const midi = midiNotes(readFileSync(join(root, `tests/fixtures/midi/${name}.mid`))).map((line) => line.split(' ').map(Number));
  const played = tracks.flatMap((track) => track.notes.map(([nominalStart, nominalLength, start, length, pitch, dynamic, tick]) => ({ nominalStart, nominalLength, start, length, pitch, dynamic, tick })));
  const key = (tick, pitch) => `${tick}:${pitch}`;
  const want = midi.map((n) => key(n[4], n[2])).sort();
  const got = played.map((n) => key(n.tick, n.pitch)).sort();
  const same = JSON.stringify(want) === JSON.stringify(got);
  if (!same) {
    fail(`${name}: ${got.length} notes to play, ${want.length} in the desktop's MIDI`);
    const missing = want.filter((k) => !got.includes(k)).slice(0, 5);
    const extra = got.filter((k) => !want.includes(k)).slice(0, 5);
    console.log(`  only in the MIDI (tick:pitch): ${missing.join(' ')}; only played: ${extra.join(' ')}`);
    continue;
  }
  // Lengths: how the sounding length of each played note stands to the MIDI note's, in ticks at the note's tempo.
  const ratios = new Map();
  for (const note of played) {
    const m = midi.find((n) => n[4] === note.tick && n[2] === note.pitch);
    const ratio = (note.length / note.nominalLength).toFixed(2);
    ratios.set(ratio, (ratios.get(ratio) ?? 0) + 1);
    if (!m) fail(`${name}: no MIDI note at ${note.tick}`);
  }
  const last = Math.max(...played.map((n) => n.start + n.length)) / 1e6;
  console.log(
    `${name}: ${got.length} notes in ${tracks.filter((t) => t.notes.length).length} tracks, each with the pitch and the start tick of the desktop's MIDI; ` +
      `sounding length over written length: ${[...ratios].map(([r, n]) => `${r} (${n} notes)`).join(', ')}; last sound ends at ${last.toFixed(2)} s, total ${total.toFixed(2)} s`,
  );
}

process.exit(failed ? 1 : 0);
