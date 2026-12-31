# Item L23w2: scores of ours with many staves close together, where homr took a good staff for one found twice, to prove that
# none is thrown away any more (docs/LEVE-REGISTRO.md, L23w2). The music is made up (escondidas_make.py); every staff is shown.
#   python -I juntas_make.py scores <out folder> <how many of each kind> <seed>
#   node tools/leve/conversao/textos_draw.mjs <out folder>
#   python -I juntas_make.py pictures <out folder>       (<name>_photo.pdf and <name>_scan.pdf, of each)
#   python -I juntas_make.py check <out folder> <results folder> [--each]    (<results>/<name>_<form>/in0.musicxml)
# The last counts the notes that came out in their own measure of their own part, and the parts, by the form of the page.
import collections
import json
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import escondidas_make  # noqa: E402
from escondidas_make import CHOIR, ORCHESTRA, PIANO, STRINGS, WINDS, compare  # noqa: E402
from partes_make import BAND  # noqa: E402

# The parts and how many systems
KINDS = {
    'quartet': (STRINGS, 4),
    'choir': ([*CHOIR, PIANO], 3),
    'winds': ([*WINDS, ('Horn', 'Hn.', 'G')], 4),
    'trio': ([('Violin', 'Vln.', 'G'), ('Violoncello', 'Vc.', 'F'), PIANO], 4),
    'band': (BAND, 3),
    'orchestra': (ORCHESTRA, 2),
}


def scores(out, count, seed):
    os.makedirs(out, exist_ok=True)
    escondidas_make.shown_in = lambda rng, parts, systems, special: [list(range(len(parts)))] * systems
    pages = {}
    for kind, (parts, systems) in KINDS.items():
        for i in range(1, count + 1):
            name = f'{kind}{i}'
            xml, about = escondidas_make.score(random.Random(f'{seed} {name}'), parts, 'all', systems, '')
            pages[name] = {'shown': about['shown'], 'measures': about['measures']}
            with open(os.path.join(out, name + '.musicxml'), 'w', encoding='utf8') as f:
                f.write(xml)
    with open(os.path.join(out, 'pages.json'), 'w', encoding='utf8') as f:
        json.dump(pages, f, indent=0)


def check(out, results, each):
    total = collections.defaultdict(collections.Counter)
    for name in json.load(open(os.path.join(out, 'pages.json'), encoding='utf8')):
        for form in ('pdf', 'photo', 'scan'):
            read = os.path.join(results, f'{name}_{form}')
            if not os.path.isdir(read):
                continue
            file = os.path.join(read, 'in0.musicxml')
            said = compare(os.path.join(out, name + '.musicxml'), file) if os.path.exists(file) else {'notes': [0, 0], 'parts': [1, 0], 'right': 0}
            total[form].update(files=1, notes=said['notes'][0], read=said['notes'][1], right=said['right'], parts=said['parts'][0] == said['parts'][1])
            if each:
                print(name, form, json.dumps(said))
    for form, sums in total.items():
        print(form, dict(sums), f"{100 * sums['right'] / max(1, sums['notes']):.1f}%")


if __name__ == '__main__':
    if sys.argv[1] == 'scores':
        scores(sys.argv[2], int(sys.argv[3]), sys.argv[4])
    elif sys.argv[1] == 'pictures':
        escondidas_make.PHOTOS = tuple(json.load(open(os.path.join(sys.argv[2], 'pages.json'), encoding='utf8')))
        escondidas_make.photos(sys.argv[2])
    else:
        check(sys.argv[2], sys.argv[3], '--each' in sys.argv)
