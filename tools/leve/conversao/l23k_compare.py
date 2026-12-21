# Item L23k (a): MT3 as the service runs it (L23h2's MIDI from the VPS, .cache/conversao/mt3/out-vps; the new mix in
# l23k/plain) against Demucs then MT3 (l23k_demucs.py, l23k/demucs), with L23e's and L23h's measures (evalnotes.py,
# evalbest.py) against the app's MIDI, and the seconds of each (l23k/*/<name>.json).
#   python -I tools/leve/conversao/l23k_compare.py [names...]   (default: piano coral cordas metais mix coralcordas)
import json
import os
import subprocess
import sys

here = os.path.dirname(os.path.abspath(__file__))
cache = os.path.join(here, '..', '..', '..', '.cache', 'conversao')
names = sys.argv[1:] or ['piano', 'coral', 'cordas', 'metais', 'mix', 'coralcordas']
refs = {n: os.path.join(cache, 'ref', f'{n}.mid') for n in names}
refs['mix'] = os.path.join(cache, 'mt3', 'data', 'mix_ref.mid')
refs['coralcordas'] = os.path.join(cache, 'l23k', 'data', 'coralcordas_ref.mid')
rows = []
for name in names:
    plain = os.path.join(cache, 'mt3', 'out-vps', f'{name}.mid')
    if not os.path.exists(plain):
        plain = os.path.join(cache, 'l23k', 'plain', f'{name}.mid')
    for system, midi in (('mt3', plain), ('demucs_mt3', os.path.join(cache, 'l23k', 'demucs', f'{name}.mid'))):
        if not os.path.exists(midi):
            continue
        row = {'audio': name, 'system': system}
        for script in ('evalnotes.py', 'evalbest.py'):
            text = subprocess.run([sys.executable, '-I', os.path.join(here, script), refs[name], midi], capture_output=True,
                                  text=True, check=True).stdout
            row.update({k: v for k, v in json.loads(text).items() if k in ('onset_F1', 'lenient_onset_F1', 'est_notes', 'ref_notes')})
        info = os.path.join(os.path.dirname(midi), f'{name}.json')
        if os.path.exists(info):
            row.update({k: v for k, v in json.load(open(info)).items() if k in ('seconds', 'demucs_s', 'peak_mb', 'parts')})
        rows.append(row)
        print(json.dumps(row), flush=True)
json.dump(rows, open(os.path.join(cache, 'l23k', 'demucs.json'), 'w'), indent=1)
