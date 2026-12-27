# Item L34: where the beats of an audio file are, by Beat This! (Francesco Foscarin, Jan Schlüter and Gerhard Widmer, ISMIR 2024),
# for the audio programs of the service, and the notes of their MIDI put on them (rhythm.py). For which of them, the service
# says (BEATS_FOR in config.mjs): it gives the weights to those only.
#   /opt/mt3/bin/python beats.py <audio> <scores.npy>
# writes how much the network thinks of each 20 ms that a beat is there, and that a bar line is (L23k5). It is a program of its
# own, in MT3's environment: Transkun's has not what it needs, and when it fails, or its memory ends, the score is still there.
#
# The code is github.com/CPJKU/beat_this, commit b95c8ab (MIT), in BEATS_SRC, and the weights its "final0" checkpoint, which are
# MIT too since that commit (its README, "License"). Of its inference.py, the audio is read here by the service's own reader,
# and its spectrogram made without torchaudio, which this environment has not: the same numbers (l34_ritmo.py, "same").
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.environ.get('BEATS_SRC', '/opt/beats/src')
WEIGHTS = os.environ.get('BEATS_WEIGHTS')  # (the service gives it when they are there and right: beats.mjs)
PYTHON = os.environ.get('BEATS_PYTHON', '/opt/mt3/bin/python')
RATE, CHUNK, BORDER = 22050, 1500, 6


def spectrogram(audio):
    """beat_this/preprocessing.py's LogMelSpect: 128 mel bands (Slaney) of the magnitudes, 50 a second."""
    import torch

    window = torch.hann_window(1024)
    size = torch.stft(torch.from_numpy(audio), 1024, 441, window=window, center=True, normalized=True, return_complex=True).abs()
    return torch.log1p(1000 * (torch.from_numpy(bands()) @ size)).T


def bands(count=128, lowest=30, highest=11000):
    """The mel bands of Slaney's Auditory Toolbox (straight up to 1 kHz, then logarithmic), each with its top at 1."""
    import numpy as np

    knee, step = 1000 * 3 / 200, np.log(6.4) / 27
    mel = lambda f: f * 3 / 200 if f < 1000 else knee + np.log(f / 1000) / step  # noqa: E731
    at = np.linspace(mel(lowest), mel(highest), count + 2)
    edges = np.where(at < knee, at * 200 / 3, 1000 * np.exp(step * (at - knee)))
    up = (np.linspace(0, RATE / 2, 513) - edges[:-2, None]) / np.diff(edges)[:-1, None]
    down = (edges[2:, None] - np.linspace(0, RATE / 2, 513)) / np.diff(edges)[1:, None]
    return np.maximum(0, np.minimum(up, down)).astype(np.float32)


def load():
    """The network, as beat_this/inference.py's load_model makes it."""
    import inspect

    import torch

    sys.path.insert(0, SRC)
    from beat_this.model.beat_tracker import BeatThis

    saved = torch.load(WEIGHTS, map_location='cpu', weights_only=True)
    known = inspect.signature(BeatThis).parameters
    model = BeatThis(**{k: v for k, v in saved['hyper_parameters'].items() if k in known})
    model.load_state_dict({k.removeprefix('model.'): v for k, v in saved['state_dict'].items()})
    return model.eval()


def scores(audio):
    """The scores of a beat and of a bar line in each frame, [2, frames]. The audio goes in pieces of 30 s which overlap a
    little, and the first one's word counts where two meet (inference.py's split_predict_aggregate, keep_first), so that a long
    one takes no more memory."""
    import numpy as np
    import torch
    import torch.nn.functional as F

    spect = spectrogram(audio)
    frames, model = len(spect), load()
    starts = np.arange(-BORDER, frames - BORDER, CHUNK - 2 * BORDER)
    if frames > CHUNK - 2 * BORDER:
        starts[-1] = frames - (CHUNK - BORDER)
    out = np.full((2, frames), -1000.0, np.float32)
    with torch.inference_mode():
        for start in starts[::-1]:
            piece = spect[max(start, 0):min(start + CHUNK, frames)]
            piece = F.pad(piece, (0, 0, max(0, -start), max(0, min(BORDER, start + CHUNK - frames))))
            both = model(piece[None])
            heard = np.stack([both[k][0].float().numpy()[BORDER:-BORDER] for k in ('beat', 'downbeat')])
            out[:, start + BORDER:start + BORDER + heard.shape[1]] = heard
    return out


def hear(source):
    """The scores of the audio file, by a process of its own; None, and why, when there are none."""
    import numpy as np

    with tempfile.TemporaryDirectory() as folder:
        target = os.path.join(folder, 'scores.npy')
        try:
            # 10 minutes of audio took 37 s, and the service cuts a voice at 300 s, of which the listening took 180 s at worst:
            # stopped here, there is still time for the rhythm of before (this computer, L34; the server is faster)
            limit = float(os.environ.get('BEATS_PATIENCE_S') or 100)
            run = subprocess.run([PYTHON, os.path.join(HERE, 'beats.py'), source, target], stdout=subprocess.DEVNULL,
                                 stderr=subprocess.PIPE, text=True, errors='replace', timeout=limit)
            if run.returncode:
                last = ([line for line in run.stderr.splitlines() if line.strip()] or [''])[-1]
                name = ''.join(c for c in last.split(':')[0].split('.')[-1] if c.isalnum())[:40]
                return None, f'killed {-run.returncode}' if run.returncode < 0 else name or f'exit {run.returncode}'
            return np.load(target), None
        except subprocess.TimeoutExpired:
            return None, 'too long'
        except Exception as e:  # (whatever it is, there is another way)
            return None, type(e).__name__


def place(source, midi, before=None, meter=True, others=None):
    """The notes of the MIDI file put on the beats of the audio. Without the weights, or when it cannot be, `before` does what was
    done before L34 (None, for a piano: nothing). meter: with the meter and the bar lines of meter.py too (L23k5). Says which it
    was, for the service's log. others: what hears the beats of before (mt3_run.find_beats), for the engines of every instrument:
    those beats are then asked too (L23k6)."""
    import audio_in

    if not WEIGHTS and not before:
        return
    audio_in.say(step='beat', **({'long': True} if WEIGHTS else {}))  # (the network takes longer: progress.mjs)
    heard, why = hear(source) if WEIGHTS else (None, 'not ready')
    if heard is not None:
        try:
            import rhythm

            audio_in.say(step='write')
            why = None if rhythm.on_beats(midi, midi, heard if meter else heard[0], before=others and others()) else 'no beats'
        except Exception as e:
            why = type(e).__name__
    if why and before:
        before()
    audio_in.say(beats='before' if why else 'beat_this', **({'why': why} if why else {}))


def read(source):
    """The audio, mono and at the network's rate."""
    import numpy as np
    import soundfile
    import soxr

    import audio_in

    with tempfile.TemporaryDirectory() as folder:
        wav = os.path.join(folder, 'audio.wav')
        audio_in.decode(source, wav)
        audio, own = soundfile.read(wav, dtype='float32', always_2d=True)
    audio = audio.mean(axis=1)
    return audio if own == RATE else np.ascontiguousarray(soxr.resample(audio, own, RATE, quality='HQ'))


def main(argv):
    import numpy as np

    source, target = argv
    audio = read(source)
    np.save(target, scores(audio) if len(audio) > 1024 else np.zeros((2, 0), np.float32))


if __name__ == '__main__':
    main(sys.argv[1:])
