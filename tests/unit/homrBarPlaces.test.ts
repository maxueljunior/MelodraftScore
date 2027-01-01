// Item L23n2: each bar of the reading is given the bar line of the image that it is (tools/leve/conversao/servico/
// homr_patch.py, STAFF_PARSING_L23N2, the same code on the service and in the browser), run by Python on readings made here.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SCRIPT = `
import itertools, json, sys
import numpy as np
sys.path.insert(0, 'tools/leve/conversao/servico')
sys.dont_write_bytecode = True
import homr_patch
class BarLine:
    def __init__(self, x, y=100): self.center = (float(x), float(y))
class Point:
    def __init__(self, x): self.x, self.y = float(x), [80., 90., 100., 110., 120.]
class Staff:
    def __init__(self, lines):
        self.grid, self.symbols = [Point(x) for x in range(0, 1000, 10)], [BarLine(*(one if isinstance(one, tuple) else (one,))) for one in lines]
class Symbol:
    def __init__(self, rhythm, x): self.rhythm, self.x = rhythm, x
names = dict(itertools=itertools, np=np, BarLine=BarLine, Staff=Staff, EncodedSymbol=Symbol, PointMapping=object,
    _is_bar_token=lambda s: 'bar' in s.rhythm or 'repeat' in s.rhythm, _is_timed_token=lambda s: s.rhythm.startswith(('note', 'rest')), _token_x=lambda s: s.x)
exec(homr_patch.STAFF_PARSING_L23N2[0][1].rsplit('def parse_staff_image(', 1)[0], names)
def places(reading, lines):
    """reading: a place for a note, [place] for a bar; the lines: where the image has them"""
    symbols = [Symbol('barline', one[0]) if isinstance(one, list) else Symbol('note_4', one) for one in reading]
    names['_place_bar_lines'](symbols, Staff(lines), lambda p: p)
    return [round(s.melodraft_bar[0]) if hasattr(s, 'melodraft_bar') else None for s in symbols if s.rhythm == 'barline']
READING = [100, 150, 200, [225], 300, 350, 400, [440], 500, 550, 600, [640]]
print(json.dumps({
    'all': places(READING, [250, 450, 650]),
    'missed': places(READING, [250, 650]),
    'stem': places(READING, [250, 302, 450, 553, 650]),
    'double': places(READING, [250, 450, (640, 100), (648, 100)]),
    'piano': places(READING, [(250, 90), (252, 130), 450, 650]),
    'lost': places([100, 150, 200, [None], 300, 350, 400, [430], 500, 550, 600, [640]], [250, 450, 650]),
    'begin': places(READING, [20, 250, 450, 650]),
    'astray': places([100, 150, 420, [225], 300, 350, 400, [440], 500, 550, 600, [640]], [250, 450, 650]),
    'more bars': places([100, 150, [170], 200, [225], 300, 350, 400, [440], 500, 550, 600, [640]], [250, 450, 650]),
    'none': places(READING, []),
}))
`;

const python = process.platform === 'win32' ? (existsSync('.cache/conversao/py/Scripts/python.exe') ? '.cache/conversao/py/Scripts/python.exe' : 'python') : 'python3';
// (a computer without Python or NumPy skips these)
const missing = spawnSync(python, ['-c', 'import numpy']).status !== 0;

describe.skipIf(missing)('the bar lines of the reading in the image', () => {
  const found: Record<string, (number | null)[]> = missing ? {} : JSON.parse(execFileSync(python, ['-c', SCRIPT], { encoding: 'utf8' }));

  it('are the lines between the notes of the two measures', () => {
    expect(found.all).toEqual([250, 450, 650]);
    expect(found.lost).toEqual([250, 450, 650]);
    expect(found.astray).toEqual([250, 450, 650]);
  });
  it('are one line when it is a double bar, or goes through the two staffs of a piano', () => {
    expect(found.double).toEqual([250, 450, 644]);
    expect(found.piano).toEqual([251, 450, 650]);
  });
  it('say nothing when the line was not seen, and the others stay', () => {
    expect(found.missed).toEqual([250, null, 650]);
    expect(found.none).toEqual([null, null, null]);
    expect(found['more bars']).toEqual([null, 250, 450, 650]);
  });
  it('are neither a stem nor the line a staff begins with', () => {
    expect(found.stem).toEqual([250, 450, 650]);
    expect(found.begin).toEqual([250, 450, 650]);
  });
});
