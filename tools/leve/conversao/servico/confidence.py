# Item L23o: how sure the model was of each note of the MIDI, for the app to mark the notes to check. Each note-on gets,
# right before it in its track, a sequencer-specific event (FF 7F: MIDI readers skip the ones they don't know) with
# "MDcf", the model's letter (t: Transkun) and the confidence, 0 to 1000 in two 7-bit bytes, the high one first (leve/src/doubts.ts reads it).
import mido

MARK = tuple(b'MDcf')
NEAR = 0.03  # seconds between a note as the model gave it and as the MIDI has it


def write(path, letter, notes):
    """letter: the model's; notes: (start in seconds, pitch, confidence 0 to 1) of each note of the MIDI file."""
    of = {}
    for start, pitch, confidence in notes:
        of.setdefault(int(pitch), []).append((start, confidence))
    midi = mido.MidiFile(path)
    # (note_seq, pretty_midi and Transkun write one tempo, at the start)
    tempo = next((m.tempo for t in midi.tracks for m in t if m.type == 'set_tempo'), 500000)
    for track in midi.tracks:
        out, now = [], 0
        for message in track:
            now += message.time
            if message.type == 'note_on' and message.velocity > 0:
                start = mido.tick2second(now, midi.ticks_per_beat, tempo)
                found = min(of.get(message.note, []), key=lambda n: abs(n[0] - start), default=None)
                if found and abs(found[0] - start) <= NEAR:
                    value = max(0, min(1000, int(1000 * found[1])))
                    out.append(mido.MetaMessage('sequencer_specific', data=(*MARK, ord(letter), value >> 7, value & 127), time=message.time))
                    message = message.copy(time=0)
            out.append(message)
        track[:] = out
    midi.save(path)
