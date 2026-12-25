# Item L40: ROSVOT (Li et al., ACL 2024; code MIT, weights without a license of their own: docs/LEVE-REGISTRO.md, L40)
# on audio files of a solo voice, for the comparison with Basic Pitch (l40_voz.py). It is its own `inference/rosvot.py
# -p <file>`, with its defaults (its own word boundaries, thresholds 0.85 and 0.5), on the processor: the original asks
# for a graphics card in two places, replaced here in memory; the weights are read as data only (weights_only).
#   cd <ROSVOT's source, with checkpoints/>; PYTHONPATH=. python l40_rosvot.py <out folder> <audio> ...
# Besides what the service's Python has, ROSVOT and STARS ask for: matplotlib, scikit-image, torchmetrics, webrtcvad,
# pyloudnorm, tensorboardX, praat-parselmouth, textgrid, torchaudio 2.5.1 and pyworld (only imported: an empty file does).
# Writes <out>/<name>.mid (basicpitch_run.write_midi: one voice track) and one line for each file, as l40_game.py.
import json
import os
import resource
import sys
import time

import librosa
import pretty_midi
import torch

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'servico'))
import basicpitch_run  # noqa: E402

out, files = os.path.abspath(sys.argv[1]), sys.argv[2:]
torch.set_num_threads(2)
load = torch.load
torch.load = lambda *a, **k: load(*a, **{**k, 'weights_only': True})
code = open('inference/rosvot.py', encoding='utf-8').read()
for before, after in (('torch.device(f"cuda:{int(rank)}")', "torch.device('cpu')"), ('move_to_cuda(batch, int(rank))', 'batch')):
    assert code.count(before) == 1, before
    code = code.replace(before, after)
rosvot = {'__name__': 'rosvot'}
exec(compile(code, 'inference/rosvot.py', 'exec'), rosvot)
os.makedirs(out, exist_ok=True)
for audio in files:
    name = os.path.splitext(os.path.basename(audio))[0]
    work = f'/tmp/rosvot/{name}'
    sys.argv = ['rosvot.py', '-o', work, '-p', audio, '--no_save_every_npy', '--no_save_final_npy']
    t = time.time()
    rosvot['RosvotInfer'](num_gpus=1).run()
    took = time.time() - t
    notes = []
    if os.path.exists(f'{work}/midi/output.mid'):
        notes = sorted((n.start, n.end, n.pitch, 0.6) for i in pretty_midi.PrettyMIDI(f'{work}/midi/output.mid').instruments for n in i.notes)
    json.dump({'notes': notes}, open(os.path.join(out, f'{name}.notes.json'), 'w'))
    basicpitch_run.write_midi(notes, os.path.join(out, f'{name}.mid'))
    print(name, len(notes), 'notes', round(librosa.get_duration(path=audio), 1), 's of audio', round(took, 2), 's',
          resource.getrusage(resource.RUSAGE_SELF).ru_maxrss // 1024, 'MB', flush=True)
