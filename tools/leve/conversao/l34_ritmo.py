# Item L34: the rhythm of a score written down from audio, for the three kinds of the service (piano, voice, other
# instruments), against the real score. The notes are the ones the programs already gave (L23o, L40b, L41): nothing hears the
# audio again but the beat trackers.
#   python -I tools/leve/conversao/l34_ritmo.py prep                     the recordings with a score, <L34>/items.json
#   python -I tools/leve/conversao/l34_ritmo.py beats <tracker> [set ...]     librosa, small0, final0 or fold (each piece of ASAP by
#       the model of Beat This! which did not see it), <L34>/beats/<tracker>/<set>/<name>.npz
#   python -I tools/leve/conversao/l34_ritmo.py run <name> <tracker|none> [--py=<rhythm.py> --score=1] [--silence=3] [--notes=<folder>] [set ...]
#       the notes on the beats, the app's MIDI importer (l23k-midi2xml.mjs) and the measure; <L34>/runs/<name>/. By on_beats of
#       the service's mt3_run.py (the rhythm of before L34), or of the file given: rhythm.py, with --score=1. "none": the MIDI
#       as it is, as the piano's before L34. --silence: up to that many seconds before each one (below)
#   python -I tools/leve/conversao/l34_ritmo.py table <name> [<name> ...] [--of=<columns>] [set ...]
#   python -I tools/leve/conversao/l34_ritmo.py verdict <before[,before]> <after> [set ...]     each set, before>after, * where it falls
#   python -I tools/leve/conversao/l34_ritmo.py again <name> ...     the numbers once more, from the scores already made
#   python -I tools/leve/conversao/l34_ritmo.py lines [set ...]      for L23k5: the measures with the network's bar lines
#   python -I tools/leve/conversao/l34_ritmo.py same                 the service's beats.py against the authors' own program
# A set may be "escolha" or "prova", the ones the rules were chosen on and the ones they were proved on (CHOOSE and PROVE).
# It runs with .cache/conversao/pyt (librosa, mido, torch), and Node's engine beside it. L34 is .cache/leve/l34: Beat This! in
# src-beat-this, its weights in w/ (final0, small0 and the folds, from its README), rotary-embedding-torch in py/.
#
# How L34 was measured: before, "run base librosa" on the voice's and the others' sets and "run piano-base none" on the piano's;
# after, "run e1 final0 --py=tools/leve/conversao/servico/rhythm.py --score=1" on all; the three again with --silence=3 (q-base,
# q-piano, q-e1); "verdict base,piano-base e1" and "verdict q-base,q-piano q-e1".
# The silence: the recordings made from scores (trechos*, novos_trechos, piano_*) begin exactly on a bar line, which no real one
# does and which the rhythm of before, whose first measure begins with the file, gets for nothing.
#
# The measure. The notes of the two scores are paired in order, by their pitch (align). Of the notes of both:
#   pitch    paired at all: what the program heard, the most the others can be
#   figure   paired, and as long (ties joined)
#   place    paired, and as far from the bar line
#   both     the two
# and of the steps from one note (or chord) to the next:
#   steps    paired, and as long: the rhythm by itself, wherever the bar lines are
#   unit     the same with the whole score written in values 2, 3, 3/2 times as long or as short, which is the tempo's error and
#            not the grid's
# And of the measures:
#   sound, sound+len   the pitch as it sounds, and its length too, in the measure of the same number; lined: sound+len with the
#            best first bar line; metered: and with the right meter
#   bar, bar+len       the same by the pitch written, as in the items before (evalxml.py); piece: the pitch anywhere
# What a page has to read, for each 100 notes (or chords): rests (the ones of an empty measure left out), ties, tuplets and
# short (notes shorter than a sixteenth). ink: the rests and ties; ref_ink: the ones of the real score.
import collections
import csv
import glob
import importlib.util
import json
import os
import subprocess
import sys
import zlib
import xml.etree.ElementTree as ET
import zipfile

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, '..', '..', '..', '.cache')
CACHE = os.path.normpath(CACHE)
L34 = os.path.join(CACHE, 'leve', 'l34')
L41 = os.path.join(CACHE, 'leve', 'l41')
L40 = os.path.join(CACHE, 'leve', 'l40')
L23 = os.path.join(CACHE, 'conversao')
STEP = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}

# The rules are chosen on the first and proved on the others, which nothing looks at until the rules are fixed.
CHOOSE = ['trechos', 'demos', 'metais_reais', 'madeiras', 'simples', 'piano_a', 'piano_a_ruim', 'asap_4']
PROVE = ['trechos2', 'novos_trechos', 'novas_demos', 'mistura', 'orquestra', 'classicos', 'vibrato', 'piano_b', 'piano_b_ruim', 'asap_5', 'asap_6', 'rubato_piano']


# ---------------------------------------------------------------- the scores

class Score:
    """notes: (measure, quarters from its bar line, length in quarters, MIDI pitch as it sounds), ties joined; raw: (measure,
    pitch written, length) of each note as evalxml.py counts them; bars: the quarters of each measure; and what is on the page."""

    def __init__(self):
        self.notes, self.raw, self.bars = [], [], []
        self.ink = collections.Counter()


def read_xml(path, keep=None):
    """keep: the measures to take, by their index, in the order they were played (repeats, or a piece of the score)."""
    if path.endswith('.mxl'):
        z = zipfile.ZipFile(path)
        data = z.read([n for n in z.namelist() if n.endswith(('.xml', '.musicxml')) and not n.startswith('META-INF')][0])
    else:
        data = open(path, 'rb').read()
    root = ET.fromstring(data)
    for e in root.iter():
        if '}' in e.tag:
            e.tag = e.tag.split('}', 1)[1]
    parts = [p.findall('measure') for p in root.findall('part')]
    count = max(len(p) for p in parts)
    hidden = set()
    for i in range(count):  # (as evalxml.py: a measure which is not on the page)
        notes = [n for p in parts if i < len(p) for n in p[i].iter('note')]
        if notes and all(n.get('print-object') == 'no' for n in notes):
            hidden.add(i)
    measures = [([], [], collections.Counter(), []) for _ in range(count)]  # notes, raw, ink, ties to join
    lengths = [0.0] * count
    for part in parts:
        divisions, moved, nominal = 1.0, 0, 4.0
        for i, bar in enumerate(part):
            notes, raw, ink, _ = measures[i]
            now, last, longest = 0.0, 0.0, 0.0
            empty = not any(n.find('pitch') is not None for n in bar.iter('note'))
            heads = set()
            for e in bar:
                if e.tag == 'attributes':
                    divisions = float(e.findtext('divisions') or divisions)
                    t = e.find('time')
                    if t is not None and t.findtext('beats'):
                        nominal = sum(map(int, t.findtext('beats').split('+'))) * 4 / int(t.findtext('beat-type'))
                    t = e.find('transpose')
                    if t is not None:
                        moved = int(t.findtext('chromatic') or 0) + 12 * int(t.findtext('octave-change') or 0)
                elif e.tag in ('backup', 'forward'):
                    now += float(e.findtext('duration')) / divisions * (-1 if e.tag == 'backup' else 1)
                elif e.tag == 'note':
                    if e.find('grace') is not None:
                        continue
                    length = float(e.findtext('duration') or 0) / divisions
                    chord = e.find('chord') is not None
                    at = last if chord else now
                    if not chord:
                        last, now = now, now + length
                    longest = max(longest, now)
                    voice = (e.findtext('voice') or '1', e.findtext('staff') or '1')
                    if e.find('rest') is not None:
                        if not empty and e.get('print-object') != 'no':
                            ink['rests'] += 1
                        continue
                    pitch = e.find('pitch')
                    if pitch is None:
                        continue
                    written = 12 * (int(pitch.findtext('octave')) + 1) + STEP[pitch.findtext('step')] + int(float(pitch.findtext('alter') or 0))
                    ties = {t.get('type') for t in e.findall('tie')}
                    raw.append((written, round(length, 3)))
                    notes.append([at, length, written + moved, ties, (id(part), voice[1])])
                    head = (round(at, 3), voice)
                    if head not in heads:
                        heads.add(head)
                        ink['ties' if 'stop' in ties else 'chords'] += 1
                        if length < 0.24 and e.find('time-modification') is None:
                            ink['short'] += 1
                        if any(t.get('type') == 'start' for t in e.iter('tuplet')):
                            ink['tuplets'] += 1
            lengths[i] = max(lengths[i], longest if longest else 0.0)
            if part is parts[0] and not longest:
                lengths[i] = nominal
    out = Score()
    order = [i for i in (range(count) if keep is None else keep) if i not in hidden and i < count]
    opened, at_bar = {}, 0.0
    for n, i in enumerate(order):
        notes, raw, ink, _ = measures[i]
        out.bars.append(lengths[i])
        out.ink.update(ink)
        out.raw += [(n, p, q) for p, q in raw]
        for at, length, pitch, ties, where in sorted(notes, key=lambda x: x[0]):
            key = (where, pitch)
            begin = at_bar + at
            if 'stop' in ties and key in opened and abs(opened[key][1] - begin) < 0.02:
                note = out.notes[opened[key][0]]
                note[2] += length
                index = opened[key][0]
            else:
                index = len(out.notes)
                out.notes.append([n, at, length, pitch])
            if 'start' in ties:
                opened[key] = (index, begin + length)
            else:
                opened.pop(key, None)
        at_bar += lengths[i]
    out.notes.sort(key=lambda x: (x[0], x[1], x[3]))
    return out


def from_list(notes, bar_quarters):
    """The score of a list of notes: (quarters from the start, length, pitch), all measures alike."""
    out = Score()
    for at, length, pitch in sorted(notes):
        bar = int((at + 1e-6) // bar_quarters)
        out.notes.append([bar, at - bar * bar_quarters, length, int(pitch)])
        out.raw.append((bar, int(pitch), round(length, 3)))
    out.bars = [bar_quarters] * (max((n[0] for n in out.notes), default=0) + 1)
    return out


def bsed(path):
    """BSED's table: the measure and the part of it where each note starts and ends (its lengths are in whole notes)."""
    out, bars = Score(), {}
    for r in csv.DictReader(open(path, encoding='utf-8-sig'), delimiter=';'):
        over, under = map(int, r['time_sig'].split('/'))
        size = over * 4 / under
        start = float(r['start_meas']) + 5e-4
        bar = int(start)
        at = round((start - bar - 5e-4) * size * 12) / 12
        out.notes.append([bar, max(0.0, at), float(r['duration_quarter']) * 4, int(float(r['pitch']))])
        bars[bar] = size
    first = min(bars)
    for n in out.notes:
        n[0] -= first
        out.raw.append((n[0], n[3], round(n[2], 3)))
    out.bars = [bars.get(first + i, 4.0) for i in range(max(bars) - first + 1)]
    out.notes.sort(key=lambda x: (x[0], x[1], x[3]))
    return out


def reference(item):
    ref = item['score']
    path = os.path.join(CACHE, ref['path'])
    if ref['kind'] == 'list':
        piece = next(p for p in json.load(open(path)) if p['name'] == item['name'])
        out = from_list(piece['notes'], piece['bar_q'])
        out.ink = read_xml(os.path.join(os.path.dirname(path), item['name'], 'ref.musicxml')).ink
        return out
    if ref['kind'] == 'bsed':
        return bsed(path)
    out = read_xml(path, ref.get('keep'))
    if ref.get('cut'):  # (the notes after the end of the recording, in the last measure)
        last = len(out.bars) - 1
        out.notes = [n for n in out.notes if n[0] < last or n[1] < ref['cut'] * out.bars[last]]
    return out


# ---------------------------------------------------------------- the measure

def groups(score):
    """The notes by where they start: [(quarters from the start, measure, quarters in it, {pitch: lengths})]."""
    starts = np.concatenate([[0.0], np.cumsum(score.bars)])
    out = collections.OrderedDict()
    for bar, at, length, pitch in score.notes:
        key = round(starts[bar] + at, 2)
        out.setdefault(key, (bar, at, {}))[2].setdefault(pitch, set()).add(round(length, 3))
    return [(k, *v) for k, v in sorted(out.items())]


def align(ref, est, band=0.2):
    """The pairs (i, j) of the groups of the two scores, in order, which share the most notes. Going on from one pair to the
    next with nothing left out in between counts a little more, so a repeated note is paired with its own."""
    n, m = len(ref), len(est)
    if not n or not m:
        return []
    pitches = sorted({p for g in ref for p in g[3]} | {p for g in est for p in g[3]})
    at = {p: k for k, p in enumerate(pitches)}
    a, b = np.zeros((n, len(at)), np.float32), np.zeros((m, len(at)), np.float32)
    for i, g in enumerate(ref):
        a[i, [at[p] for p in g[3]]] = 1
    for j, g in enumerate(est):
        b[j, [at[p] for p in g[3]]] = 1
    shared = a @ b.T
    far = np.abs(np.arange(n)[:, None] / max(1, n - 1) - np.arange(m)[None, :] / max(1, m - 1)) > band + 10 / max(n, m)
    shared[far] = 0
    return _path(shared)


def _path(shared):
    import numba

    global _fast
    if _fast is None:
        @numba.njit(cache=False)
        def run(s):
            n, m = s.shape
            best = np.zeros((n + 1, m + 1), np.float32)  # the best of the first i and j
            here = np.zeros((n + 1, m + 1), np.float32)  # the best with i and j paired
            for i in range(1, n + 1):
                for j in range(1, m + 1):
                    if s[i - 1, j - 1] > 0:
                        on = here[i - 1, j - 1] + 0.25 if here[i - 1, j - 1] > 0 else 0.0
                        here[i, j] = s[i - 1, j - 1] + max(best[i - 1, j - 1], on)
                    best[i, j] = max(best[i - 1, j], best[i, j - 1], here[i, j])
            out = []
            i, j, go = n, m, False
            while i > 0 and j > 0:
                if go or (here[i, j] > 0 and best[i, j] == here[i, j]):
                    out.append((i - 1, j - 1))
                    on = here[i - 1, j - 1] + 0.25 if here[i - 1, j - 1] > 0 else 0.0
                    go = here[i - 1, j - 1] > 0 and on >= best[i - 1, j - 1]
                    i, j = i - 1, j - 1
                elif best[i, j] == best[i - 1, j]:
                    i -= 1
                else:
                    j -= 1
            return out
        _fast = run
    return list(_fast(shared))[::-1]


_fast = None


def f1(right, a, b):
    return 200.0 * right / (a + b) if a + b else 0.0


def by_measure(ref, est, length):
    key = (lambda r: (r[0], r[1], r[2])) if length else (lambda r: (r[0], r[1]))
    a, b = collections.Counter(map(key, ref.raw)), collections.Counter(map(key, est.raw))
    return f1(sum((a & b).values()), sum(a.values()), sum(b.values()))


def by_sound(ref, est, length):
    """As by_measure, by the pitch which sounds (a clarinet's page has another) and with tied notes as one."""
    key = (lambda n: (n[0], n[3], round(n[2], 2))) if length else (lambda n: (n[0], n[3]))
    a, b = collections.Counter(map(key, ref.notes)), collections.Counter(map(key, est.notes))
    return f1(sum((a & b).values()), sum(a.values()), sum(b.values()))


def lined(ref, est, size=None):
    """by_sound with lengths, were the first bar line at its best place (what is left to the pickup, item L23k5); with size, were
    all measures that long too (what is left to the meter)."""
    if not est.notes or not ref.notes:
        return 0.0
    size = size or collections.Counter(est.bars).most_common(1)[0][0]
    starts = np.concatenate([[0.0], np.cumsum(est.bars)])
    right = collections.Counter((n[0], n[3], round(n[2], 2)) for n in ref.notes)
    best = 0
    for lead in np.arange(0, size, 0.5):
        mine = collections.Counter((int((starts[n[0]] + n[1] + lead + 1e-6) // size), n[3], round(n[2], 2)) for n in est.notes)
        best = max(best, sum((right & mine).values()))
    return f1(best, len(ref.notes), len(est.notes))


def measure(ref, est):
    a, b = groups(ref), groups(est)
    pairs = align(a, b)
    n, m = sum(len(g[3]) for g in a), sum(len(g[3]) for g in b)
    pitch = figure = place = both = 0
    close = lambda x, y: abs(x - y) < 0.04  # noqa: E731
    for i, j in pairs:
        there = close(a[i][2], b[j][2])
        for p in set(a[i][3]) & set(b[j][3]):
            same = any(close(x, y) for x in a[i][3][p] for y in b[j][3][p])
            pitch, figure, place, both = pitch + 1, figure + same, place + there, both + (same and there)
    steps = {k: 0 for k in (1 / 3, 0.5, 2 / 3, 1, 1.5, 2, 3)}
    for (i, j), (k, l) in zip(pairs, pairs[1:]):
        if k - i == 1 or l - j == 1:  # (nothing left out in one of the two)
            for by in steps:
                steps[by] += close((a[k][0] - a[i][0]) * by, b[l][0] - b[j][0])
    most = lambda x: sum(collections.Counter(p for _, p, _ in x.raw).values())  # noqa: E731
    pa, pb = collections.Counter(p for _, p, _ in ref.raw), collections.Counter(p for _, p, _ in est.raw)
    of = lambda s, k: 100.0 * s.ink[k] / max(1, s.ink['chords'])  # noqa: E731
    return {'pitch': f1(pitch, n, m), 'figure': f1(figure, n, m), 'place': f1(place, n, m), 'both': f1(both, n, m),
            'steps': f1(steps[1], len(a) - 1, len(b) - 1), 'steps2': f1(max(steps[k] for k in (0.5, 1, 2)), len(a) - 1, len(b) - 1),
            'unit': f1(max(steps.values()), len(a) - 1, len(b) - 1),
            'sound': by_sound(ref, est, False), 'sound+len': by_sound(ref, est, True),
            'lined': lined(ref, est), 'metered': lined(ref, est, collections.Counter(ref.bars).most_common(1)[0][0]),
            'bar': by_measure(ref, est, False), 'bar+len': by_measure(ref, est, True),
            'piece': f1(sum((pa & pb).values()), most(ref), most(est)),
            'rests': of(est, 'rests'), 'ties': of(est, 'ties'), 'tuplets': of(est, 'tuplets'), 'short': of(est, 'short'),
            'ink': of(est, 'rests') + of(est, 'ties'), 'ref_ink': of(ref, 'rests') + of(ref, 'ties') if ref.ink['chords'] else float('nan'),
            'ref_tuplets': of(ref, 'tuplets') if ref.ink['chords'] else float('nan'),
            'bars': len(est.bars), 'ref_bars': len(ref.bars)}


# ---------------------------------------------------------------- the recordings

def there(*path):
    return os.path.exists(os.path.join(CACHE, *path))


def prep():
    items = []

    def add(kind, name, what, audio, notes, score):
        lost = [p for p in (audio, notes, score['path']) if not there(p)]
        if lost:
            print('left out:', kind, name, lost)
            return
        items.append({'set': kind, 'name': name, 'what': what, 'audio': audio, 'notes': notes, 'score': score})

    joined = 'leve/l41/out/join32/'
    for kind, folder in (('trechos', 'conversao/l23k3/val'), ('trechos2', 'conversao/l23k4/val2'), ('novos_trechos', 'conversao/l41/val3')):
        for piece in json.load(open(os.path.join(CACHE, folder, 'pieces.json'))):
            name = piece['name']
            add(kind, name, 'others', f'{folder}/{name}/audio.wav', f'{joined}{kind}/{name}.mid', {'kind': 'list', 'path': f'{folder}/pieces.json'})
    for name in ('piano', 'coral', 'cordas', 'metais'):
        add('demos', name, 'others', f'conversao/ref/{name}.wav', f'{joined}demos/{name}.mid', {'kind': 'xml', 'path': f'conversao/ref/{name}.musicxml'})
    manifest = json.load(open(os.path.join(L41, 'sets', 'manifest.json')))
    for i in manifest:
        kind, name = i['set'], i['name']
        notes = f'{joined}{kind}/{name}.mid'
        if kind == 'novas_demos':
            add(kind, name, 'others', i['audio'], notes, {'kind': 'xml', 'path': f'leve/l41/data/demos2/{name}.musicxml'})
        elif kind in ('metais_reais', 'madeiras', 'mistura'):
            song = name.removesuffix('_2')
            add(kind, name, 'others', i['audio'], notes, {'kind': 'xml', 'path': f'leve/l41/data/chor/01_AudioAndAnnotations/{song}/{song}.musicxml'})
        elif kind == 'orquestra':
            add(kind, name, 'others', i['audio'], notes,
                {'kind': 'bsed', 'path': f'leve/l41/data/bsed/BSED_1.0/03_NoteAnnotations/Note-Level-Alignment/{name}.csv'})
        elif kind == 'classicos':
            start = max(0.0, float(open(os.path.join(L41, 'data', 'rubato', 'rubato', '02_Annotations', 'ann_audio_noteEvents', name + '.csv'),
                                        encoding='utf-8-sig').read().splitlines()[1].split(';')[0]) - 0.5)
            add(kind, name, 'others', i['audio'], notes, rubato(name, start, 60))
    for kind in ('simples', 'vibrato'):
        for wav in sorted(glob.glob(os.path.join(L40, 'sets', kind, 'audio', '*.wav'))):
            name = os.path.basename(wav)[:-4]
            add(kind, name, 'voice', f'leve/l40/sets/{kind}/audio/{name}.wav', f'leve/l40b/out/svc/{kind}/{name}.mid',
                {'kind': 'xml', 'path': f'leve/l40b/score/ref/{kind}/{name}.musicxml'})
    for half, folder in (('A', 'conversao/l23k3/val'), ('B', 'conversao/l23k4/val2')):
        for path in sorted(glob.glob(os.path.join(L23, 'l23o', 'audio', 'piano' + half, '*'))):
            name = os.path.basename(path)
            piece = next(p for p in json.load(open(os.path.join(CACHE, folder, 'pieces.json'))) if p['name'] == name)
            for how, end in (('clean', ''), ('poor', '_ruim')):
                target = os.path.join(L34, 'scores', f'piano{half}', name + '.json')
                add(f'piano_{half.lower()}{end}', name, 'piano', f'conversao/l23o/audio/piano{half}/{name}/{how}.wav',
                    f'conversao/l23o/tk/{half}-{name}-{how}.mid', minute(piece, target, folder))
    if there('leve/l34/asap_items.json'):
        ann = json.load(open(os.path.join(L34, 'asap', 'asap_annotations.json')))
        for t in json.load(open(os.path.join(L34, 'asap_items.json'))):
            a = ann[t['perf']]
            if not isinstance(a.get('downbeats_score_map'), list):
                print('left out:', t['name'], '(its bar lines are not told)')
                continue
            ends = a['performance_downbeats']
            bars = [m for m, s in zip(a['downbeats_score_map'], ends) if s < 60]
            if any(isinstance(m, str) for m in bars):  # (two measures of the score in one: "3-4")
                bars = [int(x) for m in bars for x in str(m).split('-')]
            after = next((s for s in ends if s >= 60), None)
            inside = [s for s in ends if s < 60]
            if bars[0] == 1:  # (a pickup is the measure before the first bar line)
                bars = [0, *bars]
            cut = (60 - inside[-1]) / (after - inside[-1]) if after else None
            add('asap_' + t['fold'], t['name'], 'piano', f"leve/l34/asap_audio/{t['name']}.wav", f"leve/l34/transkun/{t['name']}.mid",
                {'kind': 'xml', 'path': f"leve/l34/asap/{t['folder']}/xml_score.musicxml", 'keep': bars, 'cut': cut})
    for wav in sorted(glob.glob(os.path.join(L34, 'rubato_audio', '*.wav'))):
        name = os.path.basename(wav)[:-4]
        add('rubato_piano', name, 'piano', f'leve/l34/rubato_audio/{name}.wav', f'leve/l34/transkun/{name}.mid', rubato(name, 0, 60))
    json.dump(items, open(os.path.join(L34, 'items.json'), 'w'), indent=0)
    print(collections.Counter(i['set'] for i in items))


def minute(piece, target, folder):
    """L23o played the first 60 s only of each piece, by MuseScore's tempo of ref.mid."""
    import mido

    os.makedirs(os.path.dirname(target), exist_ok=True)
    midi = mido.MidiFile(os.path.join(CACHE, folder, piece['name'], 'ref.mid'))
    tempo = next(m.tempo for t in midi.tracks for m in t if m.type == 'set_tempo')
    limit = 60e6 / tempo
    json.dump([{**piece, 'notes': [n for n in piece['notes'] if n[0] < limit]}], open(target, 'w'))
    folder = os.path.join(os.path.dirname(target), piece['name'])
    os.makedirs(folder, exist_ok=True)
    source = os.path.join(CACHE, 'conversao', 'l23k3' if 'l23k3' in midi.filename else 'l23k4', 'val' if 'l23k3' in midi.filename else 'val2', piece['name'], 'ref.musicxml')
    open(os.path.join(folder, 'ref.musicxml'), 'wb').write(open(source, 'rb').read())
    return {'kind': 'list', 'path': os.path.relpath(target, CACHE).replace('\\', '/')}


def rubato(name, start, seconds):
    """The measures which were played in a piece of a recording of RUBATO: its annotations give the time of each bar line."""
    work = name.split('_OV-')[0].split('_AR-')[0]
    rows = list(csv.reader(open(os.path.join(L34, 'rubato_data', 'rubato', '02_Annotations', 'ann_audio_measure', name + '.csv'), encoding='utf-8-sig'),
                           delimiter=';'))[1:]
    lines = [(float(t) - start, float(m)) for t, m in rows]
    path = f'leve/l34/rubato_data/rubato/01_RawData/score_musicxml/{work}.xml'
    root = ET.parse(os.path.join(CACHE, path)).getroot()
    numbers = [m.get('number') for m in root.find('part').findall('measure')]
    pickup = lines[0][1] < 1
    keep = [i for i, (t, m) in enumerate(lines) if t < seconds]
    inside = [t for t, _ in lines if t < seconds]
    after = next((t for t, _ in lines if t >= seconds), None)
    # (the annotations count the measures one by one, from the first whole one)
    zero = 0 if pickup == (numbers[0] == '0' or root.find('part').find('measure').get('implicit') == 'yes') else None
    if zero is None:
        print('  the pickup of', name, 'is not the same in the score:', lines[0], numbers[:3])
        zero = 0
    return {'kind': 'xml', 'path': path, 'keep': keep, 'cut': (seconds - inside[-1]) / (after - inside[-1]) if after else None}


def items_of(sets):
    items = json.load(open(os.path.join(L34, 'items.json')))
    return [i for i in items if not sets or i['set'] in sets]


# ---------------------------------------------------------------- the beats

def beats_path(tracker, item):
    return os.path.join(L34, 'beats', tracker, item['set'], item['name'] + '.npz')


def beats(tracker, sets):
    import time

    import librosa

    models = {}
    took = seconds = 0.0
    for item in items_of(sets):
        path = beats_path(tracker, item)
        if os.path.exists(path) or (tracker == 'fold' and not item['set'].startswith('asap_')):
            continue
        os.makedirs(os.path.dirname(path), exist_ok=True)
        wav = os.path.join(CACHE, item['audio'])
        if tracker == 'librosa':
            audio, _ = librosa.load(wav, sr=16000, mono=True)
            began = time.time()
            _, found = librosa.beat.beat_track(y=audio, sr=16000, units='time')
            np.savez(path, beats=np.asarray(found, float))
        else:
            sys.path[:0] = [p for p in (os.path.join(L34, 'py'), os.path.join(L34, 'src-beat-this')) if p not in sys.path]
            from beat_this.inference import Audio2Frames
            from beat_this.model.postprocessor import Postprocessor

            model = 'fold' + item['set'][-1] if tracker == 'fold' else tracker
            if model not in models:
                models[model] = Audio2Frames(os.path.join(L34, 'w', model + '.ckpt'))
            audio, _ = librosa.load(wav, sr=22050, mono=True)
            began = time.time()
            beat, down = models[model](audio, 22050)
            b, d = Postprocessor('minimal')(beat, down)
            np.savez(path, beats=b, downbeats=d, beat=beat.numpy().astype(np.float16), down=down.numpy().astype(np.float16))
        took, seconds = took + time.time() - began, seconds + len(audio) / (16000 if tracker == 'librosa' else 22050)
    print(tracker, round(seconds), 's of audio in', round(took, 1), 's')


# ---------------------------------------------------------------- a run

def value(text):
    for kind in (int, float):
        try:
            return kind(text)
        except ValueError:
            pass
    return {'True': True, 'False': False}.get(text, text)


def engine(args):
    """The MIDIs to MusicXML, by the app's importer, in four processes."""
    from concurrent.futures import ThreadPoolExecutor

    def go(part):
        for i in range(0, len(part), 60):
            subprocess.run(['node', os.path.join(HERE, 'l23k-midi2xml.mjs'), *[p for pair in part[i:i + 60] for p in pair]],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    with ThreadPoolExecutor(4) as pool:
        list(pool.map(go, [args[i::4] for i in range(4)]))
    left = [a for a in args if not os.path.exists(a[1])]
    if left:
        go(left)
    lost = [a[1] for a in args if not os.path.exists(a[1])]
    if lost:
        print('no score:', lost)


def quiet(source, target, seconds):
    """The heard notes, had the recording begun that much earlier. (The synthesized excerpts begin right on a bar line, with the
    rests before a pickup as silence: what starts the score at second 0 gets their first bar line for nothing.)"""
    import mido

    src = mido.MidiFile(source)
    tempo = next((m.tempo for t in src.tracks for m in t if m.type == 'set_tempo'), 500000)
    more = round(mido.second2tick(seconds, src.ticks_per_beat, tempo))
    for track in src.tracks:
        for m in track:
            if m.type in ('note_on', 'control_change', 'pitchwheel', 'sequencer_specific') and (m.time or m.type != 'control_change'):
                m.time += more
                break
    src.save(target)


def run(name, tracker, code, notes, opts, sets):
    sys.path.insert(0, os.path.join(HERE, 'servico'))
    if code:
        spec = importlib.util.spec_from_file_location('l34_mt3_run', code)
        mt3_run = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mt3_run)
    else:
        import mt3_run
    out = os.path.join(L34, 'runs', name)
    items = items_of(sets)
    args, heard = [], {}
    silent = opts.pop('silence', 0)  # (up to that many seconds before each one, by its name)
    for item in items:
        base = os.path.join(out, item['set'], item['name'])
        os.makedirs(os.path.dirname(base), exist_ok=True)
        source = os.path.join(CACHE, item['notes'])
        if notes:
            source = os.path.join(notes, item['set'], item['name'] + '.mid')
        if not os.path.exists(source):
            sys.exit(f'no notes: {source}')  # (left out, it would count as a score with nothing right)
        before = zlib.crc32(item['name'].encode()) % 100 / 100 * silent
        if silent:
            quiet(source, base + '.quiet.mid', before)
            source = base + '.quiet.mid'
        if tracker == 'none':
            open(base + '.mid', 'wb').write(open(source, 'rb').read())
        else:
            which = 'fold' if tracker == 'final0' and item['set'].startswith('asap_') else tracker
            found = np.load(beats_path(which, item))
            if opts.get('score'):  # (rhythm.py: the scores of the network, not its beats)
                scores = np.pad(np.array([found['beat'], found['down']], float), ((0, 0), (round(before * 50), 0)), constant_values=-5.0)
                scores = scores[0] if item['what'] == 'voice' else scores  # (as the service: L23k5)
                mt3_run.on_beats(source, base + '.mid', scores, {k: v for k, v in opts.items() if k != 'score'})
                args.append((base + '.mid', base + '.musicxml'))
                heard[item['set'], item['name']] = base + '.musicxml'
                if os.path.exists(base + '.musicxml'):
                    os.remove(base + '.musicxml')
                continue
            more = {'downbeats': found['downbeats']} if opts.get('down') else {}
            mt3_run.on_beats(source, base + '.mid', found['beats'] + before, **{k: v for k, v in opts.items() if k != 'down'}, **more)
        if os.path.exists(base + '.musicxml'):
            os.remove(base + '.musicxml')
        args.append((base + '.mid', base + '.musicxml'))
        heard[item['set'], item['name']] = base + '.musicxml'
    engine(args)
    path = os.path.join(out, 'results.json')
    rows = {(r['set'], r['name']): r for r in json.load(open(path))} if os.path.exists(path) else {}
    for item in items:
        key = item['set'], item['name']
        rows[key] = {'set': key[0], 'name': key[1], **measure(reference(item), read_xml(heard[key]) if key in heard and os.path.exists(heard[key]) else Score())}
    json.dump(list(rows.values()), open(path, 'w'), indent=0)
    table([name], sets)


def again(names):
    """The numbers of the runs once more, from their scores (after a change of the measure)."""
    for name in names:
        path = os.path.join(L34, 'runs', name, 'results.json')
        rows = {(r['set'], r['name']) for r in json.load(open(path))}
        out = []
        for item in items_of([]):
            if (item['set'], item['name']) in rows:
                got = os.path.join(L34, 'runs', name, item['set'], item['name'] + '.musicxml')
                out.append({'set': item['set'], 'name': item['name'], **measure(reference(item), read_xml(got) if os.path.exists(got) else Score())})
        json.dump(out, open(path, 'w'), indent=0)


def verdict(before, after, sets, columns=('steps', 'unit', 'figure', 'place', 'both', 'sound', 'sound+len', 'bar', 'bar+len', 'lined', 'metered')):
    load = lambda n: {(r['set'], r['name']): r for r in json.load(open(os.path.join(L34, 'runs', n, 'results.json')))}  # noqa: E731
    old, new = {k: r for n in before.split(',') for k, r in load(n).items()}, load(after)
    print(f'{"set":14}{"n":>3}' + ''.join(f'{c:>13}' for c in columns))
    for kind in dict.fromkeys(k[0] for k in new):
        both = [(old[k], new[k]) for k in new if k[0] == kind and k in old]
        if both and (not sets or kind in sets):
            means = [(np.mean([a[c] for a, _ in both]), np.mean([b[c] for _, b in both])) for c in columns]
            print(f'{kind:14}{len(both):3}' + ''.join(f'{f"{a:.1f}>{b:.1f}" + ("*" if b < a - 0.05 else " "):>13}' for a, b in means))


# ---------------------------------------------------------------- for L23k5, and the service's program

def _lines(item):
    sys.path.insert(0, os.path.join(HERE, 'servico'))
    import rhythm

    source, path = os.path.join(CACHE, item['notes']), beats_path('fold' if item['set'].startswith('asap_') else 'final0', item)
    found = np.load(path)
    notes = sorted((start, end, on.note) for start, end, _, on, _, _ in rhythm.read(source)[1])
    way = rhythm.choose([n[:2] for n in notes], found['beat'].astype(float))
    if not way:
        return None
    ref, unit = reference(item), 1.5 if way['compound'] else 1.0
    down = np.pad(found['down'].astype(float), 2, constant_values=-9)
    down = np.max([down[i:len(down) - 4 + i] for i in range(5)], axis=0)  # (a bar line may be told 40 ms beside its beat)
    heard = np.clip(down[np.clip(np.round(way['times'] * 50).astype(int), 0, len(down) - 1)], -4, 4)[int(np.floor(way['places'].min() + 1e-6)):]

    def score(count, lead):
        return by_sound(ref, from_list([((s + lead) * unit, (e - s) * unit, n[2]) for n, s, e in zip(notes, way['starts'], way['stops'])], count * unit), True)

    def first(count):
        return max(range(count), key=lambda k: heard[k::count].mean() if len(heard[k::count]) else -9)

    def stands(count):  # how much its bar lines stand out of the other beats; 4 is the likelier when it is not clear
        k = first(count)
        rest = np.delete(heard, np.arange(k, len(heard), count))
        return heard[k::count].mean() - (rest.mean() if len(rest) else -4) + (0.3 if count == 4 else 0)

    count, best = way['count'], max((2, 3, 4), key=stands)
    return item['set'], {'now': score(count, 0), 'first bar by it': score(count, -first(count) % count), 'meter by it too': score(best, -first(best) % best),
                         'best first bar': max(score(count, k) for k in range(count)), 'best of 2, 3 and 4': max(score(c, k) for c in (2, 3, 4) for k in range(c))}


def lines(sets):
    from multiprocessing import Pool

    by = collections.defaultdict(list)
    with Pool(12) as pool:
        for got in pool.imap(_lines, items_of(sets)):
            if got:
                by[got[0]].append(got[1])
    for kind, rows in by.items():
        print(f'{kind:14}{len(rows):3}  ' + ' | '.join(f'{c} {np.mean([r[c] for r in rows]):.1f}' for c in rows[0]))


def same():
    import librosa
    import torch

    sys.path[:0] = [os.path.join(HERE, 'servico'), os.path.join(L34, 'py')]
    os.environ.update(BEATS_SRC=os.path.join(L34, 'src-beat-this'), BEATS_WEIGHTS=os.path.join(L34, 'w', 'final0.ckpt'))
    import beats as service
    import rhythm

    sys.path.insert(0, service.SRC)
    from beat_this.preprocessing import LogMelSpect

    items = {(i['set'], i['name']): i for i in items_of([])}
    for key in (('demos', 'cordas'), ('trechos', 'm68_01'), ('metais_reais', 'Drese_JesuGehVoran'), ('simples', 'm3_dona_straight')):
        audio, _ = librosa.load(os.path.join(CACHE, items[key]['audio']), sr=22050, mono=True)
        far = float((LogMelSpect()(torch.from_numpy(audio)) - service.spectrogram(audio)).abs().max())
        (ours, down), kept = service.scores(audio), np.load(beats_path('final0', items[key]))
        theirs, lines = kept['beat'].astype(float), kept['down'].astype(float)
        print(*key, f'spectrogram within {far:.5f}, scores within {np.abs(ours - theirs).max():.4f} and {np.abs(down - lines).max():.4f} (kept in 16 bits), the same beats: {np.array_equal(rhythm.steady(ours), rhythm.steady(theirs))}')


def table(names, sets, columns=None):
    columns = columns or ['steps', 'unit', 'figure', 'place', 'both', 'sound', 'sound+len', 'lined', 'metered', 'bar', 'bar+len', 'piece', 'rests', 'ties', 'tuplets', 'short', 'ref_ink', 'bars', 'ref_bars']
    results = {n: json.load(open(os.path.join(L34, 'runs', n, 'results.json'))) for n in names}
    kinds = list(dict.fromkeys(r['set'] for rs in results.values() for r in rs))
    print(f'{"set":15}{"run":22}{"n":>4}' + ''.join(f'{c:>10}' for c in columns))
    for kind in kinds:
        if sets and kind not in sets:
            continue
        for n, rs in results.items():
            rows = [r for r in rs if r['set'] == kind]
            if rows:
                with np.errstate(all='ignore'):
                    print(f'{kind:15}{n:22}{len(rows):4}' + ''.join(f'{np.nanmean([r[c] for r in rows]) if any(r[c] == r[c] for r in rows) else float("nan"):10.1f}' for c in columns))


if __name__ == '__main__':
    command, args = sys.argv[1], [a for a in sys.argv[2:] if not a.startswith('--')]
    options = dict(a[2:].split('=', 1) for a in sys.argv[2:] if a.startswith('--'))
    pick = lambda names: [s for n in names for s in (CHOOSE if n == 'escolha' else PROVE if n == 'prova' else [n])]  # noqa: E731
    if command == 'prep':
        prep()
    elif command == 'beats':
        beats(args[0], pick(args[1:]))
    elif command == 'run':
        code, notes = options.pop('py', None), options.pop('notes', None)
        run(args[0], args[1], code, notes, {k: value(v) for k, v in options.items()}, pick(args[2:]))
    elif command == 'again':
        again(args)
    elif command == 'table':
        every = args and {os.path.basename(p) for p in glob.glob(os.path.join(L34, 'runs', '*'))}
        table([a for a in args if a in every], pick([a for a in args if a not in every]), options.get('of', '').split(',') if options.get('of') else None)
    elif command == 'verdict':
        verdict(args[0], args[1], pick(args[2:]))
    elif command == 'lines':
        lines(pick(args))
    elif command == 'same':
        same()
    else:
        raise SystemExit('The commands are at the beginning of this file.')
