# Item L23k3: a validation set with a known meter and tempo, so a change to the beats (servico/mt3_run.py, on_beats and
# beat_level) is measured on more than the four demos: 52 pieces of music21's corpus (Bach chorales, quartets by Mozart,
# Beethoven and Haydn, and folk tunes in 3/4, 6/8, 9/8, 12/8, 2/4, 4/4 and 3/8), at most 32 measures each, a pickup
# padded to a whole measure, a tempo drawn per piece. Run in a venv with music21 (pip install music21):
#   python -I tools/leve/conversao/l23k3_corpus.py <out pieces.json> [--seed=N] [--exclude=<pieces.json>]
# then l23k3_synth.py makes the audio and the MIDIs. L23k4's second set, to check on other pieces what was chosen on
# this one: --seed=11 --exclude=<this set's pieces.json>. L41's third: --seed=23 --exclude=<both, with a comma>.
import json, random, sys
from music21 import corpus, meter, note, chord, stream

out = sys.argv[1]
opts = dict(a[2:].split('=', 1) for a in sys.argv[2:] if a.startswith('--'))
rng = random.Random(int(opts.get('seed', 7)))
excluded = {p['source'] for f in opts['exclude'].split(',') for p in json.load(open(f))} if 'exclude' in opts else set()
MAXM = 32


def notes_of(s, limit_q):
    res = []
    for el in s.recurse().notes:
        off = float(el.getOffsetInHierarchy(s))
        if off >= limit_q:
            continue
        dur = float(el.duration.quarterLength)
        if dur <= 0:
            continue
        if el.duration.isGrace:
            continue
        ps = [p.midi for p in (el.pitches if isinstance(el, chord.Chord) else [el.pitch])]
        for p in ps:
            res.append((off, min(dur, limit_q - off), p))
    return res


def one(s, name):
    sigs = list(s.recurse().getElementsByClass(meter.TimeSignature))
    if not sigs:
        return None
    ratios = {(t.numerator, t.denominator) for t in sigs}
    if len(ratios) != 1:
        return None
    num, den = ratios.pop()
    if (num, den) not in {(2, 4), (3, 4), (4, 4), (2, 2), (6, 8), (9, 8), (12, 8), (3, 8)}:
        return None
    bar_q = num * 4 / den
    part = s.parts[0] if hasattr(s, 'parts') and len(s.parts) else s
    ms = list(part.getElementsByClass(stream.Measure))
    if len(ms) < 12:
        return None
    first_len = float(ms[0].duration.quarterLength)
    shift = bar_q - first_len if 0 < first_len < bar_q - 1e-6 else 0.0
    limit = MAXM * bar_q - shift
    ns = notes_of(s, limit)
    if len(ns) < 30:
        return None
    if den == 8 and num % 3 == 0:
        beat_bpm = rng.uniform(50, 110)  # dotted quarter
        qpm = beat_bpm * 1.5
    elif (num, den) == (2, 2):
        qpm = 2 * rng.uniform(55, 100)
    elif (num, den) == (3, 8):
        qpm = rng.uniform(50, 90) * 1.5
    else:
        qpm = rng.uniform(55, 160)
    return {'name': name, 'sig': [num, den], 'bar_q': bar_q, 'qpm': round(qpm, 1), 'shift_q': shift,
            'notes': [(round(o + shift, 4), round(d, 4), p) for o, d, p in ns]}


sets = []
bach = [p for p in corpus.getComposer('bach') if 'bwv' in str(p)]
rng.shuffle(bach)
quart = corpus.getComposer('mozart') + corpus.getComposer('beethoven') + corpus.getComposer('haydn')
rng.shuffle(quart)
pieces = []


def take(paths, n, tag):
    got = 0
    for p in paths:
        if got >= n:
            break
        try:
            s = corpus.parse(p)
        except Exception:
            continue
        if str(p).split('corpus')[-1] in excluded:
            continue
        r = one(s, f'{tag}_{got:02d}')
        if r:
            r['source'] = str(p).split('corpus')[-1]
            pieces.append(r); got += 1
    return got


take(bach, 8, 'bach')
take(quart, 8, 'quartet')
seen = {p['source'] for p in pieces} | excluded
for sig, n in [('6/8', 10), ('3/4', 8), ('9/8', 4), ('12/8', 4), ('2/4', 4), ('4/4', 4), ('3/8', 3)]:
    hits = list(corpus.search(sig, field='timeSignature'))
    rng.shuffle(hits)
    got = 0
    for md in hits[:400]:
        if got >= n:
            break
        src = f'{md.sourcePath}:{md.number}'
        if src in seen:
            continue
        try:
            sc = md.parse()
            r = one(sc, f'm{sig.replace("/", "")}_{got:02d}')
        except Exception:
            r = None
        if r and r['sig'] == [int(x) for x in sig.split('/')]:
            r['source'] = src
            seen.add(src)
            pieces.append(r); got += 1
json.dump(pieces, open(out, 'w'))
from collections import Counter
print(len(pieces), Counter(tuple(p['sig']) for p in pieces))
