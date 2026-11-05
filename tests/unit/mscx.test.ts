// @vitest-environment jsdom
import { existsSync, readFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { mscxToMusicXml } from '../../src/score/mscx';

/**
 * Compares the converter with the MusicXML the real app exports for the same
 * .mscz. The exports were made by MuseScore Studio 4.7.6, so they are the reference.
 */
function readMscz(path: string): string {
  const files = unzipSync(readFileSync(path));
  const name = Object.keys(files).find((file) => file.endsWith('.mscx') && !file.includes('/'))!;
  return strFromU8(files[name]);
}

const text = (parent: Element, tag: string): string => parent.getElementsByTagName(tag)[0]?.textContent?.trim() ?? '';
const has = (parent: Element, tag: string): boolean => parent.getElementsByTagName(tag).length > 0;

function describeNote(note: Element): string {
  const pitch = has(note, 'rest')
    ? 'rest'
    : has(note, 'unpitched')
    ? `drum ${text(note, 'display-step')}/${text(note, 'display-octave')}`
    : `${text(note, 'step')}${Number(text(note, 'alter')) || 0}/${text(note, 'octave')}`;
  const ties = Array.from(note.getElementsByTagName('tie')).map((tie) => tie.getAttribute('type')).sort().join('+');
  return [
    has(note, 'chord') ? 'chord' : '',
    has(note, 'grace') ? 'grace' : '',
    pitch,
    has(note, 'rest') && note.getElementsByTagName('rest')[0].getAttribute('measure') === 'yes' ? 'full-bar' : text(note, 'type'),
    `dots=${note.getElementsByTagName('dot').length}`,
    `v${text(note, 'voice') || 1}`,
    `s${text(note, 'staff') || 1}`,
    `acc=${text(note, 'accidental')}`,
    `tie=${ties}`,
    `tuplet=${text(note, 'actual-notes')}`,
    `lyric=${text(note, 'text')}`,
  ].join(' ');
}

interface Bar {
  number: string;
  implicit: boolean;
  notes: string[];
  rehearsals: string[];
  keys: string[];
  times: string[];
  clefs: string[];
  repeats: string[];
  staffLines: string[];
}

function readBars(xml: string): { parts: string[]; bars: Bar[][] } {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  expect(doc.getElementsByTagName('parsererror')).toHaveLength(0);
  const parts = Array.from(doc.getElementsByTagName('part-name')).map((name) => name.textContent?.trim() ?? '');
  const bars = Array.from(doc.getElementsByTagName('part')).map((part) =>
    Array.from(part.getElementsByTagName('measure')).map((measure) => ({
      number: measure.getAttribute('number') ?? '',
      implicit: measure.getAttribute('implicit') === 'yes',
      notes: Array.from(measure.getElementsByTagName('note')).map(describeNote),
      rehearsals: Array.from(measure.getElementsByTagName('rehearsal')).map((mark) => mark.textContent?.trim() ?? ''),
      keys: Array.from(measure.getElementsByTagName('fifths')).map((fifths) => fifths.textContent?.trim() ?? ''),
      times: Array.from(measure.getElementsByTagName('time')).map((time) => `${text(time, 'beats')}/${text(time, 'beat-type')}`),
      clefs: Array.from(measure.getElementsByTagName('clef')).map((clef) => `${text(clef, 'sign')}${text(clef, 'line')}`),
      repeats: Array.from(measure.getElementsByTagName('repeat')).map((repeat) => repeat.getAttribute('direction') ?? ''),
      staffLines: Array.from(measure.getElementsByTagName('staff-lines')).map((lines) => lines.textContent?.trim() ?? ''),
    })),
  );
  return { parts, bars };
}

function compareWithExport(msczPath: string, exportPath: string): { warnings: string[] } {
  const converted = mscxToMusicXml(readMscz(msczPath));
  const actual = readBars(converted.musicxml);
  const expected = readBars(readFileSync(exportPath, 'utf8'));

  // The real export writes flats as 'b' and double-escapes '&' in part names.
  const normalizeName = (name: string): string => name.replace(/♭/g, 'b').replace(/&amp;/g, '&');
  expect(actual.parts.map(normalizeName)).toEqual(expected.parts.map(normalizeName));
  expect(actual.bars.map((part) => part.length)).toEqual(expected.bars.map((part) => part.length));

  // Equal notation written differently, and nothing else, is tolerated:
  // - a missing key is C major, which the export spells out as fifths 0;
  // - the converter writes key and time once per staff, the export once per part;
  // - the native format stores a clef change at the end of the previous bar, where
  //   the export moves it to the next bar, so clefs are compared in sequence.
  const normalize = (bar: Bar, m: number): Omit<Bar, 'clefs'> => {
    const { clefs: _clefs, ...rest } = bar;
    const keys = [...new Set(bar.keys)];
    return {
      ...rest,
      keys: m === 0 && keys.length === 1 && keys[0] === '0' ? [] : keys,
      times: [...new Set(bar.times)],
    };
  };

  const differences: string[] = [];
  actual.bars.forEach((part, p) => {
    const clefSequence = (bars: Bar[]): string => JSON.stringify(bars.flatMap((bar) => bar.clefs).filter((clef, i, all) => clef !== all[i - 1]));
    if (clefSequence(part) !== clefSequence(expected.bars[p])) {
      differences.push(`part ${p + 1} clefs:\n  mine   ${clefSequence(part)}\n  theirs ${clefSequence(expected.bars[p])}`);
    }
    part.forEach((bar, m) => {
      const mineBar = normalize(bar, m);
      const theirBar = normalize(expected.bars[p][m], m);
      for (const field of Object.keys(mineBar) as (keyof typeof mineBar)[]) {
        const mine = JSON.stringify(mineBar[field]);
        const theirs = JSON.stringify(theirBar[field]);
        if (mine !== theirs) differences.push(`part ${p + 1} bar ${m + 1} ${field}:\n  mine   ${mine}\n  theirs ${theirs}`);
      }
    });
  });
  expect(differences.slice(0, 40).join('\n'), `${differences.length} differences`).toBe('');
  return { warnings: converted.warnings };
}

describe('.mscx conversion against the real app export', () => {
  it('search fixture', () => {
    compareWithExport('tests/fixtures/search-fixture.mscz', 'tests/fixtures/search-fixture.roundtrip.musicxml');
  });

  it('tuplets, ties, voices, transposition, key and time changes', () => {
    compareWithExport('tests/fixtures/rich-fixture.mscz', 'tests/fixtures/rich-fixture.export.musicxml');
  });

  const bigMscz = 'C:/Program Files/MuseScore 4/autobotscripts/data/Big_Score.mscz';
  const bigExport = process.env.BIG_SCORE_EXPORT ?? '';
  it.runIf(existsSync(bigMscz) && existsSync(bigExport))('large real score', () => {
    compareWithExport(bigMscz, bigExport);
  }, 120_000);
});

describe('.mscx input errors', () => {
  it('rejects damaged and non-score XML', () => {
    expect(() => mscxToMusicXml('<museScore><Score>')).toThrow('damaged');
    expect(() => mscxToMusicXml('<museScore></museScore>')).toThrow('does not contain a score');
  });
});
