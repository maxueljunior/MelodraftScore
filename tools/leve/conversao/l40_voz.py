# Item L40: programs that write down a solo voice, on the same recordings and with the same measure as Basic Pitch had
# in L23k and L23k2 (l23k_voz.py: same pitch within 50 cents, start within 50 ms and, apart, 100 ms; the end is not
# looked at). Besides the F1, for each track: how many notes are right, how many are left over (written, not sung) and
# how many are missing (sung, not written).
#   python -I tools/leve/conversao/l40_voz.py prep <vocadito> <folder with avs/ vs/ csd/> <sets>
#       <sets>/<set>/audio/<track>.wav and <sets>/<set>/ref/<track>.json (one list of [start, end, Hz] per annotator)
#   python -I tools/leve/conversao/l40_voz.py score <sets> <out.json> <system>=<folder> ...   (<folder>/<set>/<track>.mid)
#       [--only=<folder>]: only the tracks that folder has
#   python -I tools/leve/conversao/l40_voz.py sheets <sets> <folder with avs/> <out> <system>=<folder> ...
#       the rest of the service's way: the notes on the beats of the audio (mt3_run.find_beats, on_beats), in
#       <out>/<system>/<set>/<track>.mid; the same back at the seconds of the recording, in <out>/sec/<system>/...
#       (for score); and in <out>/ref the score itself, where VocalSet's annotations give it; then
#   node tools/leve/conversao/l23k-midi2xml.mjs <in.mid> <in.musicxml> ...   (the app's importer; <out>/list.txt has the names)
#   python -I tools/leve/conversao/l40_voz.py truth <sets> <folder>   (the right notes, as one more <system>=<folder> for sheets)
#   python -I tools/leve/conversao/l40_voz.py paper <out>
#       evalxml.py of each score against the real one: pitch in its measure, pitch and length in it, pitch anywhere.
# It runs with the service's Python (/opt/mt3/bin/python of its image), which has mir_eval, librosa and pretty_midi. The
# recordings, from Zenodo: vocadito 5578807; avs/, Annotated-VocalSet 7061507; vs/, VocalSet 1193957; csd/, the Choral
# Singing Dataset 1286570 (each unzipped there; only the files the sets use are needed).
# The sets, chosen before any of the new programs was run (docs/LEVE-REGISTRO.md, L40):
#   vocadito   the set there was: 40 solo voices, many recorded with a phone or a computer, two annotators (CC BY 4.0)
#   simples    "Row, Row, Row Your Boat" and "Dona nobis pacem", sung straight by VocalSet's singers (CC BY 4.0)
# and the hard ones, each with its own number:
#   vibrato    "Caro mio ben" with vibrato: an aria in free time, basses to sopranos (VocalSet)
#   melisma    scales and arpeggios, fast and loud, all on one vowel: no consonant says where a note begins (VocalSet)
#   ruido      vocadito again, in a room (reverberation) with noise 10 dB below the voice: made here, fixed seeds
#   coro       one singer of a choir, the others of the section around, a minute each (Choral Singing Dataset, CC BY 4.0);
#              its notes follow the conductor and not each singer, so its number is the one with 200 ms
# VocalSet's notes are those of Annotated-VocalSet (CC BY 4.0; corrected by hand and reviewed by an expert), its fourth
# way of placing a note's start (halfway through the slide between two notes); the pitch is the one sung, as vocadito's.
# The singer m9 is left out: the times of his notes run at about half the speed of the recordings (twice as long).
import csv
import glob
import json
import os
import re
import sys

import numpy as np


def vocadito_notes(path):
    out = []
    with open(path) as f:
        for row in csv.reader(f):
            if len(row) >= 3 and row[0].strip():
                start, hz, dur = float(row[0]), float(row[1]), float(row[2])
                if hz > 0 and dur > 0:
                    out.append([start, start + dur, hz])
    return out


def vocalset_notes(path):
    """[start, end, Hz sung, MIDI number in the score, name of the length] of each note of an Annotated-VocalSet file."""
    out = []
    lines = open(path, encoding='utf-8-sig').read().splitlines()
    head = next(i for i, line in enumerate(lines) if line.startswith('Sequence,'))
    for row in csv.reader(lines[head + 1:]):
        if len(row) > 15 and row[4] == 'Sound' and row[11]:
            out.append([float(row[1]), float(row[2]), 440 * 2 ** ((float(row[11]) - 69) / 12), int(row[14] or 0), row[16]])
    return out


def in_a_room(audio, rate, seed):
    """The voice in a room of about 0.8 s of reverberation, with pink noise 10 dB below it."""
    from scipy.signal import fftconvolve

    rng = np.random.default_rng(seed)
    n = int(0.8 * rate)
    tail = rng.standard_normal(n) * 10 ** (-3 * np.arange(n) / n) * 0.02 * np.sqrt(44100 / rate)
    tail[:int(0.008 * rate)] = 0
    tail[0] = 1
    wet = fftconvolve(audio, tail)[:len(audio)]
    freqs = np.fft.rfftfreq(len(audio), 1 / rate)
    pink = np.fft.irfft(np.fft.rfft(rng.standard_normal(len(audio))) / np.sqrt(np.maximum(freqs, 20)), len(audio))
    loud = np.sqrt(np.mean(wet[np.abs(wet) > 0.1 * np.abs(wet).max()] ** 2))
    out = wet + pink * loud / np.sqrt(np.mean(pink ** 2)) * 10 ** (-10 / 20)
    return 0.9 * out / np.abs(out).max()


def choir(data, add):
    """The first minute of the first singer of each section, in the three pieces, with the section's MIDI."""
    import librosa
    import pretty_midi

    for wav in sorted(glob.glob(os.path.join(data, 'csd', '**', '*.wav'), recursive=True)):
        found = re.match(r'(rossinyol|locus|nino)_(Bajos|ContraAlt|Soprano|[Tt]enor)_?1', os.path.basename(wav))
        if not found:
            continue
        piece, section = found[1], {'Bajos': 'bajo', 'ContraAlt': 'alto', 'Soprano': 'soprano'}.get(found[2], 'tenor')
        midi = glob.glob(os.path.join(data, 'csd', '**', f'{piece}?{section}?midi.mid'), recursive=True)[0]
        notes = sorted((n.start, n.end, pretty_midi.note_number_to_hz(n.pitch)) for i in pretty_midi.PrettyMIDI(midi).instruments for n in i.notes)
        audio, rate = librosa.load(wav, sr=None, duration=60)
        add('coro', f'{piece}_{section}', audio, rate, [[list(map(float, n)) for n in notes if n[0] < 59]])


def prep(vocadito, data, sets):
    import librosa
    import soundfile

    def add(kind, name, audio, rate, refs):
        for sub in ('audio', 'ref'):
            os.makedirs(os.path.join(sets, kind, sub), exist_ok=True)
        soundfile.write(os.path.join(sets, kind, 'audio', f'{name}.wav'), audio, rate)
        json.dump(refs, open(os.path.join(sets, kind, 'ref', f'{name}.json'), 'w'))

    for t in range(1, 41):
        audio, rate = librosa.load(os.path.join(vocadito, 'Audio', f'vocadito_{t}.wav'), sr=None)
        refs = [vocadito_notes(os.path.join(vocadito, 'Annotations', 'Notes', f'vocadito_{t}_notes{a}.csv')) for a in ('A1', 'A2')]
        add('vocadito', f'vocadito_{t}', audio, rate, refs)
        add('ruido', f'vocadito_{t}', in_a_room(audio, rate, t), rate, refs)
    notes = {os.path.basename(p)[:-4]: p for p in glob.glob(os.path.join(data, 'avs', '**', 'extended 4', 'with file header', '**', '*.csv'), recursive=True)}
    for path in sorted(glob.glob(os.path.join(data, 'vs', '**', '*.wav'), recursive=True)):
        name = os.path.basename(path)[:-4]
        kind = ('simples' if re.search(r'_(row|dona)_straight', name) else 'vibrato' if re.search(r'_caro_vibrato', name)
                else 'melisma' if '_fast_forte_a' in name else None)
        if kind and name in notes and not name.startswith('m9_') and os.path.getsize(path):
            audio, rate = librosa.load(path, sr=None)
            add(kind, name, audio, rate, [vocalset_notes(notes[name])])
    choir(data, add)
    for kind in sorted(os.listdir(sets)):
        print(kind, len(os.listdir(os.path.join(sets, kind, 'audio'))), 'tracks')


def read_midi(path):
    import pretty_midi

    out = []
    if os.path.exists(path):
        for inst in pretty_midi.PrettyMIDI(path).instruments:
            if not inst.is_drum:
                out += [[n.start, n.end, pretty_midi.note_number_to_hz(n.pitch)] for n in inst.notes if n.end - n.start >= 0.02]
    return out


LENGTHS = {'Sixteenth': 0.25, 'Eighth': 0.5, 'Quarter': 1, 'Half': 2, 'Whole': 4}


def write_score(path, target):
    """The printed score of an Annotated-VocalSet file, as a MIDI in time at 100 beats a minute (grace notes left out)."""
    import pretty_midi

    name = os.path.basename(path)
    beats = 2 if '_row_' in name else 3 if '_dona_' in name else 4
    midi = pretty_midi.PrettyMIDI(initial_tempo=100)
    midi.time_signature_changes.append(pretty_midi.TimeSignature(beats, 4, 0))
    voice, at = pretty_midi.Instrument(program=52), 0.0
    lines = open(path, encoding='utf-8-sig').read().splitlines()
    head = next(i for i, line in enumerate(lines) if line.startswith('Sequence,'))
    for row in csv.reader(lines[head + 1:]):
        found = len(row) > 16 and re.fullmatch(r'(Dotted_)?([A-Z][a-z]+)_note(_triplet)?', row[16].strip())
        if not found or found[2] not in LENGTHS:
            continue
        length = LENGTHS[found[2]] * (1.5 if found[1] else 1) * (2 / 3 if found[3] else 1)
        if row[4] == 'Sound':
            voice.notes.append(pretty_midi.Note(90, int(row[14]), at * 0.6, (at + length) * 0.6 - 0.001))
        at += length
    midi.instruments.append(voice)
    midi.write(target)


def back_to_seconds(source, on_beats, beats, target, ppq=480):
    """The notes of on_beats' MIDI at the seconds of the recording, by the same beats: where the score puts each note.
    The beats are on_beats' own: every other one when it took the eighths (beat_level), moved onto the notes when the
    beat has three eighths (subdivision)."""
    import mido
    import mt3_run
    import pretty_midi

    events, tempo = [], 500000
    src = mido.MidiFile(source)
    for ti, track in enumerate(src.tracks):
        t = 0.0
        for msg in track:
            t += mido.tick2second(msg.time, src.ticks_per_beat, tempo) if msg.time else 0.0
            if msg.is_meta and msg.type == 'set_tempo':
                tempo = msg.tempo
            elif not (msg.is_meta and msg.type in ('end_of_track', 'time_signature')):
                events.append((t, ti, msg))
    midi = pretty_midi.PrettyMIDI(on_beats)
    beats, _ = mt3_run.beat_level(events, np.asarray(beats, dtype=float), mt3_run.BEAT_GRID)
    unit = ppq
    if any(c.denominator == 8 for c in midi.time_signature_changes):
        unit = ppq * 3 // 2
        beats = beats + mt3_run.subdivision(mt3_run.note_spans(events), beats)[2] * float(np.median(np.diff(beats)))
    d0 = beats[1] - beats[0]
    start = min([beats[0]] + [t for t, _, _ in events])
    before = int(np.ceil((beats[0] - start) / d0 - 1e-9)) if start < beats[0] else 0
    grid = np.concatenate([beats[0] - d0 * np.arange(before, 0, -1), beats])

    def seconds(t):
        q = midi.time_to_tick(t) / unit
        i = min(int(q), len(grid) - 2)
        return float(grid[i] + (q - i) * (grid[i + 1] - grid[i]))

    for inst in midi.instruments:
        for n in inst.notes:
            n.start, n.end = max(0.0, seconds(n.start)), max(0.02, seconds(n.end))
    os.makedirs(os.path.dirname(target), exist_ok=True)
    midi.write(target)


def sheets(sets, data, out, systems):
    import librosa

    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'servico'))
    import mt3_run

    names = []
    for kind in sorted(os.listdir(sets)):
        for wav in sorted(glob.glob(os.path.join(sets, kind, 'audio', '*.wav'))):
            name = os.path.basename(wav)[:-4]
            score = glob.glob(os.path.join(data, 'avs', '**', 'extended 4', 'with file header', '**', f'{name}.csv'), recursive=True)
            if kind in ('simples', 'vibrato') and score:
                os.makedirs(os.path.join(out, 'ref', kind), exist_ok=True)
                write_score(score[0], os.path.join(out, 'ref', kind, f'{name}.mid'))
                names.append(f'ref/{kind}/{name}')
            beats = mt3_run.find_beats(librosa.load(wav, sr=16000)[0])
            for system, folder in systems.items():
                source = os.path.join(folder, kind, f'{name}.mid')
                if read_midi(source):
                    os.makedirs(os.path.join(out, system, kind), exist_ok=True)
                    target = os.path.join(out, system, kind, f'{name}.mid')
                    mt3_run.on_beats(source, target, beats)
                    if len(beats) > 1:
                        back_to_seconds(source, target, beats, os.path.join(out, 'sec', system, kind, f'{name}.mid'))
                    names.append(f'{system}/{kind}/{name}')
        print(kind, len(names), flush=True)
    open(os.path.join(out, 'list.txt'), 'w').write('\n'.join(names))


def truth(sets, folder):
    """The notes of VocalSet's annotations as if a program had heard them all, for sheets: what the rest of the way
    (the beats, the importer) loses by itself."""
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'servico'))
    import basicpitch_run

    for kind in ('simples', 'vibrato'):
        os.makedirs(os.path.join(folder, kind), exist_ok=True)
        for path in glob.glob(os.path.join(sets, kind, 'ref', '*.json')):
            notes = [(start, end, pitch, 0.6) for start, end, _, pitch, _ in json.load(open(path))[0]]
            basicpitch_run.write_midi(notes, os.path.join(folder, kind, os.path.basename(path)[:-5] + '.mid'))


def paper(out):
    import subprocess

    keys = ('pitch_F1_by_measure', 'pitch+dur_F1_by_measure', 'pitch_F1_whole')
    result = {}
    for system in sorted(s for s in os.listdir(out) if os.path.isdir(os.path.join(out, s)) and s not in ('ref', 'sec')):
        for kind in ('simples', 'vibrato'):
            refs = sorted(glob.glob(os.path.join(out, 'ref', kind, '*.musicxml')))
            rows = {}
            for ref in refs:
                est = os.path.join(out, system, kind, os.path.basename(ref))
                name = os.path.basename(ref)[:-9]
                rows[name] = dict.fromkeys(keys, 0.0)  # (no score: nothing right)
                if os.path.exists(est):
                    run = subprocess.run([sys.executable, '-I', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'evalxml.py'), ref, est],
                                         capture_output=True, text=True, check=True)
                    rows[name] = json.loads(run.stdout)
            if rows:
                result.setdefault(kind, {})[system] = rows
                print(f'{kind:9} {system:14} {len(rows):3} scores ', '  '.join(f'{k} {100 * np.mean([r[k] for r in rows.values()]):5.1f}' for k in keys))
    json.dump(result, open(os.path.join(out, 'paper.json'), 'w'), indent=1)


def match(ref, est, tolerance):
    import mir_eval

    if not ref or not est:
        return 0
    r, e = np.array([n[:3] for n in ref], float), np.array([n[:3] for n in est], float)
    return len(mir_eval.transcription.match_notes(r[:, :2], r[:, 2], e[:, :2], e[:, 2], onset_tolerance=tolerance, offset_ratio=None))


def track(refs, est):
    """The means over the annotators: F1 and the notes right, left over and missing, with starts within 50, 100 and 200 ms."""
    rows = []
    for ref in refs:
        row = {}
        for ms in (50, 100, 200):
            right = match(ref, est, ms / 1000)
            row[f'f{ms}'] = 2 * right / (len(ref) + len(est)) if right else 0.0
            row[f'right{ms}'], row[f'extra{ms}'], row[f'missing{ms}'] = right, len(est) - right, len(ref) - right
        rows.append({**row, 'ref': len(ref), 'est': len(est)})
    return {k: float(np.mean([r[k] for r in rows])) for k in rows[0]}


def score(sets, target, systems, only=None):
    out = {}
    for kind in sorted(os.listdir(sets)):
        refs = {os.path.basename(p)[:-5]: json.load(open(p)) for p in sorted(glob.glob(os.path.join(sets, kind, 'ref', '*.json')))
                if not only or os.path.exists(os.path.join(only, kind, os.path.basename(p)[:-5] + '.mid'))}
        ms = 200 if kind == 'coro' else 50
        for system, folder in systems.items():
            if not refs or not os.path.isdir(os.path.join(folder, kind)):
                continue
            rows = {name: track(ref, read_midi(os.path.join(folder, kind, f'{name}.mid'))) for name, ref in refs.items()}
            mean = {k: float(np.mean([r[k] for r in rows.values()])) for k in next(iter(rows.values()))}
            total = {k: sum(r[k] for r in rows.values()) for k in mean}
            out.setdefault(kind, {})[system] = {'mean': mean, 'total': total, 'tracks': rows}
            print(f"{kind:9} {system:14} {len(rows):3} tracks  F1 50 ms {100 * mean['f50']:5.1f}  100 ms {100 * mean['f100']:5.1f}  200 ms {100 * mean['f200']:5.1f}   of 100 sung ({ms} ms): right "
                  f"{100 * total[f'right{ms}'] / total['ref']:5.1f}  missing {100 * total[f'missing{ms}'] / total['ref']:5.1f}  left over {100 * total[f'extra{ms}'] / total['ref']:5.1f}")
    json.dump(out, open(target, 'w'), indent=1)


if __name__ == '__main__':
    if sys.argv[1] == 'prep':
        prep(*sys.argv[2:5])
    elif sys.argv[1] == 'sheets':
        sheets(*sys.argv[2:5], dict(a.split('=', 1) for a in sys.argv[5:]))
    elif sys.argv[1] == 'truth':
        truth(*sys.argv[2:4])
    elif sys.argv[1] == 'paper':
        paper(sys.argv[2])
    else:
        only = next((a[7:] for a in sys.argv if a.startswith('--only=')), None)
        score(sys.argv[2], sys.argv[3], dict(a.split('=', 1) for a in sys.argv[4:] if not a.startswith('--')), only)
