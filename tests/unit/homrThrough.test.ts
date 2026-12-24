// Item L23o5: the staffs of the other side of the sheet, seen through the paper of a photo, are not read as music
// (tools/leve/conversao/servico/homr_patch.py, THROUGH, the same code on the service and in the browser), run by Python
// on pages drawn here.
import { execFileSync, spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const SCRIPT = `
import json, sys, types
import numpy as np
sys.path.insert(0, 'tools/leve/conversao/servico')
sys.dont_write_bytecode = True
import homr_patch
names = {'np': np, 'NDArray': np.ndarray, 'Staff': object, 'eprint': lambda *a: None,
         'cv2': types.SimpleNamespace(COLOR_BGR2GRAY=0, cvtColor=lambda image, how: image)}
exec(homr_patch.THROUGH, names)
# a page of staffs, one per pair of numbers: how dark its lines are and its notes, 0 (the paper) to 1 (black)
def kept(staffs, light=None, noise=0):
    page, found = np.ones((160 * len(staffs) + 40, 900)), []
    for i, (lines, notes) in enumerate(staffs):
        top = 160 * i + 60
        slope = lambda x: top + x // 100  # (a photo is never quite level)
        for x in range(60, 840):
            for k in range(5): page[slope(x) + 15 * k : slope(x) + 15 * k + 2, x] = 1 - lines
            if x % 60 < 18: page[slope(x) + 22 : slope(x) + 36, x] = 1 - notes
        grid = [types.SimpleNamespace(x=x, y=[slope(x) + 15.0 * k for k in range(5)]) for x in range(60, 840, 10)]
        found.append(types.SimpleNamespace(average_unit_size=15.0, min_x=60, max_x=830, min_y=top, max_y=top + 67, grid=grid, name=i))
    if light is not None: page *= np.linspace(*light, page.shape[0])[:, None]
    page = page * 220 + np.random.default_rng(1).normal(0, noise, page.shape)
    return [staff.name for staff in names['printed_here'](found, page.clip(0, 255).astype(np.uint8))]
pages = {
    'through': kept([(0.08, 0.15), (0.1, 0.2), (0.85, 0.95), (0.85, 0.95)], noise=3),
    'between': kept([(0.85, 0.95), (0.1, 0.2), (0.85, 0.95)]),
    'more of them': kept([(0.08, 0.15)] * 5 + [(0.85, 0.95)]),
    'clean': kept([(0.85, 0.95)] * 4, noise=3),
    'pale print': kept([(0.15, 0.3)] * 4),
    'uneven print': kept([(0.4, 0.7), (0.85, 0.95), (0.5, 0.9)]),
    'in the shadow': kept([(0.85, 0.95)] * 4, light=(0.15, 1)),
    'worn lines': kept([(0.2, 0.9), (0.85, 0.95)]),
    'empty staff': kept([(0.85, 0.95), (0.8, 0.8)]),
    'alone': kept([(0.08, 0.15)]),
}
print(json.dumps(pages))
`;

const python = process.platform === 'win32' ? 'python' : 'python3';
// (a computer without Python or NumPy skips these)
const missing = spawnSync(python, ['-c', 'import numpy']).status !== 0;

describe.skipIf(missing)('the staffs seen through the paper', () => {
  const pages = missing ? ({} as never) : JSON.parse(execFileSync(python, ['-X', 'utf8', '-c', SCRIPT], { encoding: 'utf8' }));

  it('are left out, wherever they are on the page', () => {
    expect(pages.through).toEqual([2, 3]);
    expect(pages.between).toEqual([0, 2]);
    expect(pages['more of them']).toEqual([5]);
  });

  it('are the only ones left out', () => {
    expect(pages.clean).toEqual([0, 1, 2, 3]);
    // a pale print, one half printed worse, a page partly in the shadow, lines almost gone under black notes, no notes
    expect(pages['pale print']).toEqual([0, 1, 2, 3]);
    expect(pages['uneven print']).toEqual([0, 1, 2]);
    expect(pages['in the shadow']).toEqual([0, 1, 2, 3]);
    expect(pages['worn lines']).toEqual([0, 1]);
    expect(pages['empty staff']).toEqual([0, 1]);
    expect(pages.alone).toEqual([0]);
  });
});
