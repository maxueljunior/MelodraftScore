// Item L23y: the words that are sung (tools/leve/conversao/servico/homr_patch.py, LYRICS, the same code on the service and in
// the browser), run by Python on a page drawn here, with what homr read of it. RapidOCR is not here: each letter is a block
// on the page, and what the reader would say of a strip is told by the blocks on it.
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
    def __init__(self, rhythm, pitch='.', x=None):
        self.rhythm, self.pitch, self.lift, self.position, self.slur, self.articulation = rhythm, pitch, '_', 'upper', '_', '_'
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
for name in ('long_rests', 'staffs_together', 'lyrics', 'printed_texts', 'fingerings'):
    exec(getattr(homr_patch, name.upper()), vars(module('homr.' + name)))
sung, texts, fingers = (sys.modules['homr.' + name] for name in ('lyrics', 'printed_texts', 'fingerings'))

UNIT, LEFT, GAP, STEP = 14, 80, 330, 120
queue = []
def read(reader, strips):
    """What RapidOCR says of each strip: its letters, where each one is, how sure, and whether a space is before it."""
    result = []
    for strip in strips:
        runs = sung._runs((strip[:, :, 0] < 128).sum(0) > 4)
        row, last = [], -99
        for a, b in runs:
            letter, sure = queue.pop(0)
            row.append((letter, (a + b) / 2 / strip.shape[1], sure, a - last > 7))
            last = b
        result.append(row)
    return result
sung._recognize = read

def page(rows, count=6, rest=None):
    """Two staffs of quarter notes. rows: for each staff, its lines of words: [(what, from which note, how far to the right of it, how sure)];
    '-' and '__' (a line as long as the third value) are drawn between or after."""
    wide = LEFT + 100 + STEP * count
    image, systems, boxes = np.full((3 * GAP, wide + 60, 3), 240, np.uint8), [], []
    queue.clear()
    for s, lines in enumerate(rows):
        top = 120 + GAP * s
        for k in range(5): cv2.line(image, (LEFT, top + k * UNIT), (wide, top + k * UNIT), (60, 60, 60), 1)
        symbols = [EncodedSymbol('clef_G2', x=LEFT + 20)]
        for n in range(count):
            x = LEFT + 100 + STEP * n
            if n == rest:
                symbols.append(EncodedSymbol('rest_4', x=x))
                continue
            cv2.ellipse(image, (x, top + 2 * UNIT), (9, 6), -20, 0, 360, (25, 25, 25), -1)
            cv2.line(image, (x + 8, top + 2 * UNIT), (x + 8, top + 2 * UNIT - 45), (40, 40, 40), 2)
            symbols.append(EncodedSymbol('note_4', 'B4', x + 3))
        for k, line in enumerate(lines):
            middle, ends = top + 4 * UNIT + 40 + 36 * k, []
            for what, note, off, *more in line:
                x = LEFT + 100 + STEP * note + off
                if what == '-':
                    cv2.line(image, (x - 3, middle + 1), (x + 3, middle + 1), (30, 30, 30), 2)
                    continue
                if what == '__':
                    cv2.line(image, (x, middle + 8), (x + more[0], middle + 8), (30, 30, 30), 2)
                    continue
                left = x - (12 * len(what) - 3) // 2
                for i, letter in enumerate(what):
                    queue.append((letter, more[0] if more else 1.0))
                    cv2.rectangle(image, (left + 12 * i, middle - 10), (left + 12 * i + 8, middle + 9), (30, 30, 30), -1)
                boxes.append(TextBox(what, [(left - 3, middle - 13), (left + 12 * len(what), middle - 13), (left + 12 * len(what), middle + 13), (left - 3, middle + 13)]))
                ends.append(left)
        grid = [types.SimpleNamespace(x=float(x), y=[top + k * UNIT for k in range(5)]) for x in range(LEFT, wide + 1, 10)]
        staff = types.SimpleNamespace(grid=grid, is_grandstaff=False, average_unit_size=float(UNIT), symbols=[], min_x=LEFT, max_x=wide)
        for symbol in symbols: symbol.melodraft_of = types.SimpleNamespace(staff=staff)
        systems.append([(staff, symbols)])
    lanes = fingers.straighten(texts.lanes_of(systems), image)
    staffs = [row[0][0] for row in systems]
    found = sung.find_sung(lanes, sung.read_rows(image, types.SimpleNamespace(), staffs, boxes, lambda text: bool(texts.direction(text)[0])))
    sung.put_sung(found, image)
    return [[[n - 1, *one[:4]] for n, symbol in enumerate(row[0][1]) for one in getattr(symbol, 'melodraft_sung', ())] for row in systems]
line = lambda *words: [(word, note, 0) for note, word in enumerate(words) if word]
print(json.dumps({
    'words': page([[line('Quan', 'do', 'a', 'noi', 'te', 'ca') + [('-', 0, 60), ('-', 3, 60), ('-', 5, 50)]], [line('i', 'vem', 'a', 'lu', 'a', 'cheia') + [('-', 3, 60)]]]),
    'verses': page([[line('1.Vem', 'meu', 'bom', 'mar', 'de', 'sal'), line('2.Vai', 'meu', 'mau', 'mal', 'de', 'sol')], []]),
    'held': page([[[('Luz', 0, 0), ('__', 0, 30, 290), ('que', 3, 0), ('vem', 4, 0), ('mar', 5, 0)]], [line('meu', 'bem', 'que', 'vem', 'do', 'mar')]]),
    'rest': page([[line('meu', 'bem', '', 'vem', 'do', 'mar')], []], rest=2),
    'chords': page([[line('Am', 'G7', 'C', 'Dm', 'F', 'G')], []]),
    'foot': page([[line('uma', 'linha', 'de', 'texto')], [[(word, 0, 55 + 83 * k) for k, word in enumerate(('texto', 'que', 'ao', 'pe', 'da', 'folha', 'diz'))]]]),
    'doubt': page([[line('meu', 'bem', 'que') + [('vem', 3, 44), ('do', 4, 0), ('mar', 5, 0, 0.2)]], []]),
    'loud': page([[line('sfpp', 'f', 'mfp', 'sfpp', 'fpp', 'JP')], []]),
    'pedal': page([[line('Ped.', 'Led.', 'Ped.', 'Led.2', 'Red.', 'ed.')], []]),
    'sentence': page([[line('uma', '', '', 'frase', '', '', 'sobre', '', '', 'as', '', '', 'notas', 'dela')], []], count=14),
    'players': page([[line('dolce', '', 'cresc.', '', 'rit.')], []]),
}))
`;

// (a computer without Python, NumPy or OpenCV skips these)
const local = process.platform === 'win32' ? '.cache/conversao/py/Scripts/python.exe' : '.cache/conversao/py/bin/python';
const python = [local, process.platform === 'win32' ? 'python' : 'python3'].find(
  (p) => (p !== local || existsSync(p)) && spawnSync(p, ['-c', 'import numpy, cv2']).status === 0,
);

describe.skipIf(!python)('the words that are sung', () => {
  // for each staff: [note, verse, text, syllabic, extend]
  const got = python
    ? JSON.parse(execFileSync(python, ['-X', 'utf8', '-c', SCRIPT], { encoding: 'utf8' }))
    : ({} as never);

  it('gives each syllable to its note, with its hyphens, also over the end of a system', () => {
    expect(got.words).toEqual([
      [
        [0, 1, 'Quan', 'begin', ''],
        [1, 1, 'do', 'end', ''],
        [2, 1, 'a', 'single', ''],
        [3, 1, 'noi', 'begin', ''],
        [4, 1, 'te', 'end', ''],
        [5, 1, 'ca', 'begin', ''],
      ],
      [
        [0, 1, 'i', 'end', ''],
        [1, 1, 'vem', 'single', ''],
        [2, 1, 'a', 'single', ''],
        [3, 1, 'lu', 'begin', ''],
        [4, 1, 'a', 'end', ''],
        [5, 1, 'cheia', 'single', ''],
      ],
    ]);
  });

  it('keeps each verse apart, with its number', () => {
    expect(got.verses[0].filter(([, verse]: [number, number]) => verse === 1).map((one: unknown[]) => one[2])).toEqual(['1. Vem', 'meu', 'bom', 'mar', 'de', 'sal']);
    expect(got.verses[0].filter(([, verse]: [number, number]) => verse === 2).map((one: unknown[]) => one[2])).toEqual(['2. Vai', 'meu', 'mau', 'mal', 'de', 'sol']);
    expect(got.verses[1]).toEqual([]);
  });

  it('holds a syllable as far as the line after it goes', () => {
    expect(got.held[0].slice(0, 3)).toEqual([
      [0, 1, 'Luz', 'single', 'start'],
      [2, 1, '', '', 'stop'],
      [3, 1, 'que', 'single', ''],
    ]);
  });

  it('gives nothing to a rest', () => {
    expect(got.rest[0].map((one: unknown[]) => one[0])).toEqual([0, 1, 3, 4, 5]);
  });

  it('leaves out a syllable that was not read well, or which may be of two notes', () => {
    expect(got.doubt[0].map((one: unknown[]) => one[2])).toEqual(['meu', 'bem', 'que', 'do']);
  });

  it.each(['chords', 'loud', 'pedal', 'players', 'sentence'])('takes nothing else for words: %s', (page) => {
    expect(got[page]).toEqual([[], []]);
  });

  it('leaves out a line of text which is not where the notes are', () => {
    expect(got.foot[1]).toEqual([]);
  });
});
