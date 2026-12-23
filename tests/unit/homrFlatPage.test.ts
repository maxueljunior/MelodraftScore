// Item L23m3: the page of a photo flattened by its staffs (tools/leve/conversao/servico/homr_patch.py, FLATTEN, the same
// code on the service and in the browser), run by Python on staffs drawn here by a formula.
import { execFileSync, spawnSync } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';

// (Python takes more than the usual 5 s to start on a busy machine)
vi.setConfig({ testTimeout: 30_000 });

const SCRIPT = `
import json, sys, types
import numpy as np
from collections.abc import Callable
sys.path.insert(0, 'tools/leve/conversao/servico')
sys.dont_write_bytecode = True
import homr_patch
# (the stems are read with OpenCV: here none are found, so only the staffs' curves are at work)
cv2 = types.SimpleNamespace(connectedComponentsWithStats=lambda *a, **k: (1, None, None, None))
names = {'np': np, 'cv2': cv2, 'NDArray': np.ndarray, 'Staff': object, 'Callable': Callable, 'eprint': print}
exec(homr_patch.FLATTEN, names)
W, H, UNIT = 1920, 2560, 16
def staff(curve, at, begin=200, end=1750):
    grid = [types.SimpleNamespace(x=x, y=[curve(x, at) + k * UNIT for k in range(-2, 3)]) for x in range(begin, end, 10)]
    return types.SimpleNamespace(grid=grid, average_unit_size=UNIT)
def look(curve, heights=(400, 800, 1200, 1600, 2000), begin=200, others=200):
    staffs = [staff(curve, at, begin if k == 0 else others) for k, at in enumerate(heights)]
    flat = names['find_flat_page'](staffs, np.zeros((4, 4)), H, W)
    if flat is None:
        return None
    # each staff on the flat page: how far from level it is, in staff spaces, and the box kept
    worst = 0
    for s in staffs:
        x = np.array([p.x for p in s.grid], float); y = np.array([np.mean(p.y) for p in s.grid])
        v = y.copy()
        for _ in range(50):
            v += y - flat.to_photo(x, v)[1]
        worst = max(worst, float(np.ptp(v)) / UNIT)
    return {'drift': flat.drift, 'worst': worst, 'box': flat.box}
bent = lambda x, at: at + 320 * ((x - 960) / 960) ** 2 * (1 - at / 1300) + 0.03 * (x - 960)
turned = lambda x, at: at + (x - 960) * np.tan(np.radians(8))
slightly = lambda x, at: at + (x - 960) * np.tan(np.radians(5))
torn = lambda x, at: at + (90 if (x // 200 + at // 400) % 2 else -90)
rough = lambda degrees: lambda x, at: at + (x - 960) * np.tan(np.radians(degrees)) + (10 if (x // 200 + at // 400) % 2 else -10)
print(json.dumps({
    'far from level, rough': look(rough(12)), 'nearly level, rough': look(rough(5)),
    'level': look(lambda x, at: at),
    'little': look(lambda x, at: at + (x - 960) * 0.02),
    'bent': look(bent), 'turned': look(turned), 'indented': look(turned, begin=600),
    'slightly': look(slightly), 'cut': look(slightly, begin=5, others=5),
    'one': look(turned, heights=(1200,)), 'torn': look(torn),
}))
`;

const python = process.platform === 'win32' ? 'python' : 'python3';
// (a computer without Python or NumPy skips these)
const missing = spawnSync(python, ['-c', 'import numpy']).status !== 0;

describe.skipIf(missing)('the page flattened by its staffs', () => {
  type Seen = { drift: number; worst: number; box: [number, number, number, number] } | null;
  const seen = (): Record<string, Seen> => JSON.parse(execFileSync(python, ['-X', 'utf8', '-c', SCRIPT], { encoding: 'utf8' }));

  it('levels the staffs of a bent or turned page, and leaves the others as they are', () => {
    const pages = seen();
    expect(pages.level).toBeNull();
    expect(pages.little).toBeNull();
    for (const name of ['bent', 'turned', 'indented']) {
      const page = pages[name];
      expect(page, name).not.toBeNull();
      expect(page!.drift, name).toBeGreaterThan(7);
      expect(page!.worst, name).toBeLessThan(0.5);
      // the staffs and what is above them are kept
      expect(page!.box[0], name).toBeLessThan(200);
      expect(page!.box[2], name).toBeGreaterThan(1740);
      expect(page!.box[1], name).toBeLessThan(250);
    }
    // where the photo cuts the clefs, only a page turned further
    expect(pages.slightly).not.toBeNull();
    expect(pages.cut).toBeNull();
    // L23o6: the staffs of a page held far from level are found in pieces, and agree less
    expect(pages['far from level, rough']).not.toBeNull();
    expect(pages['nearly level, rough']).toBeNull();
    // one staff doesn't tell how the page lies, nor do staffs that disagree
    expect(pages.one).toBeNull();
    expect(pages.torn).toBeNull();
  });
});
