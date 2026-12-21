# Item L23k3: the validation set's files, from l23k3_corpus.py's pieces.json:
#   python -I tools/leve/conversao/l23k3_synth.py <pieces.json> <out folder>
# For each piece, <out>/<name>/ref.mid (the score: its time signature and tempo; l23k-midi2xml.mjs makes the reference
# MusicXML from it), audio.wav (16 kHz, a plain additive synthesizer with a decaying tone) and est.mid (the notes in
# seconds at 120 BPM, as MT3 writes them, with 15 ms of jitter: a transcription that is right, so only the beats and
# the meter are measured). l23k_beats.py <audio.wav> <est.mid> <out.mid>, l23k-midi2xml.mjs and evalxml.py then give
# the note by measure.
import json, os, sys
import numpy as np, mido, soundfile

pieces = json.load(open(sys.argv[1]))
out = sys.argv[2]
SR = 16000
rng = np.random.default_rng(3)


def write_ref(p, path, ppq=480):
    mf = mido.MidiFile(ticks_per_beat=ppq)
    tr = mido.MidiTrack(); mf.tracks.append(tr)
    ev = [(0, mido.MetaMessage('time_signature', numerator=p['sig'][0], denominator=p['sig'][1])),
          (0, mido.MetaMessage('set_tempo', tempo=int(60e6 / p['qpm']))), (0, mido.Message('program_change', program=0))]
    for o, d, pitch in p['notes']:
        ev.append((int(round(o * ppq)), mido.Message('note_on', note=pitch, velocity=80)))
        ev.append((int(round((o + d) * ppq)), mido.Message('note_off', note=pitch, velocity=0)))
    ev.sort(key=lambda e: (e[0], e[1].type == 'note_on'))
    now = 0
    for t, m in ev:
        tr.append(m.copy(time=t - now)); now = t
    mf.save(path)


def write_est(notes_sec, path, ppq=220):
    mf = mido.MidiFile(ticks_per_beat=ppq)
    tr = mido.MidiTrack(); mf.tracks.append(tr)
    ev = [(0, mido.MetaMessage('set_tempo', tempo=500000)), (0, mido.Message('program_change', program=0))]
    for s, e, pitch in notes_sec:
        ev.append((int(round(s * 2 * ppq)), mido.Message('note_on', note=pitch, velocity=100)))
        ev.append((int(round(e * 2 * ppq)), mido.Message('note_off', note=pitch, velocity=0)))
    ev.sort(key=lambda e: (e[0], e[1].type == 'note_on'))
    now = 0
    for t, m in ev:
        tr.append(m.copy(time=t - now)); now = t
    mf.save(path)


for p in pieces:
    d = os.path.join(out, p['name']); os.makedirs(d, exist_ok=True)
    write_ref(p, os.path.join(d, 'ref.mid'))
    spq = 60.0 / p['qpm']
    notes = [(o * spq, (o + du) * spq, pitch) for o, du, pitch in p['notes']]
    lead = 0.5
    total = max(e for _, e, _ in notes) + lead + 1.0
    y = np.zeros(int(total * SR))
    for s, e, pitch in notes:
        f0 = 440 * 2 ** ((pitch - 69) / 12)
        n = int((e - s + 0.03) * SR)
        t = np.arange(n) / SR
        env = np.minimum(1, t / 0.005) * np.exp(-t / 0.5)
        env[-int(0.03 * SR):] *= np.linspace(1, 0, int(0.03 * SR))
        tone = sum(np.sin(2 * np.pi * f0 * k * t) / k for k in range(1, 6) if f0 * k < SR / 2)
        i = int((s + lead) * SR)
        y[i:i + n] += rng.uniform(0.5, 1.0) * env * tone
    y = y / (np.max(np.abs(y)) + 1e-9) * 0.8 + rng.normal(0, 1e-4, len(y))
    soundfile.write(os.path.join(d, 'audio.wav'), y.astype(np.float32), SR)
    est = [(s + lead + rng.normal(0, 0.015), e + lead - 0.02 + rng.normal(0, 0.015), pitch) for s, e, pitch in notes]
    est = [(max(0, s), max(s + 0.03, e), pitch) for s, e, pitch in est]
    write_est(est, os.path.join(d, 'est.mid'))
    print(p['name'], p['sig'], p['qpm'], len(notes), round(total, 1))
