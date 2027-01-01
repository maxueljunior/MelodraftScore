# Item L41b: the notes of "other instruments" given to the instruments a person said play in the audio. The notes stay the
# ones that would be written without a choice (join_notes.py), and only whose they are changes, so a wrong choice never loses
# one: a note heard on a chosen instrument stays on it, and any other goes to the chosen one it is most like, by the family of
# the instrument it was heard on and by how near its pitch is to what each one plays. What MT3 alone heard goes with the nearest
# note, as in join_notes.py. Nothing else can be done for the drums, which have no pitch: when they were heard and not chosen
# (or only they were chosen), those notes are left out of the score, and the app says how many (both_run.py).
# How it was measured, also with a wrong choice: docs/LEVE-REGISTRO.md, L41b, and ../l41b_escolha.py.
#
# Notes are (start, end, pitch, program, is_drum), in seconds. Only Python here, no numpy: the tests run it anywhere
# (tests/unit/conversaoServico.test.ts).
from join_notes import nearest

# The program each one is written with, the other programs of General MIDI that the two models name it by (theirs are classes:
# 0 for any piano, 64 for the two highest saxophones), the notes it plays (from, to) and the middle of them. The names are the
# service's list (instruments.mjs).
INSTRUMENTS = {
    'piano': (0, range(0, 6), 21, 108, 62),
    'harpsichord': (6, (6, 7), 29, 89, 60),
    'organ': (19, range(16, 21), 24, 108, 60),
    'accordion': (21, (21, 23), 29, 96, 65),
    'synth': (80, (38, 39, 50, 51, 62, 63, *range(80, 85), *range(86, 91), *range(92, 104)), 21, 108, 64),
    'acoustic-guitar': (24, (24, 25), 38, 84, 57),
    'electric-guitar': (27, range(26, 32), 38, 88, 60),
    'electric-bass': (33, range(33, 40), 23, 67, 38),
    'violin': (40, (40,), 55, 103, 74),
    'viola': (41, (41,), 48, 91, 63),
    'cello': (42, (42,), 36, 81, 51),
    'double-bass': (43, (43, 32), 24, 67, 40),
    'strings': (48, (44, 45, 48, 49, 50, 51), 24, 103, 62),
    'harp': (46, (46,), 23, 104, 62),
    'voice': (52, (52, 53, 54, 85, 91, 100, 101), 38, 86, 62),
    'flute': (73, (73, *range(75, 80)), 59, 98, 78),
    'piccolo': (72, (72,), 74, 108, 88),
    'recorder': (74, (74,), 53, 98, 76),
    'oboe': (68, (68,), 58, 93, 74),
    'english-horn': (69, (69,), 52, 83, 65),
    'clarinet': (71, (71,), 50, 94, 67),
    'bassoon': (70, (70,), 34, 76, 50),
    'soprano-sax': (64, (64,), 56, 90, 71),
    'alto-sax': (65, (64, 65), 49, 83, 64),
    'tenor-sax': (66, (66,), 44, 78, 58),
    'baritone-sax': (67, (67,), 36, 71, 50),
    'trumpet': (56, (56, 59), 52, 86, 70),
    'horn': (60, (60,), 35, 79, 57),
    'trombone': (57, (57,), 34, 76, 52),
    'tuba': (58, (58,), 22, 65, 41),
    'brass': (61, (61, 62, 63), 28, 86, 60),
    'timpani': (47, (47,), 36, 60, 46),
    'vibraphone': (11, (8, 10, 11, 14, 15), 53, 96, 72),
    'marimba': (12, (12,), 36, 96, 64),
    'xylophone': (13, (13,), 65, 108, 82),
    'glockenspiel': (9, (9,), 77, 110, 90),
}
# The players of the two that are a whole section: heard one by one, they are of the section when it was chosen and they were not
SECTIONS = {'strings': range(40, 44), 'brass': range(56, 61)}
DRUMS = 'drums'
FAMILIES = (('keyboard', range(0, 8)), ('mallets', range(8, 16)), ('organ', range(16, 24)), ('guitar', range(24, 32)), ('bass', range(32, 40)),
            ('strings', (*range(40, 47), 48, 49, 50, 51)), ('timpani', (47,)), ('voice', (52, 53, 54, 85, 91, 100, 101)), ('brass', range(56, 64)),
            ('reeds', range(64, 72)), ('pipes', range(72, 80)), ('synth', range(80, 104)))
FAMILY = {p: name for name, programs in reversed(FAMILIES) for p in programs}
# Families that the models take one for the other more than the rest (1 is any two)
ALIKE = {frozenset(pair): d for *pair, d in (('reeds', 'pipes', 0.3), ('synth', 'organ', 0.4), ('strings', 'voice', 0.5), ('reeds', 'brass', 0.6),
                                             ('synth', 'keyboard', 0.6), ('organ', 'keyboard', 0.6), ('guitar', 'keyboard', 0.6), ('pipes', 'strings', 0.7))}
FAR = 1.5  # what another family costs, in octaves (squared) from the middle of what an instrument plays
OUTSIDE = 2.0  # what a note it cannot play costs, and a quarter more for each semitone


def unlike(program, pitch, name):
    """How little a note of this pitch, heard on this program, is of the instrument."""
    written, heard, low, high, middle = INSTRUMENTS[name]
    out = ((pitch - middle) / 12) ** 2
    if program not in heard:
        a, b = FAMILY.get(program), FAMILY[written]
        out += 1 + (0 if a == b else FAR * ALIKE.get(frozenset((a, b)), 1))
    if not low <= pitch <= high:
        out += OUTSIDE + max(low - pitch, pitch - high) / 4
    return out


def who(program, pitch, names):
    """The program of the instrument the note goes to: of the ones it was heard on, if any, then of its section, and otherwise of
    all."""
    these = [n for n in names if program in INSTRUMENTS[n][1]] or [n for n in names if program in SECTIONS.get(n, ())] or names
    return INSTRUMENTS[min(these, key=lambda n: (unlike(program, pitch, n), n))][0]


def give(notes, heard, names):
    """The notes, each with the program of one of the instruments (names, without the drums, at least one). heard: the notes as
    each model gave them, before the programs with few notes went to others (mt3_run.merge_programs): the first model's are
    given by what it heard, and the notes only the others have go with the nearest of those. The drums stay as they are."""
    names = sorted(names)
    as_heard = {}
    for n in heard[0]:
        if not n[4]:
            as_heard.setdefault((n[2], round(n[0], 3)), []).append(n[3])
    chosen = {p for n in names for p in INSTRUMENTS[n][1]}
    given, rest = [], []
    for n in notes:
        programs = as_heard.get((n[2], round(n[0], 3)))
        if n[4]:
            continue
        if programs:  # (heard on two instruments at once, and written once: the chosen one)
            program = min(programs, key=lambda p: (p not in chosen, p))
            given.append((*n[:3], who(program, n[2], names), False))
        else:
            rest.append(n)
    ordered = sorted(given)
    starts, longest = [n[0] for n in ordered], max((n[1] - n[0] for n in ordered), default=0)
    for n in rest:
        given.append((*n[:3], nearest(n, ordered, starts, longest) if ordered else who(n[3], n[2], names), False))
    return sorted(given) + [n for n in notes if n[4]]


def left_out(notes, names):
    """Whether the drums (True) or the pitched notes (False) are to be left out, and how many they are; None when none are, or
    when nothing else would be left."""
    drums = sum(1 for n in notes if n[4])
    pitched = len(notes) - drums
    if DRUMS not in names:
        return (True, drums) if drums and pitched else None
    return (False, pitched) if len(names) == 1 and drums and pitched else None


def usable(notes, names):
    """Whether any of the notes can go to what was chosen."""
    return any((DRUMS in names) if n[4] else (set(names) != {DRUMS}) for n in notes)


def take_out(target, drums):
    """The MIDI without its drums, or without everything else. Done last, on the finished file, so that the beats and the bars
    are found with all that was heard, and are the ones of the score without a choice."""
    import mido

    midi = mido.MidiFile(target)
    kept = []
    for track in midi.tracks:
        out, carry, played = mido.MidiTrack(), 0, 0
        for message in track:
            if not message.is_meta and message.type != 'sysex' and (message.channel == 9) == drums:
                carry += message.time
                continue
            played += message.type == 'note_on'
            out.append(message.copy(time=message.time + carry))
            carry = 0
        if played or not kept:  # (the first has the tempo and the meter)
            kept.append(out)
    midi.tracks[:] = kept
    midi.save(target)
