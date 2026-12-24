// Item L36: a dark photo, or one with a shadow over the page, gets light before homr reads it, and a page at
// an angle is not taken for one on its side (tools/leve/conversao/servico/homr_patch.py, LIGHT, the same code on the service
// and in the browser), run by Python on pages drawn here.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SCRIPT = `
import json, sys
from collections.abc import Callable
import cv2
import numpy as np
sys.path.insert(0, 'tools/leve/conversao/servico')
sys.dont_write_bytecode = True
import homr_patch
names = {'np': np, 'cv2': cv2, 'NDArray': np.ndarray, 'eprint': lambda *a: None, 'Callable': Callable,
         'straighten_page': lambda image: names['level_page'](image)}
turn = homr_patch.TURN
for before, after in homr_patch.AUTOCROP_L36:
    if before in turn:
        turn = turn.replace(before, after)
exec(turn, names)
W, H = 1200, 1600
def draw(staffs=8):
    page = np.full((H, W, 3), 235, np.uint8)
    for s in range(staffs):
        top = 120 + s * 180
        for line in range(5):
            cv2.line(page, (100, top + 14 * line), (1100, top + 14 * line), (30, 30, 30), 2)
        for i in range(14):
            x = 170 + 65 * i
            cv2.ellipse(page, (x, top + 14 * (i % 5)), (9, 7), 0, 0, 360, (30, 30, 30), -1)
            cv2.line(page, (x + 8, top + 14 * (i % 5)), (x + 8, top + 14 * (i % 5) - 45), (30, 30, 30), 2)
    return page
y, x = np.mgrid[0:H, 0:W].astype(np.float32)
def lit(page, light):
    noise = np.random.default_rng(1).normal(0, 1.5, page.shape)
    return np.clip(page * light[:, :, None] + noise, 0, 255).astype(np.uint8)
def turned(page, angle):
    return cv2.warpAffine(page, cv2.getRotationMatrix2D((W / 2, H / 2), angle, 0.85), (W, H), borderValue=(235, 235, 235))
corner = np.clip(np.hypot(W - x, H - y) / 1000, 0.25, 1)
edge = np.where((x > 700) & (y > 900), 0.35, 1).astype(np.float32)
def look(image):
    out = names['even_light'](image)
    # how bright the paper is between the staffs, in the darkest place and in the brightest, away from a shadow's own edge
    paper = [float(np.median(out[200 + 180 * s : 220 + 180 * s, c : c + 60])) for s in range(8) for c in (110, 500, 1030)]
    return {'same': out is image, 'least': min(paper), 'most': max(paper), 'size': out.shape == image.shape}
even = np.ones((H, W), np.float32)
page, grey = draw(), draw()
grey[60:110, 100:1100] = 120 # a band of colour of the page's own
border = page.copy()
border[:, :90], border[::9, :90] = 25, 12 # (a scan's black border, with lines of its own)
desk = cv2.copyMakeBorder(page, 200, 200, 200, 200, cv2.BORDER_CONSTANT, value=(20, 30, 40))
# a page at an angle made level: how level, and where a point of it was in the photo
def level(angle):
    photo = turned(page, angle)
    real, said = names['staff_lines'], []
    names['staff_lines'] = lambda image: said.append(real(image)) or said[-1]
    out, back = names['level_page'](photo)
    names['staff_lines'] = real
    if out is photo:
        return None
    left = real(out)[1]
    dot = np.zeros((H, W, 3), np.uint8)
    cv2.circle(dot, (900, 300), 12, (255, 255, 255), -1)
    y0, x0 = (float(v.mean()) for v in np.nonzero(turned(dot, angle)[:, :, 0] == 255))
    again = np.zeros((H, W, 3), np.uint8)
    cv2.circle(again, (round(x0), round(y0)), 12, (255, 255, 255), -1)
    names['staff_lines'] = lambda image: said[0]
    y1, x1 = (float(v.mean()) for v in np.nonzero(names['level_page'](again)[0][:, :, 0] > 200))
    names['staff_lines'] = real
    return [left, *(round(a - b, 1) for a, b in zip(back((x1, y1)), (x0, y0)))]
def painted(where):
    after = page.copy()
    after[where] = 235
    return bool(names['paints_music'](page, after))
angles = {a: names['staff_lines'](turned(page, a))[1] for a in (3, -4, 9, -12, 15, -20)}
print(json.dumps({
    'angles': angles, 'level': {a: level(a) for a in angles},
    'painted': [painted(np.s_[:, :600]), painted(np.s_[:, :110]), painted(np.s_[:0])],
    'light': {'page': look(lit(page, even)), 'soft': look(lit(page, 1 - 0.2 * x / W)), 'band': look(lit(grey, even)), 'desk': look(desk), 'border': look(border), 'empty': look(lit(draw(0), corner)),
              'corner': look(lit(page, corner)), 'edge': look(lit(page, edge)), 'dark': look(lit(page, 0.3 * even)), 'tilted': look(lit(turned(page, 15), edge))},
    'down': [[angle, side, bool(names['lines_run_down'](np.ascontiguousarray(np.rot90(lit(turned(page, angle), light), side)))) ]
             for angle, light in ((0, even), (4, corner), (-7, even), (10, corner), (-13, even), (-20, corner)) for side in (0, 1)],
}))
`;

// (a computer without Python, NumPy or OpenCV skips these)
const local = process.platform === 'win32' ? '.cache/conversao/py/Scripts/python.exe' : '.cache/conversao/py/bin/python';
const python = [local, process.platform === 'win32' ? 'python' : 'python3'].find((p) => (p !== local || existsSync(p)) && spawnSync(p, ['-c', 'import numpy, cv2']).status === 0);

describe.skipIf(!python)('the light on a photographed page', () => {
  type Seen = { same: boolean; least: number; most: number; size: boolean };
  const seen: { painted: boolean[]; light: Record<string, Seen>; down: [number, number, boolean][]; angles: Record<string, number>; level: Record<string, number[] | null> } = python
    ? JSON.parse(execFileSync(python, ['-X', 'utf8', '-c', SCRIPT], { encoding: 'utf8' }))
    : { painted: [], light: {}, down: [], angles: {}, level: {} };

  it('is left alone when it is even, bit by bit', () => {
    for (const name of ['page', 'soft', 'band', 'desk', 'border', 'empty']) expect(seen.light[name].same, name).toBe(true);
  });

  it('is lifted under a shadow, and is the same all over when it was dark', () => {
    for (const name of ['corner', 'edge', 'dark']) {
      expect(seen.light[name], name).toMatchObject({ same: false, size: true });
      expect(seen.light[name].least, name).toBeGreaterThan(name === 'dark' ? 200 : 130); // (0.25 and 0.35 of 235 before)
    }
    expect(seen.light.tilted.same).toBe(false);
  });

  it('what is painted over as the table is not the music', () => expect(seen.painted).toEqual([true, false, false]));

  it('and a page at an angle is not one on its side', () => {
    expect(seen.down.length).toBe(12);
    for (const [angle, side, down] of seen.down) expect(down, `${angle} degrees, ${side} quarters`).toBe(side === 1);
  });

  it('and is made level when it is far from it, its points found again in the photo', () => {
    for (const angle of ['9', '-12', '15', '-20']) expect(Math.abs(seen.angles[angle] + Number(angle)), angle).toBeLessThanOrEqual(1.5);
    for (const angle of ['3', '-4', '9']) expect(seen.level[angle], angle).toBe(null); // (homr flattens these)
    for (const angle of ['15', '-20']) for (const off of seen.level[angle] ?? [99]) expect(Math.abs(off), angle).toBeLessThanOrEqual(1);
  });
});
