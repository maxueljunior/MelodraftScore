"""predict.py measures.json out.json model.pt[,model.pt] [who=..]: roles and pairs of each stroke"""
import sys; from net import *
torch.set_num_threads(1)
ms=json.load(open(sys.argv[1])); nets=[]
who=[int(v) for a in sys.argv if a.startswith('who=') for v in a[4:].split(',')]
page=[int(v) for a in sys.argv if a.startswith('page=') for v in a[5:].split(',')]
for p in sys.argv[3].split(','):
    c=torch.load(p); n=Net(c['d'],n=c['n']); n.load_state_dict(c['ema']); n.eval(); nets.append(n)
out={}; ix=[i for i,m in enumerate(ms) if m['voices']==1 and m['strokes'] and (not who or m['who'] in who) and (not page or m['page'] in page)]
ix.sort(key=lambda i:len(ms[i]['strokes']))
with torch.no_grad():
    for a in range(0,len(ix),24):
        g=ix[a:a+24]; its=[dict(st=np.stack([resample(s['pts']) for s in ms[i]['strokes']])) for i in g]
        f,b,s,m,*_=batch(its); R=P=H=0
        for n in nets: r,p,h=n(f,b,s,m); H=H+h.softmax(-1)/len(nets); R=R+r.softmax(-1)/len(nets); P=P+p.sigmoid()/len(nets)
        for q,i in enumerate(g):
            k=len(ms[i]['strokes']); out[i]=dict(high=np.round(H[q,:k].numpy(),3).tolist(),role=np.round(R[q,:k].numpy(),4).tolist(),same=np.round(P[q,:k,:k,0].numpy(),3).tolist(),link=np.round(P[q,:k,:k,1].numpy(),3).tolist())
json.dump(out,open(sys.argv[2],'w'))
