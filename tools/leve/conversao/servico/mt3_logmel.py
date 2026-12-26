# Item L23h2: the spectrogram MT3 was trained with, without TensorFlow. MT3 (and the ports kunato/mt3-pytorch and MR-MT3)
# feeds its model ddsp's spectral_ops.compute_logmel (magenta/ddsp, Apache-2.0): tf.signal.stft with a periodic Hann
# window and the frames padded at the end, the magnitude, tf.signal.linear_to_mel_weight_matrix (HTK mel scale, the DC
# bin left out, triangles linear in mel) and log(x), with 1e-5 where x <= 0. MR-MT3's author found that torchaudio's
# MelSpectrogram, close as it is (another filter bank: triangles linear in hertz), spoils the notes; so this is the same
# arithmetic in numpy, step by step, in float32 where TensorFlow works in float32. Its values against ddsp's, and the
# notes MT3 gives with each: docs/LEVE-REGISTRO.md, L23h2 (tools/leve/conversao/mt3_logmel_compare.py).
#   logmel(samples) -> (frames, 512) float32, for 16 kHz audio (MT3's SpectrogramConfig: hop 128, FFT 2048, 20 Hz to 7600 Hz)
import numpy as np

SAMPLE_RATE = 16000
HOP = 128
FFT_SIZE = 2048
MEL_BINS = 512
LO_HZ = 20.0
HI_HZ = 7600.0


def _linspace32(start, stop, num):
    """TensorFlow's LinSpace kernel in float32: start + i * step, and the last one exactly stop."""
    start, stop = np.float32(start), np.float32(stop)
    step = np.float32((stop - start) / np.float32(num - 1))
    out = start + np.arange(num, dtype=np.float32) * step
    out[-1] = stop
    return out


def _hertz_to_mel(f):
    return np.float32(1127.0) * np.log(np.float32(1.0) + f / np.float32(700.0))


def mel_matrix(num_mel_bins=MEL_BINS, num_spectrogram_bins=FFT_SIZE // 2 + 1, sample_rate=SAMPLE_RATE, lo_hz=LO_HZ, hi_hz=HI_HZ):
    """tf.signal.linear_to_mel_weight_matrix (tensorflow/python/ops/signal/mel_ops.py), float32."""
    nyquist = np.float32(sample_rate) / np.float32(2.0)
    linear = _linspace32(0.0, nyquist, num_spectrogram_bins)[1:]  # HTK leaves the DC bin out
    bins_mel = _hertz_to_mel(linear)[:, None]
    edges = _linspace32(_hertz_to_mel(np.float32(lo_hz)), _hertz_to_mel(np.float32(hi_hz)), num_mel_bins + 2)
    lower, center, upper = edges[:-2][None, :], edges[1:-1][None, :], edges[2:][None, :]
    lower_slopes = (bins_mel - lower) / (center - lower)
    upper_slopes = (upper - bins_mel) / (upper - center)
    weights = np.maximum(np.float32(0.0), np.minimum(lower_slopes, upper_slopes)).astype(np.float32)
    return np.pad(weights, [[1, 0], [0, 0]])


def hann_window(length=FFT_SIZE):
    """tf.signal.hann_window(length, periodic=True) in float32: 0.5 - 0.5 cos(2 pi n / length)."""
    n = np.arange(length, dtype=np.float32)
    return (np.float32(0.5) - np.float32(0.5) * np.cos(np.float32(2.0 * np.pi) * n / np.float32(length))).astype(np.float32)


_MATRIX = mel_matrix()
_WINDOW = hann_window()


def logmel(samples):
    """ddsp's compute_logmel(samples, bins=512, lo_hz=20, overlap=1 - 128/2048, fft_size=2048, sample_rate=16000)."""
    x = np.asarray(samples, dtype=np.float32).reshape(-1)
    frames = -(-len(x) // HOP)  # tf.signal.frame with pad_end: one frame for each hop begun
    x = np.pad(x, (0, max(0, FFT_SIZE + HOP * (frames - 1) - len(x))))
    framed = np.lib.stride_tricks.as_strided(x, shape=(frames, FFT_SIZE), strides=(HOP * x.strides[0], x.strides[0]))
    spectrum = np.fft.rfft((framed * _WINDOW).astype(np.float64), axis=-1)
    magnitude = np.abs(spectrum).astype(np.float32)
    mel = (magnitude.astype(np.float64) @ _MATRIX.astype(np.float64)).astype(np.float32)
    return np.log(np.where(mel <= 0.0, np.float32(1e-5), mel)).astype(np.float32)
