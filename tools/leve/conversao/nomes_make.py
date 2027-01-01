# Item L23x2: scores of our own whose staffs have the names homr missed: a key with its flat, and one name for two staffs.
#   python nomes_make.py <out dir>      writes <page>.musicxml and expected.json (the parts as the page says them)
# then tools/leve/render.mjs draws each one (<out dir>/<page>/page-1.png), and
#   python nomes_make.py <out dir> --paint
# writes by hand the names in the middle of staffs which have only their numbers, or nothing, for homr to read page-1.png.
import json
import os
import random
import sys

# page: [(name, short name, staffs, clef), ...]; staffs 2: one part of two staffs, whose name the engine prints between them
F = '\u266d'
PAGES = {
    'brass': [(f'B{F} Trumpet 1', f'B{F} Tpt. 1', 1, 'G'), (f'B{F} Trumpet 2', f'B{F} Tpt. 2', 1, 'G'), ('Horn in F', 'Hn.', 1, 'G'),
              ('Trombone', 'Tbn.', 1, 'F'), ('Tuba', 'Tba.', 1, 'F')],
    'winds': [('Flute', 'Fl.', 1, 'G'), (f'Clarinet in B{F} 1', 'Cl. 1', 1, 'G'), (f'Clarinet in B{F} 2', 'Cl. 2', 1, 'G'),
              (f'Horn in E{F}', 'Hn.', 1, 'G'), (f'Trumpet in B{F}', 'Tpt.', 1, 'G'), ('Bassoon', 'Bsn.', 1, 'F')],
    'saxes': [(f'Alto Sax (E{F})', 'A. Sax', 1, 'G'), (f'E{F} Alto Saxophone', f'E{F} A. Sax', 1, 'G'), (f'B{F} Tenor Saxophone', f'B{F} T. Sax', 1, 'G'),
              (f'E{F} Clarinet', f'E{F} Cl.', 1, 'G'), (f'B{F} Clarinet', f'B{F} Cl.', 1, 'G')],
    'portuguese': [(f'Trompete em Si{F}', 'Tpte.', 1, 'G'), (f'Clarinete em Si{F} 1', 'Cl. 1', 1, 'G'), (f'Saxofone alto em Mi{F}', 'Sax. a.', 1, 'G'),
                   (u'Trompa em F\u00e1', 'Tpa.', 1, 'G')],
    'others': [('Klarinette in B', 'Kl.', 1, 'G'), ('Trompete in B', 'Trp.', 1, 'G'), ('Cor en Fa', 'Cor', 1, 'G'), (f'Clarinette en Si{F}', 'Cl.', 1, 'G'),
               ('Fagott', 'Fg.', 1, 'F')],
    'horns': [('Flute', 'Fl.', 1, 'G'), ('Oboe', 'Ob.', 1, 'G'), ('Horns in F 1-4', 'Hn. 1-4', 2, 'GG'), (f'Trumpets in B{F}', f'B{F} Tpts.', 1, 'G'), ('Timpani', 'Timp.', 1, 'F')],
    'horns_flat': [('Bassoon', 'Bsn.', 1, 'F'), (f'Horns in E{F}', 'Hns.', 2, 'GG'), ('Violin', 'Vln.', 1, 'G'), ('Viola', 'Vla.', 1, 'C')],
    'trompas': [('Fagote', 'Fg.', 1, 'F'), (u'Trompas em F\u00e1', 'Tpas.', 2, 'GG'), (f'Clarinetes em Si{F}', 'Cls.', 2, 'GG'), ('Violoncelo', 'Vc.', 1, 'F')],
    # as they were: a piano, an organ and a harp are one part of two hands; a choir's name is of no staff
    'piano': [(f'B{F} Clarinet', f'B{F} Cl.', 1, 'G'), ('Violin', 'Vln.', 1, 'G'), ('Piano', 'Pno.', 2, 'GF')],
    'harp': [('Flute', 'Fl.', 1, 'G'), ('Harp', 'Hrp.', 2, 'GF'), ('Horn in F', 'Hn.', 1, 'G')],
    'plain': [('A. Sax', 'A. Sx.', 1, 'G'), ('Bass Clarinet', 'B. Cl.', 1, 'G'), ('Bass Trombone', 'B. Tbn.', 1, 'F'), ('Basset Horn', 'Bst. Hn.', 1, 'G')],
}
PAGES |= {
    # the letters of MuseScore's handwriting, whose raised flat made the line lean
    'brass_jazz': PAGES['brass'], 'winds_jazz': PAGES['winds'], 'saxes_jazz': PAGES['saxes'], 'portuguese_jazz': PAGES['portuguese'], 'others_jazz': PAGES['others'],
    # and the names painted: PAINT says which, and between which staffs (from 0)
    'pair': [('Flute', '', 1, 'G'), ('', '', 1, 'G'), ('', '', 1, 'G'), (f'Trumpet in B{F}', '', 1, 'G'), ('Timpani', '', 1, 'F')],
    'pair_last': [('Fagote', '', 1, 'F'), ('Violoncelo', '', 1, 'F'), ('', '', 1, 'G'), ('', '', 1, 'G')],
    'numbers': [('Flute', '', 1, 'G'), ('I', '', 1, 'G'), ('II', '', 1, 'G'), ('Viola', '', 1, 'C'), ('Violoncello', '', 1, 'F')],
    'four': [('Oboe', '', 1, 'G'), ('1', '', 1, 'G'), ('2', '', 1, 'G'), ('3', '', 1, 'G'), ('4', '', 1, 'G'), ('Tuba', '', 1, 'F')],
    'clefs': [('Oboe', '', 1, 'G'), ('', '', 1, 'C'), ('', '', 1, 'F'), ('Tuba', '', 1, 'F')],
    # not to be named: a tempo between two staffs, a choir's name, and a name which may be of three staffs
    'no_tempo': [('Oboe', '', 1, 'G'), ('', '', 1, 'G'), ('', '', 1, 'G'), ('Tuba', '', 1, 'F')],
    'no_choir': [('Flute', '', 1, 'G'), ('', '', 1, 'G'), ('', '', 1, 'G'), ('Tuba', '', 1, 'F')],
    'no_three': [('Flute', '', 1, 'G'), ('', '', 1, 'G'), ('', '', 1, 'G'), ('', '', 1, 'G'), ('Tuba', '', 1, 'F')],
}
PAINT = {'pair': [('Horns in F 1-4', 1, 2)], 'pair_last': [(u'Trompas em F\u00e1', 2, 3)], 'numbers': [('Violins', 1, 2)], 'four': [('Horns in F', 1, 4)], 'clefs': [('Trombones', 1, 2)], 'no_tempo': [('Andante', 1, 2)],
         'no_choir': [('Choir', 1, 2)], 'no_three': [('Horns in F', 1, 2)]}
LINES = {'G': ('G', 2), 'F': ('F', 4), 'C': ('C', 3)}
MEASURES = 12


JAZZ = '<defaults><word-font font-family="MuseJazz Text" font-size="12"/></defaults>'


def paint(folder, names):
    import numpy as np
    from PIL import Image, ImageDraw, ImageFont

    page = Image.open(f'{folder}/page-1.png').convert('RGB')
    dark = np.asarray(page.convert('L')) < 160
    lines = [y for y in range(dark.shape[0]) if dark[y, page.width // 3 : page.width // 2].mean() > 0.8]
    lines = [y for i, y in enumerate(lines) if not i or y - lines[i - 1] > 1]
    draw = ImageDraw.Draw(page)
    left = min(np.flatnonzero(dark[lines[0] + 2 : lines[4 * len(names) + 4], : page.width // 2].mean(0) > 0.3))
    for text, first, last in names:
        y = (lines[5 * first] + lines[5 * last + 4]) / 2
        draw.text((left - 34, y), text, font=ImageFont.truetype('times.ttf', 17), fill=0, anchor='rm')
        if folder.rstrip('/').rsplit('/', 1)[-1].startswith('pair'):  # with the bracket of an orchestral score, not a piano's brace
            draw.line([(left - 8, lines[5 * first]), (left - 14, lines[5 * first]), (left - 14, lines[5 * last + 4]), (left - 8, lines[5 * last + 4])], fill=0)
    page.save(f'{folder}/page-1.png')


def notes(rng, clef, staff, voice):
    out = ''
    base = {'G': 30, 'F': 18, 'C': 24}[clef]  # in steps from C0: E4 or so, G2, D3
    left = 4
    while left:
        long = rng.choice([1, 1, 2] if left > 1 else [1])
        step = base + rng.randint(1, 8)
        where = f'<staff>{staff}</staff>' if staff else ''
        out += (f'<note><pitch><step>{"CDEFGAB"[step % 7]}</step><octave>{step // 7}</octave></pitch><duration>{long}</duration><voice>{voice}</voice>'
                f'<type>{"quarter" if long == 1 else "half"}</type>{where}</note>')
        left -= long
    return out


def score(name, parts):
    rng = random.Random(name)
    listed = body = ''
    for i, (long, short, staffs, clefs) in enumerate(parts, 1):
        listed += f'<score-part id="P{i}"><part-name>{long}</part-name><part-abbreviation>{short}</part-abbreviation></score-part>'
        body += f'<part id="P{i}">'
        for m in range(1, MEASURES + 1):
            body += f'<measure number="{m}">'
            if m in (5, 9):
                body += '<print new-system="yes"/>'
            if m == 1:
                body += '<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>'
                body += '<staves>2</staves>' if staffs == 2 else ''
                for k, c in enumerate(clefs, 1):
                    body += f'<clef number="{k}"><sign>{LINES[c][0]}</sign><line>{LINES[c][1]}</line></clef>'
                body += '</attributes>'
            for k, c in enumerate(clefs, 1):
                body += '<backup><duration>4</duration></backup>' if k == 2 else ''
                body += notes(rng, c, k if staffs == 2 else 0, 1 if k == 1 else 5)
            body += '</measure>'
        body += '</part>'
    return ('<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>Study</work-title></work>'
            f'{JAZZ if name.endswith("jazz") else ""}<part-list>{listed}</part-list>{body}</score-partwise>')


if __name__ == '__main__':
    out = sys.argv[1]
    if '--paint' in sys.argv:
        for name, names in PAINT.items():
            paint(f'{out}/{name}', names)
        sys.exit()
    os.makedirs(out, exist_ok=True)
    for name, parts in PAGES.items():
        with open(f'{out}/{name}.musicxml', 'w', encoding='utf-8') as f:
            f.write(score(name, parts))
    with open(f'{out}/expected.json', 'w', encoding='utf-8') as f:
        json.dump(PAGES, f, ensure_ascii=False, indent=1)
