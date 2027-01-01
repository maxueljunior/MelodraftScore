# Item L35: the dynamics, hairpins, articulations and fermatas of a reading, each against the one which is printed (docs/LEVE-REGISTRO.md, L35):
#   python -I marcas_eval.py <references.json> <results folder>... [--pages] [--list] [--only <text>]
# references.json and the results folders are those of leitores_eval.py (also <page>/result.mxl). A mark is right when it is the same one, in the
# same part and measure, at the same note: where it is in the measure is compared, in quarters, so a wrong length before it
# makes it wrong. A hairpin is right where it begins; where it ends is counted apart. "measure": right but for the note. --list: each one which is
# missing (-) or too much (+).
# A chord is one note here, and the two staffs of a piano one part for the dynamics and the hairpins.
import collections
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
XML = {}
exec(open(os.path.join(HERE, 'evalxml.py'), encoding='utf8').read().split('ref, rn =')[0], XML)  # (load, hidden)
ARTICULATIONS = ('staccato', 'accent', 'tenuto', 'strong-accent', 'staccatissimo')
KINDS = ('dynamics', 'hairpins', 'articulations', 'fermatas')
LOUD = {'p', 'pp', 'ppp', 'pppp', 'ppppp', 'pppppp', 'f', 'ff', 'fff', 'ffff', 'fffff', 'ffffff', 'mp', 'mf', 'sf', 'sfp', 'sfpp', 'fp', 'rf', 'rfz', 'sfz', 'sffz', 'fz', 'n', 'pf', 'sfzp'}
NEAR = 0.01


def marks(path, start=0, end=None):
    """kind: [(what, part, staff, measure, where)]; and the ends of the hairpins, in the order of the hairpins."""
    root = XML['load'](path)
    skip, out, ends = XML['hidden'](root), {kind: [] for kind in KINDS}, {}
    for p, part in enumerate(root.findall('part')):
        div, number, open_ones = 1., -1, {}
        for k, measure in enumerate(part.findall('measure')):
            if k in skip:
                continue
            number += 1
            at, began, done = 0., 0., set()
            here = end is None or start <= number < end
            for el in measure:
                if el.tag == 'attributes':
                    div = float(el.findtext('divisions') or div)
                elif el.tag in ('backup', 'forward'):
                    at += float(el.findtext('duration')) / div * (1 if el.tag == 'forward' else -1)
                elif el.tag == 'direction':
                    where = at + float(el.findtext('offset') or 0) / div
                    for d in el.iter('dynamics'):
                        for c in d:
                            what = c.tag if c.tag != 'other-dynamics' else (c.text or '').strip()
                            if here and el.get('print-object') != 'no' and what in LOUD:
                                out['dynamics'].append((what, p, 0, number - start, where))
                    for w in el.iter('wedge'):
                        if w.get('type') in ('crescendo', 'diminuendo'):
                            one = (w.get('type'), p, 0, number - start, where)
                            open_ones[w.get('number', '1')] = one
                            if here:
                                out['hairpins'].append(one)
                        elif w.get('type') == 'stop' and w.get('number', '1') in open_ones:
                            ends[open_ones.pop(w.get('number', '1'))] = (number - start, where)
                elif el.tag == 'note':
                    long = float(el.findtext('duration') or 0) / div
                    if el.find('chord') is None:
                        began, done = at, set()
                        at += long
                    staff = int(el.findtext('staff') or 1)
                    grace = -.001 if el.find('grace') is not None else 0
                    for n in el.iter('notations'):
                        found = [('articulations', c.tag) for a in n.iter('articulations') for c in a if c.tag in ARTICULATIONS] + [('fermatas', 'fermata') for _ in n.iter('fermata')]
                        for kind, what in found:
                            if here and what not in done:
                                done.add(what)
                                out[kind].append((what, p, staff, number - start, began + grace))
    return out, ends


def paired(ref, got, far):
    """The pairs of the same mark in the same measure, no further than that from each other; each only once."""
    pairs, left = [], list(got)
    for one in sorted(ref):
        near = [g for g in left if g[:4] == one[:4] and abs(g[4] - one[4]) <= far]
        if near:
            best = min(near, key=lambda g: abs(g[4] - one[4]))
            left.remove(best)
            pairs.append((one, best))
    return pairs


def read(folder, name):
    for file in ('in0.musicxml', 'result.mxl'):
        path = os.path.join(folder, name, file)
        if os.path.exists(path):
            return marks(path)
    return None


def main():
    args = sys.argv[1:]
    only = args.pop(args.index('--only') + 1) if '--only' in args else ''
    flags = {a for a in args if a.startswith('--')}
    args = [a for a in args if not a.startswith('--')]
    base, refs = os.path.dirname(os.path.abspath(args[0])), json.load(open(args[0], encoding='utf8'))
    for folder in args[1:]:
        total, count = {kind: collections.Counter() for kind in KINDS}, 0
        for name, entry in refs.items():
            got = read(folder, name) if only in name else None
            if got is None:
                continue
            count += 1
            want, line = marks(os.path.join(base, entry['ref']), *(entry.get('measures') or (0, None))), []
            for kind in KINDS:
                r, g = want[0][kind], got[0][kind]
                pairs, loose = paired(r, g, NEAR), paired(r, g, 99)
                own = collections.Counter(printed=len(r), right=len(pairs), measure=len(loose), false=len(g) - len(pairs), nowhere=len(g) - len(loose))
                if kind == 'hairpins':
                    own['ends'] = sum(a in want[1] and b in got[1] and want[1][a][0] == got[1][b][0] and abs(want[1][a][1] - got[1][b][1]) <= NEAR for a, b in pairs)
                total[kind] += own
                line.append(f"{own['right']}/{own['printed']}+{own['false']}")
                if '--list' in flags:
                    for sign, ones in (('-', [x for x in r if x not in [a for a, _ in pairs]]), ('+', [x for x in g if x not in [b for _, b in pairs]])):
                        for what, p, staff, m, at in ones:
                            print(f'    {sign} {what} part {p + 1}' + (f' staff {staff}' if staff else '') + f' measure {m + 1} at {at:.2f}')
            if flags & {'--pages', '--list'}:
                print(f'  {name:32s}', *(f'{kind[:5]} {own:12s}' for kind, own in zip(KINDS, line)))
        print(os.path.basename(folder.rstrip('/\\')), count, 'pages')
        for kind, t in total.items():
            print(f"  {kind:14s} printed {t['printed']:4d}  right {t['right']:4d}  right measure {t['measure']:4d}  lost {t['printed'] - t['right']:4d}  false {t['false']:4d} (not in the measure at all {t['nowhere']})"
                  + (f"  ends right {t['ends']}" if kind == 'hairpins' else ''))


if __name__ == '__main__':
    main()
