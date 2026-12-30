# Item L59: PDFs of a score and, after it, the part of each instrument, and others that look like them and are not, to prove the
# rule that tells the pages of the parts (docs/LEVE-REGISTRO.md, L59). The music is made up (escondidas_make.py).
#   python -I partes_make.py scores <out folder> <seed>
#   node tools/leve/conversao/textos_draw.mjs <out folder>
#   python -I partes_make.py pdfs <out folder>       (<out folder>/pdf/<case>.pdf, and cases.json: the pages of the parts of each)
#   python -I partes_make.py notes <score.musicxml>  (how many measures it has, and the notes of each part)
import json
import os
import random
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import escondidas_make  # noqa: E402
from escondidas_make import ORCHESTRA, PIANO, STRINGS, heard  # noqa: E402

BAND = [('Flauta', 'Fl.', 'G'), ('Clarinete em Sib 1', 'Cl. 1', 'G'), ('Clarinete em Sib 2', 'Cl. 2', 'G'), ('Sax alto', 'Sx. A.', 'G'),
        ('Trompete 1', 'Tpt. 1', 'G'), ('Trompete 2', 'Tpt. 2', 'G'), ('Trombone', 'Tbn.', 'F'), ('Tuba', 'Tba.', 'F')]
# The scores: the parts, how many systems, and the staves of each system (none: all; hide: some; the rest: written here)
SCORES = {
    'orchestra': (ORCHESTRA, 6, None),
    'band': (BAND, 5, None),
    'hidden': (ORCHESTRA, 8, 'hide'),
    'quartet': (STRINGS, 9, None),
    'violin': ([('Violin', 'Vln.', 'G'), PIANO], 11, None),
    'solo': (STRINGS, 25, [range(4)] * 4 + [[0]] * 17 + [range(4)] * 4),
    'cadenza': (STRINGS, 21, [range(4)] * 4 + [[0]] * 17),
    'other': ([('Flute', 'Fl.', 'G')], 9, None),
}
# The PDFs: a score or the part of one, by its place; and which of them are the parts of the one before
CASES = {
    'orchestra-parts': ['orchestra', *(f'orchestra.{i}' for i in range(10))],
    'band-parts': ['band', *(f'band.{i}' for i in range(8))],
    'hidden-parts': ['hidden', *(f'hidden.{i}' for i in range(10))],
    'quartet-parts': ['quartet', *(f'quartet.{i}' for i in range(4))],
    'violin-part': ['violin', 'violin.0'],
    'only-parts': [f'quartet.{i}' for i in range(4)],
    'solo-inside': ['solo'],
    'cadenza-at-the-end': ['cadenza'],
    'two-pieces': ['quartet', 'other'],
    'parts-and-another': ['quartet', *(f'quartet.{i}' for i in range(4)), 'violin'],
    'parts-of-another': ['quartet', 'orchestra.0', 'orchestra.4'],
}
NONE = ('only-parts', 'solo-inside', 'cadenza-at-the-end', 'two-pieces', 'parts-of-another')


def alone(xml, place, name, title):
    """The part of one instrument: its name at the top, and the title in the middle."""
    parts = re.findall(r'<part id="P\d+">.*?</part>', xml, re.S)
    listed = re.findall(r'<score-part .*?</score-part>', xml, re.S)
    part = parts[place].replace('<print new-system="yes"/>', '')
    size = 6.8
    layout = (f'<defaults><scaling><millimeters>{size}</millimeters><tenths>40</tenths></scaling><page-layout><page-height>{297 / size * 40:.0f}</page-height>'
              f'<page-width>{210 / size * 40:.0f}</page-width><page-margins type="both"><left-margin>70</left-margin><right-margin>60</right-margin><top-margin>70</top-margin>'
              '<bottom-margin>60</bottom-margin></page-margins></page-layout></defaults>')
    height = 297 / size * 40 - 70
    credits = (f'<credit page="1"><credit-type>title</credit-type><credit-words default-x="{105 / size * 40:.0f}" default-y="{height:.0f}" justify="center" valign="top" font-size="22">{title}</credit-words></credit>'
               f'<credit page="1"><credit-type>part name</credit-type><credit-words default-x="70" default-y="{height:.0f}" justify="left" valign="top" font-size="12">{name}</credit-words></credit>')
    # (the name is only at the top)
    only = re.sub(r'<part-name>.*?</part-name>(<part-abbreviation>.*?</part-abbreviation>)?', '<part-name print-object="no"/>', listed[place])
    return f'<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0">{layout}{credits}<part-list>{only}</part-list>{part}</score-partwise>'


def scores(out, seed):
    os.makedirs(out, exist_ok=True)
    pages = {}
    for name, (parts, systems, shown) in SCORES.items():
        shown_in = escondidas_make.shown_in
        if shown != 'hide':
            escondidas_make.shown_in = lambda rng, parts, systems, special, shown=shown: [list(row) for row in shown or [range(len(parts))] * systems]
        xml, about = escondidas_make.score(random.Random(f'{seed} {name}'), parts, 'all', systems, '')
        escondidas_make.shown_in = shown_in
        if not shown:
            del about['style']
        files = {name: (xml, about)}
        if name not in ('solo', 'cadenza', 'other'):
            for i, (instrument, _, _) in enumerate(parts):
                files[f'{name}.{i}'] = alone(xml, i, instrument, f'Study in {name}'), {'style': {'createMultiMeasureRests': 1}}
        for one, (text, about) in files.items():
            pages[one] = about
            with open(os.path.join(out, one + '.musicxml'), 'w', encoding='utf8') as f:
                f.write(text)
    with open(os.path.join(out, 'pages.json'), 'w', encoding='utf8') as f:
        json.dump(pages, f, indent=0)


def pdfs(out):
    import pypdfium2  # noqa: PLC0415

    os.makedirs(os.path.join(out, 'pdf'), exist_ok=True)
    told = {}
    for case, pieces in CASES.items():
        whole, parts = pypdfium2.PdfDocument.new(), []
        for piece in pieces:
            first = len(whole)
            whole.import_pages(pypdfium2.PdfDocument(os.path.join(out, piece + '.pdf')))
            if '.' in piece and case not in NONE:
                parts += range(first, len(whole))
        whole.save(os.path.join(out, 'pdf', case + '.pdf'))
        told[case] = {'pages': len(whole), 'parts': parts}
    with open(os.path.join(out, 'pdf', 'cases.json'), 'w', encoding='utf8') as f:
        json.dump(told, f, indent=1)
    print(json.dumps(told))


if __name__ == '__main__':
    if sys.argv[1] == 'scores':
        scores(sys.argv[2], sys.argv[3])
    elif sys.argv[1] == 'pdfs':
        pdfs(sys.argv[2])
    else:
        notes, bars = heard(sys.argv[2])
        print(json.dumps({'bars': bars, 'notes': [sum(one.values()) for one in notes]}))
