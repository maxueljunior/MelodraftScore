# Item L41: MT3 as the service has it (servico/mt3_run.py), on every recording of the manifest l41_outros.py makes, to be
# compared with the programs of l41_ymt3.py and l41_miros.py.
#   /opt/mt3/bin/python tools/leve/conversao/l41_mt3.py <cache folder> <manifest.json> <out folder> [--threads=N] [--device=cuda] [set ...]
# Writes <out>/raw/<set>/<name>.mid (the notes as MT3 gives them), <out>/<set>/<name>.mid (as the service writes them: the
# programs with few notes given to one that stays, one track per instrument; before the beats) and <out>/time.jsonl. What is
# already there is not made again.
import json
import os
import resource
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'servico'))
import mt3_run  # noqa: E402


def items(manifest, sets):
    return [i for i in json.load(open(manifest)) if not sets or i['set'] in sets]


def run(cache, manifest, out, sets, transcribe):
    """transcribe(path) -> note_seq NoteSequence, or None when nothing was heard."""
    for item in items(manifest, sets):
        target = os.path.join(out, item['set'], item['name'] + '.mid')
        raw = os.path.join(out, 'raw', item['set'], item['name'] + '.mid')
        if os.path.exists(target):
            continue
        for path in (target, raw):
            os.makedirs(os.path.dirname(path), exist_ok=True)
        began = time.perf_counter()
        ns = transcribe(os.path.join(cache, item['audio']))
        seconds = time.perf_counter() - began
        count = len(ns.notes) if ns else 0
        if count:
            mt3_run.write_midi(ns, raw, merge=False)
            mt3_run.write_midi(ns, target)
        row = {'set': item['set'], 'name': item['name'], 'seconds': round(seconds, 1), 'audio': item['seconds'], 'notes': count,
               'peak_mb': round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024)}
        with open(os.path.join(out, 'time.jsonl'), 'a') as f:
            f.write(json.dumps(row) + '\n')
        print(json.dumps(row), flush=True)


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    threads = int(next((a.split('=')[1] for a in sys.argv if a.startswith('--threads=')), 2))
    program = mt3_run.Transcriber(threads)
    if '--device=cuda' in sys.argv:  # (only to be done sooner: the notes are the same, the time is not the service's)
        program.model.to('cuda')
        generate = program.model.generate
        program.model.generate = lambda inputs, **kwargs: generate(inputs=inputs.to('cuda'), **kwargs)
    run(args[0], args[1], args[2], args[3:], lambda path: program.transcribe(mt3_run.load_audio(path)))
