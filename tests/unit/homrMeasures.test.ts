// Item L42: a measure which does not fill its time is read again for the likeliest reading which does
// (tools/leve/conversao/servico/homr_patch.py, MEASURE_READER, the same code on the service and in the browser), run by Python
// with a decoder made up here, which reads staffs made up here.
import { execFileSync, spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const SCRIPT = `
import json, math, re, sys, types
from fractions import Fraction
import numpy as np
sys.path.insert(0, 'tools/leve/conversao/servico')
sys.dont_write_bytecode = True
import homr_patch

class EncodedSymbol:
    def __init__(self, rhythm, pitch='.', lift='.', articulation='.', slur='.', position='.', coordinates=None):
        self.rhythm, self.pitch, self.lift, self.articulation, self.slur = rhythm, pitch, lift, articulation, slur
        self.position, self.coordinates = position, coordinates
    def get_duration(self):
        value = re.match(r'(?:note|rest)_(\\d+)(\\.?)$', self.rhythm)
        return types.SimpleNamespace(fraction=Fraction(3 if value[2] else 2, 2 * int(value[1])) if value else Fraction(0))
class Chord:
    def __init__(self, symbol, start): self.symbols, self.start = [symbol], start
    def is_notes(self): return self.symbols[0].rhythm.startswith(('note', 'rest'))
    def timed(self): return [s for s in self.symbols if s.get_duration().fraction]
def group_into_chords(symbols):
    result, time, joined = [], Fraction(0), False
    for s in symbols:
        if s.rhythm == 'chord': joined = True
        elif joined: result[-1].symbols.append(s); joined = False
        else:
            if result: time += min([x.get_duration().fraction for x in result[-1].timed()], default=0)
            result.append(Chord(s, time))
    return result
class OrtValue:
    def __init__(self, array): self.array = array
    def numpy(self): return self.array
    @staticmethod
    def ortvalue_from_numpy(array, *_): return OrtValue(array)

RHYTHMS = ['PAD', 'BOS', 'EOS', 'chord', 'barline', 'repeatEnd', 'repeatStart', 'voltaStart', 'timeSignature/4', 'rest_2m',
           *(f'{kind}_{v}' for kind in ('note', 'rest') for v in ('1', '2', '2.', '4', '4.', '8', '8.', '16'))]
PITCHES = ['.', '_', 'C4', 'D4', 'E4', 'F4']
vocab = lambda words: {w: i for i, w in enumerate(words)}
def config(**more):
    return types.SimpleNamespace(rhythm_vocab=vocab(RHYTHMS), pitch_vocab=vocab(PITCHES), lift_vocab=vocab('._#b'), eos_token=2,
        position_vocab=vocab(['.', 'upper', 'lower']), articulation_vocab=vocab('._'), slur_vocab=vocab('._'), decoder_depth=2, decoder_dim=16, decoder_heads=2)
class Net:
    """The decoder: what it wrote until now comes to it in its own cache, as in the real one, and the staff in the image's."""
    def io_binding(self): return self.Binding()
    class Binding:
        def __init__(self): self.fed, self.names = {}, []
        def bind_cpu_input(self, name, value): self.fed[name] = value
        def bind_ortvalue_input(self, name, value): self.fed[name] = value.numpy()
        def bind_output(self, name, *_): self.names.append(name)
        def get_outputs(self): return [OrtValue(self.out[n]) for n in self.names]
    def run_with_iobinding(self, b):
        step = int(b.fed['cache_len'][0])
        own = {i: np.concatenate([b.fed[f'cache_in{i}'], np.full((1, 2, 1, 8), b.fed['rhythms'][0, 0])], axis=2) for i in range(8) if i % 4 < 2}
        staff = int(b.fed['context'][0, 1, 0] if step == 0 else b.fed['cache_in2'][0, 0, 0, 0])
        assert all(v.shape[2] == step + 1 for v in own.values())
        history = [RHYTHMS[int(i)] for i in own[0][0, 0, 1:, 0]]
        odds, pitch, x = STAFFS[staff](history)
        logits = np.full(len(RHYTHMS), -30.0)
        for word, p in odds.items(): logits[RHYTHMS.index(word)] = math.log(p)
        one = lambda n, k: np.where(np.arange(n) == k, 9.0, -9.0).reshape(1, 1, n)
        b.out = {'out_rhythms': logits.reshape(1, 1, -1), 'out_pitchs': one(len(PITCHES), PITCHES.index(pitch)), 'out_lifts': one(4, 1),
                 'out_positions': one(3, 1), 'out_articulations': one(2, 1), 'out_slurs': one(2, 1), 'attention': np.array([float(x), 60.0]),
                 **{f'cache_out{i}': v for i, v in own.items()}, **{f'cache_out{i}': np.full((1, 2, 1, 8), staff) for i in range(8) if i % 4 >= 2}}

def module(name, **names):
    sys.modules[name] = types.ModuleType(name)
    vars(sys.modules[name]).update(names)
said = []
module('onnxruntime', OrtValue=OrtValue)
module('homr'); module('homr.music_xml'); module('homr.transformer')
module('homr.music_xml.tokens', group_into_chords=group_into_chords, time_signature_length=lambda t: Fraction(int(t[0]), int(t[1])) if t else None)
module('homr.simple_logging', eprint=lambda *words: said.append(' '.join(map(str, words))))
module('homr.transformer.vocabulary', EncodedSymbol=EncodedSymbol, is_lower_position=lambda p: p.startswith('lower'),
       is_upper_or_has_no_position=lambda p: not p.startswith('lower'))
decoder = types.SimpleNamespace(net=Net(), config=config(), fp16=False)
module('homr.staff_parsing_tromr', inference=types.SimpleNamespace(decoder=decoder))
reader = types.ModuleType('homr.measure_reader')
exec(homr_patch.MEASURE_READER, vars(reader))

# A staff: its measures, and how the decoder sees each: the rhythms (and how likely) of its 1st, 2nd... symbol, and where they
# are. After them comes the bar line; more notes than are there, or a bar line before, are never likely.
STAFFS = []
# (number: the sign read over the first note is a number, and printed_signs.py took it out)
def staff(*measures, unit=10.0, number=False):
    def read(history):
        measure, at = 0, 0
        for word in history:
            measure, at = (measure + 1, 0) if word in ('barline', 'repeatEnd') else (measure, at + 1)
        if measure >= len(measures): return {'EOS': 1.0}, '.', 1000
        seen = measures[measure]
        x = 200 * measure + 20 * min(at, len(seen))
        return (seen[at], PITCHES[2 + at % 4], x) if at < len(seen) else ({'barline': 0.98, 'note_4': 0.001}, '.', x)
    STAFFS.append(read)
    context = np.full((1, 4, 8), float(len(STAFFS) - 1), dtype=np.float32)
    state = reader.StaffReader(sys.modules['homr.staff_parsing_tromr'].inference, context)
    (now, last), read_symbols, steps = state.start(), [], []
    while True: # (as homr reads it: the likeliest symbol, step after step)
        scores, looks, now = state.step(now, last)
        last = tuple(int(s.argmax()) for s in scores)
        steps.append((last, sum(float(s.max()) for s in scores[:4]), scores[0], looks))
        if last[0] == 2: break
        symbol = state.symbol(last, looks)
        symbol.melodraft_step = len(read_symbols)
        read_symbols.append(symbol)
    reading = reader.Reading(context, read_symbols, steps, [v.numpy() for v in now.own], None, types.SimpleNamespace(is_grandstaff=False, average_unit_size=unit), lambda p: (p[0] * 2, p[1] * 2))
    for symbol in read_symbols: symbol.melodraft_of = reading
    reading.result = [s for s in read_symbols if not (number and s.rhythm == 'voltaStart')]
    return reading
sure = lambda *words: [{'note_1': 0.001, 'note_2': 0.001, w: 0.97} for w in words]
# (lines: the staffs are one after the other, and what ends a line comes after its last bar line)
def look(readings, times, signature=None, lines=False):
    del said[:]
    voices = [[*([EncodedSymbol(signature)] if signature else []), *r.result] for r in readings]
    if lines:
        ends = []
        for r in readings:
            end = EncodedSymbol('voltaStop')
            end.melodraft_step, end.melodraft_of = 99, r
            ends.append(end)
        voices = [[s for voice, end in zip(voices, ends) for s in (*voice, end, EncodedSymbol('newline'))]]
    before = [[s.rhythm for s in r.result] for r in readings]
    changed = reader.complete_measures(voices, times)
    after = [' '.join(s.rhythm.replace('note_', '') for s in r.result) for r in readings]
    new = [s for r in readings for s in r.result if hasattr(s, 'image_coordinates')]
    return {'changed': changed, 'after': after, 'said': said[:], 'same': before == [[s.rhythm for s in r.result] for r in readings],
            'places': [s.image_coordinates for s in new], 'pitches': [s.pitch for s in new], 'sure': [s.melodraft_sure[0] for s in new],
            'freed': all(r.context is None for r in readings)}
full, eight = sure(*['note_4'] * 4), {'note_8': 0.97, 'note_16': 0.01}
doubt = {'note_16': 0.7, 'note_8': 0.29}
short = [eight, eight, doubt, doubt, eight, eight, eight, eight] # (two of eight eighths read as sixteenths)
lost = [{'voltaStart': 0.6, 'note_4': 0.39}, *sure(*['note_4'] * 3)] # (a number printed over the first note)
four, three = [('4', '4')], sure(*['note_4'] * 3)
five = [*full, {'note_4': 0.9, 'barline': 0.09}] # (its bar line is 20 after where it would be with four)
result = {
    'sixteenths': look([staff(full, short, full)], four),
    'first note': look([staff(full, lost, full, number=True)], four),
    'sixteenths under a number': look([staff(full, [*sure('voltaStart'), *short], full, number=True)], four),
    'sixteenths under an ending': look([staff(full, [*sure('voltaStart'), *short], full)], four),
    'first note under an ending': look([staff(full, lost, full)], four),
    'the next line': look([staff(full, full), staff(short, full)], four, lines=True),
    'signature': look([staff(full, short, full)], None, 'timeSignature4/4'),
    'no signature': look([staff(full, full, short, full, full)], None),
    'no signature, few measures': look([staff(full, short, full)], None),
    'pickup': look([staff(sure('note_4'), full, full)], four),
    'cut by a repeat': look([staff(full, sure('note_4', 'note_4'), sure('note_2'), full)], four),
    'odd on the page': look([staff(full, sure('note_4', 'note_4', 'note_4'), full)], four),
    'the bar line elsewhere': look([staff(full, five, full, unit=3.0)], four),
    'the bar line a little off': look([staff(full, five, full, unit=5.0)], four),
    'another part has it so': look([staff(full, short, full), staff(full, sure('note_2', 'note_4', 'note_8'), full)], four * 2),
    'another part is full': look([staff(full, short, full), staff(full, full, full)], four * 2),
    'the time is wrong': look([staff(sure('note_4', 'note_4', 'note_4'), short, sure('note_4', 'note_4', 'note_4'))], four),
    'filled only by a sign': look([staff(three, [{'note_2': 0.6, 'voltaStart': 0.39}, *three], three)], [('3', '4')]),
    'filled without two notes': look([staff(full, [*sure('note_4', 'note_4', 'note_4', 'note_4'), {'note_8': 0.6, 'barline': 0.39}, *sure('note_8')], full)], four),
    'filled without one note': look([staff(full, [*sure('note_4', 'note_4', 'note_4', 'note_4'), {'note_8': 0.6, 'barline': 0.39}], full)], four),
    'a whole rest': look([staff(full, sure('rest_1'), full)], [('3', '4')]),
}
reader.PAGE_STEPS = 0
result['no steps left'] = look([staff(full, short, full)], four)
print(json.dumps(result))
`;

const python = process.platform === 'win32' ? 'python' : 'python3';
// (a computer without Python or NumPy skips these)
const missing = spawnSync(python, ['-c', 'import numpy']).status !== 0;

interface Looked {
  changed: boolean;
  after: string[];
  said: string[];
  same: boolean;
  places: [number, number][];
  pitches: string[];
  sure: number[];
  freed: boolean;
}

describe.skipIf(missing)('homr: the measures which do not fill their time, read again (L42)', () => {
  const read = missing
    ? ({} as Record<string, Looked>)
    : (JSON.parse(execFileSync(python, ['-c', SCRIPT], { encoding: 'utf8', maxBuffer: 1e7 })) as Record<string, Looked>);
  const full = '4 4 4 4 barline';

  it('eighths read as sixteenths are eighths again, and the other measures stay', () => {
    expect(read.sixteenths.after).toEqual([`${full} 8 8 8 8 8 8 8 8 barline ${full}`]);
    expect(read.sixteenths.changed).toBe(true);
    expect(read.sixteenths.said[0]).toContain('do not fill their time: 1 - read again to fill it: 1');
  });

  it('a first note lost under a number read as a sign is there again', () => {
    expect(read['first note'].after).toEqual([`${full} ${full} ${full}`]);
  });

  it('a sign which is on the page is not lost to a note, and a number does not come back as a sign', () => {
    expect(read['sixteenths under a number'].after).toEqual(read.sixteenths.after);
    expect(read['sixteenths under an ending'].after).toEqual([`${full} voltaStart 8 8 8 8 8 8 8 8 barline ${full}`]);
    expect(read['first note under an ending'].same).toBe(true);
  });

  it('the first measure of a line is read again too, whatever ends the line before', () => {
    expect(read['the next line'].after).toEqual([`${full} ${full}`, `8 8 8 8 8 8 8 8 barline ${full}`]);
  });

  it('the notes read again say what homr says of the others: the pitch, the place on the page and how sure it was', () => {
    const { places, pitches, sure } = read.sixteenths;
    expect(pitches).toEqual(['C4', 'D4', 'E4', 'F4', 'C4', 'D4', 'E4', 'F4']);
    expect(places).toEqual([0, 1, 2, 3, 4, 5, 6, 7].map((i) => [2 * (200 + 20 * i), 120]));
    expect(sure[0]).toBeCloseTo(1, 1);
    expect(sure[2]).toBeLessThan(0.4);
  });

  it('the time is the signature of the page, or of the page before, or the length of most measures', () => {
    expect(read.signature.after).toEqual(read.sixteenths.after);
    expect(read['no signature'].after).toEqual([`${full} ${full} 8 8 8 8 8 8 8 8 barline ${full} ${full}`]);
    expect(read['no signature, few measures'].same).toBe(true);
    expect(read['the time is wrong'].same).toBe(true);
  });

  it('a measure which is short or long on the page stays as it was read', () => {
    for (const name of ['pickup', 'cut by a repeat', 'odd on the page', 'the bar line elsewhere', 'filled only by a sign', 'a whole rest']) {
      expect(read[name].same, name).toBe(true);
      expect(read[name].changed, name).toBe(false);
    }
  });

  it('the same bar line may be seen a few staff spaces away', () => {
    expect(read['the bar line a little off'].after).toEqual([`${full} ${full} ${full}`]);
  });

  it('a reading which fills the time by leaving notes out is not taken, but for one', () => {
    expect(read['filled without two notes'].same).toBe(true);
    expect(read['filled without one note'].after).toEqual([`${full} ${full} ${full}`]);
  });

  it('what another part has at the same place counts', () => {
    expect(read['another part has it so'].same).toBe(true);
    expect(read['another part is full'].after[0]).toBe(`${full} 8 8 8 8 8 8 8 8 barline ${full}`);
  });

  it('a page has a limit of steps, and what the staffs kept is let go', () => {
    expect(read['no steps left'].same).toBe(true);
    for (const [name, { freed }] of Object.entries(read)) expect(freed, name).toBe(true);
  });
});
