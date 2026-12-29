"""The bar lines of a piano played by a person (item L23k7).

meter.py counts the beats of the whole piece from one first bar line. A person bends the time: where the music holds, Beat
This! hears one beat too many, or misses one, and from there on every bar line would be beside its place. Here the place in the
measure goes along with the beats, one after the other, and may break, at a price: "a beat is missing before this one" or "this
one is too many". A small network (bars.npz) says at each beat how likely each place is, and what a break costs there. The beat
and the beats of a measure stay the ones meter.py chose. It begins from what the networks of meter.py think, and it was taught
by l23k7_piano.py on scores in the public domain played as people play, and on recordings of people (MusicNet, CC BY 4.0).
Nothing of the people who use the service is in it. Only numpy."""
import functools
import math
import os

import numpy as np

import meter

COUNTS = (2, 3, 4)
PLACES = {2: slice(0, 2), 3: slice(2, 5), 4: slice(5, 9)}  # the places of the measure, for each count
WEIGHTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bars.npz')

# How much likelier (a logarithm) the bar lines have to be than the ones of meter.py to take their place: the lowest with which
# the known sets of piano music hardly lose anything; with less, whole pieces lose bar lines which were right (docs/LEVE-REGISTRO.md)
SURE = 6.0


# ---------------------------------------------------------------- what the network reads

def going(way, beat, down, n):
    """[n, 11]: how long each beat is beside the ones around it, and what Beat This! hears inside of it."""
    times, first = way['times'], int(math.floor(way['places'].min() + 1e-6))
    i, last = np.arange(first, first + n), len(times) - 1
    at = lambda k: np.interp(k, np.arange(last + 1), times) + np.where(k > last, (k - last) * (times[-1] - times[-2]), 0)  # noqa: E731
    now = at(i)
    long, was = np.maximum(at(i + 1) - now, .02), np.maximum(now - at(i - 1), .02)
    if first == 0:
        was[0] = long[0]
    near = np.median(np.lib.stride_tricks.sliding_window_view(np.pad(np.log2(long), 4, mode='edge'), 9), 1)
    clip = lambda x: np.clip(x, -1.5, 1.5)  # noqa: E731
    inside = [meter.heard_at(score, now + long * part)[0] for score in (beat, down) for part in (1 / 2, 1 / 3, 2 / 3)]
    change = np.log2(long / was)
    return np.stack([clip(np.log2(long) - near), clip(change), clip(np.log2(np.append(long[1:], long[-1]) / long)), -(np.log2(long) + .58) / 2,
                     inside[0], np.maximum(inside[1], inside[2]), inside[3], np.maximum(inside[4], inside[5]), np.log1p(np.abs(change) * 4),
                     np.full(n, np.clip(way['bpm'] / 120, 0, 3)), np.full(n, float(way['compound']))], 1).astype(np.float32)


def through(net, rows):
    """The layers of a network, which look at the beats around each one: [beats, numbers]."""
    h = np.maximum(rows @ net['inp.weight'].T + net['inp.bias'], 0)
    for i in range(sum(name.startswith('conv.') and name.endswith('.weight') for name in net)):
        h = h + np.maximum(meter.convolve(h, net[f'conv.{i}.weight'], net[f'conv.{i}.bias'], 2 ** i), 0)
    return h


def before(rows):
    """What the networks of meter.py think of each place of the measure at each beat, [beats, 9]."""
    out, nets = np.zeros((len(rows), 9)), meter.load()
    for net in nets:
        h = through(net, rows)
        for k, count in enumerate(COUNTS):
            e = h @ net[f'at.{k}.weight'][0].reshape(count, -1).T
            out[:, PLACES[count]] += (e - e.mean(1, keepdims=True)) / len(nets)
    return np.clip(out, -20, 20).astype(np.float32)


def table(way, notes, beat, down):
    """One line for each beat of the way: meter.py's, and the two above."""
    rows = meter.table(way, notes, beat, down)
    return np.concatenate([rows, going(way, beat, down, len(rows)), before(rows)], 1)


# ---------------------------------------------------------------- the network

@functools.lru_cache(maxsize=1)
def load():
    """The networks: each one was taught from another start, and their mean is the word taken."""
    nets = {}
    with np.load(WEIGHTS) as f:
        for name in f.files:
            which, inside = name.split('.', 1)
            nets.setdefault(which, {})[inside] = f[name].astype(np.float32)
    return list(nets.values())


def network(net, rows):
    """How likely each place is at each beat, [beats, 9]; what it costs that a beat is missing before each one, and that it is one
    too many, [beats, 2]; and the place of the first beat, [9]."""
    h = through(net, rows)
    start = np.zeros((meter.OPENING, h.shape[1]), np.float32)
    start[:len(h)] = h[:meter.OPENING]
    return (h @ net['at.weight'].T + net['at.bias'] + net['trust'] * rows[:, -9:],
            -np.logaddexp(0, -(h @ net['breaks.weight'].T + net['breaks.bias'])), net['open.weight'] @ start.ravel() + net['open.bias'])


def path(places, breaks, opening, count):
    """The likeliest way to count the beats by `count`: (the first beat of a measure, the breaks [(beat, 1: one is missing before
    it, -1: it is one too many)])."""
    e, here = places[:, PLACES[count]], np.arange(count)
    v, back = opening[PLACES[count]] + e[0], np.zeros((len(e), count), int)
    for t in range(1, len(e)):
        steps = np.stack([v[(here - 1) % count], v[(here - 2) % count] + breaks[t, 0], v + breaks[t, 1]])
        back[t] = steps.argmax(0)
        v = steps.max(0) + e[t]
    at, out = int(v.argmax()), []
    for t in range(len(e) - 1, 0, -1):
        step = back[t, at]
        if step:
            out.append((t, 1 if step == 1 else -1))
        at = (at - (1, 2, 0)[step]) % count
    return -at % count, out[::-1]


def score(places, breaks, opening, count, first, broken=()):
    """How likely one way to count the beats is (a logarithm, up to a constant they all share)."""
    at, broken = -first % count, dict(broken)
    e = places[:, PLACES[count]]
    out = opening[PLACES[count]][at] + e[0, at]
    for t in range(1, len(e)):
        kind = broken.get(t, 0)
        at = (at + (1, 2, 0)[kind]) % count
        out += e[t, at] + (breaks[t, 0] if kind == 1 else breaks[t, 1] if kind else 0)
    return float(out)


def follow(way, count, first, notes, beat, down, sure=SURE):
    """The first beat of a measure and the breaks of the count, as path() has them, for the way, the beats of a measure and the
    first bar line meter.choose gave: that same one, with no breaks, unless another is likelier by `sure`."""
    rows = table(way, notes, beat, down)
    said = [sum(v).astype(float) / len(load()) for v in zip(*(network(net, rows) for net in load()))]
    new = path(*said, count)
    return new if score(*said, count, *new) - score(*said, count, first) >= sure else (first, [])
