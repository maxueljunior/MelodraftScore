"""Item L26h: teaches a small open sentence model (multilingual-e5-small, by Microsoft researchers, MIT) what a phrase asks for.

    python ensina.py <base> teacher.pt 4            the whole model, 12 layers
    python ensina.py <base> student.pt 4 teacher.pt  its first 6 layers, which learn from the phrases and from the teacher
    python exporta.py <base> student.pt ../servico/intent

<base>: the files of huggingface.co/intfloat/multilingual-e5-small. frases.json: phrases by kind, written by a language model as different
people would say them, none from anyone who used the app. Needs torch and transformers; about 15 minutes on 4 cores for each of the two.
What it says is measured only against phrases that are not here (../livres-guarda*.json).
"""
import copy
import json
import os
import random
import re
import sys
import time

import numpy as np
import torch
from torch import nn
from transformers import AutoModel, AutoTokenizer

base, out, epochs = sys.argv[1], sys.argv[2], int(sys.argv[3])
teacher = torch.load(sys.argv[4]) if len(sys.argv) > 4 else None
LAYERS = 6
random.seed(1)
torch.manual_seed(1)

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'frases.json'), encoding='utf-8') as f:
    phrases = json.load(f)
kinds = sorted({kind for one in phrases.values() for kind in one})
# (a phrase that is in two kinds teaches neither)
seen = {}
for one in phrases.values():
    for kind, rows in one.items():
        for text in rows:
            seen.setdefault(re.sub(r'\W+', ' ', text.lower()).strip(), [text, set()])[1].add(kind)
data = [(text, next(iter(those))) for text, those in seen.values() if len(those) == 1]
random.shuffle(data)
hold, data = data[:600], data[600:]


class Net(nn.Module):
    def __init__(self):
        super().__init__()
        self.m = AutoModel.from_pretrained(base)
        self.h = nn.Linear(384, len(kinds))
        self.d = nn.Dropout(.1)

    def forward(self, ids, mask):
        seen = self.m(input_ids=ids, attention_mask=mask)[0]
        return self.h(self.d((seen * mask[..., None]).sum(1) / mask.sum(1, keepdim=True)))


cut = AutoTokenizer.from_pretrained(base)


def pieces(texts):
    one = cut(['query: ' + text for text in texts], padding=True, truncation=True, max_length=64, return_tensors='pt')
    return one['input_ids'], one['attention_mask']


def rough(text):
    """As the recognizer may write it: without capitals or marks"""
    if random.random() < .35:
        text = text.lower()
    return re.sub(r"[^\w' ]+", '', text) if random.random() < .35 else text


net = Net()
if teacher:
    net.load_state_dict(teacher['net'])
    knows = copy.deepcopy(net).eval()
    net.m.encoder.layer = net.m.encoder.layer[:LAYERS]
for one in net.m.embeddings.parameters():
    one.requires_grad = False
number = {kind: i for i, kind in enumerate(kinds)}
many = np.bincount([number[kind] for _, kind in data], minlength=len(kinds))
right = nn.CrossEntropyLoss(weight=torch.tensor((many.sum() / len(kinds) / np.maximum(many, 1)) ** .5, dtype=torch.float32), label_smoothing=.05)
AT_ONCE = 32
steps = epochs * (len(data) // AT_ONCE + 1)
learn = torch.optim.AdamW([{'params': [one for one in net.m.parameters() if one.requires_grad]}, {'params': net.h.parameters()}], weight_decay=.01)
pace = torch.optim.lr_scheduler.OneCycleLR(learn, [8e-5, 2e-3], total_steps=steps + 2, pct_start=.1)
began, step = time.time(), 0
for epoch in range(epochs):
    net.train()
    random.shuffle(data)
    # (phrases of about the same length go together)
    groups = [sorted(data[k:k + AT_ONCE * 16], key=lambda one: len(one[0])) for k in range(0, len(data), AT_ONCE * 16)]
    turns = [group[k:k + AT_ONCE] for group in groups for k in range(0, len(group), AT_ONCE)]
    random.shuffle(turns)
    for turn in turns[:steps - step]:
        step += 1
        learn.zero_grad()
        ids = pieces([rough(text) for text, _ in turn])
        says, want = net(*ids), torch.tensor([number[kind] for _, kind in turn])
        loss = right(says, want)
        if teacher:
            with torch.no_grad():
                told = knows(*ids)
            far = nn.functional.kl_div((says / 2).log_softmax(-1), (told / 2).softmax(-1), reduction='none').sum(-1) * 4
            loss = loss + .5 * (far * (told.argmax(-1) == want)).mean()
        loss.backward()
        nn.utils.clip_grad_norm_(net.parameters(), 1.)
        learn.step()
        pace.step()
        if step % 60 == 0:
            print(step, '/', steps, round(loss.item(), 2), round(time.time() - began), 's', flush=True)
    net.eval()
    with torch.no_grad():
        good = sum(kinds[int(net(*pieces([text])).argmax())] == kind for text, kind in hold)
    # (of the student this says too much: its teacher may have learnt from these)
    print('kept aside:', good, 'of', len(hold), flush=True)
    torch.save({'net': net.state_dict(), 'kinds': kinds, 'layers': LAYERS if teacher else 12}, out)
