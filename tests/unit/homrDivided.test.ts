// Item L51: a part that takes two staffs in some systems and one in the others, with its name once between the two (the solo
// and the rest, "div."), and a staff of a system read with more or fewer measures than the others (tools/leve/conversao/
// servico/homr_patch.py, DIVIDED and STAFFS_TOGETHER_L51, the same code on the service and in the browser), run by Python
// on systems made up here.
import { execFileSync, spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const SCRIPT = `
import json, os, re, sys, types
import xml.etree.ElementTree as ET
import numpy as np
sys.path.insert(0, 'tools/leve/conversao/servico')
sys.dont_write_bytecode = True
import homr_patch

class EncodedSymbol:
    def __init__(self, rhythm, pitch='.', lift='.', articulation='.', slur='.', position='.', coordinates=None):
        self.rhythm, self.pitch, self.lift, self.articulation, self.slur, self.position = rhythm, pitch, lift, articulation, slur, position
        self.coordinates = coordinates
class MultiStaff:
    def __init__(self, staffs, connections): self.staffs = staffs
def module(name, code='', **names):
    sys.modules[name] = one = types.ModuleType(name)
    vars(one).update(names)
    exec(code, vars(one))
    return one
def patched(text, *lists):
    for old, new in [change for changes in lists for change in changes]:
        assert text.count(old) == 1, old
        text = text.replace(old, new)
    return text
players = {'violin', 'violini', 'vln', 'vl', 'vio', 'viola', 'vla', 'violoncello', 'vlc', 'vc', 'bass', 'cb', 'piano', 'pno', 'organ', 'horn'}
for name in ('homr', 'homr.transformer'): module(name)
module('homr.model', MultiStaff=MultiStaff, Staff=object, BarLine=type('BarLine', (), {}))
module('homr.simple_logging', eprint=lambda *words: None)
module('homr.transformer.vocabulary', EncodedSymbol=EncodedSymbol, octaves_of_clef=lambda clef: 0)
module('homr.title_detection', _PLAYERS=players, _part_name=lambda text, sure: text, _KEYED={'horns', 'trompas', 'hn'}, _SHORT={},
    _short_name=lambda *a: '', _name_words=lambda text: re.findall('[a-z]+|[0-9]+', text.lower()))
hidden = module('homr.hidden_staffs', patched(homr_patch.HIDDEN_STAFFS, homr_patch.HIDDEN_STAFFS_L50, homr_patch.HIDDEN_STAFFS_L51))
sys.modules['homr'].hidden_staffs = hidden
divided = module('homr.divided', patched(homr_patch.DIVIDED, homr_patch.DIVIDED_L23X2))
sys.modules['homr'].divided = divided

# A system: its staffs by their clefs ('GF' is taken for a piano's two, 'C.' too, with one clef read), and the names beside it: (text, the staff it is at,
# from 0; 0.5 is between the first and the second)
UNIT = 10
class Staff:
    def __init__(self, tops, clef):
        self.is_grandstaff, self.average_unit_size, self.min_x, self.max_x, self.clef = len(tops) > 1, UNIT, 200, 1000, clef
        self.grid = [types.SimpleNamespace(x=200, y=[top + UNIT * k for top in tops for k in range(5)])]
    def split(self): return [Staff([self.grid[0].y[5 * k]], self.clef[k]) for k in (0, 1)]
    def merge(self, other): return Staff([self.grid[0].y[0], other.grid[0].y[0]], self.clef + other.clef)
def page(cast, *systems):
    rows, boxes, y = [], [], 0
    for clefs, names in systems:
        row, tops = [], []
        for clef in clefs:
            own = [y + 120 * k for k in range(len(clef))]
            y += 120 * len(clef)
            tops += own
            row.append(Staff(own, clef))
        for text, at in names:
            top = tops[0] + 120 * at + 20
            boxes.append(types.SimpleNamespace(text=text, sure=0.99, beside=True, left=100, right=190, top=top - 8, bottom=top + 8))
        rows.append(MultiStaff(row, []))
        y += 200
    slots = hidden.cast_page(rows, lambda staff: [EncodedSymbol(f'clef_{one}2') for one in staff.clef if one != '.'], lambda: boxes, cast)
    return [list(one) for one in slots], [len(row.staffs) for row in rows]
def told(cast): return [('+' if part.second_of else '') + (part.written()[0] if not part.second_of else '') for part in cast.parts]
FIVE = [('Violin I', 0), ('Violin II', 1), ('Viola', 2), ('Violoncello', 3), ('Bass', 4)]
SHORT = ['Vio. I', 'Vio. II', 'Vla.', 'Vlc.', 'Cb.']
def beside(*sizes):
    at, names = 0, []
    for name, size in zip(SHORT, sizes):
        names.append((name, at + (size - 1) / 2))
        at += size
    return names
out = {}

strings = hidden.Cast(several=True)
out['one each'] = page(strings, ('GGCFF', FIVE))[0]
out['div'] = page(strings, (['G', 'G', 'G', 'C', 'F', 'F'], beside(2, 1, 1, 1, 1)), ('GGCFFF', beside(1, 1, 1, 2, 1)), ('GGGGCCFFF', beside(2, 2, 2, 2, 1)))[0]
out['parts'] = told(strings)
out['hides'] = strings.hides
# two of them were taken for a piano's; and the name of the next is over its staff, in the gap
out['taken for a piano'] = page(strings, (['G', 'G', 'CC', 'F', 'F'], beside(1, 1, 2, 1, 1)), ('GGGCCFF', [*beside(1, 2, 2)[:3], ('Vlc.', 4.55), ('Cb.', 6)]))
out['one clef read'] = page(hidden.Cast(several=True), (['G', 'C.', 'F'], [('Violin I', 0), ('Viola', 1.5), ('Violoncello', 3)]))
# "Vio. II" read as "Vio. I", and "Vla." printed as "Vlc."
out['read wrong'] = page(strings, ('GGCFF', [('Vio. I', 0), ('Vio. I', 1), ('Vlc.', 2), ('Vlc.', 3), ('Cb.', 4)]))[0]
out['two systems'] = page(strings, ('GGCCFFGGCFF', [*beside(1, 1, 2, 1, 1), *((name, at + 6) for name, at in beside(1, 1, 1, 1, 1))]))
out['still'] = told(strings)
# "Vl. I" is read with a one, or as a six, or is hardly read; and a harp whose brace was missed is still one part
italian = hidden.Cast(several=True)
out['six'] = page(italian, ('GGC', [('Violini I', 0), ('Violini II', 1), ('Viola', 2)]), ('GGGC', [('VI. I', 0.5), ('VI. II', 2), ('Vla.', 3)]), ('GGGGC', [('V1.I', 0.5), ('V1. II', 2.5), ('Vla.', 4)]))[0]
harp = hidden.Cast(several=True)
out['harp'] = page(harp, (['GF', 'G', 'G'], [('Harp', 0.5), ('Violin I', 2), ('Violin II', 3)]), ('GFGGG', [('Harp', 0.5), ('Vio. I', 2.5), ('Vio. II', 4)]))

# What stays as it is: a piano, an organ, a quartet, and two parts with a name between them and a number each
def alone(*systems):
    cast = hidden.Cast(several=True)
    slots, sizes = page(cast, *systems)
    return slots, sizes, any(part.second for part in cast.parts)
out['piano'] = alone((['G', 'GF'], [('Violin', 0), ('Piano', 1.5)]), (['G', 'GF'], [('Vln.', 0), ('Pno.', 1.5)]))
out['organ'] = alone((['G', 'FF'], [('Violin', 0), ('Organ', 1.5)]))
out['two staffs of a piano'] = alone(('GFF', [('Violin', 0), ('Piano', 1.5)]))
out['quartet'] = alone(('GGCF', FIVE[:4]), ('GCF', [('Vio. I', 0), ('Vla.', 1), ('Vlc.', 2)]))
out['numbered'] = alone(('GGCF', [('I', 0), ('Violin', 0.5), ('II', 1), ('Viola', 2), ('Violoncello', 3)]))
# Item L23x2: "Horns in F 1 - 4" between two staffs is one part of two, unless it may be of a third staff
out['horns'] = alone(('CGGF', [('Viola', 0), ('Horns in F 1 - 4', 1.5), ('Bass', 3)]))
out['horns, then no names'] = alone(('CGGF', [('Viola', 0), ('Horns in F 1 - 4', 1.5), ('Bass', 3)]), ('CGGF', []))
out['horns, then short names'] = alone(('CGGGF', [('Viola', 0), ('Horns in F 1 - 4', 1.5), ('Trumpets', 3), ('Bass', 4)]), ('CGGF', [('Vla.', 0), ('F Hn.1 - 4', 1.5), ('Cb.', 3)]))
out['horns, then glued'] = alone(('CGGGF', [('Viola', 0), ('Horns in F 1 - 4', 1.5), ('Trumpets', 3), ('Bass', 4)]), ('CGGF', [('Vla.', 0), ('FHn.1- 4', 1.5), ('Cb.', 3)]))
out['horns, then fewer'] = alone(('CGGF', [('Viola', 0), ('Horns in F 1 - 4', 1.5), ('Bass', 3)]), ('CGF', []))
out['horns of three'] = alone(('CGGGF', [('Viola', 0), ('Horns in F 1 - 4', 1.5), ('Bass', 4)]))
out['numbered horns'] = alone(('CGGF', [('Viola', 0), ('1', 1), ('Horns in F', 1.5), ('2', 2), ('Bass', 3)]))
# and a part without a name on the first page has the one of a later page
given = []
module('homr.music_xml_generator', name_parts=lambda listed, names: given.append([name for name, _ in names]))
late = hidden.Cast()
late.parts = [hidden.Part(False), hidden.Part(False), hidden.Part(False)]
late.parts[0].names[(('viola', ''), False)] = ('Viola', 0.99)
late.parts[1].names[(('horn', ''), False)] = ('Horn', 0.8)
late.parts[2].names[(('bass', ''), False)] = ('Bass', 0.99)
listed = ET.fromstring('<score-partwise><part-list>' + ''.join('<score-part><part-name>%s</part-name></score-part>' % name for name in ('Voice', 'Voice', 'Tuba')) + '</part-list></score-partwise>')
out['late'] = divided.short_names(listed, late), given

# The two made one part at the end
def part(clef, *measures):
    text = ''.join('<measure number="%d">%s%s</measure>' % (i + 1, '<attributes><divisions>%s</divisions><clef><sign>%s</sign><line>2</line></clef></attributes>' % clef if not i else '', one) for i, one in enumerate(measures))
    return '<part id="P">%s</part>' % text
def note(step, long, slur=''): return '<note><pitch><step>%s</step><octave>4</octave></pitch><duration>%d</duration><voice>1</voice><notations>%s</notations></note>' % (step, long, slur)
rest = lambda long: '<note><rest measure="yes"/><duration>%d</duration><voice>1</voice></note>' % long
root = ET.fromstring('<score-partwise><part-list><score-part id="P1"><part-name>Violin</part-name></score-part><score-part id="P2"><part-name>Voice</part-name></score-part><score-part id="P3"><part-name>Viola</part-name></score-part></part-list>'
    + part((1, 'G'), note('A', 4, '<slur type="start" number="1"/>'), note('B', 4) + '<barline><bar-style>light-heavy</bar-style></barline>')
    + part((2, 'G'), rest(8), note('C', 4, '<slur type="start" number="1"/>') + note('D', 4) + '<barline><bar-style>light-heavy</bar-style></barline>')
    + part((1, 'C'), note('E', 4), note('F', 4)) + '</score-partwise>')
two = hidden.Cast()
two.parts = [hidden.Part(False), hidden.Part(False), hidden.Part(False)]
two.parts[0].second, two.parts[1].second_of = two.parts[1], two.parts[0]
divided.merge_divided(root, two)
first = root.find('part')
out['merged'] = {
    'parts': [one.get('id') for one in root.findall('part')],
    'list': [one.tag for one in root.find('part-list')],
    'signs': [one.tag + one.get('number', '') for one in first.find('measure/attributes')],
    'notes': [[(n.findtext('pitch/step') or 'rest', n.findtext('staff'), n.findtext('voice'), n.findtext('duration')) for n in m.findall('note')] for m in first.findall('measure')],
    'slurs': [one.get('number') for one in first.iter('slur')],
    'last': [one.tag for one in first.findall('measure')[1]],
}

# The meter is of all the parts: 2/8 in one of them and nothing in another are the 2/2 of the others, as long as their notes
def timed(*measures):
    return ''.join('<measure number="%d"><attributes><divisions>1</divisions>%s</attributes>%s</measure>' % (i + 1, '<time><beats>%s</beats><beat-type>%s</beat-type></time>' % tuple(time.split('/')) if time else '', one) for i, (time, one) in enumerate(measures))
def meters(*parts):
    root = ET.fromstring('<score-partwise>' + ''.join('<part>%s</part>' % timed(*one) for one in parts) + '</score-partwise>')
    changed = divided.same_meters(root)
    return changed, [[(m.findtext('attributes/time/beats') or '') + '/' + (m.findtext('attributes/time/beat-type') or '') + ' ' + '+'.join(n.findtext('duration') for n in m.findall('note')) for m in p.findall('measure')] for p in root.findall('part')]
four = note('A', 2) + note('B', 2)
out['meters'] = meters([('2/2', four), ('1/2', note('A', 2))], [('2/8', four), ('', note('A', 2))], [('2/8', four), ('1/8', note('A', 2))], [('', rest(1)), ('1/2', rest(4))])
out['same already'] = meters(*[[('3/4', note('A', 3)), ('', rest(3))]] * 3)
out['two parts'] = meters([('3/4', four)], [('4/4', four)])
# A rest alone in its measure is as long as the measure the others fill, when two of them do
short = '<note><rest/><duration>3</duration><voice>1</voice><type>half</type><dot/></note>'
out['short rest'] = meters([('2/2', four)], [('2/2', four)], [('2/2', short)])
out['short rest alone'] = meters([('2/2', four)], [('2/2', short)], [('2/2', short)])

# The staffs of a system have as many measures as each other
module('cv2')
module('homr.staff_relations', _merge_grand_staff=None)
module('homr.type_definitions', NDArray=np.ndarray)
module('homr.long_rests', long_rest=lambda count, grand: [EncodedSymbol('rest_1' if count == 1 else f'rest_{count}m')], _dark=None)
together = module('homr.staffs_together', patched(homr_patch.STAFFS_TOGETHER, homr_patch.STAFFS_TOGETHER_L51))
def row(*tokens):  # 'n120' is a note at that place, 'b300' a bar line
    staff = types.SimpleNamespace(is_grandstaff=False, average_unit_size=10, grid=[types.SimpleNamespace(x=x, y=[0, 10, 20, 30, 40]) for x in range(0, 1001, 10)])
    symbols = [EncodedSymbol({'b': 'barline', 'r': 'rest_8'}.get(one[0], 'note_4'), coordinates=np.array([float(one[1:]), 0.0])) for one in tokens]
    for one in symbols: one.melodraft_of = types.SimpleNamespace(staff=staff)
    return staff, symbols
def even(*rows, first=False):
    together._as_many_as_the_others([together._Row(*one, 0.0) for one in rows], 0.0, first)
    return [' '.join('b' if s.rhythm == 'barline' else 'r' if s.rhythm.startswith('rest') else 'n' for s in symbols) for _, symbols in rows]
usual = lambda: row('n100', 'n200', 'b300', 'n400', 'n500', 'b600', 'n700', 'b900')
out['past the end'] = even(usual(), usual(), row('n100', 'b300', 'n400', 'b600', 'n700', 'b900', 'n950', 'b990'))
out['inside'] = even(usual(), usual(), row('n100', 'b300', 'n400', 'b500', 'n520', 'b600', 'n700', 'b900'))
out['missing'] = even(usual(), usual(), row('n100', 'b300', 'n400', 'n500', 'n700', 'b900'))
out['a bar first'] = [even(usual(), usual(), row('b300', 'n400', 'n500', 'b600', 'n700', 'b900'), first=first) for first in (True, False)]
out['a bar first, elsewhere'] = [even(usual(), usual(), row('b80', 'n400', 'n500', 'b600', 'n700', 'b900'), first=first) for first in (True, False)]
out['a bar first, one too many'] = even(usual(), row('b80', 'n100', 'b300', 'n400', 'b600', 'n700', 'b900'), first=True)
out['a stray rest'] = even(usual(), row('r80', 'b90', 'n100', 'b300', 'n400', 'b600', 'n700', 'b900'))
out['a stray rest, elsewhere'] = even(usual(), row('r80', 'b190', 'n200', 'b400', 'n420', 'b600', 'n700', 'b900'))
out['only two'] = even(usual(), row('n100', 'b300', 'n400', 'n500', 'b900'))
print(json.dumps(out))
`;

const python = ['python3', 'python'].find((name) => spawnSync(name, ['-c', 'import numpy']).status === 0);

describe.skipIf(!python)('a part on two staffs (L51)', () => {
  const out = python ? JSON.parse(execFileSync(python, ['-c', SCRIPT], { encoding: 'utf8' })) : {};

  it('is one part, whose second staff is there only in some systems', () => {
    expect(out['one each']).toEqual([[0, 1, 2, 3, 4]]);
    // Violin I, its second, Violin II, its second, Viola, its second, Violoncello, its second, Bass
    expect(out.parts).toEqual(['Violin I', '+', 'Violin II', '+', 'Viola', '+', 'Violoncello', '+', 'Bass']);
    expect(out.div).toEqual([[0, 1, 2, 4, 6, 8], [0, 2, 4, 6, 7, 8], [0, 1, 2, 3, 4, 5, 6, 7, 8]]);
    expect(out.hides).toBe(false); // (every part is in every system: only the second staffs are hidden)
  });

  it('is told by its name between the two, also when they were taken for a piano or the next name is off its staff', () => {
    const [slots, sizes] = out['taken for a piano'];
    expect(sizes).toEqual([6, 7]);
    expect(slots).toEqual([[0, 1, 3, 4, 5, 6], [0, 1, 2, 3, 4, 5, 6]]);
    expect(out['one clef read']).toEqual([[[0, 1, 2, 3]], [4]]);
  });

  it('is told by a name with its key too, and only when no other staff may have it (L23x2)', () => {
    expect(out.horns).toEqual([[[0, 1, 2, 3]], [4], true]);
    expect(out['horns, then no names'][0]).toEqual([[0, 1, 2, 3], [0, 1, 2, 3]]);
    // (the trumpets rest in the second system: the second staff of the horns is not theirs)
    expect(out['horns, then short names'][0]).toEqual([[0, 1, 2, 3, 4], [0, 1, 2, 4]]);
    expect(out['horns, then glued'][0]).toEqual([[0, 1, 2, 3, 4], [0, 1, 2, 4]]);
    expect(out['horns, then fewer'][2]).toBe(false);
    expect(out['horns of three'][2]).toBe(false);
    expect(out['numbered horns'][2]).toBe(false);
  });

  it('gives a part without a name the one that a later page prints, when it was read well (L23x2)', () => {
    expect(out.late).toEqual([true, [['Viola', '', '']]]);
  });

  it('takes a name read wrong for the part that is there', () => {
    expect(out['read wrong']).toEqual([[0, 1, 2, 3, 4]]);
    expect(out.still).toEqual(['Violin I', '+', 'Violin II', '+', 'Viola', '+', 'Violoncello', '+', 'Bass']);
  });

  it('takes "VI. I" and "V1.I" for "Vl. I", and the two staffs of a harp for a harp', () => {
    expect(out.six).toEqual([[0, 2, 4], [0, 1, 2, 4], [0, 1, 2, 3, 4]]);
    expect(out.harp[1]).toEqual([3, 4]);
    expect(out.harp[0]).toEqual([[0, 1, 3], [0, 1, 2, 3]]);
  });

  it('has the meter of the other parts, and its rests of a whole measure are as long', () => {
    expect(out.meters).toEqual([true, [['2/2 2+2', '1/2 2'], ['2/2 2+2', '1/2 2'], ['2/2 2+2', '1/2 2'], ['2/2 4', '1/2 2']]]);
    expect(out['same already'][0]).toBe(false);
    expect(out['two parts'][0]).toBe(false); // (nothing tells which of the two is right)
    expect(out['short rest']).toEqual([true, [['2/2 2+2'], ['2/2 2+2'], ['2/2 4']]]);
    expect(out['short rest alone'][0]).toBe(false);
  });

  it('makes two systems of one, when the names begin again', () => {
    expect(out['two systems'][1]).toEqual([6, 5]);
    expect(out['two systems'][0]).toEqual([[0, 1, 2, 3, 4, 5], [0, 1, 2, 4, 5]]);
  });

  it('is not a piano, an organ, a quartet, or two parts with a number each', () => {
    for (const name of ['piano', 'organ', 'two staffs of a piano', 'quartet', 'numbered']) expect([name, out[name][2]]).toEqual([name, false]);
    expect(out.piano[1]).toEqual([2, 2]);
    expect(out.organ[1]).toEqual([2]);
  });

  it('has as many measures as the other staffs of the system: their bar lines say which one is none, or was not read', () => {
    const usual = 'n n b n n b n b';
    expect(out['past the end']).toEqual([usual, usual, 'n b n b n b']);
    expect(out.inside).toEqual([usual, usual, 'n b n n b n b']);
    expect(out.missing).toEqual([usual, usual, 'n b n n b n b']);
    // A bar line before the first note is a measure which was not read, at the beginning of a page or where the others have it
    expect(out['a bar first']).toEqual([0, 1].map(() => [usual, usual, 'r b n n b n b']));
    expect(out['a bar first, elsewhere']).toEqual([[usual, usual, 'r b n n b n b'], [usual, usual, 'b n n b n b r b']]);
    expect(out['a bar first, one too many']).toEqual([usual, 'n b n b n b']);
    // A measure more, which is only a short rest, where the other has no bar line; not when their bar lines are not the same
    expect(out['a stray rest']).toEqual([usual, 'n b n b n b']);
    expect(out['a stray rest, elsewhere']).toEqual([usual + ' r b', 'r b n b n b n b']);
    // Nothing tells which of two is right: the shorter one rests at the end, and the next line begins together
    expect(out['only two']).toEqual([usual, 'n b n n b r b']);
  });

  it('comes out as one part of two staves, with no brace, and the second one hidden where it rests', () => {
    expect(out.merged).toEqual({
      parts: ['P1', 'P2'],
      list: ['part-group', 'score-part', 'part-group', 'score-part'],
      signs: ['divisions', 'staves', 'clef1', 'clef2', 'staff-details2', 'staff-details2'],
      notes: [[['A', '1', '1', '8'], ['rest', '2', '5', '8']], [['B', '1', '1', '8'], ['C', '2', '5', '4'], ['D', '2', '5', '4']]],
      slurs: ['1', '3'],
      last: ['note', 'backup', 'note', 'note', 'barline'],
    });
  });
});
