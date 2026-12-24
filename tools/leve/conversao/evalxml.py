import sys, json, zipfile, collections, xml.etree.ElementTree as ET
STEP = {'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def load(path):
    if path.endswith('.mxl'):
        z = zipfile.ZipFile(path)
        name = [n for n in z.namelist() if n.endswith('.xml') and not n.startswith('META-INF')][0]
        data = z.read(name)
    else:
        data = open(path,'rb').read()
    root = ET.fromstring(data)
    for el in root.iter():
        if '}' in el.tag: el.tag = el.tag.split('}',1)[1]
    return root
def hidden(root):
    # L23d: measures which aren't on the page (in every part, only notes and rests with print-object="no"), as the
    # 1-beat measure before the intro of All_Dudes: a reader of the page can't count them, so they don't count.
    parts = [p.findall('measure') for p in root.findall('part')]
    out = set()
    for i in range(max((len(ms) for ms in parts), default=0)):
        notes = [n for ms in parts if i < len(ms) for n in ms[i].iter('note')]
        if notes and all(n.get('print-object') == 'no' for n in notes): out.add(i)
    return out
def measures(root):
    out = collections.defaultdict(lambda: (collections.Counter(), collections.Counter()))
    nmeas = 0
    skip = hidden(root)
    for part in root.findall('part'):
        div = 1
        ms = part.findall('measure'); nmeas = max(nmeas, len(ms) - len([k for k in skip if k < len(ms)]))
        i = -1
        for k, m in enumerate(ms):
            for a in m.iter('attributes'):
                d = a.find('divisions')
                if d is not None: div = float(d.text)
            if k in skip: continue
            i += 1
            for n in m.iter('note'):
                if n.find('grace') is not None or n.find('rest') is not None: continue
                p = n.find('pitch')
                if p is None: continue
                midi = 12*(int(p.find('octave').text)+1) + STEP[p.find('step').text] + int(float(p.findtext('alter','0')))
                dur = n.findtext('duration')
                q = round(float(dur)/div, 3) if dur else 0
                out[i][0][midi] += 1; out[i][1][(midi,q)] += 1
    return out, nmeas
def f1(ref, est):
    tp = sum((ref & est).values()); r = sum(ref.values()); e = sum(est.values())
    P = tp/e if e else 0; R = tp/r if r else 0
    return P, R, (2*P*R/(P+R) if P+R else 0)
ref, rn = measures(load(sys.argv[1])); est, en = measures(load(sys.argv[2]))
def tot(k, aligned):
    if aligned:
        rc = collections.Counter(); ec = collections.Counter()
        for i in set(ref)|set(est):
            rc += collections.Counter({(i,)+(x if isinstance(x,tuple) else (x,)): c for x,c in ref[i][k].items()})
            ec += collections.Counter({(i,)+(x if isinstance(x,tuple) else (x,)): c for x,c in est[i][k].items()})
        return f1(rc, ec)
    rc = sum((ref[i][k] for i in ref), collections.Counter()); ec = sum((est[i][k] for i in est), collections.Counter())
    return f1(rc, ec)
res = {"ref_measures": rn, "est_measures": en,
       "ref_notes": sum(sum(v[0].values()) for v in ref.values()), "est_notes": sum(sum(v[0].values()) for v in est.values())}
for name,k,al in [("pitch_F1_by_measure",0,True),("pitch+dur_F1_by_measure",1,True),("pitch_F1_whole",0,False)]:
    P,R,F = tot(k,al); res[name] = round(F,3)
print(json.dumps(res))
