# Item L23h: MT3 (the official "mt3" multi-instrument checkpoint, Apache-2.0) in PyTorch, by kunato/mt3-pytorch, on CPU,
# in the Dockerfile.mt3 container. For each audio writes <out>/<name>.mid (one track per instrument MT3 heard) and
# <name>.mt3.json (seconds, audio seconds, peak memory of this process, threads). One audio per process, so the peak
# memory is that audio's:
#   python /tools/mt3_run.py <out folder> <audio> [--threads=N]
# Two things the port imports and inference does not need are stood in for here, so ddsp and t5 (and their many
# dependencies) are not installed: ddsp.spectral_ops.compute_logmel (copied from magenta/ddsp, spectral_ops.py: the
# spectrogram MT3 was trained with, which needs TensorFlow) and t5.data.DEFAULT_EXTRA_IDS (100, from t5/data/__init__).
import json
import os
import resource
import sys
import tempfile
import time

stubs = tempfile.mkdtemp()
os.makedirs(os.path.join(stubs, 'ddsp'))
os.makedirs(os.path.join(stubs, 't5'))
open(os.path.join(stubs, 't5', '__init__.py'), 'w').close()
with open(os.path.join(stubs, 't5', 'data.py'), 'w') as f:
    f.write('DEFAULT_EXTRA_IDS = 100\n')
open(os.path.join(stubs, 'ddsp', '__init__.py'), 'w').close()
with open(os.path.join(stubs, 'ddsp', 'spectral_ops.py'), 'w') as f:
    f.write('''import tensorflow as tf
def safe_log(x, eps=1e-5):
    return tf.math.log(tf.where(x <= 0.0, eps, x))
def compute_logmel(audio, lo_hz=80.0, hi_hz=7600.0, bins=64, fft_size=2048, overlap=0.75, pad_end=True, sample_rate=16000):
    audio = tf.cast(audio, tf.float32)
    s = tf.signal.stft(signals=audio, frame_length=int(fft_size), frame_step=int(fft_size * (1.0 - overlap)), fft_length=None, pad_end=pad_end)
    mag = tf.cast(tf.abs(s), tf.float32)
    matrix = tf.signal.linear_to_mel_weight_matrix(bins, int(mag.shape[-1]), sample_rate, lo_hz, hi_hz)
    return safe_log(tf.tensordot(mag, matrix, 1))
''')
sys.path[:0] = [stubs, '/mt3']

args = [a for a in sys.argv[1:] if not a.startswith('--')]
threads = int(next((a.split('=')[1] for a in sys.argv[1:] if a.startswith('--threads=')), os.cpu_count()))
import tensorflow as tf  # noqa: E402
tf.config.set_visible_devices([], 'GPU')
import torch  # noqa: E402
torch.set_num_threads(threads)
import librosa  # noqa: E402
os.chdir('/mt3')
from inference import InferenceHandler  # noqa: E402

out, audio = args[0], args[1]
name = os.path.splitext(os.path.basename(audio))[0]
began = time.perf_counter()
handler = InferenceHandler('/mt3/pretrained', device=torch.device('cpu'))
load_seconds = time.perf_counter() - began
began = time.perf_counter()
with torch.no_grad():
    handler.inference(audio, outpath=os.path.join(out, f'{name}.mid'))
seconds = time.perf_counter() - began
audio_seconds = librosa.get_duration(path=audio)
peak_mb = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024
with open(os.path.join(out, f'{name}.mt3.json'), 'w') as f:
    json.dump({'seconds': seconds, 'load_seconds': load_seconds, 'audio_seconds': audio_seconds, 'peak_mb': peak_mb, 'threads': threads}, f)
print(name, f'{seconds:.1f} s for {audio_seconds:.1f} s of audio ({seconds / audio_seconds:.2f}x), load {load_seconds:.1f} s, '
      f'peak {peak_mb:.0f} MB, {threads} threads', flush=True)
