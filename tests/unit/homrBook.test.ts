// Item L23o6: the pages of a music book in a photo (tools/leve/conversao/servico/homr_patch.py, FOOTNOTE and
// VOCABULARY_L23O6, the same code on the service and in the browser): the staffs which are not of the piece, on pages
// drawn here, and the fingerings read as triplets, in measures written here. Run by Python.
import { execFileSync, spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const SCRIPT = `
import copy, itertools, json, re, sys, types
from fractions import Fraction
import numpy as np
sys.path.insert(0, 'tools/leve/conversao/servico')
sys.dont_write_bytecode = True
import homr_patch
# (what these need of OpenCV, for level staffs)
def blur(rows, size):
    reach = size[0] // 2
    padded = np.pad(rows[0], reach, mode='edge')
    return np.convolve(padded, np.ones(size[0]) / size[0], 'valid')[None]
def fill(image, shapes, value):
    x, y = shapes[0].T
    image[max(0, y.min()):y.max() + 1, max(0, x.min()):x.max() + 1] = value
    return image
cv2 = types.SimpleNamespace(COLOR_BGR2GRAY=0, cvtColor=lambda image, how: image, blur=blur, fillPoly=fill)
names = {'np': np, 'cv2': cv2, 'NDArray': np.ndarray, 'Staff': object, 'eprint': lambda *a: None}
exec(homr_patch.FOOTNOTE, names)
# a page of staffs: (space between the lines, left, right, what is in the middle of it)
def kept(*staffs, shadow=False):
    page, found, top = np.full((200 * len(staffs) + 60, 1000), 230.0), [], 60
    for i, (space, left, right, middle) in enumerate(staffs):
        lines = [top + space * k for k in range(5)]
        for y in lines: page[y : y + 2, left:right] = 40
        for x in range(left + 60, right - 20, 60): page[lines[2] : lines[3], x : x + space] = 40
        at = (left + right) // 2
        if middle: page[top - space : top + 5 * space, at - space : at + 2 * space] = 230
        if middle == '=':
            for y in (lines[1] + space // 2, lines[2] + space // 2): page[y : y + 3, at : at + space] = 40
        if middle == '-': page[lines[2] : lines[2] + 3, at : at + space] = 40
        grid = [types.SimpleNamespace(x=x, y=[float(y) for y in lines]) for x in range(left, right, 10)]
        found.append(types.SimpleNamespace(average_unit_size=float(space), min_x=left, max_x=right, grid=grid, name=i))
        top += 200
    if shadow: page *= np.linspace(0.3, 1, 1000)
    page = page.astype(np.uint8)
    read = page.copy()
    stay = [staff.name for staff in names['without_examples'](found, page, read)]
    # what is left of the ink of each staff, in the image the notes are read from
    ink = [bool((read[60 + 200 * i : 60 + 200 * i + 4 * s[0], s[1] + 30 : s[1] + 90] < 60).any()) for i, s in enumerate(staffs)]
    return [stay, ink]
line, small = (16, 60, 940, ''), (12, 300, 700, '=')
pages = {
    'footnote': kept(line, line, small), 'in the shadow': kept(line, line, small, shadow=True),
    'two footnotes': kept(line, line, small, small),
    'as large': kept(line, line, (16, 300, 700, '=')), 'a gap': kept(line, line, (12, 300, 700, ' ')),
    'a rest': kept(line, line, (12, 300, 700, '-')), 'whole': kept(line, line, (12, 300, 700, '')),
    'in the middle': kept(line, small, line), 'alone': kept(small),
    'scale first': kept((10, 600, 900, ''), line, line, line), 'small but long': kept((10, 60, 940, ''), line, line, line),
    'short but large': kept(line, line, line, (16, 60, 300, '')), 'few staffs': kept((10, 600, 900, ''), line, line),
}

# the notes of a measure: how long each is (12 is an eighth of a triplet), _ for a rest, / for the second voice, + in a chord
class Symbol:
    def __init__(self, text):
        self.position = 'lower' if '/' in text else 'upper'
        self.rhythm = text if text[0].isalpha() else ('rest_' if '_' in text else 'note_') + text.strip('_/+')
    def plain(self):
        found = re.match(r'(note|rest)_(\\d+)(.*)', self.rhythm)
        long = int(found[2]) if found else 1
        return f'{found[1]}_{long // 3 * 2}{found[3]}' if long % 3 == 0 else self.rhythm
    def is_tuplet(self): return self.plain() != self.rhythm
    def remove_tuplet(self):
        other = copy.copy(self); other.rhythm = self.plain(); return other
    def get_duration(self):
        found = re.match(r'(note|rest)_(\\d+)(\\.?)', self.rhythm)
        return types.SimpleNamespace(fraction=Fraction(1, int(found[2])) * (Fraction(3, 2) if found[3] else 1) if found else Fraction(0))
def split(chords):
    measures = [[]]
    for chord in chords:
        measures[-1].append(chord)
        if 'barline' in chord[0].rhythm: measures.append([])
    return [measure for measure in measures if measure]
code = homr_patch.VOCABULARY_L23O6[0][1]
names = {'re': re, 'itertools': itertools, 'Fraction': Fraction, 'EncodedSymbol': Symbol, 'eprint': lambda *a: None,
         '_group_into_measures': split, '_flatten_measures': lambda measures: [chord for measure in measures for chord in measure],
         '_remove_tuplets': lambda measure: [[symbol.remove_tuplet() for symbol in chord] for chord in measure],
         '_get_duration_of_measure': lambda measure: sum((min((s.get_duration().fraction for s in chord if s.rhythm[:4] in ('note', 'rest')), default=0) for chord in measure), Fraction(0))}
exec(code[:code.rindex('def ')], names)
def straight(text):
    chords = []
    for word in text.split():
        if '+' in word: chords[-1].append(Symbol(word))
        else: chords.append([Symbol(word)])
    out = names['_straight_by_the_time'](chords)
    return ' '.join(symbol.rhythm.replace('note_', '').replace('rest_', '_') for chord in out for symbol in chord)
measures = {text: straight(text) for text in json.load(sys.stdin)}
print(json.dumps({'pages': pages, 'measures': measures}))
`;

const MEASURES = [
  'timeSignature2/4 12 12 8 8 barline 12 12 12 8 8 barline',
  'timeSignature2/4 12 12 12 12 12 12 barline 12 12 12 4 barline',
  'timeSignature2/4 12 12 12 24 24 8 barline',
  'timeSignature3/4 8 8 8 barline timeSignature4/4 12 12 4 2 barline',
  'timeSignature2/4 12 12+ 12 8 8 barline',
  'timeSignature2/4 12 12 8 barline',
  'timeSignature2/4 12 12 8 8/ barline',
  '12 12 8 8 barline',
];

const python = process.platform === 'win32' ? 'python' : 'python3';
// (a computer without Python or NumPy skips these)
const missing = spawnSync(python, ['-c', 'import numpy']).status !== 0;

describe.skipIf(missing)('the pages of a music book', () => {
  type Seen = { pages: Record<string, [kept: number[], ink: boolean[]]>; measures: Record<string, string> };
  const { pages, measures }: Seen = missing
    ? ({} as never)
    : JSON.parse(execFileSync(python, ['-X', 'utf8', '-c', SCRIPT], { input: JSON.stringify(MEASURES), encoding: 'utf8' }));

  it('leaves out a footnote which shows how a sign is played', () => {
    expect(pages.footnote).toEqual([[0, 1], [true, true, false]]);
    expect(pages['in the shadow'][0]).toEqual([0, 1]);
    expect(pages['two footnotes']).toEqual([[0, 1], [true, true, false, false]]);
  });

  it('leaves out a small and short staff, a scale to play before the piece', () => {
    expect(pages['scale first']).toEqual([[1, 2, 3], [false, true, true, true]]);
  });

  it('keeps every other staff', () => {
    for (const name of ['as large', 'a gap', 'a rest', 'whole', 'in the middle', 'alone', 'small but long', 'short but large', 'few staffs']) {
      const [kept, ink] = pages[name];
      expect(kept, name).toEqual(ink.map((_, index) => index));
      expect(ink.every(Boolean), name).toBe(true);
    }
  });

  it('writes a triplet as plain notes only where the time signature asks for it', () => {
    expect(MEASURES.map((text) => measures[text])).toEqual([
      // two notes with a 3 over them; and a measure with a true triplet and room for no more
      'timeSignature2/4 8 8 8 8 barline 12 12 12 8 8 barline',
      'timeSignature2/4 12 12 12 12 12 12 barline 12 12 12 4 barline',
      // as few of them as it takes
      'timeSignature2/4 12 12 12 24 24 8 barline',
      // the time signature of each measure
      'timeSignature3/4 8 8 8 barline timeSignature4/4 8 8 4 2 barline',
      // a chord too
      'timeSignature2/4 8 8 8 8 8 barline',
      // no change where that does not fit either, with two voices, or before a time signature
      'timeSignature2/4 12 12 8 barline',
      'timeSignature2/4 12 12 8 8 barline',
      '12 12 8 8 barline',
    ]);
  });
});
