# Item L41b: what a person's choice of instruments does to the score of "other instruments" (servico/choose.py), on the
# recordings of L41 (l41_outros.py says which they are) and with the notes its programs gave then: nothing is heard again.
#   python tools/leve/conversao/l41b_escolha.py <manifest.json> <cache> <mt3 folder> <ymt3 folder> <joined folder> <out folder> [set ...]
#       (the folders are .cache/leve/l41/out/mt3, ps32 and join32, each with its raw/). It runs with the service's Python
#       (.cache/leve/l41/run.sh), writes the MIDI of the right choice in <out>/certa, to be given to `l41_outros.py sheets`,
#       and prints, for each set, the mean of its recordings:
#   hoje    without a choice
#   certa   the instruments of the recording's own notes, each by its name (named())
#   falta   one of them forgotten, each one in turn (recordings with two or more)
#   sobra   one more that does not play, each of EXTRA in turn
#   errada  as many as there are, all wrong: the first of WRONG that do not play in it
# The columns are those of l41_outros.py, with General MIDI's two double basses (32, plucked, and 43, bowed) as the one instrument
# they are, for a choice and without one; "lost" is the notes that the choice left out or joined with another of the same pitch
# and moment, in 1000.
import json
import os
import sys
from multiprocessing import Pool

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, 'servico'), HERE]
import choose  # noqa: E402
import join_notes  # noqa: E402
import l41_outros as outros  # noqa: E402

EXTRA = ('piano', 'acoustic-guitar', 'violin', 'cello', 'voice', 'flute', 'clarinet', 'trumpet')
WRONG = ('organ', 'acoustic-guitar', 'trumpet', 'flute', 'cello', 'piano', 'voice', 'clarinet', 'violin', 'tuba', 'harp', 'oboe', 'vibraphone', 'electric-bass')
KEYS = ('F50', 'family50', 'exact50', 'F200', 'family200', 'exact200')
# (these two play every string part with the sound of a whole section; a person names the parts, as the score does: the
# instrument of each track, for the choice and, with and without one, for what is right)
PARTS = {'Dynamic_Strings': ['violin', 'violin', 'viola', 'cello'],
         'Dawn': ['flute', 'oboe', 'clarinet', 'bassoon', 'horn', 'horn', 'trumpet', 'timpani', 'violin', 'violin', 'viola', 'cello', 'double-bass']}
WAYS = ('hoje', 'certa', 'falta', 'sobra', 'errada')


def named(ref):
    """The names a person would give to the instruments of these notes."""
    out = set()
    for program in {n[3] for n in ref}:
        own = [n for n, i in choose.INSTRUMENTS.items() if i[0] == program] or [n for n, i in choose.INSTRUMENTS.items() if program in i[1]]
        out.add(own[0] if own else 'strings')
    return sorted(out)


def by_part(path, parts):
    """The notes of a score's MIDI, each with the program of the part its track is."""
    import mido

    midi = mido.MidiFile(path)
    tracks = [t for t in midi.tracks if any(m.type == 'note_on' for m in t)]
    for track, part in zip(tracks, parts, strict=True):
        program = choose.INSTRUMENTS[part][0]
        track[:] = [mido.Message('program_change', channel=c, program=program) for c in range(16)] + [
            m.copy(program=program) if m.type == 'program_change' else m for m in track]
    target = os.path.join('/tmp', f'{os.getpid()}-ref.mid')
    midi.save(target)
    return outros.midi_notes(target)


def chosen(item, folders, joined, names, target):
    """both_run.py's way from the notes of the two to the MIDI, before the beats."""
    import both_run
    import mt3_run

    file = os.path.join(item['set'], item['name'] + '.mid')
    mine, theirs, raw_mine, raw_theirs = ([tuple(n) for n in outros.midi_notes(os.path.join(f, file), drums=True)]
                                          for f in (*folders, *(os.path.join(f, 'raw') for f in folders)))
    _, by = join_notes.join(mine, theirs)
    notes = [tuple(n) for n in outros.midi_notes(os.path.join(joined, file), drums=True)]
    if not notes:
        return
    notes = choose.give(notes, [raw_theirs, raw_mine] if by == 'both' else [notes] if by == 'named' else [raw_mine], names)
    os.makedirs(os.path.dirname(target), exist_ok=True)
    mt3_run.write_midi(both_run.sequence(notes), target, chosen=True)


def work(task):
    item, cache, folders, joined, out = task
    file = os.path.join(item['set'], item['name'] + '.mid')
    ref = outros.reference(cache, item)
    parts = PARTS.get(item['name'])
    if parts:
        ref = by_part(os.path.join(cache, 'leve/l41/data/demos2', item['name'] + '.mid'), parts)
    names, rows = sorted(set(parts) if parts else named(ref)), []
    before = outros.midi_notes(os.path.join(joined, file))

    def add(way, est):
        row = outros.measure(*([[*n[:3], 43 if n[3] == 32 else n[3]] for n in notes] for notes in (ref, est)))
        rows.append({'set': item['set'], 'name': item['name'], 'way': way, 'lost': 1000 * (len(before) - len(est)) / max(1, len(before)),
                     **{k: row[k] for k in KEYS}})

    add('hoje', before)
    tries = [('certa', names)]
    tries += [('falta', [n for n in names if n != one]) for one in names if len(names) > 1]
    tries += [('sobra', sorted([*names, one])) for one in EXTRA if one not in names]
    tries += [('errada', sorted([n for n in WRONG if n not in names][:len(names)]))]
    for i, (way, these) in enumerate(tries):
        target = os.path.join(out, 'certa', file) if way == 'certa' else os.path.join('/tmp', f'{os.getpid()}.mid')
        chosen(item, folders, joined, these, target)
        add(way, outros.midi_notes(target))
    return rows


def main(manifest, cache, mt3, ymt3, joined, out, *sets):
    items = [i for i in json.load(open(manifest)) if not sets or i['set'] in sets]
    with Pool(4) as pool:
        rows = [r for rs in pool.map(work, [(i, cache, (mt3, ymt3), joined, out) for i in items], chunksize=2) for r in rs]
    os.makedirs(out, exist_ok=True)
    json.dump(rows, open(os.path.join(out, 'escolha.json'), 'w'), indent=0)
    print(f'{"set":15}{"way":8}{"n":>3}' + ''.join(f'{k:>11}' for k in KEYS) + '       lost')
    for kind in dict.fromkeys(i['set'] for i in items):
        for way in WAYS:
            by_name = {}
            for r in rows:
                if r['set'] == kind and r['way'] == way:
                    by_name.setdefault(r['name'], []).append(r)
            if by_name:
                mean = lambda k: np.mean([np.mean([r[k] for r in rs]) for rs in by_name.values()])  # noqa: E731,B023
                print(f'{kind:15}{way:8}{len(by_name):3}' + ''.join(f'{mean(k):11.1f}' for k in KEYS) + f'{mean("lost"):11.1f}', flush=True)
        at = lambda way, k: {r['name']: r[k] for r in rows if r['set'] == kind and r['way'] == way}  # noqa: E731,B023
        told = []
        for k in ('F50', 'family50', 'exact50'):
            a, b = at('hoje', k), at('certa', k)
            told.append(f'{k} better in {sum(b[n] > a[n] + 0.05 for n in a)} and worse in {sum(b[n] < a[n] - 0.05 for n in a)}')
        print(f'{"":15}certa against hoje: ' + ', '.join(told))


if __name__ == '__main__':
    main(*sys.argv[1:])
