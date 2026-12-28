# Item L44b: parts of ours with multi-measure rests, to prove that the part keeps all its measures (docs/LEVE-REGISTRO.md, L44b):
#   node tools/leve/conversao/pausas_draw.mjs demos <out folder>     (MuseScore's demos as MusicXML, for the kind 'demo')
#   python -I pausas_make.py scores <out folder> [<how many of each kind>] [<seed>] [<which half of the demos' parts: 0 or 1>]
#   node tools/leve/conversao/pausas_draw.mjs draw <out folder>
#   python -I pausas_make.py pictures <out folder>
#   python -I pausas_make.py check <out folder> <results folder> [--each]    (<results>/<name>_<form>/in0.musicxml)
# The kinds: 'part', one instrument, rests of 1 to 3 digits, at the beginning, in the middle and at the end of the lines; 'old',
# the same with the rests of few measures drawn in the old style (the little bars of a church rest); 'marks', with rehearsal
# marks, tempos and dynamics around the numbers; 'duo', two staves; 'piano', the two hands of one; 'single', where every rest
# is one measure long, and nothing may change; and 'demo', instruments of MuseScore's demos.
# The first writes <name>.musicxml and pages.json; the second, <name>.pdf and its pages as pictures; the third, <name>_scan.pdf
# and <name>_photo.jpg (only of what fits on one page). The last counts, for each file read, the measures of each part, the
# silences which have the right length and the notes in the right measure of the right staff.
import collections
import glob
import json
import os
import random
import sys
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from sistemas_make import RHYTHMS, note  # noqa: E402

KINDS = ('part', 'old', 'marks', 'duo', 'piano', 'single')
CLEF = {'G': '<sign>G</sign><line>2</line>', 'F': '<sign>F</sign><line>4</line>', 'C': '<sign>C</sign><line>3</line>'}
LOW = {'G': ('B', 4), 'F': ('D', 3), 'C': ('C', 4)}
NAMES = ['Flute', 'Oboe', 'Trumpet', 'Horn in F', 'Trombone', 'Tuba', 'Viola', 'Violoncello', 'Clarinet in Bb', 'Bassoon']


def silence(rng, kind):
    """How many measures a rest lasts."""
    if kind == 'single':
        return 1
    if kind == 'old':
        return rng.choice([1, 2, 2, 3, 3, 4, 4, 5, 6, 7, 8, 9, 12, 16])
    return rng.choice([1, 2, 3, 4, rng.randint(2, 9), rng.randint(5, 9), rng.randint(10, 32), rng.randint(10, 32), rng.randint(33, 99)])


def score(rng, kind):
    """The music as MusicXML, and what there is in it."""
    key, beats = rng.randint(-4, 4), rng.choice([4, 4, 3, 2])
    clefs = {'duo': rng.choice(['GG', 'GF', 'FF']), 'piano': 'GF'}.get(kind) or rng.choice('GGFFC')
    lines, bars = (5 if len(clefs) > 1 else rng.randint(7, 9)), []  # each: how many measures, whether music, begins a line, a mark
    for line in range(lines):
        many, last = rng.randint(3, 5), bars[-1][1] if bars else True
        for k in range(many):
            music = rng.random() < .55 if last else rng.random() < .93  # (two rests in a row: a mark is between them)
            mark = kind == 'marks' and rng.random() < .3 or (not music and not last)
            bars.append([1 if music else silence(rng, kind), music, k == 0 and line > 0, mark])
            last = music
    rests = [i for i, b in enumerate(bars) if not b[1]]
    if kind in ('part', 'marks') and rests and rng.random() < .5:
        bars[rng.choice(rests)][0] = rng.randint(100, 180)
    total = sum(b[0] for b in bars)
    words = iter('ABCDEFGHJKLMNOPQRSTUVWXYZ')
    marks = [('<direction placement="above"><direction-type>' + (f'<rehearsal>{next(words, "Z")}</rehearsal>' if rng.random() < .7 or kind != 'marks'
              else f'<words>{rng.choice(["Allegro", "Solo", "a tempo", "Meno mosso", "con sord."])}</words>') + '</direction-type></direction>') if b[3] else '' for b in bars]

    def part(number, those):
        x, n = [], 0
        for (count, music, first, _), mark in zip(bars, marks):
            for k in range(count):
                n += 1
                x.append(f'<measure number="{n}">' + ('<print new-system="yes"/>' if first and k == 0 else ''))
                if n == 1:
                    signs = ''.join(f'<clef number="{i + 1}">{CLEF[c]}</clef>' for i, c in enumerate(those))
                    x.append(f'<attributes><divisions>4</divisions><key><fifths>{key}</fifths></key><time><beats>{beats}</beats><beat-type>4</beat-type></time>'
                             + (f'<staves>{len(those)}</staves>' if len(those) > 1 else '') + signs + '</attributes>')
                x.append(mark if k == 0 and number == 1 else '')
                if music and kind != 'single' and rng.random() < .3:
                    x.append(f'<direction placement="below"><direction-type><dynamics><{(sign := rng.choice(["p", "f", "mf"]))}/></dynamics></direction-type></direction>')
                for i, c in enumerate(those):
                    x.append(f'<backup><duration>{4 * beats}</duration></backup>' if i else '')
                    if music:
                        out = ''.join(note(rng, LOW[c], key, v, len(those) > 1 and rng.random() < .3, 0) for v in rng.choice(RHYTHMS[beats]).split())
                    else:
                        out = f'<note><rest measure="yes"/><duration>{4 * beats}</duration><voice>1</voice></note>'
                    if len(those) > 1:
                        out = out.replace('<voice>1</voice>', f'<voice>{4 * i + 1}</voice>').replace('</note>', f'<staff>{i + 1}</staff></note>')
                    x.append(out)
                x.append('<barline location="right"><bar-style>light-heavy</bar-style></barline></measure>' if n == total else '</measure>')
        return f'<part id="P{number}">' + ''.join(x) + '</part>'

    parts = [clefs] if kind == 'piano' else [*clefs]
    names = ''.join(f'<score-part id="P{i + 1}"><part-name{"" if kind == "part" else hidden}>{rng.choice(NAMES)}</part-name></score-part>'
                    for hidden in [' print-object="no"'] for i in range(len(parts)))
    size = rng.uniform(5.6, 6.8)
    layout = (f'<defaults><scaling><millimeters>{size:.2f}</millimeters><tenths>40</tenths></scaling><page-layout><page-height>{297 / size * 40:.0f}</page-height>'
              f'<page-width>{210 / size * 40:.0f}</page-width><page-margins type="both"><left-margin>90</left-margin><right-margin>70</right-margin><top-margin>70</top-margin>'
              f'<bottom-margin>50</bottom-margin></page-margins></page-layout></defaults>')
    body = ''.join(part(i + 1, those) for i, those in enumerate(parts))
    return ('<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0">' + layout + f'<part-list>{names}</part-list>' + body + '</score-partwise>',
            {'kind': kind, 'staves': [len(p) for p in parts], 'measures': total, 'old': rng.choice([4, 9]) if kind == 'old' else 0})


def silent(measure):
    return not any(n.find('rest') is None for n in measure.iter('note'))


def demo_parts(folder):
    """(the demo, its part, the part alone as MusicXML) of each instrument of the demos with two long rests or more."""
    for file in sorted(glob.glob(os.path.join(folder, 'demos', '*.musicxml'))):
        root = ET.parse(file).getroot()
        for number, part in enumerate(root.findall('part')):
            measures = part.findall('measure')
            runs, run = [], 0
            for m in [*measures, None]:
                if m is not None and silent(m):
                    run += 1
                else:
                    runs += [run] if run > 1 else []
                    run = 0
            clefs = {c.findtext('sign') for c in part.iter('clef')}
            staves = max([int(s.text) for s in part.iter('staves')] or [1])
            if len(runs) < 2 or staves > 1 or not clefs <= {'G', 'F', 'C'}:
                continue
            alone = ET.Element('score-partwise', version='4.0')
            listed = ET.SubElement(alone, 'part-list')
            listed.append(next(p for p in root.iter('score-part') if p.get('id') == part.get('id')))
            for m in measures:
                for gone in [e for e in m if e.tag == 'print']:
                    m.remove(gone)
            alone.append(part)
            yield os.path.basename(file)[:-9], number, ET.tostring(alone, encoding='unicode'), len(measures)


def scores(out, count=4, seed=44, half=0):
    os.makedirs(out, exist_ok=True)
    pages = {}
    for kind in KINDS:
        for i in range(count):
            name = f'{kind}{i + 1}'
            xml, pages[name] = score(random.Random(f'{seed} {kind} {i}'), kind)
            with open(os.path.join(out, name + '.musicxml'), 'w', encoding='utf8') as f:
                f.write(xml)
    parts = list(demo_parts(out))
    print(len(parts), 'parts in the demos')
    random.Random(44).shuffle(parts)
    for i, (demo, number, xml, measures) in enumerate(parts[half::2]):
        if i >= 2 * count:
            break
        name = f'demo{i + 1}'
        pages[name] = {'kind': 'demo', 'staves': [1], 'measures': measures, 'old': 0, 'of': f'{demo} {number}'}
        with open(os.path.join(out, name + '.musicxml'), 'w', encoding='utf8') as f:
            f.write(xml)
    with open(os.path.join(out, 'pages.json'), 'w', encoding='utf8') as f:
        json.dump(pages, f, indent=0)
    print(len(pages), 'scores')


def pictures(out):
    import cv2  # noqa: PLC0415
    from PIL import Image  # noqa: PLC0415
    from sistemas_make import photo  # noqa: PLC0415

    for name in json.load(open(os.path.join(out, 'pages.json'), encoding='utf8')):
        rng, sheets = random.Random(name), []
        while os.path.exists(drawn := os.path.join(out, name, f'page-{len(sheets) + 1}.png')):
            sheet = cv2.imread(drawn, cv2.IMREAD_GRAYSCALE)
            sheets.append(cv2.resize(sheet, None, fx=1654 / sheet.shape[1], fy=1654 / sheet.shape[1], interpolation=cv2.INTER_AREA))
        pages = [Image.fromarray(s) for s in sheets]
        pages[0].save(os.path.join(out, name + '_scan.pdf'), save_all=True, append_images=pages[1:], resolution=200)
        if len(sheets) == 1:
            cv2.imwrite(os.path.join(out, name + '_photo.jpg'), photo(sheets[0], rng), [cv2.IMWRITE_JPEG_QUALITY, 88])


def silences(part):
    """How many measures there are without a note before each one which has any, and at the end."""
    result, run = [], 0
    for m in part.findall('measure'):
        if silent(m):
            run += 1
        else:
            result.append(run)
            run = 0
    return [*result, run]


def check(out, results, each=False):
    from leitores_eval import read_xml  # noqa: PLC0415

    pages, total = json.load(open(os.path.join(out, 'pages.json'), encoding='utf8')), collections.defaultdict(list)
    for folder in sorted(os.listdir(results)):
        name, _, form = folder.partition('_')
        path = os.path.join(results, folder, 'in0.musicxml')
        if name not in pages or not os.path.exists(os.path.join(results, folder, 'done.json')):
            continue
        about, source = pages[name], os.path.join(out, name + '.musicxml')
        if not os.path.exists(path):
            total[about['kind'], form].append((False, 0, 0))
            print(f'  {folder:14s} not read')
            continue
        (_, truth), (_, read) = read_xml(source), read_xml(path)
        parts = ET.parse(path).getroot().findall('part')
        measures = [len(p.findall('measure')) for p in parts]
        hit = notes = 0
        for i, staff in enumerate(truth):
            there = read[i].get('line', {}) if i < len(read) else {}
            for n, want in staff.get('line', {}).items():
                notes += sum(want.values())
                hit += sum((want & there.get(n, type(want)())).values())
        real, found = silences(ET.parse(source).getroot().find('part')), silences(parts[0]) if parts else []
        same = real == found
        kept = {'kind': about['kind'], 'form': form, 'measures': len(set(measures)) == 1 and measures[0] == about['measures'] and len(measures) == len(about['staves'])}
        total[about['kind'], form].append((kept['measures'], hit / max(1, notes), same))
        if each or not same or not kept['measures']:
            wrong = '' if same else f', silences {[r for r in real if r]} read {[r for r in found if r]}'
            print(f'  {folder:14s} measures {measures} of {about["measures"]}, notes in place {100 * hit / max(1, notes):.1f}{wrong}')
    every = [r for rows in total.values() for r in rows]
    for (kind, form), rows in [*sorted(total.items()), (('all', ''), every)]:
        if rows:
            print(f'{kind:7s} {form:6s} {len(rows):3d} read, measures right {sum(r[0] for r in rows):3d}, every silence right {sum(r[2] for r in rows):3d}, notes in place {100 * sum(r[1] for r in rows) / len(rows):.1f}')


if __name__ == '__main__':
    if sys.argv[1] == 'scores':
        scores(sys.argv[2], *map(int, sys.argv[3:6]))
    elif sys.argv[1] == 'pictures':
        pictures(sys.argv[2])
    else:
        check(*sys.argv[2:4], each='--each' in sys.argv)
