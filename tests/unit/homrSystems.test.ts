// Item L32: where a system of the page ends and the next one begins (tools/leve/conversao/servico/homr_patch.py, SYSTEMS, the
// same code on the service and in the browser), run by Python on pages drawn here, with what homr's model said of them.
import { execFileSync, spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const SCRIPT = `
import json, sys, types
import numpy as np
sys.path.insert(0, 'tools/leve/conversao/servico')
sys.dont_write_bytecode = True
import homr_patch
class BarLine:
    def __init__(self, x): self.center = (float(x), 0.0)
names = {'np': np, 'NDArray': np.ndarray, 'Staff': object, 'BarLine': BarLine, 'eprint': lambda *a: None}
exec(homr_patch.SYSTEMS, names)
UNIT = 16
# A page of systems (how many staves each has). joined: the pairs which the model took for one system beyond the page's own
# (all of them when None). line: how dark the line down the left of a system is; hooks: the ends of its bracket; tilt: how far
# the left side leans; wrong: the staffs whose beginning was found that much to the right; margin: what is left of the page;
# bars: where the bar lines of each system are
def cut(systems, joined=None, line=0.8, hooks=True, tilt=0.0, wrong={}, margin=200, noise=0, light=None, missing=(), lone=(), bars=(), alone=False, braced=()):
    tops, last, system, y = [], [], [], 100
    for number, size in enumerate(systems):
        for k in range(size):
            tops.append(y)
            system.append(number)
            last.append(k == size - 1)
            y += 4 * UNIT + (120 if k < size - 1 else 70)
    page, staffs = np.ones((y + 100, 900)), []
    left = lambda y: margin + tilt * y
    for i, top in enumerate(tops):
        for k in range(5): page[top + UNIT * k : top + UNIT * k + 2, max(0, int(left(top))):860] = 0.2
        first = i == 0 or last[i - 1]
        if first: begin = top
        if last[i] and begin != top:
            for row in range(begin, top + 4 * UNIT):
                if any(tops[m] + 4 * UNIT < row < tops[m + 1] for m in missing): continue
                x = int(left(row))
                if x >= 0: page[row, x : x + 2] = 1 - line
                if x >= 12: page[row, x - 12 : x - 7] = 1 - line
            if hooks:
                for d in range(18):
                    for row in (begin - d, top + 4 * UNIT + d):
                        x = int(left(row)) - 10 + d // 2
                        if x >= 0: page[row, x : x + 4] = 1 - line
        start = max(0, left(top)) + wrong.get(i, 0)
        grid = [types.SimpleNamespace(x=x, y=[top + UNIT * k for k in range(5)]) for x in np.arange(start, 860, 10)]
        staffs.append(types.SimpleNamespace(average_unit_size=float(UNIT), min_x=start, max_x=850, grid=grid,
                                             symbols=[BarLine(x + tilt * top) for x in (bars[system[i]] if bars else ())]))
    if light: page *= np.linspace(*light, page.shape[1])
    page = page * 220 + np.random.default_rng(1).normal(0, noise, page.shape)
    pairs = [(i, i + 1) for i in range(len(staffs) - 1)]
    same = [i not in lone and (not last[i] or joined is None or i in joined) for i, _ in pairs]
    page = page.clip(0, 255).astype(np.uint8)
    # (with joined ['repair']: the systems are right, and which neighbours are not to be made one)
    if joined == ['repair']:
        doubts = lone
        rows = [types.SimpleNamespace(staffs=[s for s, one in zip(staffs, system) if one == number]) for number in range(len(systems))]
        apart = names['without_a_line'](rows, page, [(staffs[i].grid[0].y[-1] + staffs[i + 1].grid[0].y[0]) / 2 for i in doubts])
        return [i for i, (upper, lower) in enumerate(zip(rows, rows[1:])) if (id(upper.staffs[-1]), id(lower.staffs[0])) in apart]
    if alone: return names['not_joined'](staffs, pairs, same, page, [k for k in range(len(pairs)) if same[k] and pairs[k][0] in braced])
    return names['between_systems'](staffs, pairs, same, page)
threes = [3] * 5
# (as the model saw three photos of a hymnal: three clefs, five times, and some systems joined to the next)
pages = {
    'hymnal 1': cut(threes, {5}), 'hymnal 2': cut(threes, {5, 8}), 'all joined': cut(threes),
    'photo': cut(threes, {5, 8}, tilt=-0.05, noise=4, light=(1, 0.5)), 'pale print': cut(threes, {5}, line=0.3),
    'no bracket': cut([2] * 6, {1, 7}, hooks=False), 'four': cut([4, 4, 4], {3}), 'two systems': cut([5, 5]),
    'cut at the bottom': cut([3, 3, 3, 3, 2], {5, 11}), 'some hidden': cut([4, 4, 2, 4, 4], {7}),
    'found late': cut(threes, {5}, wrong={7: 90}),
    'found late, the first system further in': cut(threes, {5}, wrong={0: 90, 1: 20, 2: 20}),
    'right already': cut(threes, set()), 'orchestra': cut([13]), 'one system': cut([4]), 'melody': cut([1] * 9, {3}),
    'melody, two pairs': cut([1] * 9, {3, 4}), 'left side out of the photo': cut(threes, {5}, margin=-40),
    'voice not joined to its piano': cut(threes, set(), missing=(0, 3, 6, 9, 12)),
    'choir not joined to its piano': cut([6, 6], set(), missing=(3, 9)),
    'one break in a line': cut([13], missing=(6,)), 'break, a staff alone': cut([4, 4], set(), missing=(6,)),
    'line half there': cut(threes, {5}, line=0.12),
    'hidden, other bars': cut([4, 2, 3, 2], {3, 5}, tilt=-0.05, bars=[(500, 650), (400, 560, 720), (470, 690), (380, 610)]),
    'hidden, the same bars': cut([4, 2, 3, 2], {3, 5}, bars=[(500, 650)] * 4), 'hidden, bars not seen': cut([4, 2, 3, 2], {3, 5}),
    'choir not joined, its bars': cut([6, 6], set(), missing=(3, 9), bars=[(400, 560, 720), (470, 690)]),
    'two and three of five': cut([5, 5, 2, 3], ['repair']), 'the same, half seen': cut([5, 5, 2, 3], ['repair'], line=0.12),
    'the same, a line with a break': cut([5, 5, 2, 3], ['repair'], missing=(2,)), 'only single staffs': cut([1, 1, 1], ['repair']),
    'two and three of five, with doubt': cut([5, 5, 2, 3], ['repair'], lone=(11,)),
    'with doubt, other bars': cut([5, 5, 2, 3], ['repair'], lone=(11,), bars=[(500, 650), (500, 650), (400, 560, 720), (470, 690)]),
    'a staff alone, other bars': cut([3, 1, 3], {2}, bars=[(500, 650), (400, 560, 720), (470, 690)]),
    'melody, a false pair': cut([1] * 9, {3}, alone=True), 'duets among staffs alone': cut([1, 1, 1, 2, 1, 2, 1], set(), alone=True),
    'melody, false pianos': cut([1] * 9, {3, 6}, alone=True, braced=(3, 6)), 'pianos not joined': cut([2] * 4, set(), missing=(0, 2, 4, 6), alone=True, braced=(0, 2, 4, 6)),
    'one begins further in': cut([1, 1, 1, 2, 1, 1], set(), wrong={3: 90}, alone=True), 'most are duets': cut([1, 2, 2, 1, 2], {0}, alone=True),
}
print(json.dumps(pages))
`;

const python = process.platform === 'win32' ? 'python' : 'python3';
// (a computer without Python or NumPy skips these)
const missing = spawnSync(python, ['-c', 'import numpy']).status !== 0;

describe.skipIf(missing)('two staffs taken for one system', () => {
  const pages = missing
    ? ({} as never)
    : JSON.parse(execFileSync(python, ['-X', 'utf8', '-c', SCRIPT], { encoding: 'utf8' }));

  it('are of two, when no line joins them and the rest of the page agrees', () => {
    expect(pages['hymnal 1']).toEqual([5]);
    expect(pages['hymnal 2']).toEqual([5, 8]);
    expect(pages['all joined']).toEqual([2, 5, 8, 11]);
    expect(pages.photo).toEqual([5, 8]);
    expect(pages['pale print']).toEqual([5]);
    expect(pages['no bracket']).toEqual([1, 7]);
    expect(pages.four).toEqual([3]);
    expect(pages['two systems']).toEqual([4]);
    expect(pages['cut at the bottom']).toEqual([5, 11]);
    expect(pages['some hidden']).toEqual([7]);
    expect(pages['found late']).toEqual([5]);
    expect(pages['found late, the first system further in']).toEqual([5]);
  });

  it('are of two too where staves are hidden in some systems, when their bar lines stand in other places', () => {
    expect(pages['hidden, other bars']).toEqual([3, 5]);
    expect(pages['a staff alone, other bars']).toEqual([2]);
    expect(pages['hidden, the same bars']).toEqual([]);
    expect(pages['hidden, bars not seen']).toEqual([]);
    expect(pages['choir not joined, its bars']).toEqual([]);
  });

  it('are not made one system when no line joins them, where all the systems of the page show theirs (L32b)', () => {
    expect(pages['two and three of five']).toEqual([0, 1, 2]);
    expect(pages['two and three of five, with doubt']).toEqual([0, 1]);
    expect(pages['with doubt, other bars']).toEqual([0, 1, 2]);
    for (const name of ['the same, half seen', 'the same, a line with a break', 'only single staffs']) expect(pages[name], name).toEqual([]);
  });

  it('are of two when most of the page stands alone and nothing joins them (L32b)', () => {
    expect(pages['melody, a false pair']).toEqual([3]);
    expect(pages['one begins further in']).toEqual([3]);
    expect(pages['melody, false pianos']).toEqual([3, 6]);
    for (const name of ['duets among staffs alone', 'most are duets', 'pianos not joined']) expect(pages[name], name).toEqual([]);
  });

  it('stay of one in every other case', () => {
    for (const name of ['right already', 'orchestra', 'one system', 'melody', 'melody, two pairs', 'left side out of the photo',
      'voice not joined to its piano', 'choir not joined to its piano', 'one break in a line', 'break, a staff alone', 'line half there']) {
      expect(pages[name], name).toEqual([]);
    }
  });
});
