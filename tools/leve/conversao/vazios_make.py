# Item L44: music of ours for voices with a piano, with measures left blank (no rest printed) and with pianos whose brace
# cannot be seen, to prove that the staves of a system stay together (docs/LEVE-REGISTRO.md, L44):
#   python -I vazios_make.py scores <out folder> [<how many of each kind>] [<seed>]
#   node tools/leve/conversao/vazios_draw.mjs <out folder>
#   python -I vazios_make.py pictures <out folder>
#   python -I vazios_make.py check <out folder> <results folder>     (<results>/<name>/in0.musicxml)
# The kinds: 'blank', measures with nothing in them, in a voice, in one hand of the piano or in both; 'struck', the same, a thick
# line drawn by hand over the piano's brace; 'bare', the same, with no brace; 'choir', voices only; and 'rests', the same music
# as 'blank' with every rest printed, where nothing may change. The first writes <name>.musicxml and pages.json; the second,
# <name>.pdf and its pages as pictures; the third, <name>_scan.pdf (the pages as pictures, struck or not) and <name>_photo.jpg (the
# first page as a phone sees it). The last counts, for each file read, the parts and their staves, the measures of each
# part and the notes in the right measure of the right staff.
import json
import os
import random
import sys
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from sistemas_make import RHYTHMS, note  # noqa: E402

KINDS = ('blank', 'struck', 'bare', 'choir', 'rests')
CLEF = {'G': '<sign>G</sign><line>2</line>', 'F': '<sign>F</sign><line>4</line>', 'g': '<sign>G</sign><line>2</line><clef-octave-change>-1</clef-octave-change>'}
LOW = {'G': ('B', 4), 'g': ('B', 3), 'F': ('D', 3)}
LEFT = ['w', 'h h', 'q q h', 'q q q q', 'e e e e q q']


def score(rng, kind):
    """The music as MusicXML, and what each measure of each staff has: notes (1), a rest (0) or nothing (-1)."""
    key, beats = rng.randint(-4, 4), rng.choice([4, 4, 3])
    voices = {'choir': rng.choice(['GGF', 'GGgF', 'GF']), 'bare': rng.choice(['Gg', 'GgF', 'GF', 'gg'])}.get(kind) or rng.choice(['G', 'Gg', 'gg', 'GF', 'GGF'])
    staves = [*voices] + ([] if kind == 'choir' else ['R', 'L'])
    room = {2: 5, 3: 4, 4: 3}.get(len(staves), 2)  # the systems of a page
    first = 1 if rng.random() < .35 else room
    lines = [rng.randint(3, 5) for _ in range(first + room)]
    total, starts = sum(lines), {sum(lines[:i]) for i in range(len(lines))}
    has = [[1] * total for _ in staves]
    for n in range(total):
        for s in range(len(voices)):
            if rng.random() < .22:
                has[s][n] = 0
    for _ in range(rng.randint(3, 6)):  # the blank ones: never all the staves at once
        n = rng.choice([rng.randrange(total), rng.choice(sorted(starts)), rng.choice(sorted(starts - {0})) - 1])
        hit = [-2, -1] if kind != 'choir' and rng.random() < .35 else [rng.randrange(len(staves))]
        for s in hit:
            has[s][n] = -1
        if all(row[n] < 1 for row in has):
            has[0][n] = 1
    clef, change = 'G', {n for n in range(1, total) if rng.random() < .12}

    def music(s, n, words=0):
        nonlocal clef
        sign = {'R': clef, 'L': 'F'}.get(staves[s], staves[s])
        if has[s][n] < 1:
            hidden = ' print-object="no"' if has[s][n] < 0 and kind != 'rests' else ''
            out = f'<note{hidden}><rest measure="yes"/><duration>{4 * beats}</duration><voice>1</voice></note>'
        else:
            values = (rng.choice(LEFT) if staves[s] == 'L' and beats == 4 else rng.choice(RHYTHMS[beats])).split()
            out = ''.join(note(rng, LOW[sign], key, v, staves[s] in 'RL' and rng.random() < .4, words) for v in values)
        if staves[s] in 'RL':
            hand = 1 if staves[s] == 'R' else 2
            out = out.replace('<voice>1</voice>', f'<voice>{4 * hand - 3}</voice>').replace('</note>', f'<staff>{hand}</staff></note>')
        return out

    def part(number, those):
        nonlocal clef
        clef, x = 'G', []
        for n in range(total):
            x.append(f'<measure number="{n + 1}">')
            if n == 0:
                clefs = ''.join(f'<clef number="{i + 1}">{CLEF[{"R": "G", "L": "F"}.get(staves[s], staves[s])]}</clef>' for i, s in enumerate(those))
                x.append(f'<attributes><divisions>4</divisions><key><fifths>{key}</fifths></key><time><beats>{beats}</beats><beat-type>4</beat-type></time>'
                         + (f'<staves>{len(those)}</staves>' if len(those) > 1 else '') + clefs + '</attributes>')
            elif n in starts:
                x.append('<print new-page="yes"/>' if n == sum(lines[:first]) else '<print new-system="yes"/>')
            if len(those) > 1 and n in change:
                clef = 'F' if clef == 'G' else 'G'
                x.append(f'<attributes><clef number="1">{CLEF[clef]}</clef></attributes>')
            for i, s in enumerate(those):
                x.append((f'<backup><duration>{4 * beats}</duration></backup>' if i else '') + music(s, n, words if s == 0 else 0))
            x.append('<barline location="right"><bar-style>light-heavy</bar-style></barline>' if n == total - 1 else '')
            x.append('</measure>')
        return f'<part id="P{number}">' + ''.join(x) + '</part>'

    words, size = rng.choice([0, 1, 1, 2]), rng.uniform(5.4, 6.4)
    parts = [[s] for s in range(len(voices))] + ([] if kind == 'choir' else [[len(staves) - 2, len(staves) - 1]])
    body = ''.join(part(i + 1, those) for i, those in enumerate(parts))
    names = ''.join(f'<score-part id="P{i + 1}"><part-name print-object="no"></part-name></score-part>' for i in range(len(parts)))
    layout = (f'<defaults><scaling><millimeters>{size:.2f}</millimeters><tenths>40</tenths></scaling><page-layout><page-height>{297 / size * 40:.0f}</page-height>'
              f'<page-width>{210 / size * 40:.0f}</page-width><page-margins type="both"><left-margin>90</left-margin><right-margin>70</right-margin><top-margin>70</top-margin>'
              f'<bottom-margin>50</bottom-margin></page-margins></page-layout><staff-layout><staff-distance>{rng.randint(65, 90)}</staff-distance></staff-layout></defaults>')
    return ('<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0">' + layout + f'<part-list>{names}</part-list>' + body + '</score-partwise>',
            {'kind': kind, 'staves': [len(p) for p in parts], 'measures': total, 'lines': lines, 'first page': sum(lines[:first]), 'has': has})


def scores(out, count=6, seed=44):
    os.makedirs(out, exist_ok=True)
    pages = {}
    for kind in KINDS:
        for i in range(count):
            name = f'{kind}{i + 1}'
            xml, pages[name] = score(random.Random(f'{seed} {"blank" if kind == "rests" else kind} {i}'), kind)
            with open(os.path.join(out, name + '.musicxml'), 'w', encoding='utf8') as f:
                f.write(xml)
    with open(os.path.join(out, 'pages.json'), 'w', encoding='utf8') as f:
        json.dump(pages, f, indent=0)
    print(len(pages), 'scores')


def strike(sheet, rng, gone=False):
    """A thick line drawn by hand down the left of each system, where the brace is."""
    import cv2  # noqa: PLC0415
    import numpy as np  # noqa: PLC0415

    dark = sheet < 128
    rows = np.flatnonzero(dark.mean(1) > .5)  # the lines of the staves
    if not len(rows):
        return sheet
    left = int(np.median([np.flatnonzero(dark[y])[np.flatnonzero(np.diff(np.flatnonzero(dark[y]), prepend=-9) > 0)][0] for y in rows]))
    column = dark[:, max(0, left - 3):left + 6].any(1)  # the line down the left of each system
    edges = np.flatnonzero(np.diff(np.concatenate([[0], column.astype(int), [0]])))
    unit = float(np.median(np.diff(rows)[np.diff(rows) > 3][:4])) if len(rows) > 4 else 12
    for a, b in zip(edges[::2], edges[1::2]):
        if b - a < 8 * unit:
            continue
        x = left - unit * rng.uniform(.6, 1.1)
        points = [(x + rng.uniform(-.12, .12) * unit, y) for y in np.linspace(a - unit, b + unit, 6)]
        points = [(x + 2.5 * unit, a - 2.5 * unit), *points, (x + 2.5 * unit, b + 3 * unit)]
        cv2.polylines(sheet, [np.array(points, np.int32)], False, 0, max(3, int(.4 * unit)), cv2.LINE_AA)
    return sheet


def pictures(out):
    import cv2  # noqa: PLC0415
    from PIL import Image  # noqa: PLC0415
    from sistemas_make import photo  # noqa: PLC0415

    for name, about in json.load(open(os.path.join(out, 'pages.json'), encoding='utf8')).items():
        rng, sheets = random.Random(name), []
        while os.path.exists(drawn := os.path.join(out, name, f'page-{len(sheets) + 1}.png')):
            sheet = cv2.imread(drawn, cv2.IMREAD_GRAYSCALE)
            sheet = cv2.resize(sheet, None, fx=1654 / sheet.shape[1], fy=1654 / sheet.shape[1], interpolation=cv2.INTER_AREA)
            sheets.append(strike(sheet, rng) if about['kind'] == 'struck' else sheet)
        pages = [Image.fromarray(s) for s in sheets]
        pages[0].save(os.path.join(out, name + '_scan.pdf'), save_all=True, append_images=pages[1:], resolution=200)
        cv2.imwrite(os.path.join(out, name + '_photo.jpg'), photo(sheets[0], rng), [cv2.IMWRITE_JPEG_QUALITY, 88])


def check(out, results):
    from leitores_eval import read_xml  # noqa: PLC0415

    pages, total = json.load(open(os.path.join(out, 'pages.json'), encoding='utf8')), {}
    for folder in sorted(os.listdir(results)):
        name, _, form = folder.partition('_')
        path = os.path.join(results, folder, 'in0.musicxml')
        if name not in pages or not os.path.exists(path):
            continue
        about = pages[name]
        _, truth = read_xml(os.path.join(out, name + '.musicxml'))
        _, read = read_xml(path)
        parts = ET.parse(path).getroot().findall('part')
        staves = [max([int(s.text) for s in p.iter('staves')] or [1]) for p in parts]
        measures = [len(p.findall('measure')) for p in parts]
        end = about['first page'] if form == 'photo' else about['measures']
        hit = notes = 0
        for i, staff in enumerate(truth):
            there = read[i].get('line', {}) if i < len(read) else {}
            for n, want in staff.get('line', {}).items():
                if n < end:
                    notes += sum(want.values())
                    hit += sum((want & there.get(n, type(want)())).values())
        right = (staves == about['staves'], len(set(measures)) == 1 and measures[0] == end, hit / max(1, notes))
        group = total.setdefault((about['kind'], form or 'pdf'), [])
        group.append(right)
        print(f'  {folder:18s} parts {staves} of {about["staves"]}, measures {measures} of {end}, notes in place {100 * right[2]:.1f}')
    for (kind, form), rows in sorted(total.items()):
        print(f'{kind:7s} {form:6s} {len(rows):3d} read, parts right {sum(r[0] for r in rows):3d}, measures right {sum(r[1] for r in rows):3d}, notes in place {100 * sum(r[2] for r in rows) / len(rows):.1f}')


if __name__ == '__main__':
    if sys.argv[1] == 'scores':
        scores(sys.argv[2], *map(int, sys.argv[3:5]))
    elif sys.argv[1] == 'pictures':
        pictures(sys.argv[2])
    else:
        check(*sys.argv[2:4])
