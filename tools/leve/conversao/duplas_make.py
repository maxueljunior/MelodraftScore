# Item L60: sheets with two pages of ours side by side, to prove that each page is read by itself, the left one first, and
# sheets which look like that and are one page, to prove that these are never cut (docs/LEVE-REGISTRO.md, L60). The music is
# made up (escondidas_make.py).
#   python -I duplas_make.py scores <out folder> <how many of each kind> <seed>
#   node tools/leve/conversao/textos_draw.mjs <out folder>
#   python -I duplas_make.py pictures <out folder>
#   python -I duplas_make.py check <out folder> <results folder> [--each]    (<results>/<name>_<form>/in0.musicxml)
# The pictures of a score of several pages: <name>_plain.pdf (two pages on a sheet, as a printer puts them), _band.pdf (with
# a dark band between them, as on a screen), _fold.pdf (an open book on a scanner) and _photo.pdf (its photo); of one page to
# a sheet: <name>_pdf.pdf and <name>_photo.pdf. The last command counts the notes that came out in their own measure of
# their own part, and the measures, by the form.
import collections
import glob
import json
import os
import random
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import escondidas_make  # noqa: E402
from escondidas_make import CHOIR, ORCHESTRA, PIANO, STRINGS, WINDS, compare, photo  # noqa: E402

FLUTE = [('Flute', 'Fl.', 'G')]
# Two pages to a sheet: the parts, their names, how many systems
PAIRS = {
    'quartet': (STRINGS, 'all', 9),
    'piano': ([PIANO], 'none', 11),
    'flute': (FLUTE, 'first', 20),
    'choir': ([*CHOIR, PIANO], 'all', 6),
    'orchestra': (ORCHESTRA, 'all', 4),
    'winds': (WINDS, 'none', 7),
}
# One page to a sheet that lies on its side. gap: none; one system in two (the coda apart); or every system (exercises in two
# columns), also on an upright page
SINGLES = {
    'wide-quartet': (STRINGS, 'all', 6, None, True),
    'wide-piano': ([PIANO], 'none', 8, None, True),
    'wide-flute': (FLUTE, 'first', 12, None, True),
    'coda-flute': (FLUTE, 'first', 8, 'one', True),
    'coda-piano': ([PIANO], 'none', 3, 'one', True),
    'coda-orchestra': (ORCHESTRA, 'all', 1, 'one', True),
    'coda-quartet': (STRINGS, 'all', 1, 'one', True),
    'columns-wide': (FLUTE, 'none', 8, 'all', True),
    'columns': (FLUTE, 'none', 12, 'all', False),
}


def on_its_side(xml):
    tall, wide = (re.search(f'<page-{side}>(\\d+)', xml)[1] for side in ('height', 'width'))
    return xml.replace(f'<page-height>{tall}', f'<page-height>{wide}').replace(f'<page-width>{wide}', f'<page-width>{tall}')


def with_gap(xml, measure, distance):
    """The measure begins after a white space, with the clef again: a horizontal frame."""
    return re.sub(f'(<measure number="{measure}">)', f'\\1<print><measure-layout><measure-distance>{distance}</measure-distance></measure-layout></print>', xml)


def scores(out, count, seed):
    os.makedirs(out, exist_ok=True)
    escondidas_make.shown_in = lambda rng, parts, systems, special: [list(range(len(parts)))] * systems
    pages = {}
    for kind in (*PAIRS, *SINGLES):
        for i in range(1, count + 1):
            name = f'{kind}{i}'
            rng = random.Random(f'{seed} {name}')
            parts, names, systems, *how = (PAIRS | SINGLES)[kind]
            xml, about = escondidas_make.score(rng, parts, names, systems, '')
            if how:
                gap, wide = how
                if wide:
                    xml = on_its_side(xml)
                begins = [1 + sum(about['measures'][:k]) for k in range(systems)]
                if gap:
                    for k in range(systems) if gap == 'all' else [rng.randrange(systems)]:
                        distance = rng.randint(50, 110) if gap == 'all' else rng.randint(80, 300)
                        xml = with_gap(xml, begins[k] + about['measures'][k] // 2, distance)
            pages[name] = {'pair': not how, 'shown': about['shown'], 'measures': about['measures']}
            with open(os.path.join(out, name + '.musicxml'), 'w', encoding='utf8') as f:
                f.write(xml)
    with open(os.path.join(out, 'pages.json'), 'w', encoding='utf8') as f:
        json.dump(pages, f, indent=0)


def drawn_pages(out, name, wide):
    import cv2  # noqa: PLC0415

    files = sorted(glob.glob(os.path.join(out, name, 'page-*.png')), key=lambda f: int(f.rsplit('-', 1)[1][:-4]))
    sheets = [cv2.imread(f, cv2.IMREAD_GRAYSCALE) for f in files]
    return [cv2.resize(s, None, fx=wide / s.shape[1], fy=wide / s.shape[1], interpolation=cv2.INTER_AREA) for s in sheets]


def pair(left, right, form, rng):
    """Two pages on a sheet."""
    import cv2  # noqa: PLC0415
    import numpy as np  # noqa: PLC0415

    if form == 'band':
        band = np.full((left.shape[0], rng.randint(20, 70)), rng.randint(15, 70), np.uint8)
        return np.hstack([left, band, right])
    if form == 'plain':
        return np.hstack([left, right])
    # (an open book: the paper goes down into the fold, which hides some of the margins, bends the lines and is darker)
    lost = round(left.shape[1] * rng.uniform(0, .025))
    sheet = np.hstack([left[:, : left.shape[1] - lost], right[:, lost:]])
    height, width = sheet.shape
    away = np.abs(np.arange(width) - (left.shape[1] - lost))
    reach = width * rng.uniform(.012, .03)
    x, y = np.meshgrid(np.arange(width, dtype=np.float32), np.arange(height, dtype=np.float32))
    y += (rng.choice([-1, 1]) * rng.uniform(4, 16) * np.exp(-away / reach)).astype(np.float32)
    bent = cv2.remap(sheet, x, y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return np.clip(bent * (1 - rng.uniform(.25, .7) * np.exp(-away / reach)), 0, 255).astype(np.uint8)


def pictures(out):
    import cv2  # noqa: PLC0415
    from PIL import Image  # noqa: PLC0415

    for name, about in json.load(open(os.path.join(out, 'pages.json'), encoding='utf8')).items():
        rng, seen = random.Random(name + out[-1]), collections.defaultdict(list)
        pages = drawn_pages(out, name, 1654 if about['pair'] or name.startswith('columns') and 'wide' not in name else 2339)
        if about['pair']:
            if len(pages) % 2:
                pages.append(pages[-1] * 0 + 255)
            for left, right in zip(pages[::2], pages[1::2], strict=True):
                for form in ('plain', 'band', 'fold'):
                    seen[form].append(Image.fromarray(pair(left, right, form, rng)))
                book = pair(left, right, 'fold', rng)
                seen['photo'].append(Image.fromarray(cv2.cvtColor(photo(book, rng), cv2.COLOR_BGR2RGB)))
        else:
            for page in pages:
                seen['pdf'].append(Image.fromarray(page))
                seen['photo'].append(Image.fromarray(cv2.cvtColor(photo(page, rng), cv2.COLOR_BGR2RGB)))
        for form, images in seen.items():
            images[0].save(os.path.join(out, f'{name}_{form}.pdf'), save_all=True, append_images=images[1:], resolution=200, quality=90)


def check(out, results, each):
    total = collections.defaultdict(collections.Counter)
    for name, about in json.load(open(os.path.join(out, 'pages.json'), encoding='utf8')).items():
        for form in ('plain', 'band', 'fold', 'pdf', 'photo'):
            read = os.path.join(results, f'{name}_{form}')
            if not os.path.isdir(read):
                continue
            file = os.path.join(read, 'in0.musicxml')
            said = compare(os.path.join(out, name + '.musicxml'), file) if os.path.exists(file) else {'bars': [0, 0], 'notes': [0, 0], 'parts': [1, 0], 'right': 0}
            total['pair' if about['pair'] else 'single', form].update(
                files=1, notes=said['notes'][0], read=said['notes'][1], right=said['right'], bars=said['bars'][0], bars_read=said['bars'][1],
                bars_ok=said['bars'][0] == said['bars'][1], parts=said['parts'][0] == said['parts'][1])
            if each:
                print(name, form, json.dumps(said))
    for form, sums in total.items():
        print(*form, dict(sums), f"{100 * sums['right'] / max(1, sums['notes']):.1f}%")


if __name__ == '__main__':
    if sys.argv[1] == 'scores':
        scores(sys.argv[2], int(sys.argv[3]), sys.argv[4])
    elif sys.argv[1] == 'pictures':
        pictures(sys.argv[2])
    else:
        check(sys.argv[2], sys.argv[3], '--each' in sys.argv)
