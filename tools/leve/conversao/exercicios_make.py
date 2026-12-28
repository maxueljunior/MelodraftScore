# Item L42c: pages of a book of exercises of ours, to prove that each exercise keeps its number and its time signature the
# sign it is printed with (docs/LEVE-REGISTRO.md, L42c):
#   python -I exercicios_make.py scores <out folder> [<how many of each kind>] [<seed>]
#   node tools/leve/conversao/exercicios_draw.mjs <out folder>
#   python -I exercicios_make.py pictures <out folder>
#   python -I exercicios_make.py check <out folder> <results folder> [--each]    (<results>/<name>_<form>/in0.musicxml)
# The kinds: 'short', several exercises in a line, with repeats; 'line', one in each line; 'long', of two or three lines, with
# the numbers of the measures printed; 'full', with fingerings, triplets, endings, 8va lines and tempos around the numbers;
# 'left', the numbers before the staff; 'piano', two staffs; and 'none', the numbers of other things and not one of an
# exercise: every measure numbered, fingerings, or the lines' measure numbers. The music is made up.
# The first writes <name>.musicxml and pages.json; the second, <name>.pdf and its pages as pictures; the third, <name>_scan.pdf
# and <name>_photo.jpg. The last counts, for each file read, the numbers and the time signatures there are in the right measure.
import collections
import json
import os
import random
import sys
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from compassos_make import CELLS, BY_THREE, OCTAVE, QUARTER, bar, fill, line_of  # noqa: E402

KINDS = ('short', 'line', 'long', 'full', 'left', 'piano', 'none')
TIMES = [('4/4', 'common'), ('4/4', 'common'), ('4/4', ''), ('2/2', 'cut'), ('2/2', ''), ('3/4', ''), ('2/4', ''), ('6/8', '')]
FONTS = ['Edwin', 'Edwin', 'FreeSerif', 'FreeSans']


def number_words(text, style):
    return f'<direction placement="above"><direction-type><words {style}>{text}</words></direction-type></direction>'


def score(rng, kind, i):
    """The page as MusicXML, and what there is in it: its lines (as in compassos_draw.mjs), numbers and time signatures."""
    piano, none = kind == 'piano', kind == 'none' and ('every', 'fingers', 'lines')[i % 3]
    count = 4 if piano else rng.randint(8, 10)
    size = rng.uniform(5.6, 6.6) if not piano else rng.uniform(5.2, 6)
    key = 0 if kind == 'left' or rng.random() < .5 else rng.randint(-3, 3)
    dot = rng.choice(['', '', '.', ')'][:3 if rng.random() < .8 else 4])
    font = (f'font-family="{rng.choice(FONTS)}" font-size="{rng.choice([11, 12, 13, 14, 16, 18])}"' + (' font-weight="bold"' if rng.random() < .7 else '')
            + (' font-style="italic"' if rng.random() < .3 else ''))
    exercise = rng.choice([1, 1, 1, rng.randint(2, 40), rng.randint(95, 180)]) - 1
    marked = rng.choice(['repeat', 'double', 'final'])  # how an exercise ends
    if kind == 'left' and marked == 'repeat':
        marked = 'double'  # (after a repeat the engine writes the time again, (C), and the number would be on the clef)
    fingers = kind == 'full' or none == 'fingers'
    walk, bass = [rng.randint(33, 35), 28, 40], [22, 16, 26]
    time, lines, n, body, numbers, times = None, [], 0, [], [], []
    left = 0  # the lines the exercise goes on for
    for row in range(count):
        new_time = None
        starts = not left
        if starts:
            left = rng.randint(2, 3) if kind == 'long' else 1
            if time is None or rng.random() < (.45 if not none else 0):
                new_time = rng.choice(TIMES) if time is None or rng.random() < .8 else time
        left -= 1
        time = new_time or time
        beats, unit = map(int, time[0].split('/'))
        whole = beats * 4 * QUARTER // unit
        many = rng.randint(3, 4) if kind in ('short', 'none') and whole <= 36 else rng.randint(2, 4) if not piano else rng.randint(3, 4)
        lines.append({'measures': many, 'free': rng.uniform(.1, .5) if kind in ('short', 'left') and many < 4 and rng.random() < .5 else 0})
        begun, ending, high = starts, 0, 0
        for k in range(many):
            n += 1
            last = row == count - 1 and k == many - 1
            ends = (k == many - 1 and (not left or last)) or (kind == 'short' and rng.random() < .55)
            x = f'<measure number="{n}">' + ('<print new-system="yes"/>' if k == 0 and row else '')
            if n == 1 or (k == 0 and new_time):
                clefs = ('<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>' if piano
                         else '<clef><sign>G</sign><line>2</line></clef>') if n == 1 else ''
                x += ('<attributes>' + (f'<divisions>{QUARTER}</divisions><key><fifths>{key}</fifths></key>' if n == 1 else '') + '<time' + (f' symbol="{time[1]}"' if time[1] else '')
                      + f'><beats>{beats}</beats><beat-type>{unit}</beat-type></time>{clefs}</attributes>')
                times.append([n, time[0], time[1]])
            if begun and k and marked == 'repeat':
                x += bar('left', 'heavy-light', 'forward')
            if kind == 'full' and k == many - 2 and many > 2 and rng.random() < .4:
                ending = 1
            if ending:
                x += f'<barline location="left"><ending number="{ending}" type="start"/></barline>'
            if begun and not none:
                exercise += 1
                numbers.append([n, f'{exercise}{dot}'])
                x += number_words(numbers[-1][1], font)
                if kind == 'full' and rng.random() < .3:
                    x += number_words(rng.choice(['Allegro', 'legato', 'Andante', 'staccato']), 'font-size="11"')
            begun = ends
            cells = BY_THREE if unit == 8 else CELLS
            groups = fill(rng, cells[rng.choice(['e', 'es', 'q', 'mixed'] + (['triplets'] if kind == 'full' else []))], whole)
            music = ''
            for group in groups:
                if kind == 'full' and not high and rng.random() < .06:
                    high = 1 + rng.randint(2, 5)
                    music += OCTAVE.format('down')
                lift = 7 if high else 0
                music += line_of(rng, [group], key, [walk[0] + lift, walk[1] + lift, walk[2] + lift] if lift else walk, False, True, 1, 1 if piano else 0, .2 if piano else 0.)
                if high:
                    high -= 1
                    if high == 0:
                        music += OCTAVE.format('stop')
            if high:
                music, high = music + OCTAVE.format('stop'), 0
            if fingers:
                pieces = music.split('</note>')
                for p, piece in enumerate(pieces[:-1]):
                    if '<rest' not in piece and '<chord/>' not in piece and rng.random() < .6:
                        finger = f'<technical><fingering placement="above">{rng.randint(1, 5)}</fingering></technical>'
                        pieces[p] = piece.replace('</notations>', finger + '</notations>') if '</notations>' in piece else piece + f'<notations>{finger}</notations>'
                music = '</note>'.join(pieces)
            if piano:
                low = fill(rng, cells['q'] + (['h'] if unit != 8 else ['qd']), whole)
                music += f'<backup><duration>{whole}</duration></backup>' + line_of(rng, low, key, bass, False, True, 5, 2, .25)
            x += music
            if ending:
                stop = f'<ending number="{ending}" type="{"stop" if ending == 1 else "discontinue"}"/>'
                x += '<barline location="right">' + ('<bar-style>light-heavy</bar-style>' if ending == 1 or last else '<bar-style>light-light</bar-style>') + stop + ('<repeat direction="backward"/>' if ending == 1 else '') + '</barline>'
                ending = 2 if ending == 1 else 0
            elif last or ends:
                x += bar('right', 'light-heavy', 'backward') if marked == 'repeat' and kind != 'full' else bar('right', 'light-heavy' if last or marked == 'final' else 'light-light')
            body.append(x + '</measure>')
    room = 210 if kind == 'left' else 90
    layout = (f'<defaults><scaling><millimeters>{size:.2f}</millimeters><tenths>40</tenths></scaling><page-layout><page-height>{297 / size * 40:.0f}</page-height>'
              f'<page-width>{210 / size * 40:.0f}</page-width><page-margins type="both"><left-margin>{room}</left-margin><right-margin>70</right-margin><top-margin>90</top-margin>'
              f'<bottom-margin>50</bottom-margin></page-margins></page-layout></defaults>')
    xml = ('<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0">' + layout + '<part-list><score-part id="P1"><part-name print-object="no"></part-name></score-part></part-list><part id="P1">'
           + ''.join(body) + '</part></score-partwise>')
    # (from the first note, in staff spaces)
    timed, big = {t[0] for t in times}, int(font.split('font-size="')[1].split('"')[0]) / 10
    over = -rng.choice([1, 1.5] if kind == 'short' else [3, 5, 6]) if rng.random() < .3 else 0
    place = {text: [-(8 + 1.3 * big * len(text) + 3.5 * (m in timed)), 5.5] if kind == 'left' else [over, 0] for m, text in numbers}
    bars = {'every': 'every', 'lines': 'lines'}.get(none) or ('lines' if kind == 'long' or rng.random() < .3 else 'no')
    return xml, {'kind': kind, 'lines': lines, 'numbers': numbers, 'times': times, 'measures': n, 'place': place, 'bars': bars}


def scores(out, count=4, seed=42):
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
    print(len(pages), 'scores')


def there(path):
    """The numbers (measure, text) and the time signatures (measure, time, sign) of a MusicXML file, and what else a number can be read as."""
    numbers, times, others = [], [], collections.Counter()
    part = ET.parse(path).getroot().find('part')
    for n, measure in enumerate(part.findall('measure'), 1):
        for words in measure.iter('words'):
            if (words.text or '').strip().rstrip('.)').isdigit():
                numbers.append((n, words.text.strip()))
        for time in measure.iter('time'):
            times.append((n, f'{time.findtext("beats")}/{time.findtext("beat-type")}', time.get('symbol') or ''))
        others['8va'] += sum(s.get('type') in ('up', 'down') for s in measure.iter('octave-shift'))
        others['ending'] += sum(e.get('type') == 'start' for e in measure.iter('ending'))
        others['fingering'] += len(list(measure.iter('fingering')))
    return numbers, times, others, len(part.findall('measure'))


def check(out, results, each=False):
    from leitores_eval import read_xml  # noqa: PLC0415

    pages, total = json.load(open(os.path.join(out, 'pages.json'), encoding='utf8')), collections.defaultdict(collections.Counter)
    for folder in sorted(os.listdir(results)):
        name, _, form = folder.partition('_')
        path, source = os.path.join(results, folder, 'in0.musicxml'), os.path.join(out, name + '.musicxml')
        if name not in pages or not os.path.exists(path):
            continue
        about = pages[name]
        want, wanted = [tuple(p) for p in about['numbers']], {t[0]: tuple(t[1:]) for t in about['times']}
        _, _, real, _ = there(source)
        numbers, times, others, measures = there(path)
        plain = lambda those: collections.Counter((n, t.rstrip('.)')) for n, t in those)  # noqa: E731
        good = sum((plain(want) & plain(numbers)).values())
        # (a time read in its place: with the sign it has)
        placed = [(wanted[n][1], sign) for n, time, sign in times if n in wanted and wanted[n][0] == time]
        signs = sum(a == b for a, b in placed)
        (_, truth), (_, read) = read_xml(source), read_xml(path)
        hit = notes = 0
        for i, staff in enumerate(truth):
            line = read[i].get('line', {}) if i < len(read) else {}
            for n, these in staff.get('line', {}).items():
                notes += sum(these.values())
                hit += sum((these & line.get(n, type(these)())).values())
        row = {'files': 1, 'numbers': len(want), 'right': good, 'false': len(numbers) - good, 'as printed': sum((collections.Counter(want) & collections.Counter(numbers)).values()),
               'C': sum(bool(a) for a, _ in placed), 'C right': sum(a == b for a, b in placed if a), 'digits': sum(not a for a, _ in placed), 'digits right': sum(a == b for a, b in placed if not a),
               '8va false': max(0, others['8va'] - real['8va']), 'endings false': max(0, others['ending'] - real['ending']), 'measures right': measures == about['measures'],
               'whole': len(want) == good == len(numbers) and signs == len(placed), 'notes': 100 * hit / max(1, notes)}
        for of in ((about['kind'], form), ('all', form), ('all', '')):
            total[of].update(row)
        if each or not row['whole'] or row['8va false'] or row['endings false']:
            print(f'  {folder:16s} measures {measures} of {about["measures"]}, notes {row["notes"]:.1f}; lost {sorted((plain(want) - plain(numbers)).elements())} false {sorted((plain(numbers) - plain(want)).elements())}'
                  f' signs {signs}/{len(placed)} {[(a, b) for a, b in placed if a != b]} 8va +{row["8va false"]} endings +{row["endings false"]}')
    for (kind, form), t in sorted(total.items(), key=lambda one: (one[0][0] == 'all', one[0])):
        print(f'{kind:6s} {form:6s} {t["files"]:3d} files, whole {t["whole"]:3d} | numbers {t["right"]}/{t["numbers"]} (as printed {t["as printed"]}), false {t["false"]} | C {t["C right"]}/{t["C"]}, '
              f'digits {t["digits right"]}/{t["digits"]} | false 8va {t["8va false"]}, endings {t["endings false"]} | measures {t["measures right"]} | notes {t["notes"] / t["files"]:.1f}')


if __name__ == '__main__':
    if sys.argv[1] == 'scores':
        scores(sys.argv[2], *map(int, sys.argv[3:5]))
    elif sys.argv[1] == 'pictures':
        from pausas_make import pictures

        pictures(sys.argv[2])
    else:
        check(*sys.argv[2:4], each='--each' in sys.argv)
