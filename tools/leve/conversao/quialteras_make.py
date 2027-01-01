# Item L62: pages of music to measure how the tuplets are read (docs/LEVE-REGISTRO.md, L62), first as MusicXML and then, once
# our engine has drawn them, as pictures; the MusicXML is also the answer key:
#   python -I quialteras_make.py scores <out folder> [<how many of each kind>] [<seed>]
#   node tools/leve/conversao/compassos_draw.mjs <out folder>
#   python -I quialteras_make.py pictures <out folder>
#   python -I quialteras_make.py compare <out folder> <folder of readings: <page>/in0.musicxml> [<another>]
# The kinds: 'bracket', triplets with the number and a bracket; 'number', with the number only; 'first', the number on the
# first ones only, as editions do; 'fast', triplets of 16ths; 'many', quintuplets and sextuplets, all with the number;
# 'many_first', on the first only; 'inside', with a rest, a dotted note or a quarter in them; 'inside_first'; 'voices', two
# voices on a staff; 'voices_first'; 'piano', a hand in triplets and the other straight; 'piano_first'. And the traps, with no
# tuplet: 'fingers', a 3 or a 5 over straight notes; 'by_three', 6/8, 9/8 and 12/8. The music is made up.
import collections
import json
import os
import random
import sys
from fractions import Fraction

HERE = os.path.dirname(os.path.abspath(__file__))
KINDS = ('bracket', 'number', 'first', 'fast', 'many', 'many_first', 'inside', 'inside_first', 'voices', 'voices_first', 'piano', 'piano_first', 'fingers', 'by_three')
QUARTER = 420
TYPES = {'h': ('half', 840), 'q': ('quarter', 420), 'e': ('eighth', 210), 's': ('16th', 105)}
NORMAL = {3: 2, 5: 4, 6: 4}
# A group is notes ('r' before: a rest; 'd' after: a dot), all of one tuplet if it begins with its number
STRAIGHT = ['q', 'q', 'e e', 'e e', 's s s s', 'e s s', 'ed s', 'h', 'rq', 'e re']
EVEN = ['3 e e e']
GROUPS = {'bracket': EVEN, 'number': EVEN, 'first': EVEN, 'fast': ['3 s s s|3 s s s', 'e|3 s s s', '3 s s s|e'], 'many': ['5 s s s s s', '6 s s s s s s'], 'many_first': ['5 s s s s s', '6 s s s s s s'],
          'inside': ['3 e e e', '3 re e e', '3 e re e', '3 e e re', '3 ed s e', '3 q e', '3 e q'], 'voices': EVEN, 'piano': EVEN}
LETTERS = 'CDEFGAB'


def split(cell):
    """The groups of a cell: (number of the tuplet or 0, [(type, dots, rest, length)])."""
    result = []
    for group in cell.split('|'):
        words = group.split()
        number = int(words.pop(0)) if words[0].isdigit() else 0
        notes = []
        for word in words:
            name, length = TYPES[word.strip('rd')]
            length = length * 3 // 2 if 'd' in word else length
            notes.append((name, 'd' in word, 'r' in word, length * NORMAL[number] // number if number else length))
        result.append((number, notes))
    return result


def length_of(cell):
    return sum(n[3] for _, notes in split(cell) for n in notes)


class Page:
    def __init__(self, rng, kind, key):
        self.rng, self.kind, self.key, self.seen = rng, kind, key, collections.Counter()
        self.first, self.brackets = kind.endswith('first'), kind in ('bracket', 'inside', 'many') or rng.random() < .5
        self.shown = rng.choice([1, 2, 4])  # how many of each have the number, in a '_first'

    def fill(self, cells, length, most=1.):
        """Cells which add up to the length; the half of them of the kind, or as many as said."""
        out = []
        while length:
            tuplet = self.rng.random() < most
            fit = [c for c in (cells if tuplet else STRAIGHT) if length_of(c) <= length] or ['q']
            out.append(self.rng.choice(fit))
            length -= length_of(out[-1])
        return out

    def line(self, cells, walk, voice=1, staff=0, stem='', fingers=False):
        out, (low, high) = [], walk[1:]
        for cell in cells:
            for number, notes in split(cell):
                plain = all(not rest and name in ('eighth', '16th') for name, _, rest, _ in notes)
                show = True
                if number:
                    self.seen[number, staff, voice] += 1
                    show = not self.first or self.seen[number, staff, voice] <= self.shown
                for i, (name, dots, rest, length) in enumerate(notes):
                    walk[0] = min(high, max(low, walk[0] + self.rng.choice([-2, -1, -1, 1, 1, 2])))
                    letter, octave = LETTERS[walk[0] % 7], walk[0] // 7
                    alter = 1 if letter in 'FCGDAEB'[:max(self.key, 0)] else -1 if letter in 'BEADGCF'[:max(-self.key, 0)] else 0
                    what = '<rest/>' if rest else f'<pitch><step>{letter}</step>' + (f'<alter>{alter}</alter>' if alter else '') + f'<octave>{octave}</octave></pitch>'
                    beam = ''
                    if len(notes) > 1 and not rest and name != 'quarter' and (plain or notes[0][0] == 'eighth' and not any(n[2] or n[0] == 'quarter' for n in notes)):
                        side = 'begin' if i == 0 else 'end' if i == len(notes) - 1 else 'continue'
                        beam = f'<beam number="1">{side}</beam>'
                    marks = ''
                    if number and i in (0, len(notes) - 1):
                        bracket = 'yes' if show and (self.brackets or not plain) else 'no'
                        marks = (f'<tuplet type="{"start" if i == 0 else "stop"}" bracket="{bracket}" show-number="{"actual" if show else "none"}"/>')
                    if fingers and not rest and (i == 0 and self.rng.random() < .6 or self.rng.random() < .15):
                        marks += f'<technical><fingering>{self.rng.choice([3, 3, 3, 5, 5, 1, 2, 4])}</fingering></technical>'
                    out.append(f'<note>{what}<duration>{length}</duration><voice>{voice}</voice><type>{name}</type>' + '<dot/>' * dots
                               + (f'<time-modification><actual-notes>{number}</actual-notes><normal-notes>{NORMAL[number]}</normal-notes></time-modification>' if number else '')
                               + (f'<stem>{stem}</stem>' if stem and not rest else '') + (f'<staff>{staff}</staff>' if staff else '') + beam
                               + (f'<notations>{marks}</notations>' if marks else '') + '</note>')
        return ''.join(out)


def score(rng, kind, i):
    base = kind.removesuffix('_first')
    time = ['6/8', '12/8', '9/8'][i % 3] if kind == 'by_three' else ['4/4', '3/4', '2/4', '4/4'][i % 4]
    beats, unit = map(int, time.split('/'))
    whole = beats * 4 * QUARTER // unit
    key, size = rng.randint(-3, 3), rng.uniform(5.5, 7.5)
    page, piano = Page(rng, kind, key), base == 'piano'
    walk, second, bass = [34, 29, 39], [30, 26, 32], [22, 17, 26]
    if base == 'voices':
        walk = [37, 34, 40]
    cells = {'fingers': ['e e', 'e e', 's s s s', 'q', 'e e e e'], 'by_three': ['e e e', 'e e e', 's s s s s s', 'q e']}.get(kind) or GROUPS[base if base in GROUPS else kind]
    lines, body, n = [], [], 0
    rows = rng.randint(5, 6) if piano else rng.randint(8, 10)
    for row in range(rows):
        many = max(2, min(5, rng.randint(3600, 5000) // whole))
        lines.append({'measures': many, 'free': 0})
        for k in range(many):
            n += 1
            last = row == rows - 1 and k == many - 1
            attributes = ''
            if n == 1:
                clefs = '<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>' if piano else '<clef><sign>G</sign><line>2</line></clef>'
                attributes = f'<attributes><divisions>{QUARTER}</divisions><key><fifths>{key}</fifths></key><time><beats>{beats}</beats><beat-type>{unit}</beat-type></time>{clefs}</attributes>'
            most = 1. if kind in ('fingers', 'by_three') else rng.choice([0., .5, .5, .8, 1.]) if n > 1 else .8
            back = f'<backup><duration>{whole}</duration></backup>'
            if piano:
                upper, lower = page.fill(cells, whole, most), page.fill(['e e', 'q', 'q', 'h'], whole)
                if i % 2:  # the triplets in the left hand
                    upper, lower = lower, upper
                music = page.line(upper, walk, 1, 1) + back + page.line(lower, bass, 5, 2)
            elif base == 'voices':
                upper, lower = page.fill(cells, whole, most), page.fill(['q', 'q', 'h', 'e e'], whole)
                if i % 2:
                    upper, lower = lower, upper
                music = page.line(upper, walk, 1, 0, 'up') + back + page.line(lower, second, 2, 0, 'down')
            else:
                music = page.line(page.fill(cells, whole, most), walk, fingers=kind == 'fingers')
            end = '<barline location="right"><bar-style>light-heavy</bar-style></barline>' if last else ''
            body.append(f'<measure number="{n}">' + ('<print new-system="yes"/>' if k == 0 and row else '') + attributes + music + end + '</measure>')
    layout = (f'<defaults><scaling><millimeters>{size:.2f}</millimeters><tenths>40</tenths></scaling><page-layout><page-height>{297 / size * 40:.0f}</page-height>'
              f'<page-width>{210 / size * 40:.0f}</page-width><page-margins type="both"><left-margin>90</left-margin><right-margin>70</right-margin><top-margin>90</top-margin>'
              f'<bottom-margin>50</bottom-margin></page-margins></page-layout></defaults>')
    return ('<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0">' + layout + '<part-list><score-part id="P1"><part-name print-object="no"></part-name></score-part></part-list><part id="P1">'
            + ''.join(body) + '</part></score-partwise>'), {'time': time, 'lines': lines, 'hidden': True, 'picture': 'phone' if i % 4 == 3 else 'clean'}


def scores(out, count=4, seed=62):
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


def measures(path):
    """Of each measure, its notes and rests: (staff, where it begins, pitch or 'rest', length), in quarters."""
    import xml.etree.ElementTree as ET  # noqa: PLC0415

    result, rows = [], 0
    for part in ET.parse(path).getroot().findall('part'):
        divisions = 1
        for k, measure in enumerate(part.findall('measure')):
            at, start, notes = Fraction(0), Fraction(0), []
            for el in measure:
                if el.tag == 'attributes':
                    divisions = int(el.findtext('divisions') or divisions)
                length = Fraction(int(el.findtext('duration') or 0), divisions)
                if el.tag in ('backup', 'forward'):
                    at += length if el.tag == 'forward' else -length
                if el.tag == 'note' and el.find('grace') is None:
                    if el.find('chord') is None:
                        start, at = at, at + length
                    p = el.find('pitch')
                    # a rest counts by its time only
                    if p is not None:
                        notes.append((rows + int(el.findtext('staff') or 1), start, p.findtext('step') + (p.findtext('alter') or '') + p.findtext('octave'), length))
            if k >= len(result):
                result.append([])
            result[k] += notes
        rows += 2
    return [sorted(m) for m in result]


def right(key, read):
    """How many of the key's notes are read with their pitch, place and length, and how many measures whole; the measures aligned."""
    import difflib  # noqa: PLC0415

    pitches = [[tuple(n[2] for n in m) for m in side] for side in (key, read)]
    place = {}
    for a, b, size in difflib.SequenceMatcher(None, *pitches, autojunk=False).get_matching_blocks():
        place.update({a + k: b + k for k in range(size)})
    for k in range(len(key)):  # a measure with a wrong pitch: as far from the one before it
        if k not in place:
            place[k] = place.get(k - 1, -1) + 1
    notes = whole = 0
    for k, m in enumerate(key):
        other = read[place[k]] if place[k] < len(read) else []
        notes += sum((collections.Counter(m) & collections.Counter(other)).values())
        whole += m == other
    return notes, whole


def compare(folder, *readings):
    total = {}
    for name in json.load(open(os.path.join(folder, 'pages.json'), encoding='utf8')):
        key, row = measures(os.path.join(folder, name + '.musicxml')), []
        for reading in readings:
            path = os.path.join(reading, name, 'in0.musicxml')
            row.append(right(key, measures(path)) if os.path.exists(path) else None)
        if None in row:
            continue
        size = sum(map(len, key)), len(key)
        print(f'{name:16}', f'{size[0]:4} notes {size[1]:3} measures', *(f'{n:5} {m:3}' for n, m in row), 'WORSE' if row[-1][0] < row[0][0] or row[-1][1] < row[0][1] else 'better' if row[-1] > row[0] else '')
        own = total.setdefault(name.rstrip('0123456789'), [[0, 0] for _ in range(len(row) + 1)])
        for sums, values in zip(own, [size, *row]):
            sums[0], sums[1] = sums[0] + values[0], sums[1] + values[1]
    for kind, (size, *rows) in total.items():
        print(f'{kind:14}', f'{size[0]:5} notes {size[1]:4} measures', *(f'{100 * n / size[0]:6.1f}% {m:4}' for n, m in rows))


if __name__ == '__main__':
    if sys.argv[1] == 'scores':
        scores(sys.argv[2], *map(int, sys.argv[3:5]))
    elif sys.argv[1] == 'pictures':
        sys.path.insert(0, HERE)
        from compassos_make import pictures

        pictures(sys.argv[2])
    else:
        compare(*sys.argv[2:])
