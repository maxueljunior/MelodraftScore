# Item L41: programs that write down several instruments, on the same recordings and with the same measure as MT3 had in
# L23h (mt3_compare.py: same pitch, start within 50 ms; the end is not looked at; notes under 0.02 s and drums left out).
#   python -I tools/leve/conversao/l41_outros.py prep <data> <sets> <cache> [set ...]     the recordings (16 kHz, mono) and their notes,
#       <sets>/<set>/<name>.wav and .json ([start, end, MIDI pitch, program]), and <sets>/manifest.json, which l41_mt3.py,
#       l41_ymt3.py and l41_miros.py read
#   python -I tools/leve/conversao/l41_outros.py score <manifest.json> <cache> <out.json> <system>=<folder> ... [set ...]
#       <folder>/<set>/<name>.mid. For each recording: the notes (right, left over, missing), the notes on the right family of
#       instruments and the notes on the exact instrument; then the mean of each set
#   python -I tools/leve/conversao/l41_outros.py join <manifest.json> <mt3 folder> <ymt3 folder> <out folder> [set ...]
#       the notes of the two as the service joins them (servico/join_notes.py), <out>/<set>/<name>.mid, and who wrote each
#   python -I tools/leve/conversao/l41_outros.py demos <manifest.json> <cache> <folder>      the numbers as L23h had them
#   python -I tools/leve/conversao/l41_outros.py sheets <manifest.json> <cache> <out> <system>=<folder> ... [set ...]
#       the whole way to the score, for the recordings that have one: the notes on the beats (the service's), the app's MIDI
#       importer (l23k-midi2xml.mjs) and its MusicXML against the score's: the notes in the right measure, in the piece, and in
#       the right measure of the right staff, and how many staves
# It runs with the service's Python (/opt/mt3/bin/python of its image); sheets, with one that has librosa and mido, and Node's
# engine beside it (.cache/conversao/pyt). The sets, chosen before any of the new programs was
# run on them (docs/LEVE-REGISTRO.md, L41):
#   demos       the six there were, synthesized (piano, coral, cordas, metais, mix, coralcordas)
#   trechos, trechos2   the 52 and 49 pieces of music21's corpus of L23k3 and L23k4, in a plain synthesizer's tone; made to
#               measure the beats and the meter, so their est.mid is not MT3's: it is the right notes, moved by 15 ms
# and music played by people:
#   conjuntos   the nine pieces of URMP which MT3's and YourMT3+'s authors kept out of the training: two to five players
#   metais_reais, madeiras   ChoraleBricks: ten chorales, each by four brass and by four woodwinds
#               (one of these with a baritone horn for the tenor, as there was no other)
# and the hard ones, each with its own number:
#   sala        the nine pieces of URMP again, in a room with noise 10 dB below the music (l40_voz.py's in_a_room)
#   coro        Choral Singing Dataset: eight singers of a choir together, 47 s of each of the three pieces; its notes
#               follow the conductor and not the singers, so its number is the one with 200 ms
#   orquestra   BSED: one recording of each of its twenty excerpts of Beethoven's symphonies (1949 to 2005)
#   classicos   RUBATO: a minute of each of its twelve works that are not for the piano alone, the newest of the cleanest
#               recordings (cello alone, violin and piano, quartets, voice and piano, choir and orchestra)
#   banda       RWC: a minute of ten songs (numbers 5, 15 ... 95), voice, guitars, bass, keyboards and drums
# and one more, chosen after the others were measured (YourMT3+ was worse than MT3 in coro and in no other), before anything ran
# on it, to see if a choir alone really is better with MT3:
#   coro2       Dagstuhl ChoirSet: the twenty recordings (two pieces, by the whole choir and by two quartets) with the notes of
#               each voice, which its authors put on the recordings; one microphone pair in the room
# The new ones: chosen, and written here, before the way to join the two programs (servico/join_notes.py) was, and heard by the
# programs only after it was fixed; what counts for it is these:
#   novas_demos the five of MuseScore's demos that were left, by its own sounds, whole
#   novos_trechos   a third draw of the corpus (l23k3_corpus.py --seed=23), 49 pieces in the same plain tone
#   novo_classico   RWC-C: of the 35 for more than one keyboard player, in order, every third from the second (12), a minute each
#   novo_jazz   RWC-J: of the 45 that are not for the piano alone, in order, every fourth from the third (11), a minute each
#   nova_banda  RWC-P: songs 10, 20 ... 100, a minute each
#   novo_coro   ESMUC Choir Dataset: the fourteen takes of whole songs, by its twelve singers; one microphone pair in the room.
#               Each singer's notes were written by hand: the ones of a section, together, are one (sections())
# and one more, chosen after the others were scored and before it was heard, as only novas_demos had a score with more than one
# instrument, and there the two ways were even:
#   mistura     ChoraleBricks again, the ten chorales twice (the second, <name>_2), by four instruments drawn (seeds 41 and 42)
#               among the recordings that metais_reais and madeiras do not have
import csv
import glob
import json
import os
import re
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
DEMOS = ['piano', 'coral', 'cordas', 'metais', 'mix', 'coralcordas']
CHORALES = {'metais_reais': 'metais', 'madeiras': 'madeiras', 'mistura': 'mistura'}
PIECES = {'trechos': 'l23k3/val', 'trechos2': 'l23k4/val2', 'novos_trechos': 'l41/val3'}
RATE = 16000
MINUTE = 60
# General MIDI's programs of the sources' own names (0-based). A flugelhorn is a trumpet and a baritone horn a trombone there.
CHORALE = {'fl': 73, 'ob': 68, 'eh': 69, 'cl': 71, 'bcl': 71, 'as': 65, 'bs': 67, 'tp': 56, 'fh': 56, 'fho': 60, 'tb': 57, 'bar': 57, 'tba': 58}
NAMES = {'violin': 40, 'viola': 41, 'violoncello': 42, 'cello': 42, 'contrabass': 43, 'double bass': 43, 'flute': 73, 'piccolo': 72,
         'oboe': 68, 'clarinet': 71, 'bassoon': 70, 'contrabassoon': 70, 'french horn': 60, 'horn': 60, 'trumpet': 56, 'cornet': 56,
         'trombone': 57, 'alto trombone': 57, 'tenor trombone': 57, 'bass trombone': 57, 'tuba': 58, 'ophicleide': 58, 'timpani': 47,
         'piano': 0, 'organ': 19, 'harpsichord': 6, 'voice': 52, 'english horn': 69, 'harp': 46}
# What the app writes on a staff of its own: the families a player would call the same instrument or its section
FAMILIES = [('piano', range(0, 8)), ('chromatic', range(8, 16)), ('organ', range(16, 24)), ('guitar', range(24, 32)), ('bass', range(32, 40)),
            ('strings', [*range(40, 47), *range(48, 52)]), ('timpani', [47]), ('voice', [52, 53, 54, 85, 91, 100, 101]), ('hit', [55]),
            ('brass', range(56, 64)), ('reed', range(64, 72)), ('pipe', range(72, 80)), ('synth', [*range(80, 85), *range(86, 91), *range(92, 100)])]
# The exact instrument: the classes of Table 3 of MT3's paper (YourMT3+'s MT3_FULL), what the three programs can tell apart
CLASSES = [(0, 1, 3, 6, 7), (2, 4, 5), range(8, 16), range(16, 24), (24, 25), (26, 27, 28), (29, 30, 31), (32, 35), (33, 34, 36, 37, 38, 39),
           (40,), (41,), (42,), (43,), (46,), (47,), (48, 49, 44, 45), (50, 51), (52, 53, 54, 85, 91, 100, 101), (55,), (56, 59), (57,), (58,), (60,),
           (61, 62, 63), (64, 65), (66,), (67,), (68,), (69,), (70,), (71,), range(72, 80)]
FAMILY = {p: name for name, ps in FAMILIES for p in ps}
CLASS = {p: i for i, ps in enumerate(CLASSES) for p in ps}


def midi_notes(path, drums=False):
    """The notes of a MIDI, without the drums (or with them, and whether each is one). When a pitch starts again before it ended, the first end is of the first start
    (pretty_midi ends both there, and lost 2% of the notes of trechos)."""
    import mido

    if not os.path.exists(path):
        return []
    out, now, program, opened = [], 0.0, {}, {}
    midi = mido.MidiFile(path)
    events = []
    for t, track in enumerate(midi.tracks):
        tick = 0
        for n, message in enumerate(track):
            tick += message.time
            events.append((tick, t, n, message))
    last, tempo = 0, 500000
    for tick, t, _, message in sorted(events, key=lambda e: e[:3]):
        now += mido.tick2second(tick - last, midi.ticks_per_beat, tempo)
        last = tick
        if message.type == 'set_tempo':
            tempo = message.tempo
        elif message.type == 'program_change':
            program[t, message.channel] = message.program
        elif message.type in ('note_on', 'note_off') and (drums or message.channel != 9):
            key = (t, message.channel, message.note)
            if message.type == 'note_on' and message.velocity > 0:
                opened.setdefault(key, []).append((now, program.get(key[:2], 0)))
            elif opened.get(key):
                start, played = opened[key].pop(0)
                out.append([start, now, message.note, played, *([message.channel == 9] if drums else [])])
    return sorted(out)


# ---------------------------------------------------------------- the sets

def table(path, sep=';'):
    with open(path, encoding='utf-8-sig') as f:
        return list(csv.DictReader(f, delimiter=sep))


def load(path, start=0.0, seconds=None):
    import librosa

    return librosa.load(path, sr=RATE, mono=True, offset=start, duration=seconds)[0]


def program_of(name):
    name = name.lower().strip()
    if name in NAMES:
        return NAMES[name]
    for key in sorted(NAMES, key=len, reverse=True):
        if key in name:
            return NAMES[key]
    raise SystemExit(f'unknown instrument: {name}')


def cut(notes, start, seconds):
    return sorted([a - start, min(b, start + seconds) - start, int(p), int(g)] for a, b, p, g in notes if start <= a < start + seconds)


def prep(data, sets, cache, *only):
    import librosa
    import soundfile

    from l40_voz import in_a_room

    manifest = []
    if only:  # (the others stay as they are)
        manifest = [i for i in json.load(open(os.path.join(sets, 'manifest.json'))) if i['set'] not in only]

    def add(kind, name, audio, notes):
        if only and kind not in only:
            return
        folder = os.path.join(sets, kind)
        os.makedirs(folder, exist_ok=True)
        base = os.path.join(folder, name)
        soundfile.write(base + '.wav', audio, RATE)
        json.dump(notes, open(base + '.json', 'w'))
        manifest.append({'set': kind, 'name': name, 'audio': os.path.relpath(base + '.wav', cache).replace('\\', '/'),
                         'ref': os.path.relpath(base + '.json', cache).replace('\\', '/'), 'seconds': round(len(audio) / RATE, 1)})

    def louder(audio):
        return 0.9 * audio / max(1e-9, float(np.abs(audio).max()))

    def there(kind, name, wav, mid):
        if only and kind not in only:
            return
        manifest.append({'set': kind, 'name': name, 'seconds': round(librosa.get_duration(path=wav), 1),
                         **{k: os.path.relpath(p, cache).replace('\\', '/') for k, p in (('audio', wav), ('ref', mid))}})

    for name in DEMOS:
        there('demos', name, *demo_files(cache, name))
    for kind, folder in PIECES.items():
        folder = os.path.join(cache, 'conversao', folder)
        for piece in json.load(open(os.path.join(folder, 'pieces.json'))):
            there(kind, piece['name'], *(os.path.join(folder, piece['name'], f) for f in ('audio.wav', 'est.mid')))
    for n, (name, audio, notes) in enumerate(urmp(data)):
        add('conjuntos', name, audio, notes)
        add('sala', name, in_a_room(audio, RATE, 100 + n), notes)
    folder = os.path.join(data, 'chor', '01_AudioAndAnnotations')
    for song, plan in json.load(open(os.path.join(data, 'chor-plan.json'))).items():
        for kind, target, name in (('metais', 'metais_reais', song), ('madeiras', 'madeiras', song), ('mistura', 'mistura', song), ('mistura2', 'mistura', song + '_2')):
            if only and target not in only:
                continue
            parts, notes = [], []
            for track in plan[kind]:
                parts.append(load(os.path.join(folder, song, 'tracks', track + '.wav')))
                notes += [[float(r['start_sec']), float(r['end_sec']), int(r['pitch']), CHORALE[track[3:]]]
                          for r in table(os.path.join(folder, song, 'annotations', track + '_notes.csv'))]
            mix = np.zeros(max(map(len, parts)))
            for p in parts:
                mix[:len(p)] += p
            add(target, name, louder(mix), sorted(notes))
    for wav in sorted(glob.glob(os.path.join(data, 'bsed', '**', '*.wav'), recursive=True)):
        name = os.path.basename(wav)[:-4]
        rows = table(glob.glob(os.path.join(data, 'bsed', '**', 'Note-Level-Alignment', name + '.csv'), recursive=True)[0])
        add('orquestra', name, load(wav), sorted([float(r['start_sec']), float(r['end_sec']), int(float(r['pitch'])), program_of(r['instrument'])] for r in rows))
    for wav in sorted(glob.glob(os.path.join(data, 'rubato', '**', '*.wav'), recursive=True)):
        name = os.path.basename(wav)[:-4]
        notes = rubato_notes(glob.glob(os.path.join(data, 'rubato', '**', 'ann_audio_noteEvents', name + '.csv'), recursive=True)[0])
        start = max(0.0, notes[0][0] - 0.5)
        add('classicos', name, load(wav, start, MINUTE), cut(notes, start, MINUTE))
    for wav in sorted(glob.glob(os.path.join(data, 'rwc', '**', '*.wav'), recursive=True)):
        name = os.path.basename(wav)[:-4]
        add('banda', name, load(wav, 20, MINUTE), cut(rwc_notes(data, glob.glob(os.path.join(data, 'rwc', '**', name + '.mid'), recursive=True)[0]), 20, MINUTE))
    for wav in sorted(glob.glob(os.path.join(data, 'rwc2', 'RWC-?', '*.wav'))):
        name = os.path.basename(wav)[:-4]
        kind = {'C': 'novo_classico', 'J': 'novo_jazz', 'P': 'nova_banda'}[name[4]]
        add(kind, name, load(wav, 20, MINUTE), cut(rwc_notes(data, os.path.join(data, 'rwc2', 'midi', name + '.mid')), 20, MINUTE))
    for wav in sorted(glob.glob(os.path.join(data, 'demos2', '*.wav'))):
        name = os.path.basename(wav)[:-4]
        add('novas_demos', name, load(wav), midi_notes(wav[:-4] + '.mid'))
    for wav in sorted(glob.glob(os.path.join(data, 'esmuc', '*_ORTF.wav'))):
        name = os.path.basename(wav)[:-len('_ORTF.wav')]
        add('novo_coro', name, louder(load(wav)), sections(os.path.join(data, 'esmuc', name)))
    choir(data, lambda name, audio, notes: add('coro', name, louder(audio), notes))
    for wav in sorted(glob.glob(os.path.join(data, 'dcs', '**', '*_Stereo_STM.wav'), recursive=True)):
        name = os.path.basename(wav)[:-4]
        notes = []
        for path in glob.glob(os.path.join(data, 'dcs', '**', 'annotations_csv_scorerepresentation', name + '_?.csv'), recursive=True):
            notes += [[float(a), float(b), int(float(p)), 52] for a, b, p in csv.reader(open(path))]
        add('coro2', name[:-len('_Stereo_STM')], load(wav), sorted(notes))
    json.dump(manifest, open(os.path.join(sets, 'manifest.json'), 'w'), indent=0)
    for kind in dict.fromkeys(i['set'] for i in manifest):
        items = [i for i in manifest if i['set'] == kind]
        print(kind, len(items), 'recordings', round(sum(i['seconds'] for i in items)), 's', sum(len(reference(cache, i)) for i in items), 'notes')


def demo_files(cache, name):
    folder = {'mix': os.path.join('mt3', 'data'), 'coralcordas': os.path.join('l23k', 'data')}.get(name)
    if folder:
        return tuple(os.path.join(cache, 'conversao', folder, name + end) for end in ('.wav', '_ref.mid'))
    return tuple(os.path.join(cache, 'conversao', 'ref', name + end) for end in ('.wav', '.mid'))


URMP_TEST = [1, 2, 12, 13, 24, 25, 31, 38, 39]  # (MT3's paper; YourMT3's preprocess_urmp.py has the same)
URMP = {'vn': 40, 'va': 41, 'vc': 42, 'db': 43, 'fl': 73, 'ob': 68, 'cl': 71, 'sax': 65, 'bn': 70, 'tpt': 56, 'hn': 60, 'tbn': 57, 'tba': 58}


def urmp(data):
    """The mix of the players and each one's notes, made by hand (Notes_<n>_<instrument>_<piece>.txt: start, Hz, length)."""
    for mix in sorted(glob.glob(os.path.join(data, 'urmp', '**', 'AuMix*.wav'), recursive=True)):
        folder = os.path.dirname(mix)
        name = os.path.basename(folder)
        if int(name.split('_')[0]) not in URMP_TEST:
            continue
        notes = []
        for path in sorted(glob.glob(os.path.join(folder, 'Notes_*.txt'))):
            program = URMP[os.path.basename(path).split('_')[2]]
            for start, hz, length in np.loadtxt(path):
                notes.append([start, start + length, int(round(69 + 12 * np.log2(hz / 440))), program])
        yield name, load(mix), sorted(notes)


def rubato_notes(path):
    """Its sections of a choir (SA and TB, two together) and its singers are all the voice; its cymbals are left out."""
    out = []
    for r in table(path):
        if r['instrument'] != 'Cymbals':
            sung = r['instrument'] in ('Soprano', 'Alto', 'Tenor', 'Bass', 'SA', 'TB')
            out.append([float(r['start']), float(r['end']), int(float(r['pitch'])), 52 if sung else program_of(r['instrument'])])
    return sorted(out)


def rwc_notes(data, path):
    """RWC's MIDI: the melody of its songs (written for a flute or a harmonica, and mostly an octave higher than it is sung:
    vocals.csv, the annotations' metadata_mapping_vocals.csv, says which and how much) is the singer; its drums are in other
    channels too, by their name; and the synthesizers which it gives to General MIDI's effects are synthesizers."""
    import pretty_midi

    song = os.path.basename(path)[:-4]
    sung = {r['MIDITrackName'].strip().lower(): int(r['SemitoneOffset']) for r in table(os.path.join(data, 'rwc2', 'vocals.csv')) if r['RWCID'] == song}
    out = []
    for i in pretty_midi.PrettyMIDI(path).instruments:
        name = i.name.strip().lower()
        if i.is_drum or re.search(r'dr[ua]m|kick', name) or i.program >= 120:
            continue
        program = 52 if name in sung else 88 if 96 <= i.program < 104 else i.program
        out += [[n.start, n.end, n.pitch - sung.get(name, 0), program] for n in i.notes]
    return sorted(out)


def sections(take):
    """ESMUC: the notes of the singers of a section (start, Hz, length: <take>_S1.lab ...), those on the same pitch which
    begin within a quarter of a second as one, at the middle one's times."""
    out = []
    for section in 'SATB':
        notes = []
        for path in glob.glob(f'{take}_{section}?.lab'):
            for start, hz, length in np.atleast_2d(np.loadtxt(path)):
                notes.append((int(round(69 + 12 * np.log2(hz / 440))), start, start + length))
        group = []
        for n in [*sorted(notes), (999, 0, 0)]:
            if group and (n[0] != group[0][0] or n[1] - group[0][1] > 0.25):
                out.append([float(np.median([g[1] for g in group])), float(np.median([g[2] for g in group])), group[0][0], 52])
                group = []
            group.append(n)
    return sorted(out)


def choir(data, add):
    """The start (47 s, what was downloaded of each file) of the first two singers of each section, all together, with the
    sections' MIDI."""
    for piece in ('rossinyol', 'locus', 'nino'):
        singers = [load(wav) for wav in glob.glob(os.path.join(data, 'csd', '**', piece + '_*.wav'), recursive=True)]
        length = min(map(len, singers))
        mix, notes = sum(audio[:length] for audio in singers), []
        for midi in glob.glob(os.path.join(data, 'csd', '**', piece + '*midi.mid'), recursive=True):
            notes += [[a, b, p, 52] for a, b, p, _ in midi_notes(midi)]
        add(piece, mix, cut(notes, 0, length / RATE - 0.5))


# ---------------------------------------------------------------- the measure

def reference(cache, item):
    path = os.path.join(cache, item['ref'])
    return json.load(open(path)) if path.endswith('.json') else midi_notes(path)


def right(ref, est, tolerance):
    import mir_eval

    if not ref or not est:
        return 0
    hz = lambda ns: 440 * 2 ** ((np.array([n[2] for n in ns], dtype=float) - 69) / 12)  # noqa: E731
    span = lambda ns: np.array([[n[0], max(n[1], n[0] + 0.001)] for n in ns])  # noqa: E731
    return len(mir_eval.transcription.match_notes(span(ref), hz(ref), span(est), hz(est), onset_tolerance=tolerance, offset_ratio=None))


def f1(hits, n_ref, n_est):
    return 200 * hits / (n_ref + n_est) if n_ref + n_est else 0.0


def unisons_once(notes):
    """Two instruments on the same pitch at the same time (within 50 ms) are one sound: once."""
    out, last = [], {}
    for n in sorted(notes):
        if n[2] in last and n[0] - last[n[2]] < 0.05:
            continue
        last[n[2]] = n[0]
        out.append(n)
    return out


def split(notes, of):
    out = {}
    for n in notes:
        out.setdefault(of.get(n[3], n[3]), []).append(n)
    return out


def grouped(ref, est, of, tolerance):
    a, b = split(ref, of), split(est, of)
    return sum(right(a[k], b[k], tolerance) for k in a if k in b)


def measure(ref, est):
    ref, est = ([n for n in ns if n[1] - n[0] >= 0.02] for ns in (ref, est))
    row = {'ref': len(ref), 'est': len(est)}
    for ms in (50, 100, 200):
        row[f'right{ms}'] = right(ref, est, ms / 1000)
        row[f'F{ms}'] = f1(row[f'right{ms}'], len(ref), len(est))
        for key, of in (('family', FAMILY), ('exact', CLASS)):
            row[f'{key}{ms}'] = f1(grouped(ref, est, of, ms / 1000), len(ref), len(est))
    once = unisons_once(ref), unisons_once(est)
    row['once50'] = f1(right(*once, 0.05), *map(len, once))
    row['over'], row['missing'] = len(est) - row['right50'], len(ref) - row['right50']
    row['programs'], row['ref_programs'] = sorted({int(n[3]) for n in est}), sorted({int(n[3]) for n in ref})
    return row


def score(manifest, cache, target, systems, sets=()):
    items = [i for i in json.load(open(manifest)) if not sets or i['set'] in sets]
    rows = []
    for item in items:
        ref = reference(cache, item)
        for system, folder in systems.items():
            if not os.path.isdir(os.path.join(folder, item['set'])):  # (not run on this set)
                continue
            rows.append({'set': item['set'], 'name': item['name'], 'system': system,
                         **measure(ref, midi_notes(os.path.join(folder, item['set'], item['name'] + '.mid')))})
    json.dump(rows, open(target, 'w'), indent=0)
    keys = ['F50', 'family50', 'exact50', 'F100', 'family100', 'F200', 'family200', 'once50']
    print(f'{"set":14}{"system":14}{"n":>3} ' + ''.join(f'{k:>10}' for k in keys) + '   right /  over / missing (50 ms)')
    for kind in dict.fromkeys(i['set'] for i in items):
        for system in systems:
            rs = [r for r in rows if r['set'] == kind and r['system'] == system]
            if not rs:
                continue
            print(f'{kind:14}{system:14}{len(rs):3} ' + ''.join(f'{np.mean([r[k] for r in rs]):10.1f}' for k in keys)
                  + '   %5d / %5d / %5d' % tuple(sum(r[k] for r in rs) for k in ('right50', 'over', 'missing')))
        first, *others = systems
        for other in others:
            at = lambda s, k: [r[k] for r in rows if r['set'] == kind and r['system'] == s]  # noqa: E731
            if not at(other, 'F50'):
                continue
            print(f'{"":13}{other} against {first}: ' + ', '.join(
                f'{k} better in {sum(b > a + 0.05 for a, b in zip(at(first, k), at(other, k)))} and worse in {sum(b < a - 0.05 for a, b in zip(at(first, k), at(other, k)))}'
                for k in ('F50', 'family50')))


# ---------------------------------------------------------------- the score

def staves(path):
    """The notes of each instrument of a MusicXML, as they sound: (measure, MIDI pitch) of each, tied notes once."""
    import collections
    import xml.etree.ElementTree as ET

    step = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
    out = []
    for part in ET.parse(path).getroot().findall('part'):
        notes, moved = collections.Counter(), 0
        for i, bar in enumerate(part.findall('measure')):
            for element in bar:
                if element.tag == 'attributes' and element.find('transpose') is not None:
                    by = element.find('transpose')
                    moved = int(by.findtext('chromatic') or 0) + 12 * int(by.findtext('octave-change') or 0)
                pitch = element.find('pitch')
                if element.tag != 'note' or pitch is None or element.find('grace') is not None or any(t.get('type') == 'stop' for t in element.findall('tie')):
                    continue
                notes[i, 12 * (int(pitch.findtext('octave')) + 1) + step[pitch.findtext('step')] + int(float(pitch.findtext('alter') or 0)) + moved] += 1
        out.append(notes)
    return out


def score_of(data, cache, item):
    """The score of a recording, where there is one."""
    if item['set'] == 'demos':
        path = os.path.join(cache, 'conversao', 'ref', item['name'] + '.musicxml')
    elif item['set'] == 'novas_demos':
        path = os.path.join(data, 'demos2', item['name'] + '.musicxml')
    elif item['set'] in PIECES:
        path = os.path.join(cache, os.path.dirname(item['ref']), 'ref.musicxml')
    else:
        song = item['name'].removesuffix('_2')
        path = os.path.join(data, 'chor', '01_AudioAndAnnotations', song, song + '.musicxml')
    return path if os.path.exists(path) and item['set'] in ('demos', 'novas_demos', *CHORALES, *PIECES) else None


def as_played(data, item, parts):
    """The parts of a chorale's score in the octave they were played in (the tuba plays the bass an octave lower)."""
    import collections

    song = item['name'].removesuffix('_2')
    kind = CHORALES[item['set']] + item['name'][len(song):].replace('_', '')
    plan = json.load(open(os.path.join(data, 'chor-plan.json')))[song][kind]
    out = []
    for track, part in zip(plan, parts):
        played = [int(r['pitch']) for r in table(os.path.join(data, 'chor', '01_AudioAndAnnotations', song, 'annotations', track + '_notes.csv'))]
        octave = 12 * round((np.mean(played) - sum(p * n for (_, p), n in part.items()) / sum(part.values())) / 12)
        out.append(collections.Counter({(bar, p + octave): n for (bar, p), n in part.items()}))
    return out


def sheets(manifest, cache, out, systems, sets=()):
    import collections
    import subprocess

    import librosa
    from scipy.optimize import linear_sum_assignment

    import mt3_run

    data = os.path.join(os.path.dirname(os.path.abspath(manifest)), '..', 'data')
    items = [i for i in json.load(open(manifest)) if (not sets or i['set'] in sets) and score_of(data, cache, i)]
    jobs, args = [], []
    for item in items:
        beats_file = os.path.join(out, 'beats', item['set'], item['name'] + '.npy')
        if not os.path.exists(beats_file):
            os.makedirs(os.path.dirname(beats_file), exist_ok=True)
            np.save(beats_file, mt3_run.find_beats(librosa.load(os.path.join(cache, item['audio']), sr=RATE)[0]))
        for system, folder in systems.items():
            base, heard = os.path.join(out, system, item['set'], item['name']), os.path.join(folder, item['set'], item['name'] + '.mid')
            if not os.path.exists(heard):  # (no note at all: no score)
                jobs.append((item, system, None))
                continue
            os.makedirs(os.path.dirname(base), exist_ok=True)
            mt3_run.on_beats(heard, base + '.mid', np.load(beats_file))
            args += [base + '.mid', base + '.musicxml']
            jobs.append((item, system, base + '.musicxml'))
    for path in args[1::2]:
        if os.path.exists(path):
            os.remove(path)
    for i in range(0, len(args), 80):  # (Windows takes only so long a command; and there Node sometimes breaks as it ends, all written)
        subprocess.run(['node', os.path.join(HERE, 'l23k-midi2xml.mjs'), *args[i:i + 80]], stdout=subprocess.DEVNULL)
    lost = [path for path in args[1::2] if not os.path.exists(path)]
    if lost:
        raise SystemExit(f'no score: {lost}')
    rows = []
    for item, system, path in jobs:
        ref, est = staves(score_of(data, cache, item)), staves(path) if path else [collections.Counter()]
        if item['set'] in CHORALES:
            ref = as_played(data, item, ref)
        n_ref, n_est = (sum(sum(p.values()) for p in ps) for ps in (ref, est))
        whole = lambda ps: sum(ps, collections.Counter())  # noqa: E731
        pitches = lambda ps: sum((collections.Counter({pitch: n}) for (_, pitch), n in whole(ps).items()), collections.Counter())  # noqa: E731
        shared = np.array([[sum((a & b).values()) for b in est] for a in ref]).reshape(len(ref), len(est))
        rows.append({'set': item['set'], 'name': item['name'], 'system': system, 'staves': len(est) if path else 0, 'ref_staves': len(ref), 'ref': n_ref, 'est': n_est,
                     'measure': f1(sum((whole(ref) & whole(est)).values()), n_ref, n_est),
                     'piece': f1(sum((pitches(ref) & pitches(est)).values()), n_ref, n_est),
                     'staff': f1(int(shared[linear_sum_assignment(-shared)].sum()), n_ref, n_est)})
    json.dump(rows, open(os.path.join(out, 'sheets.json'), 'w'), indent=0)
    print(f'{"set":13}{"system":14}{"n":>3}   measure  measure+staff   piece   staves (the score has)')
    for kind in dict.fromkeys(i['set'] for i in items):
        for system in systems:
            rs = [r for r in rows if r['set'] == kind and r['system'] == system]
            print(f'{kind:13}{system:14}{len(rs):3} ' + '%9.1f %14.1f %7.1f %8.1f (%.1f)' % tuple(np.mean([r[k] for r in rs]) for k in ('measure', 'staff', 'piece', 'staves', 'ref_staves')))


def join(manifest, mt3, ymt3, out, sets):
    import collections

    from note_seq.protobuf import music_pb2

    import join_notes
    import mt3_run

    who = collections.defaultdict(list)
    for item in json.load(open(manifest)):
        if sets and item['set'] not in sets:
            continue
        name = os.path.join(item['set'], item['name'] + '.mid')
        notes, by = join_notes.join(*(midi_notes(os.path.join(folder, name), drums=True) for folder in (mt3, ymt3)))
        who[item['set'], by].append(item['name'])
        ns = music_pb2.NoteSequence(ticks_per_quarter=220)
        ns.tempos.add(qpm=120)
        for start, end, pitch, program, is_drum in notes:
            ns.notes.add(program=program, is_drum=is_drum, pitch=pitch, start_time=start, end_time=end, velocity=100)
            ns.total_time = max(ns.total_time, end)
        os.makedirs(os.path.dirname(os.path.join(out, name)), exist_ok=True)
        if notes:
            mt3_run.write_midi(ns, os.path.join(out, name))
    for (kind, by), names in who.items():
        print(f'{kind:14}{by:6}{len(names):3}', '' if len(names) > 12 else ' '.join(names))


def demos(manifest, cache, folder):
    """L23h's own numbers (mt3_compare.py): the F1 with 50 ms, and with the family as General MIDI's program // 8."""
    old = {p: p // 8 for p in range(128)}
    for item in json.load(open(manifest)):
        if item['set'] == 'demos':
            ref, est = midi_notes(demo_files(cache, item['name'])[1]), midi_notes(os.path.join(folder, 'demos', item['name'] + '.mid'))
            ref, est = ([n for n in ns if n[1] - n[0] >= 0.02] for ns in (ref, est))
            print(item['name'], len(ref), len(est), 'F1 %.1f family %.1f' % (f1(right(ref, est, 0.05), len(ref), len(est)),
                                                                          f1(grouped(ref, est, old, 0.05), len(ref), len(est))))


if __name__ == '__main__':
    sys.path[:0] = [os.path.join(HERE, 'servico'), HERE]
    command, args = sys.argv[1], sys.argv[2:]
    if command == 'prep':
        prep(*args)
    elif command == 'score':
        score(args[0], args[1], args[2], dict(a.split('=', 1) for a in args[3:] if '=' in a), [a for a in args[3:] if '=' not in a])
    elif command == 'sheets':
        sheets(args[0], args[1], args[2], dict(a.split('=', 1) for a in args[3:] if '=' in a), [a for a in args[3:] if '=' not in a])
    elif command == 'join':
        join(*args[:4], args[4:])
    elif command == 'demos':
        demos(*args)
    else:
        raise SystemExit(__doc__)
