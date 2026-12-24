// Item L33: the tempo printed over the first staff (tools/leve/conversao/servico/homr_patch.py, the same rules on the
// service and in the browser), run by Python: the words, the number read three times, and the note before the "=", drawn
// here. A wrong tempo is worse than none: whatever is in doubt gives none.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 30_000 });

const START = `
import copy, json, re, sys, types, unicodedata
from collections.abc import Callable
sys.path.insert(0, 'tools/leve/conversao/servico')
sys.dont_write_bytecode = True
import numpy as np
try:
    import cv2
except ImportError:
    cv2 = types.SimpleNamespace(cvtColor=lambda image, how: image, COLOR_GRAY2BGR=0)
import homr_patch
names = {'np': np, 'cv2': cv2, 're': re, 'copy': copy, 'unicodedata': unicodedata, 'Callable': Callable, 'Staff': object, 'TextBox': object,
         'eprint': lambda *a: None, '_LATIN': "A-Za-z\\u00c0-\\u024f"}
exec(homr_patch.TEMPO, names)
given = json.load(sys.stdin)
`;

const python = process.platform === 'win32' ? 'python' : 'python3';
// (GitHub's machine has numpy; the note is looked at with OpenCV, which homr's own Python here has)
const homr = process.platform === 'win32' ? '.cache/conversao/py/Scripts/python.exe' : '.cache/conversao/py/bin/python';
const withCv2 = [python, homr].find((p) => (p === python || existsSync(p)) && spawnSync(p, ['-c', 'import cv2, numpy']).status === 0);
const missing = spawnSync(python, ['-c', 'import numpy']).status !== 0;

const run = <T>(script: string, given: unknown, program = python): T =>
  JSON.parse(execFileSync(program, ['-X', 'utf8', '-c', START + script], { input: JSON.stringify(given), encoding: 'utf8' }));

const words = (lines: string[]) => run<[string, number][]>("print(json.dumps([names['tempo_of_words'](line) for line in given]))", lines);

describe.skipIf(missing)('the tempo read by its words', () => {
  it('plays the words at their speed, and two of them between them', () => {
    expect(words(['Andante', 'Allegro moderato', 'Andante con moto', 'Allegro ma non troppo', 'Allo giocoso.', 'conmoto', 'Moderato e grazioso']))
      .toEqual([['Andante', 92], ['Allegro moderato', 129], ['Andante con moto', 92], ['Allegro ma non troppo', 144], ['Allo giocoso.', 144], ['con moto', 0], ['Moderato e grazioso', 114]]);
  });

  it('knows one with a letter read wrong', () => {
    expect(words(['Moderalo', 'Andanle'])).toEqual([['Moderato', 114], ['Andante', 92]]);
  });

  it('takes no other text for one', () => {
    const others = ['Fast swing', 'Tempo giusto', 'a tempo', 'Più mosso', 'Andante and Rondo', 'Largo do Machado', 'John Allegro Smith', 'Violin I', '214', 'Op. 27 No. 2', '8.7.8.7', '1827', 'Coral', 'rit.', 'mf dolce', 'Moderate'];
    expect(words(others).map(([, speed]) => speed)).toEqual(others.map(() => 0));
  });
});

/** A line read by the text reader, the same number read twice more, and the note seen before it. */
type Line = [text: string, again: string, cleaned: string, figure: [string, boolean] | null];
const NUMBERS = `
class Text:
    def __init__(self, text): self.text, self.left, self.right, self.top, self.bottom, self.height = text, 0, 200, 0, 40, 40
out = []
for text, again, cleaned, figure in given:
    names['_near_number'] = lambda gray, box: (np.zeros((80, 400), np.float32), slice(20, 60), np.zeros((80, 400), np.uint8))
    names['_find_equals'] = lambda dark, size: [(100, 35, 120, 45)]
    names['figure_before'] = lambda dark, equals, size, why: tuple(figure) if figure else None
    reads = iter([again, cleaned])
    line = Text(text)
    out.append(names['_tempo_of_number'](np.zeros((80, 400), np.uint8), line, [line], lambda image, **flags: types.SimpleNamespace(txts=[next(reads)]), lambda *a: None))
print(json.dumps(out))
`;
const numbers = (lines: Line[]) => run<({ tempo: number; per_minute: string; words: string; beat_unit: string; dotted: boolean; around: boolean } | null)[]>(NUMBERS, lines);

describe.skipIf(missing)('the number of the tempo', () => {
  it('writes a range as it is printed, and plays the middle of it, in quarter notes', () => {
    const [quarter, eighth, dottedHalf] = numbers([
      ['(J = 66 - 88)', '66 - 88)', '66-88)', ['quarter', false]],
      ['D = 96 - 126', '96-126', '96 - 126', ['eighth', false]],
      ['d. = 60', '60', '60', ['half', true]],
    ]);
    expect(quarter).toMatchObject({ per_minute: '66 - 88', tempo: 77, beat_unit: 'quarter', dotted: false, around: true, words: '' });
    expect(eighth).toMatchObject({ per_minute: '96 - 126', tempo: 55.5, beat_unit: 'eighth' });
    expect(dottedHalf).toMatchObject({ per_minute: '60', tempo: 180, dotted: true, around: false });
  });

  it('keeps the words next to it, and the number decides the speed', () => {
    expect(numbers([['Allegretto (J = 84)', '84)', '84)', ['quarter', false]], ['Andante con moto (J. = c. 80)', 'c. 80)', 'c. 80)', ['eighth', true]]])).toMatchObject([
      { words: 'Allegretto', tempo: 84, around: true },
      { words: 'Andante con moto', tempo: 60, per_minute: 'c. 80' },
    ]);
  });

  it('gives none in any doubt', () => {
    expect(numbers([
      ['J = 88', '88', '88', null], // which note it is
      ['J = 88', '68', '66', ['quarter', false]], // each reading another number
      ['J = 66 - 88', '66', '66', ['quarter', false]], // a range, or not
      ['J = 88 - 66', '88 - 66', '88 - 66', ['quarter', false]], // no range
      ['J = 60 - 192', '60 - 192', '60 - 192', ['quarter', false]],
      ['J = 999', '999', '999', ['quarter', false]],
      ['o. = 200', '200', '200', ['half', true]], // 600 quarter notes a minute
    ])).toEqual([null, null, null, null, null, null, null]);
  });
});

// A note as printed, 40 points a number's height: the head, the stem, and a flag, a second one or a dot
const NOTES = `
def note(hollow, flags, dot, blur=0, cut=False, long=0):
    big = np.full((640, 1600), 255, np.uint8)
    def spot(x, y, a, b, color=0): cv2.ellipse(big, (x, y), (a, b), -22, 0, 360, color, -1)
    spot(1240, 440, 78, 56)
    if hollow: spot(1240, 440, 60, 26, 255)
    if not cut: cv2.rectangle(big, (1300, 60), (1314, 430), 0, -1)
    for k in range(flags):
        cv2.fillPoly(big, [np.array([(1314, 60 + 90 * k), (1330, 120 + 90 * k), (1400, 190 + 90 * k), (1390, 300 + 90 * k + long), (1376, 300 + 90 * k + long), (1380, 210 + 90 * k), (1314, 150 + 90 * k)])], 0)
    if dot: cv2.circle(big, (1390, 440), 21, 0, -1)
    small = cv2.resize(big, None, fx=0.25, fy=0.25, interpolation=cv2.INTER_AREA)
    if blur: small = cv2.GaussianBlur(small, (0, 0), blur)
    return names['figure_before'](1 - small.astype(np.float32) / 255, (375, 85, 395, 105), 40)
print(json.dumps([note(**one) for one in given]))
`;

describe.skipIf(!withCv2)('the note before the "="', () => {
  const figures = [
    [{ hollow: false, flags: 0, dot: false }, ['quarter', false]],
    [{ hollow: false, flags: 0, dot: true }, ['quarter', true]],
    [{ hollow: false, flags: 1, dot: false }, ['eighth', false]],
    [{ hollow: false, flags: 1, dot: true }, ['eighth', true]],
    [{ hollow: true, flags: 0, dot: false }, ['half', false]],
    [{ hollow: true, flags: 0, dot: true }, ['half', true]],
  ] as const;
  const seen = (all: object[]) => run<([string, boolean] | null)[]>(NOTES, all, withCv2);

  it('tells the six apart, sharp and out of focus', () => {
    for (const blur of [0, 1]) expect(seen(figures.map(([drawn]) => ({ ...drawn, blur }))), `blur ${blur}`).toEqual(figures.map(([, read]) => read));
  });

  it('never takes one for another when it is too blurred to tell', () => {
    for (const blur of [2, 3, 4, 6]) {
      for (const [i, read] of seen(figures.map(([drawn]) => ({ ...drawn, blur }))).entries()) if (read) expect(read, `${i}, blur ${blur}`).toEqual(figures[i][1]);
    }
  });

  it('tells a flag that comes down close to the head from a dot that touches it, which is in doubt', () => {
    expect(seen([{ hollow: false, flags: 1, dot: false, long: 105 }, { hollow: false, flags: 1, dot: true, long: 140 }])).toEqual([['eighth', false], null]);
  });

  it('gives none for a sixteenth, a hollow note with a flag, and one without its stem', () => {
    expect(seen([{ hollow: false, flags: 2, dot: false }, { hollow: true, flags: 1, dot: false }, { hollow: false, flags: 0, dot: false, cut: true }])).toEqual([null, null, null]);
  });
});
