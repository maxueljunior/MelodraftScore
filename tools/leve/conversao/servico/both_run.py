# Item L41: one audio file of "another instrument or voice", heard by MT3 (mt3_run.py) and by YourMT3+ (ymt3_run.py, a process
# beside it) at the same time, and the notes of the two joined (join_notes.py); then on the beats of the audio, as before.
#   both_run.py <audio> <out.mid> [--threads=N]
# YourMT3+ runs when the service gives its weights (YMT3_MODEL, ymt3.mjs). Without them, or when it fails, hears nothing or
# is far behind MT3 (patience), the score is MT3's alone, byte by byte what mt3_run.py writes: a conversion never depends on
# YourMT3+. It says which it was, for the service's log. Exits 2 when no note was found.
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time

HERE = os.path.dirname(os.path.abspath(__file__))
MARK = 'melodraft: '


def patience(took, seconds):
    """How long YourMT3+ has once MT3 is done, by the time MT3 took and the length of the audio: far more than it needs, and
    still within the time the service gives a conversion (three times its estimate, and 300 s at least)."""
    return float(os.environ.get('YMT3_PATIENCE_S') or max(60, 1.5 * took, 1.5 * seconds))


class Heard:
    """How far the two are, as one (L27): what both have heard."""

    def __init__(self, say):
        self.say, self.at, self.lock = say, {}, threading.Lock()

    def tell(self, who, done, total):
        with self.lock:
            self.at[who] = (done, total)
            done, total = min(self.at.values(), key=lambda a: a[0] / a[1])
            self.say(step='listen', done=done, total=total)

    def without(self, who):
        with self.lock:
            self.at.pop(who, None)


class Beside:
    """YourMT3+ in a process of its own, on the same audio."""

    def __init__(self, audio, folder, heard):
        import numpy as np

        self.heard, self.why, self.last = heard, None, ''
        self.target = os.path.join(folder, 'notes.json')
        np.save(os.path.join(folder, 'audio.npy'), audio)
        heard.tell('ymt3', 0, 1)  # (MT3 may be done before it says anything)
        env = {**os.environ, 'PYTHONPATH': os.environ.get('YMT3_LIB', '/opt/ymt3/lib')}
        self.run = subprocess.Popen([sys.executable, os.path.join(HERE, 'ymt3_run.py'), os.path.join(folder, 'audio.npy'), self.target],
                                    env=env, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True, errors='replace')
        self.reader = threading.Thread(target=self.read, daemon=True)
        self.reader.start()

    def read(self):
        for line in self.run.stderr:
            if line.startswith(MARK):
                what = json.loads(line[len(MARK):])
                self.heard.tell('ymt3', what['done'], what['total'])
            elif line.strip():
                self.last = line.strip()  # (of an error, its last line says which)

    def notes(self, seconds):
        """Its notes, when it is done; none (and why) when there is nothing to use, or not within the seconds."""
        try:
            code = self.run.wait(seconds)
            self.reader.join(5)
            if code:
                # (killed, for one when the memory ended: it had no last word. The service takes only words here: progress.mjs)
                self.why = f'killed {-code}' if code < 0 else re.sub(r'\W', '', self.last.split(':')[0].split('.')[-1])[:40] or f'exit {code}'
                return []
            with open(self.target) as f:
                notes = json.load(f)
            self.why = None if notes else 'no notes'
            return notes
        except subprocess.TimeoutExpired:
            self.why = 'too long'
            return []
        finally:
            self.stop()

    def stop(self):
        self.heard.without('ymt3')
        if self.run.poll() is None:
            self.run.kill()


def sequence(notes):
    """(start, end, pitch, program, is_drum) as the NoteSequence which mt3_run.write_midi takes."""
    from note_seq.protobuf import music_pb2

    ns = music_pb2.NoteSequence(ticks_per_quarter=220)
    ns.tempos.add(qpm=120)
    for start, end, pitch, program, is_drum in notes:
        ns.notes.add(program=program, is_drum=is_drum, pitch=pitch, start_time=start, end_time=end, velocity=100)
        ns.total_time = max(ns.total_time, end)
    return ns


def tuples(ns):
    return [(n.start_time, n.end_time, n.pitch, n.program, n.is_drum) for n in ns.notes]


def main(argv):
    sys.path.insert(0, HERE)
    import audio_in
    import join_notes
    import mt3_run

    args = [a for a in argv if not a.startswith('--')]
    threads = int(next((a.split('=')[1] for a in argv if a.startswith('--threads=')), 0)) or None
    source, target = args[0], args[1]
    audio = mt3_run.load_audio(source)
    heard, began = Heard(audio_in.say), time.monotonic()
    with tempfile.TemporaryDirectory() as folder:
        beside = Beside(audio, folder, heard) if os.environ.get('YMT3_MODEL') else None
        try:
            ns = mt3_run.Transcriber(threads).transcribe(audio, lambda step, done, total: heard.tell('mt3', done, total))
            mine = []
            if ns.notes:
                mt3_run.write_midi(ns, target)  # (what stays if the rest says nothing better; and ns has the instruments merged)
                mine = tuples(ns)
            heard.without('mt3')
            notes = beside.notes(patience(time.monotonic() - began, len(audio) / 16000)) if beside else []
        finally:
            if beside:
                beside.stop()
        by, why = 'mt3', beside.why if beside else 'not ready'  # (its weights: /health says why)
        if notes:
            try:
                theirs = sequence(notes)
                mt3_run.write_midi(theirs, os.path.join(folder, 'theirs.mid'))
                joined, who = join_notes.join(mine, tuples(theirs))
                if who == 'both':
                    mt3_run.write_midi(sequence(joined), os.path.join(folder, 'both.mid'))
                    shutil.copyfile(os.path.join(folder, 'both.mid'), target)
                by = who
            except Exception as e:  # (whatever it is, MT3's score is there)
                why = type(e).__name__
    if not mine and by != 'both':
        return 2  # no note
    audio_in.say(by=by, **({'why': why} if why else {}))
    audio_in.say(step='beat')
    beats = mt3_run.find_beats(audio)
    audio_in.say(step='write')
    mt3_run.on_beats(target, target, beats)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
