# Item L40b: GAME (Generative Adaptive MIDI Extractor, OpenVPI, 2026, https://github.com/openvpi/GAME) writes down a solo
# voice for the service's "Voice", in place of Basic Pitch: 65.7% against 49.3% on vocadito's 40 recorded voices, and ahead
# on the five other sets too (docs/LEVE-REGISTRO.md, L40 and L40b). basicpitch_run.py calls it, and keeps Basic Pitch for
# when GAME is not there, fails or hears no note.
#
# Its code is MIT. Its weights are CC BY-NC-SA 4.0 (non-commercial): they are not in this repository, nor in the image; the
# service takes them from the project's own release, into a volume (game.mjs).
#
# The small model of release v1.0.3 in onnxruntime, with the steps and the defaults of its own `infer.py extract`: the
# audio at 44.1 kHz, cut where it is silent (Slicer), 8 sampling steps from t = 0, boundary threshold 0.2 and radius 2
# frames, presence threshold 0.2, no language given. Three things are ours:
#   - no part is longer than LONGEST seconds, cut at its quietest moment: a voice in a noisy room has no silence to cut at,
#     and the memory and the time grow with the length of a part (33 s in one part took 1.7 GB);
#   - SEED: the model draws at random, and the same recording gave other notes each time; now it always gives the same;
#   - a quiet recording is made louder first (louder): the cuts are by a fixed level, and one made far from the
#     microphone was all silence for them (vocadito at a hundredth of its level: no note at all; with this, 64.6%).
import json
import os

import numpy as np

STEPS = 8
LONGEST = 15
SEED = 0  # (the first one tried, not the best of many)
LOUD = 0.5  # of full scale
FILES = ('encoder', 'dur2bd', 'segmenter', 'bd2dur', 'estimator')


class Slicer:
    """Cuts a mono waveform where it is silent. From GAME's inference/slicer2.py, without what is not used here, and with
    the loudness of the frames taken a thousand at a time (10 minutes of audio: a peak of 703 MB, and 938 all at once).

    MIT License. Copyright (c) 2026 Team OpenVPI. Permission is hereby granted, free of charge, to any person obtaining a
    copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction,
    including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies
    of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
    The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
    Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED
    TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT
    OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE."""

    def __init__(self, rate, threshold=-40.0, min_length=1000, min_interval=200, hop=20, max_sil_kept=100):
        interval = rate * min_interval / 1000
        self.rate = rate
        self.threshold = 10 ** (threshold / 20.0)
        self.hop = round(rate * hop / 1000)
        self.window = min(round(interval), 4 * self.hop)
        self.min_length = round(rate * min_length / 1000 / self.hop)
        self.min_interval = round(interval / self.hop)
        self.kept = round(rate * max_sil_kept / 1000 / self.hop)

    def loudness(self, waveform):
        half = self.window // 2
        frames = np.lib.stride_tricks.sliding_window_view(np.pad(waveform, (half, half)), self.window)[::self.hop]
        return np.concatenate([np.sqrt(np.mean(np.abs(frames[i:i + 1000]) ** 2, axis=1)) for i in range(0, len(frames), 1000)])

    def slice(self, waveform):
        """(offset in seconds, samples) of each part."""
        if (len(waveform) + self.hop - 1) // self.hop <= self.min_length:
            return [(0.0, waveform)]
        rms, kept = self.loudness(waveform), self.kept
        quietest = lambda a, b: int(rms[a:b].argmin()) + a  # noqa: E731
        silences, since, clip = [], None, 0
        for i, level in enumerate(rms):
            if level < self.threshold:
                since = i if since is None else since
                continue
            if since is None:
                continue
            leading = since == 0 and i > kept
            middle = i - since >= self.min_interval and i - clip >= self.min_length
            if not leading and not middle:
                since = None
                continue
            if i - since <= kept:
                clip = quietest(since, i + 1)
                silences.append((0 if since == 0 else clip, clip))
            else:
                left, right = quietest(since, since + kept + 1), quietest(i - kept, i + 1)
                clip = right
                if i - since <= kept * 2:
                    between = quietest(i - kept, since + kept + 1)
                    if since != 0:
                        left, clip = min(left, between), max(right, between)
                silences.append((0 if since == 0 else left, clip))
            since = None
        total = len(rms)
        if since is not None and total - since >= self.min_interval:
            silences.append((quietest(since, min(total, since + kept) + 1), total + 1))
        if not silences:
            return [(0.0, waveform)]
        edges = [(0, silences[0][0])] + [(a[1], b[0]) for a, b in zip(silences, silences[1:])] + [(silences[-1][1], total)]
        return [(a * self.hop / self.rate, waveform[a * self.hop:b * self.hop]) for a, b in edges if b > a]


def shorter(parts, rate, longest=LONGEST):
    """The same parts, one longer than `longest` seconds cut at the quietest 50 ms of its second half."""
    window, most = rate // 20, int(longest * rate)
    out = []
    for offset, audio in parts:
        while len(audio) > most:
            later = audio[most // 2:most]
            power = np.add.reduceat(later ** 2, np.arange(0, len(later) - window + 1, window))
            cut = most // 2 + int(np.argmin(power)) * window + window // 2
            out.append((offset, audio[:cut]))
            offset, audio = offset + cut / rate, audio[cut:]
        out.append((offset, audio))
    return out


class Game:
    def __init__(self, folder, threads=2, seed=SEED):
        import onnxruntime

        options = onnxruntime.SessionOptions()
        options.intra_op_num_threads = threads
        options.enable_cpu_mem_arena = options.enable_mem_pattern = False  # (they only grow, with parts of many lengths)
        if seed is not None:
            onnxruntime.set_seed(seed)  # (before the models are opened: each takes its own from it then)
        with open(os.path.join(folder, 'config.json')) as f:
            self.rate = json.load(f)['samplerate']
        self.model = {name: onnxruntime.InferenceSession(os.path.join(folder, f'{name}.onnx'), options, providers=['CPUExecutionProvider'])
                      for name in FILES}

    def part(self, waveform):
        """(start, end, pitch) of each note, in seconds from the start of the part."""
        run = lambda name, **feeds: self.model[name].run(None, feeds)  # noqa: E731
        seconds = np.array([len(waveform) / self.rate], np.float32)
        x_seg, x_est, mask = run('encoder', waveform=waveform[None].astype(np.float32), duration=seconds)
        known, = run('dur2bd', durations=seconds[None], maskT=mask)
        bounds = known
        for i in range(STEPS):
            bounds, = run('segmenter', x_seg=x_seg, language=np.zeros(1, np.int64), known_boundaries=known, prev_boundaries=bounds,
                          t=np.array([i / STEPS], np.float32), maskT=mask, threshold=np.array(0.2, np.float32), radius=np.array(2, np.int64))
        durations, notes_mask = run('bd2dur', boundaries=bounds, maskT=mask)
        presence, scores = run('estimator', x_est=x_est, boundaries=bounds, maskT=mask, maskN=notes_mask, threshold=np.array(0.2, np.float32))
        ends = np.minimum(np.cumsum(durations[0]), seconds[0])
        starts = np.concatenate([[0.0], ends[:-1]])
        return [(float(a), float(b), float(p)) for a, b, p, on in zip(starts, ends, scores[0], presence[0]) if on and b > a]


def louder(waveform):
    """A recording whose loudest moment is below LOUD, brought up to it; any other, as it is."""
    peak = float(np.abs(waveform).max()) if len(waveform) else 0.0
    return waveform * (LOUD / peak) if 1e-6 < peak < LOUD else waveform



def transcribe(wav, folder, say=lambda **what: None):
    """(start, end, MIDI pitch, amplitude) of each note of the voice in the audio, in seconds."""
    import librosa

    game = Game(folder, int(os.environ.get('OMP_NUM_THREADS') or 2))
    waveform = louder(librosa.load(wav, sr=game.rate, mono=True)[0])
    total = max(1, round(len(waveform) / game.rate))
    out = []
    for offset, part in shorter(Slicer(game.rate).slice(waveform), game.rate):
        if len(part) < game.rate // 20:  # (less than 50 ms: nothing to hear)
            continue
        say(step='listen', done=int(offset), total=total)
        out += [(a + offset, b + offset, int(round(p)), 0.6) for a, b, p in game.part(part)]
    return sorted(out)
