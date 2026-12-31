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
module('homr'); module('homr.simple_logging', eprint=lambda *a: None); module('homr.type_definitions', NDArray=np.ndarray)
module('homr.autocrop', even_light=lambda image: image, lines_run_down=lambda image: side[0], straighten_page=lambda image: (image, lambda point: point),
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
print(json.dumps({'cut': out, 'places': places}))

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
});
