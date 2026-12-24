# Item L33: pages with a tempo printed over the first staff, to prove the reader of homr_patch.py (TEMPO): the tempo, or a text
# that is not one, is painted on pages recorded without any (l32/rec: each page as homr reads it, prep.png, and its staffs,
# staffs.pkl), with fonts and a wear of their own (docs/LEVE-REGISTRO.md, L33).
#   python andamento_make.py <the folder of homr's package> <recorded pages, a glob> <out folder> <how many> <seed> <fonts: dev|hold>
# Writes <n>.png (the page down to the middle of its first system), <n>.pkl (its first staffs) and truth.json.
import glob
import json
import os
import pickle
import random
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, M = 'C:/Windows/Fonts/', '.cache/leve/ms/fonts/'
METRONOME = {'half': '\ueca3', 'quarter': '\ueca5', 'eighth': '\ueca7', '16th': '\ueca9', 'dot': '\uecb7'}
UNICODE = {'half': '\U0001d15e', 'quarter': '\U0001d15f', 'eighth': '\U0001d160', '16th': '\U0001d161', 'dot': '\ue1e7'}
# (a music font: its file, its characters, and the file its dot comes from; or None: a note put together from the font's parts)
FONTS = {
    'dev': {'text': [W + 'times.ttf', W + 'timesbd.ttf', W + 'georgia.ttf', W + 'arial.ttf', W + 'GIL_____.TTF', M + 'edwin/Edwin-Roman.otf', M + 'edwin/Edwin-Bold.otf',
                     W + 'CENTURY.TTF', W + 'timesbi.ttf', M + 'campania/Campania.otf', W + 'BOOKOS.TTF', W + 'BOOKOSB.TTF', W + 'cambriab.ttf', W + 'calibri.ttf', W + 'verdana.ttf',
                     W + 'constan.ttf', W + 'trebuc.ttf', W + 'georgiab.ttf', M + 'FreeSerifBold.ttf', W + 'timesi.ttf', W + 'comic.ttf'],
            'music': [(M + 'leland/LelandText.otf', METRONOME), (M + 'bravura/BravuraText.otf', METRONOME), (M + 'finalemaestro/FinaleMaestroText-Regular.otf', METRONOME),
                      (M + 'petaluma/PetalumaText.otf', METRONOME), (M + 'finalebroadway/FinaleBroadway.otf', METRONOME), (M + 'musejazz/MuseJazzText.otf', METRONOME),
                      (M + 'leland/Leland.otf', None)]},
    'hold': {'text': [W + 'GARA.TTF', W + 'GARABD.TTF', W + 'BKANT.TTF', W + 'FRABK.TTF', W + 'CENSCBK.TTF', W + 'GOTHIC.TTF', W + 'pala.ttf', W + 'palab.ttf', W + 'tahoma.ttf',
                      W + 'segoeui.ttf', W + 'corbel.ttf', M + 'FreeSerif.ttf', M + 'FreeSans.ttf'],
             'music': [(M + 'FreeSerif.ttf', UNICODE), (M + 'gootville/GootvilleText.otf', UNICODE), (M + 'mscore/MScore.otf', None), (M + 'gootville/Gootville.otf', None)]},
}
WORDS = ['Andante', 'Allegro', 'Moderato', 'Adagio', 'Largo', 'Lento', 'Allegretto', 'Vivace', 'Presto', 'Andantino', 'Larghetto', 'Andante con moto', 'Allegro moderato',
         'Allegro ma non troppo', 'Molto allegro', 'Allegro vivace', 'Adagio cantabile', 'Grave', 'Andante maestoso', 'Allegro giocoso', 'Allegro assai', 'Moderato e grazioso']
NOT = ['214', '87', '12', '1.', 'Op. 27', 'Opus 34, No. 2', '1883', '8.6.8.6 D', '7.7.7.7.', '6/8', 'Fine', 'D.S. al Coda', 'Intro', 'CORO', 'rit.', 'poco rit.', 'a tempo', 'Tempo I', 'mf',
       'dolce', 'Solo', 'A', '4', '1 2 4', 'BWV 988', 'Violin I', 'Swing', 'Gm7  C7', 'c. 1750', '(1685 - 1750)', '66 - 88', 'Estrofe 1', 'Con todo o arco', 'legato', '3 = 96', 'S. 96',
       'Mt. 5 = 12', 'espressivo', 'Tempo primo', 'Più mosso', 'pizz.', 'Louvor 96 - 126', 'M. 6.6.8.6', 'Lição 91', 'L. van Beethoven', 'Fast swing', 'Tempo de marcha']


def has(font, text):
    """Whether the font draws these characters (a missing one is empty, or the same box as any missing one)."""
    drawn = [(font.getmask(c).size, bytes(font.getmask(c))) for c in text + '\uf8a7']
    return all(size[0] and any(ink) and (size, ink) != drawn[-1] for size, ink in drawn[:-1])


def draw_note(rng, draw, x, music, size, figure):
    """A note of the font's own parts (head, stem and flag), as an engraver puts them together: where it ends."""
    font, space = ImageFont.truetype(music, size), size / 4
    head = '\ue0a3' if figure == 'half' else '\ue0a4'
    assert has(font, head + '\ue240\ue242')
    draw.text((x, 400), head, font=font, fill=0, anchor='ls')
    right, thick, high = x + font.getlength(head), max(3, round(rng.uniform(.1, .17) * space)), rng.uniform(2.6, 3.5) * space
    draw.rectangle([right - thick, 400 - high, right - 1, 400 - .15 * space], fill=0)
    if figure in ('eighth', '16th'):
        flag = '\ue240' if figure == 'eighth' else '\ue242'
        draw.text((right - thick, 400 - high), flag, font=font, fill=0, anchor='ls')
        right += .6 * font.getlength(flag)
    return right


def text_line(rng, fonts, truth):
    """The line drawn in black on white, as a gray image whose capitals are 100 pixels high."""
    face = rng.choice(fonts['text'])
    font = ImageFont.truetype(face, 140)
    if 'Campania' in face and 'number' in truth:
        truth['number'] = truth['number'].replace('\u2013', '-')  # (it has no such dash)
    box = font.getbbox('H')
    font = ImageFont.truetype(face, round(140 * 100 / (box[3] - box[1])))
    runs = []
    if truth['kind'] == 'none':
        runs.append((truth['text'], font, 0))
    else:
        if truth.get('words'):
            runs.append((truth['words'] + ('  ' if truth.get('figure') else ''), font, 0))
        if truth.get('figure'):
            file, signs = rng.choice(fonts['music'])
            size = round(rng.uniform(1, 1.35) * 210)
            if signs is UNICODE and truth['figure'] == '16th':
                signs, file = None, M + 'mscore/MScore.otf'
            music = ImageFont.truetype(file, size)
            space = ' ' * rng.choice([1, 1, 2])
            runs.append(('(', font, 0) if truth['parens'] else ('', font, 0))
            runs.append((signs[truth['figure']] if signs else truth['figure'], music if signs else (file, size), 1))
            if truth['dot']:
                dots = music if signs is METRONOME else ImageFont.truetype(M + 'mscore/MScore.otf', size)
                runs.append((METRONOME['dot'] if signs is METRONOME else '\ue1e7', dots, 2))
            runs.append((space + '=' + space + truth['number'] + (')' if truth['parens'] else ''), font, 0))
    image = Image.new('L', (6000, 700), 255)
    draw = ImageDraw.Draw(image)
    x = 100
    for text, face, kind in runs:
        if not text:
            continue
        if kind == 2:
            x += rng.randint(8, 30)
        if isinstance(face, tuple):
            x = draw_note(rng, draw, x, *face, text)
            continue
        assert kind == 0 or has(face, text), (face.path, text)
        draw.text((x, 400), text, font=face, fill=0, anchor='ls')
        x += face.getlength(text)
    page = np.array(image)
    rows, columns = np.where(page < 128)
    return page[max(0, rows.min() - 10) : rows.max() + 10, columns.min() : columns.max() + 1]


def truth_of(rng):
    kind = rng.choices(['number', 'range', 'both', 'words', 'none', '16th'], [30, 18, 17, 12, 20, 3])[0]
    if kind == 'none':
        return {'kind': 'none', 'text': rng.choice(NOT)}
    truth = {'kind': kind}
    if kind in ('words', 'both'):
        truth['words'] = rng.choice(WORDS)
    if kind != 'words':
        truth['figure'] = '16th' if kind == '16th' else rng.choice(['quarter', 'quarter', 'half', 'eighth'])
        truth['dot'] = rng.random() < .4
        low = rng.randint(*{'half': (40, 110), 'quarter': (40, 170)}.get(truth['figure'], (60, 190)))
        dash = rng.choice([' - ', '-', ' \u2013 ', '\u2013'])
        truth['number'] = f'{low}{dash}{low + rng.randint(6, 40)}' if kind == 'range' else str(low)
        truth['parens'] = rng.random() < .5
    return truth


def paint(rng, page, staff, line):
    """The line on the page, over the beginning of the staff and along it, as dark and as sharp as this page may be."""
    unit = float(staff.average_unit_size)
    size = rng.uniform(1.15, 2.1) * unit / 100
    height, width = line.shape
    xs, ys = np.array([p.x for p in staff.grid], float), np.array([p.y[0] for p in staff.grid], float)
    lean = float(np.polyfit(xs, ys, 1)[0]) + rng.uniform(-.01, .01)
    x0 = staff.min_x + rng.uniform(-2, 8) * unit
    base = float(np.interp(x0, xs, ys)) - rng.uniform(2.5, 7) * unit
    size = min(size, (page.shape[1] - 10 - x0) / width)
    base = max(base, height * size + 4)
    # (drawn 4 times larger, and made smaller by area: as fine as print is)
    place = np.float32([[size * 4, 0, x0 * 4], [size * 4 * lean, size * 4, (base - height * size) * 4]])
    y0, y1 = 0, int(min(page.shape[0], base + 6 * unit + abs(lean) * width * size))
    drawn = cv2.warpAffine(line, place, (page.shape[1] * 4, y1 * 4), flags=cv2.INTER_AREA, borderValue=255)
    drawn = cv2.resize(drawn, (page.shape[1], y1), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    drawn = cv2.GaussianBlur(drawn, (0, 0), rng.uniform(.35, 1.5))
    dark = rng.uniform(.6, 1)
    out = page.copy()
    grain = np.random.default_rng(rng.randrange(1 << 30)).normal(0, rng.uniform(0, 5), drawn.shape)
    # (what else is there is wiped where the line goes)
    box = [max(0, int(base - height * size - 4)), int(base + 6), max(0, int(x0 - 6)), int(x0 + width * size + 6)]
    paper = np.median(out[box[0] : box[1], box[2] : box[3]].reshape(-1, 3), axis=0)
    under = out[y0:y1].astype(np.float32)
    clean = under[box[0] : box[1], box[2] : box[3]]
    clean[clean.mean(axis=2) < paper.mean() - 30] = paper
    under *= (1 - dark * (1 - drawn))[..., None]
    out[y0:y1] = np.clip(under + (grain * (drawn < .98))[..., None], 0, 255).astype(np.uint8)
    _, packed = cv2.imencode('.jpg', out, [cv2.IMWRITE_JPEG_QUALITY, rng.randint(55, 95)])
    return cv2.imdecode(packed, cv2.IMREAD_COLOR)


def main():
    package, pages, out, count, seed, fonts = sys.argv[1:7]
    sys.path.insert(0, package)
    os.makedirs(out, exist_ok=True)
    recorded = sorted(p for one in pages.split(',') for p in glob.glob(one + '/staffs.pkl'))
    truths = {}
    for n in range(int(count)):
        rng = random.Random(f'{seed} {n}')
        source = recorded[n % len(recorded)]
        staffs = pickle.load(open(source, 'rb'))['staffs']
        page = cv2.imread(os.path.join(os.path.dirname(source), 'prep.png'))
        truth = truth_of(rng)
        staff = staffs[0]
        page = page[: int(staff.max_y + 12 * staff.average_unit_size)]
        room = int(16 * staff.average_unit_size - staff.min_y)
        if room > 0:  # (a page cut close to its first staff has no room for a tempo)
            page = cv2.copyMakeBorder(page, room, 0, 0, 0, cv2.BORDER_REPLICATE)
            for point in staff.grid:
                point.y = [y + room for y in point.y]
            staff.min_y, staff.max_y = staff.min_y + room, staff.max_y + room
        page = paint(rng, page, staff, text_line(rng, FONTS[fonts], truth))
        cv2.imwrite(f'{out}/{n}.png', page)
        pickle.dump([staff], open(f'{out}/{n}.pkl', 'wb'))
        truths[n] = {**truth, 'page': os.path.dirname(source).replace(os.sep, '/')[-24:]}
    json.dump(truths, open(f'{out}/truth.json', 'w', encoding='utf8'), indent=0, ensure_ascii=False)


if __name__ == '__main__':
    main()
