// "Number every measure" of a converted score (item L49 of docs/LEVE.md): the count of what the converter wrote, with a
// pickup out of it. The option, and the engine's side, are tested in the browser (tests/e2e/leveConvert.spec.ts).
import { readFileSync } from 'node:fs';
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

  it('have a pickup in a later movement too: after a final barline, with a tempo (item L78)', () => {
    const final = '<barline location="right"><bar-style>light-heavy</bar-style></barline>';
    const tempo = '<direction><sound tempo="60"/></direction>';
    const movement = (inside: string) => score([measure(TIME + note(8)), measure(note(8) + final), measure(inside), measure(note(8)), measure(note(8))]);
    expect(counts(countMeasures(movement(tempo + note(2))))).toEqual(['1 2 2* 3 4']);
    // without a tempo it is a measure read badly
    expect(counts(countMeasures(movement(note(2))))).toEqual(['1 2 3 4 5']);
  });

  it('have no pickup when the second one is short too: both were read badly (item L42b)', () => {
    expect(counts(countMeasures(score([measure(TIME + note(4)), measure(note(4)), measure(note(8))])))).toEqual(['1 2 3']);
    expect(counts(countMeasures(score([measure(TIME + note(4)), measure(note(8)), measure(note(4))])))).toEqual(['0* 1 2']);
  });

  // (in 4/4, with 2 divisions: a whole measure lasts 8)
  const whole = measure(note(8));
  const END = '<barline location="right"><bar-style>light-heavy</bar-style><repeat direction="backward"/></barline>';
  const START = '<barline location="left"><bar-style>heavy-light</bar-style><repeat direction="forward"/></barline>';
  const DOUBLE = '<barline location="right"><bar-style>light-light</bar-style></barline>';
  const LINE = '<print new-system="yes"/>';
  const volta = (n: number) => `<barline location="left"><ending number="${n}" type="start"/></barline>`;
  const counted = (...measures: string[]) => counts(countMeasures(score([measure(TIME + note(8)), ...measures, whole, whole])))[0];

  it('count one that a repeat, a double barline or the end of a line cuts in two once (item L49b)', () => {
    expect(counted(measure(note(6) + END), measure(START + note(2)))).toBe('1 2 2* 3 4');
    expect(counted(measure(note(4) + END), measure(note(4)))).toBe('1 2 2* 3 4');
    expect(counted(measure(note(6)), measure(START + note(2)))).toBe('1 2 2* 3 4');
    expect(counted(measure(note(6) + DOUBLE), measure(note(2)))).toBe('1 2 2* 3 4');
    expect(counted(measure(note(6)), measure(LINE + note(2)))).toBe('1 2 2* 3 4');
    // two in a row, each once; and after a pickup of the whole piece
    expect(counted(measure(note(4) + END), measure(START + note(4)), measure(note(4) + END), measure(START + note(4)))).toBe('1 2 2* 3 3* 4 5');
    expect(counts(countMeasures(score([measure(TIME + note(2)), whole, measure(note(6) + END), measure(START + note(2)), whole, whole])))).toEqual(['0* 1 2 2* 3 4']);
    // a staff that rests all along says nothing
    const silent = measure(note(8, '<rest measure="yes"/>'));
    const singer = [measure(TIME + note(8)), silent, silent, whole];
    expect(counts(countMeasures(score(singer, [measure(TIME + note(8)), measure(note(6) + END), measure(note(2)), whole])))).toEqual(['1 2 2* 3', '1 2 2* 3']);
  });

  it('are all counted when a short one may have been read badly', () => {
    // nothing between the halves; not the whole time; a part, or a staff, that disagrees
    expect(counted(measure(note(6)), measure(note(2)))).toBe('1 2 3 4 5');
    expect(counted(measure(note(6) + END), measure(START + note(3)))).toBe('1 2 3 4 5');
    expect(counted(measure(note(6) + END), whole)).toBe('1 2 3 4 5');
    expect(counted(whole, measure(START + note(6)))).toBe('1 2 3 4 5');
    const cut = [measure(TIME + note(8)), measure(note(6) + END), measure(START + note(2)), whole];
    expect(counts(countMeasures(score(cut, [cut[0], measure(note(5) + END), cut[2], whole])))).toEqual(['1 2 3 4', '1 2 3 4']);
    const two = (a: number, b: number) => `${note(a, '<staff>1</staff>')}<backup><duration>${a}</duration></backup>${note(b, '<staff>2</staff>')}`;
    expect(counted(measure(two(6, 6) + END), measure(START + two(2, 2)))).toBe('1 2 2* 3 4');
    expect(counted(measure(two(6, 6) + END), measure(START + two(2, 1)))).toBe('1 2 3 4 5');
    // a time signature read wrong: hardly a measure fills it
    const half = measure(note(4));
    expect(counts(countMeasures(score([measure(TIME + note(4)), half, measure(note(4) + END), measure(START + note(4)), half, half])))).toEqual(['1 2 3 4 5 6']);
  });

  it('are all counted when both halves may be measures read twice as short, which always fill one', () => {
    const eighths = note(1).repeat(4);
    expect(counted(measure(eighths + END), measure(START + eighths))).toBe('1 2 3 4 5');
    // (a quarter in one of them says it is not that; nor are halves of other lengths)
    expect(counted(measure(eighths + END), measure(START + note(2) + note(2)))).toBe('1 2 2* 3 4');
    expect(counted(measure(note(1).repeat(6) + END), measure(START + note(1).repeat(2)))).toBe('1 2 2* 3 4');
    // and each one repeated all alone
    expect(counted(measure(START + note(4) + END), measure(START + note(4) + END))).toBe('1 2 3 4 5');
    // the score of tests/fixtures/odd-measures, read badly in six places: every measure is counted
    const odd = readFileSync('tests/fixtures/odd-measures/odd-measures.musicxml', 'utf8');
    expect(counts(countMeasures(odd))[0]).toBe('1 2 3 4 5 6 7 8 9 10 11 12');
  });

  it('are all counted in two voltas after a pickup of half a measure', () => {
    const pickup = measure(START + note(4));
    expect(counted(pickup, whole, measure(volta(1) + note(4) + END), measure(volta(2) + note(4) + DOUBLE))).toBe('1 1* 2 3 4 5 6');
    // (with the voltas not read)
    expect(counted(pickup, whole, measure(note(4) + END), measure(note(4) + DOUBLE))).toBe('1 1* 2 3 4 5 6');
  });

  it('leave out a pickup further on that the end of its part completes', () => {
    expect(counted(measure(note(8) + DOUBLE), measure(note(2)), whole, measure(note(6) + DOUBLE))).toBe('1 2 2* 3 4 5 6');
    expect(counts(countMeasures(score([measure(TIME + note(8) + END), measure(START + note(2)), whole, measure(note(6) + END)])))).toEqual(['1 1* 2 3']);
    // not completed, or with none of those barlines before it
    expect(counted(measure(note(8) + DOUBLE), measure(note(2)), whole, measure(note(8) + DOUBLE))).toBe('1 2 3 4 5 6 7');
    expect(counted(whole, measure(note(2)), whole, measure(note(6) + DOUBLE))).toBe('1 2 3 4 5 6 7');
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
