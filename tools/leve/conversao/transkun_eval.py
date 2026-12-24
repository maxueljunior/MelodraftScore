# Item L23a: the note of Transkun's notes against the app's MIDI, with evalnotes.py (the analysis' measure): the notes of
# the Python run (transkun_export.py) and those the browser gave (web-measure.mjs writes them to web-results.json).
#   python transkun_eval.py <reference.mid> <transkun-rec/data/<name>.json> [web-results.json]
import json
import os
import subprocess
import sys
import tempfile

import pretty_midi

here = os.path.dirname(os.path.abspath(__file__))
reference, python_json = sys.argv[1], sys.argv[2]
runs = [("python", json.load(open(python_json))["notes"])]
if len(sys.argv) > 3:
    for r in json.load(open(sys.argv[3])):
        if r.get("browser_notes"):
            runs.append((f"browser {r['ep']} cpu x{r.get('cpu_throttling', 1)}", r["browser_notes"]))
for name, notes in runs:
    midi = pretty_midi.PrettyMIDI()
    piano = pretty_midi.Instrument(0)
    piano.notes = [pretty_midi.Note(velocity=max(1, int(v)), pitch=int(p), start=s, end=e) for s, e, p, v in notes if p >= 0]  # -64, -67: the pedals
    midi.instruments.append(piano)
    with tempfile.TemporaryDirectory() as folder:
        path = os.path.join(folder, "est.mid")
        midi.write(path)
        result = subprocess.run([sys.executable, os.path.join(here, "evalnotes.py"), reference, path],
                                capture_output=True, text=True, check=True).stdout.strip()
    print(name, result)
