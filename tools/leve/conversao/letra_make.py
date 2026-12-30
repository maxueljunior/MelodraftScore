# Item L23y: pages of ours with the words that are sung, to prove that each syllable is read and goes with its note
# (docs/LEVE-REGISTRO.md, L23y):
#   python -I letra_make.py scores <out folder> [<how many of each kind>] [<seed>] [proof] [east]
#   node tools/leve/conversao/textos_draw.mjs <out folder>
#   python -I letra_make.py pictures <out folder>
#   python -I letra_make.py check <out folder> <results folder> [--each]    (<results>/<name>_<form>/in0.musicxml)
# The kinds: 'voice', a line for one voice, of one or two verses; 'song', a voice and a piano; 'choir', four staffs, each with
# its words; 'close', a choir on two staffs, the words between them; 'hymn', the same with two to four numbered verses and
# more of them printed under the music; 'lead', a melody with chord symbols; and 'none', no words at all, but a title, chord
# symbols, how loud, tempos and fingerings, and lines of text at the foot of the page. The music and the words are made up
# (WORDS), in seven languages, and with "east" in Japanese and Chinese; "proof" takes words the others never have.
# The first writes <name>.musicxml and pages.json; the second, <name>.pdf and its pages as pictures; the third, <name>_scan.pdf
# and <name>_photo.jpg. The last counts, for each file read, the syllables which are read as they are printed, those which are
# at their note, and what is given as a syllable and is none.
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

KINDS = ('voice', 'song', 'choir', 'close', 'hymn', 'lead', 'none')
TIMES = ['4/4', '4/4', '3/4', '2/4', '6/8']
FACES = ['Edwin', 'Edwin', 'FreeSerif', 'FreeSans']
# Lines of ours, "-" between the syllables of a word and "_" where two words share a note; before "||", to tune the rules on, and
# after it, for the proof
WORDS = {
    'pt': """A ma-nhã che-gou bem de-va-gar so-bre_o mar | O co-ra-ção não po-de es-que-cer a can-ção da ser-ra | Vem, meu ir-mão, an-dar co-mi-go pe-la_es-tra-da
        É tão bom ou-vir os pás-sa-ros no jar-dim | Luz que nas-ce_em nós, á-gua lim-pa da fon-te | Que-ro can-tar a paz, a_a-le-gri-a_e_o per-dão
        || Quan-do_a noi-te cai so-bre_o ser-tão, a lu-a vem | Mi-nha mãe can-ta-va bai-xi-nho pa-ra_eu dor-mir | Lá no al-to do mon-te há u-ma lu-zi-nha a-ce-sa
        Oh, que gran-de_es-pe-ran-ça! Não te-mas, ca-mi-nhei-ro | O pão, o vi-nho_e_a me-sa são de to-dos nós | Ó ven-to, le-va_em-bo-ra_es-ta a-fli-ção""",
    'es': """La ma-ña-na lle-gó des-pa-cio so-bre_el mar | Mi co-ra-zón no pue-de_ol-vi-dar la can-ción | Ven, her-ma-no, ca-mi-na con-mi-go
        ¡Qué bue-no_es o-ír los pá-ja-ros del jar-dín! | Luz que na-ce_en no-so-tros, a-gua cla-ra
        || Cuan-do la no-che ca-e so-bre_el va-lle ven-drá la lu-na | El ni-ño sue-ña con un rí-o de_es-tre-llas | Se-ñor del vien-to, llé-va-te mi do-lor""",
    'fr': """Le ma-tin vient dou-ce-ment sur la mer | Mon cœur ne peut pas ou-bli-er la chan-son | Viens, mon frè-re, mar-cher a-vec moi | L'eau clai-re de la fon-taine chan-te tou-jours
        || Quand la nuit tom-be sur la fo-rêt, la lu-ne se lè-ve | L'en-fant rê-ve d'un fleu-ve plein d'é-toi-les | Où vas-tu, pe-tit oi-seau, si loin d'i-ci?""",
    'de': """Der Mor-gen kommt ganz lei-se ü-ber das Meer | Mein Herz kann nicht ver-ges-sen das schö-ne Lied | Komm, mein Bru-der, geh mit mir | Kla-res Was-ser fließt aus der Quel-le
        || Wenn die Nacht fällt auf den Wald, geht der Mond auf | Das Kind träumt von ei-nem Fluß vol-ler Ster-ne | Klei-ner Vo-gel, wo-hin fliegst du so früh? | Grü-ße mir die Müh-le am Bach""",
    'en': """The morn-ing comes so slow-ly o-ver the sea | My heart can not for-get the moun-tain song | Come, my broth-er, walk with me a while | Clear wa-ter runs be-low the hill
        || When the night falls on the for-est the moon will rise | A child is dream-ing of a riv-er full of stars | O gen-tle wind, car-ry my sor-row a-way | Lit-tle bird, where do you fly to-day?""",
    'it': """Il mat-ti-no vie-ne pia-no so-pra_il ma-re | Il mio cuo-re non può scor-da-re la can-zo-ne | Vie-ni, fra-tel-lo, cam-mi-na con me
        || Quan-do ca-de la not-te sul bo-sco sor-ge la lu-na | Il bim-bo so-gna_un fiu-me pie-no di stel-le | Dol-ce ven-to, por-ta vi-a_il mio do-lo-re, per-ché""",
    'ja': """あ-さ が き-た よ、み-ん-な で う-た-お-う | か-わ の み-ず は す-ん-で い-る || よ-る の も-り に つ-き が で-る | ち-い-さ-な と-り よ、ど-こ へ と-ぶ の""",
    'zh': """早-晨 的 海-面 很 安-静 | 我 的 朋-友，一-起 走 吧 || 夜-里 月-亮 照 着 森-林 | 小-小 的 鸟，你 飞 向 哪-里""",
    'la': """Lu-men de cae-lo ve-nit in ter-ram | Can-ta-te om-nes gen-tes, lau-da-te no-men e-ius | A-qua vi-va flu-it de fon-te
        || Pax in ter-ra, ma-net spes in cor-di-bus | Au-di, Do-mi-ne, vo-cem no-stram | Stel-la ma-ris, lu-ce-at no-bis sem-per""",
}
TITLES = ['Canção da Serra', 'Romanza', 'Hino da Manhã', 'Evening Song', 'Lied am Bach', 'Cantiga', 'Pequeno Coral']
FEET = ['Música e letra de autor desconhecido. Pode ser copiado livremente.', 'Words and music made up for this page. Free to copy and to sing.', 'Arranjo para coro misto, com todas as vozes iguais']
CHORDS = [('C', 'major', ''), ('G', 'major', ''), ('A', 'minor', 'm'), ('D', 'minor-seventh', 'm7'), ('G', 'dominant', '7'), ('F', 'major', ''), ('E', 'minor', 'm'), ('F', 'major-seventh', 'maj7')]
OVER = ['rit.', 'a tempo', 'poco rit.', 'Solo', 'Tutti', 'più mosso', 'dolce', 'cresc.', 'dim.', 'espress.', 'sotto voce', 'Fine', 'legato']
LOUD = ['p', 'pp', 'mf', 'mp', 'f', 'ff']


class Sung:
    """The syllables of a verse, one after the other: (text, syllabic, how many notes it goes over)."""

    def __init__(self, rng, language, proof):
        lines = [line.strip() for line in re.split(r'[|\n]', WORDS[language].split('||')[proof]) if line.strip()]
        rng.shuffle(lines)
        self.rng, self.lines, self.at, self.left = rng, lines, 0, []

    def next(self):
        if not self.left:
            line, self.at = self.lines[self.at % len(self.lines)], self.at + 1
            for word in line.split():
                parts = word.split('-')
                for i, part in enumerate(parts):
                    self.left.append((part, 'single' if len(parts) == 1 else 'begin' if i == 0 else 'end' if i == len(parts) - 1 else 'middle'))
        return self.left.pop(0)


def lyric(verse, text, syllabic, extend=''):
    parts = text.split('_')
    said = f'<syllabic>{syllabic}</syllabic><text>{parts[0]}</text>' + ''.join(f'<elision>\u203f</elision><text>{p}</text>' for p in parts[1:])
    return f'<lyric number="{verse}">{said}' + (f'<extend type="{extend}"/>' if extend else '') + '</lyric>'


def sing(rng, notes, sung, numbered, many, melisma, begins):
    """Gives each note of a measure (its index in notes, a list of xml) its syllables. The state goes from measure to measure."""
    out = []
    for i, one in enumerate(notes):
        if '<rest/>' in one:
            out.append(one)
            continue
        more, slur = '', ''
        if sung['held'] > 0:
            sung['held'] -= 1
            if sung['held'] == 0:
                more = ''.join(f'<lyric number="{v}"><extend type="stop"/></lyric>' for v in sung['open'])
                slur = '<slur type="stop" number="1"/>'
                sung['open'] = []
        else:
            rest = [n for n in notes[i + 1:] if '<rest/>' not in n]
            held = rng.randint(1, min(3, len(rest))) if rest and len(rest) == len(notes[i + 1:]) and rng.random() < melisma else 0
            for v in range(many):
                text, syllabic = sung['verses'][v].next()
                if numbered and begins and not sung['said'].get(v):
                    text, sung['said'][v] = f'{v + 1}. {text}', True
                extend = 'start' if held and syllabic in ('single', 'end') else ''
                if extend:
                    sung['open'].append(v + 1)
                more += lyric(v + 1, text, syllabic, extend)
            if held:
                sung['held'] = held
                slur = '<slur type="start" number="1"/>'
        if slur:
            one = one.replace('</note>', f'<notations>{slur}</notations></note>')
        out.append(one.replace('</note>', more + '</note>'))
    return out


def measure_notes(rng, groups, walk, key, voice=1, staff=0, stem=''):
    """The notes of a measure by small steps."""
    out = []
    for group in groups:
        for j, value in enumerate(group):
            walk[0] = min(walk[2], max(walk[1], walk[0] + rng.choice([-2, -1, -1, 1, 1, 2, 0])))
            beamed = len(group) > 1 and all(VALUES[v.lstrip('r')][1] < QUARTER and not v.startswith('r') for v in group)
            beam = f'<beam number="1">{"begin" if j == 0 else "end" if j == len(group) - 1 else "continue"}</beam>' if beamed else ''
            one = note(value, walk[0], key, '', False, beam, voice, staff)
            out.append(one.replace('</type>', f'</type><stem>{stem}</stem>') if stem and not value.startswith('r') else one)
    return out


def words(text, place, italic=True):
    return f'<direction placement="{place}"><direction-type><words{" font-style=" + chr(34) + "italic" + chr(34) if italic else ""}>{text}</words></direction-type></direction>'


def score(rng, kind, proof, language):
    piano, choir = kind == 'song', {'choir': 4, 'close': 2, 'hymn': 2}.get(kind, 1)
    size = {'voice': rng.uniform(5.8, 7), 'lead': rng.uniform(5.8, 7), 'none': rng.uniform(5.8, 7), 'song': rng.uniform(5.2, 6), 'choir': rng.uniform(4.8, 5.6)}.get(kind, rng.uniform(5.4, 6.4))
    many = {'hymn': rng.randint(2, 4), 'voice': rng.choice([1, 1, 2]), 'close': rng.choice([1, 1, 2]), 'lead': rng.choice([1, 2])}.get(kind, 1) if kind != 'none' else 0
    rows = {'voice': rng.randint(6, 8) - many // 2, 'lead': rng.randint(6, 7) - many // 2, 'none': 7, 'song': 4, 'choir': 3}.get(kind, 5 if many < 4 else 4)
    key, time = rng.randint(-3, 3), rng.choice(TIMES)
    beats, unit = map(int, time.split('/'))
    whole = beats * 4 * QUARTER // unit
    cells = BY_THREE if unit == 8 else CELLS
    calm = ['q', 'q', 'q q', 'h', 'e e', 'qd e'] if unit != 8 else ['qd', 'q e', 'e e e']
    mine = calm if kind in ('hymn', 'close', 'choir') else [c for c in cells['mixed'] if 's' not in c.split() and 's s' not in c]
    per_row = rng.choice([3, 4]) if whole >= 36 else rng.choice([4, 5])
    melisma = {'hymn': .03, 'close': .06, 'choir': .08, 'voice': .14, 'song': .14, 'lead': .06}.get(kind, 0)
    language_verses = [Sung(random.Random(f'{rng.random()} {v}'), language, proof) for v in range(max(many, 1) * choir)]
    ranges = [[34, 30, 39], [31, 28, 34], [27, 24, 31], [22, 17, 26]]
    if choir == 1:
        ranges = [[33, 29, 39]]
    grand = kind in ('close', 'hymn') and rng.random() < .5  # the two staffs with a brace, as some hymnals have them
    parts, texts, loud = [[] for _ in range(choir + piano)], [], rng.random() < .7
    states = [{'verses': language_verses[s * max(many, 1):(s + 1) * max(many, 1)], 'held': 0, 'open': [], 'said': {}} for s in range(choir)]
    bass = [22, 16, 26]
    n = 0
    for row in range(rows):
        for k in range(per_row):
            n += 1
            last = row == rows - 1 and k == per_row - 1
            breaks = '<print new-system="yes"/>' if k == 0 and row else ''
            ends = bar('right', 'light-heavy') if last else ''
            groups = fill(rng, mine, whole)
            begins = n == 1
            texted = ''
            if kind != 'hymn' and rng.random() < (.25 if kind != 'none' else .5):
                text = rng.choice(OVER)
                texted += words(text, 'above', rng.random() < .6)
                texts.append(text)
            if loud and rng.random() < .18:
                texted += f'<direction placement="{"above" if kind != "none" and rng.random() < .8 else "below"}"><direction-type><dynamics><{(l := rng.choice(LOUD))}/></dynamics></direction-type></direction>'
                texts.append(l)

            def attributes(clef, staffs=''):
                return ('' if n > 1 else f'<attributes><divisions>{QUARTER}</divisions><key><fifths>{key}</fifths></key><time><beats>{beats}</beats><beat-type>{unit}</beat-type></time>'
                        + staffs + ''.join(f'<clef{" number=" + chr(34) + str(i + 1) + chr(34) if staffs else ""}><sign>{c[0]}</sign><line>{c[1]}</line></clef>' for i, c in enumerate(clef)) + '</attributes>')

            G, F = ('G', 2), ('F', 4)
            if kind in ('close', 'hymn'):
                # two voices on each staff, all with the same rhythm; the words go with the upper one
                upper = sing(rng, measure_notes(rng, groups, ranges[0], key, 1, 1 if grand else 0, 'up'), states[0], kind == 'hymn', many, melisma, begins)
                lower = measure_notes(rng, groups, ranges[1], key, 2, 1 if grand else 0, 'down')
                tenor, low = measure_notes(rng, groups, ranges[2], key, 5 if grand else 1, 2 if grand else 0, 'up'), measure_notes(rng, groups, ranges[3], key, 6 if grand else 2, 2 if grand else 0, 'down')
                back = f'<backup><duration>{whole}</duration></backup>'
                if grand:
                    parts[0].append(f'<measure number="{n}">{breaks}{attributes([G, F], "<staves>2</staves>")}{texted}{"".join(upper)}{back}{"".join(lower)}{back}{"".join(tenor)}{back}{"".join(low)}{ends}</measure>')
                else:
                    parts[0].append(f'<measure number="{n}">{breaks}{attributes([G])}{texted}{"".join(upper)}{back}{"".join(lower)}{ends}</measure>')
                    parts[1].append(f'<measure number="{n}">{breaks}{attributes([F])}{"".join(tenor)}{back}{"".join(low)}{ends}</measure>')
                continue
            for s in range(choir):
                if kind == 'choir' and s and rng.random() < .35:
                    groups = fill(rng, mine, whole)
                notes = measure_notes(rng, groups, ranges[s], key)
                if many:
                    notes = sing(rng, notes, states[s], False, many, melisma, begins)
                if kind in ('lead', 'none'):
                    for i, one in enumerate(notes):
                        if '<rest/>' not in one and rng.random() < .35:
                            root, sort, sign = rng.choice(CHORDS)
                            notes[i] = f'<harmony><root><root-step>{root}</root-step></root><kind text="{sign}">{sort}</kind></harmony>' + one
                        if kind == 'none' and '<rest/>' not in one and rng.random() < .15:
                            notes[i] = notes[i].replace('</note>', f'<notations><technical><fingering placement="below">{rng.randint(1, 4)}</fingering></technical></notations></note>')
                parts[s].append(f'<measure number="{n}">{breaks}{attributes([F if s == 3 else G])}{texted if s == 0 else ""}{"".join(notes)}{ends}</measure>')
            if piano:
                right = measure_notes(rng, fill(rng, cells['mixed'], whole), [33, 29, 39], key, 1, 1)
                left = measure_notes(rng, fill(rng, cells['q'] + (['h'] if unit != 8 else ['qd']), whole), bass, key, 5, 2)
                parts[1].append(f'<measure number="{n}">{breaks}{attributes([G, F], "<staves>2</staves>")}{"".join(right)}<backup><duration>{whole}</duration></backup>{"".join(left)}{ends}</measure>')
    parts = [p for p in parts if p]
    scale = 40 / size
    title = rng.choice(TITLES) if rng.random() < .8 else ''
    foot = FEET[rng.randrange(3)] if rng.random() < (.4 if kind != 'none' else .8) else ''
    credits = ''.join(f'<credit page="1"><credit-type>{t}</credit-type><credit-words default-x="{x * scale:.0f}" default-y="{y * scale:.0f}" justify="{j}" valign="{v}" font-size="{f}">{c}</credit-words></credit>'
                      for t, c, x, y, j, v, f in (('title', title, 105, 280, 'center', 'top', 22), ('rights', foot, 105, 12, 'center', 'bottom', 9)) if c)
    names = {'voice': ['Voz'], 'song': ['Canto', 'Piano'], 'choir': ['Soprano', 'Contralto', 'Tenor', 'Baixo']}.get(kind, [''] * len(parts))
    shown = rng.random() < .6
    apart = {'hymn': 70, 'close': 70, 'song': 70, 'choir': 75}.get(kind, 95 if many < 2 else 110)
    xml = ('<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0">' + (f'<work><work-title>{title}</work-title></work>' if title else '')
           + f'<defaults><scaling><millimeters>{size:.2f}</millimeters><tenths>40</tenths></scaling><page-layout><page-height>{297 * scale:.0f}</page-height><page-width>{210 * scale:.0f}</page-width>'
           + '<page-margins type="both"><left-margin>90</left-margin><right-margin>70</right-margin><top-margin>100</top-margin><bottom-margin>50</bottom-margin></page-margins></page-layout>'
           + f'<system-layout><system-distance>{apart + rng.randint(0, 25)}</system-distance></system-layout></defaults>' + credits + '<part-list>'
           + ('<part-group type="start" number="1"><group-symbol>bracket</group-symbol></part-group>' if choir > 1 and len(parts) > 1 else '')
           + ''.join(f'<score-part id="P{i + 1}"><part-name{"" if shown and names[i] else " print-object=" + chr(34) + "no" + chr(34)}>{names[i]}</part-name></score-part>' for i in range(len(parts)))
           + ('<part-group type="stop" number="1"/>' if choir > 1 and len(parts) > 1 else '') + '</part-list>'
           + ''.join(f'<part id="P{i + 1}">{"".join(p)}</part>' for i, p in enumerate(parts)) + '</score-partwise>')
    face, points = rng.choice(FACES), round(rng.uniform(9, 11.5) if kind != 'choir' else rng.uniform(9, 10.5), 1)
    style = {f'lyrics{o}{k}': v for o in ('Odd', 'Even') for k, v in (('FontFace', face), ('FontSize', points))}
    return xml, {'kind': kind, 'language': language if many else '', 'verses': many, 'texts': texts, 'measures': n, 'bars': rng.choice(['lines', 'no']), 'style': style}


def scores(out, count=4, seed=42, proof=False, east=False):
    os.makedirs(out, exist_ok=True)
    pages, turn = {}, 0
    for kind in KINDS:
        for i in range(count):
            name, turn = f'{kind}{i + 1}', turn + 1
            language = ['pt', 'es', 'pt', 'fr', 'de', 'pt', 'en', 'it', 'la'][turn % 9] if not east else ['ja', 'zh'][turn % 2]
            xml, pages[name] = score(random.Random(f'{seed} {kind} {i} L23y'), kind, proof, language)
            with open(os.path.join(out, name + '.musicxml'), 'w', encoding='utf8') as f:
                f.write(xml)
    with open(os.path.join(out, 'pages.json'), 'w', encoding='utf8') as f:
        json.dump(pages, f, indent=0, ensure_ascii=False)
    print(len(pages), 'scores')


def there(path):
    """What is sung: for each staff (counted down the page) and verse, [(measure, which note of the measure, when in quarters, text, syllabic, extended)]."""
    sung, first, notes = collections.defaultdict(list), 0, 0
    for part in ET.parse(path).getroot().findall('part'):
        div, staffs = 1., 1
        for n, measure in enumerate(part.findall('measure'), 1):
            at = start = 0.
            onsets, here = collections.defaultdict(set), []
            for el in measure:
                if el.tag == 'attributes':
                    div = float(el.findtext('divisions') or div)
                    staffs = max(staffs, int(el.findtext('staves') or 1))
                elif el.tag in ('backup', 'forward'):
                    at += (1 if el.tag == 'forward' else -1) * float(el.findtext('duration')) / div
                elif el.tag == 'note':
                    if el.find('chord') is None:
                        start = at
                        at += float(el.findtext('duration') or 0) / div
                    staff = int(el.findtext('staff') or 1)
                    if el.find('rest') is None and el.find('grace') is None:
                        onsets[staff].add(round(start, 3))
                        notes += 1
                    for one in el.findall('lyric'):
                        text = '_'.join(t.text or '' for t in one.findall('text')).replace('\u00a0', ' ')
                        if text:
                            extend = one.find('extend')
                            here.append((staff, int(one.get('number') or 1), round(start, 3), text, one.findtext('syllabic') or 'single', extend is not None and extend.get('type') != 'stop'))
            for staff, verse, when, *rest in here:
                sung[first + staff, verse].append((n, sorted(onsets[staff]).index(when) if when in onsets[staff] else -1, when, *rest))
        first += staffs
    return sung, notes


def plain(text):
    return ''.join(c for c in unicodedata.normalize('NFKD', text.lower()) if c.isalnum())


def compare(want, got):
    """The counts for a page. A syllable is read right with the same letters, accents and signs; near, if only its signs or the
    size of its letters differ; at its note, with the same measure and the same note of it (by its order or its time)."""
    row, wrong = collections.Counter(), []
    for key in sorted({*want, *got}):
        a, b = sorted(want.get(key, [])), sorted(got.get(key, []))
        row['syllables'] += len(a)
        row['given'] += len(b)
        used, done = set(), set()
        slots = collections.defaultdict(list)
        for j, y in enumerate(b):
            slots[y[0], y[1]].append(j)
            slots[y[0], y[2]].append(j)
        pairs = []
        for i, x in enumerate(a):  # (first what is where it was printed, as a verse may go round and round)
            j = next((j for j in [*slots.get((x[0], x[1]), []), *slots.get((x[0], x[2]), [])] if j not in used and b[j][3] == x[3]), None)
            if j is not None:
                used.add(j)
                done.add(i)
                pairs.append((x, b[j]))
        left, rest = [x for i, x in enumerate(a) if i not in done], [j for j in range(len(b)) if j not in used]
        match = difflib.SequenceMatcher(None, [x[3] for x in left], [b[j][3] for j in rest], autojunk=False)
        for i, j, size in match.get_matching_blocks():
            for k in range(size):
                if abs(left[i + k][0] - b[rest[j + k]][0]) <= 1:
                    used.add(rest[j + k])
                    pairs.append((left[i + k], b[rest[j + k]]))
        for x, y in pairs:
            row['read'] += 1
            here = x[0] == y[0] and (x[1] == y[1] or x[2] == y[2])
            row['at the note'] += here
            row['syllabic'] += here and x[4] == y[4]
            row['extended'] += here and x[5] and y[5]
            row['extended too much'] += here and y[5] and not x[5]
            if not here:
                wrong.append(('elsewhere', key, x[:4], y[:4]))
            elif x[4:] != y[4:]:
                wrong.append(('signs', key, x, y[4:]))
        found = [x for x, _ in pairs]
        row['to extend'] += sum(x[5] for x in a)
        for x in (x for x in a if x not in found):
            j = next((j for j in slots.get((x[0], x[1]), []) if j not in used), None)
            if j is not None:
                used.add(j)
                row['misread at the note'] += 1
                row['only the signs'] += plain(b[j][3]) == plain(x[3])
                wrong.append(('misread', key, x[:4], b[j][3]))
        for j, y in enumerate(b):
            if j not in used:
                row['not one'] += 1
                wrong.append(('not one', key, y[:4]))
    return row, wrong


def check(out, results, each=False):
    from leitores_eval import read_xml  # noqa: PLC0415

    pages, total = json.load(open(os.path.join(out, 'pages.json'), encoding='utf8')), collections.defaultdict(collections.Counter)
    for folder in sorted(os.listdir(results)):
        name, _, form = folder.partition('_')
        path, source = os.path.join(results, folder, 'in0.musicxml'), os.path.join(out, name + '.musicxml')
        if name not in pages or not os.path.exists(path):
            continue
        want, _ = there(source)
        got, _ = there(path)
        row, wrong = compare(want, got)
        row['files'] = 1
        (_, truth), (_, read) = read_xml(source), read_xml(path)
        hit = notes = 0
        for i, staff in enumerate(truth):
            line = read[i].get('line', {}) if i < len(read) else {}
            for n, these in staff.get('line', {}).items():
                notes += sum(these.values())
                hit += sum((these & line.get(n, type(these)())).values())
        row['notes'] = 100 * hit / max(1, notes)
        for of in ((pages[name]['kind'], form), ('all', form), ('all', '')):
            total[of].update(row)
        if each:
            print(f'  {folder:14s} {pages[name]["language"]:2s} notes {row["notes"]:5.1f} read {row["read"]}/{row["syllables"]}, at the note {row["at the note"]}, given {row["given"]}, misread {row["misread at the note"]}, not one {row["not one"]}')
            for one in wrong[: 99 if each == 'all' else 6]:
                print('        ', one)
    for (kind, form), t in sorted(total.items(), key=lambda one: (one[0][0] == 'all', one[0])):
        print(f'{kind:7s} {form:6s} {t["files"]:3d} files | syllables {t["syllables"]}, given {t["given"]} | read {t["read"]}, at the note {t["at the note"]} (elsewhere {t["read"] - t["at the note"]}) | '
              f'misread {t["misread at the note"]} (signs {t["only the signs"]}), not one {t["not one"]} | hyphens {t["syllabic"]}, extended {t["extended"]}/{t["to extend"]} (+{t["extended too much"]}) | notes {t["notes"] / t["files"]:.1f}')


if __name__ == '__main__':
    if sys.argv[1] == 'scores':
        scores(sys.argv[2], *map(int, sys.argv[3:5]), proof='proof' in sys.argv[5:], east='east' in sys.argv[5:])
    elif sys.argv[1] == 'pictures':
        from pausas_make import pictures

        pictures(sys.argv[2])
    else:
        check(*sys.argv[2:4], each='all' if '--all' in sys.argv else '--each' in sys.argv)
