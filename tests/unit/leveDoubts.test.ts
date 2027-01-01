// The notes to check of a converted score (item L23o of docs/LEVE.md): which ones the converter was least sure of, read
// from what it wrote, and where they are in the score while it is edited. The band and the rings are tested in the
// browser (tests/e2e/leve.spec.ts).
import { describe, expect, it } from 'vitest';
import { LIMITS, locate as locateAll, matchStaves, present, readWritten, type ScoreNote } from '../../leve/src/doubts';
import { NOTES, noteScript, readNotes } from '../../leve/src/doubtNotes';
import { DOUBT_TEXTS } from '../../leve/src/doubtTexts';

const LOW = LIMITS.homr - 1;
const bytes = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;
const note = (step: string, sure?: number, more = '', staff = 1) =>
  `<note>${more}<pitch><step>${step}</step><octave>4</octave></pitch><duration>2</duration><staff>${staff}</staff>${sure === undefined ? '' : `<!-- imgpos: 1, 2 --><!-- sure: ${sure} -->`}</note>`;
const part = (...measures: string[]) => `<part id="P">${measures.map((m, i) => `<measure number="${i + 1}">${i ? '' : '<attributes><divisions>2</divisions></attributes>'}${m}</measure>`).join('')}</part>`;
const at = (measure: number, staff: number, quarter: number, pitch: number, time = measure * 4 + quarter): ScoreNote => ({ measure, staff, at: quarter, time, pitch, voice: 0, grace: false, nth: 0, page: 0, x: 0, y: 0, w: 1, h: 1, space: 1 });
/** Where they are, without what tells two in unison apart (that has its own tests). */
const locate = (...of: Parameters<typeof locateAll>) => locateAll(...of).map(({ measure, staff, at: quarter, pitch }) => ({ measure, staff, at: quarter, pitch }));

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
    const doubts = [{ measure: 1, staff: 0, at: 1, pitch: 60, voice: 0, grace: false, nth: 0, unison: false }];
    const there = at(1, 0, 1, 60);
    expect(present(doubts, [0, 1], [there])).toEqual([there]);
    expect(present(doubts, [0, 1], [at(1, 0, 1, 62)])).toEqual([null]);
    // a measure written before it, and an instrument added above
    expect(present(doubts, [0, null, 1], [at(1, 0, 1, 60), at(2, 0, 1, 60)])).toEqual([at(2, 0, 1, 60)]);
    expect(present(doubts, [0, 1], [at(1, 1, 1, 60)])).toEqual([null]);
    expect(present(doubts, [0, 1], [at(1, 1, 1, 60)], new Map([[0, 1]]))).toEqual([at(1, 1, 1, 60)]);
    // put in another voice, it is still the one
    expect(present(doubts, [0, 1], [{ ...there, voice: 1 }])).toEqual([{ ...there, voice: 1 }]);
  });

  describe('in unison with another (item L81)', () => {
    const voiced = (step: string, voice: number, sure: number, more = '', staff = 1) => note(step, sure, more, staff).replace('<pitch>', `<voice>${voice}</voice><pitch>`);
    const back = (n: number) => `<backup><duration>${n * 2}</duration></backup>`;
    const inVoice = (n: ScoreNote, voice: number): ScoreNote => ({ ...n, voice });

    it('are the ones of their own voice, and leave when that one is corrected, not the other', () => {
      // C D in a voice, C G in the other: the doubtful C is the second voice's
      const xml = part(voiced('C', 1, 990) + voiced('D', 1, 990) + back(2) + voiced('C', 2, LOW) + voiced('G', 2, 990));
      const score = [at(0, 0, 0, 60), inVoice(at(0, 0, 0, 60), 1), at(0, 0, 1, 62), inVoice(at(0, 0, 1, 67), 1)];
      const doubts = locateAll(readWritten(bytes(xml))!, score);
      expect(doubts).toEqual([{ measure: 0, staff: 0, at: 0, pitch: 60, voice: 1, grace: false, nth: 0, unison: true }]);
      expect(present(doubts, [0], score)).toEqual([score[1]]);
      // the other one corrected, then this one, and back
      expect(present(doubts, [0], [at(0, 0, 0, 64), score[1]])).toEqual([score[1]]);
      expect(present(doubts, [0], [score[0], inVoice(at(0, 0, 0, 64), 1)])).toEqual([null]);
    });

    it('are of the voice the import gave them, whatever the file calls it', () => {
      // voice 5 comes first in the file, and is the second of the score
      const xml = part(voiced('C', 5, LOW) + voiced('G', 5, 990) + back(2) + voiced('C', 1, 990) + voiced('D', 1, 990));
      const score = [at(0, 0, 0, 60), inVoice(at(0, 0, 0, 60), 1), at(0, 0, 1, 62), inVoice(at(0, 0, 1, 67), 1)];
      expect(locateAll(readWritten(bytes(xml))!, score).map((d) => d.voice)).toEqual([1]);
    });

    it('are not the grace note before them, nor the other way', () => {
      const score = [{ ...at(0, 0, 0, 60), grace: true }, at(0, 0, 0, 60)];
      const grace = (sure: number) => `<note><grace/><pitch><step>C</step><octave>4</octave></pitch><voice>1</voice><!-- sure: ${sure} --></note>`;
      expect(locateAll(readWritten(bytes(part(grace(990) + voiced('C', 1, LOW))))!, score).map((d) => d.grace)).toEqual([false]);
      const doubts = locateAll(readWritten(bytes(part(grace(LOW) + voiced('C', 1, 990))))!, score);
      expect(present(doubts, [0], score)).toEqual([score[0]]);
      expect(present(doubts, [0], [score[1]])).toEqual([null]);
    });

    it('are the very ones the engine is asked to select: of their staff and voice, the grace note or the one after it, the first or the second of a chord', () => {
      // (the plugins' interface as the scripts see it: a measure with a C in each of these)
      const noteOf = (name: string) => ({ name, pitch: 60, pagePos: { x: 0, y: 0 }, bbox: { x: 0, y: 0, width: 1, height: 1 } });
      const chordOf = (notes: string[], grace: string[] = []) => ({ type: 1, notes: notes.map(noteOf), graceNotes: grace.length ? [{ type: 1, notes: grace.map(noteOf), graceNotes: [] }] : [] });
      const tracks: Record<number, unknown> = { 0: chordOf(['first', 'its like'], ['grace']), 1: chordOf(['second voice']), 4: chordOf(['lower staff']) };
      const start = { ticks: 0 };
      const measure = { tick: start, parent: { parent: { pageNumber: 0 } }, firstSegment: { segmentType: 1, tick: 0, elementAt: (track: number) => tracks[track] } };
      const selected: string[] = [];
      const run = (source: string) => {
        const out: { value?: unknown } = {};
        const curScore = { nstaves: 2, staves: [0, 1].map(() => ({ spatium: () => 1 })), firstMeasure: measure, selection: { select: (n: { name: string }) => selected.push(n.name) } };
        new Function('curScore', 'Segment', 'Element', 'out', source)(curScore, { ChordRest: 1 }, { CHORD: 1 }, out);
        return out.value;
      };
      const notes = readNotes(run(NOTES(null)))!;
      expect(notes.map(({ staff, voice, grace, nth }) => [staff, voice, grace, nth])).toEqual([[0, 0, true, 0], [0, 0, false, 0], [0, 0, false, 1], [0, 1, false, 0], [1, 0, false, 0]]);
      for (const one of notes) run(noteScript(one));
      expect(selected).toEqual(['grace', 'first', 'its like', 'second voice', 'lower staff']);
    });

    it('are of their own staff, also with the staves moved, added and taken', () => {
      // the same C in the two staves of a piano, the lower one's doubtful; the rest tells the staves apart
      const xml = part(voiced('C', 1, 990) + voiced('D', 1, 990) + back(2) + voiced('C', 2, LOW, '', 2) + voiced('G', 2, 990, '', 2));
      const score = [at(0, 0, 0, 60), at(0, 1, 0, 60), at(0, 0, 1, 62), at(0, 1, 1, 67)];
      const doubts = locateAll(readWritten(bytes(xml))!, score);
      expect(doubts).toMatchObject([{ staff: 1, unison: false }]);
      expect(present(doubts, [0], score)).toEqual([score[1]]);
      expect(present(doubts, [0], [score[0], at(0, 1, 0, 64)])).toEqual([null]);
      const moved = (to: number[]) => score.flatMap((n) => (to[n.staff] < 0 ? [] : [{ ...n, staff: to[n.staff] }]));
      for (const [to, staff] of [[[1, 0], 0], [[1, 2], 2], [[-1, 0], 0]] as const) {
        const now = moved([...to]);
        expect(present(doubts, [0], now, matchStaves(score, now, [0]))[0]?.staff, String(to)).toBe(staff);
      }
      const without = moved([0, -1]);
      expect(present(doubts, [0], without, matchStaves(score, without, [0]))).toEqual([null]);
    });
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
