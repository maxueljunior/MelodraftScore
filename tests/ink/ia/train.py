import gc, sys; from net import *
ap=dict(a.split('=') for a in sys.argv[1:]); out=ap['out']; minutes=float(ap.get('min',10)); seed=int(ap.get('seed',0)); D=int(ap.get('d',128)); 
torch.set_num_threads(int(ap.get('threads',1))); random.seed(seed); np.random.seed(seed); torch.manual_seed(seed); R=random.Random(seed)
heldw=[int(v) for v in ap.get('who','').split(',') if v]; heldp=[int(v) for v in ap.get('page','').split(',') if v]
def slim(m):
    # small arrays in place of lists of lists: four of these train at once
    for q in m['strokes']: q['pts']=np.array(q['pts'],np.float32)
    return m
raw=[slim(m) for m in json.load(open(W+'mus/odd.json')) if m['who'] not in heldw and m['page'] not in heldp and m['strokes']]; gc.collect()
pens={k:[[np.array(s,np.float32) for s in d] for d in v] for k,v in json.load(open(W+'dump/'+ap.get('pens','teach')+'.json.pens')).items()}
more={k:[[[np.array(s,np.float32) for s in dr] for dr in v] for v in q.values()] for k,q in json.load(open(W+'teach/'+ap.get('pens','teach')+'.pens.json')).items()}
print(len(raw),'measures',flush=True)
for m in raw: m['high']={i:y for t in m['truth'] if t['type']=='note' for i,y in zip(t['ids'],t['heads'])}; m['kind']='mus'
for k in ('people','hands','homus'):
    q=json.load(open(W+'teach/'+k+(ap.get('set','') if k=='homus' else '')+'.json'))
    for m in q: slim(m); m['kind']=k; m['high']={}
    raw+=q; del q; gc.collect()
# Each measure as symbols, cut where nothing goes across
chunks=[]
for m in raw:
    sym={}
    for s in m['strokes']: sym.setdefault(s['id'],dict(of=s['of'],box=s['box'],st=[]))['st'].append(s['pts'])
    ids=list(sym); root={i:i for i in ids}
    def top(i):
        while root[i]!=i: i=root[i]
        return i
    for a,b in m['links']:
        if a in root and b in root: root[top(a)]=top(b)
    gr={}
    for i in ids: gr.setdefault(top(i),[]).append(i)
    span=sorted((min(sym[i]['box'][0] for i in g),max(sym[i]['box'][2] for i in g),g) for g in gr.values())
    parts=[]
    for a,b,g in span:
        if parts and a<parts[-1][1]: parts[-1][1]=max(b,parts[-1][1]); parts[-1][2]+=g
        else: parts.append([a,b,list(g)])
    chunks.append(dict(who=m['who'],kind=m['kind'],high=m['high'],sym=sym,links=m['links'],parts=parts))
del raw; gc.collect()
bywho={}; kinds={}
for i,c in enumerate(chunks): bywho.setdefault(c['who'],[]).append(i); kinds.setdefault(c['kind'],[]).append(i)
FRESH={'noteheadFull','noteheadHalf','noteheadWhole','restWhole','restHalf'}
BEND={k for k in ROLE if k.startswith(('note','acc','rest','flag'))}-{'restWhole','restHalf'}
def bent(q,am,fr,ph):
    q=np.asarray(q,np.float32)
    if len(q)>8 and R.random()<0.35:
        a=R.uniform(0,0.12); b=R.uniform(0,0.12); q=q[int(a*len(q)):len(q)-int(b*len(q))]
    q=q if len(q)<=40 else resample(q,40)
    return q+am*np.stack([np.sin(fr[0]*q[:,0]+fr[1]*q[:,1]+ph[0])+0.5*np.sin(2*fr[1]*q[:,1]+ph[2]),np.sin(fr[2]*q[:,0]+fr[3]*q[:,1]+ph[1])+0.5*np.sin(2*fr[2]*q[:,0]+ph[3])],1)
more['restHalf']=more['restWhole']
def fresh(of,box):
    # other ways to paint a head, to draw an empty one, and to draw the two rests that are a box
    c0,d0,c1,d1=box; c=np.array([(c0+c1)/2,(d0+d1)/2]); a,b=max(0.3,(c1-c0)/2)*math.exp(R.gauss(0,0.15)),max(0.2,(d1-d0)/2)*math.exp(R.gauss(0,0.15)); way=R.random(); lean=R.uniform(-0.5,0.2); sg=R.choice((-1,1)); fr=R.uniform(0,6.3)
    if of=='noteheadFull':
        if way<0.45:
            t=np.linspace(0,1,40); k=R.uniform(0.1,0.6); rad=k+(1-k)*(t if R.random()<0.5 else 1-t); an=fr+sg*t*R.uniform(1.5,3.6)*6.283; q=np.stack([a*rad*np.cos(an),b*rad*np.sin(an)],1)
        elif way<0.8:
            n=R.randint(4,12); u=np.linspace(-1,1,n); v=np.where(np.arange(n)%2==0,1,-1)*b*np.sqrt(np.clip(1-u*u*0.85,0.05,1)); q=np.stack([a*u,v],1); 
            if R.random()<0.3: q=np.stack([np.where(np.arange(n)%2==0,1,-1)*a*np.sqrt(np.clip(1-u*u*0.85,0.05,1)),b*u],1)
        else: q=np.array([[-a,b*R.uniform(0.3,1)],[0,R.uniform(-0.1,0.1)],[a,-b*R.uniform(0.3,1)]])
    elif of=='noteheadHalf' or of=='noteheadWhole':
        an=fr+sg*np.linspace(0,1,34)*R.uniform(0.85,1.25)*6.283; q=np.stack([a*np.cos(an),b*np.sin(an)],1)
    else:
        h=(d1-d0)/2; h=max(0.12,h); A,B=[-a,-h],[a,-h]; C,D=[a,h],[-a,h]; line=[A,B,C,D,A] if way<0.5 else [D,A,B,C,D] if way<0.7 else []
        if way>=0.35: 
            n=R.randint(3,9); line=line+[[a*(1 if i%2 else -1)*R.uniform(0.8,1),-h+2*h*i/(n-1)] for i in range(n)] if R.random()<0.6 else line+[[-a+2*a*i/(n-1),h*(1 if i%2 else -1)*R.uniform(0.7,1)] for i in range(n)]
        q=resample(np.array(line),40); lean=R.gauss(0,0.05)
    return [np.stack([q[:,0]+0*q[:,1],q[:,1]+lean*0.5*q[:,0]*(b/max(a,0.1))],1)+c]
def place(c,ids,dx,off,out):
    for i in ids:
        s=c['sym'][i]; src=pens.get(PEN.get(s['of'],''))
        if src and R.random()<(0.93 if c['kind']=='mus' else 0.35 if c['kind']!='homus' and not s['of'].startswith('note') else 0):
            by=fresh(s['of'],s['box']) if s['of'].startswith('notehead') and c['kind'] in('people','hands') and R.random()<0.3 else R.choice(R.choice(more[s['of']])) if s['of'] in more and R.random()<0.6 else R.choice(src); al=np.concatenate(by); a,b=al.min(0),al.max(0); c0,d0,c1,d1=s['box']
            k=math.hypot(c1-c0,d1-d0)/max(1,float(np.hypot(*(b-a))))*math.exp(R.gauss(0,0.1)); st=[(q-(a+b)/2)*k+np.array([(c0+c1)/2,(d0+d1)/2]) for q in by]
        else: st=s['st']
        if c['kind'] in('people','hands') and s['of'] in FRESH and R.random()<0.3: st=fresh(s['of'],s['box'])
        elif s['of'] in('restWhole','restHalf') and R.random()<0.3:
            q=R.choice(R.choice(more[s['of']])); al=np.concatenate(q); a,b=al.min(0),al.max(0); c0,d0,c1,d1=s['box']; k=(c1-c0)/max(0.3,float(b[0]-a[0]))
            if (b[1]-a[1])*k<0.9: st=[(u-(a+b)/2)*k+np.array([(c0+c1)/2,(d0+d1)/2]) for u in q]
        j=np.array([R.gauss(0,0.05),R.gauss(0,0.04)]); 
        if s['of'] in('slur','tie'): j=j*3
        sc=np.array([math.exp(R.gauss(0,0.05)),math.exp(R.gauss(0,0.05))]); th=R.gauss(0,0.035); al=np.concatenate(st); ce=(al.min(0)+al.max(0))/2; rot=np.array([[math.cos(th),-math.sin(th)],[math.sin(th),math.cos(th)]])
        if s['of'] in BEND:
            # the same symbol by another hand: wider or taller, turned, bent, cut short
            size=max(0.3,float((al.max(0)-al.min(0)).max())); sc=sc*np.exp([R.gauss(0,0.12),R.gauss(0,0.12)]); th=th+R.gauss(0,0.1); rot=np.array([[math.cos(th),-math.sin(th)],[math.sin(th),math.cos(th)]]); am=size*abs(R.gauss(0,0.05)); fr=[R.uniform(1.5,5)/size for _ in range(4)]; ph=[R.uniform(0,6.3) for _ in range(4)]
            st=[bent(q,am,fr,ph) for q in st]
        for q in st:
            q=((q-ce)*sc)@rot+ce+j+np.array([dx,0]); 
            out.append((off+i,s['of'],q,c['high'].get(i)))
def make():
    kind=R.choices(('mus','people','hands','homus'),(0.42,0.15,0.07,0.36))[0]; c=chunks[R.choice(kinds[kind])]; out=[]; links=list(c['links'])
    u=R.random()
    if u<0.45 or len(c['parts'])<2: place(c,list(c['sym']),0,0,out)
    else:
        # pieces of measures of the same hand, one after the other, so that no page is learnt by heart
        x=0; want=R.randint(2,8); links=[]; off=0
        while want>0:
            q=chunks[R.choice(bywho[c['who']])] if R.random()<0.8 else chunks[R.choice(kinds[kind])]; n=len(q['parts']); a=R.randrange(n); b=min(n,a+R.randint(1,min(4,want))); 
            ps=q['parts'][a:b]; g=[i for p in ps for i in p[2]]; dx=x-ps[0][0]; off+=1000000
            place(q,g,dx,off,out); s=set(g); links+=[(off+i,off+j) for i,j in q['links'] if i in s and j in s]; x=dx+max(p[1] for p in ps)+R.uniform(0.1,1.6); want-=b-a
            if len(out)>70: break
    if R.random()<0.22 and len(out)>3:
        # drawn half way: what comes after some place is not there yet, or a stroke or two are missing
        if R.random()<0.6:
            at=R.uniform(0.15,0.95); xs=sorted(float(o[2][:,0].mean()) for o in out); cut=xs[int(at*(len(xs)-1))]; left=[o for o in out if o[2][:,0].mean()<=cut+0.01 or R.random()<0.04]
        else: left=[o for o in out if R.random()>0.1]
        out=left or out
    if len(out)>60 or not out: return make()
    # the whole hand: size across, lean, a slow bend of the page, tremble
    sx=math.exp(R.gauss(0,0.1)); lean=R.gauss(0,0.05); amp=R.uniform(0,0.12); w1,w2,p1,p2=R.uniform(0.3,1.6),R.uniform(0.3,1.6),R.uniform(0,6),R.uniform(0,6); tr=R.uniform(0,0.03) if R.random()<0.5 else 0
    st=[]
    for _,_,q,_ in out:
        q=resample(q); q=np.stack([q[:,0]*sx+lean*(q[:,1]-2),q[:,1]],1)
        q=q+amp*np.stack([np.sin(w1*q[:,0]+w2*q[:,1]+p1),0.6*np.sin(w2*q[:,0]+w1*q[:,1]+p2)],1)
        if tr: q=q+tr*np.random.randn(*q.shape)
        st.append(q)
    # sometimes a stroke stops short or goes past
    r,p=labels([o[0] for o in out],[o[1] for o in out],links)
    st=np.stack(st).astype(np.float32); hi=np.full(len(out),-100); g={}
    for i,o in enumerate(out):
        if o[1].startswith('notehead'): g.setdefault(o[0],[]).append(i)
    for v in g.values():
        q=st[v].reshape(-1,2); y=(q[:,1].min()+q[:,1].max())/2; w=out[v[0]][3]; hi[v]=1 if w is None else 1+max(-1,min(1,round(2*w)-math.floor(2*y+0.5)))
    return dict(st=st,role=r,pair=p,high=hi)
net=Net(D,n=int(ap.get('n',4))); print(sum(p.numel() for p in net.parameters()),'weights',flush=True)
opt=torch.optim.AdamW(net.parameters(),lr=1e-3,weight_decay=0.02); ema={k:v.clone() for k,v in net.state_dict().items()}
t0=time.time(); step=0; BS=24; tot=[0,0,0,0]
while True:
    fr=(time.time()-t0)/60/minutes
    if fr>=1: break
    for g in opt.param_groups: g['lr']=1.2e-3*min(1,(step+1)/200)*(0.5*(1+math.cos(math.pi*fr))+0.01)
    pool=sorted((make() for _ in range(BS*4)),key=lambda i:len(i['st'])); bs=[pool[i::1][:BS] if 0 else pool[i*BS:(i+1)*BS] for i in range(4)]; R.shuffle(bs)
    for it in bs:
        f,b,s,m,r,t,h=batch(it); lr,lp,lh=net(f,b,s,m)
        l1=F.cross_entropy(lr.reshape(-1,len(ROLES)),r.reshape(-1),ignore_index=-100,label_smoothing=0.02)
        ok=t>=0; l2=F.binary_cross_entropy_with_logits(lp[ok],t[ok],reduction='sum')/m.sum()
        l3=F.cross_entropy(lh.reshape(-1,3),h.reshape(-1),ignore_index=-100) if (h>=0).any() else 0*l1
        loss=l1+0.5*l2+0.3*l3; opt.zero_grad(); loss.backward(); nn.utils.clip_grad_norm_(net.parameters(),1.0); opt.step(); step+=1
        d=min(0.998,step/(step+50)); 
        for k,v in net.state_dict().items(): ema[k].mul_(d).add_(v,alpha=1-d) if v.is_floating_point() else ema[k].copy_(v)
        tot[0]+=float(l1.detach()); tot[1]+=float(l2.detach()); tot[2]+=1; tot[3]+=float(l3.detach())
    if step%400==0: print(step,round((time.time()-t0)/60,1),'role',round(tot[0]/tot[2],4),'pair',round(tot[1]/tot[2],4),'high',round(tot[3]/tot[2],4),flush=True); tot=[0,0,0,0]; torch.save(dict(ema=ema,d=D,n=len(net.l)),out)
torch.save(dict(ema=ema,d=D,n=len(net.l)),out); print('done',step)
