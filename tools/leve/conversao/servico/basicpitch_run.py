# Item L23k2: Basic Pitch 0.4.0 (Spotify, Apache-2.0) on one audio file of a solo voice, for the service's "Voice". On
# vocadito's 40 recorded solo voices (l23k_voz.py) it gave 49.1% where MT3, which was not trained on voices, gave 19.1%
# (docs/LEVE-REGISTRO.md, L23k and L23k2). Since L40b GAME writes the notes instead (game_run.py, 65.7%) when the service
# gives the folder of its weights in GAME_MODEL; Basic Pitch does it without them, and when GAME fails or hears no note, so
# a conversion never depends on GAME. Its ONNX model, run by onnxruntime, with its own defaults (as
# `basic-pitch <out> <audio>`, and as L23e ran it), then:
#   - one note at a time (one_at_a_time): a voice sings one note; a note that begins while another sounds ends it;
#   - a MIDI of one track, a voice (program 52, which MT3 gives voices and the importer reads as a voice staff), without
#     Basic Pitch's pitch bends (a score does not use them; L23e);
#   - the notes on the beats of the audio, when ON_BEATS: GAME's by beats.py since L34, and Basic Pitch's as before
#     (mt3_run.as_before): on its notes, which are less right, the new rhythm was worse (docs/LEVE-REGISTRO.md, L34).
#   basicpitch_run.py <audio> <out.mid> [--no-beats] [--poly]
# Exits 2 when no note was found. The audio is decoded by ffmpeg (MP3, WAV or FLAC) into a float WAV, which Basic Pitch
# reads at 22050 Hz (librosa) and the beats at 16 kHz, as MT3's run reads them.
import logging
import os
import sys
import tempfile

PROGRAM = 52  # General MIDI "Choir Aahs": the program MT3 gives singing; MuseScore's importer makes it a voice staff
# L23k2: on vocadito, the notes on the beats (on_beats, eighths) against without; see docs/LEVE-REGISTRO.md, L23k2.
ON_BEATS = True


def one_at_a_time(notes):
    """notes: (start, end, pitch, ...) in seconds. A solo voice sings one note at a time: in order of start (the louder
    first, for the same start), a note that begins while the one before it still sounds ends that one; a note that
    begins less than 10 ms after the one before it is dropped (the same onset heard twice, as a chord)."""
    out = []
    for n in sorted(notes, key=lambda n: (n[0], -(n[3] if len(n) > 3 else 0))):
        if out and n[0] - out[-1][0] < 0.01:
            continue
        if out and n[0] < out[-1][1]:
            out[-1] = (out[-1][0], n[0], *out[-1][2:])
        out.append(tuple(n))
    return out


def write_midi(notes, target, program=PROGRAM):
    """One track of the notes (start, end, pitch, amplitude, ...), velocity from the amplitude as Basic Pitch writes it."""
    import pretty_midi

    midi = pretty_midi.PrettyMIDI(initial_tempo=120)
    voice = pretty_midi.Instrument(program=program)
    for start, end, pitch, amplitude, *_ in notes:
        voice.notes.append(pretty_midi.Note(velocity=int(round(127 * amplitude)), pitch=int(pitch), start=start, end=end))
    midi.instruments.append(voice)
    midi.write(target)


def transcribe(wav):
    """Basic Pitch's note events for the audio, with its defaults (predict, the ONNX model of its package)."""
    logging.disable(logging.WARNING)  # (its warnings that TensorFlow, CoreML and TFLite are not installed)
    from basic_pitch import ICASSP_2022_MODEL_PATH
    from basic_pitch.inference import Model, predict

    assert str(ICASSP_2022_MODEL_PATH).endswith('.onnx'), ICASSP_2022_MODEL_PATH
    _, _, notes = predict(wav, Model(ICASSP_2022_MODEL_PATH))
    return [(float(s), float(e), int(p), float(a)) for s, e, p, a, *_ in notes]


def hear(wav):
    """The notes of the voice, one at a time, and who wrote them, GAME or Basic Pitch; said too, for the service's log."""
    import audio_in

    why = None
    if os.environ.get('GAME_MODEL'):
        try:
            import game_run

            notes = game_run.transcribe(wav, os.environ['GAME_MODEL'], audio_in.say)
            if notes:
                audio_in.say(by='game')
                return one_at_a_time(notes), 'game'
            why = 'no notes'
        except Exception as e:
            why = type(e).__name__
    audio_in.say(by='basicpitch', **({'why': why} if why else {}))
    return transcribe(wav), 'basicpitch'


def main(argv):
    args = [a for a in argv if not a.startswith('--')]
    source, target = args[0], args[1]
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import librosa

    import audio_in
    import beats
    import mt3_run

    with tempfile.TemporaryDirectory() as folder:
        wav = os.path.join(folder, 'audio.wav')
        audio_in.decode(source, wav)
        audio_in.say(step='listen', done=0, total=1)  # (L27: Basic Pitch hears it at once, in seconds)
        notes, by = hear(wav)
        if not notes:
            return 2  # no note
        if '--poly' not in argv:
            notes = one_at_a_time(notes)
        write_midi(notes, target)
        if ON_BEATS and '--no-beats' not in argv:
            def before():
                audio, _ = librosa.load(wav, sr=16000)
                mt3_run.as_before(target, audio, lines=False)

            if by == 'game':
                beats.place(source, target, before, meter=False)  # (L34; a voice says too little of its bar lines for L23k5's)
            else:
                audio_in.say(step='beat')
                before()
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
