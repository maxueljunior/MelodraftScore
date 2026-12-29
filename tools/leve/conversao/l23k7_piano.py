# Item L23k7: where servico/bars.npz comes from, the small network which follows the measure of a piano played by a person
# (servico/bars.py). Scores in the public domain are played by a program as people play them: the time bent as in recordings of
# people, or by rules, with fermatas, other speeds in the middle, rolled chords, ornaments and the pedal, in a room. Beat This!
# hears them, and rhythm.py puts their notes on the beats; the network learns which beats begin a measure, and where a beat is
# missing or is one too many. It learns too from what Beat This! hears in real recordings of people, and from l23k5_treino.py's.
#   python -I tools/leve/conversao/l23k7_piano.py people                          MusicNet's notes, and how people bend the time
#   python -I tools/leve/conversao/l23k7_piano.py hear                            what Beat This! hears in those recordings
#   python -I tools/leve/conversao/l23k7_piano.py draw <train|dev> <count> <seed> <name>     what is to be played, in parts of 500
#   python -I tools/leve/conversao/l23k7_piano.py play <name> <part>              one part, by PROCS processes (600 MB each)
#   python -I tools/leve/conversao/l23k7_piano.py real <name> <piano|others> <every> <seed>  the recordings, a minute at a time
#   python -I tools/leve/conversao/l23k7_piano.py before <name>                   the ones l23k5_treino.py played (t2)
#   python -I tools/leve/conversao/l23k7_piano.py read <name> [processes]         the ways of each one, and what is right in them
#   python -I tools/leve/conversao/l23k7_piano.py teach <out.pt> <seed> <epochs> <dev name,...> <name,...>
#   python -I tools/leve/conversao/l23k7_piano.py write <out.npz> <model.pt> ...  the numbers the service reads
# It runs with .cache/conversao/pyt, and also needs numba. All goes to <L23K7>, .cache/leve/l23k7: labels/, real/, sim/. RAM is
# short: one of these at a time, and OPENBLAS_NUM_THREADS=1 to play and to read.
#
# The scores are the ones of l23k5_treino.py (its corpus, split and composers), the piano's of PDMX with a bass and with chords,
# and all of OpenScore's songs and quartets, on the piano. The recordings of people are MusicNet's (Thickstun, Harchaoui and
# Kakade; CC BY 4.0; huggingface.co/datasets/DreamyWanderer/MusicNet), without the ones of the proofs of L23k5 and L23k6, any
# other recording of the same movements, and the works of ASAP (54 of a piano alone, 81 of others; read in 2026-12).
#
# The bars.npz in the repository is one network: 5 epochs, seed 1, on 8,705 examples (3,999 played for it, 3,269 of L23k5's, 424
# minutes of MusicNet's pianos, twice, and 589 of its other recordings). It was taught by the version of this file before the last,
# which also learned to choose among the ways of rhythm.py; that part is not in it, since choosing them anew made whole pieces
# worse. Networks taught by this version gave the same within what one start differs from another (docs/EVIDENCE.md, L23k7).
import collections
import csv
import glob
import json
import math
import os
import pickle
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, 'servico')]
import bars as B  # noqa: E402
import l23k5_treino as T  # noqa: E402
import meter  # noqa: E402
import rhythm  # noqa: E402

ROOT = os.path.join(T.CACHE, 'leve', 'l23k7')
WAYS, LONGEST = 14, 288  # the ways of each one and the beats of each way which are kept


def at(*path):
    return os.path.join(ROOT, *path)


def parts(name, kind=''):
    """The files of a name, which are in parts."""
    part = 0
    while os.path.exists(at('sim', f'{name}_{part}{kind}.pkl')):
        yield at('sim', f'{name}_{part}{kind}.pkl')
        part += 1


def load(path):
    with open(path, 'rb') as f:
        return pickle.load(f)


def save(path, what):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + '~', 'wb') as f:
        pickle.dump(what, f)
    os.replace(path + '~', path)


# ---------------------------------------------------------------- the recordings of people

def musicnet():
    """(the ones of a piano alone, the others) which no proof has, and the facts of each one"""
    import l23k6_outros as K6

    with open(os.path.join(T.ROOT, 'src', 'musicnet_metadata.csv'), encoding='utf-8') as f:
        meta = {r['id']: r for r in csv.DictReader(f)}
    work = lambda r: (r['composer'], r['composition'], r['movement'][:2])  # noqa: E731
    proofs = [i for d in (os.path.join(T.CACHE, 'leve', 'l23k6'), T.ROOT) for i in json.load(open(os.path.join(d, 'proof', 'items.json')))]
    used = {work(meta[i['name']]) for i in proofs if 'musicnet' in i['set'] or 'mn_piano' in i['set']}
    left, known = [r for r in meta.values() if work(r) not in used], K6.asap_has(K6.known_by_asap())
    alone = [r['ensemble'] == 'Solo Piano' for r in left]
    return [r['id'] for r, a in zip(left, alone) if a and not known(r)], [r['id'] for r, a in zip(left, alone) if not a], meta


def download(name, tries=4):
    import urllib.request

    there = json.load(open(os.path.join(T.ROOT, 'musicnet', 'files.json')))
    path = next(p for p in there if p.startswith('data/') and p.endswith('/' + name))
    for k in range(tries):
        try:
            return urllib.request.urlopen('https://huggingface.co/datasets/DreamyWanderer/MusicNet/resolve/main/' + path, timeout=300).read()
        except OSError:
            time.sleep(3 + 5 * k)
    raise SystemExit(f'{path} did not come')


def aligned(name):
    """The notes of a recording [(start, end, start and end in quarters, pitch, program)], its bar lines in quarters, the meter of
    each one, and the second of each quarter. None when the file it was aligned with does not say its meter."""
    import mido

    found = glob.glob(os.path.join(T.ROOT, 'musicnet', 'musicnet_midis', '*', name + '_*.mid'))
    try:
        midi, meters = mido.MidiFile(found[0]), set()
    except (IndexError, OSError):
        return None
    for track in midi.tracks:
        now = 0
        for m in track:
            now += m.time
            if m.type == 'time_signature':
                meters.add((now / midi.ticks_per_beat, m.numerator, m.denominator))
    meters = sorted(meters)
    if not meters or meters[0][0] > 0 or len({m[1:] for m in meters if m[0] == 0}) > 1:
        return None
    with open(at('labels', name + '.csv')) as f:
        rows = np.array(sorted((int(r['start_time']) / 44100, int(r['end_time']) / 44100, float(r['start_beat']), float(r['end_beat']), int(r['note']), int(r['instrument']))
                               for r in csv.DictReader(f)))
    lines, sigs, now, k = [], [], 0.0, 0
    while now <= rows[:, 2].max() + 1e-3:
        while k + 1 < len(meters) and meters[k + 1][0] <= now + 1e-3:
            k += 1
        lines.append(now)
        sigs.append(meters[k][1:])
        now += meters[k][1] * 4 / meters[k][2]
    q = np.unique(np.round(rows[:, 2], 3))
    s = np.maximum.accumulate([np.median(rows[np.abs(rows[:, 2] - v) < .002, 0]) for v in q])
    return dict(id=name, rows=rows, bars=np.array(lines), sigs=sigs, q=q, s=s)


def people():
    alone, others, _ = musicnet()
    out = []
    os.makedirs(at('labels'), exist_ok=True)
    for name in alone + others:
        if not os.path.exists(at('labels', name + '.csv')):
            data = download(name + '.csv')
            open(at('labels', name + '.csv'), 'wb').write(data)
        got = aligned(name)
        if got:
            out.append({**got, 'piano': name in alone})
    save(at('people.pkl'), out)
    print(len(alone), len(others), 'with a meter', len(out))


def hear():
    import soxr

    alone, others, _ = musicnet()
    listener = T.Listener()
    os.makedirs(at('real'), exist_ok=True)
    for name in alone + others:
        if os.path.exists(at('real', name + '.npz')):
            continue
        data = download(name + '.wav')
        begin = data.index(b'data') + 8
        audio = soxr.resample(np.frombuffer(data[begin:begin + (len(data) - begin) // 4 * 4], '<f4'), 44100, T.RATE, quality='HQ').astype(np.float32)
        (beat, down), = listener.many([T.spectrogram(audio)])
        np.savez(at('real', name + '.npz'), beat=beat.astype(np.float16), down=down.astype(np.float16))
        print(name, round(len(audio) / T.RATE), 's', flush=True)


def real(name, which, every, seed):
    """A minute of each recording every so many seconds, its notes a little off, as an engine hears them."""
    rng, out = np.random.default_rng(seed), []
    for d in load(at('people.pkl')):
        path = at('real', d['id'] + '.npz')
        if d['piano'] != (which == 'piano') or not os.path.exists(path):
            continue
        heard, n, t0 = np.load(path), d['rows'], 0.0
        end = len(heard['beat']) / meter.FPS
        while t0 < min(end, d['s'][-1]) - 25:
            t1 = min(end, t0 + 60)
            m = n[(n[:, 0] >= t0 + .02) & (n[:, 0] < t1 - .02)]
            if len(m) > 25:
                on, zero = m[:, 0] - t0 + rng.normal(0, .007, len(m)), np.zeros(len(m))
                notes = np.stack([np.maximum(0, on), np.maximum(on + .05, m[:, 1] - t0), m[:, 4], 70 + rng.normal(0, 6, len(m)), zero, zero], 1)
                notes = notes[rng.random(len(notes)) > rng.choice([0, .02, .05])]
                q0, q1 = m[:, 2].min(), m[:, 2].max()
                near = (d['q'] >= q0 - 4) & (d['q'] <= q1 + 4)
                clock = np.maximum.accumulate(d['s'][near] - t0 + np.arange(near.sum()) * 1e-6)
                sig = collections.Counter(tuple(s) for s, u in zip(d['sigs'], d['bars']) if q0 <= u <= q1).most_common(1)
                lines = d['bars'][(d['bars'] >= q0 - 1e-6) & (d['bars'] <= q1 + 1e-6)]
                if sig and len(lines) > 3:
                    a, b = int(t0 * meter.FPS), int(t1 * meter.FPS)
                    out.append(dict(sig=sig[0][0], grid=d['q'][near], clock=clock, bars=lines, heard=np.array(sorted(map(tuple, notes)), np.float32), kind='real ' + which,
                                    beat=heard['beat'][a:b], down=heard['down'][a:b]))
            t0 += every
    print(len(out), collections.Counter(r['sig'] for r in out).most_common())
    for k in range(0, len(out), 500):
        save(at('sim', f'{name}_{k // 500}.pkl'), out[k:k + 500])


# ---------------------------------------------------------------- the player

_people = []


def as_people(lines, begin, end, sig, rng):
    """(places in quarters, how much slower each one is, a logarithm), as a person played another piece, measure for measure."""
    if not _people:
        _people.extend(d for d in load(at('people.pkl')) if len(d['bars']) >= 12)
    size, unit = sig[0] * 4 / sig[1], 1.5 if sig[1] == 8 and sig[0] % 3 == 0 else 4 / sig[1]
    chance = np.array([2.0 if d['piano'] else 1.0 for d in _people])
    d = _people[rng.choice(len(_people), p=chance / chance.sum())]
    grid = np.arange(np.floor(begin), end + 8 + unit, unit / 2)
    zero = lines[0] if lines[1] - lines[0] > size - .01 else lines[1] - size
    where = (grid - zero) / size
    room, need = len(d['bars']) - 2, where[-1] - where[0] + 1
    there = where - where[0] + (int(rng.integers(0, max(1, int(room - need)))) if room > need else 0) + where[0] % 1
    there = np.minimum(np.abs((there + room) % (2 * room) - room), room)  # (there and back, when it is short)
    half, count = .5 / round(size / unit), np.arange(len(d['bars']))
    a, b = np.interp(np.maximum(there - half, 0), count, d['bars']), np.interp(np.minimum(there + half, room + 1), count, d['bars'])
    slow = np.log(np.maximum(np.interp(b, d['q'], d['s']) - np.interp(a, d['q'], d['s']), 1e-3) / np.maximum(b - a, 1e-3))
    return grid, np.clip((slow - np.median(slow)) * rng.uniform(.7, 1.4), -1.2, 1.6)


def by_rules(grid, lines, sig, rng):
    """A slow walk of the tempo, and slower at the ends of phrases."""
    size, loose = sig[0] * 4 / sig[1], rng.uniform(.03, .3)
    walk = np.cumsum(rng.normal(0, 1, len(grid)))
    walk = np.convolve(walk - np.linspace(walk[0], walk[-1], len(walk)), np.ones(9) / 9, 'same')
    slow = walk / (np.abs(walk).max() + 1e-6) * loose + rng.normal(0, loose / 5, len(grid))
    every = int(rng.choice([2, 4, 4, 8]))
    for i in range(every, len(lines), every):
        if rng.random() < .7:
            near = (grid >= lines[i] - size * rng.uniform(.3, 1)) & (grid < lines[i])
            slow[near] += np.linspace(0, rng.uniform(.1, .9), near.sum())
    return slow


def held(slow, grid, lines, rng):
    """Fermatas, and passages at another speed."""
    slow = slow.copy()
    if rng.random() < .3:
        for _ in range(int(rng.integers(1, 4))):
            i = rng.integers(0, len(grid))
            slow[i:i + int(rng.integers(1, 3))] += rng.uniform(.5, 1.6)
    if rng.random() < .22 and len(lines) > 12:
        i = int(rng.integers(4, len(lines) - 4))
        j = min(len(lines) - 1, i + int(rng.integers(4, 40)))
        slow[(grid >= lines[i]) & (grid < lines[j])] += rng.choice([-1, 1]) * rng.uniform(.15, .75)
    return slow


def perform(piece, rng, seconds=60):
    """The events for the synthesizer, the notes as Transkun would write them down, and at which second each quarter is."""
    sig, lines, notes = piece['sig'], piece['bars'].astype(float), piece['notes'].astype(float)
    qpm = T.tempo_of(piece, rng)
    if sig in ((3, 4), (3, 8)) and rng.random() < .15:  # (a scherzo: one beat to the measure)
        qpm = rng.uniform(200, 380) * (1 if sig[1] == 4 else .5)
        starts = np.unique(np.round(notes[:, 0], 2))
        qpm /= max(1, len(starts) / max(4, starts[-1] - starts[0]) * qpm / 60 / 11)
    begin = lines[0]
    if rng.random() < .3 and len(lines) > 24:
        begin = lines[rng.integers(4, len(lines) - 16)] + (rng.integers(0, 4) if rng.random() < .3 else 0)
    notes = notes[(notes[:, 0] >= begin - 1e-6) & (notes[:, 0] < begin + seconds * qpm / 60)]
    if len(notes) < 12:
        return None
    end, how = notes[:, 0].max(), rng.random()
    if how < .6:
        grid, slow = as_people(lines, begin, end, sig, rng)
    else:
        grid = np.arange(np.floor(begin), end + 8, .5)
        slow = by_rules(grid, lines, sig, rng) if how < .85 else rng.normal(0, .01, len(grid))
    if how < .9:
        slow = held(slow, grid, lines, rng)
    lead = rng.uniform(0, 3) if rng.random() < .8 else 0.0
    clock = np.concatenate([[0], np.cumsum((grid[1] - grid[0]) * 60 / qpm * np.exp(slow))[:-1]])
    clock = clock - np.interp(begin, grid, clock) + lead + .1
    when = lambda q: np.interp(q, grid, clock)  # noqa: E731
    notes = notes[when(notes[:, 0]) < seconds + lead]
    if len(notes) < 12:
        return None
    end = notes[:, 0].max()
    accent, jitter = rng.choice([0, 5, 12], p=[.4, .35, .25]), rng.choice([.004, .008, .014, .022])
    hold = rng.uniform(.6, 1.0) if rng.random() < .4 else rng.uniform(1.0, 2.2)  # (the pedal)
    rolled, hands = rng.choice([0, .01, .03, .05], p=[.5, .25, .15, .1]), rng.choice([0, .012, .03], p=[.5, .3, .2]) * rng.choice([-1, 1, 1])
    notes = notes[np.lexsort((notes[:, 2], np.round(notes[:, 0], 3)))]
    _, first, many = np.unique(np.round(notes[:, 0], 3), return_index=True, return_counts=True)
    rank, top = np.arange(len(notes)) - np.repeat(first, many), np.repeat(first + many - 1, many) == np.arange(len(notes))
    spread, sing = rng.uniform(2, 10), rng.uniform(0, 14)
    graces, trills = rng.choice([0, .01, .04], p=[.55, .3, .15]), rng.choice([0, .02, .08], p=[.6, .25, .15])
    events = []
    for (on, long, pitch, *_), b, r, tune in zip(notes, np.searchsorted(lines, notes[:, 0] + 1e-4) - 1, rank, top):
        s = when(on) + rng.normal(0, jitter) + rolled * min(r, 5) + (hands if tune else 0)
        lasts, pitch = when(on + long) - when(on), int(pitch)
        e = max(s + .05, s + lasts * hold)
        level = 70 + sing * tune + accent * {0: 1, 1: .5, 2: 0, 3: -.6}[T.strength(on - lines[max(0, b)], sig)] + rng.normal(0, spread)
        level, s = int(np.clip(level, 22, 120)), max(0, s)
        if tune and rng.random() < graces and s > .15:
            events.append((s - rng.uniform(.05, .11), s, pitch + int(rng.choice([-2, -1, 1, 2])), level - 8))
        if tune and long >= .9 and lasts > .35 and rng.random() < trills:
            x, up, pace, k = s, int(rng.choice([1, 2])), rng.uniform(.055, .09), 0
            while x < s + lasts * .8:
                events.append((x, x + pace, pitch + up * (k % 2), level - 4))
                x += pace * rng.uniform(.9, 1.1)
                k += 1
            continue
        events.append((s, e, pitch, level))
    lost, more, off = rng.choice([0, .01, .03, .08], p=[.3, .35, .25, .1]), rng.choice([0, .01, .03]), rng.choice([.003, .007, .012])
    heard = []
    for s, e, pitch, level in events:
        if rng.random() < lost:
            continue
        a = max(0, s + rng.normal(0, off))
        heard.append((a, max(a + .04, a + (e - s) * np.exp(rng.normal(-.05, .15))), pitch, level, 0, 0))
        if rng.random() < more:
            heard.append((a + rng.normal(0, off), a + (e - s) * rng.uniform(.3, 1), int(np.clip(pitch + rng.choice([12, -12, 7, 19]), 21, 108)), level - 15, 0, 0))
    return dict(sig=sig, grid=grid, clock=clock, bars=lines[(lines >= begin - 1e-6) & (lines <= end + 1e-6)], heard=np.array(sorted(heard), np.float32), kind='people',
                events=[(max(0, s), e, int(np.clip(p, 21, 108)), 0, 0, 0, v) for s, e, p, v in events])


def room(x, rng):
    """A room, a microphone which does not hear everything as loud, and noise."""
    from scipy.signal import fftconvolve

    if rng.random() < .7:
        n = int(T.RATE * rng.uniform(.15, 1.6))
        echo = rng.normal(0, 1, n) * np.exp(-6.9 * np.arange(n) / n)
        echo[:int(.01 * T.RATE)] = 0
        echo = np.convolve(echo, np.ones(6) / 6, 'same')
        x = x + rng.uniform(.05, .5) * fftconvolve(x, echo / (np.sqrt((echo ** 2).sum()) + 1e-9))[:len(x)]
    if rng.random() < .6:
        bands = np.interp(np.fft.rfftfreq(4096, 1 / T.RATE), [0, 100, 400, 1500, 5000, 11025], rng.normal(0, .5, 6) - np.array([.3, 0, 0, 0, .3, .8]) * rng.uniform(0, 2))
        x = fftconvolve(x, np.roll(np.fft.irfft(np.exp(bands)), 2048) * np.hanning(4096), 'same')
    x = x / (np.abs(x).max() + 1e-6) * .8
    return (x + rng.normal(0, 1, len(x)) * rng.choice([0, .0005, .002, .006])).astype(np.float32)


def performed(job):
    piece, seed = job
    rng, n = np.random.default_rng(seed), piece['notes']
    n = n[n[:, 4] == 0].copy()
    n[:, 3] = n[:, 5] = 0
    _, first = np.unique(np.round(n[:, [0, 2]], 3), axis=0, return_index=True)
    got = perform({**piece, 'notes': n[np.sort(first)]}, rng)
    if got is None or len(got['heard']) < 12:
        return None
    return {**got, 'spect': T.spectrogram(room(T.sound(got.pop('events'), 'fluid'), rng)).astype(np.float16)}


def scores(side):
    """The piano's, with a bass and with chords, and the songs and quartets."""
    out = []
    for src in ('pdmx', 'lieder', 'quartets'):
        for p in load(os.path.join(T.ROOT, 'corpus', src + '.pkl')):
            if p['sig'] not in T.METERS or T.split(p) != side:
                continue
            if src == 'pdmx':
                alone = len(p['programs']) <= 2 and all(not d and 0 <= (g or 0) < 8 for g, d, *_ in p['programs'])
                thick = len(p['notes']) / max(1, len(np.unique(np.round(p['notes'][:, 0], 3))))
                if not alone or np.mean(p['notes'][:, 2] < 55) <= .05 or thick <= 1.15 or any(c in f"{p['composer'] or ''} {p['title'] or ''}".lower() for c in T.COMPOSERS):
                    continue
            elif 'winterreise' in p['title'].lower():  # (another set of the known ones)
                continue
            out.append(p)
    return out


def draw(side, count, seed, name):
    rng, found = np.random.default_rng(seed), scores(side)
    by = collections.Counter(p['sig'] for p in found)
    busy = np.array([len(p['notes']) / max(8, p['notes'][-1, 0] - p['notes'][0, 0]) for p in found])  # (the simplest is what meter.py knows)
    weight = np.array([by[p['sig']] ** -.35 * (1.0 if p['src'] == 'pdmx' else 2.5) for p in found]) * np.clip(busy / 3, .3, 1.5)
    todo = [{k: found[i][k] for k in ('sig', 'bars', 'notes', 'qpm', 'text', 'src') if k in found[i]} for i in rng.choice(len(found), min(count, len(found)), replace=False, p=weight / weight.sum())]
    print(len(found), len(todo), collections.Counter(p['sig'] for p in todo).most_common())
    for k in range(0, len(todo), 500):
        save(at('sim', f'{name}_{k // 500}j.pkl'), [(p, seed * 100003 + k + i) for i, p in enumerate(todo[k:k + 500])])


def play(name, part):
    from concurrent.futures import ProcessPoolExecutor

    todo, listener, rows, wait = load(at('sim', f'{name}_{part}j.pkl')), T.Listener(), [], []

    def listen():
        for got, (beat, down) in zip(wait, listener.many([g.pop('spect').astype(np.float32) for g in wait])):
            rows.append({**got, 'beat': beat.astype(np.float16), 'down': down.astype(np.float16)})
        wait.clear()

    with ProcessPoolExecutor(int(os.environ.get('PROCS', 4))) as pool:
        for got in pool.map(performed, todo, chunksize=4):
            if got:
                wait.append(got)
            if len(wait) == 4:
                listen()
    if wait:
        listen()
    save(at('sim', f'{name}_{part}.pkl'), rows)
    print(name, part, len(rows))


def before(name):
    out = [{**r, 'kind': 'before ' + r['kind'].split()[0]} for path in sorted(glob.glob(os.path.join(T.ROOT, 'sim', 't2_[0-9].pkl'))) for r in load(path)
           if r['kind'] != 'melody' and not r['heard'][:, 5].any()]
    for k in range(0, len(out), 500):
        save(at('sim', f'{name}_{k // 500}.pkl'), out[k:k + 500])
    print(len(out))


# ---------------------------------------------------------------- what the network reads, and what is right

def right(way, n, clock, grid, lines, sig):
    """(of each beat 1 for a bar line, 0 for none and 2 when it cannot be told; the beats from one bar line to the next; is the
    beat the page's; how many of the bar lines are on beats)"""
    unit, compound = (1.5, True) if sig[1] == 8 and sig[0] % 3 == 0 else (1.0, False)
    times, first = way['times'], int(math.floor(way['places'].min() + 1e-6))
    q = np.interp(np.interp(np.arange(first, first + n), np.arange(len(times)), times), clock, grid)
    step = max(float(np.median(np.diff(q))), .1) if n > 1 else 1.0
    if len(lines) > 3 and lines[1] - lines[0] < .9 * np.median(np.diff(lines)):  # (the music of a pickup begins on no bar line)
        lines = lines[1:]
    mark, where = np.zeros(n, np.int8), []
    inside = lines[(lines >= q[0] - .3 * step) & (lines <= q[-1] + .3 * step)]
    for b in inside:
        i, j = int(np.abs(q - b).argmin()), int(np.searchsorted(q, b))
        if abs(q[i] - b) <= .26 * step:
            mark[i] = 1
            where.append(i)
        else:
            mark[max(0, j - 1):j + 1] = 2
            where.append(j - .5)
    many = float(np.median(np.diff(where))) if len(where) > 2 else 0.0
    return mark, many, abs(math.log(step / unit)) < .08 and compound == way['compound'], sum(isinstance(w, int) for w in where) / max(1, len(inside))


def read_one(row):
    starts, stops, pitch, level, _, drum = row['heard'].astype(float).T
    notes, beat, down = (starts, stops, pitch, level, drum > 0), row['beat'].astype(float), row['down'].astype(float)
    ways = rhythm.readings(list(zip(starts, stops)), beat, rhythm.OPTIONS)[:WAYS]
    if not ways:
        return None
    out = []
    for w in ways:
        rows = B.table(w, notes, beat, down)
        mark, *rest = right(w, len(rows), row['clock'], row['grid'], row['bars'], row['sig'])
        out.append((rows[:LONGEST].astype(np.float16), (mark[:LONGEST], *rest)))
    return dict(sig=row['sig'], kind=row['kind'], own=meter.choose(ways, notes, beat, down), ways=out)


def read(name, procs=4):
    from multiprocessing import Pool

    with Pool(int(procs)) as pool:
        for path in parts(name):
            if not os.path.exists(path[:-4] + 'x.pkl'):
                save(path[:-4] + 'x.pkl', [r for r in pool.imap(read_one, load(path), chunksize=8) if r])
                print(path, flush=True)


# ---------------------------------------------------------------- the network (bars.network, and its training)

START, SIZE = np.array([0, 2, 5]), np.array([2, 3, 4])
ALL = 511


def chain():
    """The sum over every way to count the beats, in C speed, with its gradient, and only over the places allowed at each beat."""
    import numba

    @numba.njit(cache=False, parallel=True)
    def run(E, J, S, L, M, G, dE, dJ, dS, Z):
        """E [ways, beats, 9] the places, J [ways, beats, 2] the breaks, S [ways, 9] the first beat, L [ways] how many beats, M [ways,
        K, beats] the places allowed (bits): Z [ways, K, 3], and, by the weights G of these, the gradients dE, dJ and dS."""
        for b in numba.prange(M.shape[0]):
            n = L[b]
            for k in range(M.shape[1]):
                for c in range(3):
                    g, s0, m = G[b, k, c], START[c], SIZE[c]
                    if g == 0.0 and Z[b, k, c] != 1.0 or not M[b, 1, 0] >> s0 & (1 << m) - 1:  # (a count which does not matter)
                        continue
                    a = np.full((n, m), -1e30)
                    for p in range(m):
                        if M[b, k, 0] >> (s0 + p) & 1:
                            a[0, p] = S[b, s0 + p] + E[b, 0, s0 + p]
                    for t in range(1, n):
                        for p in range(m):
                            if not (M[b, k, t] >> (s0 + p) & 1):
                                continue
                            x, y, z = a[t - 1, (p - 1) % m], a[t - 1, (p - 2) % m] + J[b, t, 0], a[t - 1, p] + J[b, t, 1]
                            h = max(x, y, z)
                            if h > -1e29:
                                a[t, p] = h + np.log(np.exp(x - h) + np.exp(y - h) + np.exp(z - h)) + E[b, t, s0 + p]
                    h = a[n - 1].max()
                    total = h + np.log(np.exp(a[n - 1] - h).sum()) if h > -1e29 else -1e30
                    Z[b, k, c] = total
                    if g == 0.0 or total < -1e29:
                        continue
                    v = np.full((n, m), -1e30)
                    v[n - 1] = 0.0
                    for t in range(n - 1, -1, -1):
                        for p in range(m):
                            q = a[t, p] + v[t, p] - total
                            if q > -30:
                                dE[b, t, s0 + p] += g * np.exp(q)
                        if t == 0:
                            break
                        for p in range(m):  # (from the place p of the beat before)
                            if a[t - 1, p] < -1e29:
                                continue
                            w, best = np.empty(3), -1e30
                            for u in range(3):
                                q = (p + (1, 2, 0)[u]) % m
                                w[u] = v[t, q] + E[b, t, s0 + q] + (0.0 if u == 0 else J[b, t, u - 1]) if M[b, k, t] >> (s0 + q) & 1 else -1e30
                                best = max(best, w[u])
                            if best < -1e29:
                                continue
                            v[t - 1, p] = best + np.log(np.exp(w - best).sum())
                            for u in (1, 2):
                                x = a[t - 1, p] + w[u] - total
                                if x > -30:
                                    dJ[b, t, u - 1] += g * np.exp(x)
                    for p in range(m):
                        q = a[0, p] + v[0, p] - total
                        if q > -30:
                            dS[b, s0 + p] += g * np.exp(q)

    def sums(E, J, S, L, M, G=None):
        Z, d = np.ones((*M.shape[:2], 3)), [np.zeros_like(x) for x in (E, J, S)]
        run(E, J, S, L, M, np.zeros_like(Z) if G is None else G, *d, Z)
        return Z if G is None else d

    return sums


def bars_network(features, d=48, layers=4, drop=.2):
    import torch
    from torch import nn
    from torch.nn import functional as F

    sums = chain()

    class Sums(torch.autograd.Function):
        @staticmethod
        def forward(ctx, E, J, S, L, M):
            ctx.data = *(x.detach().double().numpy() for x in (E, J, S)), L, M
            return torch.from_numpy(sums(*ctx.data)).float()

        @staticmethod
        def backward(ctx, G):
            return (*(torch.from_numpy(x).float() for x in sums(*ctx.data, G.double().numpy())), None, None)

    class Bars(nn.Module):
        def __init__(self):
            super().__init__()
            self.inp = nn.Linear(features, d)
            self.conv = nn.ModuleList([nn.Conv1d(d, d, 5, padding=2 * 2 ** i, dilation=2 ** i) for i in range(layers)])
            self.at, self.breaks, self.open = nn.Linear(d, 9), nn.Linear(d, 2), nn.Linear(meter.OPENING * d, 9)
            self.drop = nn.Dropout(drop)
            # (it begins from what the networks of meter.py think, with no breaks: it learns only what to change)
            self.trust = nn.Parameter(torch.tensor(.35))
            for layer in (self.at, self.breaks, self.open):
                nn.init.zeros_(layer.weight)
                nn.init.zeros_(layer.bias)
            nn.init.constant_(self.breaks.bias, -5.0)

        def forward(self, x, there, L, masks):
            """(the sums of the ways to count within each mask, [ways, masks, 3]; and what bars.network gives)"""
            h = torch.relu(self.inp(x)) * there[..., None]
            for c in self.conv:
                h = h + torch.relu(c(self.drop(h).transpose(1, 2)).transpose(1, 2)) * there[..., None]
            g = self.drop(h)
            E, J = (self.at(g) + self.trust * x[..., -9:]) * there[..., None], -F.softplus(-self.breaks(g))
            S = self.open(self.drop(F.pad(h, (0, 0, 0, max(0, meter.OPENING - h.shape[1])))[:, :meter.OPENING].flatten(1)))
            return Sums.apply(E, J, S, L, masks), E, J, S

    return Bars()


def wanted(item, i):
    """(the places each beat may have, for each count, as bits; how much each count matters [3]) of a way. What is right with a
    count of 4 where the page has 2, that every bar line written is one; with 2 for 4, that every one of the page is written. Where
    nothing can be right, meter.py's own reading stays as it is."""
    mark, many, _, on = item['ways'][i][1]
    way, count, first = item['own']
    bits, weight = np.zeros(len(mark), int), np.zeros(3)
    for k, c in enumerate(B.COUNTS):
        mine, line, others = way == i and count == c, 1 << int(START[k]), (1 << int(START[k] + SIZE[k])) - (2 << int(START[k]))
        r = c / many if many >= 1.5 and on >= .4 else 0
        if r and abs(r - 1) < .13:
            bits += np.where(mark == 1, line, np.where(mark == 0, others, line + others))
            weight[k] = (2 if mine else .6) * on
        elif r and abs(r - round(r)) < .1 and round(r) in (2, 3, 4):
            bits += np.where(mark == 0, others, line + others)
            weight[k] = (1.4 if mine else .15) * on
        elif r and abs(1 / r - round(1 / r)) < .1 and round(1 / r) in (2, 3, 4):
            bits += np.where(mark == 1, line, line + others)
            weight[k] = (1.4 if mine else .15) * on
        elif mine:
            bits += 1 << START[k] + (np.arange(len(mark)) - first) % c
            weight[k] = .5
    return bits, weight


def batch(items, rng=None, blind=.12, most=4):
    """Of each one, the way meter.py chose, and some of the others the page may be read in."""
    import torch

    todo = []
    for it in items:
        own = it['own'][0]
        found = [(i, *wanted(it, i)) for i in range(len(it['ways']))]
        others = [f for f in found if f[0] != own and f[2].any()]
        if rng is not None and len(others) > most - 1:
            chance = np.array([f[2].max() for f in others])
            others = [others[k] for k in rng.choice(len(others), most - 1, replace=False, p=chance / chance.sum())]
        hide = rng is not None and rng.random() < blind  # (what Beat This! heard, now and then, is not told)
        todo += [(it['ways'][i][0], bits, weight, hide) for i, bits, weight in [f for f in found if f[0] == own] + (others if rng is not None else [])]
    longest = max(len(rows) for rows, *_ in todo)
    x, there, masks = np.zeros((len(todo), longest, todo[0][0].shape[1]), np.float32), np.zeros((len(todo), longest), np.float32), np.full((len(todo), 2, longest), ALL)
    for i, (rows, bits, _, hide) in enumerate(todo):
        n = len(rows)
        x[i, :n], there[i, :n], masks[i, 1, :n] = rows, 1, bits
        if hide:
            x[i, :, 21:24] = x[i, :, 44:48] = 0
            x[i, :, 51:] = 0
    return (torch.from_numpy(x), torch.from_numpy(there), there.sum(1).astype(np.int64), masks), torch.from_numpy(np.array([t[2] for t in todo], np.float32))


def loss_of(Z, weight):
    """How unlikely what is right is. One which is hopeless weighs little more than one which is only bad."""
    import torch

    path = (Z[:, 1] - Z[:, 0]).clamp(min=-60) * (weight > 0)
    return ((-torch.log(torch.exp(path) + 1e-3) - .03 * path) * weight).sum() / weight.sum()


def tell(model, items, title):
    """Of the ones the network was not taught on, precision and recall of the bar lines, by how sure it has to be."""
    import torch

    model.eval()
    got, sure = [], (1e9, 8, 5, 3, 1, 0)
    with torch.no_grad():
        for k in range(0, len(items), 16):
            _, E, J, S = (v.double().numpy() for v in model(*batch(items[k:k + 16])[0]))
            for i, it in enumerate(items[k:k + 16]):
                way, count, first = it['own']
                mark = it['ways'][way][1][0]
                said = E[i, :len(mark)], J[i, :len(mark)], S[i]
                new = B.path(*said, count)
                lead, both = B.score(*said, count, *new) - B.score(*said, count, first), []
                for line, broken in ((first, []), new):
                    place, broken, begins = -line % count, dict(broken), np.zeros(len(mark), bool)
                    for t in range(len(mark)):
                        place = (place + ((1, 2, 0)[broken.get(t, 0)] if t else 0)) % count
                        begins[t] = place == 0 and broken.get(t) != -1
                    hits = ((mark == 1) & begins).sum()
                    p, r = hits / max(1, begins.sum()), hits / max(1, (mark == 1).sum() + (mark == 2).sum() // 2)
                    both.append((p, r, min(p, r) >= .85))
                got.append([both[lead >= s] for s in sure])
    print(title, len(got), ' | '.join('%g: %.1f %.1f %.1f' % (s, *(100 * v)) for s, v in zip(sure, np.mean(np.array(got, float), 0))), flush=True)


def teach(out, seed, epochs, dev, names, size=20, rate=2e-3):
    import torch

    torch.set_num_threads(int(os.environ.get('THREADS', 8)))
    torch.manual_seed(seed)
    rng = np.random.default_rng(seed)
    train, watched = ([r for n in ns for path in parts(n, 'x') for r in load(path) * (2 if r_twice(n) else 1)] for ns in (names, dev))
    model = bars_network(train[0]['ways'][0][0].shape[1])
    print(len(train), len(watched), sum(p.numel() for p in model.parameters()), 'numbers', flush=True)
    opt = torch.optim.AdamW(model.parameters(), rate, weight_decay=2e-2)
    plan = torch.optim.lr_scheduler.OneCycleLR(opt, rate * 2, total_steps=epochs * (len(train) // size) + 1, pct_start=.15)
    long = np.array([max(len(w[0]) for w in it['ways']) for it in train])
    for epoch in range(epochs):
        model.train()
        order, total = np.argsort(long + rng.uniform(-30, 30, len(train))), 0
        groups = [order[a:a + size] for a in range(0, len(train) - size + 1, size)]
        rng.shuffle(groups)
        for g in groups:
            asked, weight = batch([train[i] for i in g], rng)
            loss = loss_of(model(*asked)[0], weight)
            opt.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            opt.step()
            plan.step()
            total += float(loss.detach())
        torch.save(model.state_dict(), out)
        tell(model, watched, f'epoch {epoch} {total / len(groups):.3f}')


def r_twice(name):
    """People playing the piano, for real, count twice."""
    return name.startswith('real_piano')


def write(out, models):
    import torch

    np.savez_compressed(out, **{f'{i}.{k}': v.numpy().astype(np.float16) for i, path in enumerate(models) for k, v in torch.load(path, weights_only=True).items()})
    print(os.path.getsize(out), 'bytes')


if __name__ == '__main__':
    what, *args = sys.argv[1:]
    if what in ('people', 'hear'):
        {'people': people, 'hear': hear}[what]()
    elif what == 'draw':
        draw(args[0], int(args[1]), int(args[2]), args[3])
    elif what == 'play':
        play(args[0], int(args[1]))
    elif what == 'real':
        real(args[0], args[1], float(args[2]), int(args[3]))
    elif what == 'before':
        before(args[0])
    elif what == 'read':
        read(*args)
    elif what == 'teach':
        teach(args[0], int(args[1]), int(args[2]), args[3].split(','), args[4].split(','))
    elif what == 'write':
        write(args[0], args[1:])
