import sys; from net import *
c=torch.load(sys.argv[1]); names=[]; out=[]; 
for k,v in c['ema'].items():
    a=v.numpy().astype(np.float32); q=np.abs(a).max(axis=tuple(range(1,a.ndim)),keepdims=True)/127 if a.ndim>1 else None
    if a.ndim>1: names.append([k,list(a.shape),'i8']); out+=[(q+1e-12).astype(np.float32).tobytes(),np.round(a/(q+1e-12)).astype(np.int8).tobytes()]
    else: names.append([k,list(a.shape),'f32']); out.append(a.tobytes())
h=json.dumps(dict(d=c['d'],n=c['n'],t=names)).encode(); h+=b' '*((-len(h))%4)
open(sys.argv[2],'wb').write(np.uint32(len(h)).tobytes()+h+b''.join(out))
