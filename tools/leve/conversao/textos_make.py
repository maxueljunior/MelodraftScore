# Item L35b: pages of ours with texts over and under the staffs and with fingerings, to prove that both are in the score that is
# read (docs/LEVE-REGISTRO.md, L35b):
#   python -I textos_make.py scores <out folder> [<how many of each kind>] [<seed>]
#   node tools/leve/conversao/textos_draw.mjs <out folder>
#   python -I textos_make.py pictures <out folder>
#   python -I textos_make.py check <out folder> <results folder> [--each]    (<results>/<name>_<form>/in0.musicxml)
# The kinds: 'part', a part of an orchestra (texts over and under it); 'piano', texts over, between and under its staffs, and
# fingerings; 'voice', with lyrics, whose words are no texts of the staff; 'guitar', fingerings to the left of the heads, also
# in the staff, and chords; 'fingers', a line with fingerings over or under it, and triplets; and 'none', a page with chord
# symbols, lyrics, triplets and measure numbers, and without a text or a fingering. The music is made up.
# The first writes <name>.musicxml and pages.json; the second, <name>.pdf and its pages as pictures; the third, <name>_scan.pdf
# and <name>_photo.jpg. The last counts, for each file read, the texts and the fingerings which are where they were printed.
import collections
import difflib
import json
import os
import random
import re
import sys
import unicodedata
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from compassos_make import BY_THREE, CELLS, QUARTER, VALUES, bar, fill, note  # noqa: E402

KINDS = ('part', 'piano', 'voice', 'guitar', 'fingers', 'none')
TIMES = [('4/4', ''), ('4/4', 'common'), ('3/4', ''), ('2/4', ''), ('6/8', '')]
FONTS = ['Edwin', 'Edwin', 'Edwin', 'FreeSerif', 'FreeSans']
OVER = ['rit.', 'a tempo', 'poco rit.', 'accel.', 'Tutti', 'Solo', 'rall.', 'più mosso', 'meno mosso', 'Tempo I', 'molto rit.', 'poco a poco accel.', 'ad lib.', 'Allegro', 'Andante',
        'rubato', 'Più lento', 'Tranquillo', 'ritenuto', 'poco meno mosso', 'Tempo primo', 'stringendo', 'Fine', 'D.C. al Fine']
BRASS = ['con sord.', 'senza sord.', 'stopped', 'open', 'a 2', '1.', 'mute', 'straight mute', 'cuivré', 'bouché', 'solo', 'soli', 'unis.', 'div.', '2nd time only', 'play']
STRINGS = ['pizz.', 'arco', 'div.', 'unis.', 'sul pont.', 'sul tasto', 'ord.', 'col legno', 'con sord.', 'tremolo', 'sul G', 'punta d\'arco', 'tutti', 'détaché', 'spiccato']
GUITAR = ['let ring', 'harm.', 'sul pont.', 'dolce', 'rasg.', 'pizz.', 'sul tasto', 'metálico', 'arpeggio', 'natural', 'capo 3', 'ponticello']
UNDER = ['dolce', 'cresc.', 'dim.', 'espress.', 'cantabile', 'poco cresc.', 'legato', 'sempre staccato', 'morendo', 'leggiero', 'molto cresc.', 'con espressione', 'marcato', 'sotto voce', 'dim. e rit.',
         'cresc. poco a poco', 'semplice', 'sempre legato', 'con fuoco', 'perdendosi', 'grazioso', 'simile', 'expressif', 'ausdrucksvoll', 'smorz.', 'calando', 'subito', 'con anima', 'agitato']
SYLLABLES = 'la so do can to a mor luz ven tua mi nha paz e o céu mar sem fim noi te bei ra flor vem dan çar no jar dim é bom sol da ma nhã'.split()
CHORDS = [('C', 'major', ''), ('G', 'major', ''), ('A', 'minor', 'm'), ('D', 'minor-seventh', 'm7'), ('G', 'dominant', '7'), ('F', 'major', ''), ('E', 'minor', 'm'), ('F', 'major-seventh', 'maj7')]


def words(text, place, style, staff):
    return (f'<direction placement="{place}"><direction-type><words {style}>{text}</words></direction-type>' + (f'<staff>{staff}</staff>' if staff else '') + '</direction>')


def with_fingers(rng, one, fingers, place):
    technical = f'<technical><fingering placement="{place}">{fingers}</fingering></technical>'
    return one.replace('</notations>', technical + '</notations>') if '</notations>' in one else one.replace('</note>', f'<notations>{technical}</notations></note>')


def score(rng, kind):
    piano, guitar = kind == 'piano', kind == 'guitar'
    size = rng.uniform(5.2, 6) if piano else rng.uniform(5.6, 7)
    count, key = (4 if piano else rng.randint(6, 8)), rng.randint(-3, 3)
    beats, unit = map(int, (time := rng.choice(TIMES))[0].split('/'))
    whole = beats * 4 * QUARTER // unit
    cells = BY_THREE if unit == 8 else CELLS
    many = rng.randint(3, 4) if whole >= 36 else rng.randint(4, 5)
    font = rng.choice(FONTS)
    high, low = (f'font-family="{font}" font-size="{rng.choice([10, 11, 12])}"' + extra for extra in (rng.choice(['', ' font-weight="bold"', ' font-style="italic"']), ' font-style="italic"'))
    family = {'part': rng.choice([BRASS, STRINGS]), 'guitar': GUITAR, 'piano': [], 'voice': [], 'fingers': STRINGS, 'none': []}[kind]
    chance = {'part': .4, 'piano': .3, 'voice': .3, 'guitar': .2, 'fingers': .15, 'none': 0}[kind]
    fingered = {'piano': rng.choice([0, .35, .6]), 'guitar': rng.choice([.4, .6, .8]), 'fingers': rng.choice([.4, .7])}.get(kind, 0)
    beside = guitar and rng.random() < .75  # to the left of the heads, as a book for the guitar has them
    side = 'above' if kind != 'fingers' or rng.random() < .7 else 'below'
    sung = kind == 'voice' or (kind == 'none' and rng.random() < .6)
    walk = [rng.randint(33, 35), 27 if guitar else 29, 40]
    bass = [22, 17, 26]
    body, lines, texts, n = [], [], [], 0
    for row in range(count):
        lines.append({'measures': many, 'free': 0})
        for k in range(many):
            n += 1
            x = f'<measure number="{n}">' + ('<print new-system="yes"/>' if k == 0 and row else '')
            if n == 1:
                clefs = ('<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>' if piano
                         else '<clef><sign>G</sign><line>2</line>' + ('<clef-octave-change>-1</clef-octave-change>' if guitar and rng.random() < .5 else '') + '</clef>')
                x += (f'<attributes><divisions>{QUARTER}</divisions><key><fifths>{key}</fifths></key><time' + (f' symbol="{time[1]}"' if time[1] else '')
                      + f'><beats>{beats}</beats><beat-type>{unit}</beat-type></time>{clefs}</attributes>')
            groups = fill(rng, cells[rng.choice(['e', 'q', 'mixed', 'mixed'] + (['triplets'] * 2 if kind in ('fingers', 'none') else []))], whole)
            starts = [i for i, g in enumerate(groups) if not g[0].startswith('r')]
            # (one over the staff, or one under it, or both, each at a note)
            at = collections.defaultdict(str)
            for place, those, style in (('above', OVER + family * 2, high), ('below', UNDER, low)):
                if starts and rng.random() < chance * (1 if place == 'above' else .8) and not (sung and place == 'below') and not (fingered and side == place and not piano):
                    i, text = rng.choice(starts), rng.choice(those)
                    at[i] += words(text, place, style, 1 if piano else 0)
                    when = sum(VALUES[v.lstrip('r')][1] for g in groups[:i] for v in g)
                    texts.append([n, when / QUARTER, text, place])
            for i, group in enumerate(groups):
                x += at[i]
                if kind == 'none' and rng.random() < .5 and not group[0].startswith('r'):
                    root, sort, sign = rng.choice(CHORDS)
                    x += f'<harmony><root><root-step>{root}</root-step></root><kind text="{sign}">{sort}</kind></harmony>'
                for j, value in enumerate(group):
                    walk[0] = min(walk[2], max(walk[1], walk[0] + rng.choice([-2, -1, -1, 1, 1, 2, 0])))
                    beamed = len(group) > 1 and all(VALUES[v.lstrip('r')][1] < QUARTER and not v.startswith('r') for v in group)
                    beam = f'<beam number="1">{"begin" if j == 0 else "end" if j == len(group) - 1 else "continue"}</beam>' if beamed else ''
                    tuplet = f'<tuplet type="{"start" if j == 0 else "stop"}" show-number="actual" bracket="no"/>' if value == 't' and j in (0, 2) else ''
                    rest, stack = value.startswith('r'), [0]
                    if not rest and (piano or guitar) and j == 0 and rng.random() < (.35 if guitar else .2):
                        stack = rng.choice([[0, 2], [0, 5], [0, 2, 4], [0, 3, 5], [0, 7]])
                    some = not rest and rng.random() < fingered
                    hand = sorted(rng.sample(range(1, 6 if piano else 5), len(stack)))
                    for c, up in enumerate(stack):
                        one = note(value, walk[0] - (max(stack) if walk[0] > 34 else 0) + up, key, '', c > 0, beam if c == 0 else '', 1, 1 if piano else 0, tuplet=tuplet if c == 0 else '')
                        if sung and c == 0 and not rest and value != 's':
                            one = one.replace('</note>', f'<lyric><syllabic>single</syllabic><text>{rng.choice(SYLLABLES)}</text></lyric></note>')
                        if some:
                            finger = hand[c] if not guitar or rng.random() < .85 else 0
                            one = with_fingers(rng, one, finger, side)
                        x += one
            if piano:
                x += f'<backup><duration>{whole}</duration></backup>'
                for group in fill(rng, cells['q'] + (['h'] if unit != 8 else ['qd']), whole):
                    for value in group:
                        bass[0] = min(bass[2], max(bass[1], bass[0] + rng.choice([-2, -1, 1, 2])))
                        one = note(value, bass[0], key, voice=5, staff=2)
                        if rng.random() < fingered / 2 and not value.startswith('r'):
                            one = with_fingers(rng, one, rng.randint(1, 5), 'below')
                        x += one
            x += bar('right', 'light-heavy') if row == count - 1 and k == many - 1 else ''
            body.append(x + '</measure>')
    apart = f'<system-layout><system-distance>{rng.randint(90, 120)}</system-distance></system-layout>'
    layout = (f'<defaults><scaling><millimeters>{size:.2f}</millimeters><tenths>40</tenths></scaling><page-layout><page-height>{297 / size * 40:.0f}</page-height>'
              f'<page-width>{210 / size * 40:.0f}</page-width><page-margins type="both"><left-margin>90</left-margin><right-margin>70</right-margin><top-margin>100</top-margin>'
              f'<bottom-margin>50</bottom-margin></page-margins></page-layout>{apart}</defaults>')
    title = rng.choice(['Estudo', 'Canção da Serra', 'Little Waltz', 'Prelude', 'Romanza', 'March of the Hills', ''])
    head = f'<credit page="1"><credit-type>title</credit-type><credit-words default-x="{105 / size * 40:.0f}" default-y="{280 / size * 40:.0f}" justify="center" valign="top" font-size="22">{title}</credit-words></credit>' if title else ''
    xml = ('<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0">' + (f'<work><work-title>{title}</work-title></work>' if title else '') + layout + head
           + '<part-list><score-part id="P1"><part-name print-object="no"></part-name></score-part></part-list><part id="P1">' + ''.join(body) + '</part></score-partwise>')
    return xml, {'kind': kind, 'lines': lines, 'texts': texts, 'measures': n, 'beside': beside, 'bars': rng.choice(['lines', 'no', 'every'])}


def scores(out, count=4, seed=42):
    os.makedirs(out, exist_ok=True)
    pages = {}
    for kind in KINDS:
        for i in range(count):
            name = f'{kind}{i + 1}'
            xml, pages[name] = score(random.Random(f'{seed} {kind} {i} L35b'), kind)
            with open(os.path.join(out, name + '.musicxml'), 'w', encoding='utf8') as f:
                f.write(xml)
    with open(os.path.join(out, 'pages.json'), 'w', encoding='utf8') as f:
        json.dump(pages, f, indent=0, ensure_ascii=False)
    print(len(pages), 'scores')


STEP = dict(zip('CDEFGAB', (0, 2, 4, 5, 7, 9, 11)))


def there(path):
    """The texts (measure, when in quarters, text, over or under) and the fingerings (measure, when, letter and octave, finger, staff)."""
    texts, fingers = [], []
    for part in ET.parse(path).getroot().findall('part'):
        div = 1.
        for n, measure in enumerate(part.findall('measure'), 1):
            at = start = 0.
            for el in measure:
                if el.tag == 'attributes':
                    div = float(el.findtext('divisions') or div)
                elif el.tag in ('backup', 'forward'):
                    at += (1 if el.tag == 'forward' else -1) * float(el.findtext('duration')) / div
                elif el.tag == 'direction':
                    if el.find('sound') is None and el.find('.//words') is not None:
                        texts.append((n, round(at, 3), ' '.join(w.text or '' for w in el.iter('words')).strip(), el.get('placement') or ''))
                elif el.tag == 'note':
                    if el.find('chord') is None:
                        start = at
                        at += float(el.findtext('duration') or 0) / div
                    for finger in el.iter('fingering'):
                        pitch = el.find('pitch')
                        what = pitch.findtext('step') + pitch.findtext('octave') if pitch is not None else ''
                        fingers.append((n, round(start, 3), what, (finger.text or '').strip(), el.findtext('staff') or '1'))
    return texts, fingers


def plain(text):
    return ''.join(c for c in unicodedata.normalize('NFKD', text.lower()) if c.isalnum())


def check(out, results, each=False):
    from leitores_eval import read_xml  # noqa: PLC0415

    pages, total = json.load(open(os.path.join(out, 'pages.json'), encoding='utf8')), collections.defaultdict(collections.Counter)
    for folder in sorted(os.listdir(results)):
        name, _, form = folder.partition('_')
        path, source = os.path.join(results, folder, 'in0.musicxml'), os.path.join(out, name + '.musicxml')
        if name not in pages or not os.path.exists(path):
            continue
        about = pages[name]
        texts, fingers = there(path)
        _, want = there(source)
        left, lost, row = list(texts), [], collections.Counter(files=1, texts=len(about['texts']), read=len(texts), fingers=len(want), given=len(fingers))
        for n, when, text, place in about['texts']:
            same = [t for t in left if t[0] == n and t[2] == text and t[3] == place]
            near = min(same, key=lambda t: abs(t[1] - when), default=None)
            if near is None:
                lost.append((n, text))
                continue
            left.remove(near)
            row['right'] += 1
            row['at the note'] += abs(near[1] - when) < .01
        letters = collections.Counter(want)
        row['fingers right'] = sum((letters & collections.Counter(fingers)).values())
        row['fingers at the chord'] = sum((collections.Counter((f[0], f[1], f[3], f[4]) for f in want) & collections.Counter((f[0], f[1], f[3], f[4]) for f in fingers)).values())
        # (a misread word: near one which was lost)
        row['misread'] = sum(any(difflib.SequenceMatcher(None, plain(t[2]), plain(o[1])).ratio() > .6 and plain(t[2]) != plain(o[1]) for o in lost) for t in left)
        row['false'] = len(left)
        (_, truth), (_, read) = read_xml(source), read_xml(path)
        hit = notes = 0
        for i, staff in enumerate(truth):
            line = read[i].get('line', {}) if i < len(read) else {}
            for n, these in staff.get('line', {}).items():
                notes += sum(these.values())
                hit += sum((these & line.get(n, type(these)())).values())
        row['notes'] = 100 * hit / max(1, notes)
        for of in ((about['kind'], form), ('all', form), ('all', '')):
            total[of].update(row)
        if each:
            print(f'  {folder:16s} notes {row["notes"]:.1f} texts {row["right"]}/{row["texts"]} (at the note {row["at the note"]}), lost {lost}, false {left}; fingers {row["fingers right"]}/{row["fingers"]} of {row["given"]} given')
            wrong = sorted((collections.Counter(fingers) - letters).elements())
            if wrong:
                print('       wrong fingers', wrong[:12])
    for (kind, form), t in sorted(total.items(), key=lambda one: (one[0][0] == 'all', one[0])):
        print(f'{kind:7s} {form:6s} {t["files"]:3d} files | texts {t["right"]}/{t["texts"]} (at the note {t["at the note"]}), false {t["false"]} (misread {t["misread"]}) | '
              f'fingers {t["fingers right"]}/{t["fingers"]}, given {t["given"]}, wrong {t["given"] - t["fingers right"]} (right but for the note of the chord {t["fingers at the chord"]}) | notes {t["notes"] / t["files"]:.1f}')


if __name__ == '__main__':
    if sys.argv[1] == 'scores':
        scores(sys.argv[2], *map(int, sys.argv[3:5]))
    elif sys.argv[1] == 'pictures':
        from pausas_make import pictures

        pictures(sys.argv[2])
    else:
        check(*sys.argv[2:4], each='--each' in sys.argv)
