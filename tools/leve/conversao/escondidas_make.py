# Item L32b: scores of some pages whose staves with nothing to play are hidden, to prove the rule that tells whose each staff
# is (docs/LEVE-REGISTRO.md, L32b): with the names of the parts beside the staves and without them, parts of the same clef
# and of others, a piano, a part that only begins on a later page.
#   python -I escondidas_make.py scores <out folder> <seed>
#   node tools/leve/conversao/textos_draw.mjs <out folder>
#   python -I escondidas_make.py photos <out folder>          (<name>_photo.pdf and <name>_scan.pdf, of some of them)
#   python -I escondidas_make.py compare <score.musicxml> <what came out.musicxml>
# The first writes <score>.musicxml (the music is made up) and pages.json, with the staves of each system. The last says
# the measures and the parts of both, and how many notes are in their own part and measure, of each: the staves told apart.
import collections
import glob
import json
import os
import random
import sys
import xml.etree.ElementTree as ET

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sistemas_make import CLEFS, RHYTHMS, note, photo  # noqa: E402

STRINGS = [('Violin I', 'Vln. I', 'G'), ('Violin II', 'Vln. II', 'G'), ('Viola', 'Vla.', 'C'), ('Violoncello', 'Vc.', 'F')]
CHOIR = [('Soprano', 'S.', 'G'), ('Alto', 'A.', 'G'), ('Tenor', 'T.', 'g'), ('Bass', 'B.', 'F')]
WINDS = [('Flute', 'Fl.', 'G'), ('Oboe', 'Ob.', 'G'), ('Clarinet in C', 'Cl.', 'G'), ('Bassoon', 'Bsn.', 'F')]
CONCERTO = [('Violino solo', 'Vl. solo', 'G'), ('Violini 1', 'Vl. 1', 'G'), ('Violini 2', 'Vl. 2', 'G'), ('Viole', 'Vle.', 'C'), ('Basso continuo', 'B.c.', 'F')]
PIANO = ('Piano', 'Pno.', 'GF')
ORCHESTRA = [*WINDS, ('Horn 1', 'Hn. 1', 'G'), ('Horn 2', 'Hn. 2', 'G'), *STRINGS]
# The parts; whether their names are printed (all, only before the first system, or none); how many systems; what is special
KINDS = {
    'quartet': (STRINGS, 'all', 9, ''),
    'quartet-bare': (STRINGS, 'none', 9, ''),
    'choir': (CHOIR, 'all', 9, ''),
    'choir-bare': (CHOIR, 'none', 9, ''),
    'song': ([('Voice', 'V.', 'G'), PIANO], 'all', 8, 'late'),
    'song-bare': ([('Voice', 'V.', 'G'), PIANO], 'none', 8, 'late'),
    'choir-piano': ([*CHOIR, PIANO], 'all', 7, ''),
    'duo-piano-bare': ([('Flute', 'Fl.', 'G'), ('Violin', 'Vln.', 'G'), PIANO], 'none', 7, ''),
    'concerto': (CONCERTO, 'all', 11, ''),
    'concerto-first': (CONCERTO, 'first', 9, ''),
    'orchestra': (ORCHESTRA, 'all', 7, ''),
    'orchestra-late': (ORCHESTRA, 'all', 7, 'late'),
    'flutes-bare': ([('Flute 1', 'Fl. 1', 'G'), ('Flute 2', 'Fl. 2', 'G'), ('Flute 3', 'Fl. 3', 'G')], 'none', 9, ''),
    'trio-late': ([('Oboe', 'Ob.', 'G'), ('Violin', 'Vln.', 'G'), ('Cello', 'Vc.', 'F')], 'all', 10, 'late'),
}
PHOTOS = ('quartet', 'choir-bare', 'concerto', 'song', 'choir-piano', 'trio-late')


def shown_in(rng, parts, systems, special):
    """The parts of each system: the first has them all, but for one that only begins on a later page."""
    count, rows = len(parts), []
    late = rng.randrange(count) if special == 'late' else None
    while len(rows) < systems:
        i = len(rows)
        row = set(range(count)) if i == 0 or rng.random() < .35 else set(rng.sample(range(count), rng.randint(max(1, count // 3), count)))
        if late is not None and i < systems // 2 + 1:
            row.discard(late)
        elif late is not None and i == systems // 2 + 1:
            row.add(late)
        if row:
            rows.append(sorted(row))
    return rows


def score(rng, parts, names, systems, special):
    key, beats = rng.randint(-3, 3), rng.choice([4, 4, 3, 2])
    across, rows = [rng.randint(3, 5) for _ in range(systems)], shown_in(rng, parts, systems, special)
    size = 4.6 if len(parts) > 6 else rng.uniform(5.6, 6.8)
    written, listed = [], []
    for p, (name, short, clefs) in enumerate(parts):
        x, n = [], 0
        for i, count in enumerate(across):
            for k in range(count):
                n += 1
                x.append(f'<measure number="{n}">' + ('<print new-system="yes"/>' if n > 1 and k == 0 else ''))
                if n == 1:
                    x.append(f'<attributes><divisions>4</divisions><key><fifths>{key}</fifths></key><time><beats>{beats}</beats><beat-type>4</beat-type></time>'
                             + ('<staves>2</staves>' if len(clefs) > 1 else ''))
                    for s, clef in enumerate(clefs):
                        sign, line, _ = CLEFS[clef]
                        x.append(f'<clef number="{s + 1}"><sign>{sign}</sign><line>{line}</line>' + ('<clef-octave-change>-1</clef-octave-change>' if clef == 'g' else '') + '</clef>')
                    x.append('</attributes>')
                for s, clef in enumerate(clefs):
                    low = {67: ('B', 4), 60: ('C', 4), 57: ('A', 3), 50: ('D', 3), 55: ('B', 3)}[CLEFS[clef][2]]
                    if s:
                        x.append(f'<backup><duration>{4 * beats}</duration></backup>')
                    # (one measure of rest now and then, never all of a system)
                    if p in rows[i] and (k == 0 or rng.random() > .12):
                        music = ''.join(note(rng, low, key, kind, len(clefs) > 1 and rng.random() < .4, 0) for kind in rng.choice(RHYTHMS[beats]).split())
                        x.append(music.replace('<voice>1</voice>', f'<voice>{4 * s + 1}</voice>').replace('</type>', f'</type>\x00{s + 1}'))
                    else:
                        x.append(f'<note><rest measure="yes"/><duration>{4 * beats}</duration><voice>{4 * s + 1}</voice><staff>{s + 1}</staff></note>')
                x.append('</measure>')
        text = ''.join(x)
        for s in (1, 2):  # (the staff goes after the dot)
            text = text.replace(f'\x00{s}<dot/>', f'<dot/><staff>{s}</staff>').replace(f'\x00{s}', f'<staff>{s}</staff>')
        written.append(f'<part id="P{p + 1}">{text}</part>')
        listed.append(f'<score-part id="P{p + 1}"><part-name' + (' print-object="no"/>' if names == 'none' else f'>{name}</part-name>')
                      + (f'<part-abbreviation>{short}</part-abbreviation>' if names == 'all' else '') + '</score-part>')
    layout = (f'<defaults><scaling><millimeters>{size:.2f}</millimeters><tenths>40</tenths></scaling><page-layout><page-height>{297 / size * 40:.0f}</page-height>'
              f'<page-width>{210 / size * 40:.0f}</page-width><page-margins type="both"><left-margin>70</left-margin><right-margin>60</right-margin><top-margin>70</top-margin>'
              '<bottom-margin>60</bottom-margin></page-margins></page-layout></defaults>')
    return ('<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0">' + layout + f'<part-list>{"".join(listed)}</part-list>' + ''.join(written) + '</score-partwise>',
            {'shown': rows, 'measures': across, 'style': {'hideEmptyStaves': 1, 'dontHideStavesInFirstSystem': 0}})


def scores(out, seed):
    os.makedirs(out, exist_ok=True)
    pages = {}
    for name, kind in KINDS.items():
        xml, pages[name] = score(random.Random(f'{seed} {name}'), *kind)
        with open(os.path.join(out, name + '.musicxml'), 'w', encoding='utf8') as f:
            f.write(xml)
    with open(os.path.join(out, 'pages.json'), 'w', encoding='utf8') as f:
        json.dump(pages, f, indent=0)


def photos(out):
    import cv2  # noqa: PLC0415
    from PIL import Image  # noqa: PLC0415

    for name in PHOTOS:
        rng, seen = random.Random(name + out[-1]), {'photo': [], 'scan': []}
        for drawn in sorted(glob.glob(os.path.join(out, name, 'page-*.png')), key=lambda f: int(f.rsplit('-', 1)[1][:-4])):
            sheet = cv2.imread(drawn, cv2.IMREAD_GRAYSCALE)
            sheet = cv2.resize(sheet, None, fx=1654 / sheet.shape[1], fy=1654 / sheet.shape[1], interpolation=cv2.INTER_AREA)
            turned = cv2.warpAffine(sheet, cv2.getRotationMatrix2D((827, 1170), rng.uniform(-.8, .8), 1), sheet.shape[::-1], borderValue=255)
            seen['scan'].append(Image.fromarray(cv2.GaussianBlur(turned, (0, 0), .7)))
            seen['photo'].append(Image.fromarray(cv2.cvtColor(photo(sheet, rng), cv2.COLOR_BGR2RGB)))
        for kind, images in seen.items():
            images[0].save(os.path.join(out, f'{name}_{kind}.pdf'), save_all=True, append_images=images[1:], resolution=200, quality=88)


def heard(path):
    """The notes of each part and measure, and how many measures there are."""
    result, most = [], 0
    for part in ET.parse(path).getroot().findall('part'):
        notes = collections.Counter()
        for i, measure in enumerate(part.findall('measure')):
            most = max(most, i + 1)
            for one in measure.findall('note'):
                pitch = one.find('pitch')
                if pitch is not None and one.find('grace') is None:
                    notes[i, pitch.findtext('step'), pitch.findtext('octave')] += 1
        result.append(notes)
    return result, most


def compare(first, second):
    """Measures and parts of each, their notes, and the ones in the same part and measure in both."""
    (a, bars), (b, own) = heard(first), heard(second)
    right = sum(sum((x & y).values()) for x, y in zip(a, b, strict=False))
    return {'bars': [bars, own], 'parts': [len(a), len(b)], 'notes': [sum(map(lambda c: sum(c.values()), a)), sum(map(lambda c: sum(c.values()), b))], 'right': right}


if __name__ == '__main__':
    if sys.argv[1] == 'scores':
        scores(sys.argv[2], sys.argv[3])
    elif sys.argv[1] == 'photos':
        photos(sys.argv[2])
    else:
        print(json.dumps(compare(*sys.argv[2:4])))
