// Item L23w2: which staff homr found twice, by where its lines are and not by the box around it
// (tools/leve/conversao/servico/homr_patch.py, SAME_STAFF, the same code on the service and in the browser), run by Python
// on staffs made here of plain numbers.
import { execFileSync, spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const SCRIPT = `
import json, sys, types
import numpy as np
sys.path.insert(0, 'tools/leve/conversao/servico')
sys.dont_write_bytecode = True
import homr_patch
UNIT = 16
class Line:
    def __init__(self, parts): self.parts = parts
    def get_at(self, x):
        for a, b, y, slope in self.parts:
            if a <= x <= b: return types.SimpleNamespace(get_center_extrapolated=lambda at, a=a, y=y, slope=slope: y + slope * (at - a))
class RawStaff:
    """five lines from x to x at y; a jump: (from, to, how far down) of its last line"""
    def __init__(self, name, left, right, y, anchors=8, jump=None, slope=0.0, lines=None):
        self.name, self.min_x, self.max_x = name, left, right
        self.anchors = [types.SimpleNamespace(average_unit_size=float(UNIT))] * anchors
        self.lines = lines or [Line([(left, right, y + k * UNIT, slope)]) for k in range(5)]
        if jump:
            a, b, down = jump
            self.lines[4] = Line([(left, a, y + 4 * UNIT, 0), (a, b, y + 4 * UNIT + down, 0), (b, right, y + 4 * UNIT, 0)])
        ends = [q + s * d for line in self.lines for a, b, q, s in line.parts for d in (0, b - a)]
        self.top, self.bottom = min(ends), max(ends)
    def is_overlapping(self, other):
        return self.min_x <= other.max_x and other.min_x <= self.max_x and self.top <= other.bottom and other.top <= self.bottom
    def merge(self, other):
        lines = [Line(a.parts + b.parts) for a, b in zip(self.lines, other.lines)]
        return RawStaff(self.name + '+' + other.name, min(self.min_x, other.min_x), max(self.max_x, other.max_x), 0, len(self.anchors) + len(other.anchors), lines=lines)
class StaffPoint:
    def __init__(self, x, y, angle): self.x, self.y, self.angle = float(x), y, angle
class Staff:
    def __init__(self, grid): self.grid, self.min_x, self.max_x, self.average_unit_size = grid, grid[0].x, grid[-1].x, UNIT
names = {'Staff': Staff, 'StaffPoint': StaffPoint, 'np': np, 'NDArray': np.ndarray, 'RawStaff': RawStaff, 'eprint': lambda *a: None}
exec('from __future__ import annotations\\n' + homr_patch.SAME_STAFF, names)
left = lambda *staffs: sorted(s.name for s in names['remove_duplicate_staffs'](list(staffs)))
def reach(begins):
    """the ends, and the middle line at the left one, of a staff of slope 0.1 kept beside others that go from 100 to 1700"""
    raw = RawStaff('a', begins, 1700, 100); raw.beside = [100.0, 1700.0]
    grid = [StaffPoint(x, [100 + 0.1 * x + k * UNIT for k in range(5)], 0) for x in range(begins, 1701, 10)]
    made = names['as_long_as_beside'](Staff(grid), raw)
    return [made.min_x, made.max_x, round(made.grid[0].y[2])]
print(json.dumps({
    # a line of the first jumps into the second one: both are there
    'jump': left(RawStaff('a', 100, 1700, 100, jump=(500, 540, 60)), RawStaff('b', 100, 1700, 220)),
    # the same between two others, which is how homr lost it whatever it had
    'between': left(RawStaff('a', 100, 1700, 100, jump=(500, 540, 60)), RawStaff('c', 100, 1700, 340, 5), RawStaff('b', 100, 1700, 220, 20, jump=(900, 940, 60))),
    'twice': left(RawStaff('a', 100, 1700, 100, 5), RawStaff('b', 100, 1700, 101, 9)),
    'shifted': left(RawStaff('a', 100, 1700, 100, 9), RawStaff('b', 100, 1700, 100 + UNIT, 5)),
    'through': left(RawStaff('a', 100, 1700, 100, 9), RawStaff('b', 100, 1700, 100 + 4 * UNIT, 8)),
    'pieces': left(RawStaff('a', 100, 1200, 100, 9), RawStaff('b', 1190, 1700, 100, 3)),
    'longer': left(RawStaff('a', 100, 1200, 100, 9), RawStaff('b', 100, 1700, 100, 3)),
    'tilted': left(RawStaff('a', 100, 900, 100, 9, slope=0.15), RawStaff('b', 890, 1700, 100 + 790 * 0.15, 3, slope=0.15)),
    'diagram': left(RawStaff('a', 100, 1700, 220, 24), RawStaff('b', 900, 1300, 100, 2, jump=(1000, 1040, 80))),
    # two pieces at the ends, and a third over both: one staff, whichever has the most
    'three': left(RawStaff('a', 100, 600, 100, 2), RawStaff('b', 1100, 1700, 100, 1), RawStaff('c', 500, 1250, 100, 9)),
    # a staff that begins after its clef goes back to where the ones beside it begin; one that lacks a lot does not
    'reach': reach(180),
    'far': reach(600),
}))
`;

const python = process.platform === 'win32' ? 'python' : 'python3';
// (a computer without Python or NumPy skips these)
const missing = spawnSync(python, ['-c', 'import numpy']).status !== 0;

describe.skipIf(missing)('a staff homr found twice', () => {
  it('is told by its lines, so that a good staff stays and two pieces are one', () => {
    const left: Record<string, unknown[]> = JSON.parse(execFileSync(python, ['-X', 'utf8', '-c', SCRIPT], { encoding: 'utf8' }));
    expect(left).toEqual({
      jump: ['a', 'b'],
      between: ['a', 'b', 'c'],
      twice: ['b'],
      shifted: ['a'],
      through: ['a'],
      pieces: ['a+b'],
      longer: ['a+b'],
      tilted: ['a+b'],
      diagram: ['a'],
      three: ['b+a+c'],
      reach: [100, 1700, 142],
      far: [600, 1700, 192],
    });
  }, 30_000);
});
