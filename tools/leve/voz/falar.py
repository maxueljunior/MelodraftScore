"""Item L26a1: the phrases of frases.mjs read by free synthetic voices (Piper), at three speeds, clean, near the
device and far from it (PLACES). Also the notes said in rhythm (`ritmo`): each name put at its exact place on the
beat, for how well the recognizer's times give the durations back.
  python falar.py <work dir> <pt|en> <voice>[:speaker]        (the voices are <work dir>/voices/<voice>.onnx)"""
import json, os, subprocess, sys, wave
import numpy as np
from piper import PiperVoice, SynthesisConfig

work, lang, name = sys.argv[1:4]
here = os.path.dirname(os.path.abspath(__file__))
phrases = json.loads(subprocess.check_output(['node', os.path.join(here, 'frases.mjs')]))[lang]
RATE = 16000
model, _, speaker = name.partition(':')
name = name.replace(':', '-')
voice = PiperVoice.load(f'{work}/voices/{model}.onnx')
rng = np.random.default_rng(26)


def say(text, speed=1.0):
    chunks = list(voice.synthesize(text, syn_config=SynthesisConfig(length_scale=1 / speed, speaker_id=int(speaker) if speaker else None)))
    audio = np.concatenate([c.audio_float_array for c in chunks])
    source = chunks[0].sample_rate
    # to 16 kHz, with the band above 8 kHz taken out first
    spectrum = np.fft.rfft(audio)
    spectrum[np.fft.rfftfreq(len(audio), 1 / source) > RATE / 2 * 0.95] = 0
    audio = np.fft.irfft(spectrum, len(audio))
    n = int(len(audio) * RATE / source)
    return np.interp(np.arange(n) * source / RATE, np.arange(len(audio)), audio).astype(np.float32)


# How strong the voice is over its echo and over the noise, in dB: the device in the hand or on the music stand, and
# across the room
PLACES = {'limpo': None, 'perto': (6, 20), 'longe': (-9, 15)}


def room(audio, place):
    if not PLACES[place]:
        return audio
    over_echo, over_noise = PLACES[place]
    tail = np.exp(-np.arange(int(0.35 * RATE)) / (0.07 * RATE)) * rng.normal(size=int(0.35 * RATE))
    tail *= np.sqrt(10 ** (-over_echo / 10) / np.sum(tail**2))
    tail[0] += 1
    wet = np.fft.irfft(np.fft.rfft(audio, len(audio) + len(tail)) * np.fft.rfft(tail, len(audio) + len(tail)))
    spectrum = np.fft.rfft(rng.normal(size=len(wet)))
    spectrum[1:] /= np.sqrt(np.arange(1, len(spectrum)))
    noise = np.fft.irfft(spectrum, len(wet))[: len(wet)]
    wet = wet[: len(noise)]
    return wet + noise / np.sqrt(np.mean(noise**2)) * np.sqrt(np.mean(wet**2)) * 10 ** (-over_noise / 20)


def kept(path):
    """The clean file of an earlier run, without the silence `write` puts around it."""
    with wave.open(path) as wav:
        return np.frombuffer(wav.readframes(wav.getnframes()), '<i2')[RATE // 4: -RATE // 2].astype(np.float32) / 32767


def write(path, audio):
    audio = np.concatenate([np.zeros(RATE // 4), audio, np.zeros(RATE // 2)])
    audio = audio / max(1e-6, np.abs(audio).max()) * 0.6
    with wave.open(path, 'wb') as out:
        out.setnchannels(1), out.setsampwidth(2), out.setframerate(RATE)
        out.writeframes((audio * 32767).astype('<i2').tobytes())


out = f'{work}/wav/{lang}/{name}'
os.makedirs(out, exist_ok=True)
index = []
for group in ('treino', 'prova', 'conversa'):
    for i, phrase in enumerate(phrases[group]):
        for speed in (0.85, 1.0, 1.25):
            clean = f'{out}/{group}-{i:02d}-{speed}-limpo.wav'
            audio = kept(clean) if os.path.exists(clean) else say(phrase['say'], speed)
            for place in PLACES:
                file = f'{out}/{group}-{i:02d}-{speed}-{place}.wav'
                if file != clean or not os.path.exists(clean):
                    write(file, room(audio, place))
                index.append(dict(file=file, group=group, i=i, speed=speed, place=place, voice=name))

# The notes said in rhythm: their durations in eighths, at three tempos
NOTES = {'pt': 'dó ré mi fá sol lá si'.split(), 'en': 'C D E F G A B'.split()}[lang]
said = {}
for note in NOTES:
    audio = say(note + '.', 1.25)
    loud = np.flatnonzero(np.abs(audio) > 0.05 * np.abs(audio).max())
    said[note] = audio[loud[0]: loud[-1] + 1]
RHYTHMS = [[2, 2, 2, 2, 2, 2, 4], [2, 1, 1, 2, 2, 4], [3, 1, 2, 2, 1, 1, 2], [4, 2, 2, 1, 1, 1, 1, 4], [1, 1, 2, 1, 1, 2, 4], [2, 4, 2, 3, 1, 4]]
for i, rhythm in enumerate(RHYTHMS):
    for bpm in (60, 80, 100):
        eighth = 30 / bpm
        starts = np.concatenate([[0], np.cumsum(rhythm)[:-1]]) * eighth
        audio = np.zeros(int((sum(rhythm) * eighth + 1) * RATE), np.float32)
        names = [NOTES[int(k)] for k in rng.integers(0, 7, len(rhythm))]
        for start, note in zip(starts, names):
            at, sound = int(start * RATE), said[note]
            audio[at: at + len(sound)] += sound[: len(audio) - at]
        for place in PLACES:
            file = f'{out}/ritmo-{i:02d}-{bpm}-{place}.wav'
            write(file, room(audio, place))
            index.append(dict(file=file, group='ritmo', i=i, bpm=bpm, place=place, voice=name, names=names, rhythm=rhythm))
json.dump(index, open(f'{out}/index.json', 'w'))
print(lang, name, len(index), 'files')
