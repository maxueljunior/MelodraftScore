# Acrescenta uma funcao nova a um modelo ja pronto da busca, sem o modelo original (item L49):
#   python acrescenta.py <funcao> <pt|es|fr|de|ja|zh> [saida.bin] [epocas: 4 no portugues com o ingles, 12 nas outras]
# Precisa so de torch e numpy: comeca do proprio leve/src/models/ask-small*.bin. Treina as duas ultimas das 6 camadas e a linha
# nova; as outras funcoes ficam presas ao que o modelo ja respondia (cada frase delas e comparada com a resposta de antes), para
# a funcao nova nao tomar as frases das outras. As frases vem de treino.json (ou o da lingua); as de provas.json nunca entram.
import gzip,json,os,random,re,struct,sys,time,unicodedata
import numpy as np, torch
from torch import nn
from torch.nn import functional as F
AQUI=os.path.dirname(os.path.abspath(__file__)); kind,L=sys.argv[1:3]; s='' if L=='pt' else '-'+L
FILE=os.path.join(AQUI,'../../../leve/src/models/ask-small%s.bin'%s); out=sys.argv[3] if len(sys.argv)>3 else FILE; EPOCAS=int(sys.argv[4]) if len(sys.argv)>4 else 4
random.seed(1);torch.manual_seed(1);torch.set_num_threads(int(os.environ.get('FIOS','4')))
raw=gzip.decompress(open(FILE,'rb').read()); n=struct.unpack('<I',raw[:4])[0]; M=json.loads(raw[4:4+n]); at=(4+n+3)&~3
assert kind not in M['kinds'],'o modelo ja conhece essa funcao'
W={}
for name,shape,t,o in M['tensors']:
    size=int(np.prod(shape)); o+=at
    if t=='q':
        sc=np.frombuffer(raw,np.float32,shape[0],o); W[name]=torch.tensor(np.frombuffer(raw,np.int8,size,o+4*shape[0]).reshape(shape)*sc[:,None])
    else: W[name]=torch.tensor(np.frombuffer(raw,np.float32,size,o).reshape(shape).copy())
    W[name]=W[name].float()
W['h.weight']=torch.cat([W['h.weight'],torch.zeros(1,384)]); W['h.bias']=torch.cat([W['h.bias'],torch.full((1,),-6.)]); kinds=M['kinds']+[kind]; num={k:i for i,k in enumerate(kinds)}; NEW=num[kind]
# os mesmos pedacos de palavra de askModel.ts (cut)
P={p:(i,M['scores'][i]) for i,p in enumerate(M['pieces'])}; big=max(map(len,P)); unk=min(M['scores'])-10
def cut(text):
    t='\u2581'+'\u2581'.join(unicodedata.normalize('NFKC','query: '+text).split()); best=[(0,0,0)]+[(-1e18,0,0)]*len(t)
    for a in range(len(t)):
        for e in range(a+1,min(len(t),a+big)+1):
            p=P.get(t[a:e])
            if p is None and e>a+1: continue
            i,sc=p or (2,unk)
            if best[a][0]+sc>best[e][0]: best[e]=(best[a][0]+sc,a,i)
    ids=[]; a=len(t)
    while a: ids.append(best[a][2]); a=best[a][1]
    return ([0]+ids[::-1]+[1])[:48]
def pad(b):
    m=max(map(len,b)); return torch.tensor([x+[1]*(m-len(x)) for x in b]),torch.tensor([[1.]*len(x)+[0.]*(m-len(x)) for x in b])
E='m.embeddings.'
def norm(w,x,name): return F.layer_norm(x,(384,),w[name+'.weight'],w[name+'.bias'],1e-12)
def dense(w,x,name): return F.linear(x,w[name+'.weight'],w[name+'.bias'])
def layer(w,x,mask,l):
    k=f'm.encoder.layer.{l}.'; B,T,_=x.shape; cab=lambda n:dense(w,x,k+'attention.self.'+n).view(B,T,12,32).transpose(1,2)
    a=F.scaled_dot_product_attention(cab('query'),cab('key'),cab('value'),mask[:,None,None].bool()).transpose(1,2).reshape(B,T,384)
    x=norm(w,x+dense(w,a,k+'attention.output.dense'),k+'attention.output.LayerNorm'); return norm(w,x+dense(w,F.gelu(dense(w,x,k+'intermediate.dense')),k+'output.dense'),k+'output.LayerNorm')
LOW,TOP=range(0,M['layers']-2),range(M['layers']-2,M['layers'])
def low(ids,mask):
    x=norm(W0,W0[E+'word_embeddings.weight'][ids]+W0[E+'position_embeddings.weight'][:ids.shape[1]]+W0[E+'token_type_embeddings.weight'][0],E+'LayerNorm')
    for l in LOW: x=layer(W0,x,mask,l)
    return x
def top(w,x,mask):
    for l in TOP: x=layer(w,x,mask,l)
    return dense(w,(x*mask[...,None]).sum(1)/mask.sum(1,keepdim=True),'h')
W0={k:v.clone() for k,v in W.items()}
G={k:nn.Parameter(v.clone()) for k,v in W.items() if k[:2]=='h.' or any(k.startswith(f'm.encoder.layer.{l}.') for l in TOP)}
suf='' if L=='pt' else '.'+L; ler=lambda f:json.load(open(f'{AQUI}/{f}{suf}.json'))
prova=ler('provas'); fora={p[0].lower() for p in prova}; R=[(t,k) for t,k,_ in ler('treino') if t.lower() not in fora]
ANTES={'pt':['quero ','como eu ','como faço pra ','dá pra ','onde fica ','preciso ','how do i ','i want to ','can i ','where is ','let me '],'es':['quiero ','cómo ','se puede ','dónde está '],'fr':['je veux ','comment ','on peut ','où est '],'de':['ich will ','wie kann ich ','kann man ','wo ist '],'ja':['楽譜で','どうやって'],'zh':['我想','怎么','能不能']}[L]
def rough(t):
    if random.random()<.35: t=random.choice(ANTES)+t
    if random.random()<.5: t=t.lower()
    if random.random()<.3 and L not in('ja','zh'): t=''.join(c for c in unicodedata.normalize('NFD',t) if not unicodedata.combining(c))
    if random.random()<.2 and len(t)>5:
        i=random.randrange(1,len(t)-2); t=t[:i]+t[i+1:] if random.random()<.5 else t[:i]+t[i+1]+t[i]+t[i+2:]
    return t+random.choice('?.!') if random.random()<.15 else t
t0=time.time(); novas=[r for r in R if r[1]==kind]; outras=[r for r in R if r[1]!=kind]; opt=torch.optim.AdamW([{'params':[v for k,v in G.items() if k[0]=='m'],'lr':4e-5},{'params':[G['h.weight'],G['h.bias']],'lr':1e-3}],weight_decay=.01)
N=48; steps=EPOCAS*((len(outras)+3*len(novas))//N+1); sch=torch.optim.lr_scheduler.LambdaLR(opt,lambda i:min(1,(i+1)/20)*max(.02,1-i/steps))
# (a prova: antes e depois, nas frases que ja estavam certas)
def certas(w):
    with torch.no_grad(): return torch.cat([top(w,low(*pad(b)),pad(b)[1]).softmax(-1) for b in [[cut(p[0]) for p in prova[i:i+64]] for i in range(0,len(prova),64)]])
def diz(nome,p):
    v=[(i,q) for i,q in enumerate(prova)]; velha=[i for i,q in v if kind not in q[1].split()]; nova=[i for i,q in v if kind in q[1].split()]; a=p.argmax(-1).tolist()
    print(nome,'velhas 1a',sum(kinds[a[i]] in (prova[i][1] if prova[i][1]!='-' else 'nada').split() for i in velha),'de',len(velha),'| nova>.1 em velhas',sum(float(p[i,NEW])>.1 for i in velha),'| novas 1a',sum(a[i]==NEW for i in nova),'>.7',sum(float(p[i,NEW])>.7 for i in nova),'de',len(nova),round(time.time()-t0),'s',flush=True)
diz('antes',certas(W0))
for ep in range(EPOCAS):
    vez=outras+novas*3; random.shuffle(vez)
    for i in range(0,len(vez),N):
        b=vez[i:i+N]; ids,mask=pad([cut(rough(t)) for t,_ in b]); y=torch.tensor([k==kind for _,k in b]); opt.zero_grad()
        with torch.no_grad(): x=low(ids,mask); z=top(W0,x,mask); q=z.softmax(-1); q[:,NEW]=0.; q/=q.sum(-1,keepdim=True); q[y]=F.one_hot(torch.tensor(NEW),len(kinds)).float()*.95+.05*q[y]
        s_=top(G,x,mask); g=s_.log_softmax(-1); preso=((s_-z)[~y][:,:NEW]**2).mean()
        ((-(q*g).sum(-1)).mean()+5*preso).backward(); nn.utils.clip_grad_norm_(G.values(),1.); opt.step(); sch.step()
    diz(f'epoca {ep+1}',certas({**W0,**G}))
W.update({k:v.detach() for k,v in G.items()})
# o arquivo, como em empacota.py
blob=bytearray(); meta=[]
for name,_,t,_ in M['tensors']:
    v=W[name]
    while len(blob)%4: blob.append(0)
    meta.append([name,list(v.shape),t,len(blob)])
    if t=='q': sc=v.abs().amax(1,keepdim=True).clamp(min=1e-8)/127; blob+=sc[:,0].numpy().tobytes()+(v/sc).round().clamp(-127,127).to(torch.int8).numpy().tobytes()
    else: blob+=v.numpy().tobytes()
M.update(tensors=meta,kinds=kinds); desc=json.dumps(M,ensure_ascii=False,separators=(',',':')).encode(); head=struct.pack('<I',len(desc))+desc; head+=b' '*((4-len(head)%4)%4)
z=gzip.compress(head+bytes(blob),9,mtime=0); open(out,'wb').write(z); print(out,len(z),'bytes')
