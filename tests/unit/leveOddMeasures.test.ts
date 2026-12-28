// The measures to check of a converted score (item L42b of docs/LEVE.md): which measures are told, which are left out as
// short on purpose, and where twice as long notes would fill them. The band is tested in the browser
// (tests/e2e/leveConvert.spec.ts), and the engine's side by tools/leve/check-double-measures.mjs.
import { describe, expect, it } from 'vitest';
import { doubleArgs, oddMeasures, readTimes, restToCheck, stillOdd, timeText, unreadRests, type MeasureTime } from '../../leve/src/oddMeasures';
import { MEASURE_TEXTS } from '../../leve/src/measureTexts';

const Q = 480;
/** A 4/4 measure, by how many quarters each staff's music lasts (null for none) */
const m = (staves: number | (number | null)[], more: Partial<MeasureTime> = {}): MeasureTime => {
  const lasts = [staves].flat().map((q) => (q === null ? null : q * Q));
  return { asked: 4 * Q, has: 4 * Q, beat: 4, startsRepeat: false, endsRepeat: false, irregular: false, closes: false, staves: lasts, fixed: lasts.map(() => false), ...more };
};
const full = (n: number) => Array.from({ length: n }, () => m(4));
const told = (...measures: MeasureTime[]) => oddMeasures(measures).map(({ measure }) => measure);
const repeated = { startsRepeat: true, endsRepeat: true };

describe('the measures to check', () => {
  it('are the ones a staff of which does not add up', () => {
    expect(told(...full(2), m(3), m(5), ...full(3))).toEqual([2, 3]);
    expect(told(m([4, 4]), m([4, 3]), m([null, 4]), m([null, null]), m([4, 4]))).toEqual([1]);
    expect(oddMeasures([...full(2), m([4, 3, 1]), ...full(2)])[0]).toMatchObject({ measure: 2, has: Q, staff: 2, asked: 4 * Q, beat: 4 });
  });

  it('leave out what is short on purpose', () => {
    // a pickup, the last measure, and one the converter said is out of the count
    expect(told(m(1), ...full(4), m(3))).toEqual([]);
    expect(told(...full(2), m(2, { irregular: true }), ...full(2))).toEqual([]);
    // cut in two, by a repeat or the end of a line
    expect(told(...full(2), m(3, { endsRepeat: true }), m(1), ...full(2))).toEqual([]);
    expect(told(...full(2), m(2), m(2), ...full(2))).toEqual([]);
    // the end of a part that begins with a pickup, whole measures away from it
    expect(told(m(1), ...full(2), m(3, { endsRepeat: true }), ...full(2))).toEqual([]);
    expect(told(...full(2), m(4, { closes: true }), m(1), ...full(2), m(3, { closes: true }), ...full(2))).toEqual([]);
  });

  it('keep what those do not explain', () => {
    // two that make no whole one; a long first one; staves that do not agree
    expect(told(...full(2), m(3), m(2), ...full(2))).toEqual([2, 3]);
    expect(told(m(5), ...full(3))).toEqual([0]);
    expect(told(m([1, 4]), m([4, 4]), m([4, 4]))).toEqual([0]);
    // short ones each repeated alone, also first and also when two make a whole one
    expect(told(m(2, repeated), m(2, repeated), ...full(3))).toEqual([0, 1]);
  });

  it('are none where most do not add up: the time signature was read wrong', () => {
    expect(told(...full(1), m(3), m(3), m(3), m(3))).toEqual([]);
    // (each time signature by itself)
    const three = (q: number) => m(q, { asked: 3 * Q });
    expect(told(...full(1), m(3), m(3), m(3), three(3), three(2.5), three(3), three(3))).toEqual([5]);
  });

  it('that came to add up are told no more', () => {
    expect(stillOdd(m([4, null]), 3)).toBeNull();
    expect(stillOdd(m([4, 2]), 3)).toMatchObject({ measure: 3, staff: 1, double: [[1, 2]] });
  });
});

describe('twice as long notes', () => {
  const double = (time: MeasureTime) => oddMeasures([...full(3), { ...time, asked: 4 * Q }, ...full(3)])[0].double;
  it('are for measures all of whose staves would fill', () => {
    expect(double(m(2))).toEqual([[0, 1]]);
    expect(double(m([2, 2, 4, 2, null]))).toEqual([[0, 2], [3, 4]]);
    expect(double(m(3))).toEqual([]);
    expect(double(m([2, 3]))).toEqual([]);
    // a quarter in it, or a clef in the middle; in a staff that is full, neither matters
    expect(double(m(2, { fixed: [true] }))).toEqual([]);
    expect(double(m([4, 2], { fixed: [true, false] }))).toEqual([[1, 2]]);
  });

  it('are for times that are one figure', () => {
    const of = (quarters: number) => stillOdd(m(quarters / 2, { asked: quarters * Q }), 0)!.double.length;
    expect([2, 3, 4, 1.5, 6].map(of)).toEqual([1, 1, 1, 1, 1]);
    // 5/4 and 9/8
    expect([5, 4.5].map(of)).toEqual([0, 0]);
  });

  it('are asked of the engine by measure and staves', () => {
    expect(doubleArgs([{ measure: 0, double: [[0, 3]] }, { measure: 4, double: [[0, 1], [2, 3]] }])).toBe('0 0 3 4 0 1 4 2 3');
  });
});

describe('what the engine answers', () => {
  it('is read by measure and staff', () => {
    expect(readTimes([2, 1920, 960, 4, 1, 0, 3, 960, 0, -1, 1])).toEqual([
      { asked: 1920, has: 960, beat: 4, startsRepeat: true, endsRepeat: false, irregular: true, closes: true, staves: [960, null], fixed: [false, true] },
    ]);
    expect(readTimes(null)).toBeNull();
  });
});

describe('the rests of many measures whose number was not read (item L44b)', () => {
  it('are found where the converter says so, with the staff they are in', () => {
    const rest = '<note><rest/><!-- rest: unread --></note>';
    const xml = `<score-partwise><part-list><score-part id="P1"/></part-list><part id="P1"><measure number="1"><attributes><staves>2</staves></attributes></measure><measure number="2">${rest}${rest}</measure><measure number="3"/></part><part id="P2"><measure number="1">${rest}</measure><measure number="2">${rest}</measure><measure number="3"/></part></score-partwise>`;
    expect(unreadRests(xml)).toEqual([{ measure: 0, staff: 2 }, { measure: 1, staff: 0 }]);
    expect(unreadRests(xml.replace('<measure number="2">', '<measure number="2"><attributes><measure-style/></attributes>'))).toHaveLength(2);
    expect(unreadRests(xml.replaceAll('unread', 'read'))).toEqual([]);
    expect(oddMeasures([m([null]), m(4)])).toEqual([]);
    expect(restToCheck(m([null]), 4, 2)).toMatchObject({ measure: 4, staff: 2, double: [], rest: true });
  });
});

describe('the texts', () => {
  it('say a time as a time signature', () => {
    expect([timeText(2 * Q, 4), timeText(4 * Q, 4), timeText(3.5 * Q, 4), timeText(3 * Q, 8), timeText(2 * Q, 2)]).toEqual(['2/4', '4/4', '7/8', '6/8', '1/2']);
    // (a triplet left halfway)
    expect(timeText(1590, 4)).toBeNull();
  });

  it('are in the seven languages, with the same values, and don’t name MuseScore', () => {
    const values = (text: string) => [...new Set(text.match(/%\d/g) ?? [])].sort().join();
    expect(Object.keys(MEASURE_TEXTS)).toHaveLength(7);
    for (const texts of Object.values(MEASURE_TEXTS)) {
      for (const [key, text] of Object.entries(texts)) {
        expect(text, key).toBeTruthy();
        expect(values(text), key).toBe(values(MEASURE_TEXTS.en[key as keyof typeof MEASURE_TEXTS.en]));
        expect(text, key).not.toMatch(/musescore/i);
      }
    }
  });
});
