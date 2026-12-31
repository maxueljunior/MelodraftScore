"""What is written on real pages and the pen's reader does not know (docs/CANETA.md, L56b): dynamics, clefs, words, numbers,
hairpins, trills, fermatas and articulations of MUSCIMA++ 2.0, as strokes where they are on the staff, with the notes near
them. For tests/ink/strangers.ts; see muscima.py for the pages, their licence and what the strokes are worth.
  python3 tests/ink/muscimaOthers.py <folder>/v2.0/data/annotations <out folder>"""
import json, os, re, sys
import xml.etree.ElementTree as ET
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from muscima import HEAD, Node, lines

KIND = {'dynamicsText': 'dynamics', 'gClef': 'clef G', 'fClef': 'clef F', 'cClef': 'clef C', 'otherText': 'words', 'tempoText': 'words', 'tuple': 'number',
        'dynamicDiminuendoHairpin': 'hairpin', 'dynamicCrescendoHairpin': 'hairpin', 'ornamentTrill': 'other sign', 'fermataAbove': 'other sign',
        'articulationAccent': 'other sign', 'articulationTenuto': 'other sign'}


def page(path):
    who, number = map(int, re.search(r'W-(\d+)_N-(\d+)', path).groups())
    nodes = {n.id: n for n in map(Node, ET.parse(path).getroot())}
    staves = []
    for s in nodes.values():
        if s.name != 'staff': continue
        ls = sorted((nodes[i] for i in s.out if i in nodes and nodes[i].name == 'staffLine'), key=lambda n: n.cy)
        if len(ls) == 5: staves.append((s, [l.cy for l in ls]))
    out = []
    for n in nodes.values():
        kind = KIND.get(n.name)
        if not kind or not staves: continue
        near = [(abs(n.cy - (l[0] + l[4]) / 2), s.id, l) for s, l in staves if s.left - 80 < n.cx < s.left + s.w + 80]
        if not near: continue
        _, staff, l = min(near, key=lambda v: v[:2])
        space = (l[4] - l[0]) / 4
        parts = [nodes[i] for i in n.out if i in nodes and nodes[i].name.startswith(('dynamicLetter', 'character', 'numeral'))]
        if kind in ('words', 'number', 'dynamics') and not parts: continue
        to = lambda x, y: [round((x - n.left) / space, 3), round((y - l[0]) / space, 3)]
        strokes = [[to(x, y) for x, y in p] for m in sorted(parts or [n], key=lambda m: m.left) for p in lines(m)]
        if not strokes: continue
        notes = []
        for h in nodes.values():
            if h.name not in HEAD or staff not in h.out or abs(h.cx - n.cx) > n.w / 2 + 6 * space: continue
            stem = next((nodes[i] for i in h.out if i in nodes and nodes[i].name == 'stem'), None)
            x, y = to(h.cx, h.cy)
            notes.append({'x': x, 'y': round(2 * y) / 2, 'stem': stem and [to(stem.cx, stem.top), to(stem.cx, stem.top + stem.h)]})
        name = ''.join(re.sub('dynamicLetter|characterSmall|characterCapital|numeral|character', '', m.name).lower() for m in sorted(parts, key=lambda m: m.left)) if parts else n.name
        out.append({'who': who, 'page': number, 'group': kind, 'name': name, 'strokes': strokes, 'notes': notes})
    return out


if __name__ == '__main__':
    src, dst = sys.argv[1:3]
    os.makedirs(dst, exist_ok=True)
    files = sorted(os.path.join(src, f) for f in os.listdir(src) if f.endswith('.xml'))
    with ProcessPoolExecutor(2) as pool: every = [m for p in pool.map(page, files) for m in p]
    for name, odd in (('odd', 1), ('even', 0)):
        got = [m for m in every if m['who'] % 2 == odd]
        json.dump(got, open(os.path.join(dst, name + '.others.json'), 'w'))
        print(name, len(got), {k: sum(m['group'] == k for m in got) for k in sorted(set(KIND.values()))})
