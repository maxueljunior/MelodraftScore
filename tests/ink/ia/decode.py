"""Items from what the model says; each with how sure it is"""
import sys; from net import *
SIGN={'sharp','flat','natural','sharp2'}; REST={'r1':1,'r2':2,'r4':4,'r8':8,'r16':16,'r32':32}; HEADS={'full','half','whole'}
def cls(r): return 'head' if r in HEADS else r
def decode(m,p):
    st=m['strokes']; k=len(st); role=np.array(p['role']); same=np.array(p['same']); link=np.array(p['link'])
    # strokes of one symbol first, then its role from all of them together
    root=list(range(k))
    def top(i):
        while root[i]!=i: i=root[i]
        return i
    grp={i:[i] for i in range(k)}
    lg=np.log(np.clip(same,1e-4,1-1e-4)/(1-np.clip(same,1e-4,1-1e-4)))
    pairs=sorted(((same[i,j],i,j) for i in range(k) for j in range(i) if same[i,j]>0.5),reverse=True)
    for _,i,j in pairs:
        a,b=top(i),top(j)
        if a==b: continue
        if np.mean([lg[x,y] for x in grp[a] for y in grp[b]])>0: root[b]=a; grp[a]+=grp.pop(b)
    lr=np.log(np.clip(role,1e-4,1)); S=[]
    for a,g in grp.items():
        v=lr[g].sum(0); q=np.exp(v-v.max()); q/=q.sum(); r=ROLES[int(q.argmax())]
        pts=np.concatenate([np.array(st[i]['pts']) for i in g]); lo,hi=pts.min(0),pts.max(0)
        inn=min([max(same[i,j] for j in g if j!=i) for i in g]) if len(g)>1 else 1; out=max([same[i,j] for i in g for j in range(k) if j not in g] or [0])
        S.append(dict(g=g,r=r,c=cls(r),p=float(q.max())*0+float(np.mean([role[i,IX[r]] for i in g])),lo=lo,hi=hi,x=(lo[0]+hi[0])/2,y=(lo[1]+hi[1])/2,sep=min(inn,1-out)))
    lk=lambda a,b:float(np.mean([link[i,j] for i in a['g'] for j in b['g']]))
    H=[s for s in S if s['c']=='head']; items=[]; high=np.array(p['high'])
    for h in H:
        v=high[h['g']].mean(0); d=int(v.argmax()); h['y']=math.floor(2*h['y']+0.5)/2+(d-1)/2; h['hs']=float(v[d])
    margin=lambda v:abs(v-0.5)*2
    stems=[s for s in S if s['r']=='stem']; own={}
    for h in H:
        if h['r']=='whole': h['sure']=min(h['p'],h['sep']); own[id(h)]=None; continue
        ls=sorted(((lk(h,s),n) for n,s in enumerate(stems)),reverse=True)
        if ls and ls[0][0]>0.3: own[id(h)]=ls[0][1]; h['sure']=min(h['p'],h['sep'],ls[0][0],1-(ls[1][0] if len(ls)>1 else 0))
        else: own[id(h)]=None; h['sure']=0
    notes=[]
    for n,s in enumerate(stems):
        hs=[h for h in H if own[id(h)]==n]
        if hs: notes.append((hs,s))
    notes+=[([h],None) for h in H if own[id(h)] is None]
    ev=[]
    for hs,s in notes:
        sure=[h['sure'] for h in hs]+[h['hs'] for h in hs]; 
        if s is not None: sure+=[s['p'],s['sep']]
        rp={r:sum(np.log(max(1e-4,np.mean([role[i,IX[r]] for i in h['g']]))) for h in hs) for r in HEADS}; r=max(rp,key=rp.get); n=0; marks=[]
        for q in S:
            if q['r'] in('beam','flag'):
                v=float(np.mean([lk(h,q) for h in hs])); 
                if v>0.5: n+=1; marks.append(q); sure+=[v,q['p'],q['sep']]
                else: sure.append(1-v)
        if n: r='full'
        base={'whole':1,'half':2,'full':4*2**min(n,3)}[r]
        if n==0: sure.append(float(np.exp(rp[r])/sum(np.exp(v) for v in rp.values())))
        hs.sort(key=lambda h:h['y'])
        ev.append(dict(type='note',x=float(np.mean([h['x'] for h in hs])),hs=hs,heads=[float(h['y']) for h in hs],acc=[None]*len(hs),base=base,dots=0,sure=sure,strokes=sorted({i for q in hs+marks+([s] if s else []) for i in q['g']})))
    for s in S:
        if s['r'] in REST: ev.append(dict(type='rest',x=float(s['x']),hs=[s],heads=[],acc=[],base=REST[s['r']],dots=0,sure=[s['p'],s['sep']],strokes=list(s['g'])))
    for s in S:
        if s['r'] in SIGN:
            c=sorted(((lk(h,s),n,j) for n,e in enumerate(ev) if e['type']=='note' for j,h in enumerate(e['hs'])),reverse=True)
            if c and c[0][0]>0.2: e=ev[c[0][1]]; e['sure']+=[c[0][0],s['p'],s['sep'],1-(c[1][0] if len(c)>1 else 0)]; e['strokes']=sorted({*e['strokes'],*s['g']}); e['acc'][c[0][2]]=s['r']
        if s['r']=='dot':
            c=sorted(((max(lk(h,s) for h in e['hs']),n) for n,e in enumerate(ev)),reverse=True)
            if c and c[0][0]>0.2: e=ev[c[0][1]]; e['dots']=1; e['sure']+=[c[0][0],s['p']]; e['strokes']=sorted({*e['strokes'],*s['g']})
    ev.sort(key=lambda e:e['x']); arcs=[]
    for s in S:
        if s['r']=='arc':
            v=[max(lk(h,s) for h in e['hs']) if e['type']=='note' else 0 for e in ev]; on=[i for i,q in enumerate(v) if q>0.5]
            if len(on)>1: arcs.append(dict(**{'from':on[0],'to':on[-1]},sure=[v[on[0]],v[on[-1]],s['p'],1-max([q for i,q in enumerate(v) if i not in(on[0],on[-1]) and (i<on[0] or i>on[-1])] or [0])],strokes=s['g']))
            else: arcs.append(dict(**{'from':-1,'to':-1},sure=[0],strokes=s['g']))
    for e in ev+arcs: e['strokes']=sorted({st[i].get('from',i) for i in e['strokes']})
    for e in ev: e.pop('hs'); e['sure']=[round(float(v),4) for v in e['sure']]
    for a in arcs: a['sure']=[round(float(v),4) for v in a['sure']]
    return dict(items=ev,arcs=arcs)
if __name__=='__main__':
    ms=json.load(open(sys.argv[1])); P=json.load(open(sys.argv[2]))
    json.dump({i:decode(ms[int(i)],p) for i,p in P.items()},open(sys.argv[3],'w'))
