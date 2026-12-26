// Item L45 of docs/LEVE.md: a score exported to MusicXML and opened again keeps its instruments. Every instrument of
// the list, alone in a score, percussion with every note of its drumset (tools/leve/check-instruments.mjs), on the
// engine the page uses.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { differences, engineDir, engineIn, scoreOf, stateOf, type Engine } from '../../tools/leve/check-instruments.mjs';


/** What MuseScore's MusicXML does not tell: the same names, sound and transposition, another number of courses of
 *  strings or another range. They open as the first of theirs, which sounds the same but for the Baroque lute. */
const NOT_TOLD = [
  'eb-alto-ophicleide', 'bb-bass-ophicleide', 'bouzouki-4-course', 'baroque-lute-13-course',
  ...[6, 7, 8, 9, 10].map((courses) => `ren.-tenor-lute-${courses}-course`),
];

const BATTERY = ['marching-snare', 'marching-tenor-drums', 'marching-bass-drums', 'marching-cymbals'];

const reopened = (engine: Engine, xml: string) => {
  expect(engine.openContent('again.musicxml', xml)).toBe(true);
};

// A computer without the engine built has none of these (the publishing always has it)
describe.skipIf(!existsSync(join(engineDir, 'leve_engine.wasm')))('a MusicXML file opened again', () => {
  const engines = new Map<string, Engine>();
  beforeAll(async () => {
    for (const language of ['en', 'pt']) engines.set(language, await engineIn(language));
  }, 60_000);

  it.each(['en', 'pt'])('has every instrument it had (%s)', { timeout: 300_000 }, (language) => {
    const engine = engines.get(language)!;
    const ids: string[] = engine.json('leve_instruments').templates.map((templ: { id: string }) => templ.id);
    expect(ids.length).toBeGreaterThan(600);
    const changed: Record<string, unknown> = {};
    for (const id of ids) {
      scoreOf(engine, [id]);
      const before = stateOf(engine);
      reopened(engine, engine.musicXml()!);
      // The name of a staff type is not the instrument's, and what it draws is
      const { staves: _, ...wrong } = differences(before, stateOf(engine));
      if (Object.keys(wrong).length) changed[id] = wrong;
    }
    expect(Object.keys(changed).sort()).toEqual([...NOT_TOLD].sort());
  });

  it('has the four of a marching battery, also written in Portuguese and read in English', () => {
    const [pt, en] = [engines.get('pt')!, engines.get('en')!];
    scoreOf(pt, BATTERY);
    const xml = pt.musicXml()!;
    for (const engine of [pt, en]) {
      reopened(engine, xml);
      expect(engine.json('leve_instruments').parts.map((part: { instrument: string }) => part.instrument)).toEqual(BATTERY);
      const sounds = engine.json('leve_play_dump').tracks.map((track: { setup: string }) => track.setup);
      expect(sounds).toEqual(expect.arrayContaining(['percussions.drum.marching:snare', 'percussions.cymbal.marching:crash:metal']));
    }
  });

  it('reads the same drums from another program as before: by the name of the first one', () => {
    const engine = engines.get('en')!;
    scoreOf(engine, ['marching-snare']);
    reopened(engine, engine.musicXml()!.replace(/<software>[^<]*<\/software>/, '<software>Another program</software>'));
    expect(engine.json('leve_instruments').parts[0].instrument).toBe('ophicleide');
  });

  it('knows a drumset with some drums changed, and leaves one of its own to its names', () => {
    const engine = engines.get('en')!;
    scoreOf(engine, ['drumset']);
    const xml = engine.musicXml()!;
    reopened(engine, xml.replace('<instrument-name>Hi-Hat Pedal', '<instrument-name>My pedal').replace('<instrument-name>Closed Hi-Hat', '<instrument-name>My hat'));
    expect(engine.json('leve_instruments').parts[0].instrument).toBe('drumset');
    const drums = stateOf(engine).drums;
    expect(Object.values(drums).map((drum) => drum.name)).toEqual(expect.arrayContaining(['My hat', 'Crash Cymbal 1']));
  });
});
