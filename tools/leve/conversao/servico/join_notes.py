# Item L41: the notes of MT3 and of YourMT3+ on the same audio, as one. YourMT3+ is far ahead of MT3 on music played by people,
# and most of all it names the right instruments; MT3 is ahead on a choir alone and on a plain synthesizer's tone, and hears
# notes in woodwinds which YourMT3+ misses. No rule of "one or the other" kept every set at least as good as MT3 alone; this
# does (docs/LEVE-REGISTRO.md, L41 and L41c, where the sets it was chosen on and the ones it was proved on are apart):
#   - the notes: YourMT3+'s, and those of MT3 which it does not have, but for the ones that are mostly MT3's mistakes: a harmonic
#     of a note that sounds then, a new start of one that is held, and those shorter than SHORT. They go to the instrument of the
#     nearest note of YourMT3+ (MT3's own guess of the instrument is the weaker one). Then one sound is one note: of two
#     instruments which begin the same pitch together, the one with more notes keeps it;
#   - but the instruments are MT3's (each note goes to the nearest of its) where YourMT3+ hears others that are not there: a
#     choir alone (ALONE of MT3's notes are voices) and a keyboard alone that the two hear alike (AGREE: of the notes of the
#     two, those that both have). Until L41c both had MT3's notes too, and so had any music with a third of voices;
#   - and all is MT3's in a choir which the two hear alike: a synthesizer's, as no choir of people is.
# Notes are (start, end, pitch, program, is_drum), in seconds, each program's own as mt3_run.write_midi leaves them. Only
# Python here, no numpy: the tests run it anywhere (tests/unit/conversaoServico.test.ts).
from bisect import bisect_left
from collections import Counter

ALONE = 0.9
AGREE = 0.75
SAME = 0.1  # s between the starts of a note that both have
SHORT = 0.1  # s
TOGETHER = 0.05  # s
HARMONICS = (12, 19, 24, 28, 31)  # semitones above a note
VOICES = {52, 53, 54, 85, 91, 100, 101}
KEYBOARDS = range(0, 8)


def by_pitch(notes):
    out = {}
    for n in sorted(notes):
        out.setdefault(n[2], []).append(n)
    return out


def in_common(a, b, within=SAME):
    """The notes of a which b has: the same pitch, begun within `within` s, each note of b for one of a only."""
    others, out = by_pitch(b), set()
    for pitch, notes in by_pitch(a).items():
        theirs, j = others.get(pitch, []), 0
        for n in notes:
            while j < len(theirs) and theirs[j][0] < n[0] - within:
                j += 1
            if j < len(theirs) and theirs[j][0] <= n[0] + within:
                out.add(n)
                j += 1
    return out


def sounding(notes, begun, still):
    """Whether one of the notes (of one pitch, in order) began before `begun` and ends after `still`."""
    return any(n[1] > still for n in notes if n[0] <= begun)


def nearest(note, notes, starts, longest):
    """The program of the nearest of the notes: a second away in time counts as six semitones."""
    best, program = None, None
    lo = 0
    middle = bisect_left(starts, note[0])
    for step in (-1, 1):
        i = middle - 1 if step < 0 else middle
        while lo <= i < len(notes):
            n = notes[i]
            far = n[0] - note[1] if step > 0 else note[0] - n[0] - longest  # (all that follow are at least as far in time)
            if best is not None and far > best[0]:
                break
            d = max(0.0, n[0] - note[1], note[0] - n[1]) + abs(n[2] - note[2]) / 6
            if best is None or (d, i) < best:
                best, program = (d, i), n[3]
            i += step
    return program


def once(notes):
    """Of two instruments that begin the same pitch within TOGETHER, only the one with more notes."""
    count = Counter(n[3] for n in notes)
    kept = {}
    for n in sorted(notes, key=lambda n: (-count[n[3]], n[3], n[0])):
        same = kept.setdefault(n[2], [])
        if not any(k[3] != n[3] and abs(k[0] - n[0]) < TOGETHER for k in same):
            same.append(n)
    return sorted(n for same in kept.values() for n in same)


def on_theirs(notes, theirs):
    """The notes, each on the instrument of the nearest of theirs."""
    ordered = sorted(theirs)
    starts, longest = [n[0] for n in ordered], max(n[1] - n[0] for n in ordered)
    return [(*n[:3], nearest(n, ordered, starts, longest), False) for n in notes]


def join(mt3, ymt3):
    """The notes of the score, and who wrote them: 'mt3', 'both', or 'named', the notes of both on MT3's instruments. The drums
    are of who wrote the rest (YourMT3+'s, of both)."""
    a, b = ([tuple(n) for n in notes if not n[4]] for notes in (mt3, ymt3))
    if not b:
        return list(mt3), 'mt3'
    has = in_common(a, b)
    alike = bool(a) and 2 * len(has) >= AGREE * (len(a) + len(b))
    choir = bool(a) and sum(n[3] in VOICES for n in a) >= ALONE * len(a)
    if choir and alike:
        return list(mt3), 'mt3'
    theirs = by_pitch(b)
    more = []
    for n in a:
        if n in has or n[1] - n[0] < SHORT:
            continue
        if any(sounding(theirs.get(n[2] - up, ()), n[0] + 0.05, n[0] + 0.02) for up in HARMONICS):
            continue
        if sounding(theirs.get(n[2], ()), n[0] - 0.1, n[0] + 0.03):
            continue
        more.append(n)
    notes, drums = once(b + on_theirs(more, b)), [tuple(n) for n in ymt3 if n[4]]
    if choir or alike and all(n[3] in KEYBOARDS for n in a):
        return once(on_theirs(notes, a)) + drums, 'named'
    return notes + drums, 'both'
