// Item L42: the numbers of a book of exercises, which homr reads as 8va signs and as endings, are told from the real ones by
// the line these have after them (tools/leve/conversao/servico/homr_patch.py, PRINTED_SIGNS, the same code on the service and
// in the browser), run by Python on staffs drawn here.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SCRIPT = `
import json, sys, types
import cv2
import numpy as np
sys.path.insert(0, 'tools/leve/conversao/servico')
sys.dont_write_bytecode = True
import homr_patch
said = []
for name in ('homr', 'homr.simple_logging'): sys.modules[name] = types.ModuleType(name)
sys.modules['homr.simple_logging'].eprint = lambda *words: said.append(' '.join(map(str, words)))
signs = types.ModuleType('homr.printed_signs')
exec(homr_patch.PRINTED_SIGNS, vars(signs))

UNIT, TOP = 12, 100
class Symbol:
    def __init__(self, rhythm, x): self.rhythm, self.coordinates = rhythm, np.array([float(x), 80.0])
# A staff with a note each 60 pixels, as homr cuts it out of a photo: old paper, with nothing (white) over and under it.
# line: what follows the sign at x: dashes, a bracket or nothing
def staff(words, line=None, at=None, end=1200, paper=190, noise=6, seed=1):
    image = np.full((256, 1280), 255.0)
    image[40:216] = paper + np.random.default_rng(seed).normal(0, noise, (176, 1280))
    image = image.clip(0, 255).astype(np.uint8)
    for i in range(5): cv2.line(image, (20, TOP + UNIT * i), (1260, TOP + UNIT * i), 60, 1)
    result, x = [], 100
    for word in words:
        result.append(Symbol(word, x))
        if word.startswith('note'):
            cv2.ellipse(image, (x, TOP + 24), (8, 6), 0, 0, 360, 40, -1)
            cv2.line(image, (x + 7, TOP + 24), (x + 7, TOP - 14), 40, 1)
            x += 60
        elif word.startswith(('octaveShift_', 'voltaStart')):
            cv2.putText(image, '8', (x - 7, TOP - 22), cv2.FONT_HERSHEY_SIMPLEX, 0.7, 40, 2)
            here = line if at is None or at == x else None
            if here == 'dashes':
                for a in range(x + 12, end, 16): cv2.line(image, (a, TOP - 34), (min(a + 9, end), TOP - 34), 90, 1)
            if here == 'bracket': cv2.line(image, (x - 10, TOP - 42), (end, TOP - 42), 60, 1)
    shape = types.SimpleNamespace(grid=[types.SimpleNamespace(x=float(g), y=[float(TOP + UNIT * i) for i in range(5)]) for g in range(0, 1280, 20)])
    return types.SimpleNamespace(image=image, staff=shape, unit=float(UNIT), result=result)
def look(*staffs):
    del said[:]
    changed = signs.drop_numbers(list(staffs))
    return {'changed': changed, 'said': said[:], 'left': [[s.rhythm for s in r.result if not s.rhythm.startswith('note')] for r in staffs],
            'notes': [sum(s.rhythm.startswith('note') for s in r.result) for r in staffs]}
notes = ['note_8'] * 6
print(json.dumps({
    'the number 8': look(staff(['octaveShift_8va', *notes, 'barline', *notes])),
    'a closed one': look(staff(['octaveShift_8va', *notes, 'octaveShiftStop', 'barline', *notes])),
    'an 8va': look(staff(['octaveShift_8va', *notes, 'octaveShiftStop', 'barline', *notes], 'dashes', end=440)),
    'an 8va to the end of the line': look(staff(['note_8', 'octaveShift_8va', *notes, *notes], 'dashes')),
    'an 8va of one note': look(staff(['note_8', 'octaveShift_8va', 'note_8', 'octaveShiftStop', *notes])),
    'an 8va, then the number 8': look(staff(['octaveShift_8va', *notes, 'octaveShiftStop', 'octaveShift_8va', *notes], 'dashes', at=100, end=440)),
    'an 8vb': look(staff(['octaveShift_8vb', *notes])),
    'numbers as endings': look(staff(['voltaStart', *notes, 'repeatEnd', 'voltaStop', 'repeatStart', 'voltaStart', *notes, 'repeatEnd', 'voltaStop']),
                               staff(['voltaStart', *notes, 'repeatEnd', 'voltaStop'], seed=2)),
    'endings': look(staff([*notes, 'voltaStart', *notes, 'repeatEnd', 'voltaStop', 'barline', 'voltaStart', 'note_4', 'voltaDiscontinue'], 'bracket')),
    'endings, the line of one out of the image': look(staff([*notes, 'voltaStart', *notes, 'repeatEnd', 'voltaStop'], 'bracket'), staff(['voltaStart', *notes, 'voltaStop'], seed=2)),
    'endings, their lines out of the image': look(staff([*notes, 'voltaStart', *notes, 'repeatEnd', 'voltaStop', 'barline', 'voltaStart', 'note_4', 'voltaStop'])),
    'a first ending alone, its line out of the image': look(staff([*notes, 'barline', 'voltaStart', *notes, 'repeatEnd', 'voltaStop'])),
    'a second ending alone': look(staff([*notes, 'repeatEnd', 'voltaStart', *notes, 'voltaStop'])),
    'neither': look(staff([*notes, 'barline', *notes])),
}))
`;

// (a computer without Python, NumPy or OpenCV skips these)
const local = process.platform === 'win32' ? '.cache/conversao/py/Scripts/python.exe' : '.cache/conversao/py/bin/python';
const python = [local, process.platform === 'win32' ? 'python' : 'python3'].find((p) => (p !== local || existsSync(p)) && spawnSync(p, ['-c', 'import numpy, cv2']).status === 0);

interface Looked {
  changed: boolean;
  said: string[];
  left: string[][];
  notes: number[];
}

describe.skipIf(!python)('homr: numbers of exercises read as 8va signs and as endings (L42)', () => {
  const read: Record<string, Looked> = python ? JSON.parse(execFileSync(python, ['-X', 'utf8', '-c', SCRIPT], { encoding: 'utf8' })) : {};

  it('a number read as an 8va sign goes, with its end, and the notes stay', () => {
    expect(read['the number 8']).toMatchObject({ changed: true, left: [['barline']], notes: [12] });
    expect(read['a closed one']).toMatchObject({ changed: true, left: [['barline']], notes: [12] });
    expect(read['the number 8'].said).toEqual(['Numbers read as 8va signs or endings: 1']);
  });

  it('an 8va sign with its dashes stays, and so does one over a single note, and an 8vb', () => {
    expect(read['an 8va'].left).toEqual([['octaveShift_8va', 'octaveShiftStop', 'barline']]);
    expect(read['an 8va to the end of the line'].left).toEqual([['octaveShift_8va']]);
    expect(read['an 8va of one note'].left).toEqual([['octaveShift_8va', 'octaveShiftStop']]);
    expect(read['an 8vb'].left).toEqual([['octaveShift_8vb']]);
    expect(read['an 8va, then the number 8'].left).toEqual([['octaveShift_8va', 'octaveShiftStop']]);
  });

  it('numbers read as endings go, on the whole page', () => {
    expect(read['numbers as endings']).toMatchObject({ changed: true, left: [['repeatEnd', 'repeatStart', 'repeatEnd'], ['repeatEnd']], notes: [12, 6] });
  });

  it('endings stay: one with its line, or one after another, is enough for the page', () => {
    for (const name of ['endings', 'endings, the line of one out of the image', 'endings, their lines out of the image', 'a first ending alone, its line out of the image', 'a second ending alone', 'neither']) {
      expect(read[name].changed, name).toBe(false);
    }
  });
});
