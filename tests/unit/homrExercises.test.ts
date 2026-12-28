// Item L42c: the number of each exercise of a book, and the C of a time signature (tools/leve/conversao/servico/homr_patch.py,
// EXERCISES, the same code on the service and in the browser), run by Python on pages drawn here, with what homr read of them.
// The digits themselves are read by homr's network, which is not here: a reader that knows what was drawn stands for it.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SCRIPT = `
import json, sys, types
import cv2
import numpy as np
sys.path.insert(0, 'tools/leve/conversao/servico')
sys.dont_write_bytecode = True
import homr_patch

class StaffLines:
    def __init__(self, top, unit): self.top, self.unit = top, unit
class EncodedSymbol:
    def __init__(self, rhythm, coordinates=None): self.rhythm, self.position, self.coordinates = rhythm, '.', coordinates
def module(name, **names):
    sys.modules[name] = types.ModuleType(name)
    vars(sys.modules[name]).update(names)
    return sys.modules[name]
for name in ('homr', 'homr.transformer'): module(name)
module('homr.model', Staff=object, BarLine=object, MultiStaff=object)
module('homr.simple_logging', eprint=lambda *words: None)
module('homr.staff_relations', _merge_grand_staff=None)
module('homr.transformer.vocabulary', EncodedSymbol=EncodedSymbol, nonote='.')
module('homr.type_definitions', NDArray=np.ndarray)
sys.modules['homr'].number_recognition = module('homr.number_recognition', StaffLines=StaffLines, NumberReader=object, crop_at=None,
    CROP_ABOVE=5, CROP_HEIGHT=80, CROP_PX=8, CROP_WIDTH=48, _symbol_x=None, _get_reader=lambda: object())
for name, text in (('long_rests', homr_patch.LONG_RESTS), ('staffs_together', homr_patch.STAFFS_TOGETHER), ('exercises', homr_patch.EXERCISES)):
    exec(text, vars(module('homr.' + name)))
exercises = sys.modules['homr.exercises']

UNIT, LEFT, RIGHT, GAP = 12, 220, 1400, 170
# A page: each system is a list of measures, (what is printed over the first note, the bar line at its end, more), and what
# is printed there is read as it is, or as what comes after a '>': '4>1' is a 4 read as a 1, and '4>' one not read at all
def page(systems, before=False, size=0.9, small=0.55, numbered=False, lost=()):
    image = np.full((GAP * (len(systems) + 1), RIGHT + 60), 225, np.uint8)
    drawn, rows, bars = [], [], 0
    def text(what, x, y, scale):
        said, _, read = what.partition('>')
        cv2.putText(image, said, (round(x), round(y)), cv2.FONT_HERSHEY_SIMPLEX, scale, 30, 2 if scale > 0.7 else 1, cv2.LINE_AA)
        drawn.append((x, y, (read if '>' in what else said).rstrip('.')))
    for s, measures in enumerate(systems):
        top = GAP * (s + 1)
        for k in range(5): cv2.line(image, (LEFT, top + k * UNIT), (RIGHT, top + k * UNIT), 60, 1)
        cv2.ellipse(image, (LEFT + 24, top + 24), (9, 22), 0, 0, 360, 40, 3)
        symbols, wide = [EncodedSymbol('clef_G2', (LEFT + 24, 0))], (RIGHT - LEFT - 60) / len(measures)
        if numbered and s: text(str(bars + 1), LEFT, top - 14, small)
        for m, (number, end, *more) in enumerate(measures):
            begin = LEFT + 60 + m * wide
            for n in range(4):
                x = round(begin + 20 + n * (wide - 40) / 4)
                if 'rest' in more:
                    if n == 0: cv2.rectangle(image, (x, top + 20), (x + 90, top + 28), 30, -1)
                    if n == 0: symbols.append(EncodedSymbol('rest_8m', (x + 45, 0)))
                    continue
                cv2.ellipse(image, (x, top + 24), (7, 5), 0, 0, 360, 30, -1)
                symbols.append(EncodedSymbol('note_4', (x, 0)))
                if 'fingers' in more: text(str(n + 1), x - 5, top - 12, small)
            if number: text(number, *((LEFT - 70, top + 34) if before else (begin + (50 if 'rest' in more else 12), top - 30)), size)
            if 'dashes' in more:
                for x in range(round(begin + 45), round(begin + wide - 20), 22): cv2.line(image, (x, top - 44), (x + 11, top - 44), 40, 2)
            if 'read as an 8va' in more or 'dashes' in more: symbols.insert(-4, EncodedSymbol('octaveShift_8va', (begin + 20, 0)))
            cv2.line(image, (round(begin + wide - 6), top), (round(begin + wide - 6), top + 48), 40, 2)
            symbols.append(EncodedSymbol(end, (begin + wide - 6, 0)))
            bars += 1
        grid = [types.SimpleNamespace(x=float(x), y=[top + k * UNIT for k in range(5)]) for x in range(LEFT, RIGHT + 1, 10)]
        staff = types.SimpleNamespace(grid=grid, is_grandstaff=False, average_unit_size=float(UNIT), symbols=[])
        of = types.SimpleNamespace(staff=staff)
        for symbol in symbols: symbol.melodraft_of = of
        rows.append([(staff, symbols)])
    def read(strip, tokens, reader):
        for token in tokens:
            x, y = (token.center - exercises.BEFORE) * UNIT + LEFT, (token.bottom - exercises.ABOVE) * UNIT + GAP * (state['row'] + 1)
            near = [t for a, b, t in drawn if a - 8 <= x <= a + 60 and abs(b - y) < 8]
            token.slots = np.full((3, 11), 0.0)
            if near and near[0]:
                for slot, digit in zip(token.slots, near[0].rjust(3)): slot[0 if digit == ' ' else int(digit) + 1] = 1
                if token.fits(int(near[0])): token.value, token.sure = int(near[0]), 1.0
        state['row'] += 1
    state = {'row': 0}
    exercises._read = read
    image = cv2.GaussianBlur(image + np.random.default_rng(1).normal(0, 4, image.shape), (3, 3), 0).clip(0, 255).astype(np.uint8)
    numbers, others = exercises.find_numbers(rows, image)
    signs = [s.rhythm for s in [*exercises.signs_of_numbers(numbers), *others]]
    exercises.put_numbers(numbers)
    return ' / '.join(' '.join(getattr(s, 'melodraft_number', 'x') if s.rhythm == 'note_4' else '|' if 'bar' in s.rhythm.lower() or 'repeat' in s.rhythm else '~'
        for s in row[0][1][1:] if s.rhythm != 'octaveShift_8va').replace('x x x', '').replace('  ', ' ') for row in rows), signs
B, R = 'barline', 'repeatEndStart'
one = lambda number, *more: [(number, B, *more), ('', R)]
def sign(kind, beats, read=100.0):
    image, top = np.full((160, 200), 225, np.uint8), 50
    for k in range(5): cv2.line(image, (10, top + k * UNIT), (190, top + k * UNIT), 60, 1)
    if kind == 'digits':
        for y in (top + 23, top + 47): cv2.putText(image, str(beats), (90, y), cv2.FONT_HERSHEY_SIMPLEX, 0.95, 30, 4, cv2.LINE_AA)
    else: cv2.ellipse(image, (100, top + 24), (12, 11), 0, 40, 320, 30, 5)
    if kind == 'cut': cv2.line(image, (100, top - 2), (100, top + 50), 30, 2)
    staff = types.SimpleNamespace(grid=[types.SimpleNamespace(x=float(x), y=[top + k * UNIT for k in range(5)]) for x in range(10, 191, 10)])
    return exercises.time_sign(cv2.GaussianBlur(image, (3, 3), 0).astype(np.uint8), read, staff, beats, beats)
print(json.dumps({
    'several in a line': page([[('1', R), ('2', B), ('', R), ('3', R)], [('4', B), ('', R), ('5', R)]]),
    'one in each line': page([one('9'), one('10'), one('11')]),
    'with a dot, before the staff': page([one('7.'), one('8.'), one('9.')], before=True),
    'badly read': page([one('12'), one('13>'), one('14'), one('15>'), one('16>'), one('17')]),
    'one read as another': page([one('3'), one('4>1'), one('5'), one('6')]),
    'one not found': page([one('1'), one('2'), one(''), one('4'), one('5')]),
    'beside other numbers': page([one('1', 'fingers'), one('2', 'fingers'), one('3')], numbered=True),
    'read as an 8va': page([one('7'), one('8', 'read as an 8va'), one('9')]),
    'an 8va': page([one('7'), one('', 'dashes'), one('8')]),
    'a second ending as an 8va': page([[('', B), ('2', B, 'read as an 8va')], [('', B), ('8', B, 'read as an 8va')]]),
    'measure numbers': page([[('', B), ('', B)]] * 5, numbered=True),
    'measure numbers, a measure in each line': page([[('', B)]] * 6, numbered=True),
    'fingerings': page([[('', B, 'fingers'), ('', B, 'fingers')]] * 3),
    'the numbers of rests': page([[('2', B, 'rest'), ('', B)], [('3', B, 'rest'), ('', B)], [('4', B, 'rest'), ('', B)]]),
    'signs': [sign('C', 4), sign('digits', 4), sign('cut', 2), sign('digits', 2), sign('C', 3)],
    'signs read beside them': [sign(kind, beats, 100 + aside * UNIT) for kind, beats in (('C', 4), ('digits', 4), ('cut', 2), ('digits', 2)) for aside in (1.5, 2.3)],
}))
`;

// (a computer without Python, NumPy or OpenCV skips these)
const local = process.platform === 'win32' ? '.cache/conversao/py/Scripts/python.exe' : '.cache/conversao/py/bin/python';
const python = [local, process.platform === 'win32' ? 'python' : 'python3'].find((p) => (p !== local || existsSync(p)) && spawnSync(p, ['-c', 'import numpy, cv2']).status === 0);

describe.skipIf(!python)('a book of exercises', () => {
  const got = python ? JSON.parse(execFileSync(python, ['-X', 'utf8', '-c', SCRIPT], { encoding: 'utf8' })) : ({} as never);
  const numbers = (page: string): string => got[page][0];

  it('has the number of each exercise over its first note', () => {
    expect(numbers('several in a line')).toBe('1 | 2 | x | 3 | / 4 | x | 5 |');
    expect(numbers('one in each line')).toBe('9 | x | / 10 | x | / 11 | x |');
    expect(numbers('with a dot, before the staff')).toBe('7. | x | / 8. | x | / 9. | x |');
    expect(numbers('beside other numbers')).toBe('1 | x | / 2 | x | / 3 | x |');
  });

  it('tells a number that could not be read by the others', () => {
    expect(numbers('badly read')).toBe('12 | x | / 13 | x | / 14 | x | / 15 | x | / 16 | x | / 17 | x |');
    expect(numbers('one read as another')).toBe('3 | x | / 4 | x | / 5 | x | / 6 | x |');
    expect(numbers('one not found')).toBe('1 | x | / 2 | x | /  x | x | / 4 | x | / 5 | x |');
  });

  it('says which 8va sign is only a number', () => {
    expect(got['read as an 8va']).toEqual(['7 | x | / 8 | x | / 9 | x |', ['octaveShift_8va']]);
    expect(got['an 8va'][1]).toEqual([]);
    expect(got['a second ending as an 8va'][1]).toEqual(['octaveShift_8va']);
  });

  it.each(['measure numbers', 'measure numbers, a measure in each line', 'fingerings', 'the numbers of rests'])('takes no other number for one: %s', (page) => {
    expect(numbers(page)).not.toMatch(/\d/);
  });

  it('tells a time signature printed as a C from its digits', () => {
    expect(got.signs).toEqual(['common', '', 'cut', '', '']);
    expect(got['signs read beside them']).toEqual(['common', 'common', '', '', 'cut', 'cut', '', '']);
  });
});
