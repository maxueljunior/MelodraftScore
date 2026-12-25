# Item L40: GAME (OpenVPI, 2026; code MIT, weights CC BY-NC-SA 4.0: docs/LEVE-REGISTRO.md, L40) on audio files of a solo
# voice, for the comparison with Basic Pitch (l40_voz.py). Its ONNX models (release v1.0.3) in onnxruntime, with the
# steps and the defaults of its own `infer.py extract`: the audio at 44.1 kHz, cut where it is silent (its slicer2.py),
# 8 sampling steps from t = 0, boundary threshold 0.2 and radius 2 frames, presence threshold 0.2, no language given.
#   python l40_game.py <folder of the model> <slicer2.py> <out folder> <audio> ... [--steps=8] [--threads=2] [--longest=0]
# --longest=15: no part longer than 15 s, cut at its quietest moment (not GAME's own: a voice in a noisy room has no
# silence to cut at, and the memory and the time grow with the length of a part: 33 s in one part took 1.7 GB).
# Writes <out>/<name>.mid (basicpitch_run.write_midi: one voice track) and <name>.notes.json, with GAME's own pitches
# (fractions of a semitone), and one line for each file: seconds of audio, seconds taken, and the peak memory so far.
import importlib.util
import json
import os
import resource
import sys
import time

import librosa
import numpy as np
import onnxruntime

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'servico'))
import basicpitch_run  # noqa: E402


class Game:
    def __init__(self, folder, slicer, threads=2):
        options = onnxruntime.SessionOptions()
        options.intra_op_num_threads = threads
        options.enable_cpu_mem_arena = options.enable_mem_pattern = False  # (they only grow, with parts of many lengths)
        self.config = json.load(open(os.path.join(folder, 'config.json')))
        self.rate = self.config['samplerate']
        self.run = {name: onnxruntime.InferenceSession(os.path.join(folder, f'{name}.onnx'), options, providers=['CPUExecutionProvider'])
                    for name in ('encoder', 'dur2bd', 'segmenter', 'bd2dur', 'estimator')}
        spec = importlib.util.spec_from_file_location('slicer2', slicer)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        self.slicer = module.Slicer(sr=self.rate, threshold=-40., min_length=1000, min_interval=200, max_sil_kept=100)

    def chunk(self, waveform, steps):
        """(start, end, pitch, 1.0) of each note, in seconds from the start of the chunk."""
        run = {k: (lambda feeds, s=v: s.run(None, feeds)) for k, v in self.run.items()}
        seconds = np.array([len(waveform) / self.rate], np.float32)
        x_seg, x_est, mask = run['encoder']({'waveform': waveform[None].astype(np.float32), 'duration': seconds})
        known, = run['dur2bd']({'durations': seconds[None], 'maskT': mask})
        bounds = known
        for i in range(steps):
            bounds, = run['segmenter']({'x_seg': x_seg, 'language': np.zeros(1, np.int64), 'known_boundaries': known,
                                        'prev_boundaries': bounds, 't': np.array([i / steps], np.float32), 'maskT': mask,
                                        'threshold': np.array(0.2, np.float32), 'radius': np.array(2, np.int64)})
        durations, notes_mask = run['bd2dur']({'boundaries': bounds, 'maskT': mask})
        presence, scores = run['estimator']({'x_est': x_est, 'boundaries': bounds, 'maskT': mask, 'maskN': notes_mask,
                                             'threshold': np.array(0.2, np.float32)})
        ends = np.minimum(np.cumsum(durations[0]), seconds[0])
        starts = np.concatenate([[0.0], ends[:-1]])
        return [(float(a), float(b), float(p), 1.0) for a, b, p, on in zip(starts, ends, scores[0], presence[0]) if on and b > a]

    def parts(self, waveform, longest):
        """The slicer's parts; one longer than `longest` seconds is cut at the quietest 50 ms of its second half."""
        window = self.rate // 20
        for part in self.slicer.slice(waveform):
            audio, offset, most = part['waveform'], part['offset'], int(longest * self.rate)
            while most and len(audio) > most:
                later = audio[most // 2:most]
                power = np.add.reduceat(later ** 2, np.arange(0, len(later) - window + 1, window))
                cut = most // 2 + int(np.argmin(power)) * window + window // 2
                yield {'waveform': audio[:cut], 'offset': offset}
                audio, offset = audio[cut:], offset + cut / self.rate
            yield {'waveform': audio, 'offset': offset}

    def __call__(self, audio, steps=8, longest=0):
        waveform, _ = librosa.load(audio, sr=self.rate, mono=True)
        out = []
        for part in self.parts(waveform, longest):
            if len(part['waveform']) < self.rate // 20:  # (less than 50 ms: nothing to hear)
                continue
            out += [(a + part['offset'], b + part['offset'], p, v) for a, b, p, v in self.chunk(part['waveform'], steps)]
        return sorted(out), len(waveform) / self.rate


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    options = {'steps': 8, 'threads': 2, 'longest': 0, **{a[2:].split('=')[0]: int(a.split('=')[1]) for a in sys.argv if a.startswith('--')}}
    game = Game(args[0], args[1], options['threads'])
    os.makedirs(args[2], exist_ok=True)
    for audio in args[3:]:
        name = os.path.splitext(os.path.basename(audio))[0]
        t = time.time()
        notes, seconds = game(audio, options['steps'], options['longest'])
        took = time.time() - t
        json.dump({'notes': notes}, open(os.path.join(args[2], f'{name}.notes.json'), 'w'))
        basicpitch_run.write_midi([(a, b, int(round(p)), 0.6) for a, b, p, _ in notes], os.path.join(args[2], f'{name}.mid'))
        print(name, len(notes), 'notes', round(seconds, 1), 's of audio', round(took, 2), 's', resource.getrusage(resource.RUSAGE_SELF).ru_maxrss // 1024, 'MB', flush=True)
