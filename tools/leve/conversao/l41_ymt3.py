# Item L41: YourMT3+ (servico/ymt3_run.py, which says what it is) on the recordings of the manifest, as l41_mt3.py runs MT3: the
# same audio at 16 kHz, the same MIDI writer and the same step that gives the programs with few notes to one that stays
# (servico/mt3_run.py).
#   python tools/leve/conversao/l41_ymt3.py <cache folder> <manifest.json> <out folder> [--threads=N] [--batch=8] [--device=cuda] [--quick=0] [set ...]
#   YMT3_SRC (default /cache/leve/l41/src/ymt3), YMT3_WEIGHTS (/cache/leve/l41/weights/ymt3ps/model.ckpt, the service's, "PS";
#   and /cache/leve/l41/weights/ymt3/last.ckpt, the ones of its authors' demo, sha256 ae38e415...)
# --quick=0 decodes as the authors' code does, to see that the quick way gives the same notes.
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, 'servico'), HERE]  # (mt3_run is the service's, not L23h's)
os.environ.setdefault('YMT3_SRC', '/cache/leve/l41/src/ymt3')
WEIGHTS = os.environ.get('YMT3_WEIGHTS', '/cache/leve/l41/weights/ymt3ps/model.ckpt')

from ymt3_run import Program, stand_ins  # noqa: E402,F401 (l41_miros.py's too)


def sequence(notes):
    """The notes (start, end, pitch, program, is_drum) as the NoteSequence which mt3_run.write_midi takes."""
    import both_run

    ns = both_run.sequence(notes)
    tracks = {}  # (note_seq writes one program for each instrument number, and 9 is the drums')
    for n in ns.notes:
        n.instrument = 9 if n.is_drum else tracks.setdefault(n.program, len(tracks) + (len(tracks) > 8))
    return ns


def main(make):
    import l41_mt3
    import mt3_run

    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    opts = dict(a[2:].split('=', 1) for a in sys.argv[1:] if a.startswith('--'))
    program = make(int(opts.get('threads', 2)), opts.get('device', 'cpu'), int(opts.get('batch', 8)), opts.get('quick') != '0')

    def transcribe(path):
        notes = program.notes(mt3_run.load_audio(path))
        return sequence(notes) if notes else None

    l41_mt3.run(args[0], args[1], args[2], args[3:], transcribe)


def ymt3(threads, device, batch, quick):
    program = Program(WEIGHTS, threads, device, batch)
    # (the authors' code asks for less precise sums, which only a GPU does: 155 notes and not 150 in one chorale. The service has
    # no GPU, so what is measured here has to be what a processor gives)
    program.torch.set_float32_matmul_precision('highest')
    program.torch.backends.cudnn.allow_tf32 = False
    if not quick:
        program.tokens = lambda x: program.model.inference(x, None)
    return program


if __name__ == '__main__':
    main(ymt3)
