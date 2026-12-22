"""Item L26a1: a general recognizer (Whisper) over the wav files of falar.py, as a stand-in for the browser's, which has no test
here. Writes the same file as ouvir.py, without confidence or times.
  python ouvir_geral.py <work dir> <pt|en> <base|small|turbo> <sem|com> <index.json> <out.json>
sem: it knows nothing of the subject, as Safari and Chrome on Android; com: it is told the words of music first, as the `phrases`
of Chrome on a computer, or `initial_prompt` of the same model at Cloudflare."""
import json, os, re, sys, time, wave
import numpy as np
from faster_whisper import WhisperModel

# Words only, not phrases of the test
HINT = dict(
    pt='Ditado de partitura: semibreve, mínima, semínima, colcheias, semicolcheias, pontuada, dó, ré, mi, fá, sol, lá, si, sustenido, bemol, pausa, tercina, acorde, compasso, tempo.',
    en='Dictating sheet music: whole note, half note, quarter note, eighth notes, sixteenth notes, dotted, C, D, E, F, G, A, B, sharp, flat, rest, triplet, chord, measure, beat.',
)
work, lang, size, hint, index, out = sys.argv[1:7]
# SO=<regular expression>: only the files with that in their name
rows = [row for row in json.load(open(index)) if re.search(os.environ.get('SO', ''), os.path.basename(row['file']))]
model = WhisperModel(f'{work}/models/whisper-{size}', device='cpu', compute_type='int8', cpu_threads=int(os.environ.get('FIOS', 1)))
begun = time.time()
for row in rows:
    with wave.open(row['file']) as wav:
        audio = np.frombuffer(wav.readframes(wav.getnframes()), np.int16).astype(np.float32) / 32768
    parts, _ = model.transcribe(audio, language=lang, beam_size=5, initial_prompt=HINT[lang] if hint == 'com' else None, condition_on_previous_text=False)
    row['heard'] = [[word, 1, 0, 0] for part in parts for word in part.text.split()]
json.dump(rows, open(out, 'w'), ensure_ascii=False)
print(f'{lang} {size} {hint} {os.path.basename(out)}: {len(rows)} files in {time.time() - begun:.0f} s')
