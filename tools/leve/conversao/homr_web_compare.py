# Item L23a3: compares the MusicXML homr gave in the browser (homr-web-measure.mjs) with what it gave outside it (the
# last run of L23d3, .cache/conversao/l23d3/outfinal/, or another folder of the same names), and gives the note of each
# against the transcription (evalxml.py, as in L23d to L23d3: by measure, pitch and duration).
#   python -I homr_web_compare.py [<results folder>] [<python folder>]
# The Python folder has <test>/in0.musicxml (outfinal), or <test>.<anything>.musicxml (int8py-cmp, item L23a4).
# "same music": equal once the comments with the position in the image (<!-- imgpos: x, y -->, which homr writes for
# each note and which no reader uses) are taken out; those positions are counted apart ("positions off").
import glob
import json
import os
import re
import subprocess
import sys

here = os.path.dirname(os.path.abspath(__file__))
cache = os.path.join(here, '..', '..', '..', '.cache', 'conversao')
results = sys.argv[1] if len(sys.argv) > 1 else os.path.join(cache, 'homr-web-results')
python = sys.argv[2] if len(sys.argv) > 2 else os.path.join(cache, 'l23d3', 'outfinal')
POS = re.compile(rb'<!-- imgpos: (-?\d+), (-?\d+) -->')


def ref_of(name: str) -> str | None:
    if name.startswith(('photo_', 'scan_')):
        d = name.split('_', 1)[1]
        for r in (os.path.join(cache, 'photos-ref', d, 'page.musicxml'), os.path.join(cache, 'photos', 'scans', d, 'page.musicxml')):
            if os.path.exists(r):
                return r
    if name.startswith('demo_'):
        return os.path.join(cache, 'ref', f'{name[5:]}.musicxml')
    if name == 'sim_piano':
        return os.path.join(cache, 'ref', 'piano.musicxml')
    return None


def note(ref: str, est: str) -> str:
    out = subprocess.run([sys.executable, '-I', os.path.join(here, 'evalxml.py'), ref, est], capture_output=True, text=True)
    j = json.loads(out.stdout.strip().splitlines()[-1])
    return f"{j['pitch+dur_F1_by_measure'] * 100:.1f}% ({j['est_measures']}/{j['ref_measures']} compassos)"


def main() -> None:
    for path in sorted(glob.glob(os.path.join(results, '*.musicxml'))):
        test, variant = os.path.basename(path).split('.', 1)
        variant = variant.rsplit('.', 1)[0]
        theirs = glob.glob(os.path.join(python, test, 'in0.musicxml')) or glob.glob(os.path.join(python, f'{test}.*.musicxml'))
        if not theirs:
            print(test, variant, 'no Python result')
            continue
        a = open(theirs[0], 'rb').read().replace(b'\r\n', b'\n')
        b = open(path, 'rb').read().replace(b'\r\n', b'\n')
        same = POS.sub(b'', a) == POS.sub(b'', b)
        pa, pb = POS.findall(a), POS.findall(b)
        off = sum(1 for x, y in zip(pa, pb) if x != y) + abs(len(pa) - len(pb))
        most = max((max(abs(int(x[0]) - int(y[0])), abs(int(x[1]) - int(y[1]))) for x, y in zip(pa, pb)), default=0)
        ref = ref_of(test)
        notes = f'browser {note(ref, path)}, Python {note(ref, theirs[0])}' if ref else 'no transcription'
        print(f'{test} {variant}: same music {same}; positions off {off} of {len(pa)} (at most {most} px); {notes}')


if __name__ == '__main__':
    main()
