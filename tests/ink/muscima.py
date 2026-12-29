"""Real pages of handwritten music as strokes, for tests/ink/pages.ts: MUSCIMA++ 2.0 (Hajic and Pecina, 2017), 140 pages
written by 50 musicians, each symbol marked by hand. Licence CC BY-NC-SA 4.0: the pages, and what this makes of them, stay
out of this repository and of the app, and are only read here to measure.
  https://github.com/OMR-Research/muscima-pp/releases/download/v2.0/MUSCIMA-pp_v2.0.zip
  python3 tests/ink/muscima.py <folder>/v2.0/data/annotations <out folder>      (numpy, scipy, scikit-image)
They are pictures: the line of the pen is found again by thinning each symbol, and where it lifted is guessed at the crossings
(the straightest way on). So the shapes, sizes and places are of real people; the order and the lifts are not."""
import json, math, os, re, sys
import xml.etree.ElementTree as ET
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from scipy import ndimage
from skimage.measure import find_contours
from skimage.morphology import skeletonize

SIGN = {'accidentalSharp': 'sharp', 'accidentalFlat': 'flat', 'accidentalNatural': 'natural', 'accidentalDoubleSharp': 'sharp2'}
REST = {'restWhole': 1, 'restHalf': 2, 'restQuarter': 4, 'rest8th': 8, 'rest16th': 16, 'rest32nd': 32}
HEAD = {'noteheadFull', 'noteheadHalf', 'noteheadWhole'}


class Node:
    def __init__(self, e):
        g = lambda k: e.findtext(k)
        self.id, self.name = int(g('Id')), g('ClassName')
        self.top, self.left, self.w, self.h = (int(g(k)) for k in ('Top', 'Left', 'Width', 'Height'))
        self.out = [int(v) for v in (g('Outlinks') or '').split()]
        self.run = g('Mask')
        self._m = None

    @property
    def mask(self):
        if self._m is None:
            if ':' in (self.run or ''):
                v = np.concatenate([np.full(int(n), int(b), np.uint8) for b, n in (p.split(':') for p in self.run.split())])
                self._m = v.reshape(self.h, self.w)
            else:
                self._m = np.ones((self.h, self.w), np.uint8)
        return self._m

    @property
    def cx(self): return self.left + self.w / 2

    @property
    def cy(self): return self.top + self.h / 2


def smooth(p, k=2):
    p = np.asarray(p, float)
    if len(p) < 5: return p
    q = np.pad(p, ((k, k), (0, 0)), mode='edge')
    return np.stack([q[i:i + len(p)] for i in range(2 * k + 1)]).mean(0)


def thin(mask):
    """The lines of a symbol: the paths of its skeleton, going straight on where they cross"""
    m = np.pad(mask, 2).astype(bool)
    m = ndimage.binary_closing(m, iterations=1)
    pen = 2 * np.median(ndimage.distance_transform_edt(m)[skeletonize(m)]) if m.any() else 2
    sk = skeletonize(m)
    pts = set(map(tuple, np.argwhere(sk)))
    if not pts: return [], pen
    near = {p: [(p[0] + a, p[1] + b) for a in (-1, 0, 1) for b in (-1, 0, 1) if (a or b) and (p[0] + a, p[1] + b) in pts] for p in pts}
    knots = {p for p in pts if len(near[p]) > 2}
    # (the points of a crossing together)
    label, group = {}, []
    for p in knots:
        if p in label: continue
        stack, label[p] = [p], len(group)
        g = []
        while stack:
            q = stack.pop(); g.append(q)
            for r in near[q]:
                if r in knots and r not in label: label[r] = len(group); stack.append(r)
        group.append(g)
    centre = [np.mean(g, 0) for g in group]
    edges, seen = [], set()
    def walk(start, first):
        path, prev, at = [start, first], start, first
        while at not in knots:
            seen.add(at)
            on = [r for r in near[at] if r != prev and r not in path[-3:]]
            on = [r for r in on if r in knots] or [r for r in on if r not in seen]
            if not on: break
            prev, at = at, on[0]; path.append(at)
        return path
    for p in knots:
        for q in near[p]:
            if q in knots or q in seen: continue
            path = walk(p, q)
            edges.append([label[p], label.get(path[-1], -1) if path[-1] in knots else -1, path])
    for p in pts:
        if p not in knots and p not in seen and len(near[p]) == 1:
            edges.append([-1, -1, (lambda w: w)(walk(p, near[p][0]))]); seen.add(p)
    for p in pts:
        if p not in knots and p not in seen:
            seen.add(p); w = walk(p, near[p][0]) if near[p] else [p]
            edges.append([-1, -1, w + [p]])
    # (spurs shorter than the pen is wide are none)
    edges = [e for e in edges if not ((e[0] < 0) != (e[1] < 0) and len(e[2]) < 1.3 * pen and len(edges) > 1)]
    ends = defaultdict(list)
    for i, (a, b, path) in enumerate(edges):
        if a >= 0: ends[a].append((i, 0))
        if b >= 0: ends[b].append((i, 1))
    def way(i, side):
        path = edges[i][2] if side == 0 else edges[i][2][::-1]
        k = min(len(path) - 1, int(max(4, 2.2 * pen)))
        d = np.subtract(path[k], path[0]); return d / (np.linalg.norm(d) + 1e-9)
    joined = {}
    for g, es in ends.items():
        pairs = sorted((float(np.dot(way(*a), way(*b))), a, b) for x, a in enumerate(es) for b in es[x + 1:])
        used = set()
        for dot, a, b in pairs:
            if a in used or b in used or (dot > -0.35 and len(es) > 2): continue
            used |= {a, b}; joined[a] = b; joined[b] = a
    strokes, done = [], set()
    for start in [(i, s) for i in range(len(edges)) for s in (0, 1) if (i, s) not in joined] + [(i, 0) for i in range(len(edges))]:
        i, s = start
        if i in done: continue
        path = []
        while i not in done:
            done.add(i)
            path += edges[i][2] if s == 0 else edges[i][2][::-1]
            nxt = joined.get((i, 1 - s))
            if not nxt: break
            i, s = nxt
        if len(path) > 1: strokes.append(smooth([(x - 2, y - 2) for y, x in path]))
    return strokes, pen


def longest(mask):
    s, _ = thin(mask)
    return [max(s, key=len)] if s else []


def axis(mask):
    ys, xs = np.nonzero(mask)
    c = np.array([xs.mean(), ys.mean()]); p = np.stack([xs, ys], 1) - c
    val, vec = np.linalg.eigh(np.cov(p.T) + 1e-6 * np.eye(2))
    u, v = vec[:, 1], vec[:, 0]
    if u[0] < 0: u = -u
    return c, u, v, np.abs(p @ u).max(), np.abs(p @ v).max(), p


def painted(mask, pen=4.5):
    """A head painted: to and fro across it, as wide as the pen leaves room for"""
    c, u, v, a, b, _ = axis(mask)
    a, b = max(1, a - pen / 2), max(0, b - pen / 2)
    if b < 1.2: return [np.array([c - a * u, c, c + a * u])]
    n = max(3, int(round(2 * a / (pen * 0.8))))
    out = []
    for i in range(n + 1):
        t = -1 + 2 * i / n; r = b * math.sqrt(max(0, 1 - t * t * 0.9))
        out.append(c + a * t * u + (r if i % 2 else -r) * v)
    return [np.concatenate([np.linspace(p, q, 6) for p, q in zip(out, out[1:])])]


def ring(mask, pen=4.0):
    m = ndimage.binary_fill_holes(np.pad(ndimage.binary_closing(np.pad(mask, 4), iterations=3), 1))
    if m.sum() < 1.25 * mask.sum(): 
        s, _ = thin(mask)
        s = sorted(s, key=len)[::-1]
        return s[:2]
    d = ndimage.distance_transform_edt(m)
    cs = find_contours(np.where(d > 0, d, 0), min(pen / 2, d.max() * 0.4))
    c = max(cs, key=len)
    k = np.argmin(c[:, 0] - 0.3 * c[:, 1])
    c = np.roll(c[:-1], -k, 0)
    return [smooth(np.array([(x - 5, y - 5) for y, x in list(c) + list(c[:4])]))]


def column(mask, rows):
    m = mask if rows else mask.T
    out = [(np.nonzero(r)[0].mean(), i) for i, r in enumerate(m) if r.any()]
    out = np.array(out if rows else [(i, a) for a, i in out], float)
    return [smooth(out, 3)]


def lines(node):
    n = node.name
    if n == 'stem': s = column(node.mask, True)
    elif n == 'beam': s = column(node.mask, False)
    elif n == 'legerLine': s = column(node.mask, False)
    elif n == 'noteheadFull': s = painted(node.mask)
    elif n in ('noteheadHalf', 'noteheadWhole'): s = ring(node.mask)
    elif n in ('restWhole', 'restHalf'): s = painted(node.mask, 4)
    elif n == 'augmentationDot': s = painted(node.mask, 3)
    elif n in ('slur', 'tie'): s = longest(node.mask)
    else: s = thin(node.mask)[0]
    return [p + np.array([node.left, node.top]) for p in s if len(p) > 1]


def page(path):
    who, number = map(int, re.search(r'W-(\d+)_N-(\d+)', path).groups())
    nodes = {n.id: n for n in map(Node, ET.parse(path).getroot())}
    staves = []
    for s in nodes.values():
        if s.name != 'staff': continue
        ls = sorted((nodes[i] for i in s.out if i in nodes and nodes[i].name == 'staffLine'), key=lambda n: n.cy)
        if len(ls) != 5: continue
        fit = []
        for l in ls:
            ys, xs = np.nonzero(l.mask) if ':' in (l.run or '') else (np.array([l.h / 2] * 2), np.array([0, l.w]))
            fit.append(np.polyfit(xs + l.left, ys + l.top, 1) if len(set(xs)) > 1 else (0, l.cy))
        staves.append({'id': s.id, 'fit': np.array(fit), 'x0': s.left, 'x1': s.left + s.w})
    byid = {s['id']: s for s in staves}
    def at(s, x): return s['fit'] @ np.array([x, 1.0])
    def height(s, x, y):
        l = at(s, x); return (y - l[0]) / ((l[4] - l[0]) / 4)
    walls = [n for n in nodes.values() if n.name in ('barline', 'barlineHeavy', 'measureSeparator')]
    into = defaultdict(list)
    for n in nodes.values():
        for o in n.out: into[o].append(n.id)
    of = lambda n, names: [nodes[i] for i in n.out if i in nodes and nodes[i].name in names]
    out = []
    for s in staves:
        mid = lambda n: at(s, n.cx)
        cut = sorted({round(n.cx) for n in walls if n.top < mid(n)[4] - 5 and n.top + n.h > mid(n)[0] + 5})
        cut = [s['x0']] + [c for i, c in enumerate(cut) if not i or c - cut[i - 1] > 15] + [s['x1'] + 60]
        mine = [n for n in nodes.values() if s['id'] in n.out and (n.name in HEAD or n.name in REST)]
        for a, b in zip(cut, cut[1:]):
            heads = [n for n in mine if n.name in HEAD and a < n.cx < b]
            rests = [n for n in mine if n.name in REST and a < n.cx < b]
            if not heads and not rests: continue
            space = float((lambda l: (l[4] - l[0]) / 4)(at(s, (a + b) / 2)))
            groups, bad = defaultdict(list), False
            for h in heads:
                stem = of(h, ('stem',))
                if len(stem) > 1 or (not stem and h.name != 'noteheadWhole'): bad = True; continue
                groups[stem[0].id if stem else -h.id - 1].append(h)
            # (what is on another staff too, small notes and repeats of a note are for another reader)
            truth, use = [], {}
            for key, hs in groups.items():
                stem = nodes.get(key)
                if stem is not None and set(into[key]) - {h.id for h in hs} and any(nodes[i].name.startswith('notehead') for i in set(into[key]) - {h.id for h in hs}): bad = True
                marks = {n.id: n for h in hs for n in of(h, ('beam', 'flag8thUp', 'flag8thDown', 'flag16thUp', 'flag16thDown', 'flag32ndUp', 'flag32ndDown'))}
                kind = {h.name for h in hs}
                if len(kind) > 1: bad = True
                name = hs[0].name
                base = 1 if name == 'noteheadWhole' else 2 if name == 'noteheadHalf' else 4 * 2 ** len(marks)
                if base > 32 or (name != 'noteheadFull' and marks): bad = True
                beams = sorted(m for m in marks if nodes[m].name == 'beam')
                hs = sorted(hs, key=lambda h: h.cy)
                ys, acc, dots = [], [], 0
                for h in hs:
                    y = height(s, h.cx, h.cy)
                    on = [height(s, h.cx, nodes[i].cy) for i in h.out if i in nodes and nodes[i].name in ('staffLine', 'staffSpace')]
                    # (out of the staff the note is told by its ledger lines, that whoever marked the page joined to it, and
                    # not by how far it is: people draw them closer together than the staff's)
                    leger = sorted((abs(height(s, h.cx, n.cy) - 2) for n in of(h, ('legerLine',))), reverse=True)
                    if on: y = round(2 * min(on, key=lambda v: abs(v - y))) / 2
                    elif leger:
                        gap = (leger[0] - leger[-1]) / (len(leger) - 1) if len(leger) > 1 else min(1, max(0.6, leger[0] - 2))
                        n = len(leger) + (0.5 if (abs(y - 2) - leger[0]) / gap > 0.25 else 0)
                        y = -n if y < 2 else 4 + n
                    else: y = round(2 * y) / 2
                    ys.append(y)
                    signs = of(h, SIGN); d = of(h, ('augmentationDot',))
                    if len(signs) > 1 or len(d) > 1: bad = True
                    acc.append(SIGN[signs[0].name] if signs else None); dots = max(dots, len(d))
                    for n in [h] + signs + d + of(h, ('legerLine',)): use[n.id] = n
                for m in marks.values(): use[m.id] = m
                if stem is not None: use[key] = stem
                truth.append({'type': 'note', 'x': float(np.mean([h.cx for h in hs])), 'heads': ys, 'acc': acc, 'base': base, 'dots': dots, 'beam': beams, 'ids': [h.id for h in hs]})
            for r in rests:
                d = of(r, ('augmentationDot',)); use[r.id] = r
                for n in d: use[n.id] = n
                truth.append({'type': 'rest', 'x': r.cx, 'base': REST[r.name], 'dots': len(d), 'ids': [r.id]})
            # A beam or a flag shared with notes of another measure or staff
            ids = {i for t in truth for i in t['ids']}
            for n in use.values():
                if n.name == 'beam' and any(i in nodes and nodes[i].name in HEAD and i not in ids for i in into[n.id]): bad = True
            if any(n.name in ('noteheadFullSmall', 'noteheadHalfSmall') and a < n.cx < b and -4 < height(s, n.cx, n.cy) < 8 for n in nodes.values()): bad = True
            if bad: continue
            truth.sort(key=lambda t: t['x'])
            arcs = []
            for n in nodes.values():
                if n.name not in ('slur', 'tie'): continue
                who_ = [i for i in into[n.id] if i in nodes and nodes[i].name in HEAD]
                if not who_ or any(i not in ids for i in who_): continue
                held = sorted({k for k, t in enumerate(truth) for i in who_ if i in t['ids']})
                if len(held) < 2: continue
                use[n.id] = n; arcs.append({'kind': n.name, 'from': held[0], 'to': held[-1]})
            def to(p):
                return [[round((x - a) / space, 3), round(float(height(s, x, y)), 3)] for x, y in p]
            strokes = [{'of': n.name, 'id': n.id, 'box': sum(to([(n.left, n.top), (n.left + n.w, n.top + n.h)]), []), 'pts': to(p)} for n in sorted(use.values(), key=lambda n: (n.left, n.id)) for p in lines(n)]
            two = any(abs(p['x'] - q['x']) < 0.8 * space for i, p in enumerate(truth) for q in truth[i + 1:])
            links = [[n.id, o] for n in use.values() for o in n.out if o in use]
            for t in truth: t['x'] = round((t['x'] - a) / space, 3)
            out.append({'who': who, 'page': number, 'staff': s['id'], 'at': int(a), 'voices': 2 if two else 1, 'truth': truth, 'arcs': arcs, 'links': links, 'strokes': strokes})
    return out


if __name__ == '__main__':
    src, dst = sys.argv[1:3]
    os.makedirs(dst, exist_ok=True)
    files = sorted(os.path.join(src, f) for f in os.listdir(src) if f.endswith('.xml'))
    with ProcessPoolExecutor(4) as pool: every = [m for p in pool.map(page, files) for m in p]
    for name, odd in (('odd', 1), ('even', 0)):
        got = [m for m in every if m['who'] % 2 == odd]
        json.dump(got, open(os.path.join(dst, name + '.json'), 'w'))
        print(name, len(got), 'measures', sum(len(m['truth']) for m in got), 'items', sum(len(m['arcs']) for m in got), 'arcs', sum(m['voices'] > 1 for m in got), 'of two voices')
