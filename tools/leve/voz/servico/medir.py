"""Item L26h: people speaking at the same time to the ear (ear.py), at the speed they speak: python medir.py <address> <pt|en> <people,people> <seconds> <folder of .npy phrases>
For each number of people: how long each answer takes, and how long after a word is said its text is here."""
import http.client, json, os, random, secrets, sys, threading, time
from urllib.parse import urlsplit

import numpy as np

address, lang, sizes, seconds, folder = sys.argv[1:6]
url = urlsplit(address)
sounds = [np.load(f'{folder}/{f}') for f in sorted(os.listdir(folder)) if f.startswith(lang + '-') and f.endswith('-limpo.npy')]


def connect():
    if url.scheme == 'http':
        return http.client.HTTPConnection(url.netloc, timeout=30)
    proxy = os.environ.get('HTTPS_PROXY')
    if not proxy:
        return http.client.HTTPSConnection(url.netloc, timeout=30)
    p = urlsplit(proxy)
    c = http.client.HTTPSConnection(p.hostname, p.port, timeout=30)
    c.set_tunnel(url.hostname, 443)
    return c


def person(until, late, times, bad):
    c = connect()
    rng = random.Random()
    time.sleep(rng.random() * 3)
    while time.time() < until:
        sound = rng.choice(sounds)
        whole = (np.clip(sound, -1, 1) * 32767).astype('<i2')
        name, sent, began = secrets.token_urlsafe(12), 0, time.time()
        while sent < len(whole):
            said = min(len(whole), int((time.time() - began) * 16000))
            # (as the app: with at least a quarter of a second of new sound)
            if said - sent < 4000 and said < len(whole):
                time.sleep(0.02)
                continue
            body = whole[sent:said].tobytes()
            asked = time.time()
            try:
                c.request('POST', f"/hear?phrase={name}&from={sent}&lang={lang}{'&end=1' if said == len(whole) else ''}", body, {'Origin': 'https://app.melodraft.com', 'Content-Type': 'text/plain'})
                r = c.getresponse()
                d = json.loads(r.read())
            except (OSError, ValueError, http.client.HTTPException) as error:
                bad.append(type(error).__name__)
                c.close()
                c = connect()
                break
            if r.status != 200:
                bad.append(r.status)
                time.sleep(1)
                break
            now = time.time()
            times.append(now - asked)
            # A word said since the last answer waited from when it was said: half of the piece, and the hearing
            late.append(now - asked + (said - sent) / 16000 / 2)
            sent = said
        # (and thinks of what comes next)
        time.sleep(0.5 + rng.random() * 1.5)


for people in map(int, sizes.split(',')):
    late, times, bad = [], [], []
    until = time.time() + float(seconds)
    all_ = [threading.Thread(target=person, args=(until, late, times, bad)) for _ in range(people)]
    [t.start() for t in all_]
    [t.join() for t in all_]
    q = lambda v, p: round(float(np.quantile(v, p)), 2) if v else None
    print(f'{people:3d} people: answer {q(times, .5)} s (9 in 10 under {q(times, .9)}); word to text {q(late, .5)} s ({q(late, .9)}); answers {len(times)}, refused {bad and dict((b, bad.count(b)) for b in set(bad))}', flush=True)
