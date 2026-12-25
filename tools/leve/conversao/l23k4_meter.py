# Item L23k4: the meter of the audio, measured on the four demos and on L23k3's 52 pieces of music21's corpus.
#   python -I tools/leve/conversao/l23k4_meter.py <name> [--set=<folder>] [--key=value ...]
# For each demo (the audio in .cache/conversao/ref/<demo>.wav, MT3's MIDI from the VPS in .cache/conversao/mt3/out-vps)
# and each piece of the corpus (.cache/conversao/l23k3/val/<piece>/audio.wav and est.mid), the service's own on_beats
# (servico/mt3_run.py) with the options given (passed to on_beats as keyword arguments, numbers as numbers), the
# engine's MIDI importer (l23k-midi2xml.mjs) and evalxml.py against the reference. Writes the results to
# .cache/conversao/l23k4/<name>/ and prints the means: demos (pitch by measure / pitch and duration by measure / pitch in
# the piece) and corpus (pitch by measure / pitch and duration by measure / right tempo within 8%), and by meter.
# --set: another set of pieces made as L23k3's (l23k3_corpus.py --seed=11 --exclude=..., l23k3_synth.py, and each
# ref.mid to ref.musicxml by l23k-midi2xml.mjs), in place of L23k3's; L23k4's second set is .cache/conversao/l23k4/val2.
# --est=<folder>: the notes of another program (L41), <folder>/demos/<demo>.mid and <folder>/trechos/<piece>.mid (trechos2 for
# L23k4's set), in place of MT3's; without it the pieces' notes are the right ones, moved by 15 ms (l23k3_synth.py).
# The beats of each audio are found once (find_beats) and kept in .cache/conversao/l23k4/beats/.
import collections
import json
import os
import subprocess
import sys

import librosa
import mido
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
CACHE = os.path.join(ROOT, '.cache', 'conversao')
sys.path.insert(0, os.path.join(HERE, 'servico'))
import mt3_run  # noqa: E402

DEMOS = ['piano', 'coral', 'cordas', 'metais']


def value(text):
    for kind in (int, float):
        try:
            return kind(text)
        except ValueError:
            pass
    return text


def beats_of(name, wav):
    path = os.path.join(CACHE, 'l23k4', 'beats', name + '.npy')
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        audio, _ = librosa.load(wav, sr=16000, mono=True)
        np.save(path, mt3_run.find_beats(audio))
    return np.load(path)


def main():
    name = sys.argv[1]
    opts = {k: value(v) for k, v in (a[2:].split('=', 1) for a in sys.argv[2:] if a.startswith('--'))}
    folder_of_set = opts.pop('set', os.path.join(CACHE, 'l23k3', 'val'))
    tag = os.path.basename(folder_of_set.rstrip('/\\')) + '-' if any(a.startswith('--set=') for a in sys.argv[2:]) else ''
    est = opts.pop('est', None)
    notes_of = lambda kind, name, usual: os.path.join(est, kind, name + '.mid') if est else usual  # noqa: E731
    out = os.path.join(CACHE, 'l23k4', tag + name)
    os.makedirs(out, exist_ok=True)
    pieces = {p['name']: p for p in json.load(open(os.path.join(folder_of_set, 'pieces.json')))}
    jobs = []
    for d in DEMOS:
        jobs.append((d, os.path.join(CACHE, 'ref', d + '.wav'), notes_of('demos', d, os.path.join(CACHE, 'mt3', 'out-vps', d + '.mid')),
                     os.path.join(CACHE, 'ref', d + '.musicxml'), None))
    for p in sorted(pieces):
        folder = os.path.join(folder_of_set, p)
        jobs.append((tag + p, os.path.join(folder, 'audio.wav'), notes_of('trechos2' if tag else 'trechos', p, os.path.join(folder, 'est.mid')),
                     os.path.join(folder, 'ref.musicxml'), pieces[p]))
    args = []
    for n, wav, mid, ref, piece in jobs:
        target = os.path.join(out, n + '.mid')
        mt3_run.on_beats(mid, target, beats_of(n, wav), **opts)
        args += [target, os.path.join(out, n + '.musicxml')]
    subprocess.run(['node', os.path.join(HERE, 'l23k-midi2xml.mjs')] + args, check=True, stdout=subprocess.DEVNULL)
    rows = []
    for n, wav, mid, ref, piece in jobs:
        res = json.loads(subprocess.run([sys.executable, '-I', os.path.join(HERE, 'evalxml.py'), ref,
                                         os.path.join(out, n + '.musicxml')], check=True, capture_output=True,
                                        text=True).stdout)
        midi = mido.MidiFile(os.path.join(out, n + '.mid'))
        tempo = next(m.tempo for t in midi.tracks for m in t if m.is_meta and m.type == 'set_tempo')
        sig = next(('%d/%d' % (m.numerator, m.denominator) for t in midi.tracks for m in t
                    if m.is_meta and m.type == 'time_signature'), '4/4')
        res.update(name=n, sig_est=sig, qpm_est=round(60e6 / tempo, 1))
        if piece:
            res.update(sig='%d/%d' % tuple(piece['sig']), qpm=round(piece['qpm'], 1),
                       tempo_ok=abs(60e6 / tempo / piece['qpm'] - 1) <= 0.08)
        rows.append(res)
    with open(os.path.join(out, 'results.json'), 'w') as f:
        json.dump(rows, f, indent=0)
    mean = lambda rs, k: round(100 * float(np.mean([r[k] for r in rs])), 1)  # noqa: E731
    demos = [r for r in rows if r['name'] in DEMOS]
    corpus = [r for r in rows if r['name'] not in DEMOS]
    print(name, json.dumps(opts))
    print('  demos  %5.1f %5.1f %5.1f   ' % (mean(demos, 'pitch_F1_by_measure'), mean(demos, 'pitch+dur_F1_by_measure'),
                                            mean(demos, 'pitch_F1_whole'))
          + ' '.join('%s %.1f (%s)' % (r['name'], 100 * r['pitch_F1_by_measure'], r['sig_est']) for r in demos))
    print('  corpus %5.1f %5.1f tempo %.1f%%' % (mean(corpus, 'pitch_F1_by_measure'), mean(corpus, 'pitch+dur_F1_by_measure'),
                                                 mean(corpus, 'tempo_ok')))
    by = collections.defaultdict(list)
    for r in corpus:
        by[r['sig']].append(r)
    print('  ' + ' | '.join('%s n=%d %.1f est=%s' % (s, len(rs), mean(rs, 'pitch_F1_by_measure'),
                                                     ','.join('%s:%d' % kv for kv in collections.Counter(
                                                         r['sig_est'] for r in rs).most_common()))
                            for s, rs in sorted(by.items())))


if __name__ == '__main__':
    main()
