"""Item L26b: writes leve/src/voice/pieces.json (how Whisper cuts the words of the grammar) and, next to the model, vocabulary.json: the pieces
that stay in it (those of the 6,000 most common words of Portuguese and of English, from wordfreq, and of the grammar) and the text of each. The words come from leve/src/voice/grammar.ts, on the standard input: node palavras_gramatica.mjs | python pedacos.py <tokenizer.json> <model folder> [vocabulary.json]
With the vocabulary.json of a model already cut (item L26g), the words added since are also spelled with the pieces that it has, where it has not their
own: the model stays the same, and nobody downloads it again."""
import json, os, sys
from tokenizers import Tokenizer
from wordfreq import top_n_list

tokenizer = Tokenizer.from_file(sys.argv[1])
token = tokenizer.token_to_id
ids = lambda text: tokenizer.encode(text, add_special_tokens=False).ids
HINT = dict(
    pt=' Ditado de partitura: semibreve, mínima, semínima, colcheias, semicolcheias, pontuada, dó, ré, mi, fá, sol, lá, si, sustenido, bemol, pausa, tercina, acorde, compasso, tempo.',
    en=' Dictating sheet music: whole note, half note, quarter note, eighth notes, sixteenth notes, dotted, C, D, E, F, G, A, B, sharp, flat, rest, triplet, chord, measure, beat.',
)
words = json.load(sys.stdin)
# (Whisper would rather write "dó 5" than "dó cinco"; one is left out, an article too)
DIGITS = dict(pt='dois três quatro cinco seis sete oito'.split(), en='two three four five six seven eight'.split())
forms = lambda word, lang: [word] if word.isdigit() else sorted({word, word.capitalize(), *([word.upper()] if len(word) == 1 else [])}) + [str(n) for n, name in enumerate(DIGITS[lang], 2) if name == word]
texts = {i: text for text, i in tokenizer.get_vocab().items()}
had = json.load(open(sys.argv[3])) if len(sys.argv) > 3 else None
pieces = {text: i for i, text in zip(had['ids'], had['text']) if text} if had else {}


def spelled(cut):
    """The two spellings of a word with the fewest pieces of those there are."""
    text = ''.join(texts[i] for i in cut)
    best = [[[]]]
    for end in range(1, len(text) + 1):
        best.append(sorted((one + [pieces[text[at:end]]] for at in range(end) if text[at:end] in pieces for one in best[at]), key=len)[:2])
    return best[-1]


# How Whisper writes some of the instruments when it is left to itself
LIKE = dict(
    pt=dict(
        saxofone=['sexofone'], flauta=['falta', 'fluta'], flautim=['faltim'], trompete=['tompete', 'tumpete'], trompa=['tompa'], trombone=['tombone', 'timbone'], harpa=['arpa'], gaita=['daita'], sanfona=['sofona'],
    ),
    en=dict(saxophone=['sexaphone', 'soxophone'], sax=['sacks', 'sack'], vibraphone=['vibrophone'], mandolin=['mandeline', 'mandolins'], harpsichord=['harpsicord'], tuba=['tuber', 'tube'], timpani=['timpany']),
)


def cuts(word, lang):
    own = [ids(' ' + form) for form in forms(word, lang)]
    if not had:
        return own
    whole = lambda cut: set(cut) <= set(had['ids'])
    like = [ids(' ' + form) for other in LIKE[lang].get(word, []) for form in forms(other, lang)]
    missing = [] if any(whole(cut) for cut in own) else [other for cut in own for other in spelled(cut)]
    return own + missing + [other for cut in like for other in ([cut] if whole(cut) else spelled(cut))]


out = dict(
    end=token('<|endoftext|>'),
    breaks=[ids(',')[0], ids('.')[0]],
    start={lang: [token('<|startoftranscript|>'), token(f'<|{lang}|>'), token('<|transcribe|>'), token('<|notimestamps|>')] for lang in HINT},
    hint={lang: [token('<|startofprev|>'), *ids(text)] for lang, text in HINT.items()},
    words={lang: {word: cuts(word, lang) for word in words[lang]} for lang in words},
)
here = os.path.dirname(os.path.abspath(__file__))
with open(f'{here}/../../../leve/src/voice/pieces.json', 'w') as file:
    file.write(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n')
keep = set(range(256)) | {out['end'], *out['breaks']}
for text in [f' {form}' for lang in HINT for word in top_n_list(lang, 6000) for form in (word, word.capitalize())] + [f' {n}' for n in range(3000)]:
    keep.update(ids(text))
for lang in HINT:
    keep.update(out['start'][lang], out['hint'][lang], *(cut for cuts in out['words'][lang].values() for cut in cuts))
keep = sorted(keep)
json.dump(dict(ids=keep, text=[texts[i] if i < out['end'] else '' for i in keep]), open(f'{sys.argv[2]}/vocabulary.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print({lang: len(words[lang]) for lang in words}, 'words,', len(keep), 'pieces')
