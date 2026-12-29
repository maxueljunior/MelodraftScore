# Item L50: scores of several movements, as a concerto's, to prove what tells their tempos, names, slurs and the rest
# (docs/LEVE-REGISTRO.md, L50): a title with a subtitle and the composer as "Surname, Name", parts with names as "Oboe Solo",
# movements with their tempo over them, three or four quarters a measure, whole rests, slurs on pairs, triplets and groups,
# ties over the bar line, "sempre p", "Solo" and "Tutti" over an inner staff, and measure numbers of three digits by the clef.
#   python -I concerto_make.py scores <out folder> <seed>
#   node tools/leve/conversao/textos_draw.mjs <out folder>
#   python -I concerto_make.py photos <out folder>             (<name>_photo.pdf and <name>_scan.pdf)
#   python -I concerto_make.py compare <score.musicxml> <what came out.musicxml>
# The first writes <score>.musicxml (the music is made up) and pages.json. The last says, of each thing, how many there are,
# how many came out right (in their part, measure and place) and how many came out that are not in the score.
import collections
import json
import os
import random
import sys
import xml.etree.ElementTree as ET
from fractions import Fraction

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import escondidas_make  # noqa: E402
from sistemas_make import CLEFS, SHARPS  # noqa: E402

QUARTER = 12  # divisions
TYPES = {48: ('whole', 0), 36: ('half', 1), 24: ('half', 0), 18: ('quarter', 1), 12: ('quarter', 0), 9: ('eighth', 1), 6: ('eighth', 0), 4: ('eighth', 0), 3: ('16th', 0)}
# The notes of a beat, and the ways it may be slurred (from which note to which)
BEATS = {
    'q': ([12], [[]]),
    'ee': ([6, 6], [[], [(0, 1)]]),
    'ssss': ([3, 3, 3, 3], [[], [(0, 1)], [(0, 1), (2, 3)], [(0, 3)], [(1, 3)], [(0, 2)]]),
    'ttt': ([4, 4, 4], [[], [(0, 1)], [(0, 2)], [(1, 2)]]),
    'ds': ([9, 3], [[], [(0, 1)]]),
    'sse': ([3, 3, 6], [[], [(0, 1)], [(0, 2)]]),
    'ess': ([6, 3, 3], [[], [(1, 2)], [(0, 2)]]),
}
# Title, subtitle, composer as printed; the parts (name, short name, clef); the first measure's number; what is special
KINDS = {
    'violin': ('Concerto in Sol', 'da L\'Aurora, Op.7', 'Marini, Carlo', [('Violin Solo', 'Vln.Solo', 'G'), ('Violins 1', 'Vlns.1', 'G'), ('Violins 2', 'Vlns.2', 'G'), ('Violas', 'Vlas.', 'C'), ('Violoncello and Organo', 'Basso', 'F')], 104),
    'oboe': ('Concerto per Oboe', 'Libro secondo, No. 5', 'Fabbri, Luca', [('Oboe Solo', 'Ob. Solo', 'G'), ('Violini I', 'Vl. I', 'G'), ('Violini II', 'Vl. II', 'G'), ('Basso continuo', 'B.c.', 'F')], 1),
    'flute': ('Sonata Pastorale', 'From The Green Valley', 'Anna Ferraz', [('Solo Flute', 'Solo Fl.', 'G'), ('Violin', 'Vln.', 'G'), ('Cello', 'Vc.', 'F')], 231),
    'violinist': ('Six Little Duets', 'Op. 12, No. 3', 'Lindner, Karl August', [('Violin 1', 'Vln. 1', 'G'), ('Violin 2', 'Vln. 2', 'G')], 118),
    'cello': ('Suite for Cello', 'Second book', 'Moreau, Jean', [('Cello Solo', 'Vc. Solo', 'F'), ('Violas', 'Vlas.', 'C'), ('Bassi', 'Bassi', 'F')], 57),
    'clarinet': ('Two Winter Songs', 'for clarinet and strings', 'Peter Holm', [('Clarinet in C', 'Cl.', 'G'), ('Violin Solo', 'Vln. Solo', 'G'), ('Viola', 'Vla.', 'C'), ('Violone', 'Basso', 'F')], 1),
}
# The ones the rules were not made with (a seed that begins with "proof")
PROOF = {
    'viola': ('Concerto da Camera', 'da Il Giardino, Op.2 No.4', 'Bellandi, Pietro', [('Viola Solo', 'Vla.Solo', 'C'), ('Violini 1', 'Vl.1', 'G'), ('Violini 2', 'Vl.2', 'G'), ('Cello and Contrabass', 'Bassi', 'F')], 126),
    'sisters': ('The Lighthouse Sisters', 'Suite in three movements', 'Harding, Emma', [('Flute 1', 'Fl. 1', 'G'), ('Flute 2', 'Fl. 2', 'G'), ('Bassoon', 'Bsn.', 'F')], 1),
    'trumpet': ('Trumpet Overture', 'From the Harbour Book', 'William Ashby', [('Solo Trumpet', 'Solo Tpt.', 'G'), ('Violins I', 'Vlns. I', 'G'), ('Violins II', 'Vlns. II', 'G'), ('Violas', 'Vlas.', 'C'), ('Violoncello e Basso', 'Basso', 'F')], 148),
    'lone': ('Three Evening Pieces', 'Opus 31', 'Sato, Mika', [('Violin', 'Vln.', 'G')], 93),
    'duo': ('Duo de Verano', 'para dos amigos', 'Ortega, Luis Miguel', [('Violin Solo', 'Vln.Solo', 'G'), ('Cello Solo', 'Vc.Solo', 'F')], 212),
    'quartet': ('Quartet of the Rivers', 'No. 8 in three parts', 'Keller, Anna', [('Violin I', 'Vln. I', 'G'), ('Violin II', 'Vln. II', 'G'), ('Viola', 'Vla.', 'C'), ('Violoncello', 'Vc.', 'F')], 105),
}
TEMPOS = [('Allegro', 144), ('Grave', 35), ('Andante con moto', 92), ('Largo', 50), ('Presto', 187), ('Adagio', 71), ('Vivace', 172), ('Allegro assai', 144), ('Larghetto', 63), ('Moderato', 114)]
LOUD = ['f', 'p', 'mf', 'pp']


def pitch_of(place, key):
    letter, octave = 'CDEFGAB'[place % 7], place // 7
    alter = 1 if key > 0 and letter in SHARPS[:key] else -1 if key < 0 and letter in SHARPS[::-1][:-key] else 0
    return letter, alter, octave


def written(place, key, length, triplet, marks):
    """A note (place None: a rest). marks: slurs, ties and beams."""
    kind, dots = TYPES[length]
    if place is None:
        body = '<rest/>'
    else:
        letter, alter, octave = pitch_of(place, key)
        body = f'<pitch><step>{letter}</step>' + (f'<alter>{alter}</alter>' if alter else '') + f'<octave>{octave}</octave></pitch>'
    notations = ''.join(f'<tied type="{t}"/>' for t in marks.get('ties', ())) + ''.join(f'<slur number="1" type="{t}"/>' for t in marks.get('slurs', ())) + marks.get('tuplet', '')
    return (f'<note>{body}<duration>{length}</duration>' + ''.join(f'<tie type="{t}"/>' for t in marks.get('ties', ())) + f'<voice>1</voice><type>{kind}</type>' + '<dot/>' * dots
            + ('<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>' if triplet else '')
            + (f'<notations>{notations}</notations>' if notations else '') + '</note>')


def music(rng, beats, middle, key, busy, tied):
    """The notes of a measure, as [(place, length, triplet, marks)]. tied: the place of a note held from the measure before."""
    out, place = [], tied if tied is not None else middle + rng.randint(-2, 4)
    if not busy and rng.random() < .6:
        shapes = rng.choice([['whole'], ['half', *['q'] * (beats - 2)], [*['q'] * (beats - 2), 'half'], ['q'] * beats])
    else:
        one = rng.choice(list(BEATS))
        shapes = [one if rng.random() < .65 else rng.choice(list(BEATS)) for _ in range(beats)]
    slurring = {name: rng.choice(ways) if rng.random() < (.8 if busy else .3) else [] for name, (_, ways) in BEATS.items()}
    for shape in shapes:
        if shape in ('whole', 'half'):
            lengths, slurs = [beats * QUARTER if shape == 'whole' else 24], []
        else:
            lengths, slurs = BEATS[shape][0], slurring[shape]
        if shape == 'q' and out and rng.random() < .15:
            out.append([None, 12, False, {}])
            continue
        for i, length in enumerate(lengths):
            if out or i:
                step = rng.choice([-3, -2, -1, -1, 1, 1, 2, 3])
                place += step if middle - 6 <= place + step <= middle + 7 else -step  # (never the same note: a slur would be a tie)
            marks = {'slurs': [*(['stop'] if any(b == i for _, b in slurs) else []), *(['start'] if any(a == i for a, _ in slurs) else [])]}
            if shape == 'ttt' and i in (0, 2):
                marks['tuplet'] = f'<tuplet type="{"stop" if i else "start"}"/>'
            out.append([place, length, shape == 'ttt', marks])
    if tied is not None:
        out[0][3]['ties'] = ['stop']
    return out


def text_of(direction, placement, staff_text):
    return f'<direction placement="{placement}"><direction-type>{direction}</direction-type>{staff_text}</direction>'


def score(rng, title, subtitle, composer, parts, first):
    """The score as MusicXML, and what the drawing needs to know."""
    size, systems, across, moves = rng.uniform(5.4, 6.2), 12 if len(parts) > 3 else 14, [], []
    tempos = [*rng.sample(TEMPOS, 3)]
    begins = [0, systems // 3 + rng.randint(0, 1), 2 * systems // 3 + rng.randint(0, 1)]  # (the systems the movements begin with)
    meters, keys = [rng.choice([4, 4, 3, 2]), 3, rng.choice([3, 4])], [rng.randint(-2, 2) for _ in range(3)]
    for i in range(systems):
        moves.append(sum(i >= b for b in begins) - 1)
        across.append(rng.randint(3, 4))
    shown = [sorted(rng.sample(range(len(parts)), rng.randint(max(1, len(parts) - 2), len(parts)))) if i and i not in begins and rng.random() < .5 else list(range(len(parts))) for i in range(systems)]
    listed, bodies = [], []
    for p, (name, short, clef) in enumerate(parts):
        sign, line, middle = CLEFS[clef]
        low = {67: 34, 60: 28, 50: 22}[middle]
        x, n, tied, loud = [], 0, None, ''
        for i, count in enumerate(across):
            move, opening = moves[i], i in begins
            beats, key = meters[move], keys[move]
            for k in range(count):
                n += 1
                x.append(f'<measure number="{n}">' + ('<print new-system="yes"/>' if n > 1 and k == 0 else ''))
                if opening and k == 0:
                    x.append('<attributes>' + ('<divisions>12</divisions>' if n == 1 else '') + f'<key><fifths>{key}</fifths></key><time><beats>{beats}</beats><beat-type>4</beat-type></time>'
                             + (f'<clef><sign>{sign}</sign><line>{line}</line></clef>' if n == 1 else '') + '</attributes>')
                    if p == 0:
                        x.append(f'<direction placement="above"><direction-type><words font-weight="bold" font-size="12">{tempos[move][0]}</words></direction-type><sound tempo="{tempos[move][1]}"/></direction>')
                plays = p in shown[i] and (rng.random() > (.25 if move == 1 else .1) or tied is not None or (k == 0 and i > 0 and not opening))
                if not plays:
                    x.append(f'<note><rest measure="yes"/><duration>{beats * QUARTER}</duration><voice>1</voice></note></measure>')
                    continue
                busy = rng.random() < (.75 if p == 0 else .3)
                notes = music(rng, beats, low, key, busy, tied)
                last = k == count - 1
                tied = None
                goes_on = not last and rng.random() < .15 or last and i + 1 < systems and p in shown[i + 1] and i + 1 not in begins and rng.random() < .25
                if goes_on and notes[-1][0] is not None:
                    notes[-1][3].setdefault('ties', []).append('start')
                    tied = notes[-1][0]
                texts = []
                if move == 1 and opening and k == 0 and rng.random() < .8:
                    texts.append(text_of('<words font-style="italic">sempre p</words>', 'below', ''))
                    loud = 'p'
                elif rng.random() < .3:
                    new = rng.choice([one for one in LOUD if one != loud])
                    texts.append(text_of(f'<dynamics><{new}/></dynamics>', 'below', ''))
                    loud = new
                if not (opening and k == 0) and rng.random() < (.14 if p < 2 else .05):
                    texts.append(text_of(f'<words>{rng.choice(["Solo", "Tutti", "dolce", "cantabile"])}</words>', 'above', ''))
                x += texts
                x += [written(place, key, length, triplet, marks) for place, length, triplet, marks in notes]
                if n == sum(across) or (last and i + 1 in begins):
                    x.append(f'<barline location="right"><bar-style>{"light-heavy" if n == sum(across) else "light-light"}</bar-style></barline>')
                x.append('</measure>')
                continue
        body = ''.join(x)
        bodies.append(f'<part id="P{p + 1}">{body}</part>')
        listed.append(f'<score-part id="P{p + 1}"><part-name>{name}</part-name><part-abbreviation>{short}</part-abbreviation></score-part>')
    layout = (f'<defaults><scaling><millimeters>{size:.2f}</millimeters><tenths>40</tenths></scaling><page-layout><page-height>{297 / size * 40:.0f}</page-height>'
              f'<page-width>{210 / size * 40:.0f}</page-width><page-margins type="both"><left-margin>70</left-margin><right-margin>60</right-margin><top-margin>70</top-margin>'
              '<bottom-margin>60</bottom-margin></page-margins></page-layout></defaults>')
    head = f'<work><work-number>{subtitle}</work-number><work-title>{title}</work-title></work><identification><creator type="composer">{composer}</creator></identification>'
    return ('<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0">' + head + layout + f'<part-list>{"".join(listed)}</part-list>' + ''.join(bodies) + '</score-partwise>',
            {'measures': across, 'shown': shown, 'first': first, 'style': {'hideEmptyStaves': 1, 'dontHideStavesInFirstSystem': 1},
             # (as other programs do: the number at the edge of the line, right over the staff, and so by the clef)
             'points': {'measureNumberPosAbove': [0, -1]} if first > 1 else {}})


def scores(out, seed):
    os.makedirs(out, exist_ok=True)
    pages = {}
    for name, kind in (PROOF if seed.startswith('proof') else KINDS).items():
        xml, pages[name] = score(random.Random(f'{seed} {name}'), *kind)
        with open(os.path.join(out, name + '.musicxml'), 'w', encoding='utf8') as f:
            f.write(xml)
    with open(os.path.join(out, 'pages.json'), 'w', encoding='utf8') as f:
        json.dump(pages, f, indent=0)


def _texts(measure, voice):
    """The directions of a part, and where: as (what, the time in quarters)."""
    at, divisions = Fraction(0), voice['divisions']
    for one in measure:
        if one.tag == 'attributes' and one.find('divisions') is not None:
            divisions = voice['divisions'] = int(one.findtext('divisions'))
        elif one.tag in ('forward', 'backup'):
            at += Fraction(int(one.findtext('duration')), divisions) * (1 if one.tag == 'forward' else -1)
        elif one.tag == 'direction':
            words = ' '.join((w.text or '').strip() for w in one.iter('words')).strip()
            loud = [d.tag for d in one.findall('direction-type/dynamics/*') if d.tag != 'other-dynamics'] 
            for mark in one.iter('other-dynamics'):  # ("sempre p", as one mark)
                *before, last = (mark.text or '').split() or ['']
                words, loud = ' '.join([words, *before]).strip(), [*loud, last]
            sound = one.find('sound')
            yield at, words, loud, float(sound.get('tempo')) if sound is not None and sound.get('tempo') else None
        elif one.tag == 'note':
            yield at, one, None, None
            if one.find('chord') is None and one.find('grace') is None:
                at += Fraction(int(one.findtext('duration')), divisions)


def heard(path):
    """All there is to compare, each as a Counter, and in words the title, the composer and the names."""
    root = ET.parse(path).getroot()
    kinds = {kind: collections.Counter() for kind in ('notes', 'rests', 'whole rests', 'slurs', 'ties', 'tempos', 'texts', 'dynamics', 'numbers')}
    for p, part in enumerate(root.findall('part')):
        voice, slurs, tied = {'divisions': 1}, {}, {}
        for n, measure in enumerate(part.findall('measure')):
            for at, one, loud, tempo in _texts(measure, voice):
                if loud is None:
                    if one.find('rest') is not None:
                        whole = one.find('rest').get('measure') == 'yes'
                        kinds['whole rests' if whole else 'rests'][(p, n) if whole else (p, n, at, one.findtext('duration') and Fraction(int(one.findtext('duration')), voice['divisions']))] += 1
                        continue
                    if one.find('grace') is not None or one.find('pitch') is None:
                        continue
                    pitch = tuple(one.findtext(f'pitch/{tag}') or '0' for tag in ('step', 'alter', 'octave'))
                    kinds['notes'][p, n, at, pitch, Fraction(int(one.findtext('duration')), voice['divisions'])] += 1
                    ties = {tie.get('type') for tie in one.findall('tie')}
                    if 'stop' in ties and pitch in tied:
                        kinds['ties'][(p, *tied.pop(pitch), n, at)] += 1
                    if 'start' in ties:
                        tied[pitch] = (n, at)
                    for slur in sorted(one.iter('slur'), key=lambda s: s.get('type') == 'start'):
                        number = slur.get('number', '1')
                        if slur.get('type') == 'start':
                            slurs.setdefault(number, (n, at))
                        elif number in slurs:
                            kinds['slurs'][(p, *slurs.pop(number), n, at)] += 1
                    continue
                for mark in loud:
                    kinds['dynamics'][p, n, at, mark] += 1
                words, number = one, one.isdigit()
                if words.endswith(' p') and words.startswith('sempre'):  # (the words, and how loud: one text or two)
                    words = 'sempre'
                    kinds['dynamics'][p, n, at, 'p'] += 1
                if tempo:
                    kinds['tempos'][n, tempo] += 1
                elif words:
                    kinds['numbers' if number else 'texts'][p, n, at, words] += 1
    said = {'title': root.findtext('work/work-title') or '', 'subtitle': root.findtext('work/work-number') or '', 'composer': root.findtext("identification/creator[@type='composer']") or '',
            'names': [(' '.join((s.findtext('part-name') or '').split()), (s.findtext('part-abbreviation') or '').replace(' ', '')) for s in root.findall('part-list/score-part')]}
    return kinds, said


def compare(first, second):
    """Of each thing: [how many there are, how many are right, how many are not in the score]."""
    (a, told), (b, own) = heard(first), heard(second)
    result = {kind: [sum(a[kind].values()), sum((a[kind] & b[kind]).values()), sum((b[kind] - a[kind]).values())] for kind in a}
    for kind in ('title', 'subtitle', 'composer'):
        result[kind] = [1, int(told[kind] == own[kind]), int(bool(own[kind]) and told[kind] != own[kind])]
    pairs = list(zip(told['names'], own['names'], strict=False))
    result['names'] = [len(told['names']), sum(x[0] == y[0] for x, y in pairs), sum(x[0] != y[0] and y[0] not in ('', 'Voice', 'Piano') for x, y in pairs)]
    result['short names'] = [len(told['names']), sum(x[1] == y[1] for x, y in pairs), sum(bool(y[1]) and x[1] != y[1] for x, y in pairs)]
    return result


if __name__ == '__main__':
    if sys.argv[1] == 'scores':
        scores(sys.argv[2], sys.argv[3])
    elif sys.argv[1] == 'photos':
        with open(os.path.join(sys.argv[2], 'pages.json'), encoding='utf8') as f:
            escondidas_make.PHOTOS = list(json.load(f))
        escondidas_make.photos(sys.argv[2])
    else:
        print(json.dumps(compare(*sys.argv[2:4])))
