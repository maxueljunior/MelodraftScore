// Item L35: how loud, the hairpins and the articulations of a clean page (tools/leve/conversao/servico/homr_patch.py, PRINTED_MARKS,
// the same code on the service and in the browser), run by Python on a page drawn here, with what homr read of it. The words
// ("p", "mf") are of a music font which the two small networks were not trained with (Leipzig, of Verovio).
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SCRIPT = `
import base64, json, sys, types
import cv2
import numpy as np
sys.path.insert(0, 'tools/leve/conversao/servico')
sys.dont_write_bytecode = True
import homr_patch

class EncodedSymbol:
    def __init__(self, rhythm, pitch='.', x=None, articulation='_'):
        self.rhythm, self.pitch, self.lift, self.position, self.slur, self.articulation = rhythm, pitch, '_', 'upper', '_', articulation
        self.coordinates = None if x is None else (x, 0)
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
sys.modules['homr'].title_detection = module('homr.title_detection', TextBox=object, _merge_texts=lambda boxes: boxes)
sys.modules['homr'].number_recognition = module('homr.number_recognition', StaffLines=object, NumberReader=object, crop_at=None,
    CROP_ABOVE=5, CROP_HEIGHT=80, CROP_PX=8, CROP_WIDTH=48, _symbol_x=None, _get_reader=lambda: object())
def without(symbols, gone):
    symbols[:] = [s for s in symbols if not any(s is one for one in gone)]
for name in ('long_rests', 'staffs_together', 'printed_texts', 'fingerings', 'printed_marks'):
    exec(getattr(homr_patch, name.upper()), vars(module('homr.' + name)))
    sys.modules['homr.printed_texts' if name == 'printed_texts' else 'homr']._without = without
texts, fingers, marks = (sys.modules['homr.' + name] for name in ('printed_texts', 'fingerings', 'printed_marks'))

WORDS = cv2.imdecode(np.frombuffer(base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAWwAAAA4CAAAAAD8nJ0wAAAH/klEQVR42u1caXAUVRD+JpsTEoLk5FgVISBHYlCQaKyICAERhHAECGo8S6uUQ0s8QOUSSy2PKu8D8YhAkBgRlChBS8QDNYIgBDQaIrGQXBAWXHJstu2ebEK21D8zb2JSNa9q3kzvVr755tt+/brfG9AIdmuvFmBLYItti203W2xbbLvZYtti22LbzRbbFttuttgdrQV2DBp06Gj0AJMY1aUY2sUSdid/rU8ObbXcP9cnGbwPdYD214o+zGRSvRmM/BQN6PWLBezeT3MAzhKfVTg+CIjdZwipI4j9UwLin8wdg5eMQ5zKhGP+uvswQTm5k1OB69fehMm65ZoFZLyTjWs6q9g/9ECXYnJlIMO4IpcBTxO9iJA6xeRqRwLLiV5BqIet6mHAXKLnEdlJxS6LB5bSqQuAUUYhmiYByU20mGNRrVpyjWOAoR56jJGPEzWkAgl1uuXqlGI3sOsE19AT/AAzjWKs4D/OoRIO2l29atk9zMhvUFUIdM++m603qZyDdpinU4otKo8nmsanXIMQxfz0IS7KYYjZaskJcqSbNjHyOKIizpO7n6Z32DIWs//vPNv1qFAHYoAR0w1iLGvkEBSBnuzYD6ll9wAjTw5DFP+Yy4G7vWyFIhaIeLRTpn5PC4ffiUqn3VplEKJcaoVnOXLPy/haLbn9HJjwLl8sztxJtFOobiDyLsoylvn972FkCD/AUHMQS0SEEivIzZcS+1iLdQNbWpUZvH9UkDWliaFWxIsjVYOCgaaSoH5s1JdEOvVPf9wv4dBc8fk2d337W0C5aT13/dzuZsv7AXcDo81x9Wt7xgZgopd+vH148s0qq7ECzuyGNTQ+FQc8TrXzwqHd0FTgdDp7tNBIN4bLEL3PVNUqvfq/FTvLOKaftaNHNof/97L0aTNcXQR8KWIGz+ur0pJZ7G6fJ1wosfDr/LZPkK5Akg4vttYWtXrE66Nn50KjC9P3b+b8/YBDzXj8avqng9MLoT28NG8GEL198CU82eztWYzD1/G3MXnyBImGkL8Assv4/PIg7lIdCmPIISClks+F/XwfjCnlbmMSR/FzlISRzEeogXMw9D5NlCE3UuMkp/oWkLsbMKCebmLUVVTFbj5IvpGgKBmsmUUsmXUCXBZMj0eEXHDL6tgJGe0B5gZP2zz7w4P3YmsVXyzkKXKSjHQ1TrJk1Hh84OKsNbjuPSA+Gxs4fZ0l33wn3TBT4Ls93CVEWDA/6uSGBPusIq/Mj+Gq1rPrF7wQBCmPIm6RJIePP5SQ/mX1AYBThrBp2HwCyAzEGvjE/l66FPOSDLcif/pWuov9LHNU2+7UvBg9DielMr2mq6RqfDSqKcPuiMPRQmBihK7ybJTxiLlItgqadikSOxVWefZIP8uk2G082/MMkO9uyXvL+eihgvOuwleBdR5RuaYAOG8k1pHu2Ht2XnqKvx8QZ97/rBDbWyR9mt990pSJvZCPNa2/ZjEfiSpIJ1byDJADdJ+ADQ0suYZcHlAzgSfC9ZuPMoVexVkDooZaIPbBE5IqtOQi5X9yFzdQ5Ybvkc+4C5NqrJp/yW6TVZAOYq337QamhugTQhaK97IrOuHedKMesq8wP9ZHW7GcprvylX7WFZpKsXObuOspny2rB548SxXxHF3lQxyrLxiM9c3T43POFFnaCRhjXuyxloXscX5Wuul97bZNz8Ji+eIzHuHZyjJWD5fUPT36Gv9jRDwWAyvoj4jnXVKEjDQHPV4Sp8NWrEKJFgGVLZZEa63cbFXqt6QoWvdxrNyyiId+VoMy3lsZdj7R+cy3jCQDGU7HklIbt8ntlptC9kZJom7Jjr9MKKmt22OSoCWbxfRb9ZOYinsSbuW0L3bZbRrURpGig8y+udQtfvytxq2B38jlFFPIv9Wguf5S3nZJsdQ6ae39i7uJKl/SobXcOWbG/1pQ0T8tRCHxpKUIHoG6pcDl7Icv33XafX/Sx3EQsfuby3j032uGVSWNNt3vPlOgMGZv1ycb6zcMKlavyGvwhYAHzUHdzhCDLSGZ6TefzGHrPFIZRvQkO8v6fcfYG5vLeAkBc0yuJ/JxLazy7Cy/EaRgAJ3RvU4yvdAT7bYjtppvd4k5iOOcpTrKrSAny0Ih1X4LgPtMg7bJs7ccl0mgm/WeTa/dWcKnHXzcZhRjz12y9/CVF5jQR3HluOBD7j8RV+Y4V7lwM19JgE0ZotKzp4qZ3w4uvRhI8FBjDAcUt0GI70MRyJ52MzPeqpbcjlA49hBJzPiBqCQeAd+Qvgy/RsHuz5khKflH9zrrtXaF8Y220UfcrzSKIVsb88jdXVJ2tU0K9Pt15Kuo+d2h+eSJBQY0ksIw8kq9rK6GWB9Fik5zV4tVQNxcoxif81GJvFpgmWJ2u/k4hvxaaEt8EzDHlErgERVvsvtEX3CxXsOEpl1tuWdvlBF07AD/zKsNF47iI3l0keGN4v9usjNTQJf63mSTReYvKR24Uskmsu88+1xfS7RcbFnTeUtmiHHG34LsxdUd8RQZeUg1u/5ABq0DYirESuZShrbwfUpVit2OrSEe0z1cTfatMI5xC2Irv4uGY5NydgvQq2ZbJIK26dZ9CD/yRRQC3qdOKjblaF04E0kw4yxlUdrZGkLWqidX5XQ4ga4bm62jMVpvDcFvUqcVm9YnB/dZZO6tgP1XhUdk7LWC3M9jw6KvbX0bbN/osJjrDiiC1uz/Saf9mv3vIG2xbbHtZotti223f2l/A2qHRR/cDJOqAAAAAElFTkSuQmCC'), np.uint8), cv2.IMREAD_GRAYSCALE)
PLACE = {'p': (4, 40), 'mf': (92, 48), 'f': (176, 36), 'ff': (266, 48)}
UNIT, LEFT, GAP, STEP = 14, 80, 230, 110
STEPS = {name: i for i, name in enumerate('CDEFGAB')}
def page(staffs, photo=False, scan=False, missed=None, size=1.0):
    """A staff over the other, each its notes: a pitch and what is over or under it, and, between two of them, the hairpins"""
    wide = LEFT + STEP * 6 + 120
    image, rows = np.full((GAP * (len(staffs) + 1), wide + 60), 255, np.uint8), []
    for s, (notes, hairpins) in enumerate(staffs):
        top = GAP * s + 120
        for k in range(5): cv2.line(image, (LEFT, top + k * UNIT), (wide, top + k * UNIT), 0, 1 if missed is None else 2)
        symbols = [EncodedSymbol('clef_G2', x=LEFT + 20)]
        for n, (pitch, *printed) in enumerate(notes):
            x, y = LEFT + 100 + STEP * n, top + 4 * UNIT - (7 * int(pitch[1:]) + STEPS[pitch[0]] - 30) * UNIT // 2
            cv2.ellipse(image, (x, y), (9, 6), -20, 0, 360, 0, -1, cv2.LINE_AA)
            cv2.line(image, (x + 8, y), (x + 8, y - 48), 0, 2)
            read = '_'
            for one in printed:
                if one in PLACE:
                    a, w = PLACE[one]
                    word = cv2.warpAffine(WORDS[:, a : a + w], np.float32([[size, 0, (1 - size) * w / 2], [0, size, (1 - size) * 28]]), (w, 56), flags=cv2.INTER_AREA, borderValue=255)
                    image[top + 92 : top + 92 + 56, x - w // 2 : x - w // 2 + w] = np.minimum(image[top + 92 : top + 92 + 56, x - w // 2 : x - w // 2 + w], word)
                elif one.startswith('read'): read = one[5:]
                elif one == 'dot': cv2.circle(image, (x, y + 14), 3, 0, -1, cv2.LINE_AA)
                elif one == 'dash': cv2.line(image, (x - 10, y + 24), (x + 10, y + 24), 0, 3)
                elif one == 'accent':
                    for d in (-5, 5): cv2.line(image, (x - 10, y + 26 + d), (x + 10, y + 26), 0, 2, cv2.LINE_AA)
                elif one == 'dotted': cv2.circle(image, (x + 18, y - 6), 3, 0, -1, cv2.LINE_AA)
            if read.startswith('dynamic'): symbols += [EncodedSymbol(read, x=x), EncodedSymbol('chord')]
            symbols.append(EncodedSymbol('note_4', pitch, x + 3, '_' if read.startswith('dynamic') else read))
        for a, b, opens in hairpins:
            x0, x1, y = LEFT + 100 + STEP * a - 4, LEFT + 100 + STEP * b - 20, top + 112
            for d in (-9, 9): cv2.line(image, (x0, y if opens else y + d), (x1, y + d if opens else y), 0, 2, cv2.LINE_AA)
        grid = [types.SimpleNamespace(x=float(x), y=[top + k * UNIT for k in range(5)]) for x in range(LEFT, wide + 1, 10)]
        for point in grid:  # homr put the lowest line beside where it is, at one note
            if missed is not None and abs(point.x - LEFT - 100 - STEP * missed) <= 10: point.y[4] += 5
        staff = types.SimpleNamespace(grid=grid, is_grandstaff=False, average_unit_size=float(UNIT), symbols=[], min_x=LEFT, max_x=wide)
        for symbol in symbols: symbol.melodraft_of = types.SimpleNamespace(staff=staff)
        rows.append((staff, symbols))
    if photo: image = (cv2.GaussianBlur(image, (3, 3), 0) * 0.85 + np.random.default_rng(1).normal(0, 5, image.shape)).clip(0, 255).astype(np.uint8)
    if scan: image = np.where(cv2.warpAffine(image, np.float32([[1, 0, 0], [0.003, 1, 0]]), image.shape[::-1], borderValue=255) < 128, 0, 255).astype(np.uint8)  # black and white
    lanes = fingers.straighten(texts.lanes_of([rows]), image)
    found = marks.find_marks(lanes, image, [])
    marks.drop_read(found, lanes)
    marks.put_marks(found, lanes)
    said = lambda name: [[[[t.rhythm for t in row[1]][:i].count('note_4'), *(one if isinstance(one, tuple) else (one,))] for i, s in enumerate(row[1]) for one in getattr(s, name, ())] for row in rows]
    return {'clean': marks.is_clean(image, lanes), 'loud': said('melodraft_loud'), 'hairpins': said('melodraft_hairpins'), 'signs': said('melodraft_signs'),
            'read': [[s.rhythm for s in row[1] if s.rhythm.startswith('dynamic')] for row in rows], 'notes': [[s.pitch for s in row[1] if s.rhythm == 'note_4'] for row in rows]}
first = [('C5', 'p'), ('G4',), ('B4',), ('E5', 'mf'), ('C5',), ('G4', 'ff')], [(1, 3, True), (4, 5, False)]
second = [('C5', 'dot'), ('G4', 'dash'), ('G4', 'accent'), ('E5', 'dotted'), ('C5',), ('G4', 'f')], []
wrong = [('C5', 'p', 'read dynamic_ff'), ('G4',), ('B4',), ('E5',), ('C5', 'read dynamic_mf'), ('G4',)], []
small = [('C5', 'p', 'read dynamic_p'), ('G4', 'ff', 'read dynamic_p'), ('B4',), ('E5', 'mf', 'read dynamic_mf'), ('C5', 'f'), ('G4', 'ff', 'read dynamic_ff')], []
print(json.dumps({'small': {size: page([small], size=size) for size in (0.85, 0.8, 0.7)}, 'clean': page([first, second]), 'photo': page([first, second], photo=True), 'read': page([wrong]), 'read in a photo': page([wrong], photo=True), 'read in a scan': page([wrong], scan=True),
    'nothing': page([([(p,) for p in ('C5', 'G4', 'B4', 'E5', 'C5', 'G4')], [])]),
    'missed': page([([(p,) for p in ('C5', 'G4', 'B4', 'E5', 'C5', 'G4')], [])], missed=1), 'missed, and a dash': page([([('C5',), ('G4',), ('G4', 'dash')], [])], missed=1)}))
`;

// (a computer without Python, NumPy or OpenCV skips these)
const local = process.platform === 'win32' ? '.cache/conversao/py/Scripts/python.exe' : '.cache/conversao/py/bin/python';
const python = [local, process.platform === 'win32' ? 'python' : 'python3'].find(
  (p) => (p !== local || existsSync(p)) && spawnSync(p, ['-c', 'import numpy, cv2']).status === 0,
);

type Row = [note: number, what: string, hand?: number, above?: boolean][];
interface Page {
  clean: boolean;
  loud: Row[];
  hairpins: Row[];
  signs: Row[];
  read: string[][];
  notes: string[][];
}

describe.skipIf(!python)('the dynamics, hairpins and articulations of a clean page (L35)', () => {
  const got: Record<string, Page> & { small: Record<string, Page> } = python ? JSON.parse(execFileSync(python, ['-X', 'utf8', '-c', SCRIPT], { encoding: 'utf8' })) : {};
  const plain = (rows: Row[]): [number, string][][] => rows.map((row) => row.map(([note, what]) => [note, what]));

  it('finds how loud, each at its note and under its staff', () => {
    expect(got.clean.clean).toBe(true);
    expect(plain(got.clean.loud)).toEqual([[[0, 'p'], [3, 'mf'], [5, 'ff']], [[5, 'f']]]);
    expect(got.clean.loud.flat().every(([, , hand, above]) => hand === 1 && !above)).toBe(true);
  });

  it('finds the hairpins, from the note they begin at to the last one over them', () => {
    expect(plain(got.clean.hairpins)).toEqual([[[1, 'crescendo'], [2, 'stop'], [4, 'diminuendo'], [4, 'stop']], []]);
  });

  it('finds the articulations, and takes no dot of a dotted note for one', () => {
    expect(got.clean.signs).toEqual([[], [[0, 'staccato'], [1, 'tenuto'], [2, 'accent']]]);
  });

  it('what is in the picture takes the place of what homr read', () => {
    expect(plain(got.read.loud)).toEqual([[[0, 'p']]]);
    expect(got.read.read).toEqual([[]]);
  });

  it('finds the small ones too, where homr read one (L82)', () => {
    const all = [[0, 'p'], [1, 'ff'], [3, 'mf'], [4, 'f'], [5, 'ff']];
    for (const size of ['0.85', '0.8']) expect(plain(got.small[size].loud), size).toEqual([all]);
    // (at 0.7 the network does not know them alone: homr read nothing at the "f", and "p" at the first "ff")
    expect(plain(got.small['0.7'].loud)).toEqual([all.filter(([note]) => note !== 4)]);
  });

  it('leaves a photo and a scan in black and white as homr read them, and finds nothing where there is nothing', () => {
    expect(got.photo).toMatchObject({ clean: false, loud: [[], []], hairpins: [[], []], signs: [[], []] });
    expect(got['read in a photo'].read).toEqual([['dynamic_ff', 'dynamic_mf']]);
    expect(got['read in a scan']).toMatchObject({ clean: false, loud: [[]], read: [['dynamic_ff', 'dynamic_mf']] });
    expect(got.nothing).toMatchObject({ clean: true, loud: [[]], hairpins: [[]], signs: [[]] });
  });

  it('takes no piece of a staff line for a tenuto, where homr put the line beside where it is', () => {
    expect(got.missed).toMatchObject({ clean: true, loud: [[]], hairpins: [[]], signs: [[]] });
    expect(got['missed, and a dash'].signs).toEqual([[[2, 'tenuto']]]);
  });

  it('changes no note', () => {
    for (const page of ['clean', 'photo']) expect(got[page].notes).toEqual([['C5', 'G4', 'B4', 'E5', 'C5', 'G4'], ['C5', 'G4', 'G4', 'E5', 'C5', 'G4']]);
  });
});
