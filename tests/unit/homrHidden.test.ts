// Item L32b: which part each staff is, on pages which hide the staffs with nothing to play (tools/leve/conversao/servico/
// homr_patch.py, HIDDEN_STAFFS, the same code on the service and in the browser), run by Python on systems made up here:
// the clef of each staff and the text printed beside it.
import { execFileSync, spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const SCRIPT = `
import json, os, sys, tempfile, types
import xml.etree.ElementTree as ET
import numpy as np
sys.path.insert(0, 'tools/leve/conversao/servico')
sys.dont_write_bytecode = True
import homr_patch

class EncodedSymbol:
    def __init__(self, rhythm, pitch='.', lift='.', articulation='.', slur='.', position='.', coordinates=None):
        self.rhythm, self.pitch, self.lift, self.articulation, self.slur, self.position = rhythm, pitch, lift, articulation, slur, position
def module(name, **names):
    sys.modules[name] = types.ModuleType(name)
    vars(sys.modules[name]).update(names)
def part_list(grands):
    root = ET.Element('part-list')
    for i, grand in enumerate(grands): ET.SubElement(ET.SubElement(root, 'score-part', id=f'P{i + 1}'), 'part-name').text = 'Piano' if grand else 'Voice'
    return root
def name_parts(listed, names):
    for part, (name, _) in zip(listed, names):
        if name: part.find('part-name').text = name
players = {'violin', 'vln', 'viola', 'vla', 'oboe', 'ob', 'flute', 'fl', 'cello', 'vc', 'basso', 'soprano', 'alto', 'tenor', 'bass', 'violins', 'violas'}
for name in ('homr', 'homr.transformer'): module(name)
module('homr.model', MultiStaff=object, Staff=object)
module('homr.simple_logging', eprint=lambda *words: None)
module('homr.transformer.vocabulary', EncodedSymbol=EncodedSymbol, octaves_of_clef=lambda clef: 0)
module('homr.title_detection', _PLAYERS=players, _part_name=lambda text, sure: text)
module('homr.music_xml_generator', build_part_list=part_list, name_parts=name_parts)
module('homr.relieur', parse_with_comments=lambda path: ET.parse(path, parser=ET.XMLParser(target=ET.TreeBuilder(insert_comments=True))))
exec(homr_patch.HIDDEN_STAFFS, names := {'__name__': 'homr.hidden_staffs'})

# A system: 'G Vln. 1' is a staff of that clef with that text beside it, and 'GF Pno.' a piano's two
UNIT = 10
def page(cast, *systems):
    rows, clefs, boxes, y = [], {}, [], 0
    for system in systems:
        row = []
        for said in system:
            clef, _, text = said.partition(' ')
            y, unit = y + 100, 6 if clef.islower() else UNIT
            clef = clef.upper()
            lines = [y + unit * k for k in range(5)] + ([y + 60 + UNIT * k for k in range(5)] if len(clef) > 1 else [])
            staff = types.SimpleNamespace(is_grandstaff=len(clef) > 1, average_unit_size=UNIT, min_x=200, grid=[types.SimpleNamespace(x=200, y=lines)])
            clefs[id(staff)] = [EncodedSymbol(f'clef_{one}2') for one in clef]
            middle = (lines[0] + lines[-1]) / 2
            if text: boxes.append(types.SimpleNamespace(text=text, sure=0.99, beside=True, left=100, right=190, top=middle - 8, bottom=middle + 8))
            row.append(staff)
        rows.append(types.SimpleNamespace(staffs=row))
        y += 100
    return [list(slots) for slots in names['cast_page'](rows, lambda staff: clefs[id(staff)], lambda: boxes, cast)]
Cast = names['Cast']
out = {}

concerto = Cast()
long = ['G Violin Solo', 'G Violins 1', 'G Violins 2', 'C Violas', 'F Violoncello and Organ']
out['concerto'] = [
    page(concerto, long, ['G Vln.Solo', 'F Basso'], ['G Vln.Solo', 'G Vlns.2', 'F Basso'], ['G Vlns.1', 'C Vlas.']),
    page(concerto, ['G Vlns. 2', 'F Basso'], ['G Vln. Solo', 'G VIns.1', 'F Basso']),
]
out['the parts of its pages'] = [[concerto.parts.index(part) for part in one] for one in concerto.pages]
bare = Cast()
out['no names'] = [page(bare, ['G', 'G', 'C', 'F'], ['G', 'C'], ['C', 'F'], ['G', 'F'], ['G', 'G', 'F'])]
out['no names, one clef'] = page(Cast(), ['G', 'G', 'G'], ['G', 'G'], ['G'])
out['cues'] = page(Cast(), ['G'], ['g', 'G'], ['g', 'G'], ['G'], ['G'])
out['piano'] = page(Cast(), ['G', 'GF'], ['GF'], ['G'])
late = Cast()
out['later'] = [page(late, ['G Violin', 'F Cello'], ['G Vln.', 'F Vc.']), page(late, ['G Ob.', 'G Vln.', 'F Vc.'], ['G Ob.', 'F Vc.'])]
out['the late part'] = [part.written()[0] for part in late.parts], [[late.parts.index(part) for part in one] for one in late.pages]
voices = Cast()
out['letters'] = page(voices, ['G S', 'G A', 'G T', 'F B'], ['G A', 'G T'], ['G S', 'F B'])
exercises = Cast()
out['exercises'] = [page(exercises, ['G a)'], ['G b)'], ['G Fast']), page(exercises, ['G t)'], ['F 12.'])]
out['one part'] = len(exercises.parts)
out['needs names'] = [Cast(several=several).needs_names(sizes) for several, sizes in ((False, [4, 4]), (False, [4, 2]), (True, [4, 4]), (True, [1, 1]))]
numbers = Cast()
out['numbered duets'] = page(numbers, ['G 1.', 'G'], ['G Fast', 'G'], ['G 2.', 'G'])
out['duet parts'] = len(numbers.parts)
out['names'] = [names['said'](text) for text in ('Vlns. II', 'Violinll', '1.', 'x', 'Hn. 1st', 'V1.2', 'V1', 'Fl\\u00fbte 2')]

# The files of three pages: the 2nd has only the first part, and the 3rd one more
def score(parts, bars=2, length=4):
    written = ''.join(f'<part id="P{i + 1}">' + ''.join(f'<measure number="{n + 1}">' + (f'<!-- imgpage: 0 --><attributes><divisions>1</divisions><key><fifths>1</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time></attributes>' if n == 0 else '')
        + f'<note><pitch><step>{step}</step><octave>4</octave></pitch><duration>{length}</duration></note>' + ('<barline location="right"><bar-style>light-heavy</bar-style></barline>' if n == bars - 1 else '') + '</measure>' for n in range(bars)) + '</part>' for i, step in enumerate(parts))
    return '<score-partwise>' + ET.tostring(part_list([False] * len(parts)), encoding='unicode') + written + '</score-partwise>'
pages = Cast()
page(pages, ['G Oboe', 'F Cello'], ['G Ob.', 'F Vc.']); page(pages, ['G Ob.'], ['G Ob.']); page(pages, ['G Ob.', 'C Vla.', 'F Vc.'], ['C Vla.', 'F Vc.'])
with tempfile.TemporaryDirectory() as folder:
    files = [os.path.join(folder, f'{i}.xml') for i in range(3)]
    for file, text in zip(files, (score('CD'), score('C', bars=3, length=3), score('CED'))):
        with open(file, 'w') as f: f.write(text)
    names['with_every_part'](files, pages, True)
    done = [ET.parse(file).getroot() for file in files]
    out['pages'] = [[''.join(m.findtext('note/pitch/step') or '-' for m in part.findall('measure')) for part in one.findall('part')] for one in done]
    out['lengths'] = [[int(m.findtext('note/duration')) for m in part.findall('measure')] for part in done[1].findall('part')]
    out['clefs of the silent'] = [part.findtext('.//clef/sign') for part in done[1].findall('part')]
    out['ends'] = [len(part.findall('measure/barline')) for part in done[1].findall('part')]
    out['listed'] = [[one.findtext('part-name') for one in root.iter('score-part')] for root in done]
    with open(files[0]) as f: out['told'] = f.read().count('<!-- beside: ')

# A slur over a hidden system, one inside a system, and one from a system to the next
def slurs(text):
    root = ET.fromstring('<score><part>' + ''.join('<measure>' + ('<note><rest measure="yes"/></note>' if bar == '-' else ''.join('<note><pitch/><notations>' + {'(': '<slur type="start" number="1"/>', ')': '<slur type="stop" number="1"/>', 'X': '<slur type="stop" number="1"/><slur type="start" number="1"/>', '.': '<tied/>'}[c] + '</notations></note>' for c in bar)) + '</measure>' for bar in text.split()) + '</part></score>')
    names['close_slurs'](root)
    return ' '.join(''.join('-' if n.find('rest') is not None else {'': '.', 'start': '(', 'stop': ')', 'stopstart': 'X'}[''.join(s.get('type') for s in n.iter('slur'))] for n in m) for m in root.iter('measure'))
out['slurs'] = [slurs(text) for text in ('.() .( - ). ()', '.( ). ()', '.(X - - X)', '). (.', '.( .. .( ). ()', '(( )) ()', '.(' + ' ..' * 9 + ' ). ()')]
print(json.dumps(out))
`;

const python = process.platform === 'win32' ? 'python' : 'python3';
// (a computer without Python or NumPy skips these)
const missing = spawnSync(python, ['-c', 'import numpy']).status !== 0;

describe.skipIf(missing)('the part of each staff of a page which hides some', () => {
  const read = missing ? ({} as never) : JSON.parse(execFileSync(python, ['-X', 'utf8', '-c', SCRIPT], { encoding: 'utf8' }));

  it('is told by the name beside it, also shortened, from a page to the next', () => {
    expect(read.concerto[0]).toEqual([[0, 1, 2, 3, 4], [0, 4], [0, 2, 4], [1, 3]]);
    // (among the four parts of its page, without the violas)
    expect(read.concerto[1]).toEqual([[2, 3], [0, 1, 3]]);
    expect(read['the parts of its pages']).toEqual([[0, 1, 2, 3, 4], [0, 1, 2, 4]]);
    expect(read.letters).toEqual([[0, 1, 2, 3], [1, 2], [0, 3]]);
  });

  it('is told by its clef and the order when there are no names, and the staffs of a system always play together', () => {
    expect(read['no names'][0]).toEqual([[0, 1, 2, 3], [0, 2], [2, 3], [0, 3], [0, 1, 3]]);
    expect(read['no names, one clef']).toEqual([[0, 1, 2], [0, 1], [0]]);
    expect(read.piano).toEqual([[0, 1], [1], [0]]);
  });

  it('is told by its size too: a small staff over some systems is of a cue, not the first part', () => {
    expect(read.cues).toEqual([[1], [0, 1], [0, 1], [1], [1]]);
  });

  it('is looked for by name only where a page may hide some, or there are more pages', () => {
    expect(read['needs names']).toEqual([false, true, true, false]);
  });

  it('is a new one, in its place, when it only appears on a later page', () => {
    expect(read.later).toEqual([[[0, 1], [0, 1]], [[0, 1, 2], [0, 2]]]);
    expect(read['the late part']).toEqual([['Ob.', 'Violin', 'Cello'], [[1, 2], [0, 1, 2]]]);
  });

  it('does not take the numbers and the titles of exercises for names', () => {
    expect(read.exercises).toEqual([[[0], [0], [0]], [[0], [0]]]);
    expect(read['one part']).toBe(1);
    expect(read['numbered duets']).toEqual([[0, 1], [0, 1], [0, 1]]);
    expect(read['duet parts']).toBe(2);
    expect(read.names).toEqual([['vlns', '2'], ['violin', '2'], null, null, ['hn', '1'], ['vl', '2'], null, ['flute', '2']]);
  });

  it('rests on the pages which do not have it, along the others', () => {
    expect(read.pages).toEqual([['CC', '--', 'DD'], ['CCC', '---', '---'], ['CC', 'EE', 'DD']]);
    expect(read.lengths).toEqual([[3, 3, 3], [3, 3, 3], [3, 3, 3]]);
    expect(read['clefs of the silent']).toEqual([null, 'C', 'F']);
    expect(read.ends).toEqual([1, 1, 1]);
    expect(read.listed[0]).toEqual(['Voice', 'Vla.', 'Voice']);
    expect(read.told).toBe(3);
  });

  it('has no slur over the rests of the systems where it is hidden, nor one that goes on because its end was not read', () => {
    expect(read.slurs).toEqual(['.() .. - .. ()', '.( ). ()', '.() - - ()', '). (.', '.. .. .( ). ()', '(( )) ()', '..' + ' ..'.repeat(9) + ' ). ()']);
  });
});
