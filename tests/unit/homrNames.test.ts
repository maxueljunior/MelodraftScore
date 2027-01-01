// Item L23x: the parts' names homr takes from the texts beside the staffs of a page (tools/leve/conversao/servico/
// homr_patch.py, the same rules on the service and in the browser), run by Python on texts as RapidOCR read them.
import { execFileSync, spawnSync } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';

// (Python takes more than the usual 5 s to start on a busy machine)
vi.setConfig({ testTimeout: 30_000 });

const SCRIPT = `
import json, sys, types
import xml.etree.ElementTree as ET
sys.path.insert(0, 'tools/leve/conversao/servico')
sys.dont_write_bytecode = True
import homr_patch
class TextBox: pass
names = {'TextBox': TextBox, 'Staff': object, 'Debug': object, 'np': types.SimpleNamespace(ndarray=object), 'eprint': lambda *a: None}
told = homr_patch.TITLE + homr_patch.NAMES
for old, new in homr_patch.TITLE_DETECTION_L51[1:] + homr_patch.TITLE_DETECTION_L23X2:
    assert told.count(old) == 1
    told = told.replace(old, new)
exec(told, names)
sys.modules['homr'] = types.ModuleType('homr')
hands = homr_patch.DIVIDED.split('TWO_HANDS = ', 1)[1].split('.split()', 1)[0]
sys.modules['homr.divided'] = types.SimpleNamespace(TWO_HANDS=eval(hands + '.split())'))
sys.modules['homr.title_detection'] = types.SimpleNamespace(_name_words=names['_name_words'])
xml = {'ET': ET}
exec(homr_patch.MUSIC_XML_L23X[0][1].rsplit('def _part_metadata(', 1)[0], xml)
out = []
for first, later in json.load(sys.stdin):
    if first == 'between':  # item L23x2: the names between the staffs, 100 apart and 40 high
        texts, between, hands = later
        out.append([text for text, _ in names['_shared_names']([(text, 0.98) for text in texts], [(text, sure, y) for text, sure, y in between],
            [(100 * i, 100 * i + 40) for i in range(len(texts))], [i in hands for i in range(len(texts))], 10)])
        continue
    if first == 'again':  # and a line read once more, cut upright: what the reader says then
        text, sure, read, how_sure = later
        class Image:
            def __getitem__(self, at): return at
        names['_reader'] = types.SimpleNamespace(recognize_txt=lambda cuts: types.SimpleNamespace(txts=(read,), scores=(how_sure,)))
        out.append(names['_read_again'](Image(), [types.SimpleNamespace(left=10, right=200, top=20, bottom=50)], text, sure)[0])
        continue
    pairs = names['_names_from'](first, later or [['', 0]] * len(first))
    parts = ET.fromstring('<part-list>' + '<score-part><part-name>Voice</part-name><score-instrument><instrument-name>Voice</instrument-name><instrument-sound>voice</instrument-sound></score-instrument><midi-instrument><midi-program>54</midi-program></midi-instrument></score-part>' * len(first) + '</part-list>')
    xml['name_parts'](parts, pairs)
    out.append([[p.findtext('part-name'), p.findtext('part-abbreviation') or '', p.findtext('.//instrument-sound')] for p in parts])
print(json.dumps(out))
`;

const python = process.platform === 'win32' ? 'python' : 'python3';
// (GitHub's machine has it; a computer without Python skips these)
const missing = spawnSync(python, ['--version']).status !== 0;

type Beside = [text: string, sure: number][];
const sure = (...texts: string[]): Beside => texts.map((text) => [text, 0.98]);
/** Each part's name, abbreviation and sound, from the texts beside the first system and beside a later one. */
function parts(first: Beside, later?: Beside): [string, string, string][] {
  return run([[first, later ?? null]])[0];
}
/** Several pages by one start of Python, the slow part with every test running at once. */
function run(pages: [first: Beside, later: Beside | null][]): [string, string, string][][] {
  return JSON.parse(execFileSync(python, ['-X', 'utf8', '-c', SCRIPT], { input: JSON.stringify(pages), encoding: 'utf8' }));
}
/** Item L23x2: the names of the staffs of a system, with what is printed between them (100 units from a staff to the next). */
const shared = (texts: string[], between: [text: string, sure: number, y: number][], hands: number[] = []): string[] =>
  run([['between', [texts, between, hands]] as never])[0] as never;
const again = (text: string, howSure: number, read: string, then: number): string => run([['again', [text, howSure, read, then]] as never])[0] as never;
const nameOf = (text: string, howSure = 0.98): string => parts([[text, howSure]])[0][0];

describe.skipIf(missing)("the parts' names homr takes from the page", () => {
  it('names the voices of a choir, with the letters of the later systems', () => {
    expect(parts(sure('Soprano', 'Alto', 'Tenor', 'Bass'), [['S.', 1], ['A.', 1], ['T.', 0.77], ['B', 1]])).toEqual([
      ['Soprano', 'S.', 'voice.soprano'],
      ['Alto', 'A.', 'voice.alto'],
      ['Tenor', 'T.', 'voice.tenor'],
      ['Bass', 'B', 'voice.bass'],
    ]);
    // a page from inside the score: its letters
    expect(parts(sure('S.', 'A.', 'T.', 'B.')).map(([name]) => name)).toEqual(['S.', 'A.', 'T.', 'B.']);
  });

  it('names instruments in several languages, and their sound when it is the one written', () => {
    expect(parts(sure('Violin I', 'Violin ll', 'Viola', 'Violoncello'), sure('Vln. I', 'Vln. II', 'Vla.', 'Vc.'))).toEqual([
      ['Violin I', 'Vln. I', 'strings.violin'],
      ['Violin II', 'Vln. II', 'strings.violin'],
      ['Viola', 'Vla.', 'strings.viola'],
      ['Violoncello', 'Vc.', 'strings.cello'],
    ]);
    // (a clarinet sounds lower than it is written, and homr writes no transposition: the name alone)
    expect(parts(sure('Flauta', 'Bb Clarinet', 'Bass Clarinet', 'Klavier')).map(([name, , sound]) => [name, sound])).toEqual([
      ['Flauta', 'wind.flutes.flute'],
      ['B♭ Clarinet', 'voice'],
      ['Bass Clarinet', 'voice'],
      ['Klavier', 'voice'],
    ]);
    // "Bass" alone may be a bass guitar
    expect(parts(sure('Bass'))[0]).toEqual(['Bass', '', 'voice']);
  });

  it("writes the abbreviations as they are printed, and gives no name of a drum's", () => {
    expect(parts(sure('Violine 1', 'Bb Trumpet', 'Klavier', 'Tenor 1', 'Alt'), sure('VI.1', 'Bb Tpt.', 'KI.', 'T.1', 'A.')).map(([name, short]) => [name, short])).toEqual([
      ['Violine 1', 'Vl. 1'],
      ['B♭ Trumpet', 'B♭ Tpt.'],
      ['Klavier', 'Kl.'],
      ['Tenor 1', 'T. 1'],
      ['Alt', 'A.'],
    ]);
    // (the double bass, no D flat: item L51)
    expect(parts(sure('Double Bass', 'Db Piccolo'), sure('Db.', 'Db Picc.')).map(([name, short]) => [name, short])).toEqual([['Double Bass', 'Db.'], ['D♭ Piccolo', 'D♭ Picc.']]);
    // (the app would open these with a drum's staff, and move the notes)
    expect(parts(sure('Pamina', 'Snare Drum', 'Timbales')).map(([name]) => name)).toEqual(['Voice', 'Voice', 'Voice']);
  });

  it('keeps "Voice" where the text is no name, or was not read well', () => {
    const texts = ['118', '120', '12', '8', 'A', 'ACET', 'LIVELY.', 'Moderato', "BY'S ALBUM of SONG SOUVENIR", 'Fl.12', '一', '', 'Сопрано', 'violin and'];
    expect(run(texts.map((text) => [sure(text), null])).map(([[name]], i) => [texts[i], name])).toEqual(texts.map((text) => [text, 'Voice']));
    expect(nameOf('Trombone', 0.7)).toBe('Voice');
    // as a flat sign was read, next to names that were read well
    expect(parts([['Bbuup pet', 0.69], ['Trombone', 1], ['Tuba', 1]]).map(([name]) => name)).toEqual(['Voice', 'Trombone', 'Tuba']);
    // an abbreviation of another name
    expect(parts(sure('Viola'), sure('Vln.'))[0]).toEqual(['Viola', '', 'strings.viola']);
  });

  it('has the flat of the key, however it was read, only beside an instrument of that key', () => {
    const read: [string, string][] = [
      ["B' Trumpet 1", 'B♭ Trumpet 1'], ['B> Trumpet', 'B♭ Trumpet'], ['Bi Clarinet', 'B♭ Clarinet'], ['Bp Trumpet', 'B♭ Trumpet'], ['B Trumpet', 'B♭ Trumpet'],
      ['E Alto Saxophone', 'E♭ Alto Saxophone'], ['Trumpet in Bb', 'Trumpet in B♭'], ["Trumpet in B'", 'Trumpet in B♭'], ['Clarinet in Bb1', 'Clarinet in B♭ 1'],
      ['Horn in E>', 'Horn in E♭'], ['Alto Sax (E>)', 'Alto Sax (E♭)'], ['Trompete em Si>', 'Trompete em Si♭'],
      // as they are printed: a German B is a B flat, and these have none
      ['Klarinette in B', 'Klarinette in B'], ['Trompete em Sib', 'Trompete em Sib'], ['Cor en Fa', 'Cor en Fa'], ['Clarinet in A 1', 'Clarinet in A 1'],
      ['Horn in E', 'Horn in E'], ['Bass Clarinet', 'Bass Clarinet'], ['B. Cl.', 'B. Cl.'], ['Al Sax', 'Al Sax'], ['Trumpets in C 1 & 2', 'Trumpets in C 1 & 2'],
      ['B> Violin', 'B> Violin'], ['Bi', 'Voice'], ["B'", 'Voice'], ['Bi Moderato', 'Voice'],
    ];
    expect(run(read.map(([text]) => [sure(text), null])).map(([[name]], i) => [read[i][0], name])).toEqual(read);
    expect(parts(sure('Bb Trumpet'), sure('B> Tpt.'))[0].slice(0, 2)).toEqual(['B♭ Trumpet', 'B♭ Tpt.']);
  });

  it('reads once more a line that was not read well, and takes it only when it is a name then', () => {
    expect(again('Bbuup pet', 0.59, 'Bb Trumpet', 0.98)).toBe('Bb Trumpet');
    expect(again('Bbuup pet', 0.59, 'Bb Trumpet', 0.7)).toBe('Bbuup pet');
    expect(again('sthore, garme', 0.5, 'shore, game', 0.97)).toBe('sthore, garme');
    expect(again('Flute', 0.85, 'Oboe', 0.99)).toBe('Flute');
    expect(again('118', 1, 'Flute', 0.99)).toBe('118');
  });

  it('gives the name in the middle of two staffs to the two, and to no other', () => {
    const horns: [string, number, number] = ['Horns in F', 0.98, 170];
    // (the staffs begin at 0, 100, 200 and 300)
    expect(shared(['Flute', '', '', 'Tuba'], [horns])).toEqual(['Flute', 'Horns in F', 'Horns in F', 'Tuba']);
    expect(shared(['Flute', '1', '2', 'Tuba'], [horns])).toEqual(['Flute', 'Horns in F 1', 'Horns in F 2', 'Tuba']);
    expect(shared(['I', 'Il', 'Viola'], [['Violins', 1, 70]])).toEqual(['Violins I', 'Violins II', 'Viola']);
    expect(shared(['1', '2', '3', '4', 'Tuba'], [horns])).toEqual(['Horns in F 1', 'Horns in F 2', 'Horns in F 3', 'Horns in F 4', 'Tuba']);
    // a staff without a text next to them; a staff with its own; another height; a doubtful one; a tempo, a choir, a piano
    for (const [texts, between, hands] of [
      [['', '', '', 'Tuba'], [horns]],
      [['Flute', 'Oboe', '', 'Tuba'], [horns]],
      [['Flute', '', '', 'Tuba'], [['Horns in F', 0.98, 145]]],
      [['Flute', '', '', 'Tuba'], [['Horns in F', 0.8, 170]]],
      [['Flute', '', '', 'Tuba'], [['Andante', 1, 170]]],
      [['Flute', '', '', 'Tuba'], [['Choir', 1, 170]]],
      [['Flute', '', '', 'Tuba'], [['Piano', 1, 170]]],
      [['Flute', '', '', 'Tuba'], [horns], [1]],
    ] as [string[], [string, number, number][], number[]?][]) {
      expect(shared(texts, between, hands)).toEqual(texts);
    }
  });

  it('takes the characters of an opera only when every staff has a name', () => {
    expect(parts(sure('Pamina', 'Papageno')).map(([name]) => name)).toEqual(['Pamina', 'Papageno']);
    expect(parts(sure('Pamina', '')).map(([name]) => name)).toEqual(['Voice', 'Voice']);
    expect(parts(sure('Pamina', 'Andante')).map(([name]) => name)).toEqual(['Voice', 'Voice']);
  });
});
