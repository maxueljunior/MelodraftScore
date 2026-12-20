# Item L23b: are the notes of two Transkun runs the same? The MIDI the service gave against the notes of L23a's run
# outside it (transkun-rec/data/<name>.json, from transkun_export.py) or another MIDI: same pitch, onset and offset within
# 5 ms (a tick of the MIDI file is about 2.3 ms). The pedals (negative pitches in the JSON) are left out.
#   python compare_midi.py <service.mid> <other.json|other.mid>
import json
import sys

import pretty_midi


def notes(path):
    if path.endswith(".json"):
        return sorted((round(s, 4), round(e, 4), int(p)) for s, e, p, _ in json.load(open(path))["notes"] if p >= 0)
    midi = pretty_midi.PrettyMIDI(path)
    return sorted((n.start, n.end, n.pitch) for i in midi.instruments for n in i.notes)


a, b = notes(sys.argv[1]), notes(sys.argv[2])
left = list(b)
same = 0
for start, end, pitch in a:
    for k, (s, e, p) in enumerate(left):
        if p == pitch and abs(s - start) <= 0.005 and abs(e - end) <= 0.005:
            same += 1
            del left[k]
            break
print(json.dumps({"service_notes": len(a), "other_notes": len(b), "same_within_5ms": same}))
