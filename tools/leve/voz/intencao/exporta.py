"""Item L26h: the taught model (ensina.py) as the service runs it (../servico/ear.py): only the pieces of words of Portuguese and English, 8
bits, and no other files than its own.

    python exporta.py <base> <model.pt> <folder>
"""
import glob
import json
import os
import re
import sys

import torch
from onnxruntime.quantization import QuantType, quantize_dynamic
from torch import nn
from transformers import AutoModel, AutoTokenizer

base, source, folder = sys.argv[1:4]
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '../../../..')
os.makedirs(folder, exist_ok=True)
cut = AutoTokenizer.from_pretrained(base)
taught = torch.load(source)
with open(f'{base}/tokenizer.json', encoding='utf-8') as f:
    vocab = json.load(f)['model']['vocab']

# The pieces of the phrases, as they are and as the recognizer may write them; those of the app's own words and guides; and each short one
keep = set()
with open(f'{HERE}/frases.json', encoding='utf-8') as f:
    for one in json.load(f).values():
        for rows in one.values():
            for text in rows:
                for way in (text, text.lower(), re.sub(r"[^\w' ]+", '', text), text.capitalize()):
                    keep.update(cut('query: ' + way, add_special_tokens=False)['input_ids'])
for name in glob.glob(f'{ROOT}/docs/*.md') + glob.glob(f'{ROOT}/leve/src/i18n/*.*') + glob.glob(f'{ROOT}/*.md'):
    with open(name, encoding='utf-8') as f:
        text = f.read()
    for k in range(0, len(text), 2000):
        keep.update(cut(text[k:k + 2000], add_special_tokens=False)['input_ids'])
letters = set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789áàâãéêíóôõúüçÁÀÂÃÉÊÍÓÔÕÚÜÇ,.;:!?'\"-/♯♭ \u2581#%()ºª")
keep.update(i for i, (piece, _) in enumerate(vocab) if i > 4 and len(piece) <= 3 and set(piece) <= letters)
# (what begins a phrase, what ends it, and what is in no piece)
ids = [0, 2, 3] + sorted(k for k in keep if 4 < k < len(vocab))


def of(weights, rows):
    one = nn.Embedding(len(rows), 384)
    one.weight.data = weights[rows].clone()
    return one


class Out(nn.Module):
    def __init__(self):
        super().__init__()
        self.m = AutoModel.from_pretrained(base, attn_implementation='eager')
        self.m.encoder.layer = self.m.encoder.layer[:taught['layers']]
        self.h = nn.Linear(384, len(taught['kinds']))
        self.load_state_dict(taught['net'])
        seen = self.m.embeddings
        seen.word_embeddings = of(seen.word_embeddings.weight.data, torch.tensor(ids))
        seen.position_embeddings = of(seen.position_embeddings.weight.data, torch.arange(2, 102))

    def forward(self, ids):
        seen, at = self.m.embeddings, torch.arange(ids.shape[1])[None]
        x = seen.LayerNorm(seen.word_embeddings(ids) + seen.position_embeddings(at) + seen.token_type_embeddings(torch.zeros_like(at)))
        for layer in self.m.encoder.layer:
            x = layer(x)
            x = x[0] if isinstance(x, tuple) else x
        return self.h(x.mean(1))


whole = f'{folder}/full.onnx'
torch.onnx.export(Out().eval(), (torch.randint(3, len(ids), (1, 12)),), whole, input_names=['ids'], output_names=['kinds'], dynamic_axes={'ids': {1: 'n'}}, opset_version=17, dynamo=False)
quantize_dynamic(whole, f'{folder}/intent.int8.onnx', weight_type=QuantType.QInt8, per_channel=True, op_types_to_quantize=['MatMul', 'Gather'])
os.remove(whole)
with open(f'{folder}/kinds.txt', 'w', encoding='utf-8') as f:
    f.write('\n'.join(taught['kinds']) + '\n')
with open(f'{folder}/pieces.txt', 'w', encoding='utf-8') as f:
    f.writelines(f'{vocab[i][0]}\t{vocab[i][1]:.4f}\n' for i in ids)
print(len(ids), 'pieces;', *(f'{name} {os.path.getsize(f"{folder}/{name}") / 1e6:.1f} MB' for name in sorted(os.listdir(folder))))
