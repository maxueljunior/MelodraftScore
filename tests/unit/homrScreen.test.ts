// Item L23w: the dots of a screen taken off the photo of a page shown on it (tools/leve/conversao/servico/homr_patch.py,
// SCREEN, the same code on the service and in the browser), run by Python on a page drawn here by a formula.
import { execFileSync, spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const SCRIPT = `
import json, sys, types
import numpy as np
sys.path.insert(0, 'tools/leve/conversao/servico')
sys.dont_write_bytecode = True
import homr_patch
blurs = []
def blur(image, size, sigma):
    blurs.append(sigma)
    fall = lambda n: np.exp(-2 * (np.pi * sigma * np.fft.fftfreq(n)) ** 2)
    gray = np.fft.ifft2(np.fft.fft2(image[:, :, 0].astype(float)) * np.outer(fall(image.shape[0]), fall(image.shape[1]))).real
    return np.repeat(gray[:, :, None], 3, 2)
cv2 = types.SimpleNamespace(COLOR_BGR2GRAY=0, cvtColor=lambda image, _: image[:, :, 0], GaussianBlur=blur)
names = {'np': np, 'cv2': cv2, 'NDArray': np.ndarray, 'eprint': lambda *a: None}
exec(homr_patch.SCREEN, names)
W, H, UNIT = 768, 1280, 16
y, x = np.mgrid[0:H, 0:W].astype(float)
def page(tilt=0.01, stems=40):
    v = y - tilt * x
    ink = np.zeros((H, W))
    for top in (150, 650, 1130):
        for line in range(5):
            ink = np.maximum(ink, np.clip(1.5 - np.abs(v - top - line * UNIT), 0, 1))
        if stems:
            ink = np.maximum(ink, (np.abs(v - top) < 60) * np.clip(1.5 - np.abs((x % stems) - stems / 2), 0, 1))
    noise = np.random.default_rng(1).normal(0, 6, (H, W))
    return 215 - 190 * ink + noise
def dots(apart, strong, turn=0.02):
    a, b = x + turn * y, y - turn * x
    return 1 + strong * np.cos(2 * np.pi * a / apart) + strong * np.cos(2 * np.pi * b / apart)
def look(gray, crop=None):
    image = np.repeat(np.clip(gray, 0, 255).astype(np.uint8)[:, :, None], 3, 2)
    if crop:
        image = image[:crop]
    blurs.clear()
    out = names['smooth_screen'](image)
    # what is left between the staffs, where the paper is plain
    return {'same': out is image, 'blur': blurs[0] if blurs else 0, 'left': float(np.std(out[350:450, 100:660, 0])) if not crop else 0}
dark = page() * dots(2.9, 0.12); dark[:, 500:] = 8
print(json.dumps({
    'paper': look(page()), 'dense': look(page(stems=11)), 'turned': look(page(tilt=0.25)),
    'fine': look(page() * dots(2.3, 0.05)), 'screen': look(page() * dots(2.9, 0.12)), 'near': look(page() * dots(4.6, 0.2)),
    'beside': look(dark), 'faint': look(page() * dots(2.9, 0.005)), 'strip': look(page() * dots(2.9, 0.12), crop=200),
}))
`;

const python = process.platform === 'win32' ? 'python' : 'python3';
// (a computer without Python or NumPy skips these)
const missing = spawnSync(python, ['-c', 'import numpy']).status !== 0;

describe.skipIf(missing)('the dots of a screen in a photo', () => {
  it('are smoothed away, and any other photo stays as it is', () => {
    type Seen = { same: boolean; blur: number; left: number };
    const seen: Record<string, Seen> = JSON.parse(execFileSync(python, ['-X', 'utf8', '-c', SCRIPT], { encoding: 'utf8' }));
    for (const name of ['paper', 'dense', 'turned', 'faint', 'strip']) expect(seen[name].same, name).toBe(true);
    for (const name of ['fine', 'screen', 'near', 'beside']) expect(seen[name].same, name).toBe(false);
    for (const name of ['fine', 'screen', 'near']) expect(seen[name].left, name).toBeLessThan(6);
    // half of the distance between the dots
    expect(seen.fine.blur).toBeCloseTo(1.15, 1);
    expect(seen.screen.blur).toBeCloseTo(1.45, 1);
    expect(seen.near.blur).toBeCloseTo(2.3, 1);
  }, 30_000);
});
