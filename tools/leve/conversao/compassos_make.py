# Item L42: pages of music to prove the rule which reads again the measures that do not fill their time
# (docs/LEVE-REGISTRO.md, L42), first as MusicXML and then, once our engine has drawn them, as pictures:
#   python -I compassos_make.py scores <out folder> [<how many of each kind>] [<seed>]
#   node tools/leve/conversao/compassos_draw.mjs <out folder>
#   python -I compassos_make.py pictures <out folder>
# The kinds: 'book', short lines of exercises with numbers and repeats, like a method for beginners; 'melody', a page for
# one instrument, some with a pickup and measures cut in two by a repeat; 'odd', the same with some measures which are longer
# or shorter than their time on purpose; 'piano'; and 'octave', a melody with 8va lines, from two notes to a line and a half
# (a number read as an 8va sign is not one). The music is made up. The first writes <page>.musicxml and pages.json;
# the last, <page>.jpg: the page clean, as a phone sees it, or small and on old paper, by turns.
import json
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
KINDS = ('book', 'melody', 'odd', 'piano', 'octave')
QUARTER = 12
# name: (type, length, dots, of a triplet)
VALUES = {'w': ('whole', 48, 0, 0), 'hd': ('half', 36, 1, 0), 'h': ('half', 24, 0, 0), 'qd': ('quarter', 18, 1, 0), 'q': ('quarter', 12, 0, 0),
          'ed': ('eighth', 9, 1, 0), 'e': ('eighth', 6, 0, 0), 's': ('16th', 3, 0, 0), 't': ('eighth', 4, 0, 1)}
# One beat, or two, of the times with quarters; and of the ones with eighths by three
CELLS = {'e': ['e e'], 's': ['s s s s'], 'es': ['e e', 's s s s'], 'q': ['q', 'e e'],
         'mixed': ['q', 'q', 'e e', 'e e', 's s s s', 'e s s', 's s e', 'ed s', 'qd e', 'h', 'q q', 'rq', 're e', 'e e e e'], 'triplets': ['t t t', 't t t', 'q', 'e e']}
BY_THREE = {'e': ['e e e'], 's': ['s s s s s s'], 'es': ['e e e', 's s s s s s'], 'q': ['q e', 'qd', 'e e e'],
            'mixed': ['q e', 'e e e', 'qd', 'e q', 'e s s e', 's s s s s s', 'ed s e', 'rq e', 'e e e'], 'triplets': ['e e e', 'q e']}
TIMES = [('4/4', 'common'), ('4/4', ''), ('2/4', ''), ('3/4', ''), ('6/8', ''), ('4/4', ''), ('2/2', 'cut'), ('9/8', '')]
LETTERS = 'CDEFGAB'
OCTAVE = '<direction placement="above"><direction-type><octave-shift type="{}" size="8" number="1"/></direction-type></direction>'


def length_of(cell):
    return sum(VALUES[v.lstrip('r')][1] for v in cell.split())


def fill(rng, cells, length):
    """Cells which add up to the length, as lists of values; a beat goes on whole."""
    out = []
    while length:
        fit = [c for c in cells if length_of(c) <= length] or ['q' if length >= 12 else 'e' if length >= 6 else 's']
        cell = rng.choice(fit)
        out.append(cell.split())
        length -= length_of(cell)
    return out


def note(value, place, key, extra='', chord=False, beam='', voice=1, staff=0, stem='', tuplet=''):
    rest = value.startswith('r')
    name, length, dots, triplet = VALUES[value.lstrip('r')]
    if rest:
        what = '<rest/>'
    else:
        letter, octave = LETTERS[place % 7], place // 7
        alter = 1 if key > 0 and letter in 'FCGDAEB'[:key] else -1 if key < 0 and letter in 'BEADGCF'[:-key] else 0
        what = f'<pitch><step>{letter}</step>' + (f'<alter>{alter}</alter>' if alter else '') + f'<octave>{octave}</octave></pitch>'
    notations = ''.join(f'<{k}>{v}</{k}>' for k, v in (('notations', tuplet + extra),) if v)
    return ('<note>' + ('<chord/>' if chord else '') + what + f'<duration>{length}</duration><voice>{voice}</voice><type>{name}</type>' + '<dot/>' * dots
            + ('<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>' if triplet else '')
            + (f'<staff>{staff}</staff>' if staff else '') + beam + notations + '</note>')


def line_of(rng, groups, key, walk, dots=False, shown=True, voice=1, staff=0, chords=0.):
    """The notes of a measure: the melody goes by small steps from walk[0], within walk[1] and walk[2]."""
    out = []
    for group in groups:
        for i, value in enumerate(group):
            walk[0] = min(walk[2], max(walk[1], walk[0] + rng.choice([-2, -1, -1, 1, 1, 2, 0])))
            beamed = len(group) > 1 and all(VALUES[v.lstrip('r')][1] < QUARTER and not v.startswith('r') for v in group)
            beam = f'<beam number="1">{"begin" if i == 0 else "end" if i == len(group) - 1 else "continue"}</beam>' if beamed else ''
            triplet = value == 't'
            tuplet = f'<tuplet type="{"start" if i == 0 else "stop"}" show-number="{"actual" if shown else "none"}" bracket="no"/>' if triplet and i in (0, 2) else ''
            extra = '<articulations><staccato/></articulations>' if dots and not value.startswith('r') and rng.random() < .8 else ''
            out.append(note(value, walk[0], key, extra, False, beam, voice, staff, tuplet=tuplet))
            if chords and not value.startswith('r') and rng.random() < chords:
                out.append(note(value, walk[0] + 2, key, '', True, '', voice, staff))
    return ''.join(out)


def bar(side, style, repeat=''):
    return f'<barline location="{side}"><bar-style>{style}</bar-style>' + (f'<repeat direction="{repeat}"/>' if repeat else '') + '</barline>'


def score(rng, kind, i):
    """The page as MusicXML, and the lines (how many measures, and how much of the width) for compassos_draw.mjs."""
    time, sign = TIMES[i % len(TIMES)] if kind != 'book' else rng.choice(TIMES[:6])
    beats, unit = map(int, time.split('/'))
    whole = beats * 4 * QUARTER // unit
    cells = BY_THREE if unit == 8 else CELLS
    key = 0 if kind == 'book' and rng.random() < .6 else rng.randint(-4, 4)
    piano, size = kind == 'piano', rng.uniform(5.5, 7.5)
    lines, n, body = [], 0, []
    style = rng.choice(['e', 'e', 's', 'es', 'q']) if kind == 'book' else 'mixed'
    if kind != 'book' and unit != 8 and rng.random() < .4:
        cells = {**cells, 'mixed': cells['mixed'] + cells['triplets'] * 2}
    shown = rng.random() < .5
    middle = rng.randint(33, 35)  # B4 is 34
    walk, bass = [middle, 28, 40], [22, 16, 26]
    count = rng.randint(8, 10) if kind == 'book' else rng.randint(5, 6) if piano else rng.randint(9, 11)
    pickup = kind != 'book' and rng.random() < .5
    high = 0  # for how many beats more the 8va line goes on
    exercise, room = 0, 48 * 4 if style == 's' else 48 * 5
    half = None  # what a measure cut by a repeat left for the next one
    for row in range(count):
        if kind == 'book':
            many = rng.randint(1, max(1, min(4, room // whole)))
        else:
            many = max(2, min(5, rng.randint(150, 210) // whole))
        lines.append({'measures': many, 'free': rng.uniform(.15, .65) if kind == 'book' and many < 4 else 0})
        dots = kind == 'book' and rng.random() < .25
        begun = True  # an exercise begins here
        for k in range(many):
            n += 1
            here, last = whole, row == count - 1 and k == many - 1
            left = right = ''
            if kind == 'book':
                ends = k == many - 1 or rng.random() < .5
                left = bar('left', 'heavy-light', 'forward') if begun and k else ''
                right = bar('right', 'light-heavy', 'backward') if ends else ''
                if begun:
                    exercise += 1
                number = f'<direction placement="above"><direction-type><words font-size="13" font-weight="bold" font-style="italic">{exercise}</words></direction-type></direction>' if begun else ''
                begun = ends
            else:
                number = ''
                if half is not None:
                    here, half = half, None
                    left = bar('left', 'heavy-light', 'forward')
                elif n == 1 and pickup:
                    here = QUARTER if unit == 4 else QUARTER // 2
                elif not last and rng.random() < .05:  # a repeat in the middle of a measure
                    here = whole // 2 if unit != 8 else whole // 3
                    half, right = whole - here, bar('right', 'light-heavy', 'backward')
                elif kind == 'odd' and rng.random() < .12:
                    here = max(QUARTER, whole + rng.choice([-1, -1, 1, 1, 2]) * (QUARTER if unit == 4 else QUARTER // 2))
                elif rng.random() < .04:
                    right = bar('right', 'light-light')
                if last:
                    half, right = None, bar('right', 'light-heavy')
            attributes = ''
            if n == 1:
                clefs = '<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>' if piano else '<clef><sign>G</sign><line>2</line></clef>'
                attributes = (f'<attributes><divisions>{QUARTER}</divisions><key><fifths>{key}</fifths></key><time' + (f' symbol="{sign}"' if sign else '')
                              + f'><beats>{beats}</beats><beat-type>{unit}</beat-type></time>{clefs}</attributes>')
            groups = fill(rng, cells[style], here)
            if kind == 'octave':
                music = ''
                for g, group in enumerate(groups):  # (the written notes stay where they are: they sound an octave higher)
                    if not high and rng.random() < .1:
                        high = rng.choice([1, 2, 3, 4, 6, 10, 16])
                        music += OCTAVE.format('down')
                    lift = 7 if high else 0
                    music += line_of(rng, [group], key, [walk[0] + lift, walk[1] + lift, walk[2] + lift], False, shown) if lift else line_of(rng, [group], key, walk, False, shown)
                    if high:
                        high = 0 if last and g == len(groups) - 1 else high - 1
                        music += '' if high else OCTAVE.format('stop')
            else:
                music = line_of(rng, groups, key, walk, dots, shown, 1, 1 if piano else 0, .2 if piano else 0.)
            if piano:
                low = fill(rng, cells[rng.choice(['e', 'q', 'q', 'q'])] + (['h', 'q q'] if unit != 8 else ['qd']), here)
                music += f'<backup><duration>{here}</duration></backup>' + line_of(rng, low, key, bass, False, True, 5, 2, .25)
            odd = ' implicit="yes"' if here != whole else ''
            body.append(f'<measure number="{n}"{odd}>' + ('<print new-system="yes"/>' if k == 0 and row else '') + attributes + left + number + music + right + '</measure>')
    layout = (f'<defaults><scaling><millimeters>{size:.2f}</millimeters><tenths>40</tenths></scaling><page-layout><page-height>{297 / size * 40:.0f}</page-height>'
              f'<page-width>{210 / size * 40:.0f}</page-width><page-margins type="both"><left-margin>90</left-margin><right-margin>70</right-margin><top-margin>90</top-margin>'
              f'<bottom-margin>50</bottom-margin></page-margins></page-layout></defaults>')
    return ('<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0">' + layout + '<part-list><score-part id="P1"><part-name print-object="no"></part-name></score-part></part-list><part id="P1">'
            + ''.join(body) + '</part></score-partwise>'), {'time': time, 'lines': lines, 'picture': ('clean', 'phone', 'old')[i % 3]}


def scores(out, count=8, seed=42):
    os.makedirs(out, exist_ok=True)
    pages = {}
    for kind in KINDS:
        for i in range(count):
            name = f'{kind}{i + 1}'
            xml, pages[name] = score(random.Random(f'{seed} {kind} {i}'), kind, i)
            with open(os.path.join(out, name + '.musicxml'), 'w', encoding='utf8') as f:
                f.write(xml)
    with open(os.path.join(out, 'pages.json'), 'w', encoding='utf8') as f:
        json.dump(pages, f, indent=0)
    print(len(pages), 'pages')


def old_paper(sheet, rng):
    """The page small, as a messaging app sends it, on brown paper."""
    import cv2  # noqa: PLC0415
    import numpy as np  # noqa: PLC0415

    wide = rng.choice([1000, 1130, 1280])
    sheet = cv2.resize(sheet, None, fx=wide / sheet.shape[1], fy=wide / sheet.shape[1], interpolation=cv2.INTER_AREA)
    grains = np.random.default_rng(rng.randrange(1 << 30))
    fibers = cv2.GaussianBlur(grains.normal(0, 1, sheet.shape), (0, 0), 1.2)
    ink = cv2.GaussianBlur(sheet.astype(np.float32), (0, 0), rng.uniform(.4, .8)) / 255
    paper = 1 + fibers / fibers.std() * .025
    return np.clip(np.stack([ink * paper * c + (1 - ink) * 35 for c in (125, 165, 195)], axis=-1), 0, 255).astype(np.uint8)


def pictures(out):
    import cv2  # noqa: PLC0415
    import numpy as np  # noqa: PLC0415

    sys.path.insert(0, HERE)
    from sistemas_make import photo  # noqa: PLC0415

    for name, page in json.load(open(os.path.join(out, 'pages.json'), encoding='utf8')).items():
        drawn = os.path.join(out, name, 'page-1.png')
        if not os.path.exists(drawn):
            print(name, 'not drawn')
            continue
        sheet, rng = cv2.imread(drawn, cv2.IMREAD_GRAYSCALE), random.Random(name)
        sheet = cv2.resize(sheet, None, fx=1654 / sheet.shape[1], fy=1654 / sheet.shape[1], interpolation=cv2.INTER_AREA)
        picture = {'clean': lambda: np.stack([sheet] * 3, axis=-1), 'phone': lambda: photo(sheet, rng), 'old': lambda: old_paper(sheet, rng)}[page['picture']]()
        cv2.imwrite(os.path.join(out, name + '.jpg'), picture, [cv2.IMWRITE_JPEG_QUALITY, 92 if page['picture'] == 'clean' else 80])


if __name__ == '__main__':
    if sys.argv[1] == 'scores':
        scores(sys.argv[2], *map(int, sys.argv[3:5]))
    else:
        pictures(sys.argv[2])
