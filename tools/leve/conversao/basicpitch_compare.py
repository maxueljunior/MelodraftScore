# Item L23e: the notes Basic Pitch gave in the browser (basicpitch-measure.mjs page) against the ones it gave outside it
# (basicpitch_run.py), and the note of each against the app's MIDI with the analysis' measure (evalnotes.py, evalbest.py).
#   python -I tools/leve/conversao/basicpitch_compare.py [names...]      (default: cordas metais)
# "Same" is the same pitch and the same start and end, to a microsecond; the amplitude only gives the loudness.
import glob
import json
import os
import subprocess
import sys

here = os.path.dirname(os.path.abspath(__file__))
cache = os.path.join(here, '..', '..', '..', '.cache', 'conversao')
names = sys.argv[1:] or ['cordas', 'metais']


def measure(reference, midi):
    out = {}
    for script in ('evalnotes.py', 'evalbest.py'):
        text = subprocess.run([sys.executable, '-I', os.path.join(here, script), reference, midi], capture_output=True, text=True, check=True).stdout
        out.update(json.loads(text))
    return {k: out[k] for k in ('ref_notes', 'est_notes', 'onset_F1', 'onset_P', 'onset_R', 'lenient_onset_F1')}


for name in names:
    reference = os.path.join(cache, 'ref', f'{name}.mid')
    python = json.load(open(os.path.join(cache, 'bp', f'{name}.notes.json')))['notes']
    print(name, 'python', measure(reference, os.path.join(cache, 'bp', f'{name}.mid')))
    key = lambda n: (round(n[0], 6), round(n[1], 6), n[2])
    for path in sorted(glob.glob(os.path.join(cache, 'bp-web-results', f'{name}-*.mid'))):
        run = os.path.basename(path)[:-4]
        line = {'note': measure(reference, path)}
        notes_path = path[:-4] + '.notes.json'
        if os.path.exists(notes_path):
            browser = json.load(open(notes_path))['notes']
            same = sorted(map(key, browser)) == sorted(map(key, python))
            line['same_notes_as_python'] = same
            line['notes'] = [len(browser), len(python)]
            if same:
                amp = {key(n): n[3] for n in python}
                line['max_amplitude_difference'] = max((abs(n[3] - amp[key(n)]) for n in browser), default=0)
            else:
                a, b = set(map(key, browser)), set(map(key, python))
                line['only_browser'], line['only_python'] = len(a - b), len(b - a)
        print(name, run, json.dumps(line))
