# Item L51: scores whose parts take one staff in some systems and two in others (the solo and the rest, or "div."), with
# the name once between the two, and scores with a piano, a harp or an organ, or with none of that, which have to stay as
# they are (docs/LEVE-REGISTRO.md, L51). Also "scanned": a little crooked, in black and white only.
#   python -I divididas_make.py scores <out folder> <seed>
#   node tools/leve/conversao/textos_draw.mjs <out folder>
#   python -I divididas_make.py scans <out folder>            (<name>_scan.pdf, 400 dpi and 1 bit, of all of them)
#   python -I divididas_make.py compare <score.musicxml> <what came out.musicxml>
# The first writes <score>.musicxml (the music is made up) and pages.json, with the staves of each system. The last says
# the measures and the staves of the parts of both, and how many notes are in their own part, staff and measure.
import collections
import glob
import json
import os
import random
import sys
import xml.etree.ElementTree as ET

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sistemas_make import CLEFS, RHYTHMS, note  # noqa: E402

ENGLISH = [('Violin I', 'Vln. I', 'G'), ('Violin II', 'Vln. II', 'G'), ('Viola', 'Vla.', 'C'), ('Violoncello', 'Vc.', 'F'), ('Double Bass', 'Db.', 'F')]
ITALIAN = [('Violini I', 'Vl. I', 'G'), ('Violini II', 'Vl. II', 'G'), ('Viole', 'Vle.', 'C'), ('Violoncelli', 'Vlc.', 'F'), ('Contrabbassi', 'Cb.', 'F')]
GERMAN = [('Violine 1', 'Vl. 1', 'G'), ('Violine 2', 'Vl. 2', 'G'), ('Bratsche', 'Br.', 'C'), ('Violoncello', 'Vlc.', 'F'), ('Kontrabass', 'Kb.', 'F')]
WINDS = [('Flute', 'Fl.', 'G'), ('Oboe', 'Ob.', 'G'), ('Bassoon', 'Bsn.', 'F'), ('Horn 1', 'Hn. 1', 'G'), ('Horn 2', 'Hn. 2', 'G')]
# The parts (one with two clefs is a piano's, or as one), the places of those that divide, how many systems, the bracket of
# the two staves, and whether the first system has them divided already
KINDS = {
    'strings': (ENGLISH, (0, 1, 2, 3), 12, 'square', False),
    'strings-first': (ENGLISH, (0, 1, 2, 3), 10, 'line', True),
    'italian': (ITALIAN, (0, 1, 2, 3, 4), 12, 'bracket', False),
    'german': (GERMAN, (0, 2, 3), 12, 'square', False),
    'solo': ([('Violin Solo', 'Vln. S.', 'G'), *ITALIAN], (1, 2, 3, 4), 9, 'square', True),
    'winds': ([*WINDS, *ENGLISH], (0, 5, 6, 7, 8), 6, 'square', False),
    'harp': ([('Harp', 'Hrp.', 'GF'), *ENGLISH], (1, 2, 3), 9, 'square', False),
    'piano': ([('Piano', 'Pno.', 'GF'), *ITALIAN], (1, 2, 3, 4), 8, 'bracket', True),
    # and with no part divided
    'quartet': (ENGLISH[:4], (), 9, '', False),
    'quintet-piano': ([*ENGLISH[:4], ('Piano', 'Pno.', 'GF')], (), 7, '', False),
    'song': ([('Voice', 'V.', 'G'), ('Piano', 'Pno.', 'GF')], (), 9, '', False),
    'organ-choir': ([('Soprano', 'S.', 'G'), ('Alto', 'A.', 'G'), ('Tenor', 'T.', 'g'), ('Bass', 'B.', 'F'), ('Organ', 'Org.', 'GF')], (), 6, '', False),
    'violin-celesta': ([('Violin', 'Vln.', 'G'), ('Celesta', 'Cel.', 'GG')], (), 9, '', False),
    'horns': ([('Horn 1', 'Hn. 1', 'G'), ('Horn 2', 'Hn. 2', 'G'), ('Horn 3', 'Hn. 3', 'G'), ('Horn 4', 'Hn. 4', 'G')], (), 9, '', False),
}


def score(rng, parts, divide, systems, bracket, at_once):
    key, beats = rng.randint(-3, 3), rng.choice([4, 4, 3, 2])
    across, rows, now = [rng.randint(3, 5) for _ in range(systems)], [], []
    while len(rows) < systems:  # (as in a real one, what is divided stays so for some systems)
        if not rows:
            now = [d for d in divide if at_once and rng.random() < .6]
        elif rng.random() < .55:
            now = [d for d in divide if rng.random() < .45]
        rows.append([2 if d in now or len(parts[d][2]) > 1 else 1 for d in range(len(parts))])
    most = max(sum(row) for row in rows)
    size = 4.3 if most > 10 else 4.8 if most > 7 else rng.uniform(5.4, 6.4)
    written, listed = [], []
    for p, (name, short, clefs) in enumerate(parts):
        divided = any(row[p] > 1 for row in rows) and len(clefs) == 1
        signs = clefs * 2 if divided else clefs
        x, n, told = [], 0, False
        for i, count in enumerate(across):
            for k in range(count):
                n += 1
                silent = divided and rows[i][p] == 1
                x.append(f'<measure number="{n}">' + ('<print new-system="yes"/>' if n > 1 and k == 0 else ''))
                first = '' if not (silent and not told) else '<staff-details number="2" print-object="no"/>'
                told = told or silent
                if n == 1:
                    x.append(f'<attributes><divisions>4</divisions><key><fifths>{key}</fifths></key><time><beats>{beats}</beats><beat-type>4</beat-type></time>'
                             + ('<staves>2</staves>' if len(signs) > 1 else ''))
                    for s, clef in enumerate(signs):
                        sign, line, _ = CLEFS[clef]
                        x.append(f'<clef number="{s + 1}"><sign>{sign}</sign><line>{line}</line>' + ('<clef-octave-change>-1</clef-octave-change>' if clef == 'g' else '') + '</clef>')
                    x.append(first + '</attributes>')
                elif first:
                    x.append(f'<attributes>{first}</attributes>')
                for s, clef in enumerate(signs):
                    low = {67: ('B', 4), 60: ('C', 4), 57: ('A', 3), 50: ('D', 3), 55: ('B', 3)}[CLEFS[clef][2]]
                    if s:
                        x.append(f'<backup><duration>{4 * beats}</duration></backup>')
                    if not (s and silent) and (k == 0 or rng.random() > .12):
                        music = ''.join(note(rng, low, key, kind, len(clefs) > 1 and rng.random() < .4, 0) for kind in rng.choice(RHYTHMS[beats]).split())
                        x.append(music.replace('<voice>1</voice>', f'<voice>{4 * s + 1}</voice>').replace('</type>', f'</type>\x00{s + 1}'))
                    else:
                        x.append(f'<note><rest measure="yes"/><duration>{4 * beats}</duration><voice>{4 * s + 1}</voice><staff>{s + 1}</staff></note>')
                x.append('</measure>')
        text = ''.join(x)
        for s in (1, 2):  # (the staff goes after the dot)
            text = text.replace(f'\x00{s}<dot/>', f'<dot/><staff>{s}</staff>').replace(f'\x00{s}', f'<staff>{s}</staff>')
        written.append(f'<part id="P{p + 1}">{text}</part>')
        one = f'<score-part id="P{p + 1}"><part-name>{name}</part-name><part-abbreviation>{short}</part-abbreviation></score-part>'
        if divided:
            one = f'<part-group type="start" number="1"><group-symbol>{bracket}</group-symbol><group-barline>yes</group-barline></part-group>{one}<part-group type="stop" number="1"/>'
        listed.append(one)
    layout = (f'<defaults><scaling><millimeters>{size:.2f}</millimeters><tenths>40</tenths></scaling><page-layout><page-height>{297 / size * 40:.0f}</page-height>'
              f'<page-width>{210 / size * 40:.0f}</page-width><page-margins type="both"><left-margin>70</left-margin><right-margin>60</right-margin><top-margin>70</top-margin>'
              '<bottom-margin>60</bottom-margin></page-margins></page-layout></defaults>')
    return ('<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0">' + layout + f'<part-list>{"".join(listed)}</part-list>' + ''.join(written) + '</score-partwise>',
            {'staves': rows, 'measures': across, 'style': {'dontHideStavesInFirstSystem': 0}})


def scores(out, seed):
    os.makedirs(out, exist_ok=True)
    pages = {}
    for name, kind in KINDS.items():
        xml, pages[name] = score(random.Random(f'{seed} {name}'), *kind)
        with open(os.path.join(out, name + '.musicxml'), 'w', encoding='utf8') as f:
            f.write(xml)
    with open(os.path.join(out, 'pages.json'), 'w', encoding='utf8') as f:
        json.dump(pages, f, indent=0)


def scans(out):
    import cv2  # noqa: PLC0415
    import numpy as np  # noqa: PLC0415
    import pypdfium2  # noqa: PLC0415
    from PIL import Image  # noqa: PLC0415

    for name in KINDS:
        rng, seen = random.Random(name + out[-1]), []
        for page in pypdfium2.PdfDocument(os.path.join(out, name + '.pdf')):
            sheet = np.array(page.render(scale=600 / 72).to_pil().convert('L'))
            high, wide = sheet.shape
            turned = cv2.warpAffine(sheet, cv2.getRotationMatrix2D((wide / 2, high / 2), rng.uniform(-.7, .7), 1), (wide, high), borderValue=255)
            turned = cv2.resize(cv2.GaussianBlur(turned, (0, 0), 1.6), None, fx=2 / 3, fy=2 / 3, interpolation=cv2.INTER_AREA)
            # (400 dpi. The ink of a scan has rough edges, and the lines of the staff stay whole)
            grain = np.random.default_rng(rng.randrange(10 ** 6)).normal(0, 60, turned.shape)
            paper = turned + cv2.GaussianBlur(grain, (0, 0), 1)
            seen.append(Image.fromarray(((paper > rng.uniform(165, 195)) * 255).astype(np.uint8)).convert('1'))
        seen[0].save(os.path.join(out, f'{name}_scan.pdf'), save_all=True, append_images=seen[1:], resolution=400)


def heard(path):
    """The notes of each part, staff and measure, how many staves each part has, and how many measures there are."""
    notes, staves, most = [], [], 0
    for part in ET.parse(path).getroot().findall('part'):
        own = collections.Counter()
        for i, measure in enumerate(part.findall('measure')):
            most = max(most, i + 1)
            for one in measure.findall('note'):
                pitch = one.find('pitch')
                if pitch is not None and one.find('grace') is None:
                    own[one.findtext('staff') or '1', i, pitch.findtext('step'), pitch.findtext('octave')] += 1
        notes.append(own)
        staves.append(max([int(one.text) for one in part.iter('staves')] or [1]))
    return notes, staves, most


def compare(first, second):
    (a, staves, bars), (b, its, own) = heard(first), heard(second)
    right = sum(sum((x & y).values()) for x, y in zip(a, b, strict=False))
    return {'bars': [bars, own], 'staves': [staves, its], 'notes': [sum(map(lambda c: sum(c.values()), a)), sum(map(lambda c: sum(c.values()), b))], 'right': right}


if __name__ == '__main__':
    if sys.argv[1] == 'scores':
        scores(sys.argv[2], sys.argv[3])
    elif sys.argv[1] == 'scans':
        scans(sys.argv[2])
    else:
        print(json.dumps(compare(*sys.argv[2:4])))
