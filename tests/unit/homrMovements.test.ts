// Item L50: what a score of several movements says besides its notes (tools/leve/conversao/servico/homr_patch.py, MOVEMENTS and
// the lists named L50, the same code on the service and in the browser), run by Python: the tempos after the first, "sempre
// p", the subtitle and a composer as "Surname, Name", names with "Solo", rests that fill the measure, a slur whose beginning
// was not read, the number of a measure cut by the clef, the ties and the lines from page to page, the staffs which the page
// hides and how large they are.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 60_000 });

const SCRIPT = `
import json, re, sys, types, unicodedata
import xml.etree.ElementTree as ET
import cv2
import numpy as np
sys.path.insert(0, 'tools/leve/conversao/servico')
sys.dont_write_bytecode = True
import homr_patch

def with_l50(text, changes, only=None):
    """The code with those of L50's replacements which are of this part of it."""
    for old, new in changes:
        if text.count(old) == 1: text = text.replace(old, new)
        elif only is None: raise SystemExit('not there: ' + old[:80])
    return text
class EncodedSymbol:
    def __init__(self, rhythm, x=None, pitch='.'):
        self.rhythm, self.pitch, self.lift, self.position, self.slur, self.articulation = rhythm, pitch, '_', 'upper', '_', '_'
        self.coordinates = None if x is None else (x, 0)
class TextBox:
    def __init__(self, text, box, sure=1.0):
        self.text, self.sure = text, sure
        (self.left, self.top), (self.right, self.bottom) = box[0], box[2]
        self.height, self.width, self.center = self.bottom - self.top, self.right - self.left, (self.left + self.right) / 2
def module(name, **names):
    sys.modules[name] = types.ModuleType(name)
    vars(sys.modules[name]).update(names)
    return sys.modules[name]
for name in ('homr', 'homr.transformer', 'homr.music_xml'): module(name)
model = module('homr.music_xml.model', Note=object, Part=object, Slur=lambda type, number: types.SimpleNamespace(type=type, number=number))
sys.modules['homr.music_xml'].model = model
module('homr.model', Staff=object, BarLine=object, MultiStaff=object)
module('homr.simple_logging', eprint=lambda *words: None)
module('homr.staff_relations', _merge_grand_staff=None)
module('homr.transformer.vocabulary', EncodedSymbol=EncodedSymbol, nonote='.')
module('homr.type_definitions', NDArray=np.ndarray)
module('rapidocr', RapidOCR=object)
# The title, the names and the tempo
title = {'TextBox': TextBox, 'Staff': object, 'Debug': object, 'np': np, 'cv2': cv2, 're': re, 'unicodedata': unicodedata, 'Callable': object, 'copy': None, 'eprint': lambda *a: None}
exec(with_l50('from __future__ import annotations\\n' + homr_patch.TITLE + homr_patch.NAMES + homr_patch.TEMPO, homr_patch.TITLE_DETECTION_L50, 'some'), title)
sys.modules['homr'].title_detection = module('homr.title_detection', TextBox=TextBox, _merge_texts=lambda boxes: boxes, **{k: title[k] for k in ('tempo_of_words', '_name_words', '_ROLES')})
sys.modules['homr'].number_recognition = module('homr.number_recognition', StaffLines=object, NumberReader=object, crop_at=None,
    CROP_ABOVE=5, CROP_HEIGHT=80, CROP_PX=8, CROP_WIDTH=48, _symbol_x=None, _get_reader=lambda: object())
movements = module('homr.movements')
exec(homr_patch.MOVEMENTS, vars(movements))
for name in ('long_rests', 'staffs_together', 'printed_texts', 'exercises'):
    text = getattr(homr_patch, name.upper())
    if name == 'printed_texts': text = with_l50(with_l50(text, homr_patch.PRINTED_TEXTS_L32B), homr_patch.PRINTED_TEXTS_L50)
    if name == 'exercises': text = with_l50(text, homr_patch.EXERCISES_L50)
    exec(text, vars(module('homr.' + name)))
texts, exercises = sys.modules['homr.printed_texts'], sys.modules['homr.exercises']

class Symbol:
    def __init__(self, rhythm, pitch, lift='_'): self.rhythm, self.pitch, self.lift = rhythm, pitch, lift
lift = {'EncodedSymbol': Symbol, 'empty': '_'}
exec(homr_patch.LIFT_THERE, lift)

def head(*lines):
    """Lines over the first staff: the text, its height, its middle and its place from the top."""
    ranked = [TextBox(t, [(x - h * len(t) / 4, y), (0, 0), (x + h * len(t) / 4, y + h), (0, 0)]) for t, h, x, y in lines]
    found = title['_melodraft_title'](ranked, 1920, 500.0, 1800)
    return [str(found), found.subtitle, found.composer]

UNIT, LEFT, GAP = 14, 80, 260
def page(systems, words, known='Allegro'):
    """Systems of two staffs, each with four notes a measure, and lines of text."""
    image, rows, wide = np.full((GAP * (2 * len(systems) + 1), 1100), 235, np.uint8), [], 1000
    for s, marks in enumerate(systems):
        row = []
        for p in range(2):
            top = GAP * (2 * s + p + 1)
            symbols = [EncodedSymbol('clef_G2', LEFT + 20)]
            for n in range(8):
                if n == 4: symbols.append(EncodedSymbol('barline', LEFT + 60 + 105 * 4))
                symbols += [EncodedSymbol(mark, LEFT + 90 + 105 * n) for q, k, mark in marks if (q, k) == (p, n)]
                symbols.append(EncodedSymbol('note_4', LEFT + 90 + 105 * n, 'C5'))
            grid = [types.SimpleNamespace(x=float(x), y=[top + k * UNIT for k in range(5)]) for x in range(LEFT, wide + 1, 10)]
            staff = types.SimpleNamespace(grid=grid, is_grandstaff=False, average_unit_size=float(UNIT), symbols=[], min_x=LEFT, max_x=wide)
            for symbol in symbols: symbol.melodraft_of = types.SimpleNamespace(staff=staff)
            row.append((staff, symbols))
        rows.append(row)
    boxes = [TextBox(text, [(x, y), (x + 13 * len(text), y), (x + 13 * len(text), y + 28), (x, y + 28)], *sure) for text, x, y, *sure in words]
    found = texts.find_texts(texts.lanes_of(rows), image, boxes, known)
    texts.drop_loudness(found)
    texts.put_texts(found)
    result = []
    for s, row in enumerate(rows):
        for p, (_, symbols) in enumerate(row):
            notes = 0
            for one in symbols:
                notes += one.rhythm.startswith('note')
                if one.rhythm.startswith('dynamic'): result.append([s, p, notes, one.rhythm])
                if hasattr(one, 'melodraft_tempo'): result.append([s, p, notes, one.melodraft_tempo['words'], one.melodraft_tempo['tempo']])
                for said in getattr(one, 'melodraft_texts', ()): result.append([s, p, notes, said[0], 'loud' if said[4] else 'above' if said[2] else 'below'])
    return result

def slurs(*events):
    """A measure of quarters: each note's slurs, or None for a rest."""
    notes = [types.SimpleNamespace(staff=1, voice=1, duration=4, start=i, is_rest=e is None, slurs=[types.SimpleNamespace(type=t, number=1) for t in e or []]) for i, e in enumerate(events)]
    movements.mend_slurs(types.SimpleNamespace(measures=[types.SimpleNamespace(chords=lambda: [[note] for note in notes])]))
    return [[slur.type for slur in note.slurs] for note in notes]

def cut_by_the_clef(number, touching):
    """A number over the beginning of a staff, with the clef's top through its last digit; whether it goes on."""
    strip = np.full((15 * 16, 700), 240, np.uint8)
    cv2.putText(strip, number, (200, 9 * 16 - 8), cv2.FONT_HERSHEY_SIMPLEX, 0.9, 20, 2, cv2.LINE_AA)
    (wide, high), _ = cv2.getTextSize(number, cv2.FONT_HERSHEY_SIMPLEX, 0.9, 2)
    (two, _), _ = cv2.getTextSize(number[:2], cv2.FONT_HERSHEY_SIMPLEX, 0.9, 2)
    if touching: cv2.line(strip, (200 + wide - 6, 9 * 16 - 20), (200 + wide - 2, 11 * 16), 20, 3)
    return bool(exercises._goes_on(strip, 200 + two + 1, 9 * 16 - 8 - high * 3 // 4, 9 * 16 - 8, 215))

said = {}
exec(with_l50(homr_patch.MUSIC_XML_L23X[0][1].rsplit('def _part_metadata(', 1)[0], homr_patch.MUSIC_XML_L50, 'some'), {**globals(), **said}, said)
def sound(name):
    part = ET.fromstring('<part-list><score-part><part-name>Voice</part-name><score-instrument><instrument-name>Voice</instrument-name><instrument-sound>voice</instrument-sound></score-instrument><midi-instrument><midi-program>54</midi-program></midi-instrument></score-part></part-list>')
    said['name_parts'].__globals__.update(said)
    said['name_parts'](part, [(name, '')])
    return part.findtext('.//instrument-sound')
score = ET.fromstring('<score-partwise><part><measure/><measure><attributes/><note/></measure></part><part><measure><note/></measure><measure><attributes/><direction><direction-type><words>Grave</words></direction-type><sound tempo="35"/></direction><note/></measure></part></score-partwise>')
moved = movements.tempos_on_top(score)
def tag(note): return ''.join(f"{one.tag}-{one.get('type')} " for one in note.iter() if one.tag in ('slur', 'tie', 'tied')).strip()
def seam(first, second, second_rests=False):
    """Two pages of one part (and another that rests), a slur from the last note of one to the first of the other."""
    note = lambda step, slur: f'<note><pitch><step>{step}</step><octave>4</octave></pitch><duration>4</duration><voice>1</voice><notations>{slur}</notations></note>'
    rest = '<note><rest measure="yes"/><duration>4</duration><voice>1</voice></note>'
    root = ET.fromstring('<score-partwise><part><measure>' + note(first, '<slur type="start" number="1"/>') + '</measure><measure><!-- imgpage: 1 1 2 3 4 --><attributes/>' + note(second, '<slur type="stop" number="1"/>')
        + '</measure></part><part><measure>' + rest + '</measure><measure><!-- imgpage: 1 1 2 3 4 -->' + rest + '</measure></part></score-partwise>', ET.XMLParser(target=ET.TreeBuilder(insert_comments=True)))
    return root
held, slurred = seam('A', 'A'), seam('A', 'B')
def above(low, high):
    lane = lambda y: types.SimpleNamespace(system=0, unit=10.0, row=types.SimpleNamespace(staff=types.SimpleNamespace(is_grandstaff=False), symbols=[]))
    lanes = [lane(0), lane(0)]
    for one, marks in zip(lanes, (low, high)):
        for name, x, y in marks:
            symbol = EncodedSymbol(name, x); symbol.coordinates = (x, y)
            one.row.symbols += [symbol, EncodedSymbol('chord'), EncodedSymbol(name, x)] if x == 500 else [symbol]
            one.row.symbols += [EncodedSymbol('note_4', x)]
    keep, texts._place = texts._place, lambda row, i: row.symbols[i].coordinates[0]
    texts.drop_from_above(lanes)
    texts._place = keep
    return [one.rhythm for one in lanes[1].row.symbols]
def ends(*styles):
    """One measure of each part, by its right barline: '' a plain one, None none written, '!' the end of a repeat."""
    root = ET.Element('score-partwise')
    for style in styles:
        measure = ET.SubElement(ET.SubElement(root, 'part'), 'measure')
        if style is not None:
            line = ET.SubElement(measure, 'barline', location='right')
            if style == '!': ET.SubElement(line, 'repeat', direction='backward')
            elif style: ET.SubElement(line, 'bar-style').text = style
    movements.same_barlines(root)
    return [m.findtext('barline/bar-style') or ('!' if m.find('barline/repeat') is not None else '') for m in root.iter('measure')]
print(json.dumps({
    'pages': [movements.tie_pages(held), [tag(n) for n in held.iter('note')], movements.tie_pages(slurred), [tag(n) for n in slurred.iter('note')]],
    'lines of pages': [movements.break_at_pages(held), movements.break_at_pages(held), [[one.tag for one in m if one.tag is not ET.Comment][0] for m in held.iter('measure')]],
    'barlines': [ends(*one) for one in (('light-heavy', 'light-light', 'light-heavy'), ('', 'light-light', ''), ('light-light', 'light-heavy'), ('light-heavy', '', '!'), (None, 'light-heavy', 'light-heavy'))],
    'hides': [movements.hide_as_the_page(held), [one.attrib for one in held.iter('staff-details')], [[one.tag for one in m][:2] for m in held.findall('part')[1]][0]],
    'sizes': [movements.staff_size([(200, 1800)], unit, shape) for unit, shape in ((13, (2700, 1920)), (16, (2700, 1920)), (13, (1920, 2700)), (8, (2700, 1920)), (13, (3000, 2300)))] + [movements.staff_size([], 13, (2700, 1920)), movements.staff_size([(200, 1800)], 13, (2700, 1920), True)],
    'from above': [above([('dynamic_p', 100, 170)], [('dynamic_p', 110, 80), ('dynamic_f', 300, 80)]), above([('dynamic_p', 100, 170)], [('dynamic_p', 110, 170), ('dynamic_p', 300, 80)]), above([], [('dynamic_p', 500, 170)])],
    'loud': {t: movements.how_loud(t) for t in ('sempre p', 'pi\\u00f9 f', 'sempre piano', 'cresc. f', 'p', 'Tutti ff')},
    'lines': {t: texts.direction(t)[0] for t in ('dolce p', 'cresc. f', 'p dolce', 'sempre p')},
    'heads': [head(('Concerto in A', 90, 960, 100), ('From the Blue Book, Op.4', 50, 975, 200), ('Marini, Carlo', 45, 1650, 190)),
              head(('Concerto in A', 90, 960, 100), ('Allegro moderato', 50, 960, 200), ('Bach, J. S.', 45, 1650, 210)),
              head(('Concerto in A', 90, 960, 100), ('by Carlo Marini', 50, 960, 200)),
              head(('Concerto in A', 90, 960, 100), ('Second book', 50, 700, 200), ('Paris, 1890', 45, 1650, 210)),
              head(('Six Duets', 90, 960, 100), ('Op. 12, No. 3', 50, 965, 200)),
              head(('A Song', 90, 960, 100), ('or Banjulele Banjo', 40, 965, 200)), head(('A Song', 90, 960, 100), ('for Ukulele', 45, 965, 200))],
    'lifts': [lift['_lift_there']([Symbol(*x.split()) for x in before], p) for before, p in (
        (['keySignature_-2 .', 'note_4 C5', 'barline .'], 'B4'), (['keySignature_-2 .', 'note_4 B4 N'], 'B4'), (['keySignature_-2 .', 'note_4 B4 N', 'barline .'], 'E4'),
        (['keySignature_1 .'], 'F5'), (['keySignature_1 .'], 'C5'), ([], 'B4'))],
    'names': {t: title['_part_name'](t, .99) for t in ('Violin Solo', 'Solo Flute', 'Solo', 'Basso continuo')},
    'short': [title['_short_name'](*one) for one in (('Vln.Solo', .99, 'Violin Solo'), ('Basso', .99, 'Violoncello and Organo'), ('Basso', .8, 'Violoncello and Organo'), ('Solo', .99, 'Violin'), ('Vc.Solo', .99, 'Cello Solo'), ('Vc.', .99, 'Viola'))],
    'sounds': [sound(name) for name in ('Violin Solo', 'Violoncello and Organo', 'Bass Clarinet')],
    'tempos': page([[], [], []], [('Allegro', 150, 200), ('5 Grave', 134, 720), ('Presto', 590, 1240), ('Adagio', 160, 980)]),
    'first page, in doubt': page([[], []], [('Allegro', 150, 200)], ''),
    'slower': page([[], [], []], [('poco a poco piu lento', 150, 720), ('Poco Adagio', 150, 1240)]),
    'page after': page([[], []], [('Allegro', 150, 200)], None),
    'loud ones': page([[(0, 0, 'dynamic_pp'), (0, 5, 'dynamic_f'), (1, 0, 'dynamic_p')]], [('sempre p', 165, 345)]),
    'between': page([[]], [('Tutti', 270, 425), ('dolce', 480, 345), ('Solo', 690, 345), ('sempre f', 800, 440)]),
    'slurs': [slurs([], ['stop'], [], ['start'], ['stop']), slurs(None, ['stop'], [], []), slurs(['start'], [], ['stop'], ['stop']), slurs([], ['stop'], ['stop'])],
    'moved': [moved, [[one.tag for one in measure] for part in score for measure in part]],
    'cut': [cut_by_the_clef('109', True), cut_by_the_clef('10', False)],
}))
`;

const python = process.platform === 'win32' ? (existsSync('.cache/conversao/py/Scripts/python.exe') ? '.cache/conversao/py/Scripts/python.exe' : 'python') : 'python3';
// (GitHub's machine has no OpenCV; a computer without it skips these)
const missing = spawnSync(python, ['-c', 'import cv2, numpy']).status !== 0;

describe.skipIf(missing)('what a score of several movements says besides its notes (L50)', () => {
  const said = missing ? null : JSON.parse(execFileSync(python, ['-X', 'utf8', '-c', SCRIPT], { encoding: 'utf8' }));

  it('reads how loud together with its words, and the words before it', () => {
    expect(said.loud).toEqual({ 'sempre p': 'p', 'più f': 'f', 'sempre piano': '', 'cresc. f': '', p: '', 'Tutti ff': '' });
    expect(said.lines).toEqual({ 'dolce p': 'dolce', 'cresc. f': 'cresc.', 'p dolce': 'dolce', 'sempre p': 'sempre' });
    // (the marks it was read as go; the ones of other notes and of the other staff stay)
    expect(said['loud ones']).toEqual([[0, 0, 1, 'sempre p', 'loud'], [0, 0, 5, 'dynamic_f'], [0, 1, 0, 'dynamic_p']]);
  });

  it('keeps the subtitle under the title and a composer as "Surname, Name"', () => {
    expect(said.heads).toEqual([
      ['Concerto in A', 'From the Blue Book, Op.4', 'Marini, Carlo'], ['Concerto in A', '', 'Bach, J. S.'], ['Concerto in A', '', ''], ['Concerto in A', '', ''],
      ['Six Duets', 'Op. 12, No. 3', ''],
      // (how to tune the ukulele, as in old songs, is not a subtitle)
      ['A Song', '', ''], ['A Song', 'for Ukulele', ''],
    ]);
  });

  it('gives a note read without its pitch the accidental of its measure, or of the key', () => {
    expect(said.lifts).toEqual(['b', 'N', 'b', '#', '_', '_']);
  });

  it('names a part with "Solo", with its sound, and the short name that is another word', () => {
    expect(said.names).toEqual({ 'Violin Solo': 'Violin Solo', 'Solo Flute': 'Solo Flute', Solo: '', 'Basso continuo': 'Basso continuo' });
    expect(said.short).toEqual(['Vln. Solo', 'Basso', '', '', 'Vc. Solo', '']);
    expect(said.sounds).toEqual(['strings.violin', 'strings.cello', 'voice']);
  });

  it('makes the tempo over a later system, or in the middle, a tempo; not one over an inner staff', () => {
    expect(said.tempos).toEqual([[1, 0, 1, 'Grave', 35], [1, 1, 1, 'Adagio', 'above'], [2, 0, 5, 'Presto', 187]]);
    // (over the first staff of the score it was looked for before: in doubt, it stays a text)
    expect(said['first page, in doubt']).toEqual([[0, 0, 1, 'Allegro', 'above']]);
    // (a change little by little is a text)
    expect(said.slower).toEqual([[1, 0, 1, 'poco a poco piu lento', 'above'], [2, 0, 1, 'Poco Adagio', 71]]);
    expect(said['page after']).toEqual([[0, 0, 1, 'Allegro', 144]]);
    expect(said.moved).toEqual([true, [[], ['attributes', 'direction', 'note'], ['note'], ['attributes', 'note']]]);
  });

  it('puts "Solo" and "Tutti" over the lower staff, and "dolce" by the nearer one', () => {
    expect(said.between.map((one: unknown[]) => [one[1], one[3], one[4]])).toEqual([[0, 'dolce', 'below'], [0, 'sempre f', 'loud'], [1, 'Tutti', 'above'], [1, 'Solo', 'above']]);
    // (and how loud, under the upper one)
  });

  it('begins a slur whose beginning was not read at the note before, when the ones around it are of two notes', () => {
    expect(said.slurs).toEqual([[['start'], ['stop'], [], ['start'], ['stop']], [[], ['stop'], [], []], [['start'], [], ['stop'], ['stop']], [[], ['stop'], ['stop']]]);
  });

  it('ties the last note of a page to the first of the next, and begins a line there', () => {
    expect(said.pages).toEqual([true, ['tie-start tied-start', 'tie-stop tied-stop', '', ''], false, ['slur-start', 'slur-stop', '', '']]);
    expect(said['lines of pages']).toEqual([true, false, ['note', 'print', 'note', 'print']]);
  });

  it('ends a movement with one barline in all the staffs', () => {
    expect(said.barlines).toEqual([Array(3).fill('light-heavy'), ['', '', ''], ['light-heavy', 'light-heavy'], ['light-heavy', '', '!'], Array(3).fill('light-heavy')]);
  });

  it('hides the staffs which the page hides, and makes them as large as there', () => {
    expect(said.hides).toEqual([true, [{ number: '1', 'print-object': 'no' }], ['attributes', 'note']]);
    // (never larger than the usual 7 mm, nor too small to read, nor for a page on its side; the fifth has the table around it)
    expect(said.sizes).toEqual([5.69, null, null, 4.4, 5.36, null, 5.39]);
  });

  it('takes the marks of the staff above out of the one below, and one read twice', () => {
    expect(said['from above']).toEqual([['note_4', 'dynamic_f', 'note_4'], ['dynamic_p', 'note_4', 'dynamic_p', 'note_4'], ['dynamic_p', 'note_4']]);
  });

  it('takes no number of a measure cut by the clef for an exercise', () => {
    expect(said.cut).toEqual([true, false]);
  });
});
