"""Item L26e1: the recordings of the singing test, clean and in the two rooms of sala.py, with their notes.
  python montar_canto.py <work dir>      (vocadito in <work dir>/vocadito, TinySOL in <work dir>/tinysol, both CC BY 4.0)
canta: the 40 excerpts of vocadito, people singing alone, with the notes of its two annotators. toca: melodies put together
from TinySOL's single notes, so what is played is known exactly. Each half has its own singers and instruments: `treino`,
which the detector is adjusted on, and `prova`, which gives the numbers."""
import csv, json, os, sys, wave
import numpy as np
from sala import PLACES, room

work = sys.argv[1]
RATE = 44100
rng = np.random.default_rng(26)
os.makedirs(f'{work}/wav', exist_ok=True)
index = []


def read(path):
    with wave.open(path) as wav:
        return np.frombuffer(wav.readframes(wav.getnframes()), '<i2').astype(np.float32) / 32768


def keep(name, audio, **about):
    for place in PLACES:
        file = f'{work}/wav/{name}-{place}.wav'
        heard = room(audio, place, RATE, rng)
        heard = heard / max(1e-6, np.abs(heard).max()) * 0.6
        with wave.open(file, 'wb') as out:
            out.setnchannels(1), out.setsampwidth(2), out.setframerate(RATE)
            out.writeframes((heard * 32767).astype('<i2').tobytes())
        index.append(dict(file=file, name=name, place=place, **about))


for row in csv.DictReader(open(f'{work}/vocadito/vocadito_metadata.csv')):
    k = row['track_id']
    notes = [
        [[float(at), 69 + 12 * np.log2(float(hz) / 440), float(long)] for at, hz, long in csv.reader(open(f'{work}/vocadito/Annotations/Notes/vocadito_{k}_notesA{a}.csv'))]
        for a in (1, 2)
    ]
    half = 'treino' if int(row['singer_id'][1:]) % 2 else 'prova'
    keep(f'canta-{int(k):02d}', read(f'{work}/vocadito/Audio/vocadito_{k}.wav'), group='canta', half=half, who=row['singer_id'], notes=notes)

TRAIN = {'Flute', 'Trumpet in C', 'Cello', 'Accordion', 'Bassoon', 'Alto Saxophone', 'Contrabass'}
sounds = {}
for row in csv.DictReader(open(f'{work}/tinysol/meta.csv')):
    sounds.setdefault(row['Instrument (in full)'], {}).setdefault(row['Dynamics'], {})[int(row['Pitch ID'])] = row['Path']
for instrument, by_dynamic in sorted(sounds.items()):
    for i in range(12):
        dynamic = ('mf', 'ff', 'pp')[i % 3]
        paths = by_dynamic[dynamic]
        pitches = sorted(paths)
        # Steps mostly, some leaps, and one note in five said again
        at = pitches[int(rng.integers(len(pitches) // 4, 3 * len(pitches) // 4))]
        audio, notes, now = [np.zeros(RATE // 2, np.float32)], [], 0.5
        for _ in range(12):
            if notes and rng.random() > 0.2:
                step = int(rng.choice([1, 2, 2, 2, 3, 4, 5, 7, 12])) * (1 if rng.random() < 0.5 else -1)
                near = [p for p in pitches if p != at]
                at = min(near, key=lambda p: abs(p - (at + step)))
            long = float(rng.choice([0.25, 0.25, 0.5, 0.5, 0.75, 1.0]))
            sound = read(f'{work}/tinysol/{paths[at]}')
            loud = np.flatnonzero(np.abs(sound) > 0.02 * np.abs(sound).max())
            sound = sound[loud[0]: loud[0] + int(long * RATE)].copy()
            sound = np.pad(sound, (0, int(long * RATE) - len(sound)))
            fade = int(0.03 * RATE)
            sound[-fade:] *= np.linspace(1, 0, fade, dtype=np.float32)
            audio.append(sound)
            notes.append([now, at, long])
            now += long
        audio.append(np.zeros(RATE // 2, np.float32))
        keep(f'toca-{instrument.replace(" ", "_")}-{i:02d}', np.concatenate(audio), group='toca', half='treino' if instrument in TRAIN else 'prova', who=instrument, dynamic=dynamic, notes=[notes])
json.dump(index, open(f'{work}/index.json', 'w'))
print(len(index), 'files')
