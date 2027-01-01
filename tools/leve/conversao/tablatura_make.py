# Item L61: scores of ours with a tablature under the staff, to prove that the Converter does not read the tablature as a staff,
# and that no staff is taken for one (docs/LEVE-REGISTRO.md, L61).
#   python -I tablatura_make.py scores <out folder> <how many of each kind> <seed>
#   node tools/leve/conversao/textos_draw.mjs <out folder>
#   python -I tablatura_make.py pictures <out folder>       (<name>_photo.pdf, <name>_scan.pdf and <name>_screen.jpg, of each)
#   python -I tablatura_make.py check <out folder> <results folder> [--each]    (<results>/<name>_<form>/in0.musicxml)
# The last counts, by kind and form, the notes in their own measure of their own part, the parts, and the clefs that change.
import collections
import json
import os
import random
import sys
import xml.etree.ElementTree as ET

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import escondidas_make  # noqa: E402
from escondidas_make import heard  # noqa: E402

# The strings of each instrument, the lowest first, as MIDI pitches written an octave higher, as its staff is
GUITAR, BASS = [52, 57, 62, 67, 71, 76], [40, 45, 50, 55]
BASS5, BANJO = [35, *BASS], [50, 55, 59, 62, 67]
# name, short, clef (None: no staff over the tablature; '%': percussion on one line), strings (None: no tablature)
VOICE, FLUTE, VIOLA = ('Voice', 'V.', 'G', None), ('Flute', 'Fl.', 'G', None), ('Viola', 'Vla.', 'C', None)
KINDS = {  # the parts, how many systems, and whether the tablature has stems
    'guitar': ([('Guitar', 'Gtr.', 'G', GUITAR)], 5, False),
    'bass': ([('Bass', 'B.', 'F', BASS)], 5, False),
    'basses': ([('Double Bass', 'Db.', 'F', BASS), ('Electric Bass', 'E.B.', 'F', BASS)], 3, False),
    'guitars': ([('Guitar 1', 'G. 1', 'G', GUITAR), ('Guitar 2', 'G. 2', 'G', GUITAR)], 3, False),
    'band': ([VOICE, ('Guitar', 'Gtr.', 'G', GUITAR), ('Bass', 'B.', 'F', BASS)], 2, False),
    'stems': ([('Guitar', 'Gtr.', 'G', GUITAR)], 4, True),
    'bass5': ([FLUTE, ('Bass', 'B.', 'F', BASS5)], 3, False),
    'banjo': ([('Banjo', 'Bjo.', 'G', BANJO)], 5, False),
    'only6': ([('Guitar', 'Gtr.', None, GUITAR)], 6, False),
    'only4': ([('Bass', 'B.', None, BASS)], 7, False),
    # no tablature: nothing here may be taken for one
    'drums': ([FLUTE, ('Tambourine', 'Tamb.', '%', None), VIOLA], 4, False),
    'viola': ([VIOLA], 8, False),
}
CLEFS = {'G': ('G', 2, 64), 'F': ('F', 4, 43), 'C': ('C', 3, 53), '%': ('percussion', 2, 64)}
RHYTHMS = ('4 4 4 4', '8 8 4 8 8 4', '2 4 4', '4 8 8 2', '8 8 8 8 4 4', '2 2', '4 4 r4 4')
STEPS, SCALE = ['C', None, 'D', None, 'E', 'F', None, 'G', None, 'A', None, 'B'], [0, 2, 4, 5, 7, 9, 11]
TYPES = {'2': ('half', 8), '4': ('quarter', 4), '8': ('eighth', 2)}


def pitch(midi):
    return f'<pitch><step>{STEPS[midi % 12]}</step><octave>{midi // 12 - 1}</octave></pitch>'


def score(rng, parts, systems, stems):
    across = [rng.randint(3, 4) for _ in range(systems)]
    size = rng.uniform(5.6, 6.8) if len(parts) < 3 else 5.4
    written, listed = [], []
    for p, (name, short, clef, strings) in enumerate(parts):
        x, n = [], 0
        lowest = strings[0] if strings else CLEFS[clef][2]
        inside = [m for m in range(lowest, (strings[-1] + 10) if strings else lowest + 15) if m % 12 in SCALE]
        middle = [m for m in inside if clef is None or CLEFS[clef][2] - 5 <= m <= CLEFS[clef][2] + 17]
        staves = [s for s in (clef and 'staff', strings and 'tab') if s]
        for i, count in enumerate(across):
            for k in range(count):
                n += 1
                x.append(f'<measure number="{n}">' + ('<print new-system="yes"/>' if n > 1 and k == 0 else ''))
                if n == 1:
                    x.append('<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>'
                             f'<staves>{len(staves)}</staves>')
                    for s, kind in enumerate(staves):
                        sign, line = CLEFS[clef][:2] if kind == 'staff' else ('TAB', len(strings) - 1)
                        x.append(f'<clef number="{s + 1}"><sign>{sign}</sign><line>{line}</line></clef>')
                    for s, kind in enumerate(staves):
                        if kind == 'tab':
                            tuned = ''.join(f'<staff-tuning line="{j + 1}">{pitch(m)[7:-8].replace("step", "tuning-step").replace("octave", "tuning-octave")}</staff-tuning>' for j, m in enumerate(strings))
                            x.append(f'<staff-details number="{s + 1}"><staff-lines>{len(strings)}</staff-lines>{tuned}</staff-details>')
                        elif clef == '%':
                            x.append('<staff-details number="1"><staff-lines>1</staff-lines></staff-details>')
                    x.append('</attributes>')
                music, at = [], rng.choice(middle)
                for kind in rng.choice(RHYTHMS).split():
                    at = min(middle, key=lambda m: abs(m - at - rng.choice([-5, -4, -2, -1, 1, 2, 4, 5])))
                    chord = [at] if kind[0] == 'r' or not strings or rng.random() > .2 else [at] + [m for m in (at + 7,) if m in inside]
                    music.append((kind, chord))
                for s, staff in enumerate(staves):
                    if s:
                        x.append('<backup><duration>16</duration></backup>')
                    for kind, chord in music:
                        type_, length = TYPES[kind[-1]]
                        end = f'<duration>{length}</duration><voice>{4 * s + 1}</voice><type>{type_}</type>'
                        used = set()
                        for j, m in enumerate(chord):
                            fret = ''
                            if kind[0] != 'r' and staff == 'tab':
                                # the string which leaves the lowest fret, of those not taken
                                free = [(m - low, q) for q, low in enumerate(strings) if m >= low and q not in used]
                                frets, q = min(free) if free else (0, 0)
                                used.add(q)
                                fret = f'<notations><technical><string>{len(strings) - q}</string><fret>{frets}</fret></technical></notations>'
                            what = '<rest/>' if kind[0] == 'r' else pitch(m)
                            if clef == '%':
                                what = what.replace('pitch>', 'unpitched>').replace(what[7:-8], '<display-step>E</display-step><display-octave>4</display-octave>') if kind[0] != 'r' else what
                            x.append(f'<note>{"<chord/>" if j else ""}{what}{end}<staff>{s + 1}</staff>{fret}</note>')
                x.append('</measure>')
        written.append(f'<part id="P{p + 1}">{"".join(x)}</part>')
        listed.append(f'<score-part id="P{p + 1}"><part-name>{name}</part-name><part-abbreviation>{short}</part-abbreviation></score-part>')
    layout = (f'<defaults><scaling><millimeters>{size:.2f}</millimeters><tenths>40</tenths></scaling><page-layout><page-height>{297 / size * 40:.0f}</page-height>'
              f'<page-width>{210 / size * 40:.0f}</page-width><page-margins type="both"><left-margin>70</left-margin><right-margin>60</right-margin><top-margin>70</top-margin>'
              '<bottom-margin>60</bottom-margin></page-margins></page-layout></defaults>')
    return ('<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0">' + layout + f'<part-list>{"".join(listed)}</part-list>' + ''.join(written) + '</score-partwise>',
            {'measures': across, 'tab': {'stems': stems, 'distance': rng.choice([1, 1.15, 1.3, 1.5])}, 'staffs': sum(1 for part in parts if part[2] and part[2] != '%')})


def scores(out, count, seed):
    os.makedirs(out, exist_ok=True)
    pages = {}
    for kind, (parts, systems, stems) in KINDS.items():
        for i in range(1, count + 1):
            name = f'{kind}{chr(96 + i)}'
            xml, pages[name] = score(random.Random(f'{seed} {name}'), parts, systems, stems)
            with open(os.path.join(out, name + '.musicxml'), 'w', encoding='utf8') as f:
                f.write(xml)
    with open(os.path.join(out, 'pages.json'), 'w', encoding='utf8') as f:
        json.dump(pages, f, indent=0)


def written(path):
    """The notes of each part and measure of a score of ours: only of its staffs, and not the drums'."""
    root = ET.parse(path).getroot()
    for part in list(root.findall('part')):
        clefs = {clef.get('number', '1'): clef.findtext('sign') for clef in part.iter('clef')}
        if clefs.get('1') in ('TAB', 'percussion'):
            root.remove(part)
            continue
        for measure in part.findall('measure'):
            for note in measure.findall('note'):
                if note.findtext('staff') == '2':
                    measure.remove(note)
    file = path + '.staffs.xml'
    ET.ElementTree(root).write(file)
    result = heard(file)
    os.remove(file)
    return result


def check(out, results, each):
    total = collections.defaultdict(collections.Counter)
    for name, about in json.load(open(os.path.join(out, 'pages.json'), encoding='utf8')).items():
        true, bars = written(os.path.join(out, name + '.musicxml'))
        for form in ('pdf', 'photo', 'scan', 'screen'):
            read = os.path.join(results, f'{name}_{form}')
            if not os.path.exists(os.path.join(read, 'done.json')):
                continue
            file, own, own_bars, changes, staffs = os.path.join(read, 'in0.musicxml'), [], 0, 0, 0
            if os.path.exists(file):
                own, own_bars = heard(file)
                for part in ET.parse(file).getroot().findall('part'):
                    signs = [(clef.get('number', '1'), clef.findtext('sign'), clef.findtext('line')) for clef in part.iter('clef')]
                    staffs += int(part.findtext('.//staves') or 1)
                    changes += len(signs) - len({number for number, _, _ in signs})
            right = sum(sum((x & y).values()) for x, y in zip(true, own, strict=False))
            said = {'files': 1, 'parts': len(true), 'read parts': len(own), 'read staffs': staffs, 'only its staffs': len(true) == len(own) == staffs, 'bars': bars if true else 0, 'read bars': own_bars,
                    'notes': sum(sum(c.values()) for c in true), 'read': sum(sum(c.values()) for c in own), 'right': right, 'clef changes': changes}
            total[name[:-1], form].update(said)
            if each:
                print(f'{name}_{form}', list(said.values())[1:])
    for key, sums in total.items():
        print(*key, dict(sums))


if __name__ == '__main__':
    if sys.argv[1] == 'scores':
        scores(sys.argv[2], int(sys.argv[3]), sys.argv[4])
    elif sys.argv[1] == 'pictures':
        escondidas_make.PHOTOS = tuple(json.load(open(os.path.join(sys.argv[2], 'pages.json'), encoding='utf8')))
        escondidas_make.photos(sys.argv[2])
        from PIL import Image  # noqa: PLC0415

        for name in escondidas_make.PHOTOS:  # a small picture, as one of a screen is
            sheet = Image.open(os.path.join(sys.argv[2], name, 'page-1.png')).convert('L')
            sheet.resize((900, round(sheet.height * 900 / sheet.width)), Image.LANCZOS).save(os.path.join(sys.argv[2], name + '_screen.jpg'), quality=80)
    else:
        check(sys.argv[2], sys.argv[3], '--each' in sys.argv)
