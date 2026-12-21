# Item L23k (b): solo voice, recorded. vocadito (Bittner et al., 2021; 40 excerpts of solo singing in 7 languages, each
# with the notes written by two annotators; CC BY 4.0, zenodo.org/records/5578807) against the MIDI of each system, with
# the measure of the analysis (evalnotes.py: same pitch within 50 cents, start within 50 ms) and, as evalbest.py, 100 ms.
# The note of a track is the mean of its F1 against the two annotators; the note of a system, the mean over the tracks.
#   python -I tools/leve/conversao/l23k_voz.py <vocadito folder> <system>=<folder of vocadito_N.mid> ...
import csv
import json
import os
import sys

import mir_eval
import numpy as np
import pretty_midi


def reference(path):
    iv, p = [], []
    with open(path) as f:
        for row in csv.reader(f):
            if len(row) < 3 or not row[0].strip():
                continue
            start, hz, dur = float(row[0]), float(row[1]), float(row[2])
            if hz > 0 and dur > 0:
                iv.append([start, start + dur]); p.append(hz)
    return np.array(iv).reshape(-1, 2), np.array(p)


def estimate(path):
    iv, p = [], []
    for inst in pretty_midi.PrettyMIDI(path).instruments:
        if inst.is_drum:
            continue
        for n in inst.notes:
            if n.end - n.start >= 0.02:
                iv.append([n.start, n.end]); p.append(pretty_midi.note_number_to_hz(n.pitch))
    return np.array(iv).reshape(-1, 2), np.array(p)


def f1(ref, est, onset):
    if not len(est[1]):
        return 0.0
    return mir_eval.transcription.precision_recall_f1_overlap(ref[0], ref[1], est[0], est[1], onset_tolerance=onset,
                                                              offset_ratio=None)[2]


folder = sys.argv[1]
systems = dict(a.split('=', 1) for a in sys.argv[2:])
tracks = sorted({int(n.split('_')[1].split('.')[0]) for n in os.listdir(os.path.join(folder, 'Audio')) if n.endswith('.wav')})
result = {}
for system, out in systems.items():
    rows = []
    for t in tracks:
        midi = os.path.join(out, f'vocadito_{t}.mid')
        est = estimate(midi) if os.path.exists(midi) else (np.zeros((0, 2)), np.zeros(0))
        refs = [reference(os.path.join(folder, 'Annotations', 'Notes', f'vocadito_{t}_notes{a}.csv')) for a in ('A1', 'A2')]
        rows.append([np.mean([f1(r, est, 0.05) for r in refs]), np.mean([f1(r, est, 0.1) for r in refs])])
    rows = np.array(rows)
    result[system] = {'tracks': len(tracks), 'onset_F1': round(float(rows[:, 0].mean()), 3),
                      'onset_F1_100ms': round(float(rows[:, 1].mean()), 3),
                      'per_track': [round(float(x), 3) for x in rows[:, 0]]}
    print(json.dumps({system: {k: v for k, v in result[system].items() if k != 'per_track'}}), flush=True)
json.dump(result, open(os.path.join(os.path.dirname(os.path.abspath(folder)), 'voz.json'), 'w'), indent=1)
