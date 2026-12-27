# Ensina o modelo da busca (item L45): python ensina.py <pasta do multilingual-e5-small> <saida.pt> <epocas> <camadas> [professor.pt] [--lingua es] [--parte ponto.pt]
# Usa treino.json: [frase, funcao, origem], e provas.json para medir a cada epoca. Precisa de torch e transformers. Passo a passo: LEIA.md
# Com --lingua es: usa treino.es.json e provas.es.json; metade das frases em portugues e ingles entra junto, a cada epoca,
# so para ajudar (a lingua nova aprende com elas). --parte: comeca de um modelo ja ensinado, e nao do original.
import copy,json,os,random,re,sys,time,unicodedata
import numpy as np, torch
from torch import nn
from transformers import AutoModel, AutoTokenizer
AQUI=os.path.dirname(os.path.abspath(__file__))
def opcao(nome):
    if nome not in sys.argv: return None
    i=sys.argv.index(nome); v=sys.argv[i+1]; del sys.argv[i:i+2]; return v
LINGUA,PARTE=opcao('--lingua'),opcao('--parte')
base,out,epochs,LAYERS=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]); teacher=torch.load(sys.argv[5]) if len(sys.argv)>5 else None
random.seed(1);torch.manual_seed(1);torch.set_num_threads(4)
R=json.load(open(AQUI+'/treino.json')); kinds=sorted({r[1] for r in R}); num={k:i for i,k in enumerate(kinds)}
# (as guardadas: as frases da prova "val", que nunca entram no treino)
val={p[0] for p in json.load(open(AQUI+'/provas.json')) if p[2]=='val'}; hold=[r for r in R if r[0] in val and r[1]!='nada' and r[2]=='meu']; hs=val; data=[(r[0],r[1]) for r in R if r[0] not in hs]
SO=set(); outras=[]
if LINGUA:
    outras=data; Q=json.load(open(AQUI+f'/treino.{LINGUA}.json')); data=[(r[0],r[1]) for r in Q]; SO={r[0] for r in Q}
    prova=json.load(open(AQUI+f'/provas.{LINGUA}.json')); assert not SO&{p[0] for p in prova},'uma frase de prova esta no treino'
    hold=[(p[0],p[1].split()[0]) for p in prova if p[2]=='val' and p[1]!='-']
PT=['quero ','como faço pra ','como eu ','preciso ','onde fica ','dá pra ','queria ','tem como ','me ajuda a ','como ','onde ','pode ','vou ','eu quero ']
ANTES={'es':['quiero ','cómo hago para ','cómo ','necesito ','dónde está ','se puede ','quisiera ','hay forma de ','ayúdame a ','dónde ','puedo ','voy a ','me gustaría ','tengo que '],
 'fr':['je veux ','comment ','comment faire pour ','comment je fais pour ',"j'ai besoin de ",'où est ','est-ce que je peux ','je voudrais ','aide-moi à ','où ','je dois ',"j'aimerais ",'on peut ','il faut '],
 'de':['ich will ','ich möchte ','wie kann ich ','wie ','wo ist ','kann man ','ich brauche ','ich muss ','hilf mir ','wo ','wie geht ','bitte ','ich würde gern ','geht das: '],
 'ja':['どうやって','楽譜で','すみません、','ここで','あの、','曲の中で'],
 'zh':['我想','怎么','怎么才能','我需要','请问怎么','能不能','帮我','哪里可以','我要','可以']}.get(LINGUA)
# (o japones pede no fim da frase, nao no comeco; e nem ele nem o chines tem acento para tirar)
DEPOIS={'ja':['の方法','はどこ','はどうやって','を教えて','のやり方','したい','には','をしたい','の使い方','はどうする','はできますか'],'zh':['在哪里','怎么弄','的方法','可以吗','怎么做']}.get(LINGUA)
FAVOR={'es':' por favor','fr':" s'il vous plaît",'de':' bitte','ja':'お願いします','zh':'，谢谢'}.get(LINGUA)
EN=['how do i ','i want to ','i need to ','where is ','can i ','how to ','please ','is there a way to ','let me ','i would like to ']
en=re.compile(r"\b(the|a|an|to|of|my|on|in|and|for|note|notes|with|this|it|up|over|bar|bars|score|song|make|add|put)\b")
def rough(t):
    propria=t in SO
    if propria and DEPOIS and random.random()<.3: t+=random.choice(DEPOIS)
    elif random.random()<.35: t=(random.choice(ANTES if propria else EN if en.search(t.lower()) and not re.search('[ãçáéíóúâêô]',t) else PT))+t
    if random.random()<.5: t=t.lower()
    if random.random()<.3 and not (propria and DEPOIS): t=unicodedata.normalize('NFD',t).encode('ascii','ignore').decode() or t
    if random.random()<.2 and len(t)>5:
        i=random.randrange(1,len(t)-2); r=random.random(); t=t[:i]+t[i+1:] if r<.4 else t[:i]+t[i+1]+t[i]+t[i+2:] if r<.8 else t[:i]+t[i]+t[i:]
    if random.random()<.15: t+=random.choice(['?','.',FAVOR if propria else ' por favor' if not en.search(t) else ' please','!'])
    return t
class Net(nn.Module):
    def __init__(s):
        super().__init__(); s.m=AutoModel.from_pretrained(base,attn_implementation='eager'); s.h=nn.Linear(384,len(kinds)); s.d=nn.Dropout(.1)
    def forward(s,ids,mask):
        x=s.m(input_ids=ids,attention_mask=mask)[0]; return s.h(s.d((x*mask[...,None]).sum(1)/mask.sum(1,keepdim=True)))
tk=AutoTokenizer.from_pretrained(base)
def pieces(ts):
    o=tk(['query: '+t for t in ts],padding=True,truncation=True,max_length=48,return_tensors='pt'); return o['input_ids'],o['attention_mask']
net=Net()
if PARTE: net.load_state_dict(torch.load(PARTE)['net'])
if teacher:
    net.load_state_dict(teacher['net']); knows=copy.deepcopy(net).eval()
if LAYERS<12: net.m.encoder.layer=net.m.encoder.layer[:LAYERS]
for p in net.m.embeddings.parameters(): p.requires_grad=False
many=np.bincount([num[k] for _,k in data],minlength=len(kinds)); w=torch.tensor((many.sum()/len(kinds)/np.maximum(many,1))**.5,dtype=torch.float32)
CE=nn.CrossEntropyLoss(weight=w,label_smoothing=.05); N=32; total=len(data)+len(outras)//2; steps=epochs*(total//N+1)
opt=torch.optim.AdamW([{'params':[p for p in net.m.parameters() if p.requires_grad]},{'params':net.h.parameters()}],weight_decay=.01)
sch=torch.optim.lr_scheduler.OneCycleLR(opt,[1.2e-4,3e-3],total_steps=steps+2,pct_start=.1); t0=time.time(); step=0
def ver():
    net.eval()
    with torch.no_grad(): r=net(*pieces([h[0] for h in hold])).topk(4,-1).indices
    net.train(); return sum(num[h[1]]==int(a[0]) for h,a in zip(hold,r)),sum(num[h[1]] in a.tolist() for h,a in zip(hold,r))
for ep in range(epochs):
    net.train(); vez=data+random.sample(outras,len(outras)//2); random.shuffle(vez)
    for k in range(0,len(vez),N):
        b=vez[k:k+N]; step+=1; opt.zero_grad(); ids=pieces([rough(t) for t,_ in b]); y=torch.tensor([num[c] for _,c in b]); o=net(*ids); L=CE(o,y)
        if teacher:
            with torch.no_grad(): q=knows(*ids)
            L=L+.5*(nn.functional.kl_div((o/2).log_softmax(-1),(q/2).softmax(-1),reduction='none').sum(-1)*4*(q.argmax(-1)==y)).mean()
        L.backward(); nn.utils.clip_grad_norm_(net.parameters(),1.); opt.step(); sch.step()
    print('epoca',ep+1,'de',epochs,'erro',round(L.item(),2),'guardadas 1a/4:',*ver(),'de',len(hold),round(time.time()-t0),'s',flush=True)
torch.save({'net':net.state_dict(),'kinds':kinds,'layers':LAYERS},out)
