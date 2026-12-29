"""A small AI that says what each stroke of a measure is and which strokes go together."""
import json, math, os, random, sys, time
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F
W=os.environ.get('INK_IA','.')+'/'   # the folder of the drawings and of what is made of them, out of the repository
ROLE={'noteheadFull':'full','noteheadHalf':'half','noteheadWhole':'whole','stem':'stem','beam':'beam','flag8thUp':'flag','flag8thDown':'flag','flag16thUp':'flag','flag16thDown':'flag','flag32ndUp':'flag','flag32ndDown':'flag','legerLine':'ledger','augmentationDot':'dot','accidentalSharp':'sharp','accidentalFlat':'flat','accidentalNatural':'natural','accidentalDoubleSharp':'sharp2','restWhole':'r1','restHalf':'r2','restQuarter':'r4','rest8th':'r8','rest16th':'r16','rest32nd':'r32','slur':'arc','tie':'arc'}
ROLES=['stem','full','half','whole','beam','flag','ledger','dot','sharp','flat','natural','sharp2','r1','r2','r4','r8','r16','r32','arc']
IX={r:i for i,r in enumerate(ROLES)}
PEN={'accidentalSharp':'Sharp','accidentalFlat':'Flat','accidentalNatural':'Natural','accidentalDoubleSharp':'Double-Sharp','restQuarter':'Quarter-Rest','rest8th':'Eighth-Rest','rest16th':'Sixteenth-Rest','rest32nd':'Thirty-Two-Rest','noteheadFull':'Quarter-Note','noteheadHalf':'Half-Note','noteheadWhole':'Whole-Note'}
N=24
def resample(p,n=N):
    p=np.asarray(p,np.float32)
    if len(p)==1: return np.repeat(p,n,0)
    d=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]
    if d[-1]<=1e-6: return np.repeat(p[:1],n,0)
    t=np.linspace(0,d[-1],n); return np.stack([np.interp(t,d,p[:,0]),np.interp(t,d,p[:,1])],1).astype(np.float32)
def feats(st):
    """st: k x N x 2 in spaces, x from anywhere. The order and the way of each stroke are not told"""
    st=st.copy()
    # one way for each stroke: from its left (or higher) end
    a,b=st[:,0],st[:,-1]; turn=(a[:,0]+0.2*a[:,1])>(b[:,0]+0.2*b[:,1]); st[turn]=st[turn,::-1]
    lo,hi=st.min(1),st.max(1); c=(lo+hi)/2; wh=hi-lo
    L=np.hypot(*np.moveaxis(np.diff(st,axis=1),2,0)).sum(1)
    rel=(st-c[:,None])
    big=np.maximum(wh.max(1),0.15)[:,None,None]
    y=c[:,1:2]
    f=np.concatenate([(rel/big).reshape(len(st),-1),np.clip(rel,-3,3).reshape(len(st),-1),
        np.log(wh+0.05),np.log(L+0.05)[:,None],(y-2)/3,np.sin(2*np.pi*y),np.cos(2*np.pi*y),np.sin(np.pi*y),np.cos(np.pi*y),(lo[:,1:2]-2)/4,(hi[:,1:2]-2)/4],1)
    return f.astype(np.float32),np.concatenate([lo,hi],1).astype(np.float32)
NF=N*4+10
def pair(box,st):
    """k x 4 boxes; st k x N x 2 -> k x k x P"""
    lo,hi=box[...,:2],box[...,2:]; c=(lo+hi)/2; wh=hi-lo
    d=c[...,None,:,:]-c[...,:,None,:]
    gap=torch.maximum(lo[...,None,:,:]-hi[...,:,None,:],lo[...,:,None,:]-hi[...,None,:,:])
    k=st.shape[-3]; s=st[...,::2,:]; m=s.shape[-2]
    f=s.reshape(*s.shape[:-3],k*m,2); dd=torch.cdist(f,f).reshape(*s.shape[:-3],k,m,k,m)
    near=dd.amin((-1,-3))
    ends=st[...,[0,-1],:].reshape(*st.shape[:-3],k*2,2)
    e=torch.cdist(ends,f).reshape(*st.shape[:-3],k,2,k,m).amin(-1); e=e.amin(-2)
    sgn=lambda v:torch.sign(v)*torch.log1p(v.abs())
    ex=torch.stack([near,e,e.transpose(-1,-2)],-1)
    return torch.cat([sgn(d),sgn(gap),torch.exp(-ex*2),torch.exp(-ex/1.5),torch.clamp(d/3,-1,1),torch.clamp(gap/1.5,-1,1)],-1)
NP=2+2+3+3+2+2
class Layer(nn.Module):
    def __init__(s,d,h):
        super().__init__(); s.h=h; s.q=nn.Linear(d,3*d); s.o=nn.Linear(d,d); s.b=nn.Sequential(nn.Linear(NP,32),nn.GELU(),nn.Linear(32,h)); s.n1=nn.LayerNorm(d); s.n2=nn.LayerNorm(d); s.f=nn.Sequential(nn.Linear(d,2*d),nn.GELU(),nn.Linear(2*d,d)); s.dr=nn.Dropout(0.1)
    def forward(s,x,p,mask):
        B,K,D=x.shape; q,k,v=s.q(s.n1(x)).view(B,K,3,s.h,D//s.h).permute(2,0,3,1,4)
        a=q@k.transpose(-1,-2)/math.sqrt(D//s.h)+s.b(p).permute(0,3,1,2)
        a=a.masked_fill(~mask[:,None,None],-1e4).softmax(-1)
        x=x+s.dr(s.o((a@v).transpose(1,2).reshape(B,K,D)))
        return x+s.dr(s.f(s.n2(x)))
E=48   # how much of each stroke the pairs are told with
class Net(nn.Module):
    def __init__(s,d=128,h=8,n=4):
        super().__init__(); s.i=nn.Sequential(nn.Linear(NF,2*d),nn.GELU(),nn.Dropout(0.1),nn.Linear(2*d,d)); s.l=nn.ModuleList([Layer(d,h) for _ in range(n)]); s.n=nn.LayerNorm(d)
        s.role=nn.Linear(d,len(ROLES)); s.h=nn.Linear(d,3); s.a=nn.Linear(d,E); s.p=nn.Sequential(nn.Linear(E*2+NP,64),nn.GELU(),nn.Linear(64,48),nn.GELU(),nn.Linear(48,2))
    def forward(s,f,box,st,mask):
        p=pair(box,st); x=s.i(f)
        for l in s.l: x=l(x,p,mask)
        x=s.n(x); a=s.a(x); K=a.shape[1]
        u,v=a[:,:,None].expand(-1,-1,K,-1),a[:,None].expand(-1,K,-1,-1)
        t=s.p(torch.cat([u+v,(u-v).abs(),(p+0*p)],-1)); t=(t+t.transpose(1,2))/2
        return s.role(x),t,s.h(x)   # [same symbol, linked]
def batch(items):
    K=max(len(i['st']) for i in items); B=len(items)
    f=np.zeros((B,K,NF),np.float32); b=np.zeros((B,K,4),np.float32); s=np.zeros((B,K,N,2),np.float32); m=np.zeros((B,K),bool); r=np.full((B,K),-100); t=np.full((B,K,K,2),-1,np.float32); h=np.full((B,K),-100)
    for i,it in enumerate(items):
        k=len(it['st']); f[i,:k],b[i,:k]=feats(it['st']); s[i,:k]=it['st']; m[i,:k]=1
        if 'role' in it: r[i,:k]=it['role']; t[i,:k,:k]=it['pair']; h[i,:k]=it['high']
    return [torch.from_numpy(v) for v in (f,b,s,m,r,t,h)]
def labels(ids,ofs,links):
    r=np.array([IX[ROLE[o]] if o!='?' else -100 for o in ofs]); a=np.array(ids); same=(a[:,None]==a[None]).astype(np.float32); np.fill_diagonal(same,-1)
    L=set(map(tuple,links)); k=len(a); lk=np.zeros((k,k),np.float32)
    for i in range(k):
        for j in range(k):
            if (ids[i],ids[j]) in L or (ids[j],ids[i]) in L: lk[i,j]=1
    np.fill_diagonal(lk,-1)
    q=r<0; same[q]=same[:,q]=lk[q]=lk[:,q]=-1
    return r,np.stack([same,lk],-1)
