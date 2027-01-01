"""The meter of heard notes: which of the levels is the beat, whether it is cut in two or in three, how many beats a measure
has, and which beat is the first of a measure (item L23k5).

rhythm.py puts the notes on the beats in every way they may be read. Here each way becomes a table, one line for each beat:
what starts on it and how long that sounds, its bass, whether the chord changes there, how like the beats some steps before
it is, and how much Beat This! thinks of a beat and of a bar line there. A small network (meter.npz; three layers which look
at the beats around) reads the tables, and says how likely each way is with 2, 3 or 4 beats in a measure and with each of
them as the first. It was taught by l23k5_treino.py on scores in the public domain, played by a program; nothing of the
people who use the service is in it. Only numpy."""
import functools
import math
import os

import numpy as np

FPS = 50
LAGS = (1, 2, 3, 4, 6, 8, 12, 16)
OPENING = 6  # the first beats, which are looked at by themselves: they tell a pickup
CHOICES = [(count, first) for count in (2, 3, 4) for first in range(count)]
WEIGHTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'meter.npz')


# ---------------------------------------------------------------- what the network reads

def heard_at(score, times, wide=2):
    """What Beat This! says at each time, the best of 40 ms around it, and whether there is audio there."""
    if score is None or not len(score):
        return np.zeros(len(times)), np.zeros(len(times))
    padded = np.pad(np.asarray(score, float), wide, constant_values=-9)
    best = np.max([padded[i:len(padded) - 2 * wide + i] for i in range(2 * wide + 1)], axis=0)
    at = np.round(times * FPS).astype(int)
    inside = (at >= 0) & (at < len(best))
    return np.where(inside, np.clip(best[np.clip(at, 0, len(best) - 1)], -6, 4), 0) / 4, inside.astype(float)


def unit(rows):
    return rows / (np.linalg.norm(rows, axis=-1, keepdims=True) + 1e-6)


def table(way, notes, beat, down):
    """One line for each beat, from the one of the first note to the one of the last. notes: (starts, stops, pitch, level,
    drum), arrays; beat, down: the scores of the network, or None."""
    _, stops, pitch, level, drum = notes
    places, times = way['places'], way['times']
    first = int(math.floor(places.min() + 1e-6))
    x = places - first
    n = int(math.floor(x.max() + 1e-6)) + 1
    b = np.minimum(np.floor(x + 1e-6).astype(int), n - 1)
    part = np.clip(np.round((x - b) * 12).astype(int), 0, 11)
    length = np.clip(np.interp(stops, times, np.arange(len(times))) - first - x, 0.05, 12)
    tune = ~drum

    def count(mask):
        return np.bincount(b[mask], minlength=n).astype(float)

    # what starts on the beat, and between it and the next one
    on = tune & (part == 0)
    starts = count(on)
    has = starts > 0
    longest = np.zeros(n)
    np.maximum.at(longest, b[on], length[on])
    out = [np.log1p(starts), np.log1p(count(tune & (part > 0) & (part < 5))), np.log1p(count(tune & (part == 6))), np.log1p(count(tune & (part > 6))),
           has * 1.0, np.log1p(np.bincount(b[on], length[on], n) / np.maximum(1, starts)), np.log1p(longest)]
    # how long until the next note
    line = np.unique(np.round(x[tune], 3)) if tune.any() else np.zeros(1)
    after = np.append(line[1:], line[-1] + 4)
    whole = np.isclose(line, np.round(line), atol=0.01)
    gap = np.zeros(n)
    gap[np.minimum(np.round(line[whole]).astype(int), n - 1)] = np.clip(after[whole] - line[whole], 0, 8)
    out.append(np.log1p(gap))
    # its lowest and highest note
    middle = np.median(pitch[tune]) if tune.any() else 60
    low, high = np.full(n, np.inf), np.full(n, -np.inf)
    np.minimum.at(low, b[on], pitch[on])
    np.maximum.at(high, b[on], pitch[on])
    out += [np.where(has, (np.where(has, v, 0) - middle) / 24, 0) for v in (low, high)]
    # what sounds during it: the chord, the bass, and the notes held over its start
    chord, bass, held = np.zeros((n, 12)), np.full(n, 200.0), np.zeros(n)
    for s, e, p in zip(x[tune].tolist(), np.minimum(x[tune] + length[tune], x[tune] + 8).tolist(), pitch[tune].astype(int).tolist()):
        for k in range(int(s + 1e-6), min(n - 1, int(e - 0.1)) + 1):
            chord[k, p % 12] += min(e, k + 1) - max(s, k)
            bass[k] = min(bass[k], p)
            held[k] += k > s + 0.01
    one, two = unit(chord), unit(chord + np.vstack([chord[1:], np.zeros((1, 12))]))
    before = [np.vstack([np.zeros((back, 12)), v[:-back]]) if n > back else np.zeros((n, 12)) for v, back in ((one, 1), (two, 2))]
    out += [(has & (np.where(has, low, 999) <= bass + 0.5)) * 1.0, np.log1p(held), 1 - (one * before[0]).sum(1), 1 - (two * before[1]).sum(1),
            np.append(1.0, (bass[1:] % 12 != bass[:-1] % 12) & (bass[1:] < 200)), np.append(1.0, count(tune)[:-1] == 0)]
    # how loud, and the drums
    loud = level[tune].mean() if tune.any() else 0
    spread = max(6.0, level[tune].std() if tune.any() else 0)
    out.append(np.where(has, np.bincount(b[on], level[on], n) / np.maximum(1, starts) - loud, 0) / spread / 2)
    kick, snare = drum & np.isin(pitch, (35, 36)), drum & np.isin(pitch, (37, 38, 39, 40))
    out += [np.minimum(1, count(v)) for v in (kick & (part == 0), snare & (part == 0), drum & (part == 0), (kick | snare) & (part != 0))]
    # what the network heard there
    when = np.interp(np.arange(first, first + n), np.arange(len(times)), times)
    heard, there = heard_at(beat, when)
    out += [heard, heard_at(down, when)[0], there]
    # how like the beats before it, by the rhythm and by the chord
    rhythm = np.zeros((n, 12))
    np.add.at(rhythm, (b[tune], part[tune]), 1)
    rhythm = unit(np.minimum(rhythm, 3) + 0.05)
    for lag in LAGS:
        for v in (rhythm, one):
            out.append(np.append(np.full(min(lag, n), 0.5), (v[lag:] * v[:-lag]).sum(1) if n > lag else []))
    return np.array(out, np.float32).T


def whole(way, rows):
    """The piece as this way has it: its speed, the figures its notes take, and how close they are to them."""
    speed, beat = math.log2(way['bpm'] * (1.5 if way['compound'] else 1) / 110), math.log2(way['bpm'] / 90)
    x = way['places']
    part = np.round((x % 1) * 12).astype(int) % 12
    share = [float(np.isin(part, p).mean()) for p in ((0,), (6,), (3, 9), (4, 8), (2, 10))]
    dense = math.log2(max(len(np.unique(np.round(x, 3))) / max(1.0, x.max() - x.min()), 0.1))
    c = float(way['compound'])
    return np.array([speed, speed ** 2, abs(speed), beat, beat ** 2, c, c * speed, c * speed ** 2, min(way['nats'], 6), max(-4, way['net']),
                     math.log(way['sigma'] / 0.028), *share, *[c * s for s in share], dense, dense ** 2, float(np.mean(rows[:, 4] == 0)),
                     *[float(g in way['cuts']) for g in (2, 3, 4, 6)]], np.float32)


def beside(ways):
    """How each way stands among the others: by rhythm.judge, and whether rhythm.is_compound says the same."""
    judged, told = np.array([w['judge'] for w in ways], np.float32), np.array([w['told'] for w in ways])
    best = judged.min()
    own = judged[told].min() if told.any() else best
    return np.stack([np.minimum(judged - best, 3), np.clip(judged - own, -3, 3), told, judged == best, told & (judged == own)], 1).astype(np.float32)


# ---------------------------------------------------------------- the network

@functools.lru_cache(maxsize=1)
def load():
    """The networks: each one was taught from another start, and their mean is the word taken."""
    nets = {}
    with np.load(WEIGHTS) as f:
        for name in f.files:
            which, name_in = name.split('.', 1)
            nets.setdefault(which, {})[name_in] = f[name].astype(np.float32)
    return list(nets.values())


def convolve(x, weight, bias, apart):
    """A layer over the beats: x [beats, d], weight [out, d, wide], the beats it looks at `apart` from each other."""
    wide = weight.shape[2]
    padded = np.pad(x, ((wide // 2 * apart,) * 2, (0, 0)))
    return sum(padded[i * apart:i * apart + len(x)] @ weight[:, :, i].T for i in range(wide)) + bias


def network(net, rows, about):
    """How likely each of CHOICES is, for one way (a logarithm, up to a constant all the ways share)."""
    relu = lambda v: np.maximum(v, 0)  # noqa: E731
    h = relu(rows @ net['inp.weight'].T + net['inp.bias'])
    layers = sum(k.startswith('conv.') and k.endswith('.weight') for k in net)
    for i in range(layers):
        h = h + relu(convolve(h, net[f'conv.{i}.weight'], net[f'conv.{i}.bias'], 2 ** i))
    out = []
    for i, count in enumerate((2, 3, 4)):  # each beat of the measure by the mean of the beats which would be it
        mean = np.stack([h[k::count].mean(0) if len(h) > k else np.zeros(h.shape[1], np.float32) for k in range(count)])
        out += [float(np.roll(mean, -first, 0).ravel() @ net[f'at.{i}.weight'][0] + net[f'at.{i}.bias'][0]) for first in range(count)]
    scale = math.exp(net['long'][0] + net['long'][1] * math.log(len(h) / 64))
    start = np.zeros((OPENING, h.shape[1]), np.float32)
    start[:len(h)] = h[:OPENING]
    s = np.array(out) * scale + net['open.weight'] @ start.ravel() + net['open.bias']
    w = np.concatenate([h.mean(0), h.max(0), about])
    w = relu(net['way.0.weight'] @ w + net['way.0.bias'])
    w = net['way.3.weight'] @ w + net['way.3.bias']
    return s + w[0] + np.repeat(w[1:], (2, 3, 4))


def likely(ways, notes, beat, down):
    """How likely each of the ways is with each of CHOICES, as logarithms, [ways, 9]. ways: rhythm.readings', with places, times,
    bpm, compound, told, judge, nats, net, sigma and cuts; notes: as table() has them; beat, down: Beat This!'s scores, or None."""
    tables = [table(w, notes, beat, down) for w in ways]
    about = np.concatenate([[whole(w, t) for w, t in zip(ways, tables)], beside(ways)], 1)
    total = 0
    for net in load():
        s = np.array([network(net, t, a) for t, a in zip(tables, about)])
        total = total + s - s.max() - math.log(np.exp(s - s.max()).sum())
    return total / len(load())


def choose(ways, notes, beat, down, own=None, sure=0):
    """The reading: (which of the ways, the beats of a measure, the first beat of one). own: the one there would be without the
    network, as such three; another takes its place only when it is likelier by `sure`."""
    said = likely(ways, notes, beat, down)
    if own:
        said[own[0], CHOICES.index(tuple(own[1:]))] += sure
    way, choice = np.unravel_index(np.argmax(said), said.shape)
    return (int(way), *CHOICES[choice])
