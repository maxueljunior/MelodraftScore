// The light version's reading of a score file's format version (leve/src/scoreVersion.ts, item L6k of docs/LEVE.md):
// File > Save writes into the .mscz opened only for a score of MuseScore 4, as the desktop app does.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { displayNameOf, looksUpInstrumentsByName, mscVersionOf } from '../../leve/src/scoreVersion';

const withVersion = (file: string, version: string, level: 0 | 6 = 6) => {
  const entries = unzipSync(readFileSync(file));
  const main = Object.keys(entries).find((name) => !name.includes('/') && name.endsWith('.mscx'))!;
  entries[main] = strToU8(strFromU8(entries[main]).replace('<museScore version="4.70">', `<museScore version="${version}">`));
  return zipSync(entries, { level });
};

describe('mscVersionOf', () => {
  it('reads the version of a .mscz the desktop app saved, from its .mscx', async () => {
    expect(await mscVersionOf(readFileSync('tests/fixtures/canvas/triumph.mscz'), 'triumph.mscz')).toBe(470);
  });

  it('reads an older version, compressed or stored, as MuseScore does (major × 100 + minor)', async () => {
    expect(await mscVersionOf(withVersion('tests/fixtures/playback/repeats.mscz', '3.02'), 'old.mscz')).toBe(302);
    expect(await mscVersionOf(withVersion('tests/fixtures/playback/repeats.mscz', '2.06', 0), 'old.MSCZ')).toBe(206);
  });

  it('reads an .mscx itself, and gives 0 for what is not a score', async () => {
    expect(await mscVersionOf(readFileSync('tests/fixtures/folders/parts/parts.mscx'), 'parts.mscx')).toBe(470);
    expect(await mscVersionOf(new TextEncoder().encode('not a score'), 'x.mscz')).toBe(0);
    expect(await mscVersionOf(zipSync({ 'Excerpts/a/a.mscx': strToU8('<museScore version="4.70">') }), 'x.mscz')).toBe(0);
  });
});

describe('looksUpInstrumentsByName', () => {
  // Item L5l14: an instrument without a MusicXML id gets the one of the template with its names, in the app's language
  it('says yes for a file of MuseScore 1, zipped or not', async () => {
    expect(await looksUpInstrumentsByName(readFileSync('tests/fixtures/import-names/ms1-flute.mscz'), 'ms1-flute.mscz')).toBe(true);
    expect(await looksUpInstrumentsByName(readFileSync('tests/fixtures/import-names/ms1-guitar.mscx'), 'ms1-guitar.mscx')).toBe(true);
  });

  it('says no for files of MuseScore 3 and 4, whose instruments have their ids, and for what is not a score', async () => {
    expect(await looksUpInstrumentsByName(readFileSync('tests/fixtures/canvas/reunion.mscz'), 'reunion.mscz')).toBe(false);
    expect(await looksUpInstrumentsByName(readFileSync('tests/fixtures/canvas/triumph.mscz'), 'triumph.mscz')).toBe(false);
    expect(await looksUpInstrumentsByName(withVersion('tests/fixtures/playback/repeats.mscz', '3.02'), 'old.mscz')).toBe(false);
    expect(await looksUpInstrumentsByName(new TextEncoder().encode('not a score'), 'x.mscz')).toBe(false);
  });
});

describe('displayNameOf', () => {
  // NotationProject::displayName, the SVG's title and the PDF's without a work title (item L6l4)
  it('drops the suffix of a .mscz of MuseScore 4, and keeps any other', async () => {
    const triumph = readFileSync('tests/fixtures/canvas/triumph.mscz');
    expect(await displayNameOf('triumph.mscz', triumph, 'triumph.mscz')).toBe('triumph');
    const parts = readFileSync('tests/fixtures/folders/parts/parts.mscx');
    expect(await displayNameOf('parts.mscx', parts, 'parts.mscx')).toBe('parts.mscx');
  });

  it('keeps it while the score is taken as imported: another format, or saved before MuseScore 4', async () => {
    expect(await displayNameOf('reunion.mscz', readFileSync('tests/fixtures/canvas/reunion.mscz'), 'reunion.mscz')).toBe('reunion.mscz');
    expect(await displayNameOf('song.musicxml', new TextEncoder().encode('<score-partwise/>'), 'song.musicxml')).toBe('song.musicxml');
    // saved here since: the file now is a .mscz of 4.70
    const saved = readFileSync('tests/fixtures/canvas/triumph.mscz');
    expect(await displayNameOf('song.mscz', saved, 'song.mscz')).toBe('song');
  });
});
