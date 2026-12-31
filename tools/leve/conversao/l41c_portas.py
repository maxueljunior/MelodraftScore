# Item L41c: another rule for joining MT3's and YourMT3+'s notes (servico/join_notes.py) against the one before it, on the notes
# which the two gave in L41, L23k5 and L23k6: nothing is heard again.
#   python tools/leve/conversao/l41c_portas.py refs <out folder>      (with .cache/conversao/pyt, in the project's folder)
#       the notes of the recordings of L23k5 and L23k6, with their times, <out>/refs/<set>/<name>.json, and <out>/refs.json: the
#       synthesized ones as they were played (the same seed gives the same sound, sample by sample), the others by their authors
#   python tools/leve/conversao/l41c_portas.py score <old|proof> <the rule before, join_old.py> <out folder> <out.json>
#       (with the service's Python, /opt/mt3/bin/python of its image, /tools and /cache as in .cache/leve/l41/run.sh)
#       the mean of each set, before > after; the notes are the joined ones, before the file is written
# old: the twelve sets the rule was chosen on (L41's). proof: read once, with the rule frozen: the six of L23k5 and L23k6, which no
# rule for the join had seen, and L41's seven new ones, of which L41 had told what the gates cost (docs/LEVE-REGISTRO.md, L41c).
import csv
import importlib.util
import json
import os
import sys
from multiprocessing import Pool

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, 'servico'), HERE]
KEYS = ('F50', 'family50', 'exact50', 'F200', 'family200', 'exact200')
OLD = 'demos trechos trechos2 conjuntos sala metais_reais madeiras orquestra classicos banda coro coro2'.split()
NEW = 'novas_demos novos_trechos novo_classico novo_jazz nova_banda novo_coro mistura'.split()


def refs(out):
    import numpy as np

    import l23k5_compasso as compasso
    import l23k5_treino as treino

    cache = os.path.join(HERE, '..', '..', '..', '.cache')
    pieces, items = {p['id']: p for p in treino.pieces('proof')}, []
    for root in ('l23k6', 'l23k5'):
        for i in json.load(open(f'{cache}/leve/{root}/proof/items.json')):
            kind, name = i['set'], i['name']
            item = {'set': kind, 'name': name, 'root': root}
            if kind == 'p6_rwc':  # (rwc_notes reads the MIDI, where the notes are counted)
                items.append(item)
                continue
            if kind == 'p6_lied':
                rows = csv.DictReader(open(f'{cache}/leve/l23k6/lied/02_Annotations/ann_audio_note/{name}.csv'), delimiter=';')
                notes = [[float(r['start']), float(r['end']), int(r['pitch']), 0 if r['instrument'].strip('"') == 'piano' else 52] for r in rows]
            elif kind in ('p6_musicnet', 'novo_musicnet'):  # (its instruments count from 1)
                rows = csv.DictReader(open(f'{cache}/leve/l23k5/musicnet/{name}.csv'))
                notes = [[int(r['start_time']) / 44100, int(r['end_time']) / 44100, int(r['note']), int(r['instrument']) - 1] for r in rows]
            elif kind in ('p6_outros', 'novo_outros'):
                p = pieces[i['id']]
                played = treino.play(p, np.random.default_rng(int(compasso.key(p['id'])[:8], 16)), seconds=45, begin=p['bars'][0])
                notes = [list(e[:4]) for e in played['events'] if not e[4]]
            else:
                continue
            os.makedirs(f'{out}/refs/{kind}', exist_ok=True)
            json.dump(sorted(n for n in notes if n[0] < 60), open(f'{out}/refs/{kind}/{name}.json', 'w'))
            items.append(item)
    json.dump(items, open(f'{out}/refs.json', 'w'))


def one(task):
    import join_notes
    import l41_outros as outros

    item, before, out = task
    spec = importlib.util.spec_from_file_location('join_old', before)
    was = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(was)
    kind, name, root = item['set'], item['name'], item.get('root')
    folders = [f'/cache/leve/{root}/proof/out/{f}' for f in ('mt3', 'ymt3')] if root else [f'/cache/leve/l41/out/{f}' for f in ('mt3', 'ps32')]
    mt3, ymt3 = ([tuple(n) for n in outros.midi_notes(f'{f}/{kind}/{name}.mid', True)] for f in folders)
    if kind == 'p6_rwc':
        ref = [n for n in outros.rwc_notes('/cache/leve/l41/data', f'/cache/leve/l23k6/rwc/midi/{name}.mid') if n[0] < 60]
    else:
        ref = json.load(open(f'{out}/refs/{kind}/{name}.json')) if root else outros.reference('/cache', item)
    told = {'set': kind, 'name': name}
    for way, rule in (('before', was), ('after', join_notes)):
        notes, by = rule.join(mt3, ymt3)
        row = outros.measure(ref, [list(n[:4]) for n in notes if not n[4]])
        told[way] = {'by': by, **{k: row[k] for k in KEYS}}
    return told


def score(which, before, out, target):
    items = [i for i in json.load(open('/cache/leve/l41/sets/manifest.json')) if i['set'] in (OLD if which == 'old' else NEW)]
    if which == 'proof':
        items = json.load(open(f'{out}/refs.json')) + items
    with Pool(4) as pool:
        rows = pool.map(one, [(i, before, out) for i in items], chunksize=2)
    json.dump(rows, open(target, 'w'), indent=0)
    for kind in dict.fromkeys(r['set'] for r in rows):
        rs = [r for r in rows if r['set'] == kind]
        mean = lambda way, k: sum(r[way][k] for r in rs) / len(rs)  # noqa: E731,B023
        gain = [r['after']['F50'] - r['before']['F50'] for r in rs]
        print(f'{kind:14}{len(rs):3} other rule {sum(r["before"]["by"] != r["after"]["by"] for r in rs):3} ',
              *(f'{k} {mean("before", k):.1f}>{mean("after", k):.1f}' for k in KEYS), f' F50 better in {sum(g > 0.05 for g in gain)}, worse in {sum(g < -0.05 for g in gain)}')


if __name__ == '__main__':
    refs(sys.argv[2]) if sys.argv[1] == 'refs' else score(*sys.argv[2:])
