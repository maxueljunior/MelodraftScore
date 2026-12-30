// Checks what the engine sends the audio engine to play (item L5 of docs/LEVE.md), without any sound:
// 1. The articulation profiles as the engine reads them (levearticulationprofiles.cpp, MuseScore's reader without
//    Qt) against the JSON files themselves, read here: every pattern, with every number.
// 2. The notes of the playback events (MuseScore's PlaybackModel, what a track of the audio engine gets) against
//    the MIDI file the desktop app exported for the same score (MuseScore4.exe -o, kept in tests/fixtures/midi):
//    the same notes, each with the same pitch, starting at the same tick. The lengths are not compared one to one:
//    the MIDI export and the playback events shorten notes by different rules in MuseScore itself; the nominal
//    length of each event is compared with the note's written length instead.
// 3. The mixer each track, aux channel and the master output get (item L5b: the score's audiosettings.json, read by
//    leveaudiosettings.cpp, sent as PlaybackController does) against the file itself, read here: the sound, volume,
//    pan, sends, effects, mute and solo. With the files the desktop app saved (Flute hidden, with "mute hidden
//    instruments" on and off), a file with no mixer, a score with no audiosettings.json, and a mixer written here
//    with a value other than the default in every field.
// 4. The playback settings (item L5c): what "Play repeats", the metronome and "Play chord symbols" change in what is
//    sent, against what MuseScore's code makes of them.
// 5. The mixer panel (item L5f): the audiosettings.json the engine writes (ProjectAudioSettings::write) against the
//    files the desktop app saved, byte for byte, with what the desktop's own reading adds; each change the panel makes
//    in what is sent; and a score saved with its mixer changed, opened again, sends the same.
// 6. A track's sound chosen in the mixer (item L5k): the audio engine's resource as its FluidResolver makes it, sent,
//    shown, saved and opened again.
// 7. The mixer's effects (item L5m): Muse Reverb on a track and on the master, written as the desktop writes the
//    reverb it saved for aux 1; switched off and taken away; and a new sound takes the track's sound flags away.
// 8. The Layout panel's eye of an instrument (item L5l) and 9. its staves (item L5l2: a staff's eye, "Add staff"):
//    the files the desktop app saved after each, and the mute that follows. 10. Its Move up, Remove and the eye in a
//    part of an instrument the part has not (item L5l3), with the same files. 11. Its settings (L5l4), 12. its system
//    markings (L5l5) and 13. the Instruments dialog (L5l6: OK and Replace instrument), with the same files. 14. The
//    mixer's tracks without playing (L5l10). 15. The instruments' names in the app's language (L5l11): the dialog and
//    the files of the desktop in Brazilian Portuguese. 16. Imported files with those names (L5l12), against the
//    desktop's in Brazilian Portuguese. 17. The score marked open (L5l13). 18. The other texts of reading a file in that
//    language (L5l14): Guitar Pro's, and the instruments of a file of MuseScore 1. 19. The staff type in the Layout
//    panel (L5l8): a guitar to tablature and a drum kit to other types, against the desktop's files. 22. What plays
//    after writing (L9j): what the audio engine is sent after notes are written, undone, redone, deleted and pasted,
//    against what the score saved and opened anew plays. 23. The sound of the chord symbols (L55): by themselves, the
//    staff's (which follows it) and another; replaced, undone, saved and opened again.
//   node tools/leve/check-playback.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { midiNotes } from './check-export.mjs';
import { cacheDir, startEngine } from './engine.mjs';
import { findLikeApp } from './find-step.mjs';
import { SOUND_FONT, soundDir } from './manifest.mjs';
import { soundFontParts } from './sound-parts.mjs';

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

// 3. The mixer. What each field should be, from the file as the desktop reads it (ProjectAudioSettings::read and
// NotationSoloMuteState::read: a missing field is 0, false or empty) and then sends it (PlaybackController: doAddTrack,
// addAuxTrack, updateSoloMuteStates, updateAuxMuteStates). `settings` is the parsed audiosettings.json, or null.
const DEFAULT_SENDS = [[0.3, true], [0.3, true]];
const output = (out = {}) => ({
  volume: out.volumeDb ?? 0,
  balance: out.balance ?? 0,
  solo: false,
  muted: false,
  forceMute: false,
  auxSends: (out.auxSends ?? []).map((send) => [send.signalAmount ?? 0, send.active ?? false]),
  fx: Object.entries(out.fxChain ?? {})
    .map(([order, fx]) => [Number(order), fx.resourceMeta?.id ?? '', fx.active ?? false])
    .sort((a, b) => a[0] - b[0]),
});
const input = (meta, config = {}) => ({
  id: meta?.id ?? '',
  type: meta?.type ?? 'undefined',
  vendor: meta?.vendor ?? '',
  attributes: Object.fromEntries(Object.entries(meta?.attributes ?? {}).sort((a, b) => (a[0] < b[0] ? -1 : 1))),
  config: Object.keys(config).sort(),
});
// Item L5l10: the sound a track has from the opening, as the desktop's audio engine applies it when the score opens
// (EventAudioSource::applyInputParams): the file's when the web's audio engine has it (MS Basic, or one of its
// presets), else MS Basic chosen automatically.
const DEFAULT_SOUND = { id: 'MS Basic', type: 'fluid_soundfont', vendor: 'Fluid', attributes: { playbackSetupData: 'last.last.last', soundFontName: 'MS Basic' } };
const applied = (file) =>
  file?.resourceMeta?.type === 'fluid_soundfont' && /^MS Basic(\\|$)/.test(file.resourceMeta.id ?? '')
    ? input(file.resourceMeta, file.unitConfiguration)
    : input(DEFAULT_SOUND);
function expectedMixer(settings, tracks) {
  const saved = new Map((settings?.tracks ?? []).map((track) => [`${track.partId}:${track.instrumentId}`, track]));
  const isMetronome = (track) => track.instrument === 'metronome';
  const hasSolo = tracks.some((track) => !isMetronome(track) && saved.get(`${track.part}:${track.instrument}`)?.soloMuteState?.solo);
  return {
    master: output(settings?.master),
    aux: [0, 1].map((index) => {
      const aux = settings?.aux?.[index];
      if (aux) return { ...output(aux.out), muted: aux.soloMuteState?.mute ?? false };
      return index === 0 ? { ...output(), fx: [[0, 'Muse Reverb', true]] } : output();
    }),
    tracks: tracks.map((track) => {
      const file = saved.get(`${track.part}:${track.instrument}`);
      const out = output(file?.out);
      if (isMetronome(track)) return { in: applied(file?.in), out: { ...out, muted: true } };
      if (!out.auxSends.length) out.auxSends = DEFAULT_SENDS;
      const solo = file?.soloMuteState?.solo ?? false;
      const forceMute = hasSolo && !solo;
      return {
        in: applied(file?.in),
        out: { ...out, solo, forceMute, muted: (file?.soloMuteState?.mute ?? false) || forceMute },
      };
    }),
  };
}
// The numbers as the engine writes them (float, six decimals)
const rounded = (value) => JSON.stringify(value, (_, v) => (typeof v === 'number' ? Math.round(v * 1e5) / 1e5 : v));
const describe = (track) =>
  `${track.instrument} ${track.in.id || 'default sound'}, ${track.out.volume} dB, pan ${track.out.balance}, sends ${track.out.auxSends.map(([a, on]) => `${a}${on ? '' : ' off'}`).join('/')}` +
  `${track.out.fx.length ? `, fx ${track.out.fx.map((f) => f[1]).join('+')}` : ''}${track.out.solo ? ', solo' : ''}${track.out.muted ? ', muted' : ''}`;
function checkMixer(label, settings) {
  const got = dump();
  const tracks = got.tracks.filter((track) => track.in);
  const want = expectedMixer(settings, tracks);
  const pairs = [['master', got.master, want.master], ...want.aux.map((aux, i) => [`aux ${i + 1}`, got.aux[i], aux])];
  tracks.forEach((track, i) => pairs.push([`${track.instrument}`, { in: track.in, out: track.out }, want.tracks[i]]));
  const wrong = pairs.filter(([, a, b]) => rounded(a) !== rounded(b));
  for (const [name, a, b] of wrong) fail(`${label}: ${name}: the engine sends ${rounded(a)}, the file says ${rounded(b)}`);
  if (!wrong.length) {
    const shown = tracks.filter((track) => track.instrument !== 'metronome').map((track) => describe(track)).join('; ');
    console.log(`${label}: master, ${got.aux.length} aux channels and ${tracks.length} tracks as the file says (${shown})`);
  }
}
const openBytes = (name, bytes) => {
  leve.engine.FS.writeFile(`/work/${name}`, bytes);
  if (leve.call('leve_open', 'number', ['string'], [`/work/${name}`]) !== 1) throw new Error(`could not open ${name}`);
};
const settingsOf = (file) => {
  const entry = unzipSync(readFileSync(file))['audiosettings.json'];
  return entry ? JSON.parse(strFromU8(entry)) : null;
};
// Two audiosettings.json files with the same content (item L5l10): the desktop writes the tracks in the order of an
// unordered_map (ProjectAudioSettings's m_trackInputParamsMap, NotationSoloMuteState's), so they are compared by their
// part and instrument, each with its keys in order.
const sortedKeys = (v) =>
  Array.isArray(v) ? v.map(sortedKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortedKeys(v[k])])) : v;
const audioContent = (bytes) => {
  if (!bytes) return null;
  const json = sortedKeys(JSON.parse(strFromU8(bytes)));
  json.tracks?.sort((a, b) => (`${a.partId}:${a.instrumentId}` < `${b.partId}:${b.instrumentId}` ? -1 : 1));
  return JSON.stringify(json);
};
const sameAudio = (ours, real) => audioContent(ours) === audioContent(real);

leve.open(join(root, 'tests/fixtures/playback/mixer.musicxml'));
checkMixer('mixer.musicxml (no audiosettings.json: the defaults)', null);
for (const file of ['playback/mixer.mscz', 'audio-midi/real-hide-on.mscz', 'audio-midi/real-hide-off.mscz']) {
  leve.open(join(root, 'tests/fixtures', file));
  checkMixer(file, settingsOf(join(root, 'tests/fixtures', file)));
}

// A mixer with every field changed, on mixer.mscz (Flute part 1, Cello part 2), as the desktop writes the file
// (ProjectAudioSettings::write): the Cello soloed, so the Flute is muted by force.
const base = settingsOf(join(root, 'tests/fixtures/audio-midi/real-hide-on.mscz'));
const reverb = (order, active) => ({ active, chainOrder: order, resourceMeta: { attributes: {}, hasNativeEditorSupport: true, id: 'Muse Reverb', type: 'muse_plugin', vendor: 'Muse' }, unitConfiguration: {} });
const written = structuredClone(base);
written.master = { balance: 0.25, fxChain: { 0: reverb(0, false) }, volumeDb: -3.5 };
written.aux[0].out.volumeDb = -2;
written.aux[1].soloMuteState = { mute: true, solo: false };
const flute = written.tracks.find((t) => t.instrumentId === 'flute');
flute.out = { auxSends: [{ active: true, signalAmount: 0.1 }, { active: false, signalAmount: 0.75 }], balance: -0.5, fxChain: { 1: reverb(1, true) }, volumeDb: -6 };
delete flute.soloMuteState;
const cello = written.tracks.find((t) => t.instrumentId === 'violoncello');
cello.in.resourceMeta = { ...cello.in.resourceMeta, id: 'MS Basic\\0\\42', attributes: { ...cello.in.resourceMeta.attributes, presetBank: '0', presetName: 'Cello', presetProgram: '42' } };
cello.in.unitConfiguration = { state: Buffer.from('saved').toString('base64') };
delete cello.out.auxSends;
cello.out.volumeDb = 4.5;
cello.soloMuteState = { mute: false, solo: true };
const mscz = unzipSync(readFileSync(join(root, 'tests/fixtures/playback/mixer.mscz')));
mscz['audiosettings.json'] = strToU8(JSON.stringify(written, null, 4));
openBytes('mixer-written.mscz', zipSync(mscz));
checkMixer('mixer.mscz with a mixer written here', written);

// A file without audiosettings.json whose channel keeps its mute, as files from before it did (<Channel><mute>, read
// into SettingsCompat and applied by NotationProject::doLoad): the Flute muted, everything else the defaults.
const old = unzipSync(readFileSync(join(root, 'tests/fixtures/playback/mixer.mscz')));
delete old['audiosettings.json'];
const mscx = strFromU8(old['mixer.mscx']);
const channel = mscx.indexOf('<Channel>', mscx.indexOf('<Instrument id="flute">'));
old['mixer.mscx'] = strToU8(`${mscx.slice(0, channel)}<Channel>\n          <mute>1</mute>${mscx.slice(channel + '<Channel>'.length)}`);
openBytes('mixer-old.mscz', zipSync(old));
checkMixer('mixer.mscz with no audiosettings.json and the Flute channel muted', { tracks: [{ partId: '1', instrumentId: 'flute', soloMuteState: { mute: true } }] });

// 4. Item L5c: the playback settings, in what is sent. With "Play repeats" off the notes are the score's, once each,
// as MuseScore's MIDI export writes them with "Expand repeats" off (ExportMidi, in this engine); with the metronome
// on, its track gets one click per beat (PlaybackModel's metronome events, MetronomeRenderer: a strong one on each
// bar's first beat); and "Play chord symbols" off mutes the chord symbols' track (PlaybackController::trackOutputParams
// and updateSoloMuteStates: muted and force-muted) and leaves its notes as they are.
const command = (name, value = 0) => leve.call('leve_play_command', null, ['string', 'number'], [name, value]);
const DEFAULTS = 4 + 8;
const keysOf = (tracks) => tracks.flatMap((track) => track.notes.map((n) => `${n[6]}:${n[4]}`)).sort();
leve.open(join(root, 'tests/fixtures/playback/repeats.mscz'));
command('settings', DEFAULTS);
const expanded = dump();
command('repeat');
const once = dump();
leve.call('leve_export', 'number', ['string', 'string', 'number', 'number'], ['/work/once.mid', 'mid', 0, 1]);
const writtenOnce = midiNotes(leve.engine.FS.readFile('/work/once.mid')).map((line) => line.split(' ').map(Number));
const wantOnce = writtenOnce.map((n) => `${n[4]}:${n[2]}`).sort();
const piano = (d) => d.tracks.filter((track) => track.instrument !== 'metronome');
if (JSON.stringify(keysOf(piano(once))) !== JSON.stringify(wantOnce)) fail(`repeats off: ${keysOf(piano(once)).length} notes, ${wantOnce.length} in the MIDI written without repeats`);
else console.log(`repeats: ${keysOf(piano(expanded)).length} notes in ${expanded.total.toFixed(2)} s with them, ${wantOnce.length} in ${once.total.toFixed(2)} s without (the notes of the MIDI written without repeats)`);
command('settings', DEFAULTS);

leve.open(join(root, 'tests/fixtures/playback/metronome.mscz'));
const silent = dump();
command('metronome');
const clicking = dump();
command('settings', DEFAULTS);
const clicks = clicking.tracks.find((track) => track.instrument === 'metronome')?.notes ?? [];
// The score: 2 bars of 4/4 and 2 of 3/4 at 120, so a click each 0.5 s; the first of each bar on another pitch.
const beats = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((n) => n * 480);
const firstOfBar = new Set([0, 1920, 3840, 5280]);
const pitches = new Set(clicks.filter((n) => firstOfBar.has(n[6])).map((n) => n[4]));
const others = new Set(clicks.filter((n) => !firstOfBar.has(n[6])).map((n) => n[4]));
if (silent.tracks.some((track) => track.notes.length)) fail('metronome off: the rests play notes');
if (JSON.stringify(clicks.map((n) => n[6])) !== JSON.stringify(beats) || pitches.size !== 1 || others.size !== 1 || [...pitches][0] === [...others][0]) {
  fail(`metronome on: clicks at ${clicks.map((n) => n[6]).join(' ')}`);
} else console.log(`metronome: none off; on, ${clicks.length} clicks, one per beat, the first of each bar on pitch ${[...pitches][0]} and the others on ${[...others][0]}`);

leve.open(join(root, 'tests/fixtures/playback/chords.mscz'));
const chordTrack = (d) => d.tracks.find((track) => track.instrument === 'chord_symbols');
const on = chordTrack(dump());
command('play-chord-symbols');
const off = chordTrack(dump());
command('settings', DEFAULTS);
if (!on || on.out.muted || off.out.muted !== true || off.out.forceMute !== true || JSON.stringify(on.notes) !== JSON.stringify(off.notes)) {
  fail(`chord symbols off: muted ${off?.out.muted}, force-muted ${off?.out.forceMute}`);
} else console.log(`chord symbols: their track (${on.notes.length} notes) plays; off, the same notes, muted and force-muted`);

// 5. Item L5f: the mixer panel and the audiosettings.json written with the score.
// QJsonDocument::toJson, indented, for the files here: keys sorted, four spaces, an empty object or array on two lines,
// numbers in their shortest form (JavaScript's and Qt's agree for these). Checked first against the desktop's files.
const qtJson = (value, indent = 0) => {
  const pad = ' '.repeat(4 * (indent + 1));
  const end = ' '.repeat(4 * indent);
  if (Array.isArray(value)) return `[\n${value.map((v) => pad + qtJson(v, indent + 1)).join(',\n')}${value.length ? '\n' : ''}${end}]`;
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return `{\n${keys.map((k) => `${pad}${JSON.stringify(k)}: ${qtJson(value[k], indent + 1)}`).join(',\n')}${keys.length ? '\n' : ''}${end}}`;
  }
  return JSON.stringify(value);
};
const writtenSettings = () => text(leve.call('leve_mixer_settings', 'number'));
const mixerSet = (channel, field, value) => {
  if (leve.call('leve_mixer_set', 'number', ['string', 'string', 'number'], [channel, field, value]) !== 1) fail(`the mixer has no ${channel}`);
};
const mixerState = () => JSON.parse(text(leve.call('leve_mixer', 'number')));
// (playback/mixer.mscz, whose file has no track, gains each one when it opens, as the desktop's audio engine adds them:
// part 14, against the desktop's own files.)
for (const file of ['audio-midi/real-hide-on.mscz', 'audio-midi/real-hide-off.mscz']) {
  const original = strFromU8(unzipSync(readFileSync(join(root, 'tests/fixtures', file)))['audiosettings.json']);
  if (`${qtJson(JSON.parse(original))}\n` !== original) {
    fail(`${file}: the Qt text written here is not the file's`);
    continue;
  }
  // What the desktop writes when it saves the file opened and not changed: NotationSoloMuteState::read keeps a mute
  // and solo for every track of the file, and ProjectAudioSettings::read one for every aux channel, with or without
  // "soloMuteState", and write writes them all.
  const resaved = JSON.parse(original);
  for (const entry of [...(resaved.aux ?? []), ...(resaved.tracks ?? [])]) entry.soloMuteState ??= { mute: false, solo: false };
  leve.open(join(root, 'tests/fixtures', file));
  const ours = writtenSettings();
  // Its tracks are in the order of the desktop's map once it has read the file, which is not the file's (item L10u)
  const place = new Map(JSON.parse(ours).tracks.map((track, index) => [`${track.partId}/${track.instrumentId}`, index]));
  resaved.tracks?.sort((x, y) => place.get(`${x.partId}/${x.instrumentId}`) - place.get(`${y.partId}/${y.instrumentId}`));
  const added = (resaved.aux ?? []).length + (resaved.tracks ?? []).length - (original.match(/"soloMuteState"/g) ?? []).length;
  if (ours !== `${qtJson(resaved)}\n`) fail(`${file}: the audiosettings.json written is not the desktop's`);
  else console.log(`mixer written: ${file} gives back its audiosettings.json byte for byte, with the ${added} mute and solo states the desktop's reading adds`);
}

// Each change of the panel, as MixerChannelItem makes it, in what is sent, and saved and opened again.
leve.open(join(root, 'tests/fixtures/audio-midi/real-hide-off.mscz'));
const before = dump();
mixerSet('track:1:flute', 'volume', -7.5);
mixerSet('track:2:violoncello', 'balance', -0.4);
mixerSet('track:2:violoncello', 'send1', 0.55);
mixerSet('track:2:violoncello', 'send0-on', 0);
mixerSet('aux:0', 'volume', -3);
mixerSet('aux:1', 'mute', 1);
mixerSet('master', 'volume', -2);
mixerSet('master', 'balance', 0.1);
mixerSet('track:2:violoncello', 'solo', 1);
const changed = dump();
const trackOf = (d, instrument) => d.tracks.find((track) => track.instrument === instrument);
const expectChange = [
  ['flute volume', trackOf(changed, 'flute').out.volume, -7.5],
  ['flute force-muted by the cello solo', [trackOf(changed, 'flute').out.muted, trackOf(changed, 'flute').out.forceMute], [true, true]],
  ['cello pan', trackOf(changed, 'violoncello').out.balance, -0.4],
  ['cello sends', trackOf(changed, 'violoncello').out.auxSends, [[0.3, false], [0.55, true]]],
  ['cello solo', [trackOf(changed, 'violoncello').out.solo, trackOf(changed, 'violoncello').out.muted], [true, false]],
  ['aux 1 volume', changed.aux[0].volume, -3],
  ['aux 2 muted', changed.aux[1].muted, true],
  ['master', [changed.master.volume, changed.master.balance], [-2, 0.1]],
  ['what was not changed', [trackOf(changed, 'flute').in, trackOf(changed, 'flute').out.auxSends, changed.aux[0].fx], [trackOf(before, 'flute').in, trackOf(before, 'flute').out.auxSends, before.aux[0].fx]],
];
const wrongChange = expectChange.filter(([, got, want]) => rounded(got) !== rounded(want));
for (const [name, got, want] of wrongChange) fail(`mixer panel: ${name}: ${rounded(got)}, should be ${rounded(want)}`);
// Muting a soloed track takes its solo off (MixerChannelItem::setMuted); soloing a muted one unmutes it (setSolo).
mixerSet('track:1:flute', 'mute', 1);
mixerSet('track:1:flute', 'solo', 1);
const fluteSoloed = mixerState().channels.find((c) => c.id === 'track:1:flute');
mixerSet('track:1:flute', 'mute', 1);
const fluteMuted = mixerState().channels.find((c) => c.id === 'track:1:flute');
mixerSet('track:1:flute', 'mute', 0);
if (!fluteSoloed.solo || fluteSoloed.muted || fluteMuted.solo || !fluteMuted.muted) fail(`mute and solo: soloed ${JSON.stringify(fluteSoloed)}, muted ${JSON.stringify(fluteMuted)}`);
const settingsNow = JSON.parse(writtenSettings());
const sentNow = dump();
leve.call('leve_export', 'number', ['string', 'string', 'number', 'number'], ['/work/mixed.mscz', 'mscz', 0, 0]);
const savedJson = strFromU8(unzipSync(leve.engine.FS.readFile('/work/mixed.mscz'))['audiosettings.json']);
openBytes('mixed.mscz', leve.engine.FS.readFile('/work/mixed.mscz'));
const reopened = dump();
const strip = (d) => rounded({ master: d.master, aux: d.aux, tracks: d.tracks.map((track) => ({ in: track.in, out: track.out })) });
if (!wrongChange.length && strip(reopened) === strip(sentNow) && savedJson === `${qtJson(settingsNow)}\n`) {
  console.log(`mixer panel: volume, pan, sends, solo, an aux channel's volume and mute and the master's, each sent as changed; saved and opened again, the same is sent`);
} else if (!wrongChange.length) fail('mixer panel: the score saved with its mixer changed and opened again sends something else');
checkMixer('the score saved with its mixer changed, against its own audiosettings.json', JSON.parse(savedJson));

// The page keeps a changed mixer when the engine opens another score, and gives it back (leve_mixer_restore).
const kept = writtenSettings();
leve.open(join(root, 'tests/fixtures/playback/tempo.mscz'));
openBytes('real-hide-off.mscz', readFileSync(join(root, 'tests/fixtures/audio-midi/real-hide-off.mscz')));
leve.call('leve_mixer_restore', null, ['string'], [kept]);
if (strip(dump()) !== strip(sentNow)) fail('mixer kept by the page: opened again, something else is sent');
else console.log('mixer kept by the page while another score is open: given back, the same is sent');

// An imported score (item L5l10): saved, its audiosettings.json has each track as the desktop's audio engine leaves it
// when it opens the score (projectHadNoAudioSettings: nothing marked not saved), the same as the desktop's for the
// same two instruments in mixer.mscz (real-move-up, the tracks compared in any order); then a change, saved and
// opened again.
leve.open(join(root, 'tests/fixtures/playback/mixer.musicxml'));
const importedChanged = leve.call('leve_open_mixer_changed', 'number');
leve.call('leve_export', 'number', ['string', 'string', 'number', 'number'], ['/work/imported.mscz', 'mscz', 0, 0]);
const untouched = sameAudio(unzipSync(leve.engine.FS.readFile('/work/imported.mscz'))['audiosettings.json'],
  unzipSync(readFileSync(join(root, 'tests/fixtures/layout/real-move-up.mscz')))['audiosettings.json']);
mixerSet('track:1:flute', 'volume', -12);
mixerSet('track:2:violoncello', 'mute', 1);
leve.call('leve_export', 'number', ['string', 'string', 'number', 'number'], ['/work/imported.mscz', 'mscz', 0, 0]);
const importedJson = JSON.parse(strFromU8(unzipSync(leve.engine.FS.readFile('/work/imported.mscz'))['audiosettings.json']));
openBytes('imported.mscz', leve.engine.FS.readFile('/work/imported.mscz'));
const importedSent = dump();
if (!untouched || importedChanged !== 0 || trackOf(importedSent, 'flute').out.volume !== -12 || !trackOf(importedSent, 'violoncello').out.muted) {
  fail(`imported score: ${!untouched ? "its audiosettings.json is not the desktop's" : importedChanged ? 'marked not saved' : 'the change did not come back'}`);
} else console.log("imported score: its audiosettings.json is the desktop's, not marked not saved; the volume and the mute saved come back");
checkMixer('the imported score saved with its mixer changed', importedJson);

// The metronome's mute is the metronome (PlaybackController::setTrackSoloMuteState).
leve.open(join(root, 'tests/fixtures/playback/metronome.mscz'));
command('settings', DEFAULTS);
mixerSet('track:999:metronome', 'mute', 0);
const metronomeOn = JSON.parse(text(leve.call('leve_play_state', 'number'))).metronome;
mixerSet('track:999:metronome', 'mute', 1);
const metronomeOff = JSON.parse(text(leve.call('leve_play_state', 'number'))).metronome;
command('settings', DEFAULTS);
if (metronomeOn !== true || metronomeOff !== false) fail(`the metronome's mute: on ${metronomeOn}, off ${metronomeOff}`);
else console.log("mixer panel: the metronome's mute switches the metronome on and off");

// 6. Item L5k: a track's sound chosen in the mixer. The sound is the audio engine's resource as FluidResolver::refresh
// makes it: for "Choose automatically" exactly what the desktop saved in real-hide-off.mscz; for a preset, the same
// with the preset's bank, program and name (the name as the font has it) and the id "MS Basic\<bank>\<program>". It is
// what the track is added with, it is saved and comes back; and a sound of another kind (a Muse Sounds one the desktop
// saved) gives the aux sends their default amounts for MS Basic (MixerChannelItem, defaultAuxSendValue).
const soundIndex = soundFontParts(SOUND_FONT, join(soundDir, 'MS Basic'));
const presetName = (bank, program) => soundIndex.presets.find(([b, p]) => b === bank && p === program)?.[3];
const mixerSound = (channel, bank, program) => {
  if (leve.call('leve_mixer_sound', 'number', ['string', 'string', 'number', 'number', 'string'], [channel, 'MS Basic', bank, program, bank < 0 ? '' : presetName(bank, program)]) !== 1) {
    fail(`the mixer has no track ${channel}`);
  }
};
const desktopFile = settingsOf(join(root, 'tests/fixtures/audio-midi/real-hide-off.mscz'));
const automatic = desktopFile.tracks.find((t) => t.instrumentId === 'violoncello').in.resourceMeta;
const presetMeta = (bank, program) => ({
  ...automatic,
  id: `MS Basic\\${bank}\\${program}`,
  // QJsonObject keeps its keys sorted
  attributes: Object.fromEntries(
    Object.entries({ ...automatic.attributes, presetBank: String(bank), presetName: presetName(bank, program), presetProgram: String(program) }).sort((a, b) => (a[0] < b[0] ? -1 : 1)),
  ),
});
leve.open(join(root, 'tests/fixtures/audio-midi/real-hide-off.mscz'));
const celloSound = () => mixerState().channels.find((c) => c.id === 'track:2:violoncello').sound;
const shownBefore = celloSound();
mixerSound('track:2:violoncello', 0, 105);
const banjo = trackOf(dump(), 'violoncello').in;
const shownBanjo = celloSound();
leve.call('leve_export', 'number', ['string', 'string', 'number', 'number'], ['/work/banjo.mscz', 'mscz', 0, 0]);
const banjoSaved = JSON.parse(strFromU8(unzipSync(leve.engine.FS.readFile('/work/banjo.mscz'))['audiosettings.json']));
openBytes('banjo.mscz', leve.engine.FS.readFile('/work/banjo.mscz'));
const banjoReopened = trackOf(dump(), 'violoncello').in;
mixerSound('track:2:violoncello', -1, -1);
const backToAutomatic = trackOf(dump(), 'violoncello').in;
const soundChecks = [
  ['shown before', rounded(shownBefore), rounded({ id: 'MS Basic', fluid: true, title: 'MS Basic', font: 'MS Basic', bank: -1, program: -1 })],
  ['sent', rounded(banjo), rounded(input(presetMeta(0, 105)))],
  ['shown', rounded(shownBanjo), rounded({ id: 'MS Basic\\0\\105', fluid: true, title: presetName(0, 105), font: 'MS Basic', bank: 0, program: 105 })],
  ['saved', rounded(banjoSaved.tracks.find((t) => t.instrumentId === 'violoncello').in), rounded({ resourceMeta: presetMeta(0, 105), unitConfiguration: {} })],
  ['opened again', rounded(banjoReopened), rounded(banjo)],
  ['chosen automatically again', rounded(backToAutomatic), rounded(input(automatic))],
];
// Item L5q: a Muse Sounds sound the desktop saved, with the reverb send at 10%, which the web's audio engine has not
// (nor the desktop without Muse Sounds): from the opening it is MS Basic chosen automatically, as the desktop's
// audio engine gives it when the score opens (doAddTrack), and the score is not saved; the sends stay. The file saved
// is the one the desktop without Muse Sounds saved from the same file, opened and saved (real-muse.mscz). Another MS
// Basic sound is then of the same kind, and the sends stay too.
const museFile = structuredClone(desktopFile);
const museCello = museFile.tracks.find((t) => t.instrumentId === 'violoncello');
museCello.in.resourceMeta = { attributes: { museName: 'Cello', playbackSetupData: 'strings.cello' }, hasNativeEditorSupport: false, id: '123', type: 'muse_sampler_sound_pack', vendor: 'Muse' };
museCello.out.auxSends = [{ active: true, signalAmount: 0.1 }, { active: true, signalAmount: 0 }];
const museMscz = unzipSync(readFileSync(join(root, 'tests/fixtures/audio-midi/real-hide-off.mscz')));
museMscz['audiosettings.json'] = strToU8(JSON.stringify(museFile, null, 4));
openBytes('muse.mscz', zipSync(museMscz));
const museChanged = leve.call('leve_open_mixer_changed', 'number');
const museShown = celloSound();
leve.call('leve_export', 'number', ['string', 'string', 'number', 'number'], ['/work/muse-saved.mscz', 'mscz', 0, 0]);
const museSaved = sameAudio(unzipSync(leve.engine.FS.readFile('/work/muse-saved.mscz'))['audiosettings.json'],
  unzipSync(readFileSync(join(root, 'tests/fixtures/layout/real-muse.mscz')))['audiosettings.json']);
mixerSound('track:2:violoncello', 0, 42);
soundChecks.push(
  ['a Muse Sounds sound the web has not, shown', rounded(museShown), rounded({ id: 'MS Basic', fluid: true, title: 'MS Basic', font: 'MS Basic', bank: -1, program: -1 })],
  ['a Muse Sounds sound the web has not: not saved', museChanged, 1],
  ["a Muse Sounds sound the web has not: saved as the desktop's", museSaved, true],
  ['the aux sends after another MS Basic sound', rounded(trackOf(dump(), 'violoncello').out.auxSends), rounded([[0.1, true], [0, true]])],
);
// The file the desktop saved, opened: nothing changes.
openBytes('muse-saved.mscz', leve.engine.FS.readFile('/work/muse-saved.mscz'));
soundChecks.push(['the file saved, opened again: not marked', leve.call('leve_open_mixer_changed', 'number'), 0]);
const wrongSound = soundChecks.filter(([, got, want]) => got !== want);
for (const [name, got, want] of wrongSound) fail(`sound of a track: ${name}: ${got}, should be ${want}`);
if (!wrongSound.length) {
  console.log(`sound of a track: the cello a ${presetName(0, 105)} (FluidResolver's resource), sent, shown, saved and opened again; back to "Choose automatically" as the desktop saved it; a Muse Sounds sound is MS Basic from the opening, not saved, saved as the desktop saves it, the sends kept`);
}

// 7. Item L5m: the effects. Each slot is an OutputResourceItem; a change sends the channel's chain with its blank
// slots (MixerChannelItem), and the audio engine keeps only the effects it can make (MixerChannel::applyOutputParams),
// which is what PlaybackController saves. The only effect the desktop saved in these files is aux 1's Muse Reverb:
// a track's or the master's must be written the same way.
const mixerFx = (channel, slots, order, effect, active = -1) =>
  leve.call('leve_mixer_fx', 'number', ['string', 'string', 'number', 'string', 'number'], [channel, slots, order, effect, active]) === 1;
leve.open(join(root, 'tests/fixtures/audio-midi/real-hide-off.mscz'));
const plainSent = dump();
const desktopReverb = desktopFile.aux[0].out.fxChain['0'];
const fxChecks = [['the effects the mixer lists', rounded(mixerState().effects), rounded([['Muse Reverb', 'Muse']])]];
mixerFx('track:1:flute', '0', 0, 'Muse Reverb');
mixerFx('master', '0', 0, 'Muse Reverb');
const reverbSent = dump();
const reverbSaved = JSON.parse(writtenSettings());
fxChecks.push(
  ['the flute sent', rounded(trackOf(reverbSent, 'flute').out.fx), rounded([[0, 'Muse Reverb', true]])],
  ['the master sent', rounded(reverbSent.master.fx), rounded([[0, 'Muse Reverb', true]])],
  ['the flute written', qtJson(reverbSaved.tracks.find((t) => t.instrumentId === 'flute').out.fxChain), qtJson({ 0: desktopReverb })],
  ['the master written', qtJson(reverbSaved.master.fxChain), qtJson({ 0: desktopReverb })],
  ['an effect the web has not', mixerFx('track:1:flute', '0,1', 1, 'Some VST'), false],
);
// Switched off, with the blank slot the panel then shows: the blank one is not kept.
mixerFx('track:1:flute', '0,1', 0, '', 0);
leve.call('leve_export', 'number', ['string', 'string', 'number', 'number'], ['/work/fx.mscz', 'mscz', 0, 0]);
const offSaved = JSON.parse(strFromU8(unzipSync(leve.engine.FS.readFile('/work/fx.mscz'))['audiosettings.json']));
openBytes('fx.mscz', leve.engine.FS.readFile('/work/fx.mscz'));
const offReopened = dump();
const fluteShown = () => mixerState().channels.find((c) => c.id === 'track:1:flute').fx;
fxChecks.push(
  ['switched off, written', qtJson(offSaved.tracks.find((t) => t.instrumentId === 'flute').out.fxChain), qtJson({ 0: { ...desktopReverb, active: false } })],
  ['switched off, opened again', rounded(trackOf(offReopened, 'flute').out.fx), rounded([[0, 'Muse Reverb', false]])],
  ['switched off, shown', rounded(fluteShown()), rounded([[0, 'Muse Reverb', false]])],
);
// "No effect" on the flute and on the master, and aux 1's reverb taken away: the same as never having had them.
mixerFx('track:1:flute', '0,1', 0, '');
mixerFx('master', '0,1', 0, '');
const noneSent = dump();
fxChecks.push(['"No effect" again', strip(noneSent), strip(plainSent)]);
mixerFx('aux:0', '0,1', 0, '');
fxChecks.push(['aux 1 without its reverb', rounded([dump().aux[0].fx, mixerState().channels.find((c) => c.id === 'aux:0').effect]), rounded([[], ''])]);
const wrongFx = fxChecks.filter(([, got, want]) => got !== want);
for (const [name, got, want] of wrongFx) fail(`effects: ${name}: ${got}, should be ${want}`);
if (!wrongFx.length) {
  console.log("effects: Muse Reverb on the flute and on the master, sent and written as the desktop wrote aux 1's; switched off, saved and opened again; taken away, the same as before");
}

// Sound flags (the staff text of MuseScore's own test, playbackcontext_data/sound_flags): the track has them; the same
// sound again keeps them; another sound takes them away (NotationPlayback::removeSoundFlags), and the staff text stays.
leve.open(join(root, 'tests/fixtures/playback/sound-flags.mscx'));
const violin = mixerState().channels.find((c) => c.kind === 'instrument').id;
const hasFlags = () => leve.call('leve_mixer_sound_flags', 'number', ['string'], [violin]) === 1;
const savedMscx = () => {
  leve.call('leve_export', 'number', ['string', 'string', 'number', 'number'], ['/work/flags.mscz', 'mscz', 0, 0]);
  const files = unzipSync(leve.engine.FS.readFile('/work/flags.mscz'));
  const mscx = strFromU8(files[Object.keys(files).find((f) => f.endsWith('.mscx'))]);
  return { flags: (mscx.match(/<SoundFlag>/g) ?? []).length, staffText: (mscx.match(/<StaffText>/g) ?? []).length };
};
const flagsBefore = [hasFlags(), savedMscx()];
mixerSound(violin, -1, -1);
const flagsSame = [hasFlags(), savedMscx()];
mixerSound(violin, 0, 40);
const flagsAfter = [hasFlags(), savedMscx()];
const flagChecks = [
  ['before', rounded(flagsBefore), rounded([true, { flags: 4, staffText: 4 }])],
  ['the same sound again', rounded(flagsSame), rounded(flagsBefore)],
  ['another sound', rounded(flagsAfter), rounded([false, { flags: 0, staffText: 4 }])],
];
const wrongFlags = flagChecks.filter(([, got, want]) => got !== want);
for (const [name, got, want] of wrongFlags) fail(`sound flags: ${name}: ${got}, should be ${want}`);
if (!wrongFlags.length) console.log('sound flags: a new sound takes the 4 sound flags away (the same sound again does not), the 4 staff texts stay');
// Item L5q: the same score with the violin's sound a Muse Sounds one: it is MS Basic from the opening and the flags
// stay (the desktop does not take them away there, item L5o); "MS Basic" (Choose automatically) is then the same sound,
// and they stay too, as in the desktop (onAudioResourceChanged returns early for the same resource).
leve.open(join(root, 'tests/fixtures/playback/sound-flags.mscx'));
leve.call('leve_export', 'number', ['string', 'string', 'number', 'number'], ['/work/flags-muse.mscz', 'mscz', 0, 0]);
const flagsMuse = unzipSync(leve.engine.FS.readFile('/work/flags-muse.mscz'));
const flagsMuseSettings = JSON.parse(strFromU8(flagsMuse['audiosettings.json']));
const [, violinPart, violinInstrument] = violin.split(':');
flagsMuseSettings.tracks.find((t) => t.partId === violinPart && t.instrumentId === violinInstrument).in.resourceMeta =
  { attributes: { museName: 'Violin', playbackSetupData: 'strings.violin' }, hasNativeEditorSupport: false, id: '456', type: 'muse_sampler_sound_pack', vendor: 'Muse' };
flagsMuse['audiosettings.json'] = strToU8(JSON.stringify(flagsMuseSettings, null, 4));
openBytes('flags-muse.mscz', zipSync(flagsMuse));
const museFlagsOpened = [leve.call('leve_open_mixer_changed', 'number'), hasFlags(), savedMscx().flags];
mixerSound(violin, -1, -1);
const museFlagsChosen = [hasFlags(), savedMscx().flags];
if (rounded([museFlagsOpened, museFlagsChosen]) !== rounded([[1, true, 4], [true, 4]])) {
  fail(`sound flags with a Muse Sounds sound: opened ${rounded(museFlagsOpened)}, MS Basic chosen ${rounded(museFlagsChosen)}`);
} else console.log('sound flags with a Muse Sounds sound: MS Basic from the opening (not saved), the 4 flags kept, and kept when "MS Basic" is chosen');

// 8. Item L5l: the Layout panel's eye. The desktop's own files: mixer.mscz with the Flute hidden in the Layout panel and
// saved, with "Toggle track mute by showing/hiding instruments" on (real-hide-on.mscz) and off (real-hide-off.mscz).
// The score saved after leve_part_visible is theirs, the Flute's mute and solo as theirs, the Flute's track muted in
// what is sent (PlaybackController::onPartChanged) or not; shown again, unmuted; Undo shows it but leaves the mute
// (the desktop's undo does not call onPartChanged); with every instrument hidden, "play" is not allowed.
const layoutOf = () => JSON.parse(text(leve.call('leve_layout', 'number')));
const partVisible = (part, visible, mute) => {
  const value = leve.call('leve_part_visible', 'number', ['number', 'number'], [part, visible ? 1 : 0]);
  const muted = value ? leve.call('leve_play_part_changed', 'number', ['number', 'number'], [part, mute ? 1 : 0]) : 0;
  return [value, muted];
};
const savedEntries = (name) => {
  leve.call('leve_export', 'number', ['string', 'string', 'number', 'number'], [`/work/${name}`, 'mscz', 0, 0]);
  return unzipSync(leve.engine.FS.readFile(`/work/${name}`));
};
const withoutEids = (xml) => xml.replace(/<eid>[^<]*<\/eid>/g, '');
const fluteMute = (json) => JSON.parse(json || '{"tracks":[]}').tracks?.find((track) => track.instrumentId === 'flute')?.soloMuteState;
for (const [mute, file] of [[true, 'real-hide-on.mscz'], [false, 'real-hide-off.mscz']]) {
  const real = unzipSync(readFileSync(join(root, 'tests/fixtures/audio-midi', file)));
  leve.open(join(root, 'tests/fixtures/playback/mixer.mscz'));
  const before = layoutOf();
  const result = partVisible(0, false, mute);
  const after = layoutOf();
  const sent = trackOf(dump(), 'flute').out;
  const ours = savedEntries('mixer.mscz');
  const checks = [
    ['the panel before', rounded(before.parts.map((p) => [p.name, p.visible])), rounded([['Flute', true], ['Violoncello', true]])],
    ['the panel after', rounded(after.parts.map((p) => p.visible)), rounded([false, true])],
    ['the answer', rounded(result), rounded([1, mute ? 1 : 0])],
    ['the Flute sent muted', sent.muted, mute],
    ['mixer.mscx saved (without the eids)', withoutEids(strFromU8(ours['mixer.mscx'])) === withoutEids(strFromU8(real['mixer.mscx'])), true],
    ["the Flute's mute and solo saved", rounded(fluteMute(strFromU8(ours['audiosettings.json'] ?? new Uint8Array()))), rounded(fluteMute(strFromU8(real['audiosettings.json'])))],
  ];
  const wrong = checks.filter(([, got, want]) => got !== want);
  for (const [name, got, want] of wrong) fail(`Layout panel, option ${mute ? 'on' : 'off'}: ${name}: ${got}, should be ${want}`);
  if (!wrong.length) {
    console.log(`Layout panel, option ${mute ? 'on' : 'off'}: the Flute hidden; the score saved is ${file}'s (but the eids), the Flute ${mute ? 'muted' : 'not muted'} in what is sent and saved, as there`);
  }
}
// Shown again (option on): unmuted. Hidden again, then Undo: shown, still muted. Both hidden: "play" not allowed.
leve.open(join(root, 'tests/fixtures/playback/mixer.mscz'));
partVisible(0, false, true);
const parts = JSON.parse(text(leve.call('leve_parts', 'number')));
partVisible(0, true, true);
const shownAgain = trackOf(dump(), 'flute').out.muted;
partVisible(0, false, true);
// Two changes, as in the desktop: "Hide instrument", then "Hide staff" for its staff
leve.call('leve_undo', 'number', ['number'], [1]);
const undoneOnce = [layoutOf().parts[0].visible, JSON.parse(text(leve.call('leve_parts', 'number'))).undo];
leve.call('leve_undo', 'number', ['number'], [1]);
const afterUndo = [layoutOf().parts[0].visible, trackOf(dump(), 'flute').out.muted];
partVisible(0, false, true);
partVisible(1, false, true);
const allHidden = JSON.parse(text(leve.call('leve_play_state', 'number'))).allowed;
partVisible(1, true, true);
const oneShown = JSON.parse(text(leve.call('leve_play_state', 'number'))).allowed;
const moreChecks = [
  ['the undo name', parts.undo, 'Hide staff'],
  ['shown again, unmuted', shownAgain, false],
  ['one Undo: the staff back, the instrument still hidden', rounded(undoneOnce), rounded([false, 'Hide instrument'])],
  ['two Undos: shown, the mute kept', rounded(afterUndo), rounded([true, true])],
  ['every instrument hidden: play allowed', allHidden, false],
  ['one shown again: play allowed', oneShown, true],
];
const wrongMore = moreChecks.filter(([, got, want]) => got !== want);
for (const [name, got, want] of wrongMore) fail(`Layout panel: ${name}: ${got}, should be ${want}`);
if (!wrongMore.length) console.log('Layout panel: "Hide instrument" and "Hide staff" on the undo stack; shown again unmutes; two Undos show it and keep the mute; with every instrument hidden, play is not allowed');

// 9. Item L5l2: the staves in the Layout panel. The desktop's own files (tests/fixtures/layout), saved after: "Add staff"
// under the Flute of mixer.mscz (real-staff-add); then the new staff's eye (real-staff-hide); in real-hide-on.mscz (the
// Flute hidden), the eye of the Flute's staff, which shows the Flute too and unmutes it (real-staff-show); and in a score
// with two parts, "Add staff" under the Flute (the part's staff linked to it) and the eye of the Piano's bass staff
// (real-parts-staff-*). Every .mscx of the file saved is theirs, without the eids and the links' ids (both random).
const clean = (xml) => withoutEids(xml).replace(/<linkedTo>[^<]*<\/linkedTo>/g, '<linkedTo/>');
// Since item L5l10 also each audiosettings.json (the score's and each part's), against the desktop's in any track order.
const sameFiles = (ours, real) => {
  const names = (z) => Object.keys(z).filter((f) => f.endsWith('.mscx')).sort();
  const main = (z) => names(z).find((f) => !f.includes('/'));
  const wrong = names(real).filter((f) => clean(strFromU8(ours[f.includes('/') ? f : main(ours)] ?? new Uint8Array())) !== clean(strFromU8(real[f])));
  const audio = (z) => Object.keys(z).filter((f) => f.endsWith('audiosettings.json')).sort();
  wrong.push(...[...new Set([...audio(real), ...audio(ours)])].filter((f) => !sameAudio(ours[f], real[f])));
  return names(ours).length === names(real).length && !wrong.length ? 'same' : `different: ${wrong.join(', ') || 'the files'}`;
};
const layoutFile = (name) => unzipSync(readFileSync(join(root, 'tests/fixtures/layout', name)));
const staffVisible = (staff, visible) => leve.call('leve_staff_visible', 'number', ['number', 'number'], [staff, visible ? 1 : 0]);
const staffAdd = (part) => leve.call('leve_staff_add', 'number', ['number'], [part]);
const stavesOf = (part) => rounded(layoutOf().parts[part].staves.map((s) => [s.staff, s.name, s.visible]));
leve.open(join(root, 'tests/fixtures/playback/mixer.mscz'));
const stavesBefore = stavesOf(0);
const added = staffAdd(0);
const addUndo = JSON.parse(text(leve.call('leve_parts', 'number'))).undo;
const stavesAdded = stavesOf(0);
const savedAdd = sameFiles(savedEntries('mixer.mscz'), layoutFile('real-staff-add.mscz'));
// The desktop hid it in the file it had saved after "Add staff", opened again (each track then has a mute and solo:
// NotationSoloMuteState::read)
openBytes('staff-add.mscz', leve.engine.FS.readFile('/work/mixer.mscz'));
const hidden = staffVisible(1, false);
const savedHide = sameFiles(savedEntries('mixer.mscz'), layoutFile('real-staff-hide.mscz'));
// The two Undos on one session: Add staff, then the new staff's eye
leve.open(join(root, 'tests/fixtures/playback/mixer.mscz'));
staffAdd(0);
staffVisible(1, false);
leve.call('leve_undo', 'number', ['number'], [1]);
leve.call('leve_undo', 'number', ['number'], [1]);
const undoneStaves = stavesOf(0);
leve.open(join(root, 'tests/fixtures/audio-midi/real-hide-on.mscz'));
const showValue = staffVisible(0, true);
const showMuted = showValue & 2 ? leve.call('leve_play_part_changed', 'number', ['number', 'number'], [0, 1]) : 0;
const showUndo = JSON.parse(text(leve.call('leve_parts', 'number'))).undo;
const showEntries = savedEntries('mixer.mscz');
const savedShow = sameFiles(showEntries, layoutFile('real-staff-show.mscz'));
const showMute = fluteMute(strFromU8(showEntries['audiosettings.json'] ?? new Uint8Array()));
leve.call('leve_undo', 'number', ['number'], [1]);
const showUndoneOnce = [layoutOf().parts[0].visible, layoutOf().parts[0].staves[0].visible];
leve.open(join(root, 'tests/fixtures/editor/real-parts-openall.mscz'));
staffAdd(0);
const savedPartsAdd = sameFiles(savedEntries('parts.mscz'), layoutFile('real-parts-staff-add.mscz'));
leve.open(join(root, 'tests/fixtures/editor/real-parts-openall.mscz'));
staffVisible(2, false);
const savedPartsHide = sameFiles(savedEntries('parts.mscz'), layoutFile('real-parts-staff-hide.mscz'));
const staffChecks = [
  ["the Flute's staves", stavesBefore, rounded([[0, 'Treble clef', true]])],
  ['Add staff: the answer and the undo name', rounded([added, addUndo]), rounded([1, 'Add staff'])],
  ['Add staff: the staves', stavesAdded, rounded([[0, 'Treble clef', true], [1, 'Treble clef', true]])],
  ['Add staff: saved', savedAdd, 'same'],
  ["the new staff's eye: the answer", hidden, 1],
  ["the new staff's eye: saved", savedHide, 'same'],
  ['two Undos: the staff gone', undoneStaves, stavesBefore],
  ["a hidden instrument's staff shown: the answer (the staff and the instrument) and the undo name", rounded([showValue, showUndo]), rounded([3, 'Show staff'])],
  ["a hidden instrument's staff shown: unmuted", rounded([showMuted, showMute]), rounded([1, fluteMute(strFromU8(layoutFile('real-staff-show.mscz')['audiosettings.json']))])],
  ["a hidden instrument's staff shown: saved", savedShow, 'same'],
  ['one Undo: the instrument still shown, the staff hidden', rounded(showUndoneOnce), rounded([true, false])],
  ['with parts, Add staff: saved', savedPartsAdd, 'same'],
  ["with parts, the Piano's bass staff hidden: saved", savedPartsHide, 'same'],
];
const wrongStaves = staffChecks.filter(([, got, want]) => got !== want);
for (const [name, got, want] of wrongStaves) fail(`Layout panel staves: ${name}: ${got}, should be ${want}`);
if (!wrongStaves.length) {
  console.log("Layout panel staves: Add staff, a staff's eye and a hidden instrument's staff shown save the desktop's files (with parts too, the part's staff linked), with the Flute unmuted as there");
}

// 10. Item L5l3: the Layout panel's Move up, Move down and Remove, and the eye in a part of an instrument it has not.
// The desktop's own files (tests/fixtures/layout), saved after: in mixer.mscz, the Violoncello moved up (real-move-up)
// and the Flute removed (real-remove); in the score with two parts, the Piano's bass staff moved up
// (real-parts-staff-up), its treble staff removed (real-parts-staff-remove) and the Flute removed, which deletes the
// Flute's part (real-parts-remove); in the Flute's part, the Piano's eye (real-part-add), then the Piano moved up there
// (real-part-move). Every .mscx is theirs (without the eids and the links' ids); the tracks of a removed instrument
// leave the mixer of the score and of each part, and the Piano added to the Flute's part is unmuted there, as there.
const layoutMove = (staves, list, destination, after) =>
  leve.call('leve_layout_move', 'number', ['number', 'string', 'number', 'number'], [staves ? 1 : 0, list.join(','), destination, after ? 1 : 0]);
const layoutRemove = (staves, list) => leve.call('leve_layout_remove', 'number', ['number', 'string'], [staves ? 1 : 0, list.join(',')]);
const undoName = () => JSON.parse(text(leve.call('leve_parts', 'number'))).undo;
const trackIds = (entries, file) =>
  rounded((JSON.parse(strFromU8(entries[file] ?? new Uint8Array()) || '{"tracks":[]}').tracks ?? []).map((track) => `${track.partId}:${track.instrumentId}`).sort());
const partTracks = (entries) => Object.keys(entries).filter((f) => f.endsWith('audiosettings.json')).sort().map((f) => `${f.replace(/^Excerpts\/\d+_/, '')} ${trackIds(entries, f)}`).join('; ');
const pianoMuteIn = (entries, folder) => rounded(JSON.parse(strFromU8(entries[`Excerpts/${folder}/audiosettings.json`])).tracks.find((track) => track.instrumentId === 'piano')?.soloMuteState);
leve.open(join(root, 'tests/fixtures/playback/mixer.mscz'));
const movedUp = layoutMove(false, [1], 0, false);
const moveUndo = undoName();
const movedOrder = layoutOf().parts.map((p) => p.name);
const savedMoveUp = sameFiles(savedEntries('mixer.mscz'), layoutFile('real-move-up.mscz'));
leve.call('leve_undo', 'number', ['number'], [1]);
const moveUndone = rounded(layoutOf().parts.map((p) => p.name));
leve.open(join(root, 'tests/fixtures/playback/mixer.mscz'));
const removed = layoutRemove(false, [0]);
const removeUndo = undoName();
const removedLeft = layoutOf().parts.map((p) => p.name);
const savedRemove = sameFiles(savedEntries('mixer.mscz'), layoutFile('real-remove.mscz'));
leve.call('leve_undo', 'number', ['number'], [1]);
const removeUndone = rounded(layoutOf().parts.map((p) => p.name));
leve.open(join(root, 'tests/fixtures/editor/real-parts-openall.mscz'));
const staffMoved = layoutMove(true, [2], 1, false);
const staffMoveUndo = undoName();
const savedStaffUp = sameFiles(savedEntries('parts.mscz'), layoutFile('real-parts-staff-up.mscz'));
leve.open(join(root, 'tests/fixtures/editor/real-parts-openall.mscz'));
const staffRemoved = layoutRemove(true, [1]);
const staffRemoveUndo = undoName();
const savedStaffRemove = sameFiles(savedEntries('parts.mscz'), layoutFile('real-parts-staff-remove.mscz'));
leve.open(join(root, 'tests/fixtures/editor/real-parts-openall.mscz'));
leve.call('leve_view', 'number', ['number'], [0]);
layoutRemove(false, [0]);
const partsAfterRemove = JSON.parse(text(leve.call('leve_parts', 'number')));
const removeEntries = savedEntries('parts.mscz');
const savedPartsRemove = sameFiles(removeEntries, layoutFile('real-parts-remove.mscz'));
const removeTracks = partTracks(removeEntries);
leve.open(join(root, 'tests/fixtures/editor/real-parts-openall.mscz'));
leve.call('leve_view', 'number', ['number'], [0]);
const inPart = rounded(layoutOf().parts.map((p) => [p.name, p.exists]));
const addedToPart = leve.call('leve_part_add_to_view', 'number', ['number', 'number'], [1, 1]);
const addUnmuted = leve.call('leve_play_part_changed', 'number', ['number', 'number'], [1, 1]);
const addToPartUndo = undoName();
const addEntries = savedEntries('parts.mscz');
const savedPartAdd = sameFiles(addEntries, layoutFile('real-part-add.mscz'));
const addMute = pianoMuteIn(addEntries, '0_Flute');
const partMoved = layoutMove(false, [1], 0, false);
const savedPartMove = sameFiles(savedEntries('parts.mscz'), layoutFile('real-part-move.mscz'));
const moveChecks = [
  ['Move up: the answer, the undo name and the order', rounded([movedUp, moveUndo, movedOrder]), rounded([1, 'Move instruments', ['Violoncello', 'Flute']])],
  ['Move up: saved', savedMoveUp, 'same'],
  ['Move up undone', moveUndone, rounded(['Flute', 'Violoncello'])],
  ['Remove: the answer, the undo name and what is left', rounded([removed, removeUndo, removedLeft]), rounded([1, 'Remove instruments', ['Violoncello']])],
  ['Remove: saved', savedRemove, 'same'],
  ['Remove undone', removeUndone, rounded(['Flute', 'Violoncello'])],
  ["the Piano's bass staff moved up: the answer and the undo name", rounded([staffMoved, staffMoveUndo]), rounded([1, 'Move staves'])],
  ["the Piano's bass staff moved up: saved", savedStaffUp, 'same'],
  ["the Piano's treble staff removed: the answer and the undo name", rounded([staffRemoved, staffRemoveUndo]), rounded([1, 'Remove staves'])],
  ["the Piano's treble staff removed: saved", savedStaffRemove, 'same'],
  ["the Flute removed from the score with parts, its part shown: the parts left and the part shown", rounded([partsAfterRemove.excerpts.map((e) => e.name), partsAfterRemove.view]), rounded([['Piano'], -1])],
  ['the Flute removed from the score with parts: saved', savedPartsRemove, 'same'],
  ["the Flute removed: the mixer's tracks", removeTracks, partTracks(layoutFile('real-parts-remove.mscz'))],
  ["in the Flute's part: the panel", inPart, rounded([['Flute', true], ['Piano', false]])],
  ["the Piano's eye in the Flute's part: the answers and the undo name", rounded([addedToPart, addUnmuted, addToPartUndo]), rounded([1, 1, 'Add instrument'])],
  ["the Piano's eye in the Flute's part: saved", savedPartAdd, 'same'],
  ["the Piano's eye in the Flute's part: its mute there", addMute, pianoMuteIn(layoutFile('real-part-add.mscz'), '0_Flute')],
  ["then the Piano moved up in the Flute's part: saved", rounded([partMoved, savedPartMove]), rounded([1, 'same'])],
];
const wrongMoves = moveChecks.filter(([, got, want]) => got !== want);
for (const [name, got, want] of wrongMoves) fail(`Layout panel control bar: ${name}: ${got}, should be ${want}`);
if (!wrongMoves.length) {
  console.log("Layout panel control bar: Move up (instruments, staves, in a part), Remove (instruments, staves, with parts) and an instrument added to a part save the desktop's files, with the mixer's tracks and mute as there");
}

// 11. Item L5l4: the Layout panel's settings. The desktop's own files (tests/fixtures/layout), saved after: in
// mixer.mscz, the Flute's settings: the name "Flauta", the abbreviated name "Fl." and "Always hide"
// (real-inst-settings); the settings of its staff: small, cutaway, "Always hide", "If the entire system is empty, show
// this staff", then "Create a linked staff" (real-staff-settings); in the Piano's part of the score with two parts, the
// Piano's settings: the name "Klavier", its staves hiding one by one, "Never hide", and voice 2 of its treble staff
// hidden (real-part-settings); and there the name "Klavier", then "Reset all formatting", answered Yes
// (real-part-reset). Every .mscx is theirs (without the eids and the links' ids).
const instrumentSet = (part, field, value) => leve.call('leve_instrument_set', 'number', ['number', 'number', 'string'], [part, field, value]);
const staffSet = (staff, field, value) => leve.call('leve_staff_set', 'number', ['number', 'number', 'number'], [staff, field, value]);
const layoutSettingsOf = (staff, index) => JSON.parse(text(leve.call(staff ? 'leve_staff_settings' : 'leve_instrument_settings', 'number', ['number'], [index])));
leve.open(join(root, 'tests/fixtures/playback/mixer.mscz'));
const instrumentBefore = layoutSettingsOf(false, 0);
// A name changed is the part changed (NotationParts::notifyAboutPartChanged): the page then calls
// PlaybackController::onPartChanged, with Preferences > Audio & MIDI's option on (item L5l10)
const named = (answer) => (leve.call('leve_play_part_changed', 'number', ['number', 'number'], [0, 1]), answer);
const instAnswers = [named(instrumentSet(0, 0, 'Flauta')), undoName(), named(instrumentSet(0, 1, 'Fl.')), undoName(), instrumentSet(0, 2, '1'), undoName(), instrumentSet(0, 2, '1')];
const instrumentAfter = layoutSettingsOf(false, 0);
const savedInst = sameFiles(savedEntries('mixer.mscz'), layoutFile('real-inst-settings.mscz'));
leve.call('leve_undo', 'number', ['number'], [1]);
const instUndone = layoutSettingsOf(false, 0).hideWhenEmpty;
leve.open(join(root, 'tests/fixtures/playback/mixer.mscz'));
const staffBefore = layoutSettingsOf(true, 0);
const staffAnswers = [staffSet(0, 1, 1), undoName(), staffSet(0, 2, 1), staffSet(0, 3, 1), undoName(), staffSet(0, 4, 1)];
const staffAfter = layoutSettingsOf(true, 0);
const linked = [leve.call('leve_staff_add_linked', 'number', ['number'], [0]), undoName()];
const linkedStaves = stavesOf(0);
const savedStaff = sameFiles(savedEntries('mixer.mscz'), layoutFile('real-staff-settings.mscz'));
leve.open(join(root, 'tests/fixtures/editor/real-parts-openall.mscz'));
leve.call('leve_view', 'number', ['number'], [1]);
const partInstrument = layoutSettingsOf(false, 1);
const partAnswers = [instrumentSet(1, 0, 'Klavier'), instrumentSet(1, 3, '1'), instrumentSet(1, 2, '2'), staffSet(1, 6, 0), undoName()];
const partStaff = layoutSettingsOf(true, 1);
const savedPart = sameFiles(savedEntries('parts.mscz'), layoutFile('real-part-settings.mscz'));
const lastVoice = [staffSet(1, 5, 0), staffSet(1, 7, 0), staffSet(1, 8, 0)];
leve.open(join(root, 'tests/fixtures/editor/real-parts-openall.mscz'));
leve.call('leve_view', 'number', ['number'], [1]);
instrumentSet(1, 0, 'Klavier');
const reset = [leve.call('leve_part_reset_formatting', 'number', ['number'], [1]), undoName(), layoutSettingsOf(false, 1).name];
const savedReset = sameFiles(savedEntries('parts.mscz'), layoutFile('real-part-reset.mscz'));
const settingsChecks = [
  ["the Flute's settings", rounded(instrumentBefore), rounded({ name: 'Flute', abbreviation: '', hideWhenEmpty: 0, hideStavesWhenIndividuallyEmpty: false, multipleStaves: false, mainScore: true })],
  ['the answers and the undo names', rounded(instAnswers), rounded([1, 'Set instrument name', 1, 'Set abbreviated instrument name', 1, 'Change instrument settings', 0])],
  ["the Flute's settings after", rounded([instrumentAfter.name, instrumentAfter.abbreviation, instrumentAfter.hideWhenEmpty]), rounded(['Flauta', 'Fl.', 1])],
  ["the Flute's settings: saved", savedInst, 'same'],
  ['one Undo: "Auto" again', instUndone, 0],
  ["the Flute's staff settings", rounded(staffBefore), rounded({ type: 0, types: [0], small: false, cutaway: false, hideWhenEmpty: 0, showIfEntireSystemEmpty: false, voices: [true, true, true, true], mainScore: true })],
  ['the answers and the undo names', rounded(staffAnswers), rounded([1, 'Edit staff properties', 1, 1, 'Change staff settings', 1])],
  ["the Flute's staff settings after", rounded([staffAfter.small, staffAfter.cutaway, staffAfter.hideWhenEmpty, staffAfter.showIfEntireSystemEmpty]), rounded([true, true, 1, true])],
  ['Create a linked staff: the answer, the undo name and the staves', rounded([...linked, JSON.parse(linkedStaves)]), rounded([1, 'Add linked staff', [[0, 'Treble clef', true], [1, 'Treble clef', true]]])],
  ["the Flute's staff settings: saved", savedStaff, 'same'],
  ["in the Piano's part: its settings", rounded([partInstrument.name, partInstrument.multipleStaves, partInstrument.mainScore]), rounded(['Piano', true, false])],
  ["in the Piano's part: the answers and the last undo name", rounded(partAnswers), rounded([1, 1, 1, 1, 'Hide voice 2'])],
  ["in the Piano's part: the treble staff's voices", rounded(partStaff.voices), rounded([true, false, true, true])],
  ["in the Piano's part: saved", savedPart, 'same'],
  ['the last voice shown stays', rounded(lastVoice), rounded([1, 1, 0])],
  ["in the Piano's part, Reset all formatting: the answer, the undo name and the name", rounded(reset), rounded([1, 'Reset instrument formatting', 'Piano'])],
  ["in the Piano's part, Reset all formatting: saved", savedReset, 'same'],
];
const wrongSettings = settingsChecks.filter(([, got, want]) => got !== want);
for (const [name, got, want] of wrongSettings) fail(`Layout panel settings: ${name}: ${got}, should be ${want}`);
if (!wrongSettings.length) {
  console.log("Layout panel settings: an instrument's names and hiding, a staff's small, cutaway, hiding and linked staff, and in a part the name, the voices and Reset all formatting save the desktop's files");
}

// 12. Item L5l5: the system markings in the Layout panel. The desktop's own files (tests/fixtures/layout), saved after:
// in mixer.mscz, Add > System markings, which puts them on the Violoncello (real-sys-add); then that row moved down,
// below the bottom staff (real-sys-down), and up again (real-sys-down-up); moved up onto the Flute's (real-sys-up);
// removed (real-sys-remove); the Flute moved down past it (real-sys-flute-down); and the top row's Tempo hidden in its
// settings (real-sys-hide); in the score with two parts, Add > System markings (on the Piano, real-parts-sys-add), then
// that row moved up (real-parts-sys-up) or down below the bottom staff (real-parts-sys-down). The moves are what the
// panel sends for those rows (layout.ts, RootTreeItem::buildSystemObjectsMoveParams). Every .mscx is theirs (without
// the eids and the links' ids).
const sysAdd = (staff) => leve.call('leve_system_add', 'number', ['number'], [staff]);
const sysMove = (source, destination, place) => leve.call('leve_system_move', 'number', ['number', 'number', 'number'], [source, destination, place]);
const sysRemove = (list) => leve.call('leve_system_remove', 'number', ['string'], [list.join(',')]);
const sysVisible = (staff, group, visible) => leve.call('leve_system_visible', 'number', ['number', 'number', 'number'], [staff, group, visible ? 1 : 0]);
const layersOf = () => rounded(layoutOf().parts.map((p) => p.layers.map((l) => [l.staff, l.below, l.top, l.groups.map((g) => [g.title, g.n, g.visible])])));
const undoNames = () => {
  const names = [];
  while (leve.call('leve_undo', 'number', ['number'], [1])) names.push(JSON.parse(text(leve.call('leve_parts', 'number'))).redo);
  return names;
};
const sysRuns = [];
const sysRun = (name, fixture, saveAs, steps, real) => {
  leve.open(join(root, fixture));
  const answers = steps.map((step) => [step(), undoName()]);
  const layers = layersOf();
  const saved = sameFiles(savedEntries(saveAs), layoutFile(real));
  sysRuns.push([name, answers, layers, saved]);
};
const mixerFile = 'tests/fixtures/playback/mixer.mscz';
const partsFile = 'tests/fixtures/editor/real-parts-openall.mscz';
leve.open(join(root, mixerFile));
const sysBefore = layersOf();
const inPartLayers = (() => {
  leve.open(join(root, partsFile));
  leve.call('leve_view', 'number', ['number'], [0]);
  return layersOf();
})();
sysRun('Add', mixerFile, 'mixer.mscz', [() => sysAdd(1)], 'real-sys-add.mscz');
sysRun('Add, then down', mixerFile, 'mixer.mscz', [() => sysAdd(1), () => sysMove(1, 1, 1)], 'real-sys-down.mscz');
sysRun('Add, down, then up', mixerFile, 'mixer.mscz', [() => sysAdd(1), () => sysMove(1, 1, 1), () => sysMove(1, 1, 2)], 'real-sys-down-up.mscz');
sysRun('Add, then up', mixerFile, 'mixer.mscz', [() => sysAdd(1), () => sysMove(1, 0, 0)], 'real-sys-up.mscz');
sysRun('Add, then remove', mixerFile, 'mixer.mscz', [() => sysAdd(1), () => sysRemove([1])], 'real-sys-remove.mscz');
sysRun('Add, then the Flute down', mixerFile, 'mixer.mscz', [() => sysAdd(1), () => sysMove(1, 0, 0)], 'real-sys-flute-down.mscz');
sysRun('Tempo hidden', mixerFile, 'mixer.mscz', [() => sysVisible(0, 0, false)], 'real-sys-hide.mscz');
sysRun('with parts, Add', partsFile, 'parts.mscz', [() => sysAdd(1)], 'real-parts-sys-add.mscz');
sysRun('with parts, Add, then up', partsFile, 'parts.mscz', [() => sysAdd(1), () => sysMove(1, 0, 0)], 'real-parts-sys-up.mscz');
sysRun('with parts, Add, then down', partsFile, 'parts.mscz', [() => sysAdd(1), () => sysMove(1, 2, 1)], 'real-parts-sys-down.mscz');
const sysUndone = (() => {
  leve.open(join(root, partsFile));
  sysAdd(1);
  sysMove(1, 2, 1);
  return [undoNames(), JSON.parse(layersOf())];
})();
const tempo = ['Tempo(s)', 1, true];
const sysWant = {
  Add: [[[1, 'Add system markings']], [[[0, false, true, [tempo]]], [[1, false, false, [tempo]]]]],
  'Add, then down': [[[1, 'Add system markings'], [1, 'Add system object layer below the bottom staff']], [[[0, false, true, [tempo]]], [[1, true, false, [tempo]]]]],
  'Add, down, then up': [
    [[1, 'Add system markings'], [1, 'Add system object layer below the bottom staff'], [1, 'Remove system object layer below the bottom staff']],
    [[[0, false, true, [tempo]]], [[1, false, false, [tempo]]]],
  ],
  'Add, then up': [[[1, 'Add system markings'], [1, 'Move system markings']], [[[0, false, true, [tempo]]], []]],
  'Add, then remove': [[[1, 'Add system markings'], [1, 'Remove system markings']], [[[0, false, true, [tempo]]], []]],
  'Add, then the Flute down': [[[1, 'Add system markings'], [1, 'Move system markings']], [[[0, false, true, [tempo]]], []]],
  'Tempo hidden': [[[1, 'Make system marking(s) invisible']], [[[0, false, true, [['Tempo(s)', 1, false]]]], []]],
  'with parts, Add': [[[1, 'Add system markings']], [[[0, false, true, [tempo]]], [[1, false, false, [tempo]]]]],
  'with parts, Add, then up': [[[1, 'Add system markings'], [1, 'Move system markings']], [[[0, false, true, [tempo]]], []]],
  'with parts, Add, then down': [
    [[1, 'Add system markings'], [1, 'Add system object layer below the bottom staff']],
    [[[0, false, true, [tempo]]], [[2, true, false, [tempo]]]],
  ],
};
const systemChecks = [
  ['the rows of mixer.mscz', sysBefore, rounded([[[0, false, true, [tempo]]], []])],
  ['in a part: none', inPartLayers, rounded([[], []])],
  ...sysRuns.flatMap(([name, answers, layers, saved]) => [
    [`${name}: the answers and the undo names`, rounded(answers), rounded(sysWant[name][0])],
    [`${name}: the rows`, layers, rounded(sysWant[name][1])],
    [`${name}: saved`, saved, 'same'],
  ]),
  ['with parts, Add and down undone: the undo names and the rows', rounded(sysUndone), rounded([
    ['Add system object layer below the bottom staff', 'Move system markings', 'Add system markings'],
    [[[0, false, true, [tempo]]], []],
  ])],
];
const wrongSystem = systemChecks.filter(([, got, want]) => got !== want);
for (const [name, got, want] of wrongSystem) fail(`Layout panel system markings: ${name}: ${got}, should be ${want}`);
if (!wrongSystem.length) {
  console.log("Layout panel system markings: Add, moved down below the bottom staff and up again, up onto the top's, removed, passed by an instrument and hidden, with parts too, save the desktop's files");
}

// 13. Item L5l6: the Instruments dialog. The desktop's own files (tests/fixtures/layout), saved after its OK: in
// mixer.mscz (its order none, so "(Customized)"), the Oboe and the Violin added (real-dlg-add), a second Flute added
// ("Flute 2", real-dlg-flute2), the order Orchestra with the Horn in F added and the Violoncello made soloist
// (real-dlg-orch), the Violoncello moved up in "Your score" (real-dlg-move); in the score with two parts, the Flute
// taken off and the Oboe added (real-parts-dlg: the Flute's part goes); and the Flute's "Replace instrument" with the
// Clarinet in B♭ (real-replace). The lists are what the dialog gave there (its screenshots); every .mscx is theirs
// (without the eids and the links' ids).
const instrumentsOf = () => JSON.parse(text(leve.call('leve_instruments', 'number')));
// Then, as the page does with Preferences > Audio & MIDI's option on (item L5l10), PlaybackController::onPartChanged
// for each instrument added (the notation's partList onItemAdded): its track's mute and solo in the score, unmuted.
const partChanged = (part) => leve.call('leve_play_part_changed', 'number', ['number', 'number'], [part, 1]);
const partsSet = (instruments, order, customized) => {
  const answer = leve.call('leve_parts_set', 'number', ['string'], [JSON.stringify({ instruments: instruments.map(([part, instrument, soloist]) => ({ part, instrument, soloist: !!soloist })), order, customized })]);
  if (answer) instruments.forEach(([part], index) => part < 0 && partChanged(index));
  return answer;
};
leve.open(join(root, mixerFile));
const dialogData = instrumentsOf();
const dlgRuns = [];
const dlgRun = (name, fixture, saveAs, step, real) => {
  leve.open(join(root, fixture));
  const answer = step();
  dlgRuns.push([name, rounded([answer, undoName(), layoutOf().parts.map((p) => p.name)]), sameFiles(savedEntries(saveAs), layoutFile(real))]);
};
dlgRun('the Oboe and the Violin added', mixerFile, 'mixer.mscz', () => partsSet([[-1, 'violin'], [0, 'flute'], [1, 'violoncello'], [-1, 'oboe']], '', true), 'real-dlg-add.mscz');
dlgRun('a second Flute', mixerFile, 'mixer.mscz', () => partsSet([[0, 'flute'], [1, 'violoncello'], [-1, 'flute']], '', true), 'real-dlg-flute2.mscz');
dlgRun('Orchestra, the Horn in F and the Violoncello soloist', mixerFile, 'mixer.mscz', () => partsSet([[0, 'flute'], [-1, 'horn'], [1, 'violoncello', true]], 'orchestra', false), 'real-dlg-orch.mscz');
dlgRun('the Violoncello moved up', mixerFile, 'mixer.mscz', () => partsSet([[1, 'violoncello'], [0, 'flute']], '', true), 'real-dlg-move.mscz');
dlgRun('with parts, the Flute off and the Oboe added', partsFile, 'parts.mscz', () => partsSet([[-1, 'oboe'], [1, 'piano']], 'orchestra', false), 'real-parts-dlg.mscz');
dlgRun('the Flute replaced by the Clarinet in B♭', mixerFile, 'mixer.mscz', () => { const answer = leve.call('leve_instrument_replace', 'number', ['number', 'string'], [0, 'bb-clarinet']); partChanged(0); return answer; }, 'real-replace.mscz');
const dlgWant = {
  'the Oboe and the Violin added': [1, 'Add/remove instruments', ['Violin', 'Flute', 'Violoncello', 'Oboe']],
  'a second Flute': [1, 'Add/remove instruments', ['Flute', 'Violoncello', 'Flute 2']],
  'Orchestra, the Horn in F and the Violoncello soloist': [1, 'Add/remove instruments', ['Flute', 'Horn in F', 'Violoncello']],
  'the Violoncello moved up': [1, 'Add/remove instruments', ['Violoncello', 'Flute']],
  'with parts, the Flute off and the Oboe added': [1, 'Add/remove instruments', ['Oboe', 'Piano']],
  'the Flute replaced by the Clarinet in B♭': [1, 'Replace instrument', ['Clarinet', 'Violoncello']],
};
const dialogChecks = [
  ["mixer.mscz's dialog: its order, the custom order, the score orders and the instruments", rounded([dialogData.current, dialogData.custom.id, dialogData.orders.length, dialogData.parts]), rounded([
    { id: '', name: '', title: '', customized: true, groups: [], map: {} }, 'custom', 11,
    [{ part: 0, instrument: 'flute', name: 'Flute', soloist: false, sort: ['flutes', 'woodwinds', 10] }, { part: 1, instrument: 'violoncello', name: 'Violoncello', soloist: false, sort: ['orchestral-strings', 'strings', 6] }],
  ])],
  ['the templates, the groups and the genres', rounded([dialogData.templates.length, dialogData.count, dialogData.groups.length, dialogData.genres[0].id]), rounded([616, 644, 12, 'common'])],
  ...dlgRuns.flatMap(([name, got, saved]) => [
    [`${name}: the answer, the undo name and the instruments`, got, rounded(dlgWant[name])],
    [`${name}: saved`, saved, 'same'],
  ]),
];
const wrongDialog = dialogChecks.filter(([, got, want]) => got !== want);
for (const [name, got, want] of wrongDialog) fail(`Instruments dialog: ${name}: ${got}, should be ${want}`);
if (!wrongDialog.length) {
  console.log("Instruments dialog: instruments added (two, a second of one, a transposing one), a soloist, another order, a move, one taken off with its part, and Replace instrument save the desktop's files");
}

// 14. Item L5l10: the tracks the desktop's audio engine, always on, leaves in the mixer, without playing here. Parts
// 9 to 13 compare every audiosettings.json too (each track from the opening, the new instruments' with MS Basic and
// the sends at 0.3, the parts' mute of a new instrument, the removed ones gone). Here the desktop's file of mixer.mscz
// with the Flute removed in the Layout panel and put back with Edit > Undo (real-remove-undo): its track back with
// the default parameters, without a mute and solo of its own; and opening a file whose mixer has every track changes
// nothing (not marked not saved).
leve.open(join(root, 'tests/fixtures/playback/mixer.mscz'));
const plainOpenChanged = leve.call('leve_open_mixer_changed', 'number');
mixerSet('track:1:flute', 'volume', -9);
layoutRemove(false, [0]);
leve.call('leve_undo', 'number', ['number'], [1]);
const undoneRemove = sameFiles(savedEntries('mixer.mscz'), layoutFile('real-remove-undo.mscz'));
leve.open(join(root, 'tests/fixtures/layout/real-remove-undo.mscz'));
const fullOpenChanged = leve.call('leve_open_mixer_changed', 'number');
const trackChecks = [
  ['mixer.mscz (a mixer without tracks) opened: marked not saved', plainOpenChanged, 0],
  ['the Flute removed and back with Undo (its volume changed before): saved', undoneRemove, 'same'],
  ["the desktop's file opened: marked not saved", fullOpenChanged, 0],
];
const wrongTracks = trackChecks.filter(([, got, want]) => got !== want);
for (const [name, got, want] of wrongTracks) fail(`mixer tracks: ${name}: ${got}, should be ${want}`);
if (!wrongTracks.length) {
  console.log("mixer tracks: each track from the opening as the desktop's audio engine leaves it; an instrument removed and back with Undo comes back with the default parameters, as the desktop saves it; nothing marked not saved");
}

// 15. Item L5l11: the instruments' names in the app's language. The desktop in Brazilian Portuguese (MuseScore4.ini's
// language=pt_BR), the runs of part 13 again (tests/fixtures/layout/real-pt-*): its dialog showed the families, the
// orders and the instruments translated (its screenshots), and the score got the new instruments' names in Portuguese
// ("Flauta 2", "Trompa em F", the order's families "Flautas"; Replace: "Clarinete em B♭"). The engine gets the page's
// file of the language (leve/src/locales/instruments.pt.data.ts) as the page gives it, after the English runs above.
const ptSource = readFileSync(join(root, 'leve/src/locales/instruments.pt.data.ts'), 'utf8');
leve.engine.FS.writeFile('/work/instruments.txt', strToU8(JSON.parse(ptSource.slice(ptSource.indexOf('export default ') + 15, ptSource.lastIndexOf(';')))));
const ptCount = leve.call('leve_instruments_translate', 'number', ['string'], ['/work/instruments.txt']);
leve.open(join(root, mixerFile));
const ptData = instrumentsOf();
const ptTemplate = (id) => ptData.templates.find((templ) => templ.id === id);
const ptRuns = [];
const ptRun = (name, step, real) => {
  leve.open(join(root, mixerFile));
  const answer = step();
  ptRuns.push([name, rounded([answer, layoutOf().parts.map((p) => p.name)]), sameFiles(savedEntries('mixer.mscz'), layoutFile(real))]);
};
ptRun('the Oboe and the Violin added', () => partsSet([[-1, 'violin'], [0, 'flute'], [1, 'violoncello'], [-1, 'oboe']], '', true), 'real-pt-dlg-add.mscz');
ptRun('a second Flute', () => partsSet([[0, 'flute'], [1, 'violoncello'], [-1, 'flute']], '', true), 'real-pt-dlg-flute2.mscz');
ptRun('Orchestra, the Horn in F and the Violoncello soloist', () => partsSet([[0, 'flute'], [-1, 'horn'], [1, 'violoncello', true]], 'orchestra', false), 'real-pt-dlg-orch.mscz');
ptRun('the Flute replaced by the Clarinet in B♭', () => { const answer = leve.call('leve_instrument_replace', 'number', ['number', 'string'], [0, 'bb-clarinet']); partChanged(0); return answer; }, 'real-pt-replace.mscz');
const ptWant = {
  'the Oboe and the Violin added': [1, ['Violino', 'Flute', 'Violoncello', 'Oboé']],
  'a second Flute': [1, ['Flute', 'Violoncello', 'Flauta 2']],
  'Orchestra, the Horn in F and the Violoncello soloist': [1, ['Flute', 'Trompa em F', 'Violoncello']],
  'the Flute replaced by the Clarinet in B♭': [1, ['Clarinete', 'Violoncello']],
};
const ptChecks = [
  ['the translations read', ptCount > 1500, true],
  // (Common has no marching percussion nor electronic instrument: the dialog showed the 10 others, in this order)
  ['the genre Common and the families', rounded([ptData.genres[0].name, ptData.groups.map((g) => g.name)]), rounded(['Comum', [
    'Madeiras', 'Palheta Livre', 'Metais', 'Percussão — Alturas Definidas', 'Percussão — Alturas Indefinidas', 'Percussão — Fanfarra', 'Percussão — Corpo',
    'Vozes', 'Teclados', 'Eletrônico', 'Cordas Dedilhadas', 'Cordas Friccionadas',
  ]])],
  ['the orders', rounded(ptData.orders.map((o) => o.title)), rounded(['Orquestra', 'Coro', 'Banda Marcial', 'Big Band', 'Jazz Combo', 'Banda de Rock', 'Banda de Concerto',
    'Banda de Metais', 'Conjuntos Madeira/Sopro', 'Conjuntos de Metais', 'Conjuntos de Corda'])],
  ['names in the lists', rounded(['piccolo', 'flute', 'oboe', 'bb-clarinet', 'bb-bass-clarinet', 'soprano-saxophone', 'horn', 'tuba', 'violin', 'violins', 'contrabasses'].map((id) => ptTemplate(id)?.title)),
    rounded(['Piccolo em C', 'Flauta', 'Oboé', 'Clarinete em B♭', 'Clarinete Baixo em B♭', 'Saxofone Soprano', 'Trompa em F', 'Tuba (não especificado)', 'Violino', 'Violinos (seção)', 'Contrabaixo (seção)'])],
  ['descriptions (the violin\'s not translated, as there)', rounded([ptTemplate('horn').description, ptTemplate('violin').description, ptTemplate('bb-clarinet').description.slice(0, 54)]),
    rounded(['Trompa em F. A trompa orquestral moderna mais comum.', 'Solo violin.', 'Clarinete soprano em B♭. Um dos clarinetes orquestrais'])],
  ...ptRuns.flatMap(([name, got, saved]) => [
    [`${name}: the answer and the instruments`, got, rounded(ptWant[name])],
    [`${name}: saved`, saved, 'same'],
  ]),
];
const wrongPt = ptChecks.filter(([, got, want]) => got !== want);
for (const [name, got, want] of wrongPt) fail(`instruments in Portuguese: ${name}: ${got}, should be ${want}`);
if (!wrongPt.length) {
  console.log("instruments in Portuguese: the dialog's families, orders, instruments and descriptions as the desktop's, and the 4 runs save the desktop's files");
}

// 16. Item L5l12: importing with the instruments' names in the app's language. The desktop in Brazilian Portuguese
// opened each file of tests/fixtures/import-names (File > Open) and saved it (Ctrl+S: real-pt-<file>.mscz;
// tools/leve/import-names-real.ps1). Its MIDI import names the instruments by the templates, in Portuguese
// ("Violinos (seção)", "Trompete", "Órgão"), and its MusicXML import, which matches a part's name with the templates'
// names (searchTemplateForInstrNameList), finds other instruments in Portuguese (testInstrImport's "Eb Alto Clarinet"
// is a C clarinet there, testFinaleInstr's parts pianos). The engine, with the table part 15 gave it (as the page now
// gives it before an import), saves the desktop's files: every line of the .mscx but two that are not the import's
// (the platform and the day it was made; the <open>1</open> of the score shown too since item L5l13), and the
// audiosettings.json. Without the table (English), they differ.
const IMPORT_NAMES = ['testInstrImport.xml', 'testFinaleInstr.xml', 'instrument_channels.mid', 'instrument_grand.mid', 'instrument_3staff_organ.mid'];
const notImport = (xml) => clean(xml).replace(/<metaTag name="(platform|creationDate)">[^<]*<\/metaTag>/g, '');
const sameImport = (file) => {
  leve.open(join(root, 'tests/fixtures/import-names', file));
  const ours = savedEntries('import.mscz');
  const real = unzipSync(readFileSync(join(root, 'tests/fixtures/import-names', `real-pt-${file}.mscz`)));
  const main = (z) => strFromU8(z[Object.keys(z).find((f) => f.endsWith('.mscx') && !f.includes('/'))]);
  const wrong = [notImport(main(ours)) === notImport(main(real)) ? '' : 'the .mscx', sameAudio(ours['audiosettings.json'], real['audiosettings.json']) ? '' : 'audiosettings.json'].filter(Boolean);
  return wrong.length ? `different: ${wrong.join(', ')}` : 'same';
};
const importChecks = IMPORT_NAMES.map((file) => [`${file}: saved`, sameImport(file), 'same']);
leve.engine.FS.writeFile('/work/instruments.txt', new Uint8Array());
leve.call('leve_instruments_translate', 'number', ['string'], ['/work/instruments.txt']);
importChecks.push(['instrument_channels.mid without the table: saved', sameImport('instrument_channels.mid').startsWith('different'), true]);
importChecks.push(['testInstrImport.xml without the table: saved', sameImport('testInstrImport.xml').startsWith('different'), true]);
const wrongImport = importChecks.filter(([, got, want]) => got !== want);
for (const [name, got, want] of wrongImport) fail(`imported in Portuguese: ${name}: ${got}, should be ${want}`);
if (!wrongImport.length) {
  console.log(`imported in Portuguese: ${IMPORT_NAMES.length} files (MusicXML and MIDI) save the desktop's files with the Portuguese names, and differ without them`);
}

// 17. Item L5l13: the score shown is open (GlobalContext::setCurrentProject, Notation::setIsOpen), so the file saved
// has its <open>1</open>, and a score the file had not open is marked not saved (Notation::openChanged). The desktop
// opened tests/fixtures/open/no-open.mscz (mixer.mscz without its <open>) with "*" in its tab (mixer.mscz without it)
// and saved real-no-open.mscz with Ctrl+S. Here also a file of MuseScore 3 and an import (part 16 compares its file).
const markedOpen = () => leve.call('leve_open_marked_open', 'number');
const scoreOpen = (z) => /\n\s*<open>1<\/open>/.test(strFromU8(z[Object.keys(z).find((f) => f.endsWith('.mscx') && !f.includes('/'))]));
const openChecks = [];
for (const [file, marked] of [['playback/mixer.mscz', 0], ['open/no-open.mscz', 1], ['canvas/reunion.mscz', 1], ['import-names/testInstrImport.xml', 1]]) {
  leve.open(join(root, 'tests/fixtures', file));
  openChecks.push([`${file} opened: marked open (not saved)`, markedOpen(), marked]);
  const ours = savedEntries('open.mscz');
  openChecks.push([`${file} saved: the score's <open>1</open>`, scoreOpen(ours), true]);
  if (file === 'open/no-open.mscz') {
    openChecks.push([`${file} saved: the desktop's file`, sameFiles(ours, unzipSync(readFileSync(join(root, 'tests/fixtures/open/real-no-open.mscz')))), 'same']);
    leve.call('leve_open', 'number', ['string'], ['/work/open.mscz']);
    openChecks.push([`${file} saved, opened again: marked open`, markedOpen(), 0]);
  }
}
const wrongOpen = openChecks.filter(([, got, want]) => got !== want);
for (const [name, got, want] of wrongOpen) fail(`the score open: ${name}: ${got}, should be ${want}`);
if (!wrongOpen.length) {
  console.log("the score open: saved with its <open>1</open>, as the desktop saves it; a file without it (4.x, MuseScore 3, an import) is marked not saved, the desktop's file not");
}

// 18. Item L5l14: the other texts of reading a file in the app's language, as in part 16 (the desktop in Brazilian
// Portuguese, tools/leve/import-names-real.ps1, which keeps a file of MuseScore 1 from being migrated, as the light
// version opens it). Guitar Pro writes "Música de %1", "Letras de %1" and "Tempo livre" (iex_guitarpro, in the same
// table now), and a file of MuseScore 1, whose instruments have no MusicXML id, gets the one of the template with its
// names in Portuguese (recognizeMusicXmlId): the Flute is not found and the MIDI program gives "winds", the Guitar a
// 12-string guitar (two compat114 tests of MuseScore; ms1-flute.mscz is accidentals.mscx zipped as MuseScore 1 did).
// The page gives the table before opening those files: looksUpInstrumentsByName (leve/src/scoreVersion.ts) says which.
const OTHER_TEXTS = ['ms1-flute.mscz', 'ms1-guitar.mscx', 'tuplets2.gpx', 'dotted-gliss.gp', 'bend_and_harmonic.gp5'];
leve.engine.FS.writeFile('/work/instruments.txt', strToU8(JSON.parse(ptSource.slice(ptSource.indexOf('export default ') + 15, ptSource.lastIndexOf(';')))));
leve.call('leve_instruments_translate', 'number', ['string'], ['/work/instruments.txt']);
const { looksUpInstrumentsByName } = await import(pathToFileURL(join(root, 'leve/src/scoreVersion.ts')).href);
// A file of MuseScore 1 gives the mute and solo of its instrument before the id is known (instrumentId ""): the
// desktop keeps it but writes only the score's tracks (ProjectAudioSettings::write, item L5l16).
const textChecks = OTHER_TEXTS.map((file) => [`${file}: saved`, sameImport(file), 'same']);
for (const [file, looks] of [['import-names/ms1-flute.mscz', true], ['import-names/ms1-guitar.mscx', true], ['canvas/reunion.mscz', false], ['canvas/triumph.mscz', false], ['playback/mixer.mscz', false]]) {
  textChecks.push([`${file}: looked up by name`, await looksUpInstrumentsByName(readFileSync(join(root, 'tests/fixtures', file)), file.split('/').pop()), looks]);
}
leve.engine.FS.writeFile('/work/instruments.txt', new Uint8Array());
leve.call('leve_instruments_translate', 'number', ['string'], ['/work/instruments.txt']);
for (const file of ['ms1-flute.mscz', 'ms1-guitar.mscx', 'dotted-gliss.gp']) textChecks.push([`${file} without the table: saved`, sameImport(file).startsWith('different'), true]);
const wrongTexts = textChecks.filter(([, got, want]) => got !== want);
for (const [name, got, want] of wrongTexts) fail(`other texts in Portuguese: ${name}: ${got}, should be ${want}`);
if (!wrongTexts.length) {
  console.log(`other texts in Portuguese: ${OTHER_TEXTS.length} files (MuseScore 1 and Guitar Pro) save the desktop's files (the .mscx and the audiosettings.json), and differ without the table; the page asks for the table before the 2 of MuseScore 1 only`);
}

// 19. Item L5l8: the staff type in the Layout panel's staff settings (L5l4), against the desktop's files
// (tests/fixtures/staff-type, saved with Ctrl+S after the change in its StaffSettingsPopup, .cache/leve/l5l8/runs.ps1):
// guitar-drums.mscz is mixer.mscz with the Flute replaced by the Acoustic Guitar and the Violoncello by the Drumset
// (the notes kept); the guitar's staff to "Tab. 6-str. common" (real-tab: the frets and strings of its notes), and the
// drum kit's from "Perc. 5 lines" to "Perc. 1 line" (real-perc1) and to "Standard" (real-percstd).
const staffTypeChecks = [];
for (const [name, staff, type, before, types] of [
  ['tab', 0, 6, 0, [0, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]],
  ['perc1', 1, 1, 4, [0, 1, 2, 3, 4]],
  ['percstd', 1, 0, 4, [0, 1, 2, 3, 4]],
]) {
  leve.open(join(root, 'tests/fixtures/staff-type/guitar-drums.mscz'));
  const first = layoutSettingsOf(true, staff);
  staffTypeChecks.push([`${name}: the type and the types offered`, rounded([first.type, first.types]), rounded([before, types])]);
  staffTypeChecks.push([`${name}: the answer and the undo name`, rounded([staffSet(staff, 0, type), undoName(), staffSet(staff, 0, type)]), rounded([1, 'Set staff type', 0])]);
  staffTypeChecks.push([`${name}: saved`, sameFiles(savedEntries('guitar-drums.mscz'), unzipSync(readFileSync(join(root, `tests/fixtures/staff-type/real-${name}.mscz`)))), 'same']);
  leve.call('leve_undo', 'number', ['number'], [1]);
  staffTypeChecks.push([`${name}: undone`, layoutSettingsOf(true, staff).type, before]);
}
const wrongStaffType = staffTypeChecks.filter(([, got, want]) => got !== want);
for (const [name, got, want] of wrongStaffType) fail(`staff type: ${name}: ${got}, should be ${want}`);
if (!wrongStaffType.length) {
  console.log("staff type: a guitar's staff to tablature and a drum kit's to 1 line and to standard save the desktop's files, and an Undo takes them back");
}

// 20. Item L5l9: the Layout panel's "More options" > "Instrument ordering" (LayoutPanelContextMenuModel), against the
// desktop's files (tests/fixtures/layout/real-order-*, saved with Ctrl+S after the order was chosen in its menu,
// .cache/leve/l5l9/runs.ps1, in English): mixer.mscz, which has no order (the menu's "(Customized)" checked), to
// Orchestra and to Choir; real-dlg-orch.mscz (Orchestra) to Marching Band and to Custom. Only the order changes (and
// the brackets and bar lines): the instruments stay where they are, as the desktop's.
const scoreOrders = () => JSON.parse(text(leve.call('leve_score_orders', 'number')));
const orderSet = (id) => leve.call('leve_score_order_set', 'number', ['string'], [id]);
const orderChecks = [];
for (const [name, file, id, before] of [
  ['orch', 'playback/mixer.mscz', 'orchestra', ['', true]],
  ['choir', 'playback/mixer.mscz', 'choir', ['', true]],
  ['marching', 'layout/real-dlg-orch.mscz', 'marching-band', ['orchestra', false]],
  ['custom', 'layout/real-dlg-orch.mscz', 'custom', ['orchestra', false]],
]) {
  leve.open(join(root, 'tests/fixtures', file));
  const first = scoreOrders();
  orderChecks.push([`${name}: the orders and the score's`, rounded([first.orders.length, first.custom.id, first.current.id, first.current.customized]), rounded([11, 'custom', ...before])]);
  orderChecks.push([`${name}: the answer, the undo name, the same order again`, rounded([orderSet(id), undoName(), orderSet(id)]), rounded([1, 'Set score order', 0])]);
  orderChecks.push([`${name}: saved`, sameFiles(savedEntries(file.split('/').pop()), layoutFile(`real-order-${name}.mscz`)), 'same']);
  leve.call('leve_undo', 'number', ['number'], [1]);
  orderChecks.push([`${name}: undone`, scoreOrders().current.id, before[0]]);
}
const wrongOrder = orderChecks.filter(([, got, want]) => got !== want);
for (const [name, got, want] of wrongOrder) fail(`instrument ordering: ${name}: ${got}, should be ${want}`);
if (!wrongOrder.length) {
  console.log("instrument ordering: a score's order set from the Layout panel's menu (Orchestra, Choir, Marching Band, Custom) saves the desktop's files, and an Undo takes it back");
}

// 21. Item L5j: playing with a selection, against what MuseScore's code makes of it (PlaybackController and
// NotationPlayback; the selection made by the same clicks as the desktop's view: leve_select_measure goes through
// NotationViewInputController's click on the measure's empty part, or with 4 on its first note). mixer.mscz: a flute and
// a cello, four bars of 4/4 (1920 ticks each). A range on the flute's bars 2 and 3 (a click, then Shift+click):
// updateSoloMuteStates force-mutes the cello and leaves the flute (instrumentTrackIdSetForRangePlayback);
// toggleLoopPlayback loops from the range's start to its end; Escape (clearSelection) takes the mute away. Out of
// playback, "Set loop marker left" goes to the selected note (addLoopBoundary with SelectedNoteTick: Score::pos, the
// chord's tick), and the right marker, before it, then goes to the score's end (addLoopIn).
const selectMeasure = (measure, staff, modifiers = 0) => JSON.parse(text(leve.call('leve_select_measure', 'number', ['number', 'number', 'number'], [measure, staff, modifiers])));
const playState = () => JSON.parse(text(leve.call('leve_play_state', 'number')));
const muteOf = (d, name) => {
  const track = d.tracks.find((t) => t.instrument.includes(name));
  return track ? [track.out.muted, track.out.forceMute] : null;
};
const selectionChecks = [];
leve.open(join(root, 'tests/fixtures/playback/mixer.mscz'));
selectionChecks.push(['nothing selected: flute and cello', rounded([muteOf(dump(), 'flute'), muteOf(dump(), 'violoncello')]), rounded([[false, false], [false, false]])]);
const one = selectMeasure(1, 0);
selectionChecks.push(['a click on bar 2: a range, on page 1', rounded([one.range, one.changed, one.pages, one.rects.length]), rounded([true, true, [0], 1])]);
const two = selectMeasure(2, 0, 1);
selectionChecks.push(['Shift+click on bar 3: the range grows', rounded([two.range, two.changed, two.rects.length]), rounded([true, true, 1])]);
const ranged = dump();
selectionChecks.push(['range on the flute: flute, cello (muted, force-muted)', rounded([muteOf(ranged, 'flute'), muteOf(ranged, 'violoncello')]), rounded([[false, false], [true, true]])]);
command('loop');
selectionChecks.push(['loop from the range', rounded([playState().loop, playState().loopTicks]), rounded([true, [1920, 5760]])]);
command('loop');
selectionChecks.push(['loop off again', rounded([playState().loop]), rounded([false])]);
const cleared = JSON.parse(text(leve.call('leve_select_clear', 'number')));
selectionChecks.push(['Escape: nothing selected, nobody muted', rounded([cleared.none, cleared.changed, muteOf(dump(), 'violoncello')]), rounded([true, true, [false, false]])]);
command('loop');
selectionChecks.push(['loop with the old markers, no range: the same', rounded([playState().loopTicks]), rounded([[1920, 5760]])]);
command('loop');
leve.open(join(root, 'tests/fixtures/playback/mixer.mscz'));
const note = selectMeasure(1, 0, 4);
selectionChecks.push(['a click on the first note of bar 2: one element, no range', rounded([note.range, note.count]), rounded([false, 1])]);
command('loop-in');
selectionChecks.push(['loop marker left at the selected note', rounded([playState().loop, playState().loopTicks]), rounded([true, [1920, 7680]])]);
const wrongSelection = selectionChecks.filter(([, got, want]) => got !== want);
for (const [name, got, want] of wrongSelection) fail(`selection: ${name}: ${got}, should be ${want}`);
if (!wrongSelection.length) {
  console.log('selection: a range mutes the tracks outside it, the loop goes from the range, Escape takes it away, and the left marker goes to the selected note, as MuseScore\'s code does');
}

// 22. Item L9j: what plays after writing. The model made at the first "play" stays while the score is edited, and
// follows each change (PlaybackModel's changesChannel); the next "play" sends the changed tracks (togglePlay's
// sendEventsForChangedTracks), and while it plays each change goes at once (onPlaybackStatusChanged). leve_play_probe is
// that path without an audio engine: what each track would have in the audio engine (the events it was added with,
// replaced by each sending of its main stream). After each step, those events (every note with its times, pitch,
// dynamic and tick, the other events and the dynamics) must be the ones the score saved and opened anew plays (a second
// engine's leve_play_dump, a model made from the file). The steps: the 36 note input scenarios of
// tests/fixtures/note-input/scenarios.json one after another on base.mscz (every other one written while it plays), the
// 25 tuplet scenarios the same way, the 14 edit scenarios of tools/engine-probe/keys/scenarios.json (Undo, Redo, Delete,
// copy, cut and paste; each on base.mscz opened anew), each then undone to the start and redone, and triumph.mscz (a
// range copied and pasted, deleted, notes written, Undo and Redo).
const afterSave = await startEngine({ quiet: true });
const afterSaveText = (pointer) => {
  const value = afterSave.engine.UTF8ToString(pointer);
  afterSave.call('leve_free', null, ['number'], [pointer]);
  return value;
};
const probe = (step) => {
  const pointer = leve.call('leve_play_probe', 'number', ['string'], [step]);
  if (!pointer) throw new Error(`leve_play_probe("${step}") could not`);
  return JSON.parse(text(pointer));
};
let editClipboard = '';
const editAction = (code) => {
  const args = code === 'action://notation/paste' ? editClipboard : '';
  const reply = JSON.parse(text(leve.call('leve_action', 'number', ['string', 'string', 'string', 'string'], [code, args, '', '-'])) ?? 'null');
  if (!reply) throw new Error(`leve_action does not know ${code}`);
  if (typeof reply.clipboard === 'string') editClipboard = reply.clipboard;
  return reply;
};
const EDIT_DURATIONS = ['pad-note-64', 'pad-note-32', 'pad-note-16', 'pad-note-8', 'pad-note-4', 'pad-note-2', 'pad-note-1', 'note-breve', 'note-longa'];
const EDIT_TUPLETS = ['duplet', 'triplet', 'quadruplet', 'quintuplet', 'sextuplet', 'septuplet', 'octuplet', 'nonuplet'];
const EDIT_SELECT = { 'ctrl+home': 'first-element', right: 'notation-move-right', 'ctrl+right': 'notation-move-right-quickly', 'shift+left': 'select-prev-chord', 'ctrl+a': 'notation-select-all' };
// The recorder's keys as MuseScore's actions (tools/leve/check-note-input.mjs, codeOf)
const keyCode = (key) =>
  ({ n: 'note-input-by-note-name', '.': 'pad-dot', esc: 'action://notation/cancel', left: 'notation-move-left', 'ctrl+z': 'action://notation/undo', delete: 'action://notation/delete', 0: 'rest', 'num+': 'sharp', 'num-': 'flat', nat: 'nat', 'ctrl+y': 'action://notation/redo', t: 'tie', s: 'add-slur', w: 'double-duration', q: 'half-duration', 'ctrl+shift+z': 'action://notation/redo', 'ctrl+c': 'action://notation/copy', 'ctrl+x': 'action://notation/cut', 'ctrl+v': 'action://notation/paste', backspace: 'action://notation/delete' })[key] ??
  (/^[1-9]$/.test(key) ? EDIT_DURATIONS[Number(key) - 1]
    : /^[a-g]$/.test(key) ? `note-${key}`
    : /^shift\+[a-g]$/.test(key) ? `chord-${key.slice(-1)}`
    : key === 'up' || key === 'down' ? `pitch-${key}`
    : key === 'ctrl+up' || key === 'ctrl+down' ? `pitch-${key.slice(5)}-octave`
    : /^ctrl\+alt\+[1-4]$/.test(key) ? `voice-${key.slice(-1)}`
    : /^ctrl\+[2-9]$/.test(key) ? EDIT_TUPLETS[Number(key.slice(-1)) - 2]
    : null);
const pressKeys = (keys, label) => {
  for (const key of keys.split(' ').filter(Boolean)) {
    if (key.startsWith('find:')) {
      editAction('action://notation/cancel');
      editAction('action://notation/cancel');
      findLikeApp(leve.call, (pointer) => JSON.parse(text(pointer)), key.slice(5));
    } else if (EDIT_SELECT[key]) {
      leve.call('leve_free', null, ['number'], [leve.call('leve_select_action', 'number', ['string'], [EDIT_SELECT[key]])]);
    } else {
      const code = keyCode(key);
      if (!code) throw new Error(`${label}: no action for the key ${key}`);
      editAction(code);
    }
  }
};
const sentStats = { steps: 0, notes: 0, sendings: 0, playing: 0, twice: 0, twiceSteps: new Set() };
const sentWrong = [];
/** The tracks the probe holds against those of the score saved and opened anew, by part and instrument */
function compareSent(label) {
  const sent = probe('dump');
  if (leve.call('leve_save_mscz', 'number', ['string'], ['/work/l9j.mscz']) !== 1) throw new Error(`${label}: could not save`);
  afterSave.engine.FS.writeFile('/work/l9j.mscz', leve.engine.FS.readFile('/work/l9j.mscz'));
  if (afterSave.call('leve_open', 'number', ['string'], ['/work/l9j.mscz']) !== 1) throw new Error(`${label}: could not open the saved score`);
  const fresh = JSON.parse(afterSaveText(afterSave.call('leve_play_dump', 'number')));
  const keyOf = (t) => `${t.part}:${t.instrument}`;
  // (the model's tracks without playback data are not added to the audio engine: doAddTrack)
  const wantTracks = fresh.tracks.filter((t) => t.in);
  const got = new Map(sent.tracks.map((t) => [keyOf(t), t]));
  sentStats.steps += 1;
  if (wantTracks.length !== sent.tracks.length) sentWrong.push(`${label}: ${sent.tracks.length} tracks sent, ${wantTracks.length} in the score opened anew`);
  if (Math.abs(sent.total - fresh.total) > 1e-6) sentWrong.push(`${label}: total ${sent.total}, the score opened anew ${fresh.total}`);
  for (const want of wantTracks) {
    const track = got.get(keyOf(want));
    if (!track) {
      sentWrong.push(`${label}: no track ${keyOf(want)} sent`);
      continue;
    }
    sentStats.notes += track.notes.length;
    sentStats.sendings += track.sent;
    for (const field of ['notes', 'other', 'dynamics']) {
      const a = JSON.stringify(track[field]);
      const b = JSON.stringify(want[field]);
      if (a === b) continue;
      // MuseScore 4.7.6's own: PlaybackModel::clearExpiredEvents removes a change's events from the time of its
      // whole tick (ScoreChanges' ticks are ints), so the event of a tuplet note whose tick was rounded up stays and
      // is made again: the same note sent twice. The desktop sends the same (the same code); counted, not a difference.
      if (field === 'notes') {
        const once = track.notes.filter((note, i) => i === 0 || JSON.stringify(note) !== JSON.stringify(track.notes[i - 1]));
        if (JSON.stringify(once) === b) {
          sentStats.twice = Math.max(sentStats.twice, track.notes.length - once.length);
          sentStats.twiceSteps.add(label.replace(/ \(while it plays\)$/, ''));
          continue;
        }
      }
      const at = track[field].findIndex((x, i) => JSON.stringify(x) !== JSON.stringify(want[field][i]));
      sentWrong.push(`${label}: ${want.instrument} ${field}: ${track[field].length} sent, ${want[field].length} in the score opened anew; first different at ${at}: ${JSON.stringify(track[field][at])} and ${JSON.stringify(want[field][at])}`);
    }
  }
}
/** A step written as the score stands (`playing` false: then "play" sends it) or while it plays */
function sentStep(label, playing, edit) {
  if (playing) {
    probe('play');
    sentStats.playing += 1;
  }
  edit();
  if (!playing) probe('play');
  compareSent(`${label}${playing ? ' (while it plays)' : ''}`);
  probe('stop');
}
const noteBase = join(root, 'tests/fixtures/note-input/base.mscz');
for (const [file, label] of [['scenarios.json', 'note input'], ['tuplets.json', 'tuplets']]) {
  leve.open(noteBase);
  probe('start');
  JSON.parse(readFileSync(join(root, 'tests/fixtures/note-input', file), 'utf8')).forEach((scenario, i) => {
    sentStep(`${label}: ${scenario.name}`, i % 2 === 1, () => {
      pressKeys(`find:${scenario.bar} ${scenario.keys}`, scenario.name);
      editAction('action://notation/cancel');
    });
  });
}
for (const scenario of JSON.parse(readFileSync(join(root, 'tools/engine-probe/keys/scenarios.json'), 'utf8'))) {
  leve.open(noteBase);
  editClipboard = '';
  probe('start');
  sentStep(`edit: ${scenario.name}`, false, () => pressKeys(scenario.keys, scenario.name));
  sentStep(`edit: ${scenario.name}, undone to the start`, true, () => {
    while (editAction('action://notation/undo').done);
  });
  sentStep(`edit: ${scenario.name}, redone`, false, () => {
    while (editAction('action://notation/redo').done);
  });
}
leve.open(join(root, 'tests/fixtures/canvas/triumph.mscz'));
probe('start');
sentStep('triumph: bars 1 to 3 of the first staff copied to bar 5', false, () => {
  selectMeasure(0, 0);
  selectMeasure(2, 0, 1);
  editAction('action://notation/copy');
  selectMeasure(4, 0);
  editAction('action://notation/paste');
});
sentStep('triumph: bars 10 and 11 deleted', true, () => {
  selectMeasure(9, 0);
  selectMeasure(10, 0, 1);
  editAction('action://notation/delete');
});
// Item L10d: Preferences > Note input > "Dynamics and hairpins affect" (item L9r13), in what plays: a crescendo added to
// a note of the piano's second voice and to a measure (bars 15 and 17, each from a p to the f of the next), with "All
// voices on the instrument" (255) and "This voice only" (253). The levels sent rise in every voice of both staves, or
// only in the hairpin's; the flute's stay.
const hairpinWrong = [];
for (const flags of [255, 253]) {
  leve.call('leve_note_input_prefs', 'number', ['number', 'number'], [flags, 500]);
  leve.open(join(root, 'tests/fixtures/lines/base.mscz'));
  probe('start');
  const rising = (bar) => {
    const layers = new Map();
    for (const track of probe('dump').tracks) {
      for (const [layer, at, level] of track.dynamics) {
        const key = `${track.instrument} ${layer}`;
        if (!layers.has(key)) layers.set(key, []);
        // (2 s a bar; inside it, after its start)
        if (at > (bar - 1) * 2e6 && at < bar * 2e6) layers.get(key).push(level);
      }
    }
    return [...layers].filter(([, levels]) => levels.length > 4 && levels.every((v, i) => i === 0 || v >= levels[i - 1])).map(([key]) => key).sort();
  };
  const whose = flags === 255 ? 'all voices' : 'this voice only';
  const selects = {
    // (the first note of bar 15, and the second voice's after it)
    15: () => {
      selectMeasure(13, 0);
      for (const code of ['notation-move-right', 'next-element']) leve.call('leve_free', null, ['number'], [leve.call('leve_select_action', 'number', ['string'], [code])]);
    },
    17: () => selectMeasure(16, 0),
  };
  const eight = Array.from({ length: 8 }, (_, voice) => `piano ${voice}`);
  for (const [bar, own] of [[15, 'piano 1'], [17, 'piano 0']]) {
    // (bar 17's while it plays)
    sentStep(`hairpin in bar ${bar}, ${whose}`, bar === 17, () => {
      selects[bar]();
      editAction('add-hairpin');
      editAction('action://notation/cancel');
    });
    const got = JSON.stringify(rising(bar));
    const want = JSON.stringify(flags === 255 ? eight : [own]);
    if (got !== want) hairpinWrong.push(`${whose}, bar ${bar}: the levels rise in ${got}, should in ${want}`);
  }
  sentStep(`hairpins undone, ${whose}`, false, () => {
    while (editAction('action://notation/undo').done);
  });
  if (rising(15).length || rising(17).length) hairpinWrong.push(`${whose}: the levels rise with the hairpins undone`);
}
leve.call('leve_note_input_prefs', 'number', ['number', 'number'], [255, 500]);
for (const line of hairpinWrong) fail(`hairpins: ${line}`);
if (!hairpinWrong.length) console.log("hairpins: with all voices affected the levels rise in the piano's eight, with this voice only in the hairpin's; the flute's stay; undone, none");

sentStep('triumph: notes written from the first note of bar 7', false, () => {
  selectMeasure(6, 0, 4);
  pressKeys('n 4 c d 5 e shift+g up f num+ g t esc', 'triumph');
});
sentStep('triumph: two undone', true, () => {
  editAction('action://notation/undo');
  editAction('action://notation/undo');
});
sentStep('triumph: one redone', false, () => editAction('action://notation/redo'));
// Two instruments: mixer.mscz (a flute and a cello)
leve.open(join(root, 'tests/fixtures/playback/mixer.mscz'));
probe('start');
sentStep("mixer: the flute's bar 1 pasted on the cello's bar 2", false, () => {
  selectMeasure(0, 0);
  editAction('action://notation/copy');
  selectMeasure(1, 1);
  editAction('action://notation/paste');
});
sentStep("mixer: the flute's bar 3 deleted", true, () => {
  selectMeasure(2, 0);
  editAction('action://notation/delete');
});
sentStep("mixer: a chord and notes on the cello's bar 4", false, () => {
  selectMeasure(3, 1, 4);
  pressKeys('n 5 c shift+e d e esc', 'mixer');
});
sentStep('mixer: all undone', true, () => {
  while (editAction('action://notation/undo').done);
});
sentStep('mixer: all redone', false, () => {
  while (editAction('action://notation/redo').done);
});
for (const line of sentWrong) fail(`what plays after writing: ${line}`);
if (!sentWrong.length) {
  console.log(
    `what plays after writing: in ${sentStats.steps} steps (${sentStats.playing} written while it plays), the events each track has (${sentStats.notes} notes, ` +
      `${sentStats.sendings} sendings of the main streams) are those of the score saved and opened anew` +
      (sentStats.twice
        ? `; but for notes sent twice (at most ${sentStats.twice} at a time) in ${sentStats.twiceSteps.size} steps (tuplet notes at a tick rounded up, which MuseScore's PlaybackModel does not clear: the desktop's own)`
        : ''),
  );
}

// 23. Item L55: the sound of a part's chord symbols. By itself it is the desktop's (a guitar for an instrument with strings
// to pluck, a piano for the others), whatever the staff's; it can be any preset (part 6's), and the staff's own: the preset
// the staff's instrument plays, or the one chosen for it, with an attribute of ours by which it follows the staff when
// the instrument is replaced, undone and redone, when its sound is another in the mixer, and when the file is opened. A
// score where nothing was chosen has none of it.
{
  execFileSync(process.execPath, [fileURLToPath(new URL('./sound-presets.mjs', import.meta.url)), '--check']);
  const wrong = [];
  const same = (label, got, want) => {
    if (JSON.stringify(got) !== JSON.stringify(want)) wrong.push(`${label}: ${JSON.stringify(got)}, should be ${JSON.stringify(want)}`);
  };
  const MARK = 'melodraftSameAsStaff';
  const chordsOf = (part) => {
    const { sound, chords } = mixerState().channels.find((c) => c.id === `track:${part}:chord_symbols`);
    return [sound.id, sound.title, chords.same, chords.staff?.id ?? null, chords.guitar];
  };
  const setChords = (part, font, bank = -1, program = -1) =>
    leve.call('leve_mixer_sound', 'number', ['string', 'string', 'number', 'number', 'string'], [
      `track:${part}:chord_symbols`, font, bank, program, bank < 0 ? '' : presetName(bank, program),
    ]);
  /** The chord symbols' sound as the audio engine would get it */
  const sentTo = (part) => dump().tracks.find((track) => track.part === part && track.instrument === 'chord_symbols').in;
  const save = (name) => {
    leve.call('leve_export', 'number', ['string', 'string', 'number', 'number'], [`/work/${name}`, 'mscz', 0, 0]);
    return leve.engine.FS.readFile(`/work/${name}`);
  };
  const savedMeta = (bytes, part) =>
    JSON.parse(strFromU8(unzipSync(bytes)['audiosettings.json'])).tracks.find((t) => t.partId === part && t.instrumentId === 'chord_symbols').in.resourceMeta;
  const replace = (part, template) => {
    if (leve.call('leve_instrument_replace', 'number', ['number', 'string'], [part, template]) !== 1) wrong.push(`${template} did not replace the instrument`);
  };
  const organ = 'MS Basic\\0\\19';
  const [piano, guitar, , drums] = (() => {
    leve.open(join(root, 'tests/fixtures/playback/chord-sounds.musicxml'));
    return layoutOf().parts.map((part) => part.id);
  })();
  same('the parts with chord symbols', layoutOf().parts.map((part) => part.chords), [true, true, false, true]);
  same('by itself, the piano', chordsOf(piano), ['MS Basic', 'MS Basic', false, 'MS Basic\\0\\0', false]);
  same('by itself, the guitar', chordsOf(guitar), ['MS Basic', 'MS Basic', false, 'MS Basic\\0\\24', true]);
  same('a drum kit has none for chords', chordsOf(drums).slice(3), [null, false]);
  const untouched = strFromU8(unzipSync(save('chords-0.mscz'))['audiosettings.json']);
  same('nothing chosen, nothing of ours in the file', untouched.includes(MARK), false);
  // By itself or another: the instrument replaced does not change it
  replace(0, 'organ');
  same('the piano replaced by an organ, by themselves', chordsOf(piano), ['MS Basic', 'MS Basic', false, organ, false]);
  editAction('action://notation/undo');
  // (but the place of the instrument's track, which comes back at the end, as in the desktop's map)
  const sorted = (json) => JSON.parse(json).tracks.map((track) => JSON.stringify(track)).sort();
  same('undone, the file as before', sorted(strFromU8(unzipSync(save('chords-1.mscz'))['audiosettings.json'])), sorted(untouched));
  setChords(piano, 'MS Basic', 0, 11);
  replace(0, 'organ');
  same('another sound, the instrument replaced', chordsOf(piano).slice(0, 3), ['MS Basic\\0\\11', presetName(0, 11), false]);
  editAction('action://notation/undo');
  // The staff's
  same('the staff\'s: taken', setChords(piano, ''), 1);
  same('the staff\'s, the piano', chordsOf(piano), ['MS Basic\\0\\0', presetName(0, 0), true, 'MS Basic\\0\\0', false]);
  replace(0, 'organ');
  same('the staff\'s, the organ', chordsOf(piano), [organ, presetName(0, 19), true, organ, false]);
  same('the staff\'s, the organ, sent', sentTo(piano), input({ ...presetMeta(0, 19), attributes: { [MARK]: '1', ...presetMeta(0, 19).attributes } }));
  const organFile = save('chords-2.mscz').slice();
  same('the staff\'s, saved', savedMeta(organFile, piano), { ...presetMeta(0, 19), attributes: { [MARK]: '1', ...presetMeta(0, 19).attributes } });
  editAction('action://notation/undo');
  same('the staff\'s, undone', chordsOf(piano).slice(0, 3), ['MS Basic\\0\\0', presetName(0, 0), true]);
  editAction('action://notation/redo');
  same('the staff\'s, redone', chordsOf(piano).slice(0, 3), [organ, presetName(0, 19), true]);
  mixerSound(`track:${piano}:organ`, 0, 52);
  same('the staff another sound in the mixer', chordsOf(piano).slice(0, 4), ['MS Basic\\0\\52', presetName(0, 52), true, 'MS Basic\\0\\52']);
  mixerSound(`track:${piano}:organ`, -1, -1);
  same('... and its own again', chordsOf(piano).slice(0, 3), [organ, presetName(0, 19), true]);
  same('the drum kit\'s: taken', setChords(drums, ''), 1);
  same('the drum kit\'s, the desktop\'s sound', chordsOf(drums).slice(0, 4), ['MS Basic', 'MS Basic', true, null]);
  same('the others as they were', chordsOf(guitar).slice(0, 3), ['MS Basic', 'MS Basic', false]);
  same('only chord symbols follow a staff', leve.call('leve_mixer_sound', 'number', ['string', 'string', 'number', 'number', 'string'], [`track:${guitar}:guitar-nylon`, '', -1, -1, '']), 0);
  setChords(piano, 'MS Basic');
  same('by itself again', [chordsOf(piano)[0], savedMeta(save('chords-3.mscz'), piano)], ['MS Basic', automaticOf(untouched, piano)]);
  // Opened again
  openBytes('chords-2.mscz', organFile);
  same('opened again', chordsOf(piano), [organ, presetName(0, 19), true, organ, false]);
  same('opened again: not marked', leve.call('leve_open_mixer_changed', 'number'), 0);
  replace(0, 'flute');
  same('opened again, it still follows', chordsOf(piano).slice(0, 3), ['MS Basic\\0\\73', presetName(0, 73), true]);
  // Without the attribute (another sound chosen in the desktop), it is the preset alone
  const files = unzipSync(organFile);
  const settings = JSON.parse(strFromU8(files['audiosettings.json']));
  delete settings.tracks.find((t) => t.partId === piano && t.instrumentId === 'chord_symbols').in.resourceMeta.attributes[MARK];
  files['audiosettings.json'] = strToU8(JSON.stringify(settings, null, 4));
  openBytes('chords-4.mscz', zipSync(files));
  replace(0, 'flute');
  same('without the attribute', chordsOf(piano).slice(0, 3), [organ, presetName(0, 19), false]);
  for (const line of wrong) fail(`the sound of the chord symbols: ${line}`);
  if (!wrong.length) {
    console.log("the sound of the chord symbols: by themselves a piano or a guitar, the staff's (it follows the instrument replaced, undone and redone, its sound in the mixer, and the file opened again) and another; the file without a choice has nothing new");
  }
}
function automaticOf(json, part) {
  return JSON.parse(json).tracks.find((t) => t.partId === part && t.instrumentId === 'chord_symbols').in.resourceMeta;
}

process.exit(failed ? 1 : 0);
