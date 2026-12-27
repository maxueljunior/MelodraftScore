# Item L23k6: the new rhythm (rhythm.py, meter.py) for the other instruments, and the bar lines of the piano and of the voice, by
# l23k5_compasso.py's measures. Here is the music which is new, and the one which is not but had no bar lines measured before.
#   python -I tools/leve/conversao/l23k6_outros.py make <scores|musicnet|rwc|lied|dev> ...      <L23K6>/<proof|dev>/items.json
#   python -I tools/leve/conversao/l23k6_outros.py beats <proof|dev> [set,...]     what Beat This! and librosa say of each, once
# then l23k5_compasso.py's run, verdict and kinds, with proof6 and dev6 for the sets below. L23K6 is .cache/leve/l23k6.
#
# The proof, chosen by these rules, and written in docs/LEVE-REGISTRO.md, before anything was heard of it (2026-12-27):
#   p6_outros, p6_piano      up to 60 and 60 scores in the public domain which neither the training nor L23k5's proof had, by the
#                     same rules (six meters, about half with a pickup), played by MuseScore's own sound font
#   p6_musicnet, p6_mn_piano   people playing: works of MusicNet (CC BY 4.0) which L23k5's proof had not; of the ones for the piano
#                     alone, the movements which no item has had by ASAP's players
#   p6_rwc            36 songs of RWC's genre database (CC BY-NC 4.0, evaluation only): the numbers which end in 1, 3, 6 and 8, less
#                     the piano alone (58, 63) and the music without such bar lines (81, a raga; 98, gagaku). Rock, dance, jazz,
#                     latin, marches, world music, songs: bands and drums, which no set had. Beat This! was not taught on them (its
#                     authors used the other four parts of RWC). The bar lines and the beats are RWC's annotations, heard and
#                     checked by people; the notes are its aligned MIDI's, put on those beats, and so only as sure as that
#   p6_lied           the 24 songs of Schubert's Winterreise (Schubert Winterreise Dataset, CC BY 3.0): voice and piano, with the
#                     score and the time of each bar line; the odd ones by Huesch (1933), the even ones by Scarlata (2006)
# The first minute of each. (The Korean songs of the Children's Song Dataset were taken out, before they were heard: all 50 files say
# 4/4, which such songs are not all in.) And to choose by, never measured for this:
#   r_banda, r_nova_banda, r_jazz, r_classico   the 43 recordings of RWC which L41 had, by the same annotations; Beat This! by the
#                     one of its folds which had not heard them
import collections
import glob
import json
import os
import re
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, 'servico')]
import l23k5_compasso as C  # noqa: E402
import l23k5_treino as T  # noqa: E402
import l34_ritmo as L  # noqa: E402

ROOT = C.K6
LEFT_OUT = (58, 63, 81, 98)


# ---------------------------------------------------------------- the music

def used_titles():
    return {T.plain(i['title'].split('/')[-1]) for i in json.load(open(os.path.join(T.ROOT, 'proof', 'scores.json')))}


def known_by_asap():
    """The movements of MusicNet's piano works which are in the sets of ASAP: (composer, number of the work, movement)."""
    out = set()
    for path in (os.path.join(L.L34, 'items.json'), os.path.join(T.ROOT, 'proof', 'items.json')):
        for i in json.load(open(path)):
            if 'asap' in i['set']:
                p = i['score']['path'].split('leve/l34/asap/')[1].split('/')
                if p[0] == 'Bach' and int(p[2][4:]) <= 869:  # (the first book: the prelude and fugue number n are BWV 845 + n)
                    out.add(('Bach', int(p[2][4:]) - 845, p[1]))
                elif p[0] == 'Beethoven':
                    out.add(('Beethoven', *map(int, re.match(r'(\d+)-(\d+)', p[2]).groups())))
                elif p[0] == 'Schubert' and 'D.899' in p[1]:
                    out.add(('Schubert', 'impromptu', int(p[2][0])))
    return out


def asap_has(known):
    def left_out(r):
        name, part = r['composition'], r['movement']
        if r['composer'] == 'Bach':
            return ('Bach', int(re.search(r'No\. (\d+)', name).group(1)), 'Prelude' if 'Prelude' in part else 'Fugue') in known
        if r['composer'] == 'Beethoven':
            return ('Beethoven', int(re.search(r'No (\d+)', name).group(1)), int(part[0])) in known
        # (of Schubert, by the key: the sonata in A, D 664, and the one in G, D 894, are ASAP's)
        return 'Impromptus' in name and ('Schubert', 'impromptu', int(part[0])) in known or 'Sonata in A major' in name
    return left_out


def musicnet():
    before = [i for i in json.load(open(os.path.join(T.ROOT, 'proof', 'musicnet.json')))]
    import csv

    meta = {r['id']: r for r in csv.DictReader(open(os.path.join(T.ROOT, 'src', 'musicnet_metadata.csv'), encoding='utf-8'))}
    used = {(meta[i['name']]['composer'], meta[i['name']]['composition'], meta[i['name']]['movement'][:2]) for i in before}
    want = {(2, 4): 10, (3, 4): 12, (4, 4): 12, (2, 2): 6, (6, 8): 9, (9, 8): 9, (12, 8): 9, (3, 8): 6}
    return C.musicnet('p6_musicnet', 'others', want, used) + C.musicnet('p6_mn_piano', 'piano', want, (), asap_has(known_by_asap()))


def rwc_score(name, start, seconds):
    """({sig, bars, notes} in quarters) of `seconds` of a recording from `start`. A beat of the annotations is as many quarters as
    its notes in the MIDI say (a dotted one in 6/8)."""
    import mido

    rows = [r.split(';') for r in open(os.path.join(ROOT, 'rwc', 'beats', name + '.csv')).read().split()[1:]]
    beats, first = np.array([float(t) for t, _ in rows]), np.array([n.strip() == '1' for _, n in rows])
    m = mido.MidiFile(os.path.join(ROOT, 'rwc', 'midi', name + '.mid'))
    tempos, notes = [(0, 0.0, 500000)], []
    for tick, tempo in sorted((k, x.tempo) for t in m.tracks for k, x in ticks(t) if x.type == 'set_tempo'):
        k, s, was = tempos[-1]
        tempos.append((tick, s + (tick - k) * was / 1e6 / m.ticks_per_beat, tempo))
    at, sec, rate = np.array([t[0] for t in tempos]), np.array([t[1] for t in tempos]), np.array([t[2] for t in tempos]) / 1e6 / m.ticks_per_beat

    def seconds_of(k):
        j = np.searchsorted(at, k, side='right') - 1
        return sec[j] + (k - at[j]) * rate[j]

    for t in m.tracks:
        opened = {}
        for k, x in ticks(t):
            if x.type == 'note_on' and x.velocity and x.channel != 9:
                opened[x.channel, x.note] = k
            elif x.type in ('note_on', 'note_off') and (x.channel, x.note) in opened:
                notes.append((opened.pop((x.channel, x.note)), k, x.note))
    grid = np.arange(int(max(n[1] for n in notes)) + m.ticks_per_beat)[::20]
    ticks_at = np.interp(beats, [seconds_of(k) for k in grid], grid)
    unit = float(np.median(np.diff(ticks_at))) / m.ticks_per_beat
    unit = min((0.5, 1.0, 1.5, 2.0), key=lambda u: abs(np.log(unit / u)))
    lines = np.flatnonzero(first)
    size = collections.Counter(np.diff(lines).tolist()).most_common(1)[0][0]
    if size == 4 and unit != 1.5:  # (some of the MIDIs are at half or twice the speed: four beats are a 4/4)
        unit = 1.0
    place = np.array([0, 1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4, 1])

    def where(s):  # (the beats go on at the same speed beyond the first and the last)
        x = np.interp(s, beats, np.arange(len(beats)))
        x += (s - beats[0]) / (beats[1] - beats[0]) if s < beats[0] else (s - beats[-1]) / (beats[-1] - beats[-2]) if s > beats[-1] else 0
        return np.floor(x) + place[np.abs(x - np.floor(x) - place).argmin()]

    out = []
    for a, b, pitch in notes:
        s, e = seconds_of(a), seconds_of(b)
        if start <= s < start + seconds:
            out.append((where(s) * unit, max(0.25, where(e) - where(s)) * unit, pitch))
    low, high = min(n[0] for n in out), max(n[0] for n in out)
    if low < lines[0] * unit:
        lines = np.concatenate([lines[0] - size * np.arange(np.ceil((lines[0] - low / unit) / size), 0, -1), lines])
    bars = [float(b) * unit for b in lines if b * unit <= high + 1e-6]
    bars = bars[max(0, int(np.searchsorted(bars, low + 1e-6)) - 1):]
    sig = (int(size * unit * 2), 8) if unit == 1.5 else (int(size), {0.5: 8, 1.0: 4, 2.0: 2}[unit])
    return sig, bars, sorted(set(out))


def ticks(track):
    k = 0
    for x in track:
        k += x.time
        yield k, x


def rwc():
    import librosa
    import soundfile

    items = []
    for n in range(1, 101):
        if n % 5 not in (1, 3) or n in LEFT_OUT:
            continue
        name = f'RWC_G{n:03d}'
        sig, bars, notes = rwc_score(name, 0, 60)
        wav = os.path.join(C.OUT, 'audio', 'p6_rwc', name + '.wav')
        os.makedirs(os.path.dirname(wav), exist_ok=True)
        raw = open(os.path.join(ROOT, 'rwc', 'RWC-G', name + '.wav'), 'rb').read()  # (the first 62 s of the file)
        at, ch, sr = raw.index(b'data') + 8, int.from_bytes(raw[22:24], 'little'), int.from_bytes(raw[24:28], 'little')
        audio = np.frombuffer(raw[at:at + (len(raw) - at) // (2 * ch) * 2 * ch], '<i2').reshape(-1, ch)[:60 * sr]
        soundfile.write(wav, audio, sr, subtype='PCM_16')
        items.append({'set': 'p6_rwc', 'name': name, 'what': 'others', 'audio': C.rel(wav), 'score': C.save('p6_rwc/' + name, sig, bars, notes), 'sig': list(sig)})
    print('p6_rwc', len(items), collections.Counter(tuple(i['sig']) for i in items))
    return items


def dev():
    folds = {k: f for k, f in (line.split() for line in open(os.path.join(ROOT, 'rwc', 'folds.split')))}
    import csv

    meta = {r['RWCID']: r for r in csv.DictReader(open(os.path.join(ROOT, 'rwc', 'metadata.csv'), encoding='utf-8', errors='replace'), delimiter=';')}
    items, called = [], {'P': 'popular', 'J': 'jazz', 'C': 'classical'}
    for i in json.load(open(os.path.join(L.L41, 'sets', 'manifest.json'))):
        kind = {'banda': 'r_banda', 'nova_banda': 'r_nova_banda', 'novo_jazz': 'r_jazz', 'novo_classico': 'r_classico'}.get(i['set'])
        if not kind:
            continue
        name = i['name']
        sig, bars, notes = rwc_score(name, 20, i['seconds'])  # (L41 took the minute from the 20th second)
        r = meta[name]
        fold = folds[f"rwc_{called[r['CollID']]}_CD{r['CDNo']}_{int(r['TrackNo']):02d}"]
        items.append({'set': kind, 'name': name, 'what': 'others', 'fold': fold, 'audio': i['audio'], 'score': C.save(f'{kind}/{name}', sig, bars, notes), 'sig': list(sig),
                      'notes': f"leve/l41/out/join32/{i['set']}/{name}.mid"})
    print('dev', len(items), collections.Counter((i['set'], tuple(i['sig'])) for i in items))
    return items


def lied():
    import csv
    import xml.etree.ElementTree as ET

    import soundfile

    items = []
    for n in range(1, 25):
        song, who = f'Schubert_D911-{n:02d}', 'HU33' if n % 2 else 'SC06'
        lines = [(float(r['start']), float(r['measure'])) for r in csv.DictReader(open(os.path.join(ROOT, 'lied', '02_Annotations', 'ann_audio_measure', f'{song}_{who}.csv')), delimiter=';')]
        path = os.path.join(ROOT, 'lied', '01_RawData', 'score_musicxml', song + '.xml')
        part = ET.parse(path).getroot().find('part').findall('measure')
        lines = [x for i, x in enumerate(lines) if not i or x[1] == int(x[1])]  # (the last one is the end)
        pickup = lines[0][1] < 1
        inside, after = [x for x in lines if x[0] < 60], next((t for t, _ in lines if t >= 60), None)
        if any(b[1] != a[1] + 1 for a, b in zip(inside[1:], inside[2:])):
            print(song, 'the measures are not one after the other', inside[:3])
        keep = [int(m) - (0 if pickup else 1) for _, m in inside]
        audio, rate = soundfile.read(os.path.join(ROOT, 'lied', '01_RawData', 'audio_wav', f'{song}_{who}.wav'))
        wav = os.path.join(C.OUT, 'audio', 'p6_lied', f'{song}_{who}.wav')
        os.makedirs(os.path.dirname(wav), exist_ok=True)
        soundfile.write(wav, audio[:60 * rate], rate, subtype='PCM_16')
        t = next(part[0].iter('time'))
        items.append({'set': 'p6_lied', 'name': f'{song}_{who}', 'what': 'others', 'audio': C.rel(wav), 'sig': [int(t.findtext('beats')), int(t.findtext('beat-type'))], 'pickup': pickup,
                      'score': {'kind': 'xml', 'path': C.rel(path), 'keep': keep, 'cut': (60 - inside[-1][0]) / (after - inside[-1][0]) if after else None}})
        print(song, who, len(part), 'measures in the score,', len(keep), 'played, pickup' if pickup else 'played', items[-1]['sig'])
    return items


def make(parts):
    kinds = {'scores': lambda: C.scores(('p6_piano', 'p6_outros'), used_titles()), 'musicnet': musicnet, 'rwc': rwc, 'lied': lied, 'dev': dev}
    for part in parts:
        C.OUT = os.path.join(ROOT, 'dev' if part == 'dev' else 'proof')
        os.makedirs(C.OUT, exist_ok=True)
        items = kinds[part]()
        for i in items:
            i['beats'] = C.rel(C.OUT)
            i.setdefault('notes', f"leve/l23k6/proof/notes/{i['set']}/{i['name']}.mid")
        json.dump(items, open(os.path.join(C.OUT, part + '.json'), 'w'), indent=0)
    for folder in ('proof', 'dev'):
        every = [i for p in kinds for f in [os.path.join(ROOT, folder, p + '.json')] if os.path.exists(f) for i in json.load(open(f))]
        if every:
            json.dump(every, open(os.path.join(ROOT, folder, 'items.json'), 'w'), indent=0)
            print(folder, len(every), dict(collections.Counter(i['set'] for i in every)), C.key(open(os.path.join(ROOT, folder, 'items.json')).read()))


if __name__ == '__main__':
    what, *args = sys.argv[1:]
    if what == 'make':
        make(args)
    elif what == 'beats':
        C.beats(args[0] + '6', args[1].split(',') if len(args) > 1 else None)
