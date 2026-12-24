# Item L23k (a) and (b), in Dockerfile.l23k's container: the service's MT3 (servico/mt3_run.py, mounted in /tools) on
# each audio as it is, or with Demucs (htdemucs, MIT) first: the audio split into drums, bass, other and vocals, MT3 on
# each part that is not silent (not the drums: MT3's drum notes are not counted by the measures), and the notes of all
# parts in one MIDI, its instruments merged as the service does. Writes <out>/<name>.mid and <out>/<name>.json (the
# seconds of each step and the process' memory peak).
#   python /tools/l23k_demucs.py plain|demucs <out folder> <audio> [...] [--threads=2]
import json
import os
import resource
import sys
import time

sys.path.insert(0, '/tools/servico')
import mt3_run  # noqa: E402

args = [a for a in sys.argv[1:] if not a.startswith('--')]
threads = int(next((a.split('=')[1] for a in sys.argv[1:] if a.startswith('--threads=')), 2))
mode, out, audios = args[0], args[1], args[2:]
os.makedirs(out, exist_ok=True)
transcriber = mt3_run.Transcriber(threads)
separator = None
if mode == 'demucs':
    import torch
    from demucs.apply import apply_model
    from demucs.pretrained import get_model

    torch.set_num_threads(threads)
    separator = get_model('htdemucs')
    separator.eval()


def peak_mb():
    return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024


for path in audios:
    import librosa
    import numpy as np

    name = os.path.splitext(os.path.basename(path))[0]
    info = {'audio': name, 'mode': mode}
    began = time.perf_counter()
    if mode == 'plain':
        ns = transcriber.transcribe(mt3_run.load_audio(path))
    else:
        import torch

        stereo, sr = librosa.load(path, sr=separator.samplerate, mono=False)
        if stereo.ndim == 1:
            stereo = np.stack([stereo, stereo])
        wav = torch.from_numpy(stereo)
        ref = wav.mean(0)
        wav = (wav - ref.mean()) / ref.std()
        with torch.no_grad():
            sources = apply_model(separator, wav[None], device='cpu', split=True, overlap=0.25, progress=False)[0]
        sources = sources * ref.std() + ref.mean()
        info['demucs_s'] = round(time.perf_counter() - began, 1)
        whole = float(np.sqrt(np.mean(stereo ** 2)))
        ns = None
        info['parts'] = {}
        for source, part in zip(separator.sources, sources):
            mono = part.mean(0).numpy()
            level = float(np.sqrt(np.mean(mono ** 2)))
            info['parts'][source] = round(20 * np.log10(level / whole + 1e-12), 1)
            # A part 30 dB under the whole is what the others left in it; drums are not pitched.
            if source == 'drums' or level < whole * 10 ** (-30 / 20):
                continue
            part_ns = transcriber.transcribe(librosa.resample(mono, orig_sr=separator.samplerate, target_sr=16000))
            if ns is None:
                ns = part_ns
            else:
                for n in part_ns.notes:
                    ns.notes.add().CopyFrom(n)
                ns.total_time = max(ns.total_time, part_ns.total_time)
    info['seconds'] = round(time.perf_counter() - began, 1)
    info['peak_mb'] = round(peak_mb())
    if ns is not None and ns.notes:
        mt3_run.write_midi(ns, os.path.join(out, name + '.mid'))
    info['notes'] = len(ns.notes) if ns is not None else 0
    json.dump(info, open(os.path.join(out, name + '.json'), 'w'))
    print(json.dumps(info), flush=True)
