// The presets of the app's sound font (MS Basic), for the engine (item L55 of docs/LEVE.md): their banks, programs and
// names, as sound-parts.mjs reads them, written in tools/leve/engine/levesoundfontpresets.h. The engine needs them to give
// a part's chord symbols the sound of its staff by the sound font's own name, as the mixer's menu saves a sound.
//   node tools/leve/sound-presets.mjs [--check]     (after another version of the font; check-playback.mjs also checks)
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SOUND_FONT, soundDir } from './manifest.mjs';
import { soundFontParts } from './sound-parts.mjs';

export const PRESETS_HEADER = fileURLToPath(new URL('./engine/levesoundfontpresets.h', import.meta.url));

/** The header as it should be. */
export function presetsHeader() {
  const { presets } = soundFontParts(SOUND_FONT, join(soundDir, 'MS Basic'));
  const rows = presets
    .map(([bank, program, , name]) => [bank, program, name])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .map(([bank, program, name]) => `    { ${bank}, ${program}, ${JSON.stringify(name)} },`);
  return `// SPDX-License-Identifier: GPL-3.0-only
// Written by tools/leve/sound-presets.mjs from MS Basic.sf3 (item L55 of docs/LEVE.md): do not edit.
#pragma once

namespace leve {
struct SoundFontPreset {
    int bank;
    int program;
    const char* name;
};

//! By bank, then by program
inline constexpr SoundFontPreset SOUND_FONT_PRESETS[] = {
${rows.join('\n')}
};
}
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const header = presetsHeader();
  if (process.argv.includes('--check')) {
    if (readFileSync(PRESETS_HEADER, 'utf8').replaceAll('\r\n', '\n') !== header) {
      console.error('levesoundfontpresets.h is out of date: node tools/leve/sound-presets.mjs');
      process.exit(1);
    }
    console.log('levesoundfontpresets.h is up to date');
  } else {
    writeFileSync(PRESETS_HEADER, header);
    console.log(`${PRESETS_HEADER}: ${header.split('\n').length} lines`);
  }
}
