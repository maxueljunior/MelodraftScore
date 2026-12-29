// Item L44: the staffs of a system keep the same measures, and the two hands of a piano without a brace are one part
// (tools/leve/conversao/servico/homr_patch.py, STAFFS_TOGETHER, the same code on the service and in the browser), run by
// Python on systems drawn here, with what homr read of them.
import { execFileSync, spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const SCRIPT = `
import json, sys, types
import cv2
import numpy as np
sys.path.insert(0, 'tools/leve/conversao/servico')
sys.dont_write_bytecode = True
import homr_patch

class BarLine:
    def __init__(self, x): self.center = (float(x), 0.0)
class Staff:
    def __init__(self, grid, symbols, grand=False):
        self.grid, self.symbols, self.is_grandstaff, self.average_unit_size = grid, symbols, grand, float(UNIT)
    def get_at(self, x): return min(self.grid, key=lambda p: abs(p.x - x))
class MultiStaff:
    def __init__(self, staffs, connections, certain=False): self.staffs, self.connections, self.certain = staffs, connections, certain
def merge(a, b):
    return Staff([types.SimpleNamespace(x=p.x, y=[*p.y, *q.y]) for p, q in zip(a.grid, b.grid)], [*a.symbols, *b.symbols], True)
class EncodedSymbol:
    def __init__(self, rhythm, pitch='.', lift='.', articulation='.', slur='.', position='.', coordinates=None):
        self.rhythm, self.position, self.coordinates = rhythm, position, coordinates
said = []
def module(name, **names):
    sys.modules[name] = types.ModuleType(name)
    vars(sys.modules[name]).update(names)
for name in ('homr', 'homr.transformer'): module(name)
module('homr.model', BarLine=BarLine, MultiStaff=MultiStaff, Staff=Staff)
module('homr.simple_logging', eprint=lambda *words: said.append(' '.join(map(str, words))))
module('homr.staff_relations', _merge_grand_staff=merge)
module('homr.transformer.vocabulary', EncodedSymbol=EncodedSymbol)
module('homr.type_definitions', NDArray=np.ndarray)
module('homr.long_rests', long_rest=lambda count, grand: [EncodedSymbol(f'rest_{count}m')] if count > 1 else [EncodedSymbol('measureRest'), *([EncodedSymbol('chord'), EncodedSymbol('measureRest')] if grand else [])])
together = types.ModuleType('homr.staffs_together')
exec(homr_patch.STAFFS_TOGETHER, vars(together))

UNIT, LEFT, GAP = 12, 60, 80
LINES = [400, 720, 1060, 1400]
# A system on old paper: what each staff has in each measure ('x' notes, 'o' a whole note, '-' a rest, ' ' nothing at all),
# the pairs of staffs whose bar lines are joined, and how much the page leans
def system(rows, joined=(), tilt=0.0, top=60, image=None, lines=LINES, clef_at_end=()):
    height = top + len(rows) * (4 * UNIT + GAP) + 80
    page = np.full((height, 1460), 205.0) if image is None else image
    staffs, y = [], lambda i, x: top + i * (4 * UNIT + GAP) + tilt * x
    for i, row in enumerate(rows):
        for k in range(5): cv2.line(page, (LEFT, round(y(i, LEFT)) + k * UNIT), (lines[-1], round(y(i, lines[-1])) + k * UNIT), 70, 1)
        down = 4 * UNIT + (GAP if i in joined else 0)
        for x in lines: cv2.line(page, (x, round(y(i, x))), (x - round(tilt * down), round(y(i, x)) + down), 50, 2)
        cv2.ellipse(page, (LEFT + 25, round(y(i, 85)) + 26), (9, 24), 0, 0, 360, 40, 3)
        for k, what in enumerate(row):
            begin, end = (LEFT + 50 if k == 0 else lines[k - 1]), lines[k]
            for n in range({'x': 4, 'o': 1}.get(what, 0)):
                at = begin + 40 + n * (end - begin - 60) // 4
                cv2.ellipse(page, (at, round(y(i, at)) + 3 * UNIT - UNIT // 2 - n * UNIT // 2), (8, 6), 0, 0, 360, 40, 2 if what == 'o' else -1)
                if what == 'x': cv2.line(page, (at + 7, round(y(i, at)) + 30), (at + 7, round(y(i, at)) - 8), 40, 2)
            if what == '-': cv2.rectangle(page, ((begin + end) // 2 - 9, round(y(i, end)) + UNIT), ((begin + end) // 2 + 9, round(y(i, end)) + UNIT + 6), 40, -1)
            if (i, k) in clef_at_end: cv2.ellipse(page, (end - 22, round(y(i, end)) + 24), (7, 22), 0, 0, 360, 40, 3)
        grid = [types.SimpleNamespace(x=float(x), y=[y(i, x) + k * UNIT for k in range(5)]) for x in range(LEFT, lines[-1] + 1, 10)]
        staffs.append(Staff(grid, [BarLine(x) for x in lines]))
    return staffs, page
def finish(page): return cv2.GaussianBlur(page + np.random.default_rng(1).normal(0, 5, page.shape), (3, 3), 0).clip(0, 255).astype(np.uint8)

# What homr read of a staff: the measures as in system(), a blank one as homr has it: '|', a bar line and nothing before
# it, or '', nothing at all; 'xx' is two measures read as one; '8', a rest of 8 measures, and 'r', one of one (item L44b)
def reading(staff, row, places, first=('clef_G2', 'timeSignature/4'), lines=LINES):
    of, result = types.SimpleNamespace(staff=staff), [EncodedSymbol(s, coordinates=(LEFT + 25 + 10 * i, 80)) for i, s in enumerate(first)]
    for what, k in zip(row, places):
        begin, end = (LEFT + 50 if k == 0 else lines[k - 1]), lines[k]
        if what == '': continue
        for n in range({'x': 4, 'o': 1, '-': 1, '8': 1, 'r': 1}.get(what, 0)):
            result.append(EncodedSymbol({'x': 'note_4', 'o': 'note_1', '-': 'rest_1', '8': 'rest_8m', 'r': 'measureRest'}[what], coordinates=(begin + 40 + n * (end - begin - 60) // 4, 80)))
        result.append(EncodedSymbol('barline', coordinates=(end - 30, 80)))
    for s in result: s.melodraft_of = of
    return result
def words(symbols):
    text = ' '.join('notes' if s.rhythm.startswith(('note', 'rest_')) and not s.rhythm.endswith('m') else '|' if s.rhythm == 'barline' else s.rhythm for s in symbols)
    while 'notes notes' in text: text = text.replace('notes notes', 'notes')
    return text
def fill(printed, read, grand=False, places=range(4), **more):
    del said[:]
    staffs, page = system(printed, **more)
    readings = [reading(s, r, places if len(r) > 4 else range(4)) for s, r in zip(staffs, read)]
    if grand: staffs, readings = [*staffs[:-2], merge(*staffs[-2:])], readings[:-1]
    together.fill_blank_measures([list(zip(staffs, readings))], finish(page))
    return [words(r) for r in readings]
def join(*rows, **more):
    del said[:]
    height, page, all_staffs = 0, np.full((1500, 1460), 205.0), []
    for printed, joined in rows:
        staffs, _ = system(printed, joined, top=60 + height, image=page, **more)
        height += len(printed) * (4 * UNIT + GAP) + 60
        all_staffs.append(MultiStaff(staffs, []))
    return [[2 if s.is_grandstaff else 1 for s in row.staffs] for row in together.join_piano_hands(all_staffs, finish(page))]
x = 'xxxx'
print(json.dumps({
    'blank, two bar lines': fill([x, 'xx x', x], [x, 'xx|x', x]),
    'blank, one bar line': fill([x, 'xx x', x], [x, ('x', 'x', '', 'x'), x]),
    'blank first': fill([x, ' xxx'], [x, ('', 'x', 'x', 'x')]),
    'blank last': fill([x, 'xxx '], [x, ('x', 'x', 'x', '')]),
    'two blanks': fill([x, 'x  x', x], [x, ('x', '', '|', 'x'), x]),
    'blank, a clef at its end': fill([x, 'xx x', x], [x, ('x', 'x', '', 'x'), x], clef_at_end=((1, 2),)),
    'leaning': fill([x, 'x xx', x], [x, ('x', '', 'x', 'x'), x], tilt=0.04),
    'the blank hands of a piano': fill([x, 'xx x', 'xx x'], [x, ('x', 'x', '', 'x'), x], grand=True),
    'each staff blank somewhere': fill([' xxx', 'xxx '], [('', 'x', 'x', 'x'), ('x', 'x', 'x', '')]),
    'rests printed': fill([x, 'xx-x', x], [x, 'xx-x', x]),
    'a note not read': fill([x, 'xxxx', x], [x, ('x', 'x', '', 'x'), x]),
    'a whole note not read': fill([x, 'xxox', x], [x, ('x', 'x', '', 'x'), x]),
    'a false bar line': fill([x, x, x], [x, 'xx|xx', x], places=(0, 1, 1, 2, 3)),
    'a bar line too many in another staff': fill([x, 'xx x', x], [x, ('x', 'x', '', 'x'), 'xxoxx'], places=(0, 1, 1, 2, 3)),
    'all blank there': fill(['xx x', 'xx x'], [('x', 'x', '', 'x'), ('x', 'x', '', 'x')]),
    'a long rest with its number in one staff': fill(['xx-x', 'xx-x'], ['xx8x', 'xxrx']),
    'a long rest where another staff plays': fill([x, 'xx-x'], [x, 'xx8x']),
    'a long rest and a blank': fill(['xx-x', 'xx x'], ['xx8x', ('x', 'x', '', 'x')]),
    'one staff': fill(['xx x'], ['xx|x']),
    'piano': join(([x] * 4, (2,)), ([x] * 4, (2,))),
    'piano, leaning': join(([x] * 4, (2,)), tilt=0.03),
    'voices': join(([x] * 4, ())),
    'strings': join(([x] * 4, (0, 1, 2))),
    'choir in pairs': join(([x] * 4, (0, 2))),
    'two staffs': join(([x] * 2, (0,))),
    'a voice hidden in one system': join(([x] * 3, (1,)), ([x] * 2, (0,))),
    'other bars in one system': join(([x] * 3, (1,)), ([x] * 3, (0, 1))),
}))
`;

const python = process.platform === 'win32' ? 'python' : 'python3';
// (a computer without Python, NumPy or OpenCV skips these)
const missing = spawnSync(python, ['-c', 'import numpy, cv2']).status !== 0;

describe.skipIf(missing)('the staffs of a system', () => {
  const got = missing
    ? ({} as never)
    : JSON.parse(execFileSync(python, ['-X', 'utf8', '-c', SCRIPT], { encoding: 'utf8' }));
  const four = 'clef_G2 timeSignature/4 notes | notes | notes | notes |';
  const blank = (...places: number[]) =>
    `clef_G2 timeSignature/4 ${[0, 1, 2, 3].map((k) => (places.includes(k) ? 'measureRest |' : 'notes |')).join(' ')}`;

  it('get a rest in the measure one of them has blank, where it is', () => {
    expect(got['blank, two bar lines']).toEqual([four, blank(2), four]);
    expect(got['blank, one bar line']).toEqual([four, blank(2), four]);
    expect(got['blank first']).toEqual([four, blank(0)]);
    expect(got['blank last']).toEqual([four, blank(3)]);
    expect(got['two blanks']).toEqual([four, blank(1, 2), four]);
    expect(got['blank, a clef at its end']).toEqual([four, blank(2), four]);
    expect(got.leaning).toEqual([four, blank(1), four]);
    expect(got['the blank hands of a piano']).toEqual([
      four,
      'clef_G2 timeSignature/4 notes | notes | measureRest chord measureRest | notes |',
    ]);
    expect(got['a bar line too many in another staff'].slice(0, 2)).toEqual([four, blank(2)]);
    // (a lone whole note homr did not read: a rest there still keeps the rest of the staff in its place)
    expect(got['a whole note not read']).toEqual([four, blank(2), four]);
    expect(got['each staff blank somewhere']).toEqual([blank(0), blank(3)]);
  });

  it('rest for as many measures as each other (item L44b)', () => {
    const long = 'clef_G2 timeSignature/4 notes | notes | rest_8m | notes |';
    expect(got['a long rest with its number in one staff']).toEqual([long, long]);
    expect(got['a long rest and a blank']).toEqual([long, long]);
    expect(got['a long rest where another staff plays']).toEqual([four, blank(2)]);
  });

  it('stay as they were read in every other case', () => {
    const three = 'clef_G2 timeSignature/4 notes | notes | notes |';
    expect(got['rests printed']).toEqual([four, four, four]);
    expect(got['a note not read']).toEqual([four, three, four]);
    expect(got['a false bar line']).toEqual([four, 'clef_G2 timeSignature/4 notes | notes | | notes | notes |', four]);
    expect(got['all blank there']).toEqual([three, three]);
    expect(got['one staff']).toEqual(['clef_G2 timeSignature/4 notes | notes | | notes |']);
  });

  it('are a piano when the bar lines go through the last two and no others', () => {
    expect(got.piano).toEqual([[1, 1, 2], [1, 1, 2]]);
    expect(got['piano, leaning']).toEqual([[1, 1, 2]]);
    expect(got['a voice hidden in one system']).toEqual([[1, 2], [2]]);
    expect(got.voices).toEqual([[1, 1, 1, 1]]);
    expect(got.strings).toEqual([[1, 1, 1, 1]]);
    expect(got['choir in pairs']).toEqual([[1, 1, 1, 1]]);
    expect(got['two staffs']).toEqual([[1, 1]]);
    expect(got['other bars in one system']).toEqual([[1, 1, 1], [1, 1, 1]]);
  });
});
