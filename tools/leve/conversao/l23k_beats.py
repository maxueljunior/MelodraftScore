# Item L23k (c): the notes on the beat and in the measure. Puts the notes of an MT3 MIDI on the beats of its audio, by the
# service's own code (servico/mt3_run.py: find_beats, on_beats), with the audio read as the service reads it (mono,
# 16 kHz; librosa here, ffmpeg and librosa there). l23k-midi2xml.mjs and evalxml.py then give the note by measure.
#   python -I tools/leve/conversao/l23k_beats.py <audio> <in.mid> <out.mid> [--grid=N] [--fixed=bpm]
# --grid=N: a quarter in N parts (the service: 2, eighths). --fixed=bpm, the control: a beat every 60/bpm seconds from 0
# instead of the beats of the audio.
import json
import os
import sys

import librosa
import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'servico'))
import mt3_run  # noqa: E402

args = [a for a in sys.argv[1:] if not a.startswith('--')]
opts = dict(a[2:].split('=', 1) for a in sys.argv[1:] if a.startswith('--') and '=' in a)
audio, _ = librosa.load(args[0], sr=16000, mono=True)
if 'fixed' in opts:
    beats = np.arange(0.0, len(audio) / 16000 + 1, 60.0 / float(opts['fixed']))
else:
    beats = mt3_run.find_beats(audio)
mt3_run.on_beats(args[1], args[2], beats, grid=int(opts.get('grid', mt3_run.BEAT_GRID)))
print(json.dumps({'beats': len(beats), 'tempo': round(60 / float(np.median(np.diff(beats))), 1) if len(beats) > 1 else None}))
