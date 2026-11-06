// Writes copies of tests/fixtures/playback/mixer.mscz with mixer settings in audiosettings.json, in
// the form both apps save them (default MS Basic sound, reverb on aux 1). Both apps then play each
// copy: the real app with `MuseScore4.exe -o x.wav`, the web version live. If both apply a setting
// the same way, the recordings match, and the crossed comparisons show the setting is heard.
// Usage: node tools/engine-probe/mixer-variants.mjs <outDir>
import { strToU8, unzipSync, zipSync } from 'fflate';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const outDir = process.argv[2];
mkdirSync(outDir, { recursive: true });
const source = fileURLToPath(new URL('../../tests/fixtures/playback/mixer.mscz', import.meta.url));

const msBasic = { attributes: { playbackSetupData: 'last.last.last', soundFontName: 'MS Basic' }, hasNativeEditorSupport: false, id: 'MS Basic', type: 'fluid_soundfont', vendor: 'Fluid' };
const reverbSends = [{ active: true, signalAmount: 0.30000001192092896 }, { active: true, signalAmount: 0.30000001192092896 }];
const track = (partId, instrumentId, out = {}, soloMuteState) => ({
  in: { resourceMeta: msBasic, unitConfiguration: {} },
  instrumentId,
  out: { ...(instrumentId === 'metronome' ? {} : { auxSends: reverbSends }), balance: 0, fxChain: {}, volumeDb: 0, ...out },
  partId,
  ...(soloMuteState ? { soloMuteState } : {}),
});
const settings = (tracks) => ({
  activeSoundProfile: 'MuseScore Basic',
  aux: [
    { out: { balance: 0, fxChain: { 0: { active: true, chainOrder: 0, resourceMeta: { attributes: {}, hasNativeEditorSupport: true, id: 'Muse Reverb', type: 'muse_plugin', vendor: 'Muse' }, unitConfiguration: {} } }, volumeDb: 0 } },
    { out: { balance: 0, fxChain: {}, volumeDb: 0 } },
  ],
  master: { balance: 0, fxChain: {}, volumeDb: 0 },
  tracks,
});

const variants = {
  // Flute 12 dB down: the cello's C should take over the pitch classes.
  'flute-quiet': [track('1', 'flute', { volumeDb: -12 }), track('2', 'violoncello')],
  // Cello hard left, flute hard right.
  'panned': [track('1', 'flute', { balance: 1 }), track('2', 'violoncello', { balance: -1 })],
  // Flute muted: only the cello's C.
  'flute-muted': [track('1', 'flute', {}, { mute: true, solo: false }), track('2', 'violoncello', {}, { mute: false, solo: false })],
  // Cello soloed: the same as muting the flute, by another path.
  'cello-solo': [track('1', 'flute', {}, { mute: false, solo: false }), track('2', 'violoncello', {}, { mute: false, solo: true })],
  // Master 10 dB down.
  'master-quiet': null,
};

for (const [name, tracks] of Object.entries(variants)) {
  const files = unzipSync(readFileSync(source));
  const value = settings(tracks ?? [track('1', 'flute'), track('2', 'violoncello')]);
  if (name === 'master-quiet') value.master.volumeDb = -10;
  files['audiosettings.json'] = strToU8(`${JSON.stringify(value, null, 4)}\n`);
  writeFileSync(join(outDir, `${name}.mscz`), zipSync(files));
  console.log(join(outDir, `${name}.mscz`));
}
