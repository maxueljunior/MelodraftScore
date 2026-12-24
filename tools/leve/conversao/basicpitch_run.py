# Item L23e: Basic Pitch 0.4.0 (Spotify, Apache-2.0) outside the browser, with its ONNX model (the one the app serves,
# leve/src/convert/basic-pitch.onnx) and its own defaults, as `basic-pitch <out> <audio>` runs it. Writes, for each audio:
#   <name>.mid         its MIDI (evalnotes.py gives the note against the app's MIDI)
#   <name>.notes.json  its notes (start s, end s, MIDI pitch, amplitude), and the seconds it took
#   <name>.f32         the samples it read (librosa, 22050 Hz, mono, float32), so the browser can be given the same ones
#   python -I tools/leve/conversao/basicpitch_run.py <out folder> <audio.wav> [...]
# Environment: .cache/conversao/pyt (docs/LEVE-REGISTRO.md, L23a) with `pip install --no-deps basic-pitch==0.4.0` and
# `pip install librosa "resampy<0.4.3" scikit-learn` (TensorFlow has no build for this Python: the ONNX model runs).
import json
import os
import sys
import time

import librosa
import numpy as np
from basic_pitch import ICASSP_2022_MODEL_PATH
from basic_pitch.constants import AUDIO_SAMPLE_RATE
from basic_pitch.inference import Model, predict

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
assert str(ICASSP_2022_MODEL_PATH).endswith('.onnx'), ICASSP_2022_MODEL_PATH
model = Model(ICASSP_2022_MODEL_PATH)
for audio in sys.argv[2:]:
    name = os.path.splitext(os.path.basename(audio))[0]
    began = time.perf_counter()
    _, midi, notes = predict(audio, model)
    seconds = time.perf_counter() - began
    midi.write(os.path.join(out, f'{name}.mid'))
    samples, _ = librosa.load(audio, sr=AUDIO_SAMPLE_RATE, mono=True)
    samples.astype(np.float32).tofile(os.path.join(out, f'{name}.f32'))
    with open(os.path.join(out, f'{name}.notes.json'), 'w') as f:
        json.dump({'seconds': seconds, 'audio_seconds': len(samples) / AUDIO_SAMPLE_RATE,
                   'notes': [[float(s), float(e), int(p), float(a)] for s, e, p, a, _ in notes]}, f)
    print(name, f'{len(notes)} notes in {seconds:.1f} s for {len(samples) / AUDIO_SAMPLE_RATE:.1f} s of audio', flush=True)
