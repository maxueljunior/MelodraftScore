// Item L23o3: a photo sent on its side or upside down is read the right way up (tools/leve/conversao/servico/
// homr_patch.py, TURN and UPRIGHT, the same code on the service and in the browser), run by Python on staffs made here.
import { execFileSync, spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const SCRIPT = `
import json, sys, types
import numpy as np
sys.path.insert(0, 'tools/leve/conversao/servico')
sys.dont_write_bytecode = True
import homr_patch
class NoStaffs(Exception): pass
# what homr does with the page turned: a staff at every row of 'pages', with a clef at its beginning (b), end (e) or none
def detect(path, config):
    seen.append(names['PAGE_TURNS'][path][0])
    clefs = pages.get(seen[-1])
    if not clefs: raise NoStaffs()
    ink, staffs = np.zeros((200 * len(clefs), 1000), np.uint8), []
    for i, clef in enumerate(clefs):
        top = 200 * i + 60
        staffs.append(types.SimpleNamespace(average_unit_size=10, min_x=100, max_x=900, min_y=top, max_y=top + 40))
        if clef != '-':
            x = 110 if clef == 'b' else 860
            ink[top - 10 : top + 50, x : x + 25] = 1
    return types.SimpleNamespace(staffs=staffs, predictions=types.SimpleNamespace(clefs_keys=ink))
names = {'np': np, 'NDArray': np.ndarray, 'SingleStaffs': object, 'ProcessingConfig': object, 'NoStaffDetectedError': NoStaffs,
         'eprint': lambda *a: None, 'cv2': types.SimpleNamespace(imread=lambda path: np.zeros((400, 300, 3), np.uint8)), 'detect_single_staffs': detect}
exec(homr_patch.TURN, names)
upright = homr_patch.UPRIGHT
for before, after in homr_patch.MAIN_L36: # (item L36)
    assert upright.count(before) == 1
    upright = upright.replace(before, after)
exec(upright, names)
out = {}
for name, down, pages in (
    ('upright', False, {0: 'bbb'}), ('over', False, {0: 'e-e', 2: 'bbb'}), ('nothing', False, {2: 'bb'}), ('cut', False, {0: '---', 2: '---'}),
    ('half', False, {0: 'b-', 2: 'bb'}), ('side', True, {1: 'bb'}), ('other side', True, {1: 'ee', 3: 'bb'}), ('not a side', True, {0: 'b'}),
    ('tilted', True, {0: 'bbb', 1: '--', 3: '-'}), ('side, cut', True, {0: '-', 1: '---', 3: '--'}), ('none', False, {}),
):
    seen = []
    names['lines_run_down'] = lambda image: down
    try:
        names['detect_upright_staffs']('p', None)
        out[name] = [names['PAGE_TURNS']['p'], seen]
    except NoStaffs:
        out[name] = [None, seen]
# the crop of a page, and a corner of it, turned with the image
page = np.arange(70 * 50).reshape(70, 50)
crops = []
for quarters in range(4):
    turned = names['turn_page'](page, quarters)
    x, y, w, h = names['turn_crop']((5, 8, 50, 70), 40, 30, quarters)
    crop = names['turn_page'](page[8:48, 5:35], quarters)
    crops.append(turned.shape == (h, w) and bool((turned[y : y + crop.shape[0], x : x + crop.shape[1]] == crop).all()))
print(json.dumps({'turns': out, 'crops': crops, 'image': names['turn_crop']((0, 0, 0, 0), 40, 30, 1)}))
`;

const python = process.platform === 'win32' ? 'python' : 'python3';
// (a computer without Python or NumPy skips these)
const missing = spawnSync(python, ['-c', 'import numpy']).status !== 0;

describe.skipIf(missing)('a photo that is not upright', () => {
  const { turns, crops, image } = missing ? ({} as never) : JSON.parse(execFileSync(python, ['-X', 'utf8', '-c', SCRIPT], { encoding: 'utf8' }));

  it('is turned so its staffs begin with their clefs, and looked at again only in doubt', () => {
    expect(turns).toEqual({
      upright: [[0, 400, 300], [0]],
      over: [[2, 400, 300], [0, 2]],
      nothing: [[2, 400, 300], [0, 2]],
      // the clefs outside the photo, or half of them seen: as it came
      cut: [[0, 400, 300], [0, 2]],
      half: [[0, 400, 300], [0]],
      side: [[1, 400, 300], [1]],
      'other side': [[3, 400, 300], [1, 3]],
      'not a side': [[0, 400, 300], [1, 3, 0]],
      // a page at an angle, taken for one on its side: a few false staffs there, and the real ones as it was sent (L36)
      tilted: [[0, 400, 300], [1, 3, 0]],
      'side, cut': [[1, 400, 300], [1, 3, 0]],
      none: [null, [0, 2]],
    });
  });

  it('keeps the corner of a PDF page’s crop', () => {
    expect(crops).toEqual([true, true, true, true]);
    expect(image).toEqual([0, 0, 0, 0]);
  });
});
