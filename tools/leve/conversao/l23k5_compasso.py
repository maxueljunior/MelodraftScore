# Item L23k5: the meter of an audio and its first bar line, against the real score, by the service's own code (rhythm.py, meter.py,
# mt3_run.py) and the app's MIDI importer: l34_ritmo.py's measures, on its recordings and on new ones.
#   python -I tools/leve/conversao/l23k5_compasso.py make <scores|asap|musicnet|voice> ...     the new music, <L23K5>/proof/items.json
#   python -I tools/leve/conversao/l23k5_compasso.py beats                   what Beat This! and librosa say of each, once
#   python -I tools/leve/conversao/l23k5_compasso.py run <before|l34|now|k6> <seen|proof> <name> [set,...]      <L23K5>/out/<name>/
#       before: the rhythm of before L34 (the piano as it was played); l34: L34's, for all; now: what the service writes, the
#       voice as l34, the piano with the new meter, and the others with it on librosa's beats (--net: all three with the new
#       meter on Beat This!'s); k6: the same, with the others as BEATS_FOR=others has them since L23k6 (proof6 and dev6 are its
#       music: l23k6_outros.py)
#   python -I tools/leve/conversao/l23k5_compasso.py verdict <before> <after> [piano|voice|others]      each set, before>after, * a fall
#   python -I tools/leve/conversao/l23k5_compasso.py kinds <before> <after> [piano|voice|others]        by meter, and the pickups
# It runs with .cache/conversao/pyt. L23K5 is .cache/leve/l23k5. The network was taught by l23k5_treino.py.
#
# The new music, chosen by the rules below before anything was measured on it (2026-12), one recording of each piece:
#   novo_piano, novo_outros   54 and 60 scores in the public domain which the training had not (l23k5_treino.split), of six
#       meters, about half with a pickup, played by MuseScore's own sound font, with silence before
#   novo_asap       67 works of ASAP, all the ones no item had used: people playing the piano (evaluation only, CC BY-NC-SA)
#   novo_musicnet   49 of MusicNet's recordings of more than a piano, by people (CC BY 4.0)
#   novo_voz        45 English songs of the Children's Song Dataset, sung alone (evaluation only, CC BY-NC-SA)
# Their notes (proof/notes) are the service's: GAME, Transkun, and MT3 with YourMT3+.
#
# Besides l34_ritmo.py's measures, of the bar lines of the two scores, by the notes both have:
#   precision, recall   the ones written which are bar lines, and the bar lines which are written
#   same size           the measure as long
#   right               the three: the meter and every line (85% of them, at least) where the page has them
# and of the lines alone (kinds): exact; half, only every other one is there (a 2/4 as 4/4, a 6/8 as 12/8), and all the ones
# written are right; double, the other way round; out, bar lines out of place.
import collections
import csv
import glob
import hashlib
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, 'servico')]
import l23k5_treino as T  # noqa: E402
import l34_ritmo as L  # noqa: E402

CACHE, ROOT = L.CACHE, T.ROOT
K6 = os.path.join(CACHE, 'leve', 'l23k6')  # (l23k6_outros.py's)
OUT = os.path.join(ROOT, 'proof')
METERS = [(2, 4), (3, 4), (4, 4), (6, 8), (9, 8), (12, 8)]
MEASURES = ['steps', 'unit', 'figure', 'place', 'both', 'sound', 'sound+len', 'bar', 'bar+len', 'lined', 'metered', 'precision', 'recall', 'same size', 'right']


# ---------------------------------------------------------------- the new music

def key(x):
    return hashlib.sha256(str(x).encode()).hexdigest()


def rel(path):
    return os.path.relpath(path, CACHE).replace('\\', '/')


def save(name, sig, bars, notes, seconds=None):
    path = os.path.join(OUT, 'ref', name + '.json')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    json.dump({'sig': list(sig), 'bars': [round(float(b), 4) for b in bars], 'notes': [[round(float(x), 4) for x in n[:3]] for n in notes], 'seconds': seconds}, open(path, 'w'))
    return {'kind': 'piece', 'path': rel(path)}


def keyboard(p):
    t = [x for x in p['programs']]
    return all(not d and 0 <= (g or 0) < 8 for g, d, *_ in t) and p['src'] == 'pdmx' and len(t) <= 2


def scores(kinds=('novo_piano', 'novo_outros'), used=()):
    """used: the plain titles which are not to be taken again."""
    import soundfile
    found = [p for p in T.pieces('proof') if p['sig'] in METERS]
    items, taken = [], {(t, kind) for t in used for kind in kinds}
    for kind, test in zip(kinds, (lambda p: keyboard(p) and np.mean(p['notes'][:, 2] < 55) > 0.1, lambda p: not keyboard(p) and len(set(p['notes'][:, 5])) > 1)):
        for sig in METERS:
            ways = sorted([p for p in found if p['sig'] == sig and test(p)], key=lambda p: key(p['id']))
            size = sig[0] * 4 / sig[1]
            picks, up, down = [], 0, 0
            for p in ways:
                n = T.plain(p['title'].split('/')[-1])
                has = p['bars'][1] - p['bars'][0] < size - 0.01
                if (n, kind) in taken or (up >= 5 if has else down >= 5):
                    continue
                taken.add((n, kind))
                picks.append(p)
                up, down = up + has, down + (not has)
                if len(picks) == 10:
                    break
            for p in picks:
                rng = np.random.default_rng(int(key(p['id'])[:8], 16))
                q = p
                if kind == kinds[0]:
                    q = {**p, 'notes': p['notes'].copy()}
                    q['notes'][:, 3] = 0
                got = T.play(q, rng, seconds=45, begin=p['bars'][0])
                if got is None:
                    print('too short', p['title'])
                    continue
                name = f"{sig[0]}{sig[1]}_{p['src'][:2]}_{T.plain(p['title'].split('/')[-1])[:18]}_{p['id'][-5:]}"
                wav = os.path.join(OUT, 'audio', kind, name + '.wav')
                os.makedirs(os.path.dirname(wav), exist_ok=True)
                soundfile.write(wav, T.sound(got['events'], 'basic', 44100), 44100, subtype='PCM_16')
                end = got['end'] + 1e-3
                ref = save(f'{kind}/{name}', sig, [b for b in p['bars'] if b <= end], [(o, d, x) for o, d, x, g, dr, t in p['notes'] if not dr and o <= end])
                items.append({'set': kind, 'name': name, 'what': 'piano' if kind == kinds[0] else 'others', 'audio': rel(wav), 'score': ref, 'sig': list(sig), 'pickup': bool(p['bars'][1] - p['bars'][0] < size - 0.01),
                              'title': p['title'], 'composer': p['composer'], 'id': p['id'], 'src': p['src']})
            print(kind, sig, len(picks), 'of', len(ways), 'with pickup', up)
    return items


def asap():
    ann = json.load(open(os.path.join(L.L34, 'asap', 'asap_annotations.json')))
    items = []
    for t in json.load(open(os.path.join(ROOT, 'asap', 'items.json'))):
        a = ann[t['perf']]
        if not isinstance(a.get('downbeats_score_map'), list):
            print('left out:', t['name'], '(its bar lines are not told)')
            continue
        ends = a['performance_downbeats']
        bars = [m for m, s in zip(a['downbeats_score_map'], ends) if s < 60]
        if any(isinstance(m, str) for m in bars):
            bars = [int(x) for m in bars for x in str(m).split('-')]
        after = next((s for s in ends if s >= 60), None)
        inside = [s for s in ends if s < 60]
        if len(inside) < 3:
            print('left out:', t['name'], '(', len(inside), 'measures )')
            continue
        if bars[0] == 1:
            bars = [0, *bars]
        cut = (60 - inside[-1]) / (after - inside[-1]) if after else None
        items.append({'set': 'novo_asap', 'name': t['name'], 'what': 'piano', 'fold': t['fold'], 'audio': rel(os.path.join(OUT, 'audio', 'novo_asap', t['name'] + '.wav')),
                      'score': {'kind': 'xml', 'path': f"leve/l34/asap/{t['folder']}/xml_score.musicxml", 'keep': bars, 'cut': cut}, 'sig': None})
    print('novo_asap', len(items))
    return items


MOST = {(2, 4): 9, (3, 4): 9, (4, 4): 6, (2, 2): 4, (6, 8): 9, (9, 8): 9, (12, 8): 9, (3, 8): 4}


def musicnet(kind='novo_musicnet', what='others', want=MOST, used=(), left_out=lambda r: False):
    """used: the works, (composer, composition, movement), which are not to be taken again."""
    import urllib.request, mido, soundfile
    meta = {r['id']: r for r in csv.DictReader(open(os.path.join(ROOT, 'src', 'musicnet_metadata.csv'), encoding='utf-8'))}
    there = json.load(open(os.path.join(ROOT, 'musicnet', 'files.json')))
    groups = collections.defaultdict(list)
    for f in sorted(glob.glob(os.path.join(ROOT, 'musicnet', 'musicnet_midis', '*', '*.mid'))):
        i = os.path.basename(f).split('_')[0]
        r = meta[i]
        where = next((w for w in ('test', 'train') if f'data/{w}/{i}.wav' in there), None)
        if (r['ensemble'] == 'Solo Piano') != (what == 'piano') or not where or left_out(r):
            continue
        try:
            m = mido.MidiFile(f)
        except OSError:  # (one of the piano's is not a MIDI)
            continue
        ts = []
        for t in m.tracks:
            k = 0
            for x in t:
                k += x.time
                if x.type == 'time_signature':
                    ts.append((k / m.ticks_per_beat, x.numerator, x.denominator))
        ts = sorted(set(ts))
        if not ts or len({t[1:] for t in ts if t[0] == ts[0][0]}) > 1 or ts[0][0] > 0:
            continue  # (no meter, or two at once)
        main = ts[1][1:] if len(ts) > 1 and ts[1][0] < 4.01 else ts[0][1:]
        work = (r['composer'], r['composition'], r['movement'][:2])
        groups[main].append((key(i), i, where, ts, work))
    items, works = [], set(used)
    for sig, most in want.items():
        n = 0
        for _, i, where, ts, work in sorted(groups[sig]):
            if n == most or work in works:
                continue
            works.add(work)
            n += 1
            base = f'https://huggingface.co/datasets/DreamyWanderer/MusicNet/resolve/main/data/{where}/{i}'
            wav = os.path.join(OUT, 'audio', kind, i + '.wav')
            os.makedirs(os.path.dirname(wav), exist_ok=True)
            label = os.path.join(ROOT, 'musicnet', i + '.csv')
            if not os.path.exists(label):
                open(label, 'wb').write(urllib.request.urlopen(base + '.csv', timeout=60).read())
            if not os.path.exists(wav):
                d = urllib.request.urlopen(urllib.request.Request(base + '.wav', headers={'Range': f'bytes=0-{60 * 44100 * 4 + 200}'}), timeout=300).read()
                p = d.index(b'data') + 8
                x = np.frombuffer(d[p:p + (len(d) - p) // 4 * 4], '<f4')[:60 * 44100]
                soundfile.write(wav, np.clip(x, -1, 1), 44100, subtype='PCM_16')
            rows = [(int(r['start_time']) / 44100, float(r['start_beat']), float(r['end_beat']), int(r['note'])) for r in csv.DictReader(open(label))]
            notes = sorted((b, d, p) for s, b, d, p in rows if s < 60)
            end = notes[-1][0]
            bars, now, k = [], 0.0, 0
            while now <= end + 1e-3:
                bars.append(now)
                while k + 1 < len(ts) and ts[k + 1][0] <= now + 1e-3:
                    k += 1
                now += ts[k][1] * 4 / ts[k][2]
            first = max(b for b in bars if b <= notes[0][0] + 1e-3)
            bars = [b for b in bars if b >= first - 1e-6]
            ref = save(f'{kind}/{i}', sig, bars, notes)
            r = meta[i]
            items.append({'set': kind, 'name': i, 'what': what, 'audio': rel(wav), 'score': ref, 'sig': list(sig), 'title': f"{r['composer']}: {r['composition']}, {r['movement']} ({r['ensemble']})"})
        print(kind, sig, n, 'of', len(groups[sig]), flush=True)
    return items


ODD = {'en019', 'en030', 'en038', 'en040', 'en041'}  # O holy night, We wish you a merry Christmas and Row your boat are in 4/4 in the file, Skip to my Lou in 3/4; the spider's is told in both


def voice():
    import mido, soundfile
    kind, folder = 'novo_voz', os.path.join(ROOT, 'csd', 'CSD', 'english')
    items = []
    for f in sorted(glob.glob(os.path.join(folder, 'mid', '*a.mid'))):
        name = os.path.basename(f)[:5]
        if name in ODD:
            continue
        m = mido.MidiFile(f)
        sig, tempo, notes, opened = (4, 4), 500000, [], {}
        for t in m.tracks:
            k = 0
            for x in t:
                k += x.time
                q = k / m.ticks_per_beat
                if x.type == 'time_signature':
                    sig = (x.numerator, x.denominator)
                elif x.type == 'set_tempo':
                    tempo = x.tempo
                elif x.type == 'note_on' and x.velocity:
                    opened[x.note] = q
                elif x.type in ('note_on', 'note_off') and x.note in opened:
                    notes.append((opened.pop(x.note), q, x.note))
        notes = sorted(n for n in notes if n[0] * tempo / 1e6 < 60)
        grid = lambda q: round(q * 4) / 4  # noqa: E731
        out = []
        for s, e, p in notes:
            out.append((grid(s), max(0.25, grid(e) - grid(s)), p))
        size = sig[0] * 4 / sig[1]
        bars = [b * size for b in range(int(out[0][0] // size), int(out[-1][0] // size) + 1)]
        x, sr = soundfile.read(os.path.join(folder, 'wav', name + 'a.wav'), dtype='int16', always_2d=True)
        x = x.mean(1) / 32768
        wav = os.path.join(OUT, 'audio', kind, name + '.wav')
        os.makedirs(os.path.dirname(wav), exist_ok=True)
        soundfile.write(wav, x[:60 * sr], sr, subtype='PCM_16')
        items.append({'set': kind, 'name': name, 'what': 'voice', 'audio': rel(wav), 'score': save(f'{kind}/{name}', sig, bars, out), 'sig': list(sig), 'pickup': out[0][0] % size > 0.01})
    print(kind, len(items), collections.Counter(tuple(i['sig']) for i in items), 'with pickup', sum(i['pickup'] for i in items))
    return items


def make(parts):
    os.makedirs(OUT, exist_ok=True)
    kinds = {'scores': scores, 'asap': asap, 'musicnet': musicnet, 'voice': voice}
    for part in parts:
        json.dump(kinds[part](), open(os.path.join(OUT, part + '.json'), 'w'), indent=0)
    every = [i for f in kinds if os.path.exists(os.path.join(OUT, f + '.json')) for i in json.load(open(os.path.join(OUT, f + '.json')))]
    for i in every:
        i['notes'] = f"leve/l23k5/proof/notes/{i['set']}/{i['name']}.mid"
    json.dump(every, open(os.path.join(OUT, 'items.json'), 'w'), indent=0)
    print(len(every), collections.Counter(i['set'] for i in every), key(open(os.path.join(OUT, 'items.json')).read())[:16])


def beats_path(item, tracker):
    if 'beats' in item:
        return os.path.join(CACHE, item['beats'], tracker, item['set'], item['name'] + '.npz')
    if not item['set'].startswith('novo_'):
        return L.beats_path('fold' if tracker == 'net' and item['set'].startswith('asap_') else 'final0' if tracker == 'net' else 'librosa', item)
    return os.path.join(OUT, 'beats' if tracker == 'net' else 'librosa', *([('fold' if item['set'] == 'novo_asap' else 'final0')] if tracker == 'net' else []), item['set'], item['name'] + '.npz')


def beats(which='proof', sets=None):
    """ASAP's by the model of Beat This! which had not seen the piece (and RWC's: l23k6_outros.py)."""
    import librosa

    import mt3_run

    listener, folds = None, {}
    for i in items_of(which, sets):
        path = beats_path(i, 'net')
        os.makedirs(os.path.dirname(path), exist_ok=True)
        if not os.path.exists(path):
            audio, _ = librosa.load(os.path.join(CACHE, i['audio']), sr=22050, mono=True)
            if 'fold' in i:
                sys.path[:0] = [p for p in (os.path.join(L.L34, 'py'), os.path.join(L.L34, 'src-beat-this')) if p not in sys.path]
                from beat_this.inference import Audio2Frames

                if i['fold'] not in folds:
                    folds[i['fold']] = Audio2Frames(os.path.join(L.L34, 'w', f"fold{i['fold']}.ckpt"))
                beat, down = (x.numpy() for x in folds[i['fold']](audio, 22050))
            else:
                listener = listener or T.Listener()
                (beat, down), = listener.many([T.spectrogram(audio)])
            np.savez(path, beat=beat.astype(np.float16), down=down.astype(np.float16))
        path = beats_path(i, 'librosa')
        if i['what'] != 'piano' and not os.path.exists(path):
            os.makedirs(os.path.dirname(path), exist_ok=True)
            audio, _ = librosa.load(os.path.join(CACHE, i['audio']), sr=16000, mono=True)
            np.savez(path, beats=mt3_run.find_beats(audio))


# ---------------------------------------------------------------- the measure

def settle(score):
    """The notes of a pickup are as far from the next bar line as they are, not from where the page begins."""
    if len(score.bars) > 2:
        size = usual(score)
        if score.bars[0] < size - 0.01:
            for n in score.notes:
                if n[0] == 0:
                    n[1] += size - score.bars[0]
            score.bars = [size, *list(score.bars)[1:]]
    return score


def usual(score):
    return collections.Counter(np.round(score.bars, 3)).most_common(1)[0][0]


def reference(item):
    if item['score']['kind'] != 'piece':
        return settle(L.reference(item))
    d = json.load(open(os.path.join(CACHE, item['score']['path'])))
    bars, out = d['bars'], L.Score()
    for on, long, pitch in d['notes']:
        b = int(np.searchsorted(bars, on + 1e-3)) - 1
        if b >= 0:
            out.notes.append([b, on - bars[b], long, int(pitch)])
            out.raw.append((b, int(pitch), round(long, 3)))
    out.bars = [e - b for b, e in zip(bars, bars[1:] + [bars[-1] + d['sig'][0] * 4 / d['sig'][1]])]
    out.notes.sort(key=lambda x: (x[0], x[1], x[3]))
    return settle(out)


def lines(ref, est):
    """(precision, recall) of the bar lines, the one score put on the other by the notes they have in common."""
    a, b = L.groups(ref), L.groups(est)
    pairs = L.align(a, b)
    if len(pairs) < 4:
        return 0.0, 0.0
    x, first = np.unique([b[j][0] for _, j in pairs], return_index=True)
    y = np.maximum.accumulate(np.array([a[i][0] for i, _ in pairs])[first])
    theirs, ours = (np.concatenate([[0], np.cumsum(s.bars)]) for s in (ref, est))
    ours = np.interp(ours, x, y, left=np.nan, right=np.nan)
    ours = ours[~np.isnan(ours)]
    theirs = theirs[(theirs >= y[0] - 1e-6) & (theirs <= y[-1] + 1e-6)]
    if not len(ours) or not len(theirs):
        return 0.0, 0.0
    near = np.abs(ours[:, None] - theirs[None]) <= 0.26
    return 100 * float(near.any(1).mean()), 100 * float(near.any(0).mean())


def measured(job):
    item, path = job
    ref, est = reference(item), settle(L.read_xml(path)) if os.path.exists(path) else L.Score()
    row = {'set': item['set'], 'name': item['name'], 'what': item['what'], **dict.fromkeys(MEASURES, 0.0)}
    if est.notes:
        row.update({k: float(v) for k, v in L.measure(ref, est).items() if k in row})
        row['precision'], row['recall'] = lines(ref, est)
        row['same size'] = 100.0 * bool(abs(usual(ref) - usual(est)) < 0.01)
        row['right'] = 100.0 * bool(row['same size'] and min(row['precision'], row['recall']) >= 85)
    return row


# ---------------------------------------------------------------- a run

def items_of(which, sets=None):
    where = {'seen': L.L34, 'proof': OUT, 'proof6': os.path.join(K6, 'proof'), 'dev6': os.path.join(K6, 'dev')}[which]
    return [i for i in json.load(open(os.path.join(where, 'items.json'))) if not sets or i['set'] in sets]


def written(job):
    import mt3_run
    import rhythm

    item, how, base = job
    os.makedirs(os.path.dirname(base), exist_ok=True)
    source, target = os.path.join(CACHE, item['notes']), base + '.mid'
    before = lambda lines: mt3_run.on_beats(source, target, np.load(beats_path(item, 'librosa'))['beats'], lines=lines)  # noqa: E731
    if item['what'] == 'others' and how in ('before', 'now'):
        before(how == 'now')
    elif how != 'before':
        f = np.load(beats_path(item, 'net'))
        both = np.array([f['beat'], f['down']], float)
        opinion = np.load(beats_path(item, 'librosa'))['beats'] if how == 'k6' and item['what'] == 'others' else None
        if rhythm.on_beats(source, target, both[0] if how == 'l34' or how in ('now', 'k6') and item['what'] == 'voice' else both, before=opinion):
            return
        how = 'before'
    if how == 'before' and item['what'] == 'voice':
        before(False)
    elif how == 'before' and item['what'] == 'piano':
        open(target, 'wb').write(open(source, 'rb').read())


def run(how, which, name, sets):
    from multiprocessing import Pool

    items = items_of(which, sets)
    bases = [os.path.join(ROOT, 'out', name, i['set'], i['name']) for i in items]
    for b in bases:
        if os.path.exists(b + '.musicxml'):
            os.remove(b + '.musicxml')
    with Pool(4) as pool:
        pool.map(written, [(i, how, b) for i, b in zip(items, bases)], chunksize=4)
        L.engine([(b + '.mid', b + '.musicxml') for b in bases])
        rows = pool.map(measured, [(i, b + '.musicxml') for i, b in zip(items, bases)], chunksize=4)
    json.dump(rows, open(os.path.join(ROOT, 'out', name + '.json'), 'w'), indent=0)
    print(name, len(rows), 'scores')


def rows_of(name, what=None):
    return {(r['set'], r['name']): r for r in json.load(open(os.path.join(ROOT, 'out', name + '.json'))) if not what or r['what'] == what}


def verdict(before, after, what=None):
    a, b = rows_of(before, what), rows_of(after, what)
    sets = collections.defaultdict(list)
    for k in b:
        sets[b[k]['what'], k[0]].append(k)
    print(f'{"":22}{"n":>4}' + ''.join(f'{m:>12}' for m in MEASURES))
    for (kind, name), keys in sets.items():
        cells = []
        for m in MEASURES:
            x, y = (np.mean([r[k][m] for k in keys]) for r in (a, b))
            cells.append(f'{x:.0f}>{y:.0f}' + ('*' if y < x - 0.05 else ' '))
        print(f'{kind:7}{name:15}{len(keys):4}' + ''.join(f'{c:>12}' for c in cells))


def kind_of(row):
    p, r = row['precision'], row['recall']
    return 'exact' if min(p, r) >= 85 else 'half' if p >= 85 and r >= 30 else 'double' if r >= 85 and p >= 30 else 'out'


def kinds(before, after, what=None):
    a, b = rows_of(before, what), rows_of(after, what)
    groups = collections.defaultdict(list)
    for i in (i for which in ('proof', 'proof6', 'dev6') for i in items_of(which)):
        k = i['set'], i['name']
        if k in b:
            bars = np.diff(json.load(open(os.path.join(CACHE, i['score']['path'])))['bars']) if i['score']['kind'] == 'piece' else L.reference(i).bars
            for g in (i['set'], '%d/%d' % tuple(i['sig']) if i.get('sig') else 'people, piano', 'pickup' if bars[0] < bars[1] - 0.01 else 'no pickup'):
                groups[g].append(k)
    names = ('exact', 'half', 'double', 'out')
    print(f'{"":16}{"n":>4}' + ''.join(f'{n:>12}' for n in names))
    for g, keys in groups.items():
        print(f'{g:16}{len(keys):4}' + ''.join(f'{f"{100 * np.mean([kind_of(a[k]) == n for k in keys]):.0f}>{100 * np.mean([kind_of(b[k]) == n for k in keys]):.0f}":>12}' for n in names))
    for m in ('place', 'both', 'steps', 'figure'):
        d = [b[k][m] - a[k][m] for k in b]
        print(f'{m}: better in {sum(x > 2 for x in d)} pieces, worse in {sum(x < -2 for x in d)}')


if __name__ == '__main__':
    what, *args = sys.argv[1:]
    if what == 'make':
        make(args)
    elif what == 'beats':
        beats()
    elif what == 'run':
        rest = [a for a in args if a != '--net']
        run(rest[0] if '--net' not in args else 'net', rest[1], rest[2], rest[3].split(',') if len(rest) > 3 else None)
    elif what == 'verdict':
        verdict(*args)
    elif what == 'kinds':
        kinds(*args)
