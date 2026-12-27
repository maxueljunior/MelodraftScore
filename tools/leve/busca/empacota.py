# Encolhe o modelo da busca para a pagina (item L45): python empacota.py <pasta do multilingual-e5-small> <aluno.pt> <ask-small.bin> [es]
# So os pedacos de palavra que o portugues e o ingles do app usam, 8 bits por numero, e tudo num arquivo:
# gzip de [tamanho da descricao, 4 bytes][descricao em JSON][pesos]. Quem le: leve/src/ask/askModel.ts
import glob,gzip,json,os,re,struct,sys,torch,unicodedata
from transformers import AutoTokenizer
AQUI=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(AQUI+'/../../..'); base,src,out=sys.argv[1:4]; LINGUA=(sys.argv[4:] or [''])[0]
tk=AutoTokenizer.from_pretrained(base); T=torch.load(src); N=T['net']; vocab=json.load(open(base+'/tokenizer.json'))['model']['vocab']
keep=set(); add=lambda t:keep.update(tk(t,add_special_tokens=False)['input_ids'])
for t,_,_ in json.load(open(AQUI+(f'/treino.{LINGUA}.json' if LINGUA else '/treino.json'))):
    for w in (t,t.lower(),t.capitalize(),unicodedata.normalize('NFD',t).encode('ascii','ignore').decode()): add('query: '+w)
assert os.path.exists(ROOT+'/docs/LEVE.md'),'rode de dentro do projeto: as palavras vem dos textos do app'
if LINGUA: # as palavras mais usadas da lingua (pip install wordfreq): so escolhem quais pedacos ficam, a lista nao vai no arquivo
    from wordfreq import top_n_list
    for w in top_n_list(LINGUA,40000):
        for x in (w,unicodedata.normalize('NFD',w).encode('ascii','ignore').decode()): add('query: '+x)
for n in [n for n in glob.glob(ROOT+'/leve/src/locales/*.ts') if LINGUA in os.path.basename(n).split('.')] if LINGUA else glob.glob(ROOT+'/docs/*.md')+glob.glob(ROOT+'/leve/src/i18n/*.*')+glob.glob(ROOT+'/*.md'):
    x=open(n,encoding='utf-8').read()
    for k in range(0,len(x),2000): add(x[k:k+2000])
L=set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789áàâãéêíóôõúüçñÁÀÂÃÉÊÍÓÔÕÚÜÇÑ¿¡"+{"fr":"èùîôûëïÿœæÈÙÎÔÛËÏŒÆ«»’","de":"äöüßÄÖÜ„“’"}.get(LINGUA,"")+",.;:!?'\"-/♯♭ \u2581#%()ºª")
keep.update(i for i,(p,_) in enumerate(vocab) if i>4 and len(p)<=3 and set(p)<=L); 
if LINGUA in ('ja','zh'): # sem espacos entre as palavras: cada letra sozinha tambem fica, e das chinesas so as que essas listas e textos usam
    usa={c for w in top_n_list(LINGUA,40000) for c in w}|{c for r in json.load(open(AQUI+f'/treino.{LINGUA}.json')) for c in r[0]}
    keep.update(i for i,(p,_) in enumerate(vocab) if i>4 and len(p.replace('\u2581',''))==1 and ('\u3000'<=p[-1]<='\u30ff' or p[-1] in usa or p[-1] in '，。？！：；（）「」“”'))
ids=[0,2,3]+sorted(k for k in keep if 4<k<len(vocab))
N['m.embeddings.word_embeddings.weight']=N['m.embeddings.word_embeddings.weight'][ids]; N['m.embeddings.position_embeddings.weight']=N['m.embeddings.position_embeddings.weight'][2:102]
blob=bytearray(); meta=[]
for k,v in N.items():
    if 'pooler' in k or 'position_ids' in k: continue
    m=re.match(r'm\.encoder\.layer\.(\d+)\.',k)
    if m and int(m[1])>=T['layers']: continue
    v=v.float()
    if v.dim()==2 and min(v.shape)>1:
        s=v.abs().amax(1,keepdim=True).clamp(min=1e-8)/127; q=(v/s).round().clamp(-127,127).to(torch.int8)
        while len(blob)%4: blob.append(0)
        meta.append([k,list(v.shape),'q',len(blob)]); blob+=s[:,0].numpy().tobytes()+q.numpy().tobytes()
    else:
        while len(blob)%4: blob.append(0)
        meta.append([k,list(v.shape),'f',len(blob)]); blob+=v.numpy().tobytes()
desc=json.dumps(dict(tensors=meta,kinds=T['kinds'],layers=T['layers'],pieces=[vocab[i][0] for i in ids],scores=[round(float('%.4f'%vocab[i][1]),3) for i in ids]),ensure_ascii=False,separators=(',',':')).encode()
head=struct.pack('<I',len(desc))+desc; head+=b' '*((4-len(head)%4)%4)
z=gzip.compress(head+bytes(blob),9,mtime=0); open(out,'wb').write(z); print(len(ids),'pedacos;',len(z),'bytes')
