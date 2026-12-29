// "Number every measure" of a converted score (item L49 of docs/LEVE.md): the count of what the converter wrote, with a
// pickup out of it. The option, and the engine's side, are tested in the browser (tests/e2e/leveConvert.spec.ts).
import { describe, expect, it } from 'vitest';
import { AS_BEGUN, countMeasures, onEvery, readNumbers, setNumbers } from '../../leve/src/numberMeasures';
import { NUMBER_TEXTS } from '../../leve/src/numberTexts';

const note = (duration: number, inside = '') => `<note>${inside}<duration>${duration}</duration></note>`;
const measure = (inside: string, number = 1, given = '') => `<measure number="${number}"${given}>${inside}</measure>`;
const TIME = '<attributes><divisions>2</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>';
const score = (...parts: string[][]) => parts.map((measures, i) => `<part id="P${i + 1}">${measures.join('')}</part>`).join('');
const counts = (xml: string) => xml.split('</part>').slice(0, -1).map((part) => [...part.matchAll(/<measure number="(\d+)"( implicit="yes")?/g)].map(([, n, out]) => n + (out ? '*' : '')).join(' '));

describe('the measures of a converted score', () => {
  it('are counted from the first whole one: a pickup is out, in every part', () => {
    const rest = [measure(note(8), 2), measure(note(8), 3)];
    expect(counts(countMeasures(score([measure(TIME + note(2)), ...rest], [measure(TIME + note(2, '<rest/>')), ...rest])))).toEqual(['0* 1 2', '0* 1 2']);
    expect(counts(countMeasures(score([measure(TIME + note(8)), ...rest])))).toEqual(['1 2 3']);
  });

  it('have a pickup only when no part fills the first one: chords, voices and what a part lacks', () => {
    // a chord's notes last once, and the second voice begins again
    const voices = `${TIME}${note(2)}${note(2, '<chord/>')}<backup><duration>2</duration></backup>${note(2)}`;
    expect(counts(countMeasures(score([measure(voices)])))).toEqual(['0*']);
    expect(counts(countMeasures(score([measure(TIME + note(2))], [measure(TIME + note(8))])))).toEqual(['1', '1']);
    // nothing read, and no time signature: nothing is known
    expect(counts(countMeasures(score([measure(TIME)])))).toEqual(['1']);
    expect(counts(countMeasures(score([measure(note(1))])))).toEqual(['1']);
    // each part with its own divisions
    expect(counts(countMeasures(score([measure(TIME + note(2))], [measure(TIME.replace('>2<', '>12<') + note(12))])))).toEqual(['0*', '0*']);
  });

  it('have no pickup when the second one is short too: both were read badly (item L42b)', () => {
    expect(counts(countMeasures(score([measure(TIME + note(4)), measure(note(4)), measure(note(8))])))).toEqual(['1 2 3']);
    expect(counts(countMeasures(score([measure(TIME + note(4)), measure(note(8)), measure(note(4))])))).toEqual(['0* 1 2']);
  });

  it('are not the <measure-style> of a rest of many measures (item L44b)', () => {
    const rest = '<attributes><measure-style><multiple-rest>2</multiple-rest></measure-style></attributes>';
    const xml = score([measure(TIME + note(8)), measure(rest + note(8), 2), measure(note(8), 3)]);
    expect(countMeasures(xml)).toBe(xml);
  });

  it('keep the rest of the file, and are one count when it was joined of pieces', () => {
    const joined = score([measure(TIME + note(8), 1, ' width="20"'), measure(note(8), 2), measure(note(8), 1), '<measure number="2"/>']);
    expect(countMeasures(joined)).toBe(score([measure(TIME + note(8), 1, ' width="20"'), measure(note(8), 2), measure(note(8), 3), '<measure number="4"/>']));
    expect(countMeasures('no score')).toBe('no score');
  });
});

describe('the option', () => {
  it('reads the style, and puts back what there was', () => {
    expect(readNumbers([1, 0, 5, 1])).toEqual(AS_BEGUN);
    expect(readNumbers(null)).toBeNull();
    expect(onEvery(AS_BEGUN)).toBe(false);
    expect(onEvery([true, true, 1, false])).toBe(true);
    expect(setNumbers(true)).toContain("setValue('measureNumberInterval', 1)");
    expect(setNumbers(false, [false, true, 3, false])).toContain("setValue('showMeasureNumber', false)");
    for (const on of [true, false]) expect(setNumbers(on).match(/startCmd|endCmd/g)).toEqual(['startCmd', 'endCmd']);
  });

  it('has its texts in the seven languages', () => {
    for (const texts of Object.values(NUMBER_TEXTS)) for (const text of Object.values(texts)) expect(text).toMatch(/\S/);
    expect(new Set(Object.values(NUMBER_TEXTS).map((texts) => texts.number)).size).toBe(7);
  });
});
