"""Items L26a1 and L26e1: a clean recording as heard in a room, near the device and far from it."""
import numpy as np

# How strong the voice is over its echo and over the noise, in dB: the device in the hand or on the music stand, and
# across the room
PLACES = {'limpo': None, 'perto': (6, 20), 'longe': (-9, 15)}


def room(audio, place, rate, rng):
    if not PLACES[place]:
        return audio
    over_echo, over_noise = PLACES[place]
    tail = np.exp(-np.arange(int(0.35 * rate)) / (0.07 * rate)) * rng.normal(size=int(0.35 * rate))
    tail *= np.sqrt(10 ** (-over_echo / 10) / np.sum(tail**2))
    tail[0] += 1
    wet = np.fft.irfft(np.fft.rfft(audio, len(audio) + len(tail)) * np.fft.rfft(tail, len(audio) + len(tail)))
    spectrum = np.fft.rfft(rng.normal(size=len(wet)))
    spectrum[1:] /= np.sqrt(np.arange(1, len(spectrum)))
    noise = np.fft.irfft(spectrum, len(wet))[: len(wet)]
    wet = wet[: len(noise)]
    return wet + noise / np.sqrt(np.mean(noise**2)) * np.sqrt(np.mean(wet**2)) * 10 ** (-over_noise / 20)
