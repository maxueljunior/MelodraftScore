# Item L40: STARS (Guo et al., 2025; code MIT, weights without a license: docs/LEVE-REGISTRO.md, L40) for the comparison
# with Basic Pitch (l40_voz.py). It cannot listen alone: it is told the words that are sung, and it knows only English
# and Chinese. Here it gets vocadito's own lyrics, for the English tracks: more than the Converter ever has.
# It is its `inference/stars.py` with the bilingual weights and its defaults, on the processor (as l40_rosvot.py).
#   cd <STARS's source, with checkpoints/>; PYTHONPATH=. python l40_stars.py <vocadito> <out folder>
import csv
import json
import os
import re
import sys
import time

import pretty_midi
import torch

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'servico'))
import basicpitch_run  # noqa: E402

folder, out = sys.argv[1], os.path.abspath(sys.argv[2])
torch.set_num_threads(2)
load = torch.load
torch.load = lambda *a, **k: load(*a, **{**k, 'weights_only': True})
sounds = {}
for line in open('mfa_dict/english_mfa.dict', encoding='utf-8'):
    parts = line.split()
    sounds.setdefault(parts[0].lower(), [p for p in parts[1:] if not re.fullmatch(r'[0-9.]+', p)])
code = open('inference/stars.py', encoding='utf-8').read()
for before, after in (('torch.device(f"cuda:{int(rank)}")', "torch.device('cpu')"), ('move_to_cuda(batch, int(rank))', 'batch')):
    assert code.count(before) == 1, before
    code = code.replace(before, after)
stars = {'__name__': 'stars'}
exec(compile(code, 'inference/stars.py', 'exec'), stars)
os.makedirs(out, exist_ok=True)
for row in csv.DictReader(open(os.path.join(folder, 'vocadito_metadata.csv'), encoding='utf-8')):
    if row['language'] != 'English':
        continue
    name = f"vocadito_{row['track_id']}"
    text = open(os.path.join(folder, 'Annotations', 'Lyrics', f'{name}_lyrics.txt'), encoding='utf-8', errors='replace').read()
    words, ph, of = [], [], []
    for word in re.findall(r"[a-z']+", text.lower().replace('\u2019', "'")):
        found = sounds.get(word) or sounds.get(word.strip("'")) or sounds.get(word.rstrip("'") + 'g')
        if not found:
            print(name, 'no sounds for', word)
            continue
        of += [len(words)] * len(found)
        ph += found
        words.append(word)
    work = f'/tmp/stars/{name}'
    os.makedirs(work, exist_ok=True)
    audio = os.path.join(folder, 'Audio', f'{name}.wav')
    json.dump([{'item_name': name, 'wav_fn': audio, 'word': words, 'ph': ph, 'ph2words': of}], open(f'{work}/meta.json', 'w'))
    sys.argv = ['stars.py', '-o', work, '--metadata', f'{work}/meta.json', '--config', 'configs/stars_bilingual.yaml', '--phset',
                'chinese_and_english_phone_set.json', '--ckpt', 'checkpoints/stars_bilingual/model_ckpt_steps_300000.ckpt', '--ds_workers', '0']
    t = time.time()
    try:
        stars['AlignInfer'](num_gpus=1).run()
    except Exception as e:  # noqa: BLE001 (one track that fails is told, and the others go on)
        print(name, 'FAILED', type(e).__name__, e, flush=True)
        continue
    path = f'{work}/midi/{name}[P].mid'
    notes = sorted((n.start, n.end, n.pitch, 0.6) for i in pretty_midi.PrettyMIDI(path).instruments for n in i.notes) if os.path.exists(path) else []
    basicpitch_run.write_midi(notes, os.path.join(out, f'{name}.mid'))
    print(name, len(words), 'words', len(notes), 'notes', round(time.time() - t, 1), 's', flush=True)
