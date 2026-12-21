# Item L23h: MT3 (mt3_run.py) against Basic Pitch (basicpitch_run.py) on the same audios, with the analysis' measure
# (evalnotes.py: same pitch, start within 50 ms; evalbest.py: 100 ms and the best delay) against the app's MIDI, and one
# more: the same notes counted only when the instrument family is right too (General MIDI program // 8: piano,
# strings, ensemble/choir, brass...), which is what MT3 adds (one track per instrument; Basic Pitch gives one).
#   python -I tools/leve/conversao/mt3_compare.py [--l23h2] [names...]      (default: piano coral cordas metais mix)
# Item L23h2: --l23h2 measures instead what mt3_logmel_compare.py wrote: MT3 with ddsp's log-mel (TensorFlow), with the
# service's (mt3_logmel.py), and the service's MIDI, its instruments merged (servico/mt3_run.py's merge_programs).
import json
import os
import subprocess
import sys

import mir_eval
import numpy as np
import pretty_midi

here = os.path.dirname(os.path.abspath(__file__))
cache = os.path.join(here, '..', '..', '..', '.cache', 'conversao')
l23h2 = '--l23h2' in sys.argv
names = [a for a in sys.argv[1:] if not a.startswith('--')] or ['piano', 'coral', 'cordas', 'metais', 'mix']
systems = {'basic_pitch': os.path.join(cache, 'bp'), 'mt3': os.path.join(cache, 'mt3', 'out')}
if l23h2:
    systems = {f'mt3_{k}': os.path.join(cache, 'mt3', 'l23h2', k) for k in ('ddsp', 'numpy', 'merged')}
references = {n: os.path.join(cache, 'ref', f'{n}.mid') for n in names}
references['mix'] = os.path.join(cache, 'mt3', 'data', 'mix_ref.mid')


def notes(path, family=None):
    iv, p = [], []
    for inst in pretty_midi.PrettyMIDI(path).instruments:
        if inst.is_drum or (family is not None and inst.program // 8 != family):
            continue
        for n in inst.notes:
            if n.end - n.start >= 0.02:
                iv.append([n.start, n.end]); p.append(pretty_midi.note_number_to_hz(n.pitch))
    return np.array(iv).reshape(-1, 2), np.array(p)


def family_f1(reference, estimate):
    families = {i.program // 8 for m in (reference, estimate) for i in pretty_midi.PrettyMIDI(m).instruments if not i.is_drum}
    hits = n_ref = n_est = 0
    for family in families:
        ri, rp = notes(reference, family); ei, ep = notes(estimate, family)
        n_ref += len(rp); n_est += len(ep)
        if len(rp) and len(ep):
            hits += len(mir_eval.transcription.match_notes(ri, rp, ei, ep, onset_tolerance=0.05, offset_ratio=None))
    p = hits / n_est if n_est else 0; r = hits / n_ref if n_ref else 0
    return round(2 * p * r / (p + r), 3) if p + r else 0.0


def programs(path):
    return sorted({int(i.program) for i in pretty_midi.PrettyMIDI(path).instruments if not i.is_drum})


rows = []
for name in names:
    reference = references[name]
    for system, folder in systems.items():
        midi = os.path.join(folder, f'{name}.mid')
        if not os.path.exists(midi):
            continue
        out = {'audio': name, 'system': system}
        for script in ('evalnotes.py', 'evalbest.py'):
            text = subprocess.run([sys.executable, '-I', os.path.join(here, script), reference, midi], capture_output=True, text=True, check=True).stdout
            out.update(json.loads(text))
        out['family_onset_F1'] = family_f1(reference, midi)
        out['programs'] = programs(midi)
        out['ref_programs'] = programs(reference)
        rows.append(out)
        print(json.dumps({k: out[k] for k in ('audio', 'system', 'ref_notes', 'est_notes', 'onset_P', 'onset_R', 'onset_F1',
                                              'lenient_onset_F1', 'family_onset_F1', 'programs', 'ref_programs')}), flush=True)
json.dump(rows, open(os.path.join(cache, 'mt3', 'compare-l23h2.json' if l23h2 else 'compare.json'), 'w'), indent=1)
