// Item L61: the tablature under a staff is not read as a staff, and no staff is taken for a tablature
// (tools/leve/conversao/servico/homr_patch.py, TABLATURE, the same code on the service and in the browser), run by Python on
// pages drawn here.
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
def module(name, **names):
    sys.modules[name] = types.ModuleType(name)
    vars(sys.modules[name]).update(names)
class Point:
    def __init__(self, x, y): self.x, self.y = float(x), y
class Staff:
    """five lines, as homr finds them, from the first at y to the last"""
    def __init__(self, y, last):
        self.average_unit_size = (last - y) / 4
        self.grid = [Point(x, [y + k * self.average_unit_size for k in range(5)]) for x in range(100, 1801, 10)]
        self.min_x, self.max_x, self.min_y, self.max_y = 100, 1800, y, last
module('homr'); module('homr.model', Staff=Staff); module('homr.simple_logging', eprint=lambda *a: None); module('homr.type_definitions', NDArray=np.ndarray)
names = {}
exec(homr_patch.TABLATURE, names)

def page(rows, unit=14, tint=235):
    """rows: of each staff, how many lines it has, how far apart (in staff spaces), and what else there is"""
    sheet, staffs, y = np.full((400 + 260 * len(rows), 1900), tint, np.uint8), [], 200
    rng = np.random.default_rng(1)
    for many, apart, *more in rows:
        for line in range(many):
            pale = 'pale' in more and line == many - 1
            cv2.line(sheet, (100, round(y + line * apart * unit)), (1800, round(y + line * apart * unit)), 215 if pale else 40, 2)
        bottom = round(y + (many - 1) * apart * unit)
        for x in range(180, 1780, 60):
            at = round(y + rng.integers(0, many) * apart * unit)
            if 'staff' in more:  # notes, also over the staff and under it, with their own lines
                at = round(y + rng.integers(-4, 13) * unit / 2)
                for ledger in [*range(y - unit, at - 1, -unit), *range(bottom + unit, at + 1, unit)]: cv2.line(sheet, (x - 12, ledger), (x + 12, ledger), 40, 2)
                cv2.ellipse(sheet, (x, at), (9, 6), 0, 0, 360, 20, -1)
                cv2.line(sheet, (x + 8, at), (x + 8, at - 45), 20, 2)
            elif many > 1:
                cv2.rectangle(sheet, (x - 9, at - 8), (x + 9, at + 8), tint, -1)
                cv2.putText(sheet, str(x % 13), (x - 9, at + 7), cv2.FONT_HERSHEY_SIMPLEX, .55, 20, 2)
        for x in (100, 660, 1230, 1800): cv2.line(sheet, (x, y), (x, bottom), 40, 2)
        staffs.append(Staff(y, max(bottom, y + 4 * unit)))
        y += 260
    return cv2.cvtColor(sheet, cv2.COLOR_GRAY2BGR), staffs
def tabs(rows, crop=0, **how):
    sheet, staffs = page(rows, **how)
    if crop: sheet = sheet[:round(staffs[-1].max_y) - 10]  # (the image ends at the fourth line of the last staff)
    found = names['tablatures'](staffs, sheet)
    return [int(any(staff is one for one in found)) for staff in staffs]
STAFF = (5, 1, 'staff')
# the paint: the tablature and its stems go, the staff over it, its low notes and the staff under it stay
sheet, staffs = page([STAFF, (6, 1.5), STAFF])
tab, low = staffs[1], round(staffs[0].max_y + 3 * 14)
cv2.circle(sheet, (400, low), 6, (0, 0, 0), -1)
cv2.line(sheet, (500, round(tab.max_y) + 6), (500, round(tab.max_y) + 40), (0, 0, 0), 3)
gray = cv2.cvtColor(sheet, cv2.COLOR_BGR2GRAY)
painted = gray.copy()
names['paint_over']([tab], [staffs[0], staffs[2]], painted)
over, under = round(tab.min_y) - 28, round(staffs[2].min_y) - 42
# the clef: the reader says another one than the printed, and the staff is read again beginning with it
def clef(kind):
    sheet, staffs = page([(5, 1)], unit=20)
    sheet[:, :] = 235
    for k in range(5): cv2.line(sheet, (100, 200 + 20 * k), (1800, 200 + 20 * k), 40, 2)
    if kind == 'G': cv2.line(sheet, (150, 165), (150, 315), (20, 20, 20), 12); cv2.circle(sheet, (150, 260), 22, (20, 20, 20), 6)
    if kind == 'F': cv2.ellipse(sheet, (140, 222), (26, 22), 0, 180, 400, (20, 20, 20), 8); cv2.line(sheet, (160, 235), (135, 256), (20, 20, 20), 6)
    if kind == 'C': cv2.rectangle(sheet, (135, 200), (170, 280), (20, 20, 20), -1)
    staff = staffs[0]
    staff.is_grandstaff = False
    return sheet, staff
def read_as(kind, clef_read, notes=(4, 4), on_page=True):
    names['ON_PAGE'][0] = on_page
    reader = types.SimpleNamespace(melodraft_last='first', melodraft_clef=None)
    said = lambda name, many: [types.SimpleNamespace(rhythm=r) for r in [name, *['note_4'] * many]]
    def again():
        reader.melodraft_last = 'again'
        return said(reader.melodraft_clef, notes[1])
    result = names['with_printed_clef'](said(clef_read, notes[0]), *clef(kind), reader, again)
    return [result[0].rhythm, reader.melodraft_last, reader.melodraft_clef]
print(json.dumps({
    'clefs': [read_as('F', 'clef_G2'), read_as('F', 'clef_C4'), read_as('G', 'clef_F4')],
    'left': [read_as('F', 'clef_F4'), read_as('G', 'clef_G2'), read_as('C', 'clef_C3'), read_as('C', 'clef_G2'), read_as('F', 'clef_G2', (8, 2)), read_as('F', 'clef_G2', on_page=False)],
    'guitar': tabs([STAFF, (6, 1.5)] * 3), 'bass': tabs([STAFF, (4, 1.5)] * 3), 'close': tabs([STAFF, (6, 1)] * 3), 'seven': tabs([STAFF, (7, 1.2)] * 2),
    'alone': tabs([(6, 1.5)] * 3), 'alone, four': tabs([(4, 1.5)] * 3),
    'staffs': tabs([STAFF] * 6), 'small and large': tabs([(5, 1.4, 'staff'), STAFF, STAFF] * 2), 'four, close': tabs([STAFF, (4, 1)] * 3), 'cut': tabs([STAFF, (4, 1)], crop=1),
    'a pale line': tabs([STAFF, (5, 1, 'staff', 'pale')] * 2), 'one line': tabs([STAFF, (1, 1)] * 2), 'five strings': tabs([STAFF, (5, 1.5)] * 2),
    'paint': [bool((painted[:over] == gray[:over]).all()), bool((painted[under:] == gray[under:]).all()), int((painted[round(tab.min_y) - 5:round(tab.max_y) + 42, 90:1810] < 150).sum())],
}))
`;

const python = process.platform === 'win32' ? (existsSync('.cache/conversao/py/Scripts/python.exe') ? '.cache/conversao/py/Scripts/python.exe' : 'python') : 'python3';
// (a computer without Python, NumPy or OpenCV skips these)
const missing = spawnSync(python, ['-c', 'import cv2, numpy']).status !== 0;

describe.skipIf(missing)('the tablature under a staff', () => {
  const seen = missing ? null : JSON.parse(execFileSync(python, ['-c', SCRIPT], { encoding: 'utf8' }));

  it('is told from the staff by its lines: six or seven, or four all along', () => {
    for (const name of ['guitar', 'bass', 'close', 'four, close']) expect(seen[name], name).toEqual([0, 1, 0, 1, 0, 1]);
    expect(seen.seven).toEqual([0, 1, 0, 1]);
  });

  it('also alone on the page', () => {
    for (const name of ['alone', 'alone, four']) expect(seen[name], name).toEqual([1, 1, 1]);
  });

  it('and no staff is taken for one: of any size, with a line that is hardly seen, or cut off with the image, the drums', () => {
    for (const name of ['staffs', 'small and large', 'cut', 'a pale line', 'one line', 'five strings']) expect(seen[name], name).not.toContain(1);
  });

  it('goes from the image which the notes are read from, with its stems, and the staffs beside it stay', () => {
    expect(seen.paint).toEqual([true, true, 0]);
  });

  it('and a bass read with the clef of another is read again with its own, only on a page with a tablature', () => {
    expect(seen.clefs).toEqual([['clef_F4', 'again', null], ['clef_F4', 'again', null], ['clef_G2', 'again', null]]);
    // (the right one already, a clef of another shape, a reading that loses the notes, a page without a tablature)
    expect(seen.left.map(([name]: string[]) => name)).toEqual(['clef_F4', 'clef_G2', 'clef_C3', 'clef_G2', 'clef_G2', 'clef_G2']);
    expect(seen.left.every(([, last]: string[]) => last === 'first')).toBe(true);
  });
});
