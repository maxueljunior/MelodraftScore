"""Item L26a1: Vosk over the wav files of falar.py (or any index.json of 16 kHz files), as the page would feed it (100 ms at
a time). Writes what it heard, with each word's confidence and times, and how long it took.
  python ouvir.py <work dir> <pt|en> <restrita|frases|conversa|livre> <index.json> <out.json>
restrita: only our words, each alone; frases: our words, with examples of how they follow one another; conversa: the same, with
the commonest words of any talk besides; livre: everything the model knows."""
import json, os, random, re, resource, sys, time, wave
from vosk import KaldiRecognizer, Model, SetLogLevel

work, lang, mode, index, out = sys.argv[1:6]
SetLogLevel(-1)
here = os.path.dirname(os.path.abspath(__file__))
words = json.load(open(f'{here}/palavras.json'))[lang]
model = Model(f"{work}/models/{dict(pt='vosk-model-small-pt-0.3', en='vosk-model-small-en-us-0.15')[lang]}")
memory = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024


def grammar():
    listed = sorted({w for group in words['grupos'].values() for item in group for w in item.split()})
    if mode == 'restrita':
        return listed + ['[unk]']
    # Made at random from the word groups and patterns, not from the phrases tested
    rng = random.Random(26)
    pick = lambda group: rng.choice(words['grupos'][group])
    made = []
    for _ in range(3000):
        pattern = rng.choice(words['padroes'])
        made.append(' '.join(pick(p[1:-1]) if p.startswith('<') else p for p in pattern.split()))
    if mode == 'conversa':
        # Talk, at random: what is not music has where to fall
        made += [' '.join(rng.choice(words['comuns']) for _ in range(rng.randint(3, 7))) for _ in range(int(os.environ.get('CONVERSA', 1000)))]
        listed += sorted(set(words['comuns']) - set(listed))
    return made + listed + ['[unk]']


# SO=<regular expression>: only the files with that in their name
rows = [row for row in json.load(open(index)) if re.search(os.environ.get('SO', ''), os.path.basename(row['file']))]
text = None if mode == 'livre' else json.dumps(grammar(), ensure_ascii=False)
spent = audio_seconds = 0.0
for row in rows:
    with wave.open(row['file']) as wav:
        data, rate = wav.readframes(wav.getnframes()), wav.getframerate()
    if mode == 'livre':
        recognizer = KaldiRecognizer(model, rate)
    else:
        recognizer = KaldiRecognizer(model, rate, text)
    recognizer.SetWords(True)
    heard = []
    step = rate // 10 * 2
    begun = time.process_time()
    for at in range(0, len(data), step):
        if recognizer.AcceptWaveform(data[at: at + step]):
            heard += json.loads(recognizer.Result()).get('result', [])
    heard += json.loads(recognizer.FinalResult()).get('result', [])
    spent += time.process_time() - begun
    audio_seconds += len(data) / 2 / rate
    row['heard'] = [[w['word'], round(w['conf'], 2), round(w['start'], 2), round(w['end'], 2)] for w in heard]
json.dump(rows, open(out, 'w'), ensure_ascii=False)
peak = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024
print(f'{lang} {mode} {os.path.basename(out)}: {len(rows)} files, {audio_seconds:.0f} s of audio in {spent:.0f} s of one core; memory {memory:.0f} MB loaded, {peak:.0f} MB at most')
