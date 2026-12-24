# Item L23k (a): one more mix, as mix.py made L23h's (piano and brass): voices over an accompaniment, where Demucs has
# something to take apart (its "vocals"). Both audios at half, cut to the shorter one, and the answer: both MIDI.
#   python -I tools/leve/conversao/l23k_mix.py <ref folder> <a> <b> <out folder>     (a, b: names in ref, e.g. coral cordas)
import os
import sys

import numpy as np
import pretty_midi
import soundfile as sf

ref, a_name, b_name, out = sys.argv[1:5]
a, sr = sf.read(os.path.join(ref, a_name + '.wav'))
b, sr2 = sf.read(os.path.join(ref, b_name + '.wav'))
assert sr == sr2
n = min(len(a), len(b))
name = a_name + b_name
sf.write(os.path.join(out, name + '.wav'), 0.5 * a[:n] + 0.5 * b[:n], sr)
T = n / sr
midi = pretty_midi.PrettyMIDI()
for f in (a_name, b_name):
    for inst in pretty_midi.PrettyMIDI(os.path.join(ref, f + '.mid')).instruments:
        if inst.is_drum:
            continue
        ni = pretty_midi.Instrument(inst.program)
        ni.notes = [x for x in inst.notes if x.start < T - 0.5]
        midi.instruments.append(ni)
midi.write(os.path.join(out, name + '_ref.mid'))
print(name, 'seconds', round(T, 1))
