import numpy as np, soundfile as sf, pretty_midi
a, sr = sf.read('/ref/piano.wav'); b, sr2 = sf.read('/ref/metais.wav'); assert sr == sr2
n = min(len(a), len(b)); m = 0.5*a[:n] + 0.5*b[:n]; sf.write('/out/mix.wav', m, sr)
T = n/sr; out = pretty_midi.PrettyMIDI()
for f in ('/ref/piano.mid', '/ref/metais.mid'):
    for inst in pretty_midi.PrettyMIDI(f).instruments:
        if inst.is_drum: continue
        ni = pretty_midi.Instrument(inst.program)
        ni.notes = [x for x in inst.notes if x.start < T - 0.5]
        out.instruments.append(ni)
out.write('/out/mix_ref.mid'); print("mix seconds", round(T,1))
