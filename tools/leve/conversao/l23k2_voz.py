# Item L23k2: Basic Pitch on solo voice, as the service runs it (servico/basicpitch_run.py), with and without its steps.
#   python -I tools/leve/conversao/l23k2_voz.py midi <vocadito folder> <folder of Basic Pitch's <name>.notes.json> <out>
#       writes, for each of vocadito's 40 tracks, <out>/<variant>/vocadito_N.mid:
#         poly        Basic Pitch's notes as they come (no pitch bends; what l23k_voz.py measured as 49.1%)
#         mono        one note at a time (basicpitch_run.one_at_a_time)
#         beats       mono, then on the beats of the audio (mt3_run.find_beats, on_beats): what the service writes
#         beats_sec   beats, read back in the audio's seconds through the same beats: where the score puts each note,
#                     in the time of the recording, so l23k_voz.py gives what putting the notes on the beats costs
#   node tools/leve/conversao/l23k-midi2xml.mjs <out>/mono/vocadito_N.mid <out>/xml/mono_N.musicxml ... (the importer)
#   python -I tools/leve/conversao/l23k2_voz.py score <out>
#       what the importer makes of mono and beats: measures, tuplets, notes shorter than a sixteenth, tempo markings.
import glob
import json
import os
import re
import sys
import xml.etree.ElementTree as ET

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'servico'))


def back_to_seconds(midi_path, beats, out_path, ppq=480):
    """The ticks of on_beats' MIDI back to seconds by the beats it used (its grid: whole beats before the first one,
    from 0, as on_beats builds it when the file has an event at 0, as pretty_midi's program change)."""
    import pretty_midi

    first, d0, d1 = beats[0], beats[1] - beats[0], beats[-1] - beats[-2]
    before = int(np.ceil(first / d0 - 1e-9)) if first > 0 else 0
    grid = np.concatenate([first - d0 * np.arange(before, 0, -1), beats])
    pm = pretty_midi.PrettyMIDI(midi_path)

    def sec(t):  # pretty_midi reads the ticks at the file's one tempo: back to ticks, then the beats
        q = pm.time_to_tick(t) / pm.resolution
        if q >= len(grid) - 1:
            return grid[-1] + (q - (len(grid) - 1)) * d1
        i = int(q)
        return grid[i] + (q - i) * (grid[i + 1] - grid[i])

    for inst in pm.instruments:
        for n in inst.notes:
            n.start, n.end = sec(n.start), sec(n.end)
    pm.write(out_path)


def midi(folder, notes_folder, out):
    import librosa

    import basicpitch_run
    import mt3_run

    for v in ('poly', 'mono', 'beats', 'beats_sec'):
        os.makedirs(os.path.join(out, v), exist_ok=True)
    for wav in sorted(glob.glob(os.path.join(folder, 'Audio', 'vocadito_*.wav'))):
        name = os.path.splitext(os.path.basename(wav))[0]
        notes = [tuple(n) for n in json.load(open(os.path.join(notes_folder, f'{name}.notes.json')))['notes']]
        basicpitch_run.write_midi(notes, os.path.join(out, 'poly', f'{name}.mid'))
        mono = os.path.join(out, 'mono', f'{name}.mid')
        basicpitch_run.write_midi(basicpitch_run.one_at_a_time(notes), mono)
        audio, _ = librosa.load(wav, sr=16000)
        beats = mt3_run.find_beats(audio)
        on = os.path.join(out, 'beats', f'{name}.mid')
        mt3_run.on_beats(mono, on, beats)
        back_to_seconds(on, beats, os.path.join(out, 'beats_sec', f'{name}.mid'))
        print(name, len(notes), 'notes', len(beats), 'beats', flush=True)


def score(out):
    rows = {}
    for v in ('mono', 'beats'):
        total = {'measures': 0, 'notes': 0, 'tuplet_notes': 0, 'shorter_than_16th': 0, 'tempo_marks': 0, 'files': 0}
        for path in sorted(glob.glob(os.path.join(out, 'xml', f'{v}_*.musicxml'))):
            text = open(path, encoding='utf-8').read()
            root = ET.fromstring(re.sub(r'\sxmlns="[^"]+"', '', text, count=1).encode('utf-8'))
            total['files'] += 1
            total['measures'] += max(len(p.findall('measure')) for p in root.findall('part'))
            total['tempo_marks'] += len(root.findall('.//sound[@tempo]'))
            div = 1
            for m in root.iter('measure'):
                for a in m.iter('divisions'):
                    div = float(a.text)
                for n in m.iter('note'):
                    if n.find('pitch') is None or n.find('grace') is not None:
                        continue
                    total['notes'] += 1
                    if n.find('time-modification') is not None:
                        total['tuplet_notes'] += 1
                    d = n.findtext('duration')
                    if d and float(d) / div < 0.25 - 1e-9:
                        total['shorter_than_16th'] += 1
        rows[v] = total
        print(json.dumps({v: total}))
    json.dump(rows, open(os.path.join(out, 'score.json'), 'w'), indent=1)


if __name__ == '__main__':
    {'midi': lambda: midi(*sys.argv[2:5]), 'score': lambda: score(sys.argv[2])}[sys.argv[1]]()
