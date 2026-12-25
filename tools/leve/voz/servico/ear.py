"""Item L26h: the ear of the voice band. It hears a phrase while it is being said and answers with its text so far.

The app sends the sound of a phrase in short requests, one after another, each with what was said since the last one:

    POST /hear?phrase=<random name>&from=<samples already sent>&lang=pt|en[&end=1]     body: 16,000 samples a second, 16 bits, one channel
      200 {"text": "então põe um dó", "heard": 23040}       the text of the whole phrase so far
      (end: nothing else comes of this phrase)
      409 {"have": 12800}                                   it has another part of the phrase: send again from there
      503 {"busy": true}                                    too many people are speaking
    GET /health

Every request hears the whole phrase again (the recognizer is made for whole phrases, and is much more exact than those made to hear in
pieces), so the text may change as the phrase goes on. A long phrase is closed at its pauses and only the rest is heard again.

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
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

import numpy as np
import sherpa_onnx

env = os.environ.get
PORT = int(env('PORT', 8000))
DATA = env('DATA', '/data')
# How many phrases are heard at the same time, and the processors for each
AT_ONCE = int(env('AT_ONCE', 4))
THREADS = int(env('THREADS', 2))
# People speaking at the same moment; phrases an address may have open at once; and minutes of sound it may send in a day (a school shares one)
PEOPLE = int(env('PEOPLE', 24))
PEOPLE_PER_ADDRESS = int(env('PEOPLE_PER_ADDRESS', 8))
DAY_MINUTES = float(env('DAY_MINUTES', 240))
# Only what comes by the tunnel has the visitor's address, which Cloudflare writes; without this, tests on this computer
TUNNEL = env('TUNNEL', '') == '1'
ORIGINS = set(env('ORIGINS', 'https://app.melodraft.com,https://notavia.pages.dev,https://voz.notavia.pages.dev').split(','))
RATE = 16000
# Seconds: the longest phrase, how long one is kept after its last request, and from what length it is closed at a pause
LONGEST = 30
KEEP = 12
CLOSE = 5
MUST = 11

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
    'pt': 'sustenido|bemol|semínima|semínimas|colcheia|colcheias|semicolcheia|semicolcheias|mínima|semibreve|tercina|em quiáltera|clave de fá|clave de sol|dó ré mi fá sol lá si'.split('|')
    + [f'{a} {b}' for a in ('em', 'de') for b in ('colcheia', 'semicolcheia', 'semínima', 'mínima')]
    + [f'{a} {b}' for a in 'um o no num pro outro esse e depois para'.split() for b in NOTES['pt']]
    + [f'{a} {b}' for a in NOTES['pt'] for b in [*NOTES['pt'], 'sustenido', 'bemol', 'maior', 'menor', 'agudo', 'grave'] if a != b],
    'en': 'C sharp|F sharp|B flat|E flat|A flat|quarter note|eighth notes|eighth note|sixteenth notes|half note|triplet|chord'.split('|'),
}
SCORE = float(env('WORDS_SCORE', 3))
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


def recognizer(lang):
    for one, (repo, revision, files) in MODELS.items():
        for name, want in files.items():
            if one == lang or name == 'bpe.vocab':
                fetch(f'{DATA}/{one}', name, f'{HUB}{repo}/resolve/{revision}/{name}', want)
    words = f'/tmp/words-{lang}.txt'
    with open(words, 'w') as f:
        f.write('\n'.join([*NOTES[lang], *WORDS[lang]]) + '\n')
    at = f'{DATA}/{lang}/'
    return sherpa_onnx.OfflineRecognizer.from_transducer(
        tokens=at + 'tokens.txt', encoder=at + 'encoder.int8.onnx', decoder=at + 'decoder.int8.onnx', joiner=at + 'joiner.int8.onnx',
        num_threads=THREADS, model_type='nemo_transducer', decoding_method='modified_beam_search', max_active_paths=PATHS,
        hotwords_file=words, hotwords_score=SCORE, modeling_unit='bpe', bpe_vocab=f'{DATA}/en/bpe.vocab')


class Phrase:
    def __init__(self, lang, who):
        self.lang, self.who = lang, who
        self.lock = threading.Lock()
        self.sound = np.zeros(0, np.float32)
        # What was closed: its samples, and its text
        self.closed, self.text = 0, ''
        self.touched = time.monotonic()


phrases = {}
door = threading.Lock()
turns = threading.Semaphore(AT_ONCE)
minutes = {}
day = [0]
counts = dict(phrases=0, requests=0, sound=0.0, work=0.0, waited=0.0, slowest=0.0, busy=0, most=0)
key = secrets.token_bytes(32)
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


def hear(lang, sound):
    ear = ears[lang]
    stream = ear.create_stream()
    stream.accept_waveform(RATE, sound)
    ear.decode_stream(stream)
    return ' '.join(stream.result.text.split())


def understood(phrase):
    """The text of all of the phrase so far"""
    rest = phrase.sound[phrase.closed:]
    if len(rest) > CLOSE * RATE:
        at = pause_in(rest)
        if at:
            phrase.text = f'{phrase.text} {hear(phrase.lang, rest[:at])}'.strip()
            phrase.closed += at
            rest = rest[at:]
    # (the least it takes to hear a word)
    return f'{phrase.text} {hear(phrase.lang, rest)}'.strip() if len(rest) > RATE // 5 else phrase.text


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
            elif one.who != who:
                raise Refused(404)
            minutes[who] = minutes.get(who, 0) + len(body) / 2 / RATE / 60
        with one.lock:
            if int(at) != len(one.sound):
                raise Refused(409, have=len(one.sound))
            if len(one.sound) + len(body) // 2 > LONGEST * RATE:
                raise Refused(413)
            one.sound = np.concatenate([one.sound, np.frombuffer(body, '<i2').astype(np.float32) / 32768])
            with turns:
                began = time.monotonic()
                text = understood(one)
                ended = time.monotonic()
            one.touched = ended
        with door:
            if asked.get('end'):
                phrases.pop(name, None)
            counts['requests'] += 1
            counts['sound'] += len(body) / 2 / RATE
            counts['work'] += ended - began
            counts['waited'] += began - started
            counts['slowest'] = max(counts['slowest'], ended - started)
        return dict(text=text, heard=len(one.sound), ms=round((ended - started) * 1000))


def tell():
    """A line for each few minutes with someone speaking: how many and how fast, never what"""
    while True:
        time.sleep(300)
        with door:
            if counts['requests'] or counts['busy']:
                n = max(1, counts['requests'])
                print(f"phrases {counts['phrases']}, at once {counts['most']}, sound {counts['sound']:.0f} s, each hearing {counts['work'] / n:.2f} s after waiting {counts['waited'] / n:.2f} s, slowest {counts['slowest']:.2f} s, refused {counts['busy']}", flush=True)
                for name in counts:
                    counts[name] = type(counts[name])()


class Server(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 128


if __name__ == '__main__':
    for lang in env('LANGS', 'pt,en').split(','):
        ears[lang] = recognizer(lang)
        hear(lang, np.zeros(RATE, np.float32))
        print('hears', lang, flush=True)
    threading.Thread(target=tell, daemon=True).start()
    print('open at', PORT, flush=True)
    Server(('0.0.0.0', PORT), Handler).serve_forever()
