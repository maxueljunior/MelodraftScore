// Item L44b: the rests of many measures (tools/leve/conversao/servico/homr_patch.py, LONG_RESTS, the same code on the
// service and in the browser), run by Python on staffs drawn here, with what homr read of them.
import { execFileSync, spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const SCRIPT = `
import json, sys, types
import cv2
import numpy as np
sys.path.insert(0, 'tools/leve/conversao/servico')
sys.dont_write_bytecode = True
import homr_patch

UNIT, TOP, GAP = 10, 90, 100
class StaffLines:
    def __init__(self, top, unit): self.top, self.unit = top, unit
    middle = property(lambda self: self.top + 2 * self.unit)
    bottom = property(lambda self: self.top + 4 * self.unit)
class EncodedSymbol:
    def __init__(self, rhythm, pitch='.', lift='.', articulation='.', slur='.', position='.', coordinates=None):
        self.rhythm, self.position, self.coordinates = rhythm, position, coordinates
# The numbers are drawn as blocks a quarter of their height wide for each measure, for a reader that knows only those
class Reader:
    def read(self, crops): return [self.one(crop) for crop in crops]
    def one(self, crop):
        ys, xs = np.nonzero(crop[: 3 * UNIT] < 110)
        if len(xs) < 40: return types.SimpleNamespace(count=None, probability_count=0.0)
        w, h = np.ptp(xs) + 1, np.ptp(ys) + 1
        whole = len(xs) > 0.8 * w * h
        return types.SimpleNamespace(count=round(4 * w / h) if whole else None, probability_count=1.0 if whole else 0.3)
def crop_at(gray, x, lines):
    page = np.full((400, 1600), 255, np.uint8)
    page[50 : 50 + len(gray), 50 : 50 + gray.shape[1]] = gray
    y, x = 50 + round(lines.top - 3 * lines.unit), 50 + round(x)
    return page[y : y + 4 * UNIT, x - 3 * UNIT : x + 3 * UNIT]
said = []
def module(name, **names):
    sys.modules[name] = types.ModuleType(name)
    vars(sys.modules[name]).update(names)
    return sys.modules[name]
for name in ('homr', 'homr.transformer'): module(name)
module('homr.model', Staff=object)
module('homr.simple_logging', eprint=lambda *words: said.append(' '.join(map(str, words))))
module('homr.transformer.vocabulary', EncodedSymbol=EncodedSymbol, nonote='.')
module('homr.type_definitions', NDArray=np.ndarray)
numbers = module('homr.number_recognition', StaffLines=StaffLines, NumberReader=Reader, crop_at=crop_at, _get_reader=Reader,
    _symbol_x=lambda s: None if s.coordinates is None else float(s.coordinates[0]))
sys.modules['homr'].number_recognition = numbers
rests = types.ModuleType('homr.long_rests')
exec(homr_patch.LONG_RESTS, vars(rests))

# A staff, or the two of a piano, of measures: 'x' notes, a number for a thick bar, ('old', number) for the old signs
# (and another number over them); a number written as text is drawn hollow, and can't be read
def staff(measures, lines, grand=False, wave=0):
    page = np.full((256, 1280), 215.0)
    tops = [TOP - 50, TOP - 50 + GAP] if grand else [TOP]
    y = lambda top, x: top + round(wave * np.sin(x / 150))
    for i, top in enumerate(tops):
        for k in range(5):
            for x in range(20, lines[-1]): page[y(top, x) + k * UNIT, x] = 60
        for x in lines: cv2.line(page, (x, y(top, x)), (x, y(top, x) + 4 * UNIT), 40, 2)
        for k, what in enumerate(measures):
            begin, end = (90 if k == 0 else lines[k - 1]), lines[k]
            middle = (begin + end) // 2
            if what == 'x':
                for x in range(begin + 25, end - 15, 50):
                    cv2.ellipse(page, (x, y(top, x) + 25), (7, 5), 0, 0, 360, 30, -1)
                    cv2.line(page, (x + 6, y(top, x) + 24), (x + 6, y(top, x) - 6), 30, 2)
                continue
            old, signed, count = (*what, what[1])[:3] if isinstance(what, tuple) else (None, None, what)
            if old:
                signs = [4] * (signed // 4) + [2] * (signed % 4 // 2) + [1] * (signed % 2)
                at = middle - 7 * len(signs) + 4
                for sign in signs:
                    cv2.rectangle(page, (at, y(top, at) + UNIT), (at + (10 if sign == 1 else 5), y(top, at) + UNIT + {4: 20, 2: 10, 1: 5}[sign]), 30, -1)
                    at += 14
            else:
                cv2.rectangle(page, (begin + 12, y(top, middle) + 17), (end - 12, y(top, middle) + 23), 30, -1)
                for x in (begin + 12, end - 12): cv2.line(page, (x, y(top, middle) + UNIT), (x, y(top, middle) + 3 * UNIT), 30, 2)
            if i: continue
            bottom = top + 4 * UNIT + 42 if grand else y(top, middle) - 4
            wide = int(5 * int(count))
            cv2.rectangle(page, (middle - wide // 2, bottom - 20), (middle - wide // 2 + wide, bottom), 30, 2 if isinstance(count, str) else -1)
    page = cv2.GaussianBlur(page + np.random.default_rng(1).normal(0, 4, page.shape), (3, 3), 0).clip(0, 255).astype(np.uint8)
    ys = [top + k * UNIT for top in tops for k in range(5)]
    grid = [types.SimpleNamespace(x=float(x), y=ys) for x in range(20, lines[-1], 10)]
    return page, types.SimpleNamespace(grid=grid, is_grandstaff=grand)
# What homr read: 'x' notes, '?' one it is not sure of, '|' a bar line it saw, and any other word as it is
def reading(words):
    result = [EncodedSymbol('clef_G2', coordinates=(40, 110)), EncodedSymbol('timeSignature/4', coordinates=(60, 110))]
    for word in words:
        rhythm, _, at = word.partition('@')
        result.append(EncodedSymbol({'x': 'note_4', '?': 'note_4', '|': 'barline'}.get(rhythm, rhythm), coordinates=(float(at), 110)))
        result[-1].melodraft_sure = [0.1 if rhythm == '?' else 0.99] * 4
    return result
def words(symbols): return ' '.join({'note_4': 'x', 'barline': '|'}.get(s.rhythm, s.rhythm) + ('?' if hasattr(s, 'melodraft_unread') else '') for s in symbols[2:])
def count(measures, lines, read, **more):
    page, of = staff(measures, lines, **more)
    return words(rests.count_long_rests(page, reading(read), of))
def paint(measures, lines, **more):
    page, of = staff(measures, lines, **more)
    image = rests.with_thick_bars(page, of)
    return None if image is page else [r.count for r in rests.find_long_rests(image, of)]
L = [330, 600, 900, 1200]
print(json.dumps({
    'read as a guess': count(['x', 8, 'x', 3], L, ['x@200', '|@330', 'rest_10m@460', '|@600', 'x@750', '|@900', 'rest_2m@1050', '|@1200']),
    'one measure': count(['x', 8, 'x', 3], L, ['x@200', '|@330', 'measureRest@460', '|@600', 'x@750', '|@900', 'rest_1@1050', '|@1200']),
    'a bar line lost': count(['x', 8, 5, 'x'], L, ['x@200', '|@330', 'rest_10m@460', '|@900', 'x@1000', '|@1200']),
    'the bar line of its measure lost': count(['x', 8, 'x', 'x'], L, ['x@200', '|@330', 'rest_10m@460', 'x@750', '|@900', 'x@1000', '|@1200']),
    'not read at all': count(['x', 8, 'x', 'x'], L, ['x@200', '|@330', 'x@750', '|@900', 'x@1000', '|@1200']),
    'read as a note after a bar line': count([8, 'x', 'x', 'x'], L, ['doublebarline@170', '?@200', '|@280', 'x@460', '|@600', 'x@750', '|@900', 'x@1050', '|@1200']),
    'a note said to be in the bar': count([8, 'x', 'x', 'x'], L, ['rest_10m@200', '|@330', 'x@230', '|@600', 'x@750', '|@900', 'x@1050', '|@1200']),
    'first and last': count([9, 'x', 'x', 4], L, ['rest_10m@200', '|@330', 'x@460', '|@600', 'x@750', '|@900', '|@1200']),
    'a piano': count(['x', 6, 'x', 3], L, ['x@200', '|@330', 'rest_10m@460', '|@600', 'x@750', '|@900', 'rest_10m@1050', '|@1200'], grand=True),
    'a piano, not read': count(['x', '6', 'x', 3], L, ['x@200', '|@330', 'rest_10m@460', '|@600', 'x@750', '|@900', 'rest_10m@1050', '|@1200'], grand=True),
    'without a number': count(['x', '6', 'x', 'x'], L, ['x@200', '|@330', 'measureRest@460', '|@600', 'x@750', '|@900', 'x@1050', '|@1200']),
    'a rest beside a beam': count(['x', 'x', '6', 'x'], L, ['x@200', '|@330', 'rest_1@460', '|@600', 'x@1050', '|@1200']),
    'music only': count(['x', 'x', 'x', 'x'], L, ['x@200', '|@330', 'x@460', '|@600', 'x@750', '|@900', 'x@1050', '|@1200']),
    'old': paint(['x', ('old', 2), ('old', 7), ('old', 8)], L),
    'old, on a wavy staff': paint([('old', 4), ('old', 3), 'x', ('old', 6)], L, wave=4),
    'old, another number': paint(['x', ('old', 3, 5), 'x', 'x'], L),
    'nothing old': paint(['x', 8, 'x', 3], L),
}))
`;

const python = process.platform === 'win32' ? 'python' : 'python3';
// (a computer without Python, NumPy or OpenCV skips these)
const missing = spawnSync(python, ['-c', 'import numpy, cv2']).status !== 0;

describe.skipIf(missing)('a rest of many measures', () => {
  const got = missing ? ({} as never) : JSON.parse(execFileSync(python, ['-X', 'utf8', '-c', SCRIPT], { encoding: 'utf8' }));

  it('lasts what the number over it says', () => {
    expect(got['read as a guess']).toBe('x | rest_8m | x | rest_3m |');
    expect(got['one measure']).toBe('x | rest_8m | x | rest_3m |');
    expect(got['first and last']).toBe('rest_9m | x | x | rest_4m |');
    expect(got['a piano']).toBe('x | rest_6m | x | rest_3m |');
  });

  it('is in its place where a bar line, or the rest itself, was not read', () => {
    expect(got['a bar line lost']).toBe('x | rest_8m | rest_5m | x |');
    expect(got['the bar line of its measure lost']).toBe('x | rest_8m | x | x |');
    expect(got['not read at all']).toBe('x | rest_8m | x | x |');
    expect(got['read as a note after a bar line']).toBe('rest_8m | x | x | x |');
    expect(got['a note said to be in the bar']).toBe('rest_8m | x | x | x |');
  });

  it('is one measure, and says so, where its number can’t be read', () => {
    expect(got['a piano, not read']).toBe('x | measureRest? chord measureRest | x | rest_3m |');
    expect(got['without a number']).toBe('x | measureRest? | x | x |');
    expect(got['a rest beside a beam']).toBe('x | rest_1 | x |');
    expect(got['music only']).toBe('x | x | x | x |');
  });

  it('of the old style is drawn as a thick bar for the transformer, if its number says the same', () => {
    expect(got.old).toEqual([2, 7, 8]);
    expect(got['old, on a wavy staff']).toEqual([4, 3, 6]);
    expect(got['old, another number']).toBeNull();
    expect(got['nothing old']).toBeNull();
  });
});
