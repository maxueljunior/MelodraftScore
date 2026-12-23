"""Item L26a1b: Whisper made to choose among musical phrases, over the wav files of falar.py. It is run as the browser would run it
(ONNX, the files of onnx-community/whisper-*). A general recognizer writes "sou, sou, lá" because nothing tells it that only notes
can come; here each next piece is one that a phrase of dictated music goes on with (gramatica.py). What it would have written with no such rule
is kept too: when the two are far apart in likelihood, the person was not dictating.
  python ouvir_gramatica.py <work dir> <pt|en> <base|small> <int8|fp32> <index.json> <out.json>
SO=<regular expression> on the file name; PARTE=0/4: one file in four, from the first; FEIXE: hypotheses kept (default 6)"""
import json, os, re, sys, time, wave
import numpy as np
import onnxruntime
from faster_whisper.feature_extractor import FeatureExtractor
from tokenizers import Tokenizer
from gramatica import Grammar

work, lang, size, kind, index, out = sys.argv[1:7]
BEAM = int(os.environ.get('FEIXE', 6))
ALPHA = float(os.environ.get('ALFA', 1))
folder, tail = f'{work}/models/onnx-whisper-{size}', '' if kind == 'fp32' else '_int8'
options = onnxruntime.SessionOptions()
options.intra_op_num_threads = int(os.environ.get('FIOS', 1))
encoder = onnxruntime.InferenceSession(f'{folder}/encoder_model{tail}.onnx', options)
decoder = onnxruntime.InferenceSession(f'{folder}/decoder_model_merged{tail}.onnx', options)
tokenizer = Tokenizer.from_file(f'{work}/models/whisper-{size}/tokenizer.json')
features = FeatureExtractor()
token = tokenizer.token_to_id
END = token('<|endoftext|>')
START = [token('<|startoftranscript|>'), token(f'<|{lang}|>'), token('<|transcribe|>'), token('<|notimestamps|>')]
HINT = dict(
    pt=' Ditado de partitura: semibreve, mínima, semínima, colcheias, semicolcheias, pontuada, dó, ré, mi, fá, sol, lá, si, sustenido, bemol, pausa, tercina, acorde, compasso, tempo.',
    en=' Dictating sheet music: whole note, half note, quarter note, eighth notes, sixteenth notes, dotted, C, D, E, F, G, A, B, sharp, flat, rest, triplet, chord, measure, beat.',
)[lang]
PROMPT = [token('<|startofprev|>'), *tokenizer.encode(HINT, add_special_tokens=False).ids, *START]

BREAKS = [tokenizer.encode(',', add_special_tokens=False).ids[0], tokenizer.encode('.', add_special_tokens=False).ids[0]]


def pace(text, voiced):
    """What a phrase loses for having too few letters, or too many, for the time spoken."""
    letters = len(re.sub(r'\W', '', text))
    return -0.5 * ((np.log(max(letters, 1) / max(voiced, 0.1)) - PACE[0]) / PACE[1]) ** 2 * RHYTHM


# Letters a second (their logarithm, and how much it varies), measured on the phrases of `treino`
PACE = dict(pt=(2.6, 0.35), en=(2.5, 0.6))[lang]
RHYTHM = float(os.environ.get('RITMO', 0.15))


layers = sorted({int(re.search(r'\d+', i.name).group()) for i in decoder.get_inputs() if 'past' in i.name})
shape = next(i.shape for i in decoder.get_inputs() if 'past' in i.name)
names = [f'{layer}.{part}.{what}' for layer in layers for part in ('decoder', 'encoder') for what in ('key', 'value')]
outputs = ['logits'] + [f'present.{n}' for n in names]


def step(ids, sound, past):
    first = past is None
    if first:
        past = {n: np.zeros((len(ids), shape[1], 0, shape[3]), np.float32) for n in names}
    got = decoder.run(outputs, dict(input_ids=np.array(ids, np.int64), encoder_hidden_states=np.repeat(sound, len(ids), 0), use_cache_branch=np.array([not first]), **{f'past_key_values.{n}': past[n] for n in names}))
    new = {n: value for n, value in zip(names, got[1:])}
    if not first:
        new.update({n: past[n] for n in names if '.encoder.' in n})
    x = got[0][:, -1].astype(np.float64)
    return x - np.logaddexp.reduce(x, axis=1, keepdims=True), new


def free(sound, logs, past, longest=60):
    """What it writes with no rule, the likeliest piece each time."""
    ids, total = [], 0.0
    logs = logs.copy()
    logs[:, END + 1:] = -np.inf
    while len(ids) < longest:
        best = int(logs[0].argmax())
        total += logs[0, best]
        ids.append(best)
        if best == END:
            break
        logs, past = step([[best]], sound, past)
        logs[:, END + 1:] = -np.inf
    return tokenizer.decode([i for i in ids if i != END]).strip(), total, len(ids)


GRAMMAR = Grammar(lang)
# How each word may be cut into pieces: after a space, small or with its capital, as Whisper writes them
SPELLED = {word: [tokenizer.encode(' ' + form, add_special_tokens=False).ids for form in {word, word.capitalize(), *([word.upper()] if len(word) == 1 else [])}] for word in GRAMMAR.words}
trees = {}


def tree_of(states):
    """The pieces of the words that may come in these states."""
    if states not in trees:
        root = trees[states] = {}
        for word in GRAMMAR.allowed(states):
            for pieces in SPELLED[word]:
                node = root
                for piece in pieces:
                    node = node.setdefault(piece, {})
                node[None] = word
    return trees[states]


def music(sound, logs, past, voiced, longest=60):
    """The likeliest phrases the grammar accepts, by beam search: [text, likelihood, pieces]."""
    # A beam: its likelihood, its pieces, where it is in the word, the grammar's states before that word, and the comma just written
    beams = [(0.0, [], None, frozenset(['start']), None)]
    done = {}
    for turn in range(longest):
        grown = []
        for b, (total, ids, node, states, last) in enumerate(beams):
            if node is not None:
                for piece in node:
                    if piece is not None:
                        grown.append((total + logs[b, piece], b, piece, node[piece], states, None))
            word = node.get(None) if node is not None else None
            if node is not None and not word:
                continue
            after = GRAMMAR.after(states, word) if word else states
            if not after:
                continue
            for piece, under in tree_of(after).items():
                grown.append((total + logs[b, piece], b, piece, under, after, None))
            if word:
                for comma in BREAKS:
                    grown.append((total + logs[b, comma], b, comma, None, after, comma))
            if ids and GRAMMAR.ends_at(after) and last != BREAKS[0]:
                text = tokenizer.decode(ids).strip()
                done[text] = max(done.get(text, (-1e9, 0)), (total + logs[b, END], len(ids) + 1))
        grown.sort(key=lambda one: one[0], reverse=True)
        if turn > 4 + voiced * 9:
            break
        grown = grown[:BEAM]
        if not grown or (done and grown[0][0] < max(done.values())[0] - 12):
            break
        picked = np.array([one[1] for one in grown])
        beams = [(total, beams[b][1] + [piece], node, states, last) for total, b, piece, node, states, last in grown]
        logs, past = step([[one[2]] for one in grown], sound, {n: value[picked] for n, value in past.items()})
    # By piece: a phrase cut short is always the likelier one as a whole. The pace is of the whole phrase: divided too, a
    # note repeated for ever (which Whisper finds likely) would win
    found = [(text, round(total, 2), count) for text, (total, count) in done.items()]
    return sorted(found, key=lambda one: one[1] / one[2] ** ALPHA + pace(one[0], voiced), reverse=True)[:40]


part, parts = map(int, os.environ.get('PARTE', '0/1').split('/'))
rows = [row for row in json.load(open(index)) if re.search(os.environ.get('SO', ''), os.path.basename(row['file']))][part::parts]
begun = time.time()
for row in rows:
    with wave.open(row['file']) as wav:
        audio = np.frombuffer(wav.readframes(wav.getnframes()), np.int16).astype(np.float32) / 32768
    mel = features(audio, padding=480000 - len(audio) if len(audio) < 480000 else 0)[:, :3000]
    if mel.shape[1] < 3000:
        mel = np.pad(mel, ((0, 0), (0, 3000 - mel.shape[1])), constant_values=mel.min())
    sound = encoder.run(None, dict(input_features=mel[None].astype(np.float32)))[0]
    logs, past = step([PROMPT], sound, None)
    row['livre'], row['livre_nota'], row['livre_n'] = free(sound, logs, past)
    loud = np.sqrt(np.convolve(audio**2, np.ones(400) / 400, 'same'))[::160]
    row['voz'] = round(float(np.sum(loud > 0.06 * loud.max()) / 100), 2)
    row['musica'] = music(sound, logs, past, row['voz'])
    row['heard'] = [[w, 1, 0, 0] for w in (row['musica'][0][0] if row['musica'] else '').split()]
json.dump(rows, open(out, 'w'), ensure_ascii=False)
print(f'{lang} {size} {kind} {os.path.basename(out)}: {len(rows)} files in {time.time() - begun:.0f} s')
