# Item L23k5: where servico/meter.npz comes from, the small network which says the meter of heard notes and where its first bar
# line is (servico/meter.py). Scores in the public domain are played by a program, with the faults of people and of the programs
# that write notes down; Beat This! hears them; and the network learns, from each way of putting the notes on the beats, which one
# is the page's. The recordings it is then measured on are l23k5_compasso.py's, and none of them is here.
#   python -I tools/leve/conversao/l23k5_treino.py corpus                                the scores, <L23K5>/corpus/*.pkl
#   python -I tools/leve/conversao/l23k5_treino.py play <train|dev> <count> <seed> <name>    <L23K5>/sim/<name>_<part>.pkl; with
#       KIND=melody, only melodies by themselves; PROCS, how many at a time
#   python -I tools/leve/conversao/l23k5_treino.py read <name> [processes]               the ways of each one, <name>_<part>x.pkl
#   python -I tools/leve/conversao/l23k5_treino.py teach <out.pt> <seed> <dev name> <name> ...
#   python -I tools/leve/conversao/l23k5_treino.py write <out.npz> <model.pt> ...        the numbers the service reads
# It runs with .cache/conversao/pyt (torch, librosa's numpy), and L23K5 is .cache/leve/l23k5: in py/ tinysoundfont (MIT), in dml/
# onnxruntime-directml, in gpu/ PyTorch with CUDA (without them it is only slower). RAM is short: OPENBLAS_NUM_THREADS=1.
#
# The scores (src/; read in 2026-12):
#   PDMX.tar.gz      github.com/pnlong/PDMX, zenodo.org/records/15571083: the ones of the subset without a licence conflict, without
#                    repeated ones; public domain and CC0
#   lieder.zip       github.com/OpenScore/Lieder, CC0
#   quartets.zip     github.com/OpenScore/StringQuartets, CC0
# By its title a score is on one side only (split): 15% are kept for l23k5_compasso.py, 10% are the ones the training is watched on.
# The composers of ASAP's piano works, which are in the proof, are left out of PDMX's.
# The sound fonts: MuseScore's FluidR3Mono_GM (MIT) for the training, and its own MS Basic for the proof.
import collections
import csv
import io
import json
import os
import pickle
import re
import sys
import tarfile
import time
import xml.etree.ElementTree as ET
import zipfile
import zlib

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.normpath(os.path.join(HERE, '..', '..', '..', '.cache'))
ROOT = os.path.join(CACHE, 'leve', 'l23k5')
sys.path.insert(0, os.path.join(HERE, 'servico'))
RATE = 22050
FONT = {'fluid': os.path.join(CACHE, 'leve', 'ms', 'share', 'sound', 'FluidR3Mono_GM.sf3'), 'basic': os.path.join(CACHE, 'leve', 'ms', 'share', 'sound', 'MS Basic.sf3')}
METERS = ((2, 2), (2, 4), (3, 4), (4, 4), (6, 8), (9, 8), (12, 8), (3, 8), (3, 2), (6, 4))


# ---------------------------------------------------------------- the scores
# One is {src, id, title, composer, sig, qpm (None when it says nothing), bars: the bar lines in quarters, notes: [on, duration,
# pitch, program, drum, track], programs}
LONGEST = 420  # quarters of a score which are kept


def cut(bars, sigs, notes, end):
    """The score up to where its meter, or the length of its measures, changes. sigs: [(when, upper, lower)]."""
    sigs = sorted(sigs)
    sig = tuple(sigs[0][1:])
    if sig not in METERS:
        return None
    size = sig[0] * 4 / sig[1]
    stop = min([t for t, *s in sigs if tuple(s) != sig] + [end])
    bars = [b for b in bars if b < stop - 1e-6]
    if len(bars) < 9 or bars[1] - bars[0] > size + 0.01:
        return None
    out = [bars[0]]
    for a, b in zip(bars[1:], bars[2:] + [stop]):
        out.append(a)
        if abs(b - a - size) > 0.01:
            stop = b if b - a < size else a
            if stop == a:
                out.pop()
            break
        if a > LONGEST:
            stop = b
            break
    notes = [n for n in notes if n[0] < stop - 1e-6]
    if len(out) < 9 or sum(not n[4] for n in notes) < 30:
        return None
    return sig, np.array(out, np.float32), np.array([(o, min(d, stop - o), p, g, dr, t) for o, d, p, g, dr, t in sorted(notes)], np.float32)


def pdmx():
    rows, out = {}, []
    archive = tarfile.open(os.path.join(ROOT, 'src', 'PDMX.tar.gz'), 'r|gz')
    for m in archive:
        if m.name.endswith('PDMX.csv'):
            csv.field_size_limit(1 << 30)
            for r in csv.DictReader(io.StringIO(archive.extractfile(m).read().decode('utf-8'), newline='')):
                if r['subset:no_license_conflict'] == 'True' and 'True' in (r['subset:deduplicated'], r.get('is_best_unique_arrangement')) and float(r['n_notes'] or 0) >= 60 and float(r['song_length.bars'] or 0) >= 12:
                    rows[os.path.basename(r['path'])] = r
        elif '/data/' in m.name and os.path.basename(m.name) in rows and m.size < 6e6:
            r, d = rows[os.path.basename(m.name)], json.load(archive.extractfile(m))
            q = d['resolution']
            sigs = [(x['time'] / q, x['numerator'], x['denominator']) for x in d['time_signatures']]
            bars = sorted({x['time'] / q for x in d['barlines']})
            if not sigs or not bars or any(None in x for x in sigs):
                continue
            notes = [(n['time'] / q, n['duration'] / q, n['pitch'], tr['program'], tr['is_drum'], i) for i, tr in enumerate(d['tracks']) for n in tr['notes']
                     if not n['is_grace'] and n['duration'] > 0 and n['pitch'] is not None]
            got = cut(bars, sigs, notes, max(d['song_length'] / q, bars[-1]))
            if got:
                tempo = [x for x in d['tempos'] if x['time'] / q <= bars[1] + 1e-6 and x['qpm']]
                out.append(dict(src='pdmx', id=os.path.basename(m.name)[:-5], title=r['title'] or r['song_name'], composer=r['composer_name'], sig=got[0], bars=got[1], notes=got[2],
                                qpm=tempo[-1]['qpm'] if tempo else None, text=tempo[-1].get('text') if tempo else None, programs=[(tr['program'], tr['is_drum'], tr['name']) for tr in d['tracks']]))
    return out


STEP = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def musicxml(data):
    """(bar lines, meters, notes, tempo, programs) of a score, ties joined, one track for each staff."""
    root = ET.fromstring(data)
    programs = {}
    for sp in root.iter('score-part'):
        p = sp.find('.//midi-program')
        programs[sp.get('id')] = (int(p.text) - 1 if p is not None else 0, sp.findtext('part-name') or '')
    bars, sigs, notes, names, qpm, track = {}, [], [], [], None, 0
    for part in root.findall('part'):
        div, now, ties, staves = 1.0, 0.0, {}, {1}
        program, name = programs.get(part.get('id'), (0, ''))
        for i, bar in enumerate(part.findall('measure')):
            begin = longest = last = now
            bars[i] = max(bars.get(i, 0), begin)
            for e in bar:
                if e.tag == 'attributes':
                    div = float(e.findtext('divisions') or div)
                    ts = e.find('time')
                    if ts is not None and ts.findtext('beats') and part is root.find('part'):
                        sigs.append((begin, sum(map(int, ts.findtext('beats').split('+'))), int(ts.findtext('beat-type'))))
                elif e.tag in ('direction', 'sound'):
                    s = e if e.tag == 'sound' else e.find('sound')
                    if s is not None and s.get('tempo') and qpm is None and i < 2:
                        qpm = float(s.get('tempo'))
                elif e.tag in ('backup', 'forward'):
                    now += float(e.findtext('duration')) / div * (-1 if e.tag == 'backup' else 1)
                elif e.tag == 'note' and e.find('grace') is None:
                    d, chord, p = float(e.findtext('duration') or 0) / div, e.find('chord') is not None, e.find('pitch')
                    at = last if chord else now
                    if not chord:
                        last, now = now, now + d
                    longest = max(longest, now)
                    if p is None or d <= 0:
                        continue
                    staff = int(e.findtext('staff') or 1)
                    staves.add(staff)
                    pitch = 12 * (int(p.findtext('octave')) + 1) + STEP[p.findtext('step')] + int(float(p.findtext('alter') or 0))
                    kinds, key = {t.get('type') for t in e.findall('tie')}, (staff, pitch)
                    if 'stop' in kinds and key in ties and abs(ties[key][0] + ties[key][1] - at) < 0.02:
                        ties[key][1] += d
                    else:
                        ties[key] = [at, d, pitch, program, 0, track + staff - 1]
                        notes.append(ties[key])
                    if 'start' not in kinds:
                        ties.pop(key, None)
            now = longest
        track += max(staves)
        names.append((program, False, name))
    return [bars[i] for i in sorted(bars)], sigs, notes, qpm, names


def openscore(which):
    z, out = zipfile.ZipFile(os.path.join(ROOT, 'src', which + '.zip')), []
    for name in sorted(n for n in z.namelist() if n.endswith('.mxl')):
        inner = zipfile.ZipFile(io.BytesIO(z.read(name)))
        try:
            bars, sigs, notes, qpm, names = musicxml(inner.read(next(n for n in inner.namelist() if n.endswith(('.xml', '.musicxml')) and not n.startswith('META-INF'))))
        except (ValueError, AttributeError, KeyError, ET.ParseError):
            continue
        got = cut(bars, sigs, [tuple(n) for n in notes], bars[-1] + sigs[0][1] * 4 / sigs[0][2]) if sigs and notes else None
        if got:
            parts = name.split('/')
            out.append(dict(src=which, id=os.path.basename(name)[:-4], title='/'.join(parts[3:-1]), composer=parts[2], sig=got[0], qpm=qpm, bars=got[1], notes=got[2], programs=names))
    return out


def corpus():
    os.makedirs(os.path.join(ROOT, 'corpus'), exist_ok=True)
    for name, got in (('lieder', lambda: openscore('lieder')), ('quartets', lambda: openscore('quartets')), ('pdmx', pdmx)):
        found = got()
        print(name, len(found), collections.Counter(p['sig'] for p in found).most_common(), flush=True)
        pickle.dump(found, open(os.path.join(ROOT, 'corpus', name + '.pkl'), 'wb'))


COMPOSERS = 'bach beethoven chopin liszt mozart haydn schubert schumann debussy rachmaninoff rachmaninov ravel scriabin brahms prokofiev balakirev glinka clementi handel scarlatti'.split()


def plain(title):
    return re.sub(r'[^a-z0-9]', '', re.sub(r'\(.*?\)|\bin [a-g][b#]?( (major|minor))?\b|arr.*$', '', (title or '').lower()))[:24]


def split(piece):
    """By the title: the same tune, in whatever score, is on one side only."""
    x = zlib.crc32((plain(piece['title'].split('/')[-1] if piece['src'] != 'pdmx' else piece['title']) or piece['id']).encode()) % 100
    return 'proof' if x < 15 else 'dev' if x < 25 else 'train'


def pieces(which):
    out = []
    for src in ('pdmx', 'lieder', 'quartets'):
        for p in pickle.load(open(os.path.join(ROOT, 'corpus', src + '.pkl'), 'rb')):
            if p['sig'] in METERS and not (src == 'pdmx' and any(c in f"{p['composer'] or ''} {p['title'] or ''}".lower() for c in COMPOSERS)) and split(p) == which:
                out.append(p)
    return out


def draw(found, count, rng, power=0.65):
    """Some of them, the rare meters a little more often than they are."""
    by = collections.Counter(p['sig'] for p in found)
    weight = np.array([by[p['sig']] ** (power - 1) * (1 if p['src'] == 'pdmx' else 1.5) for p in found])
    return [found[i] for i in rng.choice(len(found), min(count, len(found)), replace=False, p=weight / weight.sum())]


# ---------------------------------------------------------------- the player

def strength(at, sig):
    """0 the bar line, 1 the middle, 2 the beat, 3 between."""
    size, unit = sig[0] * 4 / sig[1], 1.5 if sig[1] == 8 and sig[0] % 3 == 0 else 4 / sig[1]
    if abs(at) < 0.01 or abs(at - size) < 0.01:
        return 0
    if abs(at - size / 2) < 0.01 and round(size / unit) in (4, 2):
        return 1
    return 2 if abs(at / unit - round(at / unit)) < 0.01 else 3


def tempo_of(piece, rng):
    """Quarters a minute: the score's own, or one like the other scores of its meter have, at which its notes go by at a usual speed."""
    q = piece['qpm']
    if q and not (piece['src'] == 'pdmx' and abs(q - 120) < 0.01 and not piece.get('text')) and 30 <= q <= 260:
        return float(q * np.exp(rng.normal(0, 0.07)))
    center = {2: 150, 4: 100, 8: 110}[piece['sig'][1]]
    starts = np.unique(np.round(piece['notes'][piece['notes'][:, 4] == 0][:, 0], 2))
    fast = np.clip(170 / max(len(starts) / max(4, starts[-1] - starts[0]), 0.5), 40, 220)
    return float(np.clip(np.exp(0.6 * np.log(center) + 0.4 * np.log(fast) + rng.normal(0, 0.18)), 40, 240))


def play(piece, rng, seconds=60, begin=None):
    """The events for the synthesizer, the notes as a program would write them down, and at which second each quarter is."""
    sig, bars, notes = piece['sig'], piece['bars'].astype(float), piece['notes'].astype(float)
    qpm = tempo_of(piece, rng)
    if begin is None:  # (most begin where the score does)
        begin = bars[0]
        if rng.random() < 0.15 and len(bars) > 24:
            begin = bars[rng.integers(4, len(bars) - 16)] + (rng.integers(0, 4) if rng.random() < 0.3 else 0)
    notes = notes[(notes[:, 0] >= begin - 1e-6) & (notes[:, 0] < begin + seconds * qpm / 60)]
    if len(notes) < 12:
        return None
    end = notes[:, 0].max()
    # the tempo: strict, or a slow walk, and slower at the ends of phrases
    loose = rng.choice([0, 0.02, 0.05, 0.1, 0.18], p=[0.25, 0.25, 0.2, 0.18, 0.12])
    grid = np.arange(begin, end + 8, 0.5)
    walk = np.cumsum(rng.normal(0, 1, len(grid)))
    walk = np.convolve(walk - np.linspace(walk[0], walk[-1], len(walk)), np.ones(5) / 5, 'same')
    walk = walk / (np.abs(walk).max() + 1e-6) * loose + rng.normal(0, loose / 4, len(grid))
    if loose >= 0.05 and rng.random() < 0.7:
        every, size = int(rng.choice([4, 8])), sig[0] * 4 / sig[1]
        for i in range(every, len(bars), every):
            if rng.random() < 0.6:
                near = (grid >= bars[i] - size * rng.uniform(0.4, 1)) & (grid < bars[i])
                walk[near] += np.linspace(0, rng.uniform(0.1, 0.6), near.sum())
    lead = rng.uniform(0, 3) if rng.random() < 0.8 else 0.0
    clock = lead + 0.05 + np.concatenate([[0], np.cumsum(0.5 * 60 / qpm * np.exp(walk))[:-1]])
    at = lambda q: np.interp(q, grid, clock)  # noqa: E731
    accent, jitter = rng.choice([0, 6, 14], p=[0.4, 0.3, 0.3]), rng.choice([0, 0.006, 0.014, 0.022])
    hold = rng.uniform(0.6, 1.0) if rng.random() < 0.75 else rng.uniform(1.0, 1.8)  # (the pedal)
    rolled = rng.choice([0, 0.01, 0.03], p=[0.6, 0.25, 0.15])  # (the notes of a chord one after the other)
    low = {round(q, 3): p for q, p in sorted(zip(notes[:, 0], -notes[:, 2]))}
    spread = rng.uniform(0, 12)
    events, heard = [], []
    where = np.searchsorted(bars, notes[:, 0] + 1e-4) - 1
    for (on, dur, pitch, program, drum, track), b in zip(notes, where):
        s = at(on) + (rng.normal(0, jitter) if jitter else 0)
        s += rolled * min(2, (pitch + low[round(on, 3)]) / 12) if rolled else 0
        e = max(s + 0.05, s + (at(on + dur) - at(on)) * hold)
        level = 78 + accent * {0: 1, 1: 0.5, 2: 0, 3: -0.6}[strength(on - bars[max(0, b)], sig)] + rng.normal(0, spread)
        events.append((max(0, s), e, int(pitch), int(program), int(drum), int(track), int(np.clip(level, 25, 120))))
    lost, more = rng.choice([0, 0.03, 0.08, 0.2]), rng.choice([0, 0.02, 0.06])
    off = rng.choice([0.01, 0.02, 0.035] if piece.get('kind') == 'melody' else [0.004, 0.01, 0.018])
    for s, e, pitch, program, drum, track, level in events:
        if rng.random() < lost:
            continue
        a = max(0, s + rng.normal(0, off))
        heard.append((a, max(a + 0.04, a + (e - s) * np.exp(rng.normal(-0.05, 0.2))), pitch, level, track, drum))
        if rng.random() < more:
            heard.append((a + rng.normal(0, off), a + (e - s) * rng.uniform(0.3, 1), int(np.clip(pitch + rng.choice([12, -12, 7, 19]), 21, 108)), level - 15, track, drum))
    return dict(qpm=qpm, sig=sig, grid=grid, clock=clock, bars=bars[(bars >= begin - 1e-6) & (bars <= end + 1e-6)], end=end, events=events,
                heard=np.array(sorted(heard), np.float32), id=piece['id'], src=piece['src'])


_synth = {}


def sound(events, font, rate=RATE):
    sys.path.insert(0, os.path.join(ROOT, 'py'))
    import tinysoundfont

    if font not in _synth:
        s = tinysoundfont.Synth(gain=-6, samplerate=rate)
        _synth[font] = s, s.sfload(FONT[font])
    synth, sf = _synth[font]
    synth.sounds_off()
    channel = {}
    for *_, program, drum, track, _ in events:
        if track not in channel:
            free = [c for c in range(16) if c != 9 and c not in channel.values()]
            channel[track] = 9 if drum else free[0] if free else 15
            synth.program_select(channel[track], sf, 128 if drum else 0, 0 if drum else min(127, max(0, program)))
    todo = sorted([(s, 1, channel[t], p, v) for s, e, p, g, d, t, v in events] + [(e, 0, channel[t], p, 0) for s, e, p, g, d, t, v in events], key=lambda x: (x[0], x[1]))
    out, now = [], 0
    for when, kind, ch, pitch, level in todo:
        n = int(when * rate) - now
        if n > 0:
            out.append(np.frombuffer(bytes(synth.generate(n)), np.float32).reshape(-1, 2).mean(1))
            now += n
        synth.noteon(ch, pitch, level) if kind else synth.noteoff(ch, pitch)
    out.append(np.frombuffer(bytes(synth.generate(rate)), np.float32).reshape(-1, 2).mean(1))
    x = np.concatenate(out)
    return x / (np.abs(x).max() + 1e-6) * 0.8


def variant(piece, rng):
    """The score as it is, by a piano alone, or its melody alone."""
    kind = os.environ.get('KIND') or str(rng.choice(['as it is', 'piano', 'melody'], p=[0.6, 0.25, 0.15]))
    notes = piece['notes']
    if kind == 'piano':
        notes = notes[notes[:, 4] == 0].copy()
        notes[:, 3], notes[:, 5] = rng.choice([0, 0, 0, 4]), 0
        _, first = np.unique(np.round(notes[:, [0, 2]], 3), axis=0, return_index=True)
        notes = notes[np.sort(first)]
    elif kind == 'melody':
        top = notes[notes[:, 4] == 0]
        top = top[top[:, 5] == np.unique(top[:, 5])[0]]
        top = top[np.lexsort((-top[:, 2], np.round(top[:, 0], 3)))]
        notes = top[np.concatenate([[True], np.diff(np.round(top[:, 0], 3)) > 0])].copy()
        notes[:, 3] = rng.choice([52, 73, 40, 71, 0, 65])
        notes[:, 1] = np.minimum(notes[:, 1], np.append(notes[1:, 0], 1e9) - notes[:, 0])
    return {**piece, 'notes': notes, 'kind': kind}


# ---------------------------------------------------------------- the listener: Beat This!, on the graphics card when there is one

def spectrogram(audio):
    """servico/beats.py's, without PyTorch (the same within 0.0001)."""
    import beats

    x = np.lib.stride_tricks.sliding_window_view(np.pad(audio.astype(np.float32), 512, mode='reflect'), 1024)[::441]
    window, bands = np.hanning(1025)[:-1].astype(np.float32), beats.bands().T
    return np.concatenate([np.log1p(1000 * (np.abs(np.fft.rfft(x[i:i + 1000] * window, axis=1)).astype(np.float32) / 32) @ bands) for i in range(0, len(x), 1000)])


class Listener:
    """The network as beats.py runs it, four pieces of 30 s at a time, by <L23K5>/final0.onnx (made here once from L34's weights)."""

    def __init__(self):
        path, l34 = os.path.join(ROOT, 'final0.onnx'), os.path.join(CACHE, 'leve', 'l34')
        if not os.path.exists(path):
            import torch

            sys.path[:0] = [os.path.join(l34, 'py'), os.path.join(l34, 'src-beat-this')]
            from beat_this.inference import load_model

            class Both(torch.nn.Module):
                def __init__(self, model):
                    super().__init__()
                    self.model = model

                def forward(self, x):
                    out = self.model(x)
                    return out['beat'], out['downbeat']

            torch.onnx.export(Both(load_model(os.path.join(l34, 'w', 'final0.ckpt'), 'cpu').eval()), (torch.randn(4, 1500, 128),), path, input_names=['x'], output_names=['beat', 'down'], opset_version=17, dynamo=False)
        sys.path.insert(0, os.path.join(ROOT, 'dml'))
        import onnxruntime

        self.session = onnxruntime.InferenceSession(path, providers=['DmlExecutionProvider', 'CPUExecutionProvider'])

    def many(self, spects):
        """[(beat, bar line)], the scores of each."""
        from beats import BORDER, CHUNK

        jobs = []
        for i, sp in enumerate(spects):
            starts = np.arange(-BORDER, len(sp) - BORDER, CHUNK - 2 * BORDER)
            if len(sp) > CHUNK - 2 * BORDER:
                starts[-1] = len(sp) - (CHUNK - BORDER)
            for s in starts:
                piece, full = sp[max(s, 0):min(s + CHUNK, len(sp))], np.zeros((CHUNK, 128), np.float32)
                full[max(0, -s):max(0, -s) + len(piece)] = piece
                jobs.append((i, s, full))
        heard = []
        for a in range(0, len(jobs), 4):
            x = np.zeros((4, CHUNK, 128), np.float32)
            for j, (_, _, full) in enumerate(jobs[a:a + 4]):
                x[j] = full
            both = self.session.run(None, {'x': x})
            heard += [(both[0][j], both[1][j]) for j in range(len(jobs[a:a + 4]))]
        outs = [[np.full(len(sp), -1000.0, np.float32) for sp in spects] for _ in range(2)]
        for (i, s, _), got in reversed(list(zip(jobs, heard))):
            for out, v in zip(outs, got):
                v = v[BORDER:-BORDER][:max(0, len(spects[i]) - (s + BORDER))]
                out[i][s + BORDER:s + BORDER + len(v)] = v
        return list(zip(*outs))


def played(job):
    piece, seed = job
    rng = np.random.default_rng(seed)
    v = variant(piece, rng)
    got = play(v, rng)
    if got is None or len(got['heard']) < 12:
        return None
    return {**got, 'kind': v['kind'], 'spect': spectrogram(sound(got.pop('events'), 'fluid')).astype(np.float16)}


def play_all(which, count, seed, name):
    from concurrent.futures import ProcessPoolExecutor

    rng = np.random.default_rng(seed)
    sung = lambda p: p['src'] == 'lieder' or any(52 <= (t[0] or 0) <= 54 for t in p['programs'])  # noqa: E731
    todo = draw([p for p in pieces(which) if not os.environ.get('KIND') or sung(p) or rng.random() < 0.3], count, rng)
    listener, rows, wait, part = Listener(), [], [], 0

    def hear():
        for got, (beat, down) in zip(wait, listener.many([g.pop('spect').astype(np.float32) for g in wait])):
            rows.append({**got, 'beat': beat.astype(np.float16), 'down': down.astype(np.float16)})
        wait.clear()

    def keep():
        nonlocal part
        pickle.dump(rows, open(os.path.join(ROOT, 'sim', f'{name}_{part}.pkl'), 'wb'))
        print(name, part, len(rows), time.strftime('%H:%M:%S'), flush=True)
        rows.clear()
        part += 1

    os.makedirs(os.path.join(ROOT, 'sim'), exist_ok=True)
    with ProcessPoolExecutor(int(os.environ.get('PROCS', 4))) as pool:
        for got in pool.map(played, [(p, seed * 100003 + i) for i, p in enumerate(todo)], chunksize=4):
            if got:
                wait.append(got)
            if len(wait) == 8:
                hear()
                if len(rows) >= 500:
                    keep()
    hear()
    keep()


# ---------------------------------------------------------------- what the network is shown, and how right each answer would be

def rightness(way, first, n, row):
    """For each of meter.CHOICES: whether the beat is the page's, and of the bar lines, the precision and the recall."""
    import meter

    upper, lower = row['sig']
    unit, compound = (1.5, True) if lower == 8 and upper % 3 == 0 else (1.0, False)
    quarters = np.interp(np.interp(np.arange(first, first + n), np.arange(len(way['times'])), way['times']), row['clock'], row['grid'])
    step = float(np.median(np.diff(quarters))) if n > 1 else 1.0
    beat = float(abs(np.log(step / unit)) < 0.08 and compound == way['compound'])
    bars = row['bars'][(row['bars'] >= quarters[0] - 0.25 * step) & (row['bars'] <= quarters[-1] + 0.5 * step)]
    out = []
    for count, line in meter.CHOICES:
        lines = quarters[line::count]
        near = np.abs(lines[:, None] - bars[None]) <= 0.25 * step + 1e-3
        out.append((beat, float(near.any(1).mean()), float(near.any(0).mean())) if len(lines) and len(bars) else (beat, 0.0, 0.0))
    return np.array(out, np.float32)


def shown(starts, stops, pitch, level, drum, beat, down):
    """The ways of reading the notes, and for each its table and what is said of the whole (meter.py)."""
    import meter
    import rhythm

    ways = rhythm.readings(list(zip(starts, stops)), beat.astype(float), rhythm.OPTIONS)[:14]
    tables = [meter.table(w, (starts, stops, pitch, level, drum), beat, down) for w in ways]
    about = np.concatenate([[meter.whole(w, t) for w, t in zip(ways, tables)], meter.beside(ways)], 1) if ways else []
    return ways, [t.astype(np.float16) for t in tables], about


def read_one(row):
    h = row['heard'].astype(float)
    ways, tables, about = shown(h[:, 0], h[:, 1], h[:, 2], h[:, 3], h[:, 5] > 0, row['beat'], row['down'])
    first = [int(np.floor(w['places'].min() + 1e-6)) for w in ways]
    return dict(sig=row['sig'], kind=row['kind'], ways=[(t, a, rightness(w, f, len(t), row)) for w, t, a, f in zip(ways, tables, about, first)])


def read_all(name, procs=5):
    from multiprocessing import Pool

    part = 0
    with Pool(procs) as pool:
        while os.path.exists(os.path.join(ROOT, 'sim', f'{name}_{part}.pkl')):
            rows = pickle.load(open(os.path.join(ROOT, 'sim', f'{name}_{part}.pkl'), 'rb'))
            pickle.dump([g for g in pool.imap(read_one, rows, chunksize=8) if g['ways']], open(os.path.join(ROOT, 'sim', f'{name}_{part}x.pkl'), 'wb'))
            print(name, part, time.strftime('%H:%M:%S'), flush=True)
            part += 1


# ---------------------------------------------------------------- the network (meter.network is the same, with numpy)

def torch_():
    sys.path.insert(0, os.path.join(ROOT, 'gpu'))
    import torch

    return torch


def model_of(features, whole, d=40, layers=3, wide=5, drop=0.15):
    torch = torch_()
    nn, fn = torch.nn, torch.nn.functional
    from meter import OPENING

    class Meter(nn.Module):
        def __init__(self):
            super().__init__()
            self.inp = nn.Linear(features, d)
            self.conv = nn.ModuleList([nn.Conv1d(d, d, wide, padding=(wide // 2) * 2 ** i, dilation=2 ** i) for i in range(layers)])
            self.at = nn.ModuleList([nn.Linear(c * d, 1) for c in (2, 3, 4)])
            self.way = nn.Sequential(nn.Linear(2 * d + whole, 32), nn.ReLU(), nn.Dropout(drop), nn.Linear(32, 1 + 3))
            self.long = nn.Parameter(torch.zeros(2))
            self.drop = nn.Dropout(drop)
            self.open = nn.Linear(OPENING * d, 9)
            nn.init.zeros_(self.open.weight)
            nn.init.zeros_(self.open.bias)

        def forward(self, x, there, about):
            """x [ways, beats, features], there [ways, beats], about [ways, whole] -> [ways, 9]"""
            h = torch.relu(self.inp(x)) * there[..., None]
            for c in self.conv:
                h = h + torch.relu(c(self.drop(h).transpose(1, 2)).transpose(1, 2)) * there[..., None]
            n, beats, out = there.sum(1).clamp(min=1), h.shape[1], []
            for count, line in zip((2, 3, 4), self.at):
                pos = fn.one_hot(torch.arange(beats, device=x.device) % count, count).float()
                mean = torch.einsum('wtd,tc->wcd', h, pos) / (there @ pos).clamp(min=1)[..., None]
                out += [line(torch.roll(mean, -k, 1).flatten(1)) for k in range(count)]
            s = torch.cat(out, 1) * torch.exp(self.long[0] + self.long[1] * torch.log(n / 64))[:, None]
            s = s + self.open(self.drop(fn.pad(h, (0, 0, 0, max(0, OPENING - beats)))[:, :OPENING].flatten(1)))
            w = self.way(torch.cat([h.sum(1) / n[:, None], h.max(1).values, about], 1))
            return s + w[:, :1] + w[:, 1:].repeat_interleave(torch.tensor([2, 3, 4], device=x.device), 1)

    return Meter()


def worth(r):
    """How good an answer is: the beat, the bar lines, and all of it right. Twice too many bar lines are worth less than half of them."""
    f = 2 * r[..., 1] * r[..., 2] / (r[..., 1] + r[..., 2] + 1e-9)
    return 0.35 * r[..., 0] + 0.35 * f * (r[..., 1] > 0.5) + 0.3 * ((r[..., 1] > 0.85) & (r[..., 2] > 0.85)) * r[..., 0]


def batch(items, rng=None, blind=0.15):
    """blind: how often what Beat This! says is hidden, for the network not to lean on it alone."""
    torch = torch_()
    ways = [w for it in items for w in it['ways']]
    x = np.zeros((len(ways), min(400, max(len(w[0]) for w in ways)), ways[0][0].shape[1]), np.float32)
    there, i = np.zeros(x.shape[:2], np.float32), 0
    for it in items:
        hide = rng is not None and rng.random() < blind
        for t, *_ in it['ways']:
            t = t[:x.shape[1]]
            x[i, :len(t)], there[i, :len(t)] = t, 1
            if hide:
                x[i, :, 21:24] = 0
            i += 1
    own = np.repeat(np.arange(len(items)), [len(it['ways']) for it in items])
    good = np.stack([worth(w[2]) for w in ways]).astype(np.float32)
    return [torch.from_numpy(v) for v in (x, there, np.stack([w[1] for w in ways]).astype(np.float32), good, own)]


def loss_of(s, good, own, count):
    """What the answer is worth on average, were it drawn by these chances; and, where the beat is right, the meter by itself."""
    torch = torch_()
    flat, u, o = s.flatten(), good.flatten(), own.repeat_interleave(9)
    most = lambda v, start: torch.zeros(count, device=s.device).scatter_reduce(0, o, v, 'amax', include_self=start)  # noqa: E731
    total = lambda v: torch.zeros(count, device=s.device).index_add(0, o, v)  # noqa: E731
    e = torch.exp(flat - most(flat, False).detach()[o])
    main = -torch.log(total(e * u) / total(e) / most(u, False).clamp(min=0.05) + 1e-3)
    right = good.max(1).values > 0.65
    more = torch.zeros((), device=s.device)
    if right.any():
        best = (good[right] >= good[right].max(1, keepdim=True).values - 1e-4).float()
        more = -torch.logsumexp(torch.log_softmax(s[right], 1) + torch.log(best + 1e-9), 1).mean()
    return main.mean() + 0.3 * more


def seen(model, items, title):
    """Of the answers: the beat right; the bar lines right, half of them, twice as many, wrong; all right; what they are worth."""
    torch = torch_()
    model.eval()
    by = collections.defaultdict(list)
    with torch.no_grad():
        for a in range(0, len(items), 24):
            part, at = items[a:a + 24], 0
            x, there, about, *_ = batch(part)
            s = model(x.to(model.long.device), there.to(model.long.device), about.to(model.long.device)).cpu().numpy()
            for it in part:
                own = s[at:at + len(it['ways'])]
                at += len(own)
                i, j = np.unravel_index(own.argmax(), own.shape)
                r = it['ways'][i][2][j]
                p, q = r[1] > 0.8, r[2] > 0.8
                by[it['sig']].append((r[0], p and q, p and not q, q and not p, not p and not q, r[0] * (p and q), float(worth(r))))
    rows = [(f'{k[0]}/{k[1]}', v) for k, v in sorted(by.items(), key=lambda x: -len(x[1]))] + [('all', sum(by.values(), []))]
    print(f'{title:10}{"n":>6}' + ''.join(f'{c:>8}' for c in ('beat', 'bars', 'half', 'double', 'wrong', 'right', 'worth')))
    for k, v in rows:
        print(f'{k:10}{len(v):6}' + ''.join(f'{100 * x:8.1f}' for x in np.mean(np.array(v, float), 0)), flush=True)


def teach(target, seed, dev, names, epochs=12, size=24, rate=2e-3):
    torch = torch_()
    load = lambda name: [r for part in range(99) if os.path.exists(os.path.join(ROOT, 'sim', f'{name}_{part}x.pkl')) for r in pickle.load(open(os.path.join(ROOT, 'sim', f'{name}_{part}x.pkl'), 'rb'))]  # noqa: E731
    train, dev = [r for n in names for r in load(n)], load(dev)
    torch.manual_seed(seed)
    rng, device = np.random.default_rng(seed), 'cuda' if torch.cuda.is_available() else 'cpu'
    model = model_of(train[0]['ways'][0][0].shape[1], len(train[0]['ways'][0][1])).to(device)
    optimizer = torch.optim.AdamW(model.parameters(), rate, weight_decay=1e-4)
    schedule = torch.optim.lr_scheduler.OneCycleLR(optimizer, rate * 2, total_steps=epochs * (len(train) // size) + 1, pct_start=0.15)
    for epoch in range(epochs):
        model.train()
        order, total = rng.permutation(len(train)), 0
        for a in range(0, len(train) - size + 1, size):
            part = [train[i] for i in order[a:a + size]]
            x, there, about, good, own = (v.to(device) for v in batch(part, rng))
            loss = loss_of(model(x, there, about), good, own, len(part))
            optimizer.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            schedule.step()
            total += float(loss)
        print('epoch', epoch, round(total / (len(train) // size), 3), time.strftime('%H:%M:%S'), flush=True)
    seen(model, dev, 'dev')
    torch.save({k: v.cpu() for k, v in model.state_dict().items()}, target)


def write(target, models):
    torch = torch_()
    out = {f'{i}.{k}': v.numpy().astype(np.float16) for i, p in enumerate(models) for k, v in torch.load(p, weights_only=True).items()}
    np.savez_compressed(target, **out)
    print(sum(v.size for v in out.values()), 'numbers,', os.path.getsize(target), 'bytes')


if __name__ == '__main__':
    what, *args = sys.argv[1:]
    if what == 'corpus':
        corpus()
    elif what == 'play':
        play_all(args[0], int(args[1]), int(args[2]), args[3])
    elif what == 'read':
        read_all(args[0], int(args[1]) if len(args) > 1 else 5)
    elif what == 'teach':
        teach(args[0], int(args[1]), args[2], args[3:])
    elif what == 'write':
        write(args[0], args[1:])
