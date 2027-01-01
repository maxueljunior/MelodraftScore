// Item L62: the tuplets printed without their number (tools/leve/conversao/servico/homr_patch.py, TUPLETS_BY_TIME, the same
// code on the service and in the browser), run by Python on measures written here as homr reads them: 8 is an eighth, 8. a
// dotted one, 12 an eighth of a triplet, r8 a rest; [ and ] begin and end a beam; 4&2 sound together; ^ is the lower staff.
import { execFileSync, spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const SCRIPT = `
import json, re, sys, types
from fractions import Fraction
sys.path.insert(0, 'tools/leve/conversao/servico')
sys.dont_write_bytecode = True
import homr_patch

class EncodedSymbol:
    def __init__(self, rhythm, slur='_', position='upper'): self.rhythm, self.slur, self.position = rhythm, slur, position
    def is_tuplet(self): return bool(re.match(r'(note|rest)_(3|5|6|12|20|24|48)\\b', self.rhythm))
    def get_duration(self):
        value = re.match(r'(?:note|rest)_(\\d+)(\\.?)$', self.rhythm)
        return types.SimpleNamespace(fraction=Fraction(3 if value[2] else 2, 2 * int(value[1])) if value else Fraction(0))
class Chord:
    def __init__(self, symbols, start=0): self.symbols, self.start = symbols, start
    def is_barline(self): return 'barline' in self.symbols[0].rhythm
    def is_notes(self): return self.symbols[0].rhythm.startswith(('note', 'rest'))
    def timed(self): return [s for s in self.symbols if s.get_duration().fraction]
def group_into_chords(symbols):  # (the start, for one voice)
    result, joined, time = [], False, Fraction(0)
    for s in symbols:
        if s.rhythm == 'chord': joined = True
        elif joined: result[-1].symbols.append(s); joined = False
        else:
            if result: time = time + min([x.get_duration().fraction for x in result[-1].timed()], default=0) if not result[-1].is_barline() else Fraction(0)
            result.append(Chord([s], time))
    return result
said = []
def module(name, **names):
    sys.modules[name] = types.ModuleType(name); vars(sys.modules[name]).update(names); return sys.modules[name]
for name in ('homr', 'homr.transformer', 'homr.music_xml'): module(name)
module('homr.simple_logging', eprint=lambda *words: said.append(' '.join(map(str, words))))
module('homr.transformer.vocabulary', EncodedSymbol=EncodedSymbol, is_lower_position=lambda p: p == 'lower',
    split_slur_and_beam=lambda v: ('_', v) if v.startswith('beam') else (v, '_'))
module('homr.music_xml.tokens', SymbolChord=Chord, group_into_chords=group_into_chords,
    time_signature_length=lambda t: Fraction(int(t[0]), int(t[1])) if t else None)
tuplets = module('homr.tuplets_by_time')
exec(homr_patch.TUPLETS_BY_TIME, vars(tuplets))

def voice(text):
    result = []
    for word in text.split():
        if word == '|': result.append(EncodedSymbol('barline')); continue
        if '/' in word: result.append(EncodedSymbol('timeSignature' + word)); continue
        for i, one in enumerate(word.split('&')):
            if i: result.append(EncodedSymbol('chord'))
            value = one.strip('r[]-^')
            slur = 'beamStart' if '[' in one else 'beamStop' if ']' in one else 'beamContinue' if '-' in one else '_'
            result.append(EncodedSymbol(('rest_' if 'r' in one else 'note_') + value, slur, 'lower' if '^' in one else 'upper'))
    return result
def text(symbols):
    out = ''
    for s in symbols:
        kind, _, value = s.rhythm.partition('_')
        out += {'barline': ' |', 'chord': '&', 'note': ' ' + value, 'rest': ' r' + value}.get(kind, '')
    return out.replace('& ', '&').strip()

# the other half: the measures whose tuplets homr takes out
vocabulary = {'re': re, 'Fraction': Fraction, 'EncodedSymbol': EncodedSymbol, 'is_lower_position': lambda p: p == 'lower', '_flatten_chords': lambda chords: [s for c in chords for s in c]}
exec('from __future__ import annotations\\n' + homr_patch.VOCABULARY_L62[0][1].rpartition('def _fix_over_eager_tuplets(')[0], vocabulary)
def full(line):
    measures = [[]]
    for s in voice(line):
        measures[-1].append(s)
        if s.rhythm == 'barline': measures.append([])
    return vocabulary['_full_measures']([[m] for m in measures[:-1]])

print(json.dumps({'read': [text(tuplets.fill_with_tuplets(voice(line), inherited)) for line, inherited in json.loads(sys.argv[1])],
    'full': full('4/4 [12 -12 12] 4 4 4 | [12 -12 12] 4 4 [8 -8 8] | [12 -12 12] 4 4 | 12&4 12 12 4 2 |')}))
`;

const python = ['python', 'python3'].find((name) => !spawnSync(name, ['-c', 'import sys; assert sys.version_info >= (3, 10)']).status);
const run = (...lines: [string, [string, string] | null][]) =>
  JSON.parse(execFileSync(python!, ['-I', '-c', SCRIPT, JSON.stringify(lines)], { encoding: 'utf8' }));
const read = (line: string, inherited: [string, string] | null = null): string => run([line, inherited]).read[0];
const shown = '4/4 [12 -12 12] 4 4 4 |'; // a measure with its number
const after = (line: string) => read(`${shown} ${line} |`).split(' | ')[1].replace(' |', '');
const same = (line: string) => expect(after(line)).toBe(line.replace(/[[\]-]/g, ''));

describe.skipIf(!python)('the tuplets without their number', () => {
  it('has them where the measure then fills its time', () => {
    expect(after('[8 -8 8] [8 -8 8] 4 [8 8]')).toBe('12 12 12 12 12 12 4 8 8');
    expect(after('[8 -8 -8 -8 -8 8] 2')).toBe('12 12 12 12 12 12 2');
    expect(after('[16 -16 -16 -16 -16 16] 4 2')).toBe('24 24 24 24 24 24 4 2');
    expect(after('[8 -16 -16 16] 4 2')).toBe('8 24 24 24 4 2');
    expect(after('[8. -16 8] 4 2')).toBe('12. 24 12 4 2');
  });

  it('has the ones without a beam, and with a rest', () => {
    expect(after('4 8 r8 [8 8] 2')).toBe('6 12 r12 12 12 2');
    expect(after('8 r8 8 2 4')).toBe('12 r12 12 2 4');
    expect(after('[8 8] r8 2 4')).toBe('12 12 r12 2 4');
  });

  it('has a quintuplet only where the page has shown one', () => {
    same('[16 -16 -16 -16 16] 4 2');
    expect(read('4/4 [20 -20 -20 -20 20] 4 2 | [16 -16 -16 -16 16] 4 2 |')).toBe('20 20 20 20 20 4 2 | 20 20 20 20 20 4 2 |');
  });

  it('has five notes of a beam as five, and six as six, whichever the number was read as', () => {
    expect(after('[24 -24 -24 -24 24] 4 2')).toBe('20 20 20 20 20 4 2');
    expect(after('[20 -20 -20 -20 -20 20] 4 2')).toBe('24 24 24 24 24 24 4 2');
    same('[24 -24 -24 -24 -24 24] [20 -20 -20 -20 20] 2');
    same('[24 -24 -24 -24 24] 4 4'); // does not fill the time so either
  });

  it('leaves a measure which fits, or can be filled in two ways, or in none', () => {
    same('[8 -8 8] [8 -8 8] 4'); // 3 + 3 + 2
    same('r8 [8 -8 8] 2');
    same('8 r8 8 4 2'); // the first three, or the third and the quarter?
    same('[8 8] 8 4 2 4');
    same('4 4 4 4 4');
    same('8 8 8 r16 [16 16] 8 4'); // a rest as short may not be there at all
  });

  it('wants a number before it, or three measures whose beams say so', () => {
    const bare = '[8 -8 8] 4 2 | ';
    expect(read(`4/4 ${bare}${bare}`)).toBe('8 8 8 4 2 | 8 8 8 4 2 |');
    expect(read(`4/4 ${bare}${bare}${bare}`)).toBe('12 12 12 4 2 | 12 12 12 4 2 | 12 12 12 4 2 |');
    expect(read(`4/4 ${'8 r8 8 4 2 | '.repeat(4)}`)).toBe('8 r8 8 4 2 | '.repeat(4).trim());
    expect(read(bare.repeat(3))).toBe('8 8 8 4 2 | 8 8 8 4 2 | 8 8 8 4 2 |'); // no time signature
    expect(read(bare.repeat(3), ['4', '4'])).toBe('12 12 12 4 2 | 12 12 12 4 2 | 12 12 12 4 2 |'); // the one of the page before
  });

  it('leaves the times whose beats are of three', () => {
    expect(read('6/8 [12 -12 12] [8 8] 4 | [8 -8 8] [8 -8 8] [8 -8 8] |')).toBe('12 12 12 8 8 4 | 8 8 8 8 8 8 8 8 8 |');
  });

  it('fills each hand of the piano by itself', () => {
    const line = '[8&4^ -8 8] [8&4^ -8 8] [8&4^ -8 8] [8&4^ -8 8]';
    expect(after(line)).toBe('12&4 12 12 12&4 12 12 12&4 12 12 12&4 12 12');
    expect(after('4&4^ 8 8&4^ 8 8 2&2^')).toBe('4&4 8 8&4 8 8 2&2'); // but not without a beam
  });

  it('keeps the tuplets of a measure as long as its time, in one voice', () => {
    expect(run().full).toEqual([true, true, false, false]);
  });
});
