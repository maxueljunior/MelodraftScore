// Item L38b: a phone's JPEG with a second picture (MPO) is taken, and a see-through PNG is put on white before homr
// (tools/leve/conversao/servico/probe.py and homr_patch.py, ON_WHITE), run by Python with stand-ins for Pillow and
// OpenCV: neither is on every machine. The same with the real ones, in the service's image: docs/LEVE-REGISTRO.md, L38b.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const python = process.platform === 'win32' ? 'python' : 'python3';
const run = (script: string, ...args: string[]) => execFileSync(python, ['-B', '-X', 'utf8', '-c', script, ...args], { encoding: 'utf8' });

// probe.py with a Pillow whose image has the format written in the file
const PROBE = `
import runpy, sys, types
class Image:
    MAX_IMAGE_PIXELS = 1
    @staticmethod
    def open(path):
        with open(path) as f:
            return Opened(f.read())
class Opened:
    def __init__(self, format):
        self.format, self.size = format, (4000, 3000)
    def __enter__(self): return self
    def __exit__(self, *a): pass
    def load(self): pass
sys.modules['PIL'] = types.SimpleNamespace(Image=Image)
sys.argv = ['probe.py', 'image', sys.argv[1]]
runpy.run_path('tools/leve/conversao/servico/probe.py', run_name='__main__')
`;

// on_white with an OpenCV whose "PNG" holds its pixels in a numpy file after a header
const WHITE = `
import ast, io, json, sys
import numpy as np
def decode(data, flags):
    return np.load(io.BytesIO(bytes(data[64:])))
def encode(kind, image):
    out = io.BytesIO()
    np.save(out, image)
    return True, np.frombuffer(out.getvalue(), np.uint8)
cv2 = type('cv2', (), {'IMREAD_UNCHANGED': -1, 'imdecode': staticmethod(decode), 'imencode': staticmethod(encode)})
tree = ast.parse(open('tools/leve/conversao/servico/homr_patch.py', encoding='utf-8').read())
exec(next(n.value.value for n in tree.body if isinstance(n, ast.Assign) and getattr(n.targets[0], 'id', '') == 'ON_WHITE'))
def png(kind, pixels, extra=b''):
    out = io.BytesIO()
    np.save(out, pixels)
    head = b'\\x89PNG\\r\\n\\x1a\\n' + bytes(17) + bytes([kind]) + extra
    return head.ljust(64, b'\\0') + out.getvalue()
def after(data):
    with open(sys.argv[1], 'wb') as f:
        f.write(data)
    on_white(sys.argv[1])
    with open(sys.argv[1], 'rb') as f:
        left = f.read()
    return None if left == data else np.load(io.BytesIO(left)).tolist()
# black ink, black nothing, half a black, and a red one that shows
rgba = np.array([[[0, 0, 0, 255], [0, 0, 0, 0], [0, 0, 0, 128], [0, 0, 200, 255]]], np.uint8)
tall = np.tile(rgba, (600, 1, 1))
wide = rgba.astype(np.uint16) * 257
print(json.dumps({
    'rgba': after(png(6, rgba)), 'gray': after(png(4, rgba)), 'palette': after(png(3, rgba, b'tRNS')), 'deep': after(png(6, wide)),
    'tall': [len(after(png(6, tall))), after(png(6, tall))[599]],
    'opaque': after(png(2, rgba[:, :, :3])), 'jpeg': after(b'\\xff\\xd8' + bytes(70)),
}))
`;

const missing = spawnSync(python, ['-c', 'import numpy']).status !== 0;

describe.skipIf(spawnSync(python, ['--version']).status !== 0)('a JPEG with a second picture', () => {
  it('is taken as the JPEG it is, one page; another format still is not', () => {
    const dir = mkdtempSync(join(tmpdir(), 'mpo-'));
    const file = join(dir, 'p01.jpg');
    const probe = (format: string) => {
      writeFileSync(file, format);
      return JSON.parse(run(PROBE, file)) as unknown;
    };
    for (const format of ['MPO', 'JPEG', 'PNG']) expect(probe(format)).toEqual({ images: [{ width: 4000, height: 3000 }] });
    expect(probe('WEBP')).toEqual({ error: 'unsupported_format' });
    rmSync(dir, { recursive: true, force: true });
  });
});

describe.skipIf(missing)('a see-through PNG', () => {
  it('is written over on white paper; an opaque image is left as it is', () => {
    const dir = mkdtempSync(join(tmpdir(), 'white-'));
    const row = [[0, 0, 0], [255, 255, 255], [127, 127, 127], [0, 0, 200]];
    const out = JSON.parse(run(WHITE, join(dir, 'p01.png'))) as Record<string, unknown>;
    expect(out).toEqual({ rgba: [row], gray: [row], palette: [row], deep: [row], tall: [600, row], opaque: null, jpeg: null });
    rmSync(dir, { recursive: true, force: true });
  });

  it('is what the service and the browser do before homr', () => {
    for (const path of ['tools/leve/conversao/servico/homr_run.py', 'tools/leve/conversao/homr-web/melodraft_homr.py']) {
      expect(readFileSync(path, 'utf8')).toMatch(/on_white\(path\)/);
    }
  });
});
