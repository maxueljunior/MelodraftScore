import json,sys,numpy as np
# fit.py out.json file:weight ...
R=[]
for a in sys.argv[2:]:
    f,w=a.split(':'); R+=[(r['k'],r['f'],r['y'],float(w)) for r in json.load(open(f))]
out={}
for k in ('item','was','arc'):
    q=[r for r in R if r[0]==k]; X=np.array([r[1] for r in q],float); y=np.array([r[2] for r in q],float); w=np.array([r[3] for r in q]); b=np.zeros(X.shape[1])
    for _ in range(60):
        p=1/(1+np.exp(-X@b)); H=(X*(w*p*(1-p))[:,None]).T@X+0.5*np.eye(len(b)); b+=np.linalg.solve(H,X.T@(w*(y-p))-0.5*b)
    p=1/(1+np.exp(-X@b)); out[k]=b.tolist(); print(k,len(y),'right',round(y.mean(),3),[(t,round(float((p>t).mean()),3),round(float(y[p>t].mean()),3)) for t in(.3,.5,.6,.7,.8,.9) if (p>t).any()])
json.dump(out,open(sys.argv[1],'w'))
