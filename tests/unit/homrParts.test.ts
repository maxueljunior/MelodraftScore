// Item L59: a PDF with a score and, after it, the part of each instrument: which pages homr leaves out (tools/leve/conversao/
// servico/homr_patch.py, PARTS_AFTER, the same code on the service and in the browser), run by Python on pages made up here:
// the staffs of their systems, the name at the top, the measures of each line and the numbers printed where the lines begin.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

// (Python takes more than the usual 5 s to start on a busy machine)
vi.setConfig({ testTimeout: 30_000 });

const SCRIPT = `
import json, os, sys, types
import xml.etree.ElementTree as ET
sys.path.insert(0, 'tools/leve/conversao/servico')
sys.dont_write_bytecode = True
import homr_patch
def module(name, **names):
    sys.modules[name] = types.ModuleType(name)
    vars(sys.modules[name]).update(names)
class TextBox: pass
title = {'TextBox': TextBox, 'Staff': object, 'Debug': object, 'np': types.SimpleNamespace(ndarray=object), 'eprint': lambda *a: None}
told = homr_patch.TITLE + homr_patch.NAMES
for old, new in homr_patch.TITLE_DETECTION_L51[1:]: told = told.replace(old, new)
exec(told, title)
class Cast:
    def __init__(self): self.parts = []
def apart(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a):
        last, row[0] = row[0], i + 1
        for k, y in enumerate(b): last, row[k + 1] = row[k + 1], min(row[k + 1] + 1, row[k] + 1, last + (x != y))
    return row[-1]
for name in ('cv2', 'homr', 'homr.transformer'): module(name)
module('numpy')
module('homr.exercises'); module('homr.number_recognition')
sys.modules['homr'].exercises, sys.modules['homr'].number_recognition = sys.modules['homr.exercises'], sys.modules['homr.number_recognition']
module('homr.hidden_staffs', Cast=Cast, _apart=apart)
module('homr.model', MultiStaff=object)
module('homr.simple_logging', eprint=lambda *words: None)
module('homr.staffs_together', _lean=None, _Row=None)
class EncodedSymbol:
    def __init__(self, rhythm): self.rhythm = rhythm
module('homr.transformer.vocabulary', EncodedSymbol=EncodedSymbol)
module('homr.type_definitions', NDArray=object)
module('homr.title_detection', **{k: title.get(k) for k in ('_BESIDE', '_DRUMS', '_PLAYERS', '_name_words')})
names = {'__name__': 'homr.parts_after'}
exec(homr_patch.PARTS_AFTER, names)
job = json.load(sys.stdin)
if 'texts' in job:
    print(json.dumps([names['instrument'](text, 0.95) for text in job['texts']])); sys.exit()
if 'lines' in job:
    print(json.dumps([names['count_bars']([EncodedSymbol(r) for r in line.split()]) for line in job['lines']])); sys.exit()
class Token:
    def __init__(self, value): self.value = value
    def reads(self, value): return value == self.value
here = {}
names['top_name'] = lambda boxes, staffs: here['name']
names['first_numbers'] = lambda systems, image: [[Token(n)] if n else [] for n in here['numbers']]
os.environ['HOMR_SCORE'] = job['said']
after, cast, paths, left_in_cast = names['parts_after'](), Cast(), [], None
if after is None: print('null'); sys.exit()
removed = []
names['os'] = types.SimpleNamespace(remove=removed.append, environ=os.environ)
cast.after = after
for i, (sizes, name, bars, first) in enumerate(job['pages']):
    here['name'], here['numbers'], at = name, [], first
    for count in bars:
        here['numbers'].append(at if first and at > 1 else 0)
        at += count
    after.begins([types.SimpleNamespace(staffs=[0] * size) for size in sizes], [], cast, [])
    cast.parts.append(i)  # (what the page said of the parts of the score)
    after.read([[(None, [EncodedSymbol(w) for _ in range(count) for w in ('note_4', 'barline')])] for count in bars], None)
    after.ends(i, f'{i}.musicxml'); paths.append(f'{i}.musicxml')
kept = after.without(paths, cast)
root = ET.Element('score-partwise'); after.tell(root)
print(json.dumps({'kept': [int(p[:-9]) for p in kept], 'removed': len(removed), 'cast': cast.parts, 'told': [c.text.strip() for c in root]}))
`;

const python = process.platform === 'win32' ? 'python' : 'python3';
const missing = spawnSync(python, ['--version']).status !== 0;
const run = (job: object) => JSON.parse(execFileSync(python, ['-X', 'utf8', '-c', SCRIPT], { input: JSON.stringify(job), encoding: 'utf8' }));

/** A page: the staffs of each system, the instrument at its top, the measures of each line, and the number of its first
 *  measure (0: no numbers printed). */
type Page = [sizes: number[], name: string, bars: number[], first: number];
const score = (bars: number, first: number, rows = 10): Page => [[rows], '', [bars], first];
/** Pages of a part of 44 measures in lines of 11 (or as told). */
const part = (name: string, first = 1, bars = [11, 11, 11, 11]): Page => [bars.map(() => 1), name, bars, first];
const read = (pages: Page[], said = '0'): { kept: number[]; removed: number; cast: number[]; told: string[] } | null => run({ said, pages });
const SCORE = [score(20, 1), score(24, 21)];

describe.skipIf(missing)('the parts of the instruments after their score', () => {
  it('leaves their pages out, and forgets what they said of the parts of the score', () => {
    expect(read([...SCORE, part('Flute'), part('Oboe'), part('Violin', 1, [11, 11, 11])])).toEqual({
      kept: [0, 1],
      removed: 3,
      cast: [0, 1],
      told: ['parts: 2 3 4', 'score: 44:10:33'],
    });
    // some without a name that was read: their length or their numbers say it
    expect(read([...SCORE, part('Flute'), part(''), part('Violin')])!.kept).toEqual([0, 1]);
    // no numbers printed
    expect(read([...SCORE, part('Flute', 0), part('Oboe', 0)])!.kept).toEqual([0, 1]);
    // a part on two pages, and one with a staff divided in two for a while
    expect(read([...SCORE, part('Flute', 1, [11, 11]), part('', 23, [11, 11]), [[1, 2, 2, 2], 'Violin', [11, 11, 11, 11], 1]])!.kept).toEqual([0, 1]);
    // the piano's own page has one staff to a system too (its two are one); then a score of another piece, which stays
    expect(read([...SCORE, part('Flute'), part('Piano'), score(30, 1, 5)])).toMatchObject({ kept: [0, 1, 4], cast: [0, 1, 4], told: ['parts: 2 3', 'score: 30:5'] });
  });

  it('keeps every page when it is not sure', () => {
    const all = (pages: Page[]) => expect(read(pages)).toMatchObject({ kept: pages.map((_, i) => i), removed: 0, cast: pages.map((_, i) => i) });
    all([part('Flute'), part('Oboe'), part('Violin')]); // parts alone: no score before them
    all([...SCORE, part('', 45), score(20, 89)]); // a solo in the middle, and at the end
    all([...SCORE, part('Violin', 45)]);
    all([...SCORE, part('', 0)]); // a page of one staff which says nothing
    all([...SCORE, part('', 1)]); // another song, as long as the piece before
    all([...SCORE, part('Flute', 1, [10, 9])]); // a short piece for the flute
    all([...SCORE, part('Flute', 1, [30, 30, 30]), part('Oboe')]); // and a long one
    all([...SCORE, part('Flute'), part('', 45)]); // one page in doubt: all of them stay
    all([score(20, 1), part('', 21, [12, 12]), score(24, 45)]);
  });

  it('goes on in the next pages of a long PDF', () => {
    expect(read([part('Flute'), part('Oboe', 1, [11, 11])], '44:10')).toEqual({ kept: [], removed: 2, cast: [], told: ['parts: 0 1', 'score: 44:10:22'] });
    expect(read([part('', 23, [11, 11]), part('Violin')], '44:10:22')!.kept).toEqual([]);
    // the first pages of a part whose rest is in the next ones
    expect(read([...SCORE, part('Flute', 1, [8, 8])], '0+')).toMatchObject({ kept: [0, 1], told: ['parts: 2', 'score: 44:10:16'] });
    expect(read([...SCORE, part('Flute', 1, [8, 8])])!.kept).toEqual([0, 1, 2]); // (a short piece of its own, if no page comes after)
    // another score after the parts
    expect(read([part('Viola'), score(12, 1, 4)], '44:10:44')).toMatchObject({ kept: [1], told: ['parts: 0', 'score: 12:4'] });
    for (const said of ['', '44:', 'a', '1;2', '44:10:22:1', '+']) expect(read([part('Flute')], said)).toBeNull();
  });

  it('knows the name of an instrument at the top of a page from a title', () => {
    const texts = ['Fagotes 1 e 2', 'Clarinet in Bb 1', 'Clarinete em Sib 2', 'Flute 3 (piccolo)', 'Trompa em Fá', 'Percussão', 'Viola'];
    expect(run({ texts })).toEqual(texts);
    expect(run({ texts: ['Sonata for violin', 'The Flute Player', 'Moderato', 'Study in violin', 'A', '3', 'Opus 12', 'Piano Concerto'] })).toEqual(Array(8).fill(''));
  });

  it('is told of what is printed over the page in the browser too, which has a reading of the texts of its own', () => {
    // (another set of arguments there, and every conversion in the browser fails at its first page)
    const asked = (code: string) => [...code.matchAll(/def read_in_background\(([^\n]*)\) -> Future:/g)].at(-1)![1].match(/\w+(?=:)/g);
    const [service, browser] = ['servico/homr_patch.py', 'homr-web/melodraft_ocr.py'].map((file) => asked(readFileSync(`tools/leve/conversao/${file}`, 'utf8')));
    expect(service).toContain('top');
    expect(browser).toEqual(service);
  });

  it('counts the measures of a line, with its rests of many', () => {
    expect(run({ lines: ['clef_G2 note_4 barline rest_1 barline', 'rest_12m barline note_4 doublebarline', 'note_4 barline note_2', 'clef_G2 keySignature_1', 'repeatStart note_4 repeatEnd'] })).toEqual([2, 13, 2, 0, 1]);
  });
});
