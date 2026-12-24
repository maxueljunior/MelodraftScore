# Item L32: pages of music without instrument names, in systems of 1 to 5 staves, to prove the rule that tells one system from
# the next (docs/LEVE-REGISTRO.md, L32), first as MusicXML and then, once our engine has drawn them, as photos:
#   python -I sistemas_make.py scores <out folder> [<how many of each kind>] [<seed>]
#   node tools/leve/conversao/sistemas_draw.mjs <out folder>
#   python -I sistemas_make.py photos <out folder>
# The first writes <page>.musicxml (the music is made up: notes of the key at random) and pages.json: the staves of each system
# of each page, from the top. The second writes <page>_scan.png (as drawn, 200 dpi) and <page>_photo.jpg: seen at an angle,
# the page curled near the binding, on a table, the light falling to one side, a little blur, grain and JPEG.
import glob
import json
import os
import random
import sys

SHARPS = 'FCGDAEB'
CLEFS = {'G': ('G', 2, 67), 'C': ('C', 3, 60), 'T': ('C', 4, 57), 'F': ('F', 4, 50), 'g': ('G', 2, 55)}  # (g: an octave lower)
# The clefs, the sign which joins the staves, and the systems a page has room for
KINDS = {
    'two': [('GF', 'bracket', 6), ('GC', 'none', 6), ('FF', 'line', 6), ('GG', 'bracket', 6), ('GF', 'none', 6), ('CF', 'bracket', 6)],
    'three': [('GCF', 'bracket', 5), ('GGF', 'none', 5), ('GFF', 'bracket', 5), ('CCF', 'line', 5), ('GgF', 'bracket', 5), ('GGG', 'none', 5)],
    'four': [('GGCF', 'bracket', 4), ('GGgF', 'bracket', 4), ('GCTF', 'none', 4), ('GFGF', 'bracket', 4), ('GGFF', 'none', 4), ('GCCF', 'line', 4)],
    'one': [('G', 'none', 10), ('F', 'none', 10), ('C', 'none', 10)],
    'hidden': [('GCF', 'bracket', 6), ('GGCF', 'bracket', 5), ('GF', 'none', 7), ('GGF', 'none', 6)],  # (some systems with fewer)
    'five': [('GGCFF', 'bracket', 3), ('GGgFF', 'none', 3)],
}
RHYTHMS = {4: ['h h', 'q q h', 'h q q', 'q q q q', 'e e q h', 'q e e q q', 'hd q', 'w'], 3: ['hd', 'h q', 'q q q', 'q h', 'e e q q'], 2: ['h', 'q q', 'e e q']}
TYPES = {'w': ('whole', 16, 0), 'hd': ('half', 12, 1), 'h': ('half', 8, 0), 'q': ('quarter', 4, 0), 'e': ('eighth', 2, 0)}
SYLLABLES = 'la mi nor ver ta so len do ri can to de luz vi da paz cre io sem pre'.split()


def note(rng, low, key, kind, chord, words):
    """One note, or two at the same time, of the key."""
    out, steps = [], sorted(rng.sample(range(-3, 5), 2 if chord else 1))
    letters = 'CDEFGAB'
    for i, step in enumerate(steps):
        place = letters.index(low[0]) + 7 * low[1] + step
        letter, octave = letters[place % 7], place // 7
        alter = 1 if key > 0 and letter in SHARPS[:key] else -1 if key < 0 and letter in SHARPS[::-1][:-key] else 0
        name, length, dots = TYPES[kind]
        out.append('<note>' + ('<chord/>' if i else '') + f'<pitch><step>{letter}</step>' + (f'<alter>{alter}</alter>' if alter else '')
                   + f'<octave>{octave}</octave></pitch><duration>{length}</duration><voice>1</voice><type>{name}</type>' + '<dot/>' * dots
                   + ''.join(f'<lyric number="{v + 1}"><syllabic>single</syllabic><text>{rng.choice(SYLLABLES)}</text></lyric>' for v in range(0 if i else words))
                   + '</note>')
    return ''.join(out)


def score(rng, clefs, sign, systems, hidden):
    """The page as MusicXML, and the staves of each system."""
    key, beats = rng.randint(-4, 4), rng.choice([4, 4, 3, 2])
    words = rng.choice([0, 0, 1, 2, 3])
    systems -= words > 1 and len(clefs) < 5
    across, chords = [rng.randint(3, 5) for _ in range(systems)], rng.random() < .5
    size, apart, between = rng.uniform(5, 6.5), rng.randint(55, 80), rng.randint(35, 90)
    shown = [set(range(len(clefs))) for _ in range(systems)]
    if hidden:
        for i in rng.sample(range(1, systems), rng.randint(1, systems - 1)):
            shown[i] = set(sorted(rng.sample(range(len(clefs)), rng.randint(1, len(clefs) - 1))))
    parts = []
    for p, clef in enumerate(clefs):
        name, line, middle = CLEFS[clef]
        low, x, n = {67: ('B', 4), 60: ('C', 4), 57: ('A', 3), 50: ('D', 3), 55: ('B', 3)}[middle], [], 0
        for i, count in enumerate(across):
            for k in range(count):
                n += 1
                x.append(f'<measure number="{n}">')
                if n == 1:
                    x.append(f'<attributes><divisions>4</divisions><key><fifths>{key}</fifths></key><time><beats>{beats}</beats><beat-type>4</beat-type></time>'
                             f'<clef><sign>{name}</sign><line>{line}</line>' + ('<clef-octave-change>-1</clef-octave-change>' if clef == 'g' else '') + '</clef></attributes>')
                elif k == 0:
                    x.append('<print new-system="yes"/>')
                if hidden and k == 0 and i:
                    x.append(f'<attributes><staff-details print-object="{"yes" if p in shown[i] else "no"}"/></attributes>')
                if p in shown[i]:
                    x += [note(rng, low, key, kind, chords and rng.random() < .5, 0 if p else words) for kind in rng.choice(RHYTHMS[beats]).split()]
                else:
                    x.append(f'<note><rest measure="yes"/><duration>{4 * beats}</duration><voice>1</voice></note>')
                x.append('<barline location="right"><bar-style>light-heavy</bar-style></barline>' if n == sum(across) else '')
                x.append('</measure>')
        parts.append(f'<part id="P{p + 1}">' + ''.join(x) + '</part>')
    names = ''.join(f'<score-part id="P{p + 1}"><part-name print-object="no"></part-name></score-part>' for p in range(len(clefs)))
    if sign != 'none' and len(clefs) > 1:
        names = f'<part-group type="start" number="1"><group-symbol>{sign}</group-symbol><group-barline>no</group-barline></part-group>' + names + '<part-group type="stop" number="1"/>'
    layout = (f'<defaults><scaling><millimeters>{size:.2f}</millimeters><tenths>40</tenths></scaling><page-layout><page-height>{297 / size * 40:.0f}</page-height>'
              f'<page-width>{210 / size * 40:.0f}</page-width><page-margins type="both"><left-margin>90</left-margin><right-margin>70</right-margin><top-margin>70</top-margin>'
              f'<bottom-margin>50</bottom-margin></page-margins></page-layout>'
              f'<staff-layout><staff-distance>{apart}</staff-distance></staff-layout></defaults>')
    return ('<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0">' + layout + f'<part-list>{names}</part-list>' + ''.join(parts) + '</score-partwise>',
            {'clefs': clefs, 'sign': sign, 'between': between, 'words': words, 'shown': [sorted(s) for s in shown], 'measures': across})


def scores(out, count=6, seed=32):
    os.makedirs(out, exist_ok=True)
    pages = {}
    for kind, choices in KINDS.items():
        for i in range(count):
            rng = random.Random(f'{seed} {kind} {i}')
            name = f'{kind}{i + 1}'
            xml, pages[name] = score(rng, *choices[i % len(choices)], kind == 'hidden')
            with open(os.path.join(out, name + '.musicxml'), 'w', encoding='utf8') as f:
                f.write(xml)
    with open(os.path.join(out, 'pages.json'), 'w', encoding='utf8') as f:
        json.dump(pages, f, indent=0)
    print(len(pages), 'pages')


def photo(sheet, rng):
    """The page (gray) as a phone held over an open book would see it."""
    import cv2  # noqa: PLC0415
    import numpy as np  # noqa: PLC0415

    h, w = sheet.shape
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    curl = rng.uniform(4, 16) * np.exp(-x / (.18 * w))  # the page rises towards the binding
    sheet = cv2.remap(sheet, x, y + curl * np.sin(y / h * 3), cv2.INTER_LINEAR, borderValue=255)
    room = int(.07 * w)
    corners = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
    seen = np.float32([[a + room + rng.uniform(-.025, .025) * w, b + room + rng.uniform(-.02, .02) * h] for a, b in corners])
    out = cv2.warpPerspective(sheet, cv2.getPerspectiveTransform(corners, seen), (w + 2 * room, h + 2 * room), borderValue=70)
    a = rng.uniform(0, 2 * np.pi)
    v, u = np.mgrid[0:out.shape[0], 0:out.shape[1]].astype(np.float32)
    light = 1 - rng.uniform(.1, .35) * ((u / out.shape[1] - .5) * np.cos(a) + (v / out.shape[0] - .5) * np.sin(a) + .5)
    out = cv2.GaussianBlur(out.astype(np.float32), (0, 0), rng.uniform(.5, 1.1)) * light * .93
    grain = np.random.default_rng(rng.randrange(1 << 30)).normal(0, rng.uniform(1.5, 4), out.shape)
    out = np.clip(out + grain, 0, 255)
    return np.clip(np.stack([out * .9, out * .97, out], axis=-1), 0, 255).astype(np.uint8)


def photos(out):
    import cv2  # noqa: PLC0415

    for name in json.load(open(os.path.join(out, 'pages.json'), encoding='utf8')):
        drawn = sorted(glob.glob(os.path.join(out, name, 'page-1.png')))
        if not drawn:
            print(name, 'not drawn')
            continue
        sheet = cv2.imread(drawn[0], cv2.IMREAD_GRAYSCALE)
        sheet = cv2.resize(sheet, None, fx=1654 / sheet.shape[1], fy=1654 / sheet.shape[1], interpolation=cv2.INTER_AREA)
        cv2.imwrite(os.path.join(out, name + '_scan.png'), sheet)
        cv2.imwrite(os.path.join(out, name + '_photo.jpg'), photo(sheet, random.Random(name)), [cv2.IMWRITE_JPEG_QUALITY, 88])


if __name__ == '__main__':
    if sys.argv[1] == 'scores':
        scores(sys.argv[2], *map(int, sys.argv[3:5]))
    else:
        photos(sys.argv[2])
