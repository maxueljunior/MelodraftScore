# Item L31: two or more readers of a page (homr, copista) against the same references, page by page and set by set, with the
# same count for all of them (docs/LEVE-REGISTRO.md, L31):
#   python -I leitores_eval.py <references.json> [--pages] [--marks] [--json <out file>] <results folder> [<results folder>...]
# A results folder has <page>/in0.musicxml (a page without it was not read: 0). references.json: {"<set>/<page>": {"ref":
# <file>, "measures": [from, to] of a piece of several pages, "staves": how many the page has,
# "meter": false when the page doesn't print it}}, paths from its own folder.
# A reference is a MusicXML, or a .txt with a measure on each line in the notation of L23o6 (F#5s = F sharp 5, 16th; d, a
# dot; ~3, of a triplet; r, a rest; [G k1 2/4], the clef, the key and the meter), one staff only.
# For each page: the notes right (pitch and length, F1 in %), with the measures in place, as evalxml.py counts them, and with
# the measures aligned, so that one measure more or less doesn't lose all the ones after it; the reading alone, each staff's
# measures found wherever the reader put them, so that a system put together wrong doesn't count (reading()); the clefs and
# the key of every staff at the page's beginning and the meter, where the page prints one; and the system: as many staves as
# the page has, read together (the measures no more than 2 off: staves read as lines of their own give their measures once
# more). --marks: also the dynamics, articulations, slurs, hairpins and fermatas in the right measure, over each set's pages
# whose reference is a MusicXML (one which says them: a hand transcription of the notes alone gives 0 printed).
import collections
import json
import os
import re
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
XML = {}
exec(open(os.path.join(HERE, 'evalxml.py'), encoding='utf8').read().split('ref, rn =')[0], XML)  # (load, hidden, STEP)
LENGTH = {'w': 4, 'h': 2, 'q': 1, 'e': .5, 's': .25, 't': .125, 'x': .0625, 'b': 8}
JUMP = 2
GOOD, BAD = 90, 60  # the limits of docs/LEVE-REGISTRO.md (L23o3): a page read well, a page read badly


def read_xml(path):
    """The page's measures (a Counter of (pitch, length) and one of pitches, all the staves together) and its staves."""
    root = XML['load'](path)
    skip, measures, staves = XML['hidden'](root), [], []
    for part in root.findall('part'):
        rows = max([int(s.text) for s in part.iter('staves')] or [1])
        state = [{'clefs': [], 'keys': [], 'times': [], 'notes': 0} for _ in range(rows)]
        div, at = 1, -1
        for k, measure in enumerate(part.findall('measure')):
            first = next((n for n in measure if n.tag in ('note', 'forward', 'backup')), None)
            for a in measure.iter('attributes'):
                div = float(a.findtext('divisions') or div)
            if k not in skip:
                at += 1
            elif k and at >= 0:
                continue
            begun = False
            for el in measure:
                if el is first:
                    begun = True
                if el.tag == 'attributes':
                    for c in el.findall('clef'):
                        n = int(c.get('number', 1)) - 1
                        if n < rows:
                            sign = c.findtext('sign') + (c.findtext('line') or '') + (c.findtext('clef-octave-change') or '')
                            state[n]['clefs'].append((max(at, 0) + (.5 if begun else 0), sign))
                    for c in el.findall('key'):
                        for n in ([int(c.get('number')) - 1] if c.get('number') else range(rows)):
                            state[n]['keys'].append((max(at, 0), int(float(c.findtext('fifths') or 0))))
                    for c in el.findall('time'):
                        if c.get('print-object') != 'no' and c.find('beats') is not None:
                            for s in state:
                                s['times'].append((max(at, 0), c.findtext('beats') + '/' + c.findtext('beat-type')))
            if k in skip:
                continue
            while len(measures) <= at:
                measures.append((collections.Counter(), collections.Counter()))
            for n in measure.iter('note'):
                p = n.find('pitch')
                if n.find('grace') is not None or p is None:
                    continue
                midi = 12 * (int(p.findtext('octave')) + 1) + XML['STEP'][p.findtext('step')] + int(float(p.findtext('alter', '0')))
                length = round(float(n.findtext('duration') or 0) / div, 3)
                measures[at][0][(midi, length)] += 1
                measures[at][1][midi] += 1
                row = min(int(n.findtext('staff') or 1), rows) - 1
                state[row]['notes'] += 1
                state[row].setdefault('line', {}).setdefault(at, collections.Counter())[(midi, length)] += 1
                state[row].setdefault('at', set()).add(at)
        staves += state
    return measures, staves


def read_txt(path):
    measures, staff = [], {'clefs': [], 'keys': [], 'times': [], 'notes': 0, 'at': set()}
    for k, line in enumerate(open(path, encoding='utf8').read().split('\n')):
        both = (collections.Counter(), collections.Counter())
        for clef, key, time in re.findall(r'\[(\w+) k(-?\d+)(?: (\d+/\d+))?\]', line):
            staff['clefs'].append((k, clef))
            staff['keys'].append((k, int(key)))
            staff['times'] += [(k, time)] if time else []
        for word in re.sub(r'\{[^}]*\}|\[[^\]]*\]', '', line).split():
            m = re.match(r'\+?([A-G])(##|bb|#|b)?(-?\d)([whqestxb])(d*)[^~]*(?:~(\d+))?', word)
            if not m:
                continue
            midi = 12 * (int(m[3]) + 1) + XML['STEP'][m[1]] + {'##': 2, 'bb': -2, '#': 1, 'b': -1, None: 0}[m[2]]
            length = LENGTH[m[4]] * (2 - .5 ** len(m[5])) * (2 / 3 if m[6] == '3' else 1)
            both[0][(midi, round(length, 3))] += 1
            both[1][midi] += 1
            staff['notes'] += 1
        staff.setdefault('line', {})[k] = both[0]
        measures.append(both)
    return measures, [staff]


def at_start(values, start=0):
    """What is in effect as the page begins: the last one until its first note, or the first, of a staff which begins later."""
    before = [v for at, v in values if at <= start]
    return before[-1] if before else values[0][1] if values else None


def f1(hit, a, b):
    return 200 * hit / (a + b) if a + b else 0.


def count(measures, k):
    return sum(sum(m[k].values()) for m in measures)


def score(ref, est):
    """In place, aligned, and the pitches alone aligned."""
    out = [f1(sum(sum((a[0] & b[0]).values()) for a, b in zip(ref, est)), count(ref, 0), count(est, 0))]
    for k in (0, 1):
        best = np.zeros((len(ref) + 1, len(est) + 1))
        for i, a in enumerate(ref):
            for j, b in enumerate(est):
                best[i + 1, j + 1] = max(best[i, j + 1], best[i + 1, j], best[i, j] + sum((a[k] & b[k]).values()))
        out.append(f1(best[-1, -1], count(ref, k), count(est, k)))
    return out


def follow(rows, read):
    """Where each measure of a reference staff is in the staves read: the (staff, measure) of each, or None, and how good the
    path is. The next measure is the next one of the same staff read (one may be skipped, or none be there), or any for JUMP."""
    best, back = np.zeros((len(read), len(read[0]))), []
    for r in rows:
        top = np.unravel_index(best.argmax(), best.shape)
        new, came = np.full(best.shape, best[top] - (JUMP if back else 0)), np.empty((*best.shape, 2), int)
        came[:] = top
        for step in (1, 2):
            if best.shape[1] > step:
                on = best[:, :-step] - .01 * (step - 1)
                better = on > new[:, step:]
                new[:, step:][better] = on[better]
                staff, measure = np.nonzero(better)
                came[staff, measure + step] = np.stack([staff, measure], 1)
        new = new + np.array([[sum((r & m).values()) for m in s] for s in read], float)
        missed = best - .01 >= new
        came[missed] = -1
        best = np.where(missed, best - .01, new)
        back.append(came)
    at = tuple(np.unravel_index(best.argmax(), best.shape))
    value, path = best[at], []
    for came in back[::-1]:
        missed = came[at][0] < 0
        path.append(None if missed else at)
        at = at if missed else tuple(came[at])
    return value, path[::-1]


def reading(ref, start, end, est, size):
    """The notes right whatever the assembly: each staff of the reference is followed through the staves read (follow()), the
    one found best first; then what is left of them, twice more. A note read counts once: what one staff took isn't there for
    the others, nor for a repeat."""
    none = collections.Counter()
    read = [[collections.Counter(s.get('line', {}).get(k, none)) for k in range(size)] for s in est]
    total = sum(sum(m.values()) for s in read for m in s)
    staves = [rows for staff in ref if any(rows := [staff.get('line', {}).get(k, none) for k in range(start, end)])]
    notes, hits = sum(sum(r.values()) for rows in staves for r in rows), 0
    for _ in range(3 if total else 0):
        left, after = staves, []
        while left:
            found = [follow(rows, read) for rows in left]
            k = max(range(len(left)), key=lambda i: found[i][0])
            rows = []
            for r, at in zip(left[k], found[k][1]):
                right = r & read[at[0]][at[1]] if at and found[k][0] > JUMP else none
                if right:
                    read[at[0]][at[1]] = read[at[0]][at[1]] - right
                hits += sum(right.values())
                rows.append(r - right)
            left = left[:k] + left[k + 1:]
            after += [rows] if any(rows) else []
        staves = after
    return f1(hits, notes, total)


ARTICULATIONS = ('staccato', 'accent', 'tenuto', 'strong-accent', 'staccatissimo')
MARKS = {
    'dynamics': lambda m: [c.tag for d in m.iter('dynamics') for c in d],
    'articulations': lambda m: [c.tag for a in m.iter('articulations') for c in a if c.tag in ARTICULATIONS],
    'slurs': lambda m: ['slur' for s in m.iter('slur') if s.get('type') == 'start'],
    'hairpins': lambda m: [w.get('type') for w in m.iter('wedge') if w.get('type') in ('crescendo', 'diminuendo')],
    'fermatas': lambda m: ['fermata' for _ in m.iter('fermata')],
}


def marks(path, start=0, end=None):
    """The page's marks, each with the number of its measure, all the parts together."""
    root = XML['load'](path)
    skip, out = XML['hidden'](root), {kind: collections.Counter() for kind in MARKS}
    for part in root.findall('part'):
        shown = [m for k, m in enumerate(part.findall('measure')) if k not in skip]
        for k, m in enumerate(shown[start:end]):
            for kind, find in MARKS.items():
                out[kind].update((k, mark) for mark in find(m))
    return out


def print_marks(refs, runs, base):
    for group in dict.fromkeys(name.split('/')[0] for name in refs):
        names = [n for n in refs if n.split('/')[0] == group and not refs[n]['ref'].endswith('.txt')]
        for run in runs:
            total = {kind: [0, 0, 0] for kind in MARKS}
            for n in names:
                ref = marks(os.path.join(base, refs[n]['ref']), *(refs[n].get('measures') or (0, None)))
                path = os.path.join(run, n, 'in0.musicxml')
                got = marks(path) if os.path.exists(path) else {kind: collections.Counter() for kind in MARKS}
                for kind, t in total.items():
                    for i, c in enumerate((ref[kind] & got[kind], ref[kind], got[kind])):
                        t[i] += sum(c.values())
            if names:
                print(f"{group:9s} {os.path.basename(run.rstrip('/')):12s} pages {len(names):3d} marks right/printed/written:",
                      ', '.join(f'{kind} {a}/{b}/{c}' for kind, (a, b, c) in total.items()))


def page(entry, folder, name, base):
    ref, staves = (read_txt if entry['ref'].endswith('.txt') else read_xml)(os.path.join(base, entry['ref']))
    start, end = entry.get('measures') or (0, len(ref))
    ref = ref[start:end]
    shown = [s for s in staves if any(start <= at < end for at in s.get('at', ()))]
    want = {len(shown), len(staves), *([entry['staves']] if 'staves' in entry else [])}
    clefs = {tuple(at_start(s['clefs'], start) for s in group) for group in (shown, staves)}
    keys = {tuple(at_start(s['keys'], start) or 0 for s in group) for group in (shown, staves)}
    time = next((v for at, v in (staves[0]['times'] if staves else []) if at == start), None)
    if entry.get('meter') is False:  # a page of a piece whose file says the meter, which the page itself doesn't print
        time = None
    row = {'notes': count(ref, 0), 'place': 0., 'aligned': 0., 'pitch': 0., 'reading': 0., 'clefs': 0, 'keys': 0, 'time': None if time is None else 0,
           'system': 0, 'staves': f'0/{len(shown)}', 'measures': f'0/{len(ref)}', 'read': 0}
    path = os.path.join(folder, name, 'in0.musicxml')
    if not os.path.exists(path):
        return row
    try:
        est, got = read_xml(path)
    except Exception as e:  # noqa: BLE001 (a file that isn't MusicXML is a page not read)
        return {**row, 'error': repr(e)}
    row['place'], row['aligned'], row['pitch'] = (round(v, 1) for v in score(ref, est))
    row['reading'] = max(row['aligned'], round(reading(staves, start, end, got, len(est)), 1))  # (aligned: a way to put them, too)
    row['read'] = 1
    row['staves'], row['measures'] = f'{len(got)}/{len(shown)}', f'{len(est)}/{len(ref)}'
    row['clefs'] = int(tuple(at_start(s['clefs']) for s in got) in clefs)
    row['keys'] = int(tuple(at_start(s['keys']) or 0 for s in got) in keys)
    if time is not None:
        row['time'] = int(any(at_start(s['times']) == time for s in got[:1] + got))
    row['system'] = int(len(got) in want and abs(len(est) - len(ref)) <= 2)
    return row


def main():
    args = sys.argv[1:]
    out = None
    if '--json' in args:
        k = args.index('--json')
        out = args[k + 1]
        del args[k:k + 2]
    each, with_marks = '--pages' in args, '--marks' in args
    args = [a for a in args if a not in ('--pages', '--marks')]
    base, refs = os.path.dirname(os.path.abspath(args[0])), json.load(open(args[0], encoding='utf8'))
    runs = args[1:]
    rows = {name: [page(entry, run, name, base) for run in runs] for name, entry in refs.items()}
    if out:
        json.dump({'runs': runs, 'rows': rows}, open(out, 'w', encoding='utf8'), indent=0)
    sets = list(dict.fromkeys(name.split('/')[0] for name in rows))
    for group in [*sets, 'all']:
        names = [n for n in rows if group in ('all', n.split('/')[0])]
        if each and group != 'all':
            for n in names:
                print(f'  {n[:58]:58s}', *(f"{r['reading']:5.1f} {r['place']:5.1f} {r['aligned']:5.1f} c{r['clefs']} k{r['keys']} t{'-' if r['time'] is None else r['time']} s{r['system']} "
                                          f"{r['staves']:>5s} {r['measures']:>7s} |" for r in rows[n]))
        for i, run in enumerate(runs):
            r = [rows[n][i] for n in names]
            timed = [x['time'] for x in r if x['time'] is not None]
            print(f"{group:9s} {os.path.basename(run.rstrip('/')):12s} pages {len(r):3d} reading {np.mean([x['reading'] for x in r]):5.1f} in place {np.mean([x['place'] for x in r]):5.1f} aligned "
                  f"{np.mean([x['aligned'] for x in r]):5.1f} pitch {np.mean([x['pitch'] for x in r]):5.1f} | good {sum(x['aligned'] >= GOOD for x in r):3d} "
                  f"bad {sum(x['aligned'] < BAD for x in r):3d} (reading {sum(x['reading'] < BAD for x in r):3d}) not read {sum(not x['read'] for x in r):2d} | clefs {sum(x['clefs'] for x in r):3d} "
                  f"keys {sum(x['keys'] for x in r):3d} meter {sum(timed)}/{len(timed)} system {sum(x['system'] for x in r):3d}")
    if with_marks:
        print_marks(refs, runs, base)


if __name__ == '__main__':
    main()
