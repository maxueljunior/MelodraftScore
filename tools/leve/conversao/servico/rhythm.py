"""The rhythm of heard notes: which beat each one starts on, and in how many parts that beat is cut (item L34).

The notes come from an engine in seconds. The beats come from Beat This (beats.py: one score every 20 ms for "a beat is
here"), read here as a run of steps which change little. Which of the levels is the beat (a tapped beat may be a half note
or an eighth of the page), how loose the playing is, and the cut of each beat (halves, quarters, thirds) are chosen
together: the choice which explains the notes with the least surprise, counted in nats. A loose player gets the simple
rhythm, a tight one the fine rhythm, with no limit to set by hand. Only numpy and mido."""
import collections
import functools
import math
import os
import sys

import numpy as np

import meter
import mt3_run

FPS = 50
PPQ = 480

# how surprising the starts in one beat are, in nats, before the piece itself is read (parts: twelfths of a beat)
SIMPLE = {(): 1.5, (0,): 1.0, (6,): 3.5, (0, 6): 1.3, (0, 3, 6, 9): 2.2, (0, 6, 9): 3.0, (0, 3, 6): 3.4, (0, 9): 2.8,
          (0, 3): 4.5, (3, 6, 9): 4.5, (6, 9): 4.5, (9,): 5.0, (0, 3, 9): 4.5, (3, 9): 6.0, (3,): 6.0, (3, 6): 6.0,
          (0, 4, 8): 3.0, (0, 8): 3.8, (0, 4): 4.8, (4, 8): 4.5, (8,): 5.0, (4,): 6.0}
COMPOUND = {(): 1.5, (0,): 1.0, (0, 4, 8): 1.2, (0, 8): 1.5, (4, 8): 3.5, (8,): 3.0, (0, 4): 3.5, (4,): 5.0,
            (0, 2, 4, 6, 8, 10): 2.5, (0, 6, 8): 2.5, (0, 4, 8, 10): 3.5, (0, 4, 6, 8): 3.5, (0, 2, 4, 8): 3.5, (0, 8, 10): 3.5,
            (0, 4, 6, 8, 10): 4.0, (0, 2, 4, 6, 8): 4.0, (0, 6, 8, 10): 4.5, (0, 6): 5.0}
OPTIONS = dict(sigmas=(0.01, 0.014, 0.02, 0.028, 0.04, 0.056, 0.08), cap=12.0, alpha=8.0, trip=1.0, fine=1.0, clash=6.0, turns=2,
               together=0.035, near=0.07, tight=(60.0, 300.0, 1000.0), center=120.0, spread=0.5, tempo=1.0, net=1.0, notes=1.5,
               gap=1.0, tail=0.6, longer=0.0)

# Item L23k5: on the beats of before L34, which are often not the page's, how much likelier (a logarithm) another meter of
# meter.py's has to be than the one there would be without it. The lowest with which no set of music gets worse; with less, more
# of them come right, and some which were right do not
SURE = 11.5
NO_NET = 1.5  # what stands for the score of the beats when Beat This! has not heard them

# Item L23k6: MT3 and YourMT3+ hear every instrument, and miss and add more notes than the piano's engine does. The beats of
# before L34 are then a second opinion: how much likelier (a logarithm) a reading must be to take their place with a slower beat,
# a faster one, the beat cut otherwise, or other bar lines. The notes go to a plainer grid, and a note may last a little longer.
# Chosen on the recordings already known, where a half more or less of each hardly changes what comes out (docs/LEVE-REGISTRO.md)
SLOWER, FASTER, OTHERWISE, LINES = 4.0, 1.5, 2.5, 1.5
PLAIN = dict(trip=12.0, fine=8.0, clash=1.0, together=0.05, tail=1.2, longer=0.03)
THIRDS_BPM = 110  # up to here, a beat always cut in thirds is a dotted one


# ---------------------------------------------------------------- the beats

def steady(score, tight=100.0, slowest=40, fastest=220, floor=-3.0, top=4.0):
    """The run of beats (seconds) with the best sum of the network's scores, a change of the step costing tight * log(ratio)^2."""
    score = np.asarray(score, float)
    n = len(score)
    if n < 2:
        return np.zeros(0)
    beside = np.pad(score, 1, constant_values=-1e3)
    score = np.clip(np.maximum(score, np.maximum(beside[:-2], beside[2:]) - 0.7), floor, top)
    steps = np.arange(round(FPS * 60 / fastest), round(FPS * 60 / slowest) + 1)
    k, last = len(steps), int(steps[-1])
    change = tight * np.log(steps[:, None] / steps[None, :]) ** 2  # [this step, the one before]
    best, back = np.full((n, k), -1e9, np.float32), np.full((n, k), -1, np.int16)
    for t in range(n):
        ok = steps <= t
        if ok.any():
            ways = best[t - steps[ok]] - change[ok]
            j = ways.argmax(1)
            best[t, ok], back[t, ok] = ways[np.arange(len(j)), j] + score[t], j
        if t <= last:  # (the first beat)
            first = score[t] > best[t]
            best[t, first], back[t, first] = score[t], -1
    end = max(0, n - last)
    t, s = np.unravel_index(best[end:].argmax(), best[end:].shape)
    t += end
    out = [t]
    while back[t, s] >= 0:
        t, s = t - steps[s], back[t, s]
        out.append(t)
    return np.array(out[::-1]) / FPS


def refine(beats, starts, near=0.07):
    """Each beat to the notes which start around it; one without a note moves as the others do."""
    starts = np.sort(np.asarray(starts))
    shift = np.full(len(beats), np.nan)
    for i, b in enumerate(beats):
        here = starts[np.searchsorted(starts, b - near):np.searchsorted(starts, b + near)]
        if len(here):
            shift[i] = np.median(here) - b
    if np.isnan(shift).all():
        return beats
    moved = beats + np.where(np.isnan(shift), np.nanmedian(shift), shift)
    return moved[np.concatenate([[True], np.diff(np.maximum.accumulate(moved)) > 0.05])]


def between(beats, parts):
    """The beats with each step cut in equal parts."""
    beats = np.asarray(beats)
    return np.append((beats[:-1, None] + np.diff(beats)[:, None] * np.arange(parts) / parts).ravel(), beats[-1])


def levels(beats):
    """The beats the page may have been written in, from the ones heard."""
    out = {'1': beats}
    for parts, every in ((2, 1), (3, 1), (1, 2), (1, 3), (3, 2), (2, 3)):
        cut = between(beats, parts) if parts > 1 else beats
        for first in range(every):
            name = f'{parts}/{every}' + ('abc'[first] if every > 1 else '')
            if len(cut[first::every]) >= 4:
                out[name] = cut[first::every]
    return out


# ---------------------------------------------------------------- the grid

def together(starts, near=0.035):
    """The starts which are one chord: [(its time, how many)], and to which of them each start belongs."""
    order = np.argsort(starts)
    groups, of = [], np.zeros(len(starts), int)
    for i in order:
        if groups and starts[i] - groups[-1][0] < near:
            groups[-1].append(starts[i])
        else:
            groups.append([starts[i]])
        of[i] = len(groups) - 1
    return np.array([np.median(g) for g in groups]), of


@functools.lru_cache(maxsize=4)
def _priors(compound, trip, fine):
    table, out = COMPOUND if compound else SIMPLE, np.empty(4096)
    for mask in range(4096):
        parts = tuple(p for p in range(12) if mask >> p & 1)
        out[mask] = table.get(parts, 7.0 + 0.7 * len(parts)) + (trip if any(p % 3 for p in parts) else 0) + (fine if any(p % 6 == 3 for p in parts) else 0)
    return out


def around(beats, first, last):
    """The beats, going on at the same speed to before the first note and after the last one."""
    d0, d1 = float(np.median(np.diff(beats[:5]))), float(np.median(np.diff(beats[-5:])))
    before = max(0, math.ceil((beats[0] - first) / d0 - 0.25))
    after = max(0, math.ceil((last - beats[-1]) / d1)) + 1
    return np.concatenate([beats[0] - d0 * np.arange(before, 0, -1), beats, beats[-1] + d1 * np.arange(1, after + 1)])


def grid(centers, times, compound, o):
    """(nats, the place of each start in beats, how loose the playing is, the cuts used)"""
    x = np.interp(centers, times, np.arange(len(times)))
    beat = np.floor(x + 0.1).astype(int)
    step = np.diff(times)[np.clip(beat, 0, len(times) - 2)]
    low = beat.min()
    b, n = beat - low, int(beat.max() - low + 1)
    cuts = (1, 3, 6) if compound else (1, 2, 4, 3)
    prior = _priors(compound, 0 if compound else o['trip'], o['fine'])
    parts, errors, masks, clashes = [], [], [], []
    for g in cuts:
        k = np.clip(np.round((x - beat) * g), 0, g).astype(int)
        errors.append((x - beat - k / g) * step)
        parts.append(k / g)
        mask, whole = np.zeros(n, int), k < g
        np.bitwise_or.at(mask, b[whole], 1 << (k[whole] * 12 // g))
        used = np.unique(b * 13 + k * 12 // g)
        clashes.append(np.bincount(b, minlength=n) - np.bincount(used // 13, minlength=n))
        masks.append(mask)
    masks, clashes = np.array(masks), np.array(clashes)
    allowed = [(0, 1), (0, 1, 2)] if compound else [(0, 1), (0, 1, 2), (0, 1, 3), (0, 1, 2, 3)]
    best = None
    for sigma in o['sigmas']:
        off = np.array([np.bincount(b, np.minimum(o['cap'], (e / sigma) ** 2 / 2) + math.log(sigma / 0.02), minlength=n) for e in errors])
        off = off + o['clash'] * clashes
        for use in allowed:
            use = list(use)
            seen = np.zeros(4096)
            for _ in range(o['turns'] + 1):
                p0 = np.exp(-prior)
                cost = -np.log((seen + o['alpha'] * p0) / (seen.sum() + o['alpha']))
                every = off[use] + cost[masks[use]]
                pick = every.argmin(0)
                total = float(every[pick, np.arange(n)].sum())
                seen = np.bincount(masks[use][pick, np.arange(n)], minlength=4096).astype(float)
            if best is None or total < best[0]:
                best = (total, np.array(use)[pick], sigma, tuple(cuts[u] for u in use))
    total, pick, sigma, use = best
    return total, beat + np.array(parts)[pick[b], np.arange(len(x))], sigma, use


def is_compound(spans, beats):
    thirds, quarters, _ = mt3_run.subdivision(spans, beats)
    return thirds >= mt3_run.TERNARY_MIN and thirds >= mt3_run.TERNARY_RATIO * quarters


def weigh(spans, score, options=None, both=False):
    """Every level the beats may be at, each with what it says of the notes: [{name, beats, compound, bpm, ...}]. both: each one
    cut in two and in three, for meter.py to choose (told: the one is_compound says)."""
    o = {**OPTIONS, **(options or {})}
    starts = [a for a, _ in spans]
    centers, of = together(starts, o['together'])
    low, high = min(starts), max(z for _, z in spans)
    out = []
    for tight in o['tight']:
        beats = steady(score, tight)
        if len(beats) < 4:
            continue
        for name, found in levels(beats).items():
            bpm = 60 / float(np.median(np.diff(found)))
            if not 30 <= bpm <= 260:
                continue
            at = np.clip(np.round(found * FPS).astype(int), 0, len(score) - 1)
            net = float(np.clip(score[at], -4, 4).mean())
            found = refine(found, starts, o['near'])
            if len(found) < 4:
                continue
            told = is_compound(spans, found)
            times = around(found, low, high)
            for compound in (False, True) if both else (told,):
                if both and (bpm > 200 if compound else bpm < 36):
                    continue
                nats, places, sigma, use = grid(centers, times, compound, o)
                way = {'name': name, 'tight': tight, 'beats': found, 'times': times, 'compound': compound, 'bpm': bpm, 'told': told == compound,
                       'nats': nats / max(1, len(centers)), 'net': net, 'places': places[of], 'sigma': sigma, 'cuts': use}
                out.append({**way, 'judge': judge(way, o)})
    return out


def judge(found, o):
    """The lower, the more likely. The speed is the one of the quarter: in three parts, one and a half to the beat."""
    speed = found['bpm'] * (1.5 if found['compound'] else 1)
    return o['notes'] * found['nats'] - o['net'] * found['net'] + o['tempo'] * (math.log2(speed / o['center']) / o['spread']) ** 2 / 2


def readings(spans, score, o):
    """What meter.py chooses from: each level cut in two and in three, at the looseness of the tempo which fits it best; the best
    one for judge() first."""
    best = {}
    for way in weigh(spans, score, o, both=True):
        key = way['name'], way['compound']
        if key not in best or way['judge'] < best[key]['judge']:
            best[key] = way
    return sorted(best.values(), key=lambda w: w['judge'])


def ends(starts, stops, places, times, compound, o):
    """Where each note ends, in beats: on the grid, and at the next start when only a breath is left before it."""
    line = np.unique(places)
    out = np.empty(len(starts))
    at = np.interp(stops, times, np.arange(len(times)))
    for i, (s, e) in enumerate(zip(places, at)):
        part = round((s % 1) * 12)
        g = 3 if compound or part in (4, 8) else 4 if e - s < 0.4 else 2
        end = max(s + 1 / g, round(e * g) / g)
        after = line[np.searchsorted(line, s + 1e-6):]
        if len(after):
            near, following = after[np.abs(after - e).argmin()], after[0]
            if e >= following - 0.5 and abs(near - e) <= 0.3:
                end = near
            elif e < following and (following - e <= min(o['gap'], o['tail'] * max(0.25, following - s)) or end > following):
                end = following
        out[i] = end
    return out


def in_thirds(way):
    """Whether the notes of a beat in two are on its thirds, and hardly on its halves and quarters."""
    part = np.round((way['places'] % 1) * 12).astype(int) % 12
    thirds, others = np.isin(part, (4, 8)).mean(), np.isin(part, (3, 6, 9)).mean()
    return not way['compound'] and way['bpm'] <= THIRDS_BPM and thirds > max(others, 0.05)


def after_before(said, ways, spans, before):
    """What meter.py says of the ways, [ways, CHOICES], with the rhythm of before L34 as a second opinion (L23k6). before: its beats,
    whether they are cut in three, and how many a measure has (mt3_run.beats_written); no beats, no opinion."""
    said = said.copy()
    for i, way in enumerate(ways):
        if in_thirds(way):  # three quavers in the time of two all through the piece: the page has a dotted beat
            twin = next((k for k, w in enumerate(ways) if w['name'] == way['name'] and w['compound'] and w['nats'] <= way['nats']), None)
            if twin is not None:
                said[twin], said[i] = np.logaddexp(said[twin], said[i]), -np.inf
    beats, compound, count = before
    if beats is None:
        return said
    bpm, long, start = 60 / float(np.median(np.diff(beats))), beats[1] - beats[0], min(a for a, _ in spans)
    begin = beats[0] - long * max(0, math.ceil((beats[0] - start) / long - 1e-9))
    for i, way in enumerate(ways):
        speed = math.log2(way['bpm'] / bpm)
        if way['compound'] != compound:
            said[i] -= OTHERWISE
        elif abs(speed) >= 0.12:
            said[i] -= SLOWER if speed < 0 else FASTER
        else:
            first = round(mt3_run.beat_position(way['times'], begin)) - math.floor(way['places'].min() + 1e-6)
            said[i, meter.CHOICES.index((count, first % count))] += LINES
    return said


def again(way, spans, line, count, o):
    """The way with its notes put on its beats by other options: (the way, the first beat of a measure from its first note's)."""
    centers, of = together([a for a, _ in spans], o['together'])
    _, places, sigma, use = grid(centers, way['times'], way['compound'], o)
    way = {**way, 'places': places[of], 'sigma': sigma, 'cuts': use, 'was': math.floor(way['places'].min() + 1e-6)}
    return way, (line + way['was'] - math.floor(way['places'].min() + 1e-6)) % count


def played(way, count, line, heard, score, down):
    """The first bar line of a piano, and where the count of its beats breaks: meter.py's, which never breaks; with PIANO_BARS=1,
    bars.py's (L23k7), or meter.py's when that one fails."""
    if os.environ.get('PIANO_BARS') != '1':
        return line, []
    try:
        import bars

        return bars.follow(way, count, line, heard, score, down)
    except Exception as e:
        print('the bar lines as before:', type(e).__name__, file=sys.stderr, flush=True)
        return line, []


def mended(way, breaks, spans, o):
    """The way with a beat put in where one is missing, halfway, and without the ones which are too many; and its notes on them."""
    first, times = math.floor(way['places'].min() + 1e-6), list(way['times'])
    for beat, kind in reversed(breaks):
        at = first + beat
        if kind == 1:
            times.insert(at, (times[at - 1] + times[at]) / 2)
        elif 0 < at < len(times) - 1:
            del times[at]
    times = np.array(times)
    centers, of = together([a for a, _ in spans], o['together'])
    _, places, sigma, use = grid(centers, times, way['compound'], o)
    return {**way, 'times': times, 'places': places[of], 'sigma': sigma, 'cuts': use}


def choose(spans, score, options=None, more=None, before=None):
    """The chosen way, with the start and the end of each note in beats from the first one of the page; None if there is none.
    more: (pitch, level, drum) of the notes, arrays, and the network's score of a bar line in each frame; with them, meter.py
    chooses the way, the meter and the first bar line. Without: what is_compound and bar_beats say, from the first note's beat.
    before: what after_before takes, for the engines which hear every instrument."""
    o = {**OPTIONS, **(options or {})}
    ways = readings(spans, score, o) if more else weigh(spans, score, o)
    if not ways:
        return None
    if not more:
        return finish(spans, min(ways, key=lambda w: w['judge']), o)
    *notes, down = more
    heard = (*np.array(spans, float).T, *notes)
    if not before:
        way, count, line = meter.choose(ways, heard, score, down)
        line, breaks = played(ways[way], count, line, heard, score, down)
        return finish(spans, mended(ways[way], breaks, spans, o) if breaks else ways[way], o, count, line)
    said = after_before(meter.likely(ways, heard, score, down), ways, spans, before)
    way, choice = np.unravel_index(np.argmax(said), said.shape)
    count, line = meter.CHOICES[choice]
    o = {**o, **PLAIN}
    way, line = again(ways[way], spans, line, count, o)
    return finish(spans, way, o, count, line)


def lines_on(notes, times, compound, count):
    """For the rhythm of before L34 (mt3_run.on_beats), whose beats stay: the beats of a measure and the first beat of one, by
    meter.py, which has no scores of Beat This! there. None when it is what that rhythm would write anyway: `count`, from the
    first of times. notes: [(start, end, pitch, level, drum)]."""
    o = OPTIONS
    starts, *others = (np.array(v) for v in zip(*sorted(notes)))
    centers, of = together(starts, o['together'])
    if len(centers) < 4:
        return None
    nats, places, sigma, use = grid(centers, times, compound, o)
    way = {'times': times, 'compound': compound, 'bpm': 60 / float(np.median(np.diff(times))), 'told': True, 'judge': 0.0, 'net': NO_NET,
           'nats': nats / len(centers), 'places': places[of], 'sigma': sigma, 'cuts': use}
    first = math.floor(way['places'].min() + 1e-6)
    own = 0, count, -first % count
    _, *new = meter.choose([way], (starts, *others), None, None, own, SURE)
    return None if tuple(new) == own[1:] else (new[0], first + new[1])


def finish(spans, way, o, count=None, line=0):
    """line: the first beat, from the first note's, which begins a measure."""
    starts, stops = np.array([a for a, _ in spans]), np.array([z for _, z in spans]) + o['longer']
    way = dict(way)
    stop = ends(starts, stops, way['places'], way['times'], way['compound'], o)
    first = math.floor(way['places'].min() + 1e-6)
    way['starts'], way['stops'] = way['places'] - first, stop - first
    way['count'], way['line'] = count or mt3_run.bar_beats(spans, way['beats']), line
    return way


def signatures(line, count, compound, early, unit):
    """(the ticks left out before the first note, the meters of the file [(tick, upper, lower)]). line: the first beat which begins
    a measure. What comes before it is a measure of its own, shorter, which the importer writes as a pickup
    (tryCreatePickupMeasure): from the first note, `early` ticks after its beat, or from that beat when what is left is not in
    sixteenths. A file in 4/4 says nothing."""
    whole = (3 * count, 8) if compound else (count, 4)
    if not line:
        return 0, [] if whole == (4, 4) else [(0, *whole)]
    skip = 0 if early % (PPQ // 4) else early
    long = line * unit - skip
    lower = next(d for d in ((8, 16) if compound else (4, 8, 16)) if long * d % (4 * PPQ) == 0)
    return skip, [(0, long * lower // (4 * PPQ), lower), (long, *whole)]


# ---------------------------------------------------------------- the MIDI

def read(source):
    """The file, its notes [(start, end, track, note on, note off, what comes right before the note on)] and its other events
    [(seconds, track, message)]. The engines' files have one tempo, at the start."""
    import mido

    src = mido.MidiFile(source)
    notes, others, tempo = [], [], 500000
    for ti, track in enumerate(src.tracks):
        now, opened, marks = 0.0, {}, []
        for message in track:
            now += mido.tick2second(message.time, src.ticks_per_beat, tempo) if message.time else 0.0
            if message.type == 'set_tempo':
                tempo = message.tempo
            elif message.type == 'sequencer_specific':  # (how sure the engine was of the next note: confidence.py)
                marks.append(message)
            elif message.type == 'note_on' and message.velocity > 0:
                opened.setdefault((message.channel, message.note), []).append((now, message, marks))
                marks = []
            elif message.type in ('note_on', 'note_off'):
                if opened.get((message.channel, message.note)):
                    start, on, before = opened[message.channel, message.note].pop(0)
                    notes.append((start, now, ti, on, message, before))
            elif message.type not in ('end_of_track', 'time_signature'):
                others.append((now, ti, message))
    notes.sort(key=lambda n: (n[0], n[2], n[3].note))
    return src, notes, others


def write(target, src, notes, others, way):
    """The notes where the page has them, in one tempo (the importer writes a mark for each change of it) and one meter."""
    import mido

    unit = PPQ * 3 // 2 if way['compound'] else PPQ
    first = math.floor(way['places'].min() + 1e-6)
    out = [[] for _ in src.tracks]
    quarter = float(np.median(np.diff(way['times']))) * PPQ / unit
    out[0].append((0, 0, 0, mido.MetaMessage('set_tempo', tempo=int(round(quarter * 1e6)))))
    skip, meters = signatures(way['line'], way['count'], way['compound'], int(round(way['starts'].min() * unit)), unit)
    for tick, upper, lower in meters:
        out[0].append((tick, 0, 1, mido.MetaMessage('time_signature', numerator=upper, denominator=lower)))
    at = lambda beats: int(round(beats * unit)) - skip  # noqa: E731
    lines = collections.defaultdict(dict)  # {(track, channel, key): {start: (stop, note)}}: one key sounds once at a time
    for note, start, stop in zip(notes, way['starts'], way['stops']):
        line = lines[note[2], note[3].channel, note[3].note]
        if at(start) not in line or line[at(start)][0] < at(stop):
            line[at(start)] = (at(stop), note)
    order = 2
    for (ti, _, _), line in lines.items():
        starts = sorted(line)
        for start, after in zip(starts, starts[1:] + [None]):
            stop, note = line[start]
            stop = stop if after is None else min(stop, after)
            for message in (*note[5], note[3]):
                out[ti].append((start, 2, order, message))
                order += 1
            out[ti].append((stop, 1, order, note[4]))
            order += 1
    for i, (seconds, ti, message) in enumerate(others):
        place = at(float(np.interp(seconds, way['times'], np.arange(len(way['times'])))) - first)
        out[ti].append((max(0, place), 0, 2 + i, message))
    midi = mido.MidiFile(ticks_per_beat=PPQ, type=src.type)
    for events in out:
        track, now = mido.MidiTrack(), 0
        for place, _, _, message in sorted(events, key=lambda e: e[:3]):
            track.append(message.copy(time=place - now))
            now = place
        track.append(mido.MetaMessage('end_of_track', time=0))
        midi.tracks.append(track)
    midi.save(target)


def on_beats(source, target, scores, options=None, before=None):
    """The MIDI source with its notes on the beats and in the figures heard. False, and nothing written, when there are no beats.
    scores: of a beat and of a bar line (beats.py); of a beat alone, the meter is the one of before L23k5. before: the beats of
    before L34 (mt3_run.find_beats), for the engines which hear every instrument (L23k6)."""
    src, notes, others = read(source)
    score, down = scores if np.ndim(scores) == 2 else (scores, None)
    if len(notes) < 4 or score is None or len(score) < FPS:
        return False
    more = None if down is None else (np.array([n[3].note for n in notes], float), np.array([n[3].velocity for n in notes], float),
                                      np.array([n[3].channel == 9 for n in notes], bool), down)
    if before is not None and more:
        events = [e for start, stop, track, on, off, _ in notes for e in ((start, track, on), (stop, track, off))]
        beats, _, *cut = mt3_run.beats_written(events, before) if len(before) > 3 else (None, None, False, 4)
        before = beats, *cut
    way = choose([(n[0], n[1]) for n in notes], score, options, more, before)
    if way is None:
        return False
    write(target, src, notes, others, way)
    return True
