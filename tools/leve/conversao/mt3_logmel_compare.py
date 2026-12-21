# Item L23h2: the spectrogram without TensorFlow (servico/mt3_logmel.py) against ddsp's compute_logmel, which L23h used
# (copied below, in TensorFlow), on the same audios: value by value, and the notes MT3 gives with each. Runs in the
# container of Dockerfile.mt3 (the service's MT3 packages, servico/mt3.txt, and TensorFlow only for ddsp's side):
#   docker run --rm -v <MR-MT3>:/opt/mt3/src:ro -v <mt3.pth folder>:/w:ro -e MT3_WEIGHTS=/w/mt3.pth -v <ref>:/ref:ro \
#     -v <out>:/out -v <tools/leve/conversao>:/tools:ro melodraft-mt3 python /tools/mt3_logmel_compare.py /out /ref/cordas.wav ...
# For each audio: <out>/ddsp/<name>.mid and <out>/numpy/<name>.mid (MT3's own tracks, as L23h wrote them),
# <out>/merged/<name>.mid (the service's: numpy, and the programs with few notes merged, mt3_run.merge_programs), and
# <out>/<name>.logmel.json (the largest difference of the spectrograms, where it is, the notes alike, the times).
import json
import os
import sys
import time

sys.path.insert(0, '/tools/servico')
import numpy as np  # noqa: E402
import tensorflow as tf  # noqa: E402

tf.config.set_visible_devices([], 'GPU')
import mt3_logmel  # noqa: E402
import mt3_run  # noqa: E402


def safe_log(x, eps=1e-5):
    return tf.math.log(tf.where(x <= 0.0, eps, x))


def compute_logmel(audio, lo_hz=80.0, hi_hz=7600.0, bins=64, fft_size=2048, overlap=0.75, pad_end=True, sample_rate=16000):
    """magenta/ddsp, spectral_ops.py (Apache-2.0), as L23h's mt3_run.py copied it."""
    audio = tf.cast(audio, tf.float32)
    s = tf.signal.stft(signals=audio, frame_length=int(fft_size), frame_step=int(fft_size * (1.0 - overlap)), fft_length=None, pad_end=pad_end)
    mag = tf.cast(tf.abs(s), tf.float32)
    matrix = tf.signal.linear_to_mel_weight_matrix(bins, int(mag.shape[-1]), sample_rate, lo_hz, hi_hz)
    return safe_log(tf.tensordot(mag, matrix, 1))


def ddsp_logmel(samples):
    # MT3's spectrograms.compute_spectrogram: bins 512, lo_hz 20, overlap 1 - 128/2048, fft 2048, 16 kHz
    return compute_logmel(samples, bins=512, lo_hz=20.0, overlap=1 - 128 / 2048, fft_size=2048, sample_rate=16000).numpy()


def notes(ns):
    return sorted((n.program, n.is_drum, n.pitch, round(n.start_time, 3), round(n.end_time, 3)) for n in ns.notes)


def main():
    out, audios = sys.argv[1], [a for a in sys.argv[2:] if not a.startswith('--')]
    threads = int(next((a.split('=')[1] for a in sys.argv[2:] if a.startswith('--threads=')), 8))
    for d in ('ddsp', 'numpy', 'merged'):
        os.makedirs(os.path.join(out, d), exist_ok=True)
    matrix_tf = tf.signal.linear_to_mel_weight_matrix(512, 1025, 16000, 20.0, 7600.0).numpy()
    window_tf = tf.signal.hann_window(2048, periodic=True).numpy()
    print('mel matrix, largest difference', float(np.abs(matrix_tf - mt3_logmel._MATRIX).max()),
          'window', float(np.abs(window_tf - mt3_logmel._WINDOW).max()), flush=True)
    t = mt3_run.Transcriber(threads)
    for path in audios:
        name = os.path.splitext(os.path.basename(path))[0]
        import librosa
        audio = mt3_run.load_audio(path)
        direct, _ = librosa.load(path, sr=16000)  # L23h read the WAV this way
        same_audio = audio.shape == direct.shape and float(np.abs(audio - direct).max()) == 0.0
        frames, times = t.frames(audio)
        segments, _, paddings = t.segments(frames, times)
        largest = 0.0
        where = None
        above = {'1e-4': 0, '1e-3': 0, '1e-2': 0}
        values = 0
        for i, s in enumerate(segments):
            a = ddsp_logmel(s.reshape(-1))[:paddings[i]]
            b = mt3_logmel.logmel(s.reshape(-1))[:paddings[i]]
            d = np.abs(a - b)
            values += d.size
            for k in above:
                above[k] += int((d > float(k)).sum())
            if d.max() > largest:
                largest = float(d.max())
                f, m = np.unravel_index(int(d.argmax()), d.shape)
                where = {'segment': i, 'frame': int(f), 'bin': int(m), 'ddsp': float(a[f, m]), 'numpy': float(b[f, m])}
        result = {'audio': name, 'seconds': len(audio) / 16000, 'same_audio_as_L23h_read': same_audio, 'values': values,
                  'largest_difference': largest, 'where': where, 'above': above}
        for label, fn in (('ddsp', ddsp_logmel), ('numpy', mt3_logmel.logmel)):
            t.logmel = fn
            began = time.perf_counter()
            ns = t.transcribe(audio)
            result[f'{label}_seconds'] = round(time.perf_counter() - began, 1)
            result[f'{label}_notes'] = notes(ns)
            mt3_run.write_midi(ns, os.path.join(out, label, f'{name}.mid'), merge=False)
            if label == 'numpy':
                mt3_run.write_midi(ns, os.path.join(out, 'merged', f'{name}.mid'), merge=True)
        a, b = result.pop('ddsp_notes'), result.pop('numpy_notes')
        result['notes'] = {'ddsp': len(a), 'numpy': len(b), 'identical': a == b,
                           'only_ddsp': len(set(a) - set(b)), 'only_numpy': len(set(b) - set(a))}
        with open(os.path.join(out, f'{name}.logmel.json'), 'w') as f:
            json.dump(result, f, indent=1)
        print(json.dumps(result), flush=True)


if __name__ == '__main__':
    main()
