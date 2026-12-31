"""The weights of leve/src/ink/inkOthers.ts out of what tests/ink/othersFit.ts wrote (numpy, scikit-learn): a few small trees,
checked on people left out of them.
  python3 tests/ink/othersFit.py <rows.json> [trees] [depth] [leve/src/ink/inkOthersTrees.ts]"""
import json, sys
import numpy as np
from sklearn.ensemble import GradientBoostingClassifier

d = json.load(open(sys.argv[1]))
trees, depth = int(sys.argv[2]) if len(sys.argv) > 2 else 60, int(sys.argv[3]) if len(sys.argv) > 3 else 3
every, names = d['rows'], d['looks']
# (the rests taught apart are only for the trees of the rests)
rows = [r for r in every if not r['from'].startswith('rests ')]
X = np.array([r['x'] for r in rows], float); y = np.array([1 - r['good'] for r in rows])
src = np.array([r['from'] for r in rows]); who = np.array([r['who'] for r in rows])
# Each kind counts the same, more or less, however many there are of it
w = np.zeros(len(rows))
# (what is most like something else, and real pages, count more)
MORE = {'homus Quarter-Rest': 2.5, 'homus Whole-Note': 3, 'homus Half-Note': 1.5, 'pages': 2, 'pages alone': 1.5, 'homus one more head': 1.3}
for s in set(src):
    m = src == s
    w[m] = min(3.0, 120 / m.sum()) if y[m][0] else min(3.0, 250 / m.sum())
    w[m] *= MORE.get(s, 1)
w[y == 0] *= w[y == 1].sum() / w[y == 0].sum()
def model(): return GradientBoostingClassifier(n_estimators=trees, max_depth=depth, learning_rate=0.15, subsample=0.7, max_features=0.4, min_samples_leaf=15, random_state=1)
# People apart: the same number never teaches and is asked
fold = (who // 2) % 5
p = np.zeros(len(rows))
for f in range(5):
    m = model(); m.fit(X[fold != f], y[fold != f], w[fold != f]); p[fold == f] = m.decision_function(X[fold == f])
print('rows', len(rows), 'of what is no note', y.sum())
for t in (0, 0.5, 1, 1.5, 2, 2.5, 3):
    print(f'\nabove {t}: asked of the notes {100 * (p[y == 0] > t).mean():.2f}%, caught {100 * (p[y == 1] > t).mean():.1f}%')
    if t in (1.5, 2): print('  ' + ', '.join(f'{s} {100 * (p[src == s] > t).mean():.1f}' for s in sorted(set(src), key=lambda s: (y[src == s][0], s))))
m = model(); m.fit(X, y, w)
imp = sorted(zip(m.feature_importances_, names), reverse=True)[:25]
print('\n' + ', '.join(f'{n} {v:.3f}' for v, n in imp))
# The rests have trees of their own, with many more real rests (what they were asked without need)
r2 = [r for r in every if r['x'][0] == 1]
RX = np.array([r['x'] for r in r2], float); ry = np.array([1 - r['good'] for r in r2]); rs = np.array([r['from'] for r in r2]); rf = (np.array([r['who'] for r in r2]) // 2) % 5
rw = np.zeros(len(r2))
for s in set(rs): rw[rs == s] = min(3.0, (120 if ry[rs == s][0] else 400) / (rs == s).sum())
rw[ry == 0] *= rw[ry == 1].sum() / rw[ry == 0].sum()
def resting(): return GradientBoostingClassifier(n_estimators=60, max_depth=4, learning_rate=0.15, subsample=0.7, max_features=0.4, min_samples_leaf=15, random_state=1)
rp = np.zeros(len(r2))
for f in range(5):
    k = resting(); k.fit(RX[rf != f], ry[rf != f], rw[rf != f]); rp[rf == f] = k.decision_function(RX[rf == f])
for base in (4, 8, 16):
    of = np.round(2 ** RX[:, 1]) == base
    for t in (1.5, 2, 2.5, 3): print(f'rests 1/{base} above {t}: caught {100 * (rp[of & (ry == 1)] > t).mean():.1f}%, asked ' + ', '.join(f'{s} {100 * (rp[of & (rs == s)] > t).mean():.1f}' for s in sorted(set(rs[of & (ry == 0)]))))
k = resting(); k.fit(RX, ry, rw)
if len(sys.argv) > 4:
    def walk(t, i, rate):
        if t.children_left[i] < 0: return [f'{100 * t.value[i][0][0] * rate:.0f}']
        return [f'{t.feature[i]}:{t.threshold[i]:.2f}'] + walk(t, t.children_left[i], rate) + walk(t, t.children_right[i], rate)
    def said(of, name):
        start = float(of.init_.class_prior_[1]); start = np.log(start / (1 - start))
        return f"  {name}: {{\n    start: {start:.2f},\n    trees: [\n" + ''.join(f"      '{' '.join(walk(t.tree_, 0, of.learning_rate))}',\n" for (t,) in of.estimators_) + '    ],\n  },\n'
    with open(sys.argv[4], 'w', newline='\n') as f:
        f.write('// Made by tests/ink/othersFit.py; not to be changed by hand. Each line is a small tree of inkOthers.ts: "which of the looks:how\n// much at the most", then what follows when it is no more, then when it is more; a number alone is what it adds, in hundredths.\n')
        f.write('export const TREES = {\n' + said(m, 'note') + said(k, 'rest') + '};\n')
