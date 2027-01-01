# Item L52: what a reader got wrong in whole scanned pieces, note by note, against a transcription (docs/LEVE-REGISTRO.md, L52):
#   python -I scan_errors.py <references.json> <results folder> [--pages <pages.json>] [--only <part of the names>] [--json <out file>]
# references.json and the results folder are leitores_eval.py's. Each measure of the reference is put beside the measure read which
# looks the most like it (in order; one may be missing or be left over), and the notes of the two are paired, the same staff first:
#   right      the pitch and the length
#   length     the pitch, in another length
#   accidental the same line or space, another sound (a sharp, flat or natural missed or made up, or the key)
#   step       at the same beat and in the same length, 1 or 2 places away (a line or a space)
#   octave     at the same beat, the same letter in another octave (an 8va, or a clef with its 8)
#   clef       at the same beat, farther away than that (a clef missed, a voice of another staff)
#   missing    nothing read for it: in a measure which was read, or "lost", in a measure which has none beside it
#   false      read and not printed: in a measure which has one beside it, or "extra", in a measure with none
# "score": twice the right ones over the printed and the read together (F1). Then the marks in the measure beside (right/printed/read).
# "read_until" in references.json: the measures read after that one aren't counted (an appendix which the transcription leaves out).
# Grace notes don't count, a tied note counts as written. "staves": how many parts' staves were read/printed: when they differ the notes
# are paired without the staff. The line under each piece: pages of the PDF with no staff read (covers and blanks too), staves (parts)
# lost or left over, and the measures missing and left over, apart from the wrong notes. --check <reference.musicxml> [measures of a
# page, 30]: damages a copy of it (one accidental, one staff, one page) and tells whether each damage is seen. --pages: also the notes right of each printed page (by the transcription's page breaks).
import collections
import copy
import json
import os
import sys
import tempfile
import xml.etree.ElementTree as ET

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from leitores_eval import marks  # noqa: E402

XML = {}
exec(open(os.path.join(HERE, 'evalxml.py'), encoding='utf8').read().split('ref, rn =')[0], XML)  # (load, hidden, STEP)
LETTER = 'CDEFGAB'
KINDS = ('right', 'length', 'accidental', 'step', 'octave', 'clef', 'missing', 'lost')
Note = collections.namedtuple('Note', 'midi place length beat staff')


def read(path):
    """The measures, each a list of notes, and how many staves there are."""
    root, measures, base = XML['load'](path), [], 0
    skip = XML['hidden'](root)
    for part in root.findall('part'):
        rows, div, at = max([int(s.text) for s in part.iter('staves')] or [1]), 1, -1
        for k, m in enumerate(part.findall('measure')):
            now = begun = 0.
            at += k not in skip
            while len(measures) <= at:
                measures.append([])
            for el in m:
                if el.tag == 'attributes':
                    div = float(el.findtext('divisions') or div)
                elif el.tag in ('backup', 'forward'):
                    now += float(el.findtext('duration')) / div * (1 if el.tag == 'forward' else -1)
                elif el.tag == 'note' and el.find('grace') is None:
                    length = float(el.findtext('duration') or 0) / div
                    if el.find('chord') is None:
                        begun, now = now, now + length
                    p = el.find('pitch')
                    if p is not None and k not in skip:
                        place = 7 * int(p.findtext('octave')) + LETTER.index(p.findtext('step'))
                        midi = 12 * (int(p.findtext('octave')) + 1) + XML['STEP'][p.findtext('step')] + int(float(p.findtext('alter', '0')))
                        measures[at].append(Note(midi, place, round(length, 2), round(begun, 2), base + min(int(el.findtext('staff') or 1), rows)))
        base += rows
    return measures, base


def beside(ref, est):
    """For each measure of the reference, the one read, or None."""
    def bag(m, k):
        return collections.Counter(tuple(n[i] for i in k) for n in m)
    a, b = [(bag(m, (0, 2)), bag(m, (1,))) for m in ref], [(bag(m, (0, 2)), bag(m, (1,))) for m in est]
    best = np.zeros((len(a) + 1, len(b) + 1))
    like = np.zeros((len(a), len(b)))
    for i, x in enumerate(a):
        for j, y in enumerate(b):
            size = max(sum(x[1].values()), sum(y[1].values()))
            # (the share of it, so that a wrong measure beside the right one doesn't win by its many notes; two of rests alone go together)
            like[i, j] = (sum((x[0] & y[0]).values()) + sum((x[1] & y[1]).values())) / (2 * size) if size else .3
            best[i + 1, j + 1] = max(best[i, j + 1], best[i + 1, j], best[i, j] + like[i, j] + .01)
    out, i, j = [None] * len(a), len(a), len(b)
    while i and j:
        if best[i, j] == best[i - 1, j - 1] + like[i - 1, j - 1] + .01:
            i, j = i - 1, j - 1
            out[i] = j
        elif best[i, j] == best[i - 1, j]:
            i -= 1
        else:
            j -= 1
    return out


def pair(ref, est, staves):
    """The notes of two measures: how many of each kind, and the ones read with no pair."""
    found, left, over = collections.Counter(), list(ref), list(est)

    def go(kind, same):
        for own in ((True, False) if staves else (False,)):
            for n in list(left):
                fit = [m for m in over if same(n, m) and (not own or m.staff == n.staff)]
                if fit:
                    m = min(fit, key=lambda m: (abs(m.beat - n.beat), abs(m.place - n.place)))
                    left.remove(n)
                    over.remove(m)
                    found[kind] += 1
    go('right', lambda n, m: n.midi == m.midi and n.length == m.length)
    go('length', lambda n, m: n.midi == m.midi)
    go('accidental', lambda n, m: n.place == m.place)
    go('step', lambda n, m: n.beat == m.beat and n.length == m.length and abs(n.place - m.place) <= 2)
    go('octave', lambda n, m: n.beat == m.beat and abs(n.place - m.place) in (7, 14))
    go('clef', lambda n, m: n.beat == m.beat and n.length == m.length)
    found['missing'] = len(left)
    return found, len(over)


def piece(ref_path, est_path, until=None):
    (ref, rows), (est, got) = read(ref_path), read(est_path)
    est = est[:until]
    at, each = beside(ref, est), []
    false = 0
    for m, j in zip(ref, at):
        if j is None:
            each.append(collections.Counter(lost=len(m)))
            continue
        found, over = pair(m, est[j], rows == got)
        false += over
        each.append(found + collections.Counter(false=over))
    used = {j for j in at if j is not None}
    extra = sum(len(m) for j, m in enumerate(est) if j not in used)
    total = sum(each, collections.Counter())
    place, printed, written = {j: i for i, j in enumerate(at) if j is not None}, marks(ref_path), marks(est_path, 0, until)
    signs = {}
    for kind, want in printed.items():
        have = collections.Counter()
        for (j, mark), n in written[kind].items():
            have[place.get(j, -1), mark] += n
        signs[kind] = [sum((want & have).values()), sum(want.values()), sum(have.values())]
    # a measure is perfect when all its notes are right and there is none more
    perfect = sum(j is not None and e['right'] == len(m) and not e['false'] for m, e, j in zip(ref, each, at))
    return {'marks': signs, 'notes': sum(map(len, ref)), 'read': sum(map(len, est)), **{k: total[k] for k in KINDS}, 'false': false, 'extra': extra, 'measures': len(ref),
            'measures read': len(est), 'without': at.count(None), 'over': len(est) - len(used), 'perfect': perfect, 'staves': f'{got}/{rows}',
            'staves lost': max(rows - got, 0), 'staves over': max(got - rows, 0),
            'each': [[len(m), e['right']] for m, e in zip(ref, each)]}


def check(path, size=30):
    """Is the count worth believing? The reference against itself, damaged in three ways."""
    def sharp(root):
        note = [n for n in root.iter('note') if n.find('pitch') is not None and n.find('grace') is None][20]
        pitch = note.find('pitch')
        alter = pitch.find('alter')
        if alter is None:
            alter = ET.Element('alter')
            pitch.insert(1, alter)
        alter.text = '0' if alter.text not in (None, '0') else '1'

    def staff(root):
        root.remove(root.findall('part')[-1] if len(root.findall('part')) > 2 else root.findall('part')[0])

    def page(root):
        for part in root.findall('part'):
            divisions = part.find('.//divisions').text
            for m in part.findall('measure')[size:2 * size]:
                part.remove(m)
            # (what the page left said of the lengths has to go on being said)
            first = part.findall('measure')[size]
            if first.find('.//divisions') is None:
                a = ET.Element('attributes')
                ET.SubElement(a, 'divisions').text = divisions
                first.insert(0, a)
    good = XML['load'](path)
    seen = True
    for name, damage, fits in (
            ('as it is', lambda root: None, lambda r: r['right'] == r['notes'] == r['read'] and r['perfect'] == r['measures']),
            ('one accidental', sharp, lambda r: r['accidental'] == 1 and r['right'] == r['notes'] - 1),
            ('one staff less', staff, lambda r: r['staves lost'] >= 1 and r['missing'] + r['lost'] >= .9 * (r['notes'] - r['read']) > 0),
            (f'{size} measures less', page, lambda r: r['without'] == size and r['lost'] >= .9 * (r['notes'] - r['read']) > 0)):
        root = copy.deepcopy(good)
        damage(root)
        with tempfile.TemporaryDirectory() as folder:
            bad = os.path.join(folder, 'bad.musicxml')
            ET.ElementTree(root).write(bad, encoding='utf-8', xml_declaration=True)
            r = piece(path, bad)
        ok = fits(r)
        seen &= ok
        print(f"{'ok  ' if ok else 'FAIL'} {name:18s} right {100 * r['right'] / r['notes']:5.1f}% of {r['notes']}, read {r['read']}: "
              + ', '.join(f'{k} {r[k]}' for k in (*KINDS[1:], 'false', 'extra')) + f"; staves {r['staves']}, measures missing {r['without']}, left over {r['over']}")
    return 0 if seen else 1


def main():
    args, opt = sys.argv[1:], {}
    if args[0] == '--check':
        sys.exit(check(args[1], *map(int, args[2:])))
    for name in ('--pages', '--only', '--json'):
        if name in args:
            k = args.index(name)
            opt[name] = args[k + 1]
            del args[k:k + 2]
    base, refs = os.path.dirname(os.path.abspath(args[0])), json.load(open(args[0], encoding='utf8'))
    out = {}
    print(f"{'piece':24s} staves measures perfect score | notes read | " + ' '.join(f'{k:>10s}' for k in KINDS) + '      false      extra')
    for name, entry in refs.items():
        path = os.path.join(args[1], name, 'in0.musicxml')
        if opt.get('--only', '') not in name or not os.path.exists(path):
            continue
        r = out[name] = piece(os.path.join(base, entry['ref']), path, entry.get('read_until'))
        print(f"{name.split('/')[-1]:24s} {r['staves']:>6s} {r['measures read']:4d}/{r['measures']:<4d} {100 * r['perfect'] / r['measures']:5.1f}% {200 * r['right'] / (r['notes'] + r['read']):5.1f} | {r['notes']:5d} {r['read']:5d} | "
              + ' '.join(f"{r[k]:4d} {100 * r[k] / r['notes']:4.1f}%" for k in (*KINDS, 'false', 'extra')))
        done = os.path.join(args[1], name, 'done.json')
        pages = [sum(2 if staff[4] else 1 for system in p for staff in system) for p in json.load(open(done, encoding='utf8'))['rows']] if os.path.exists(done) else []
        r['staves of each page'] = pages
        print(f"{'':24s} measures missing {r['without']}, left over {r['over']}; staves lost {r['staves lost']}, left over {r['staves over']}"
              + (f"; pages read {len(pages)}, with no staff {pages.count(0)}, staves in each {pages}" if pages else '')
              + '; ' + ', '.join(f'{k} {a}/{b}/{c}' for k, (a, b, c) in r['marks'].items()))
    if out:
        t = collections.Counter()
        for r in out.values():
            t.update({k: v for k, v in r.items() if isinstance(v, int)})
        print(f"{'all':24s}        {t['measures read']:4d}/{t['measures']:<4d} {100 * t['perfect'] / t['measures']:5.1f}% {200 * t['right'] / (t['notes'] + t['read']):5.1f} | {t['notes']:5d} {t['read']:5d} | "
              + ' '.join(f"{t[k]:4d} {100 * t[k] / t['notes']:4.1f}%" for k in (*KINDS, 'false', 'extra')))
    if '--pages' in opt:
        for name, entry in json.load(open(opt['--pages'], encoding='utf8')).items():
            r = out.get('pdf/' + name.split('/')[-1].rsplit('-p', 1)[0])
            if r:
                part = r['each'][slice(*entry['measures'])]
                notes = sum(n for n, _ in part)
                print(f"  {name:38s} {sum(h for _, h in part):4d}/{notes:<4d} {100 * sum(h for _, h in part) / max(notes, 1):5.1f}%")
    if '--json' in opt:
        json.dump(out, open(opt['--json'], 'w', encoding='utf8'), indent=0)


if __name__ == '__main__':
    main()
