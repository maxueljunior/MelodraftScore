// Item L35b: the words over and under a staff, and the fingerings (tools/leve/conversao/servico/homr_patch.py, PRINTED_TEXTS and
// FINGERINGS, the same code on the service and in the browser), run by Python on a page drawn here, with what homr read of
// it. The words themselves are read by RapidOCR, which is not here: the lines of text are given as it gives them.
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

class EncodedSymbol:
    def __init__(self, rhythm, pitch='.', x=None, slur='_'):
        self.rhythm, self.pitch, self.lift, self.position, self.slur, self.articulation = rhythm, pitch, '_', 'upper', slur, '_'
        self.coordinates = None if x is None else (x, 0)
class TextBox:
    def __init__(self, text, box, sure=1.0):
        self.text, self.sure = text, sure
        (self.left, self.top), (self.right, self.bottom) = box[0], box[2]
        self.height, self.width, self.center = self.bottom - self.top, self.right - self.left, (self.left + self.right) / 2
def module(name, **names):
    sys.modules[name] = types.ModuleType(name)
    vars(sys.modules[name]).update(names)
    return sys.modules[name]
for name in ('homr', 'homr.transformer'): module(name)
module('homr.model', Staff=object, BarLine=object, MultiStaff=object)
module('homr.simple_logging', eprint=lambda *words: None)
module('homr.staff_relations', _merge_grand_staff=None)
module('homr.transformer.vocabulary', EncodedSymbol=EncodedSymbol, nonote='.')
module('homr.type_definitions', NDArray=np.ndarray)
module('rapidocr', RapidOCR=object)
sys.modules['homr'].title_detection = module('homr.title_detection', TextBox=TextBox, _merge_texts=lambda boxes: boxes)
sys.modules['homr'].number_recognition = module('homr.number_recognition', StaffLines=object, NumberReader=object, crop_at=None,
    CROP_ABOVE=5, CROP_HEIGHT=80, CROP_PX=8, CROP_WIDTH=48, _symbol_x=None, _get_reader=lambda: object())
for name in ('long_rests', 'staffs_together', 'printed_texts', 'fingerings'):
    exec(getattr(homr_patch, name.upper()), vars(module('homr.' + name)))
texts, fingers = sys.modules['homr.printed_texts'], sys.modules['homr.fingerings']

UNIT, LEFT, GAP = 14, 80, 260
STEPS = {name: i for i, name in enumerate('CDEFGAB')}
def page(notes, words=(), side='left', triplets=False):
    """Two staffs with notes one after the other, each a pitch and what is printed beside it, and lines of text."""
    wide = LEFT + 110 * len(notes) + 80
    image, systems = np.full((3 * GAP, wide + 60), 235, np.uint8), []
    for s in range(2):
        top = GAP * (s + 1)
        for k in range(5): cv2.line(image, (LEFT, top + k * UNIT), (wide, top + k * UNIT), 60, 1)
        symbols = [EncodedSymbol('clef_G2', x=LEFT + 20)]
        for n, (pitch, *printed) in enumerate(notes):
            x = LEFT + 100 + 110 * n
            y = top + 4 * UNIT - (7 * int(pitch[1:]) + STEPS[pitch[0]] - 30) * UNIT // 2
            cv2.ellipse(image, (x, y), (9, 6), -20, 0, 360, 25, -1)
            cv2.line(image, (x - 8, y), (x - 8, y + 45), 40, 2) if side == 'above' else cv2.line(image, (x + 8, y), (x + 8, y - 45), 40, 2)
            for digit in printed:
                at = (x - 36, y + 9) if side == 'left' else (x - 8, top - 26 if side == 'above' else top + 5 * UNIT + 24)
                cv2.putText(image, digit, at, cv2.FONT_HERSHEY_SIMPLEX, 0.8, 20, 2, cv2.LINE_AA)
            symbols.append(EncodedSymbol('note_12' if triplets else 'note_4', pitch, x + 3, ('_', 'beamContinue')[triplets and n % 3 == 1]))
        grid = [types.SimpleNamespace(x=float(x), y=[top + k * UNIT for k in range(5)]) for x in range(LEFT, wide + 1, 10)]
        staff = types.SimpleNamespace(grid=grid, is_grandstaff=False, average_unit_size=float(UNIT), symbols=[], min_x=LEFT, max_x=wide)
        for symbol in symbols: symbol.melodraft_of = types.SimpleNamespace(staff=staff)
        systems.append([(staff, symbols)])
    image = cv2.GaussianBlur(image + np.random.default_rng(1).normal(0, 3, image.shape), (3, 3), 0).clip(0, 255).astype(np.uint8)
    boxes = [TextBox(text, [(x, y), (x + 13 * len(text), y), (x + 13 * len(text), y + 28), (x, y + 28)], *sure) for text, x, y, *sure in words]
    lanes = fingers.straighten(texts.lanes_of(systems), image)
    texts.put_texts(texts.find_texts(lanes, image, boxes, 'Allegro'))
    fingers.put_fingerings(fingers.find_fingerings(lanes, image, texts.wordy(boxes)))
    said = lambda name: [[[n - 1, *one] for n, s in enumerate(row[0][1]) for one in getattr(s, name, ())] for row in systems]
    return {'texts': said('melodraft_texts'), 'fingers': said('melodraft_fingers')}
C, G, B, E = 'C5', 'G4', 'B4', 'E5'
plain = [(C,), (G,), (B,), (E,), (C,), (G,)]
print(json.dumps({
    'lines': {t: texts.direction(t)[0] for t in ('rit.', 'pizz.', 'Solo', 'Tutti', 'poco a poco cresc.', 'p dolce', 'cresc. f', 'sul pont', 'TempoI', 'sempre staccato sempre staccato', 'rit. b', 'dim.e rit.', 'ad lib.', '12 a tempo', 'molto crese', 'D.C. al Fine', 'D.S. al Coda',
        'Violino', 'Am7', 'la la la', 'Johann Sebastian', 'mf', '34', 'dolce amor', 'sul G')},
    'words': page(plain, [('rit.', 395, 205), ('dolce', 280, 340), ('Allegro', 175, 200), ('pizz.', 178, 465)]),
    'no words': page(plain, [('rit.', 395, 205, 0.6), ('rit.', 395, 275), ('Violino', 175, 200), ('solo', 178, 335), ('meu', 285, 335), ('bem', 400, 336), ('que', 500, 335)]),
    'left': page([(C, '1'), (G, '2'), (B, '4'), (E, '3'), (C, '2'), (G, '1')]),
    'above': page([(C, '1'), (G, '2'), (B, '4'), (E, '3'), (C, '2'), (G, '1')], side='above'),
    'below': page([(C, '1'), (G, '2'), (B, '4'), (E, '3'), (C, '2'), (G, '1')], side='below'),
    'only one': page([(C, '2'), (G,), (B,), (E,), (C,), (G,)], side='above'),
    'triplets': page([(C,), (G, '3'), (B,), (E,), (C, '3'), (G,)], side='above', triplets=True),
    'none': page(plain),
}))
`;

// (a computer without Python, NumPy or OpenCV skips these)
const local = process.platform === 'win32' ? '.cache/conversao/py/Scripts/python.exe' : '.cache/conversao/py/bin/python';
const python = [local, process.platform === 'win32' ? 'python' : 'python3'].find(
  (p) => (p !== local || existsSync(p)) && spawnSync(p, ['-c', 'import numpy, cv2']).status === 0,
);

describe.skipIf(!python)('the words and the fingerings of a page', () => {
  const got = python
    ? JSON.parse(
        execFileSync(python, ['-X', 'utf8', '-c', SCRIPT], {
          encoding: 'utf8',
        }),
      )
    : ({} as never);

  it('knows the words of music, and what goes with them', () => {
    expect(got.lines).toMatchObject({
      'rit.': 'rit.',
      'pizz.': 'pizz.',
      Solo: 'Solo',
      Tutti: 'Tutti',
      'poco a poco cresc.': 'poco a poco cresc.',
    });
    expect(got.lines).toMatchObject({
      'p dolce': 'dolce',
      'cresc. f': 'cresc.',
      'sul pont': 'sul pont.',
      TempoI: 'Tempo I',
      'sempre staccato sempre staccato': 'sempre staccato',
      'rit. b': 'rit.',
      'dim.e rit.': 'dim. e rit.',
      'ad lib.': 'ad lib.',
      '12 a tempo': 'a tempo',
      'molto crese': 'molto cresc.',
      'D.C. al Fine': 'D.C. al Fine',
      'D.S. al Coda': 'D.S. al Coda',
      'sul G': 'sul G',
    });
  });

  it('leaves the other lines of text out', () => {
    for (const line of ['Violino', 'Am7', 'la la la', 'Johann Sebastian', 'mf', '34', 'dolce amor']) expect(got.lines[line], line).toBe('');
  });

  it('gives each text to the note it is over or under, but the tempo which the score has already', () => {
    expect(got.words.texts).toEqual([
      [
        [1, 'dolce', 1, false, false],
        [2, 'rit.', 1, true, false],
      ],
      [[0, 'pizz.', 1, true, false]],
    ]);
  });

  it('leaves out what was read with a doubt, what is on the staff and what is sung', () => {
    expect(got['no words'].texts).toEqual([[], []]);
  });

  it.each(['left', 'above', 'below'])('gives each finger to its note: %s', (side) => {
    const line = [1, 2, 4, 3, 2, 1].map((finger, note) => [note, finger, side]);
    expect(got[side].fingers).toEqual([line, line]);
  });

  it.each(['only one', 'triplets', 'none'])('takes nothing else for a finger: %s', (page) => {
    expect(got[page].fingers).toEqual([[], []]);
  });
});
