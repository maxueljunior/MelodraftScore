"""Item L26a1c (voice dictation, disposable branch): the same recordings heard by a general AI model in the cloud, told that
it hears a person dictating music and which words they use. The most a paid service can do, to weigh against what runs on
the device. The key is not here: the network proxy of the session adds it.

    python ouvir_nuvem.py <pt|en> <model> <index.json> <out.json>        env SO=regex on the file name, PASSO=seconds between requests"""
import base64, json, os, re, sys, time, urllib.request

lang, model, index, out = sys.argv[1:5]
ONLY = re.compile(os.environ.get('SO', '.'))
ASK = dict(
    pt="""Você ouve uma pessoa ditando música em português do Brasil para alguém que escreve a partitura. Escreva exatamente o que ela disse, em palavras minúsculas, sem comentar.
Quase tudo é: notas (dó, ré, mi, fá, sol, lá, si), sustenido, bemol, natural, durações (semibreve, mínima, semínima, colcheia, semicolcheia, pontuada, tercina, "de um tempo", "de meio tempo", "de dois tempos"), pausa, acorde, e pedidos curtos (apaga, desfaz, repete esse compasso, vai pro compasso cinco, toca, espera, continua, uma oitava acima, não, era fá).
"dó" e não "do" ou "dor", "ré" e não "é", "lá" e não "a", "sol" e não "só", "semínima" e não "sem mínima", quando é música. Se não for sobre música, escreva o que foi dito mesmo assim. Se não houver fala, não escreva nada.""",
    en="""You hear a person dictating music in English to someone writing the score. Write exactly what they said, in lower case words, with no comment.
Nearly all of it is: notes (c, d, e, f, g, a, b), sharp, flat, natural, durations (whole, half, quarter, eighth, sixteenth, dotted, triplet, "for one beat", "for two beats"), rest, chord, and short requests (delete that, undo, repeat this measure, go to measure five, play, wait, continue, up an octave, no, f sharp).
Write note names as single letters. If it is not about music, write what was said all the same. If there is no speech, write nothing.""",
)[lang]


def hear(row):
    with open(row['file'], 'rb') as f:
        sound = base64.b64encode(f.read()).decode()
    body = dict(contents=[dict(parts=[dict(text=ASK), dict(inlineData=dict(mimeType='audio/wav', data=sound))])], generationConfig=dict(temperature=0))
    if os.environ.get('PENSAR'):
        body['generationConfig']['thinkingConfig'] = dict(thinkingLevel=os.environ['PENSAR'])
    for wait in (2, 6, 15, 0):
        start = time.time()
        try:
            ask = urllib.request.Request(f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent', json.dumps(body).encode(), {'Content-Type': 'application/json', 'x-goog-api-key': 'placeholder'})
            answer = json.load(urllib.request.urlopen(ask, timeout=60))
            parts = answer['candidates'][0].get('content', {}).get('parts', [])
            use = answer.get('usageMetadata', {})
            return dict(row, heard=[[' '.join(p.get('text', '') for p in parts if not p.get('thought')).strip(), 1]], time=round(time.time() - start, 2), tokens=[use.get('promptTokenCount'), use.get('candidatesTokenCount'), use.get('thoughtsTokenCount')])
        except urllib.error.HTTPError as error:
            said = error.read().decode()[:300]
            if error.code not in (429, 500, 503) or not wait:
                return dict(row, heard=[], error=f'{error.code} {said}')
        except OSError as error:
            said = str(error)
            if not wait:
                return dict(row, heard=[], error=said)
        time.sleep(wait)


rows = [r for r in json.load(open(index)) if ONLY.search(os.path.basename(r['file']))]
# What an earlier run already heard is kept: the free plan takes few requests a minute (PASSO, seconds between them)
kept = {r['file']: r for r in (json.load(open(out)) if os.path.exists(out) else []) if 'error' not in r and isinstance(r['heard'], list)}
done = []
for row in rows:
    if row['file'] in kept:
        done.append(kept[row['file']])
        continue
    start = time.time()
    done.append(hear(row))
    json.dump(done, open(out, 'w'), ensure_ascii=False)
    time.sleep(max(0, float(os.environ.get('PASSO', 4.5)) - (time.time() - start)))
json.dump(done, open(out, 'w'), ensure_ascii=False)
times = sorted(r['time'] for r in done if 'time' in r)
print(model, len(done), 'files', sum('error' in r for r in done), 'errors', next((r['error'] for r in done if 'error' in r), ''), 'median s', times[len(times) // 2] if times else None,
      'tokens', [sum((r.get('tokens') or [0] * 3)[k] or 0 for r in done) for k in range(3)])
