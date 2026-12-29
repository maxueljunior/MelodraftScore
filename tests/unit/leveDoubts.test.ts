// The notes to check of a converted score (item L23o of docs/LEVE.md): which ones the converter was least sure of, read
// from what it wrote, and where they are in the score while it is edited. The band and the rings are tested in the
// browser (tests/e2e/leve.spec.ts).
import { describe, expect, it } from 'vitest';
import { LIMITS, locate, present, readWritten, type ScoreNote } from '../../leve/src/doubts';
import { DOUBT_TEXTS } from '../../leve/src/doubtTexts';

const LOW = LIMITS.homr - 1;
const bytes = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;
const note = (step: string, sure?: number, more = '', staff = 1) =>
  `<note>${more}<pitch><step>${step}</step><octave>4</octave></pitch><duration>2</duration><staff>${staff}</staff>${sure === undefined ? '' : `<!-- imgpos: 1, 2 --><!-- sure: ${sure} -->`}</note>`;
const part = (...measures: string[]) => `<part id="P">${measures.map((m, i) => `<measure number="${i + 1}">${i ? '' : '<attributes><divisions>2</divisions></attributes>'}${m}</measure>`).join('')}</part>`;
const at = (measure: number, staff: number, quarter: number, pitch: number, time = measure * 4 + quarter): ScoreNote => ({ measure, staff, at: quarter, time, pitch, page: 0, x: 0, y: 0, w: 1, h: 1, space: 1 });

describe('the notes to check of a MusicXML', () => {
  it('are the ones under the limit, by their place', () => {
    const xml = part(note('C', LOW) + note('E', LOW, '<chord/>') + note('D', LIMITS.homr), note('C') + '<backup><duration>2</duration></backup>' + note('C', LOW, '', 2)) + part(note('G', LOW));
    const written = readWritten(bytes(xml))!;
    const score = [at(0, 0, 0, 60), at(0, 0, 0, 64), at(0, 0, 1, 62), at(1, 0, 0, 60), at(1, 1, 0, 60), at(0, 1, 0, 67)];
    expect(locate(written, score)).toEqual([
      { measure: 0, staff: 0, at: 0, pitch: 64 },
      { measure: 0, staff: 0, at: 0, pitch: 60 },
      { measure: 0, staff: 1, at: 0, pitch: 67 },
      { measure: 1, staff: 1, at: 0, pitch: 60 },
    ]);
  });

  it('are in their measure after a rest of many measures (item L44b)', () => {
    const rest = '<note><rest measure="yes"/><duration>8</duration></note>';
    const xml = part(note('C'), `<attributes><measure-style><multiple-rest>2</multiple-rest></measure-style></attributes>${rest}`, rest, note('D', LOW));
    expect(locate(readWritten(bytes(xml))!, [at(0, 0, 0, 60), at(3, 0, 0, 62)])).toEqual([{ measure: 3, staff: 0, at: 0, pitch: 62 }]);
  });

  it('are none without a confidence, or when it was sure of all', () => {
    expect(readWritten(bytes(part(note('C') + note('D'))))).toBeNull();
    expect(readWritten(bytes(part(note('C', LIMITS.homr))))).toBeNull();
  });

  // Item L23o3
  it('are fewer in a page that is hard to read, but not in one read badly', () => {
    const page = (n: number, ...sures: number[]) => `<!-- imgpage: ${n} 0 0 0 0 -->${sures.map((s) => note('C', s)).join('')}`;
    const doubtful = (...measures: string[]) => readWritten(bytes(part(...measures)))?.map((n) => n.doubtful);
    const count = (...measures: string[]) => doubtful(...measures)?.filter(Boolean).length;
    const sure = (n: number) => Array<number>(n).fill(999);
    const low = [700, 700, 700, 400, 700, 700];
    // six notes in sixty; six in thirty, of which one under the lower limit; that page after another; five in ten
    expect(count(page(0, ...low, ...sure(54)))).toBe(6);
    expect(doubtful(page(0, ...low, ...sure(24)))?.flatMap((d, i) => (d ? [i] : []))).toEqual([3]);
    expect(count(page(0, ...low, ...sure(54)), page(1, ...low, ...sure(24)))).toBe(7);
    expect(count(page(0, 700, 700, 700, 700, 400, ...sure(5)))).toBe(5);
    // none left to mark
    expect(doubtful(page(0, ...low.map(() => 700), ...sure(24)))).toBeUndefined();
    // read badly: all of them
    expect(count(page(0, ...low, 999))).toBe(6);
  });

  it('do not take the place of a sure neighbour of the same pitch', () => {
    const written = readWritten(bytes(part(note('C', 1000) + note('C', LOW))))!;
    // (the import moved the second one)
    expect(locate(written, [at(0, 0, 0, 60), at(0, 0, 0.5, 60)])).toEqual([{ measure: 0, staff: 0, at: 0.5, pitch: 60 }]);
  });

  it('leave when corrected, come back with an undo, and follow their measure', () => {
    const doubts = [{ measure: 1, staff: 0, at: 1, pitch: 60 }];
    const there = at(1, 0, 1, 60);
    expect(present(doubts, [0, 1], [there], false)).toEqual([there]);
    expect(present(doubts, [0, 1], [at(1, 0, 1, 62)], false)).toEqual([null]);
    // a measure written before it, and an instrument added above
    expect(present(doubts, [0, null, 1], [at(1, 0, 1, 60), at(2, 0, 1, 60)], false)).toEqual([at(2, 0, 1, 60)]);
    expect(present(doubts, [0, 1], [at(1, 1, 1, 60)], false)).toEqual([null]);
    expect(present(doubts, [0, 1], [at(1, 1, 1, 60)], true)).toEqual([at(1, 1, 1, 60)]);
  });
});

describe('the notes to check of a MIDI', () => {
  /** A track of [ticks since the one before, pitch, confidence] with the event of confidence.py before each note. */
  const midi = (letter: string, notes: [number, number, number][]): ArrayBuffer => {
    const track = [0, 0xff, 0x51, 3, 7, 0xa1, 0x20];
    for (const [wait, pitch, sure] of notes) {
      track.push(0x80 | (wait >> 7), wait & 127, 0xff, 0x7f, 7, 0x4d, 0x44, 0x63, 0x66, letter.charCodeAt(0), sure >> 7, sure & 127);
      track.push(0, 0x90, pitch, 80, 60, pitch, 0);
    }
    track.push(0, 0xff, 0x2f, 0);
    const head = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 240, 0x4d, 0x54, 0x72, 0x6b, 0, 0, track.length >> 8, track.length & 255];
    return new Uint8Array([...head, ...track]).buffer;
  };
  const SURE = 1000;

  it('are found by the order of each pitch, whatever time the import gave them', () => {
    const written = readWritten(midi('t', [[0, 60, SURE], [180, 62, 0], [180, 60, 0], [180, 60, SURE]]))!;
    // the import doubled the time, and left out one of the three C
    const score = [at(0, 0, 0, 60), at(0, 0, 2, 62), at(1, 0, 2, 60, 6)];
    expect(locate(written, score).filter((d) => d.pitch === 62)).toEqual([{ measure: 0, staff: 0, at: 2, pitch: 62 }]);
    const all = [at(0, 0, 0, 60), at(0, 0, 2, 62), at(1, 0, 0, 60), at(1, 0, 2, 60)];
    expect(locate(written, all)).toEqual([
      { measure: 0, staff: 0, at: 2, pitch: 62 },
      { measure: 1, staff: 0, at: 0, pitch: 60 },
    ]);
  });

  it('are none for a converter the app has no limit for', () => {
    expect(readWritten(midi('m', [[0, 60, 0]]))).toBeNull();
  });
});

it('have texts in every language, with the same places to fill in', () => {
  for (const texts of Object.values(DOUBT_TEXTS)) {
    for (const [key, text] of Object.entries(texts)) {
      expect(text.match(/%\d/g)?.sort() ?? []).toEqual((DOUBT_TEXTS.en[key as keyof typeof texts].match(/%\d/g) ?? []).sort());
    }
  }
});
