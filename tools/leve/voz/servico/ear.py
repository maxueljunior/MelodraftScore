"""Item L26h: the ear of the voice band. It hears a phrase while it is being said and answers with its text so far.

The app sends the sound of a phrase in short requests, one after another, each with what was said since the last one:

    POST /hear?phrase=<random name>&from=<samples already sent>&lang=pt|en[&well=1][&end=1]     body: 16,000 samples a second, 16 bits, one channel
      200 {"text": "então põe um dó", "heard": 23040, "since": 0.4}     the text of the whole phrase so far, and how long before the end of
      (well: at a pause; end: nothing else comes of this phrase)        the sound its last word began
      at the end also "asks": ["slower", 0.97]              what it asks for, of the kinds in intent/kinds.txt, and how likely that is
      409 {"have": 12800}                                   it has another part of the phrase: send again from there
      503 {"busy": true}                                    too many people are speaking
    GET /health

While someone speaks only the last seconds are heard again, and quickly; at a pause (`well`) and at the end the whole phrase is, more
carefully (the recognizer is made for whole phrases, and is much more exact than those made to hear in pieces), so the text may change as
the phrase goes on. A long phrase is closed at its pauses and only the rest is heard again.

The recognizer runs here, and not by a library for it, for three reasons: it is twice as fast (the part that predicts the next word runs
only for a new word), it hears better what it is helped with, and the same weights hear quickly or carefully.

What a phrase asks for is told by a second and much smaller model (Meaning), taught with thousands of ways of saying each thing: the rules in
the app know which note and how many measures, and could never have all the ways of asking for them.

Nothing said is kept: the sound of a phrase lives in memory, for at most KEEP seconds after its last request, and neither it nor its text
is ever written to a disk or to the log, which has only counts. An address is known only by a keyed hash, with a key new at each start.
"""
import hashlib
import hmac
import json
import os
import re
import secrets
import threading
import time
import unicodedata
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

import numpy as np

# (ONNX Runtime tells Microsoft of its use unless told not to, before it is loaded: nothing leaves this service)
os.environ['ORT_DISABLE_TELEMETRY'] = '1'
import onnxruntime  # noqa: E402

env = os.environ.get
PORT = int(env('PORT', 8000))
DATA = env('DATA', '/data')
# How many phrases are heard at the same time, and the processors for each
AT_ONCE = int(env('AT_ONCE', 4))
THREADS = int(env('THREADS', 4))
# People speaking at the same moment; phrases an address may have open at once; and minutes of sound it may send in a day (a school shares one)
PEOPLE = int(env('PEOPLE', 12))
PEOPLE_PER_ADDRESS = int(env('PEOPLE_PER_ADDRESS', 8))
DAY_MINUTES = float(env('DAY_MINUTES', 240))
# Only what comes by the tunnel has the visitor's address, which Cloudflare writes; without this, tests on this computer
TUNNEL = env('TUNNEL', '') == '1'
ORIGINS = set(env('ORIGINS', 'https://app.melodraft.com,https://notavia.pages.dev,https://voz.notavia.pages.dev').split(','))
RATE = 16000
# Seconds: the longest phrase, how long one is kept after its last request, and from what length it is closed at a pause
LONGEST = 30
KEEP = 12
CLOSE = 6
MUST = 12
# While someone speaks: from what length only the last part is heard again, what is left of it at least, and what is heard before it to know
# how it begins
WINDOW = float(env('WINDOW', 2.0))
LEFT = float(env('LEFT', 0.8))
BEFORE = float(env('BEFORE', 0.64))

HUB = 'https://huggingface.co/'
# Parakeet TDT 0.6B v3, by NVIDIA (CC BY 4.0), exported by the authors of sherpa-onnx; and the same adjusted to Brazilian Portuguese by
# alexandreacff on the TAGARELA podcasts, exported by joaorura (CC BY 4.0)
MODELS = {
    'pt': ('joaorura/parakeet-tdt-0.6b-v3-ptBR-sherpa-onnx-int8', 'bf31b612b9ea9602c21b9faf0dec038ff2c9a3fc', {
        'encoder.int8.onnx': '260aff7bf778b016b42385e186d88a57224bd6958001993dbb6070a9a75b6690',
        'decoder.int8.onnx': '6b77e877b1dc29ebead07c0f461a7385d1ac5f8eff5be6422fdddb390d4a9967',
        'joiner.int8.onnx': 'eb365a33945103cb787aa849b344cbf2abc093b43211e3b969ff97be3fdfc0e4',
        'tokens.txt': 'd58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d'}),
    'en': ('csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8', '1b9656b62082e659d631466eedad15e7fa75b2e0', {
        'encoder.int8.onnx': '75746d7d8c3c386eb12e4a853f97bc821c577f2635aba078777ed3466c5dfd2f', 'decoder.int8.onnx': '0222a86147299d4dee90edf95b6d13827edb42ad8b7c9cf0b2582f030937c0b5', 'joiner.int8.onnx': 'cbd02f3696e9944970111fb439d9c3fd365a80374565f13f2b9c7007d253fc98',
        'tokens.txt': 'd58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d', 'bpe.vocab': '41d5e71b3591642eff088151efd7acd4e750124cc0054c8ba9fa3245187a4804'}),
}
# What a musician says and the recognizer would write otherwise ("dog grave", "um se", "sem mínima"): the names of the notes where they are said
NOTES = {'pt': 'dó ré mi fá sol lá si'.split(), 'en': 'C D E F G A B'.split()}
WORDS = {
    'pt': 'sustenido|bemol|sustenidos|bemóis|allegro|semínima|semínimas|colcheia|colcheias|semicolcheia|semicolcheias|mínima|semibreve|tercina|em quiáltera|clave de fá|clave de sol|dó ré mi fá sol lá si'.split('|')
    + [f'{a} {b}' for a in ('em', 'de') for b in ('colcheia', 'semicolcheia', 'semínima', 'mínima')]
    + [f'{a} {b}' for a in 'um o no num pro outro esse e depois para'.split() for b in NOTES['pt']]
    + [f'{a} {b}' for a in NOTES['pt'] for b in [*NOTES['pt'], 'sustenido', 'bemol', 'maior', 'menor', 'agudo', 'grave'] if a != b],
    'en': 'C sharp|F sharp|B flat|E flat|A flat|quarter note|eighth notes|eighth note|sixteenth notes|half note|triplet|chord|eighths|sharps|flats'.split('|'),
}
CODE = 'https://raw.githubusercontent.com/maxueljunior/MelodraftScore/'
# The model that tells what is asked for, in this repository at one commit
INTENT = ('db91689c0dd00eadff074553778f7f2be971c68e', {
    'intent.int8.onnx': '71d7d79dcf5c71745b2e4b1e0e5f3bffbd245c872213e6122777003b5938181e',
    'kinds.txt': '61f2cd36a753d469c0bb90825217aa3d3dcc4d8d63d731beb2e1977a914a6414',
    'pieces.txt': '85dc25b3fcfb5e246b47d5c4115c62c2250fcfbe3d6ce5a356d05f839ce28461'})
SCORE = float(env('WORDS_SCORE', 3))
# How many ways of hearing a phrase are followed to its end: quickly, and carefully
QUICK = int(env('QUICK', 3))
PATHS = int(env('PATHS', 8))


def fetch(folder, name, url, want):
    path = f'{folder}/{name}'
    if os.path.exists(path + '.ok'):
        return
    os.makedirs(folder, exist_ok=True)
    for _ in range(6):
        try:
            urllib.request.urlretrieve(url, path + '.part')
            with open(path + '.part', 'rb') as f:
                if hashlib.file_digest(f, 'sha256').hexdigest() == want:
                    os.replace(path + '.part', path)
                    open(path + '.ok', 'w').close()
                    return
        except OSError as error:
            print('again:', name, type(error).__name__, flush=True)
        time.sleep(8)
    raise SystemExit(f'{name} did not come')


def bank(size=512, many=128, top=8000.0):
    """The bands of the ear's scale (Slaney's), over the spectrum of `size` samples"""
    def mel(f):
        return np.where(f < 1000, f * 3 / 200, 15 + np.log(np.maximum(f, 1) / 1000) * 27 / np.log(6.4))

    def hertz(m):
        return np.where(m < 15, m * 200 / 3, 1000 * np.exp((m - 15) * np.log(6.4) / 27))
    at = hertz(np.linspace(mel(0.0), mel(top), many + 2))[:, None]
    f = np.arange(size // 2 + 1)[None] * RATE / size
    up, down = (f - at[:-2]) / (at[1:-1] - at[:-2]), (at[2:] - f) / (at[2:] - at[1:-1])
    return (np.clip(np.minimum(up, down), 0, None) * 2 / (at[2:] - at[:-2])).astype(np.float32).T


BANK = bank()
FRAME = np.pad(np.hanning(400), 56).astype(np.float32)
# A step of the recognizer, in seconds
STEP = 0.08


def seen(sound):
    """What the recognizer sees of a sound, as it was taught (NeMo's AudioToMelSpectrogramPreprocessor)"""
    x = np.pad(np.concatenate([sound[:1], sound[1:] - 0.97 * sound[:-1]]), 256)
    power = np.abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(x, 512)[::160][:len(sound) // 160] * FRAME)) ** 2
    seen = np.log(power.astype(np.float32) @ BANK + 2 ** -24)
    return ((seen - seen.mean(0)) / (seen.std(0, ddof=1) + 1e-5)).T[None].astype(np.float32)


def likely(x):
    x = x - x.max(-1, keepdims=True)
    return x - np.log(np.exp(x).sum(-1, keepdims=True))


class Helped:
    """The words helped, as a tree of their pieces: each piece of one adds to a path's score, taken back if the word does not come to its end
    (Aho-Corasick's)"""

    def __init__(self, words, score):
        self.next, self.given, self.back, self.ends = [{}], [0.0], [0], [False]
        for pieces in words:
            at = 0
            for one in pieces:
                if one not in self.next[at]:
                    self.next[at][one] = len(self.next)
                    self.next.append({})
                    self.given.append(self.given[at] + score)
                    self.back.append(0)
                    self.ends.append(False)
                at = self.next[at][one]
            self.ends[at] = True
        queue = list(self.next[0].values())
        for at in queue:
            for one, to in self.next[at].items():
                back = self.back[at]
                while back and one not in self.next[back]:
                    back = self.back[back]
                self.back[to] = self.next[back].get(one, 0)
                queue.append(to)

    def whole(self, at):
        """What of the score given at `at` is of words that came to their end"""
        while at and not self.ends[at]:
            at = self.back[at]
        return self.given[at]

    def step(self, at, one):
        """Where a piece leads, and what it changes in the score"""
        if one in self.next[at]:
            to = self.next[at][one]
            return to, self.given[to] - self.given[at]
        lost = self.whole(at) - self.given[at]
        while at and one not in self.next[at]:
            at = self.back[at]
        to = self.next[at].get(one, 0)
        return to, lost + self.given[to]


class Ear:
    def __init__(self, lang):
        for one, (repo, revision, files) in MODELS.items():
            for name, want in files.items():
                if one == lang or name == 'bpe.vocab':
                    fetch(f'{DATA}/{one}', name, f'{HUB}{repo}/resolve/{revision}/{name}', want)

        def run(name, threads):
            options = onnxruntime.SessionOptions()
            options.intra_op_num_threads, options.inter_op_num_threads = threads, 1
            # (no thread waits by turning around: the computer has other things to do)
            options.add_session_config_entry('session.intra_op.allow_spinning', env('SPIN', '0'))
            # (no memory is kept aside for the next time: a quarter less of it, and no slower)
            options.enable_cpu_mem_arena = options.enable_mem_pattern = env('ARENA', '0') == '1'
            return onnxruntime.InferenceSession(f'{DATA}/{lang}/{name}.int8.onnx', options, providers=['CPUExecutionProvider']).run
        self.encoder, self.predictor, self.joiner = run('encoder', THREADS), run('decoder', 1), run('joiner', 1)
        with open(f'{DATA}/{lang}/tokens.txt', encoding='utf-8') as f:
            self.pieces = [line.rsplit(' ', 1)[0] for line in f.read().split('\n') if line]
        self.none = len(self.pieces) - 1
        with open(f'{DATA}/en/bpe.vocab', encoding='utf-8') as f:
            rank = {line.split('\t')[0]: float(line.split('\t')[1]) for line in f.read().split('\n') if '\t' in line}
        ids = {piece: i for i, piece in enumerate(self.pieces)}

        def cut(words):
            parts = list('\u2581' + words.replace(' ', '\u2581'))
            while True:
                best, at = max(((rank.get(a + b, -1e9), -i) for i, (a, b) in enumerate(zip(parts, parts[1:]))), default=(-1e9, 0))
                if best == -1e9:
                    return [ids[one] for one in parts]
                parts[-at:2 - at] = [parts[-at] + parts[1 - at]]
        self.helped = Helped([cut(words) for words in [*NOTES[lang], *WORDS[lang]]], SCORE)
        self.first = self.predict(self.none, (np.zeros((2, 1, 640), np.float32),) * 2)

    def predict(self, piece, state):
        out, _, *state = self.predictor(None, {'targets': np.array([[piece]], np.int32), 'target_length': np.array([1], np.int32),
                                               'states.1': state[0], 'onnx::Slice_3': state[1]})
        return out[0], state

    def hear(self, sound, paths):
        """-> [[word, when it begins, when its last piece does], ...], in seconds"""
        looks = seen(sound)
        heard = self.encoder(None, {'audio_signal': looks, 'length': np.array([looks.shape[2]], np.int64)})[0]
        helped, none, steps = self.helped, self.none, heard.shape[2]
        # At each step the paths that are there, by their pieces: score, pieces, when, what the predictor says and its state, word helped
        at = [{} for _ in range(steps + 5)]
        at[0][()] = (0.0, (), (), *self.first, 0)
        known = {}
        for step in range(steps):
            here = at[step]
            for turn in range(8):
                if not here:
                    break
                those = sorted(here.values(), key=lambda one: -one[0])[:paths]
                here = {}
                out = self.joiner(None, {'encoder_outputs': np.repeat(heard[:, :, step:step + 1], len(those), 0), 'decoder_outputs': np.stack([one[3] for one in those])})[0][:, 0, 0]
                scores, skips = likely(out[:, :none + 1]), out[:, none + 1:].argmax(1)
                goes = []
                for one, score, skip in zip(those, scores, skips.tolist()):
                    pieces = {none, *np.argpartition(-score, 4)[:4].tolist()}
                    pieces.update(piece for piece in (*helped.next[one[5]], *helped.next[0]) if score[piece] > -9)
                    for piece in pieces:
                        if piece == none:
                            goes.append((one[0] + float(score[piece]), one, piece, max(1, skip), one[5]))
                        elif turn < 7:
                            word, more = helped.step(one[5], piece)
                            goes.append((one[0] + float(score[piece]) + more, one, piece, skip, word))
                goes.sort(key=lambda go: -go[0])
                for score, one, piece, skip, word in goes[:paths]:
                    if piece == none:
                        new = (score, *one[1:])
                    else:
                        said = (*one[1], piece)
                        if said not in known:
                            known[said] = self.predict(piece, one[4])
                        new = (score, said, (*one[2], step), *known[said], word)
                    to = at[step + skip] if skip else here
                    old = to.get(new[1])
                    if old:
                        new = (float(np.logaddexp(old[0], score)), *max(old, new, key=lambda one: one[0])[1:])
                    to[new[1]] = new
            at[step] = None
        ends = [one for some in at[steps:] for one in some.values()]
        words = []
        if ends:
            _, pieces, when, *_ = max(ends, key=lambda one: one[0] + helped.whole(one[5]) - helped.given[one[5]])
            for piece, step in zip(pieces, when):
                piece = self.pieces[piece]
                # (a sign it has no name for)
                if piece == '<unk>':
                    continue
                if piece.startswith('\u2581') or not words:
                    words.append([piece.lstrip('\u2581'), step * STEP, step * STEP])
                else:
                    words[-1][0] += piece
                    # (a comma is not said)
                    if piece[0].isalnum():
                        words[-1][2] = step * STEP
        return [word for word in words if word[0]]


class Meaning:
    """What a phrase asks for: multilingual-e5-small, by Microsoft researchers (MIT), with half its layers and only the words of these two
    languages, taught for this (tools/leve/voz/intencao/)"""
    def __init__(self):
        folder = env('INTENT', '')
        if not folder:
            folder = f'{DATA}/intent-{INTENT[0][:12]}'
            for name, want in INTENT[1].items():
                fetch(folder, name, f'{CODE}{INTENT[0]}/tools/leve/voz/servico/intent/{name}', want)
        options = onnxruntime.SessionOptions()
        options.intra_op_num_threads = options.inter_op_num_threads = 1
        self.run = onnxruntime.InferenceSession(f'{folder}/intent.int8.onnx', options, providers=['CPUExecutionProvider']).run
        with open(f'{folder}/kinds.txt', encoding='utf-8') as f:
            self.kinds = f.read().split()
        # A piece of a word and how common it is, by line; the first three begin a phrase, end it, and stand for what is in no piece
        with open(f'{folder}/pieces.txt', encoding='utf-8') as f:
            rows = [line.rsplit('\t', 1) for line in f.read().split('\n') if line]
        self.pieces = {piece: (i, float(rank)) for i, (piece, rank) in enumerate(rows)}
        self.most = max(map(len, self.pieces))
        self.unknown = min(rank for _, rank in self.pieces.values()) - 10

    def cut(self, text):
        """The likeliest way to put the text together from the pieces there are (as SentencePiece's unigram model does)"""
        text = '\u2581' + '\u2581'.join(unicodedata.normalize('NFKC', text).split())
        best = [(0.0, 0, 0)] + [(-1e18, 0, 0)] * len(text)
        for at in range(len(text)):
            score = best[at][0]
            for end in range(at + 1, min(len(text), at + self.most) + 1):
                piece = self.pieces.get(text[at:end])
                if piece is None and end > at + 1:
                    continue
                one, rank = piece or (2, self.unknown)
                if score + rank > best[end][0]:
                    best[end] = (score + rank, at, one)
        ids, at = [], len(text)
        while at:
            _, before, one = best[at]
            # (what is in no piece is one thing, however long)
            if not (one == 2 and ids and ids[-1] == 2):
                ids.append(one)
            at = before
        return [0, *ids[::-1], 1]

    def of(self, text):
        if len(text) < 2:
            return None
        ids = self.cut('query: ' + text)[:96]
        out = likely(self.run(None, {'ids': np.array([ids], np.int64)})[0])[0]
        one = int(out.argmax())
        return [self.kinds[one], round(float(np.exp(out[one])), 2)]


class Phrase:
    def __init__(self, lang, who):
        self.lang, self.who = lang, who
        self.lock = threading.Lock()
        self.sound = np.zeros(0, np.float32)
        # What was closed: its samples, and its words
        self.closed, self.words = 0, []
        # While it is said: the words that are not heard again, up to when, and all of the last hearing
        self.sure, self.seam, self.quick = [], 0.0, []
        # The careful hearing of what there was at the last pause: how many samples, what was said in them, and whether one is to be done, or is
        # being done
        self.pause, self.careful, self.wants, self.going = 0, [], False, False
        self.changed = threading.Condition(self.lock)
        self.touched = time.monotonic()


class Turns:
    """So many hearings at once: what someone waits for while they speak goes before the careful ones, which nobody waits for yet"""

    def __init__(self, many):
        self.free, self.live, self.door = many, 0, threading.Condition()

    def take(self, live):
        with self.door:
            self.live += live
            self.door.wait_for(lambda: self.free and (live or not self.live))
            self.live -= live
            self.free -= 1

    def give(self):
        with self.door:
            self.free += 1
            self.door.notify_all()


phrases = {}
door = threading.Lock()
turns = Turns(AT_ONCE)
minutes = {}
day = [0]
counts = dict(phrases=0, requests=0, sound=0.0, work=0.0, slowest=0.0, busy=0, most=0)
key = secrets.token_bytes(32)
meaning = None
ears = {}


def pause_in(sound):
    """Where to close a long phrase: the middle of its quietest moment, if it is quiet, or None"""
    size = RATE // 50
    loud = np.sqrt(np.mean(sound[: len(sound) // size * size].reshape(-1, size) ** 2, axis=1))
    smooth = np.convolve(loud, np.ones(9) / 9, 'same')
    first, last = 125, len(smooth) - 40
    if last <= first:
        return None
    at = first + int(np.argmin(smooth[first:last]))
    if smooth[at] < 0.12 * np.quantile(loud, 0.9) or len(sound) > MUST * RATE:
        return at * size
    return None


def words(lang, sound, start, paths, live=True):
    """What is said from a sample on, with its times in the whole phrase"""
    # (the least it takes to hear a word)
    if len(sound) - start < RATE // 5:
        return []
    turns.take(live)
    try:
        return [[word, first + start / RATE, last + start / RATE] for word, first, last in ears[lang].hear(sound[start:], paths)]
    finally:
        turns.give()


def well(phrase, live):
    """Hears all of the phrase so far carefully; its lock is let go meanwhile, for who goes on speaking"""
    lang, sound, closed, before = phrase.lang, phrase.sound, phrase.closed, phrase.words
    phrase.pause, phrase.wants, phrase.going = len(sound), False, True
    phrase.lock.release()
    try:
        rest = sound[closed:]
        at = pause_in(rest) if len(rest) > CLOSE * RATE else None
        if at:
            before = before + [word for word in words(lang, sound, closed, PATHS, live) if word[1] * RATE < closed + at]
            closed += at
        said = before + words(lang, sound, closed, PATHS, live)
    finally:
        phrase.lock.acquire()
        phrase.going = False
        phrase.changed.notify_all()
    phrase.closed, phrase.words, phrase.careful = closed, before, said
    # (what comes after the pause is all that will be heard until the next one)
    seam = len(sound) / RATE
    phrase.sure = said + [word for word in phrase.sure if word[1] >= seam]
    phrase.seam = max(phrase.seam, seam)


def after(phrase):
    """The careful hearing, while whoever speaks has the quick one already"""
    with phrase.lock:
        phrase.changed.wait_for(lambda: not phrase.going)
        if phrase.wants:
            well(phrase, False)


def whole(phrase):
    """All that was said, heard carefully: most times that was done during the pause before the end"""
    phrase.changed.wait_for(lambda: not phrase.going)
    if phrase.pause < len(phrase.sound):
        well(phrase, True)
    return phrase.careful


def quickly(phrase):
    """The words so far, of which only the last seconds are heard again"""
    start = max(0, phrase.seam - BEFORE)
    said = phrase.sure + [word for word in words(phrase.lang, phrase.sound, int(start * RATE), QUICK) if word[1] >= phrase.seam]
    now = len(phrase.sound) / RATE
    if now - start > WINDOW:
        # The middle of the widest space between two words, not among the last ones, which may still change (the time of a word changes a
        # little each time it is heard: with the seam next to it, it could be left out of both sides)
        fits = [(b[1] - a[2], (a[2] + b[1]) / 2, i) for i, (a, b) in enumerate(zip(said, said[1:]), 1) if a[2] >= phrase.seam and b[1] < now - LEFT]
        if fits:
            _, seam, many = max(fits)
            phrase.sure, phrase.seam = said[:many], seam
    phrase.quick = said
    return said


class Refused(Exception):
    def __init__(self, status, **said):
        super().__init__()
        self.status, self.said = status, said


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    server_version = 'ear'
    sys_version = ''
    timeout = 75

    def log_message(self, *_):
        pass

    def answer(self, status, said):
        body = json.dumps(said, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Vary', 'Origin')
        origin = self.headers.get('Origin')
        if origin in ORIGINS:
            self.send_header('Access-Control-Allow-Origin', origin)
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if urlsplit(self.path).path != '/health':
            return self.answer(404, {})
        with door:
            now = time.monotonic()
            people = len({p.who + n for n, p in phrases.items() if now - p.touched < 3})
        self.answer(200, dict(ok=True, people=people, room=people < PEOPLE))

    def do_POST(self):
        started = time.monotonic()
        # (the body is read whatever the answer, or the connection could not go on)
        length = self.headers.get('Content-Length', '')
        if not length.isdigit() or int(length) > LONGEST * RATE * 2:
            self.close_connection = True
            return self.answer(413, {})
        body = self.rfile.read(int(length))
        try:
            self.answer(200, self.phrase(body, started))
        except Refused as no:
            self.answer(no.status, no.said)

    def who(self):
        address = self.headers.get('CF-Connecting-IP', '') if TUNNEL else self.client_address[0]
        if not address:
            raise Refused(403)
        # (one person usually has a whole /64 of IPv6)
        part = ':'.join(address.split(':')[:4]) if ':' in address else address
        return hmac.new(key, part.encode(), 'sha256').hexdigest()[:24]

    def phrase(self, body, started):
        url = urlsplit(self.path)
        if url.path != '/hear':
            raise Refused(404)
        if self.headers.get('Origin') not in ORIGINS:
            raise Refused(403)
        asked = {k: v[-1] for k, v in parse_qs(url.query).items()}
        name, lang, at = asked.get('phrase', ''), asked.get('lang'), asked.get('from', '')
        if not re.fullmatch(r'[\w-]{8,40}', name) or lang not in ears or not re.fullmatch(r'\d{1,7}', at) or len(body) % 2:
            raise Refused(400)
        who = self.who()
        with door:
            now = time.monotonic()
            for old in [n for n, p in phrases.items() if now - p.touched > KEEP]:
                del phrases[old]
            today = time.time() // 86400
            if today != day[0]:
                day[0] = today
                minutes.clear()
            one = phrases.get(name)
            if not one:
                if int(at):
                    raise Refused(409, have=0)
                speaking = [p for p in phrases.values() if now - p.touched < 3]
                mine = sum(p.who == who for p in speaking)
                if len(speaking) >= PEOPLE or mine >= PEOPLE_PER_ADDRESS or minutes.get(who, 0) > DAY_MINUTES:
                    counts['busy'] += 1
                    raise Refused(503, busy=True)
                one = phrases[name] = Phrase(lang, who)
                counts['phrases'] += 1
                counts['most'] = max(counts['most'], len(speaking) + 1)
            # (its random name says whose phrase it is: a phone or a VPN may change address in the middle of it)
            minutes[who] = minutes.get(who, 0) + len(body) / 2 / RATE / 60
        with one.lock:
            if int(at) != len(one.sound):
                raise Refused(409, have=len(one.sound))
            if len(one.sound) + len(body) // 2 > LONGEST * RATE:
                raise Refused(413)
            one.sound = np.concatenate([one.sound, np.frombuffer(body, '<i2').astype(np.float32) / 32768])
            began = time.monotonic()
            said = whole(one) if asked.get('end') else quickly(one) if body or not one.quick else one.quick
            ended = one.touched = time.monotonic()
            if asked.get('well') and not asked.get('end'):
                one.wants = True
                threading.Thread(target=after, args=(one,), daemon=True).start()
        with door:
            if asked.get('end'):
                phrases.pop(name, None)
            counts['requests'] += 1
            counts['sound'] += len(body) / 2 / RATE
            counts['work'] += ended - began
            counts['slowest'] = max(counts['slowest'], ended - started)
        since = len(one.sound) / RATE - said[-1][2] if said else 0
        text = ' '.join(word for word, *_ in said)
        asks = meaning.of(text) if asked.get('end') and meaning else None
        return dict(text=text, since=round(since, 2), heard=len(one.sound), ms=round((time.monotonic() - started) * 1000), **(dict(asks=asks) if asks else {}))


def tell():
    """A line for each few minutes with someone speaking: how many and how fast, never what"""
    while True:
        time.sleep(300)
        with door:
            if counts['requests'] or counts['busy']:
                n = max(1, counts['requests'])
                print(f"phrases {counts['phrases']}, at once {counts['most']}, sound {counts['sound']:.0f} s, each answer {counts['work'] / n:.2f} s, slowest {counts['slowest']:.2f} s, refused {counts['busy']}", flush=True)
                for name in counts:
                    counts[name] = type(counts[name])()


class Server(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 128


if __name__ == '__main__':
    # (without it the phrases are heard all the same, and the app has its rules)
    try:
        meaning = Meaning()
        meaning.of('dó')
        print('knows', len(meaning.kinds), 'kinds', flush=True)
    except (Exception, SystemExit) as error:
        meaning = None
        print('no kinds:', type(error).__name__, flush=True)
    for lang in env('LANGS', 'pt,en').split(','):
        ears[lang] = Ear(lang)
        ears[lang].hear(np.zeros(RATE, np.float32), QUICK)
        print('hears', lang, flush=True)
    threading.Thread(target=tell, daemon=True).start()
    print('open at', PORT, flush=True)
    Server(('0.0.0.0', PORT), Handler).serve_forever()
