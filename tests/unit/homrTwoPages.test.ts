// Item L60: a sheet with two pages side by side is cut in two, the left one first, and a sheet of one page never is
// (tools/leve/conversao/servico/homr_patch.py, TWO_PAGES and MAIN_L60, the same code on the service and in the browser), run
// by Python on sheets drawn here.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SCRIPT = `
import json, os, sys, tempfile, types
import cv2
import numpy as np
sys.path.insert(0, 'tools/leve/conversao/servico')
sys.dont_write_bytecode = True
import homr_patch
def module(name, **names):
    sys.modules[name] = types.ModuleType(name)
    vars(sys.modules[name]).update(names)
turn = {'np': np, 'cv2': cv2, 'NDArray': np.ndarray}
code = homr_patch.TURN
exec(code[code.index('def turn_page'):], turn)
side = [0]
from collections.abc import Callable
paper = {'np': np, 'cv2': cv2, 'NDArray': np.ndarray, 'Callable': Callable, 'eprint': lambda *a: None}
code = homr_patch.STRAIGHTEN
for old, new in homr_patch.AUTOCROP_L60:
    assert code.count(old) == 1
    code = code.replace(old, new)
exec(code, paper)
module('homr'); module('homr.simple_logging', eprint=lambda *a: None); module('homr.type_definitions', NDArray=np.ndarray)
module('homr.autocrop', even_light=lambda image: image, lines_run_down=lambda image: side[0], straighten_page=paper['straighten_page'], flatten_quad=paper['flatten_quad'],
       turn_crop=turn['turn_crop'], turn_page=turn['turn_page'])
module('homr.two_pages')
names = vars(sys.modules['homr.two_pages'])
exec(homr_patch.TWO_PAGES, names)

def draw(rows, wide=2000, tall=1414):
    """rows: of each system, how many staffs it has and from where to where it goes (several: it is in pieces)."""
    sheet = np.full((tall, wide, 3), 240, np.uint8)
    y = 110
    for staffs, pieces in rows:
        for left, right in pieces:
            for s in range(staffs):
                for line in range(5):
                    cv2.line(sheet, (left, y + 90 * s + 10 * line), (right, y + 90 * s + 10 * line), (20, 20, 20), 2)
            cv2.line(sheet, (left, y), (left, y + 90 * (staffs - 1) + 40), (20, 20, 20), 2)
        y += 90 * staffs + 30
    return sheet
LEFT, RIGHT, ALL = (100, 910), (1090, 1900), (100, 1900)
two = draw([(1, [LEFT, RIGHT])] * 9)
def with_(sheet, change):
    sheet = sheet.copy()
    change(sheet)
    return sheet
def dark(sheet): sheet[:, 985:1015] = 40
def shadow(sheet): sheet[:] = (sheet * (1 - .5 * np.exp(-np.abs(np.arange(2000) - 1000) / 40))[None, :, None]).astype(np.uint8)
def title(sheet): cv2.putText(sheet, 'A title in the middle', (700, 70), cv2.FONT_HERSHEY_SIMPLEX, 2, (20, 20, 20), 4)
def beside(sheet):
    for y in (130, 220, 310): cv2.putText(sheet, 'Vln.', (1030, y), cv2.FONT_HERSHEY_SIMPLEX, .7, (20, 20, 20), 2)
sheets = {
    'plain': two, 'band': with_(two, dark), 'fold': with_(two, shadow), 'names': with_(draw([(3, [LEFT, RIGHT])]), beside),
    'one page': draw([(1, [ALL])] * 9), 'coda': draw([(1, [ALL])] * 8 + [(1, [LEFT, RIGHT])]), 'one system, coda': draw([(3, [LEFT, RIGHT])]),
    'columns': draw([(1, [(100, 970), (1030, 1900)])] * 9), 'aside': draw([(1, [(100, 600), (780, 1900)])] * 9),
    'title': with_(two, title), 'upright': draw([(1, [LEFT, RIGHT])] * 9, 2000, 2800), 'half empty': draw([(1, [LEFT])] * 9), 'empty': draw([]),
}
out = {}
with tempfile.TemporaryDirectory() as folder:
    path = os.path.join(folder, 'in0.png')
    def cut(sheet, crop=(0, 0, 0, 0)):
        cv2.imwrite(path, sheet)
        return names['split_sheet'](path, crop)
    for name, sheet in sheets.items(): out[name] = len(cut(sheet))
    # where each page is on the sheet, also on its side: the same corner of the sheet, seen in both
    places = []
    marked = sheets['band'].copy()
    marked[50:60, 300:310] = marked[50:60, 1500:1510] = (0, 0, 200)
    for quarters in range(4):
        side[0] = quarters % 2
        sent = turn['turn_page'](marked, quarters)
        for file, (x, y, w, h) in cut(sent, (5, 7, sent.shape[1] + 11, sent.shape[0] + 13)):
            page = cv2.imread(file)
            red = lambda image: [int(v.mean()) for v in np.nonzero((image[:, :, 2] > 150) & (image[:, :, 0] < 50))]
            (py, px), its = red(page), sent[y - 7 : y - 7 + page.shape[0], x - 5 : x - 5 + page.shape[1]]
            places.append([(w, h) == (sent.shape[1] + 11, sent.shape[0] + 13), red(its) == [py, px], int((page < 60).all(2).all(quarters % 2).sum())])
    side[0] = 0
    # a photo of the open book: each page is seen from above as the whole sheet is, and its points go back to the photo
    photo, dots = np.full((1900, 2600, 3), 50, np.uint8), sheets['fold'].copy()
    for x in (300, 1500): cv2.circle(dots, (x, 700), 12, (0, 0, 255), -1)
    quad = np.float32([[260, 180], [2300, 260], [2420, 1700], [200, 1600]])
    lens = cv2.getPerspectiveTransform(np.float32([[0, 0], [1999, 0], [1999, 1413], [0, 1413]]), quad)
    cv2.warpPerspective(dots, lens, (2600, 1900), photo, borderMode=cv2.BORDER_TRANSPARENT)
    red = lambda image: [float(v.mean()) for v in np.nonzero((image[:, :, 2] > 180) & (image[:, :, 1] < 60))][::-1]
    above = []
    for quarters in range(4):
        side[0] = quarters % 2
        for file, _ in cut(turn['turn_page'](photo, quarters)):
            sent = cv2.imread(file)
            for more in range(4):
                page = turn['turn_page'](sent, more)
                seen, back = names['straighten_half'](file, page, more)
                (x, y), (u, v) = red(page), back(red(seen))
                up = turn['turn_page'](seen, (8 - quarters - more) % 4)
                ink = (up[:, :, 0] < 90).sum(1)
                above.append([abs(x - u) < 1.5 and abs(y - v) < 1.5, int(ink.max()) > 0.7 * up.shape[1]])
    side[0] = 0
print(json.dumps({'cut': out, 'places': places, 'above': above}))

`;

const python = process.platform === 'win32' ? (existsSync('.cache/conversao/py/Scripts/python.exe') ? '.cache/conversao/py/Scripts/python.exe' : 'python') : 'python3';
// (a computer without Python, NumPy or OpenCV skips these)
const missing = spawnSync(python, ['-c', 'import cv2, numpy']).status !== 0;

describe.skipIf(missing)('two pages on one sheet', () => {
  const seen = missing ? null : JSON.parse(execFileSync(python, ['-c', SCRIPT], { encoding: 'utf8' }));

  it('are cut, with a band, the shadow of the fold or nothing between them', () => {
    for (const name of ['plain', 'band', 'fold', 'names']) expect(seen.cut[name], name).toBe(2);
  });

  it('and one page is not: a coda apart, exercises in columns, a title in the middle, an upright page', () => {
    for (const name of ['one page', 'coda', 'one system, coda', 'columns', 'aside', 'title', 'upright', 'half empty', 'empty']) expect(seen.cut[name], name).toBe(0);
  });

  it('each says where it is on the sheet, however the photo was held, and has nothing of the band', () => {
    expect(seen.places).toHaveLength(8);
    for (const [size, corner, band] of seen.places) expect([size, corner, band]).toEqual([true, true, 0]);
  });

  it('are seen from above as the whole sheet is, in a photo of an open book', () => {
    expect(seen.above).toHaveLength(32);
    // (its points go back to the photo, and a staff's line is level: in one row of the image, nearly all of it)
    expect(seen.above.every(([back, level]: boolean[]) => back && level)).toBe(true);
  });
});
