# Item L23f: the notes of a tab's recording, put on the time of the WAV the tab played.
#   python -I tools/leve/conversao/tabrec_align.py <played.wav> <recorded.wav> <reference.mid> <recorded.mid> <file.mid>
# The recording starts a quarter of a second before the first sound (leve/src/tabRecorder.ts), after whatever wait the
# tab had, and a moment the capture gave nothing (a run of zeros) moves the rest later: each note of the recording is
# moved back by the offset at its time. Then, as evalnotes.py (onset within 50 ms): the recording's notes against the
# desktop's MIDI, and against the notes of the same WAV converted as a file (two runs of the same converter).
import json, sys
from math import gcd
import numpy as np, pretty_midi, mir_eval, soundfile as sf
from scipy.signal import correlate, resample_poly

def mono(path):
    data, rate = sf.read(path, dtype="float32", always_2d=True)
    return data.mean(axis=1), rate

played, played_rate = mono(sys.argv[1])
recorded, rate = mono(sys.argv[2])
g = gcd(rate, played_rate)
played = resample_poly(played, rate // g, played_rate // g).astype(np.float32)

# The gaps: runs of exact zeros of 5 ms or more, after the first sound
first = int(np.argmax(np.abs(recorded) >= 0.002))
zero = np.concatenate([[0], (recorded[first:] == 0).astype(np.int8), [0]])
edges = np.diff(zero)
gaps = [((first + s) / rate, (e - s) / rate) for s, e in zip(np.where(edges == 1)[0], np.where(edges == -1)[0]) if e - s >= rate * 0.005]

# The offset (the recording's sample m is the WAV's m + lag): from the first sound of each, made exact by their
# cross-correlation over the first 10 s; each gap then moves what follows it later (the capture's zeros push the sound
# on, nothing of it is lost). Each window of 5 s then finds by cross-correlation how far off that it is, within 50 ms.
est = int(np.argmax(np.abs(played) >= 0.002)) - first
span = 10 * rate
lo = max(0, first + est - rate // 10)
c = correlate(played[lo : first + est + span + rate // 10], recorded[first : first + span], mode="valid", method="fft")
lag0 = lo + int(np.argmax(c)) - first
model_at = lambda t: (lag0 - sum(d for at, d in gaps if at < t) * rate) / rate
WINDOW = 5 * rate
checked = []
for start in range(first, len(recorded) - WINDOW, WINDOW):
    piece = recorded[start : start + WINDOW]
    model = int(round(model_at(start / rate + 2.5) * rate))
    lo = max(0, start + model - rate // 20)
    c = correlate(played[lo : start + model + WINDOW + rate // 20], piece, mode="valid", method="fft")
    checked.append((lo + int(np.argmax(c)) - start - model) / rate)
# (each note moved by its window's offset: the model, and what the window found off it, the clock's slips)
lag_at = lambda t: model_at(t) + checked[min(len(checked) - 1, max(0, int(t * rate - first) // WINDOW))]

def notes(path, shift=None):
    m = pretty_midi.PrettyMIDI(path)
    iv, p = [], []
    for inst in m.instruments:
        if inst.is_drum:
            continue
        for n in inst.notes:
            if n.end - n.start < 0.02:
                continue
            d = shift(n.start) if callable(shift) else (shift or 0.0)
            start = max(0.0, n.start + d)
            iv.append([start, max(start + 0.001, n.end + d)]); p.append(pretty_midi.note_number_to_hz(n.pitch))
    return np.array(iv).reshape(-1, 2), np.array(p)

def score(ref, est):
    P, R, F, _ = mir_eval.transcription.precision_recall_f1_overlap(*ref, *est, onset_tolerance=0.05, offset_ratio=None)
    return {"P": round(P, 3), "R": round(R, 3), "F1": round(F, 3)}

reference = notes(sys.argv[3])
# (the desktop's onsets and the converter's sit near the 50 ms edge: 10 ms more or less moves the brass from 43% to 61%;
# so each is also given at its best shift, from -60 to 60 ms in steps of 5, the same for both)
best = lambda path, base: max(((score(reference, notes(path, (lambda t, d=d / 1000: base(t) + d))), d) for d in range(-60, 61, 5)), key=lambda r: r[0]["F1"])
rec = notes(sys.argv[4], lag_at)
fil = notes(sys.argv[5])
print(json.dumps({
    "lag_s": round(lag0 / rate, 4),
    "window_off_model_ms": [round(min(checked) * 1000, 1), round(max(checked) * 1000, 1)],
    "gaps": [[round(t, 3), round(d * 1000, 1)] for t, d in gaps],
    "recorded_vs_desktop": score(reference, rec),
    "file_vs_desktop": score(reference, fil),
    "recorded_vs_file": score(fil, rec),
    "best_shift": {k: {**v[0], "shift_ms": v[1]} for k, v in (("recorded", best(sys.argv[4], lag_at)), ("file", best(sys.argv[5], lambda t: 0.0)))},
    "notes": {"recorded": len(rec[1]), "file": len(fil[1]), "desktop": len(reference[1])},
}))
