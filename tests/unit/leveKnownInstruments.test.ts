// Item L45b of docs/LEVE-REGISTRO.md: a score exported to MIDI, MEI or MNX and opened again as the page opens it
// (leve/src/knownInstruments.ts) keeps its instruments. Scores of our own, one instrument each, with a note or, in
// percussion, every note of its drumset (tools/leve/check-instruments.mjs), on the engine the page uses.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { wholeParts, writtenByMuseScore } from '../../leve/src/knownInstruments';
import { differences, engineDir, engineIn, scoreOf, stateOf, type Engine } from '../../tools/leve/check-instruments.mjs';

const FORMATS = ['mid', 'mei', 'mnx'] as const;
/** Three drumsets have the same name and program; only MNX says which drums each has */
const NOT_TOLD = ['drum-kit-4', 'drum-kit-5'];
const BATTERY = ['marching-snare', 'marching-tenor-drums', 'marching-bass-drums', 'marching-cymbals'];
const bytesOf = (text: string) => new TextEncoder().encode(text);
const textOf = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

describe.skipIf(!existsSync(join(engineDir, 'leve_engine.wasm')))('a file of another format opened again', () => {
  const engines = new Map<string, Engine>();
  beforeAll(async () => {
    for (const language of ['en', 'pt']) engines.set(language, await engineIn(language));
  }, 60_000);
  const ids = (engine: Engine): string[] => engine.json('leve_instruments').parts.map((part: { instrument: string }) => part.instrument);

  // Percussion, the user's report; and one of each family of the pitched ones
  it.each(FORMATS)('has the instrument it had (%s)', { timeout: 300_000 }, (format) => {
    const engine = engines.get('pt')!;
    const templates: { id: string; group: string }[] = engine.json('leve_instruments').templates;
    const drums = templates.filter(({ group }) => /percussion/.test(group) && group !== 'pitched-percussion').map(({ id }) => id);
    expect(drums.length).toBeGreaterThan(80);
    const wrong: Record<string, unknown> = {};
    for (const id of [...drums, 'flute', 'oboe', 'bb-clarinet', 'a-clarinet', 'alto-saxophone', 'horn', 'bb-trumpet', 'trombone', 'violin', 'viola-da-gamba', 'soprano', 'organ', 'marimba', 'tubular-bells']) {
      scoreOf(engine, [id], true);
      const before = stateOf(engine);
      expect(engine.openAsPage(`again.${format}`, engine.exported(format))).toBe(true);
      const { id: other, sound, "channels' bank": bank, "channels' program": program, drums: kit } = differences(before, stateOf(engine));
      if (other ?? sound ?? bank ?? program ?? kit) wrong[id] = { other, sound, bank, program, kit };
    }
    expect(Object.keys(wrong).sort()).toEqual(format === 'mnx' ? [] : NOT_TOLD);
  });

  it.each(FORMATS)('has the four of a marching battery (%s), each with its name, and nothing to undo', (format) => {
    const engine = engines.get('pt')!;
    scoreOf(engine, BATTERY);
    engine.openAsPage(`again.${format}`, engine.exported(format));
    expect(ids(engine)).toEqual(BATTERY);
    const name = (part: { name: string }) => part.name;
    expect(engine.json('leve_instruments').parts.map(name)).toEqual(['Caixa', 'Surdo', 'Bumbo', 'Pratos'].map((it) => (format === 'mid' ? `${it}, ${it}` : it)));
    expect(engine.json('leve_parts').undo).toBeNull();
  });

  it.each(FORMATS)('knows one of several by its name and number (%s)', (format) => {
    const engine = engines.get('en')!;
    scoreOf(engine, ['viola-da-gamba', 'viola-da-gamba'], true);
    engine.openAsPage(`again.${format}`, engine.exported(format));
    expect(ids(engine)).toEqual(['viola-da-gamba', 'viola-da-gamba']);
  });

  it('leaves a part whose name the person changed to the importer, and so the file of another program', () => {
    const engine = engines.get('en')!;
    scoreOf(engine, ['oboe'], true);
    const mei = textOf(engine.exported('mei'));
    engine.openAsPage('again.mei', mei.replace('<label>Oboe', '<label>Anna'));
    expect(engine.knownAgain).toBe(false);
    engine.openAsPage('again.mei', mei.replace(/xml:id="m1s1"/, 'xml:id="staff-1"'));
    expect(engine.knownAgain).toBe(false);
    scoreOf(engine, ['oboe'], true);
    const own = JSON.parse(textOf(engine.exported('mnx')));
    own.parts[0].name = 'Anna';
    engine.openAsPage('again.mnx', JSON.stringify(own));
    expect(engine.knownAgain).toBe(false);
  });

  it('keeps the drums the person changed, and the lines of the staff (MNX)', () => {
    const engine = engines.get('en')!;
    scoreOf(engine, ['drumset']);
    const drum = (state: ReturnType<typeof stateOf>, pitch: number) => state.drums[pitch];
    const before = stateOf(engine);
    const file = JSON.parse(textOf(engine.exported('mnx')));
    file.parts[0].kit['drum-midi-44'].name = 'My pedal';
    file.parts[0].kit['drum-midi-38'].staffPosition += 1;
    engine.openAsPage('again.mnx', JSON.stringify(file));
    const after = stateOf(engine);
    expect(after.id).toBe('drumset');
    expect(drum(after, 44).name).toBe('My pedal');
    expect(Number(drum(after, 38).line)).toBe(Number(drum(before, 38).line) - 1);
    expect(drum(after, 36).line).toBe(drum(before, 36).line);
  });

  it("has an organ's pedal in the organ (MEI)", () => {
    const engine = engines.get('en')!;
    scoreOf(engine, ['organ', 'flute'], true);
    engine.openAsPage('again.mei', engine.exported('mei'));
    expect(ids(engine)).toEqual(['organ', 'flute']);
    expect(stateOf(engine).staves).toHaveLength(3);
  });
});

describe('the files MuseScore wrote', () => {
  const fixture = (name: string) => new Uint8Array(readFileSync(join('tests/fixtures', name)));
  it('are told from those of other programs', () => {
    expect(writtenByMuseScore('midi', fixture('open-formats/human_tempo.mid'))).toBe(false);
    expect(writtenByMuseScore('mnx', fixture('open-formats/bcl.mnx'))).toBe(false);
    expect(writtenByMuseScore('mei', fixture('open-formats/score-03.mei'))).toBe(true);
    expect(writtenByMuseScore('mei', bytesOf('<mei><music/></mei>'))).toBe(false);
    expect(writtenByMuseScore('mnx', bytesOf('not JSON'))).toBe(false);
    expect(writtenByMuseScore('midi', new Uint8Array(3))).toBe(false);
  });

  it('are read as they are when every staff has its part', () => {
    const score = fixture('open-formats/score-03.mei');
    expect(wholeParts('mei', score)).toBe(score);
    const midi = fixture('open-formats/human_tempo.mid');
    expect(wholeParts('mid', midi)).toBe(midi);
  });
});
