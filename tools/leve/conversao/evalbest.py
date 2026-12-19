import sys, json, numpy as np, pretty_midi, mir_eval
def notes(path, shift=0.0):
    m = pretty_midi.PrettyMIDI(path); iv=[]; p=[]
    for inst in m.instruments:
        if inst.is_drum: continue
        for n in inst.notes:
            if n.end-n.start < 0.02: continue
            iv.append([max(0.0,n.start-shift), max(0.001,n.end-shift)]); p.append(pretty_midi.note_number_to_hz(n.pitch))
    return np.array(iv).reshape(-1,2), np.array(p)
ri, rp = notes(sys.argv[1]); best=(0,0,0,0)
for s in np.arange(-0.1, 0.41, 0.02):
    ei, ep = notes(sys.argv[2], s)
    P,R,F,_ = mir_eval.transcription.precision_recall_f1_overlap(ri, rp, ei, ep, onset_tolerance=0.1, offset_ratio=None)
    if F > best[0]: best=(F,P,R,s)
print(json.dumps({"lenient_onset_F1": round(best[0],3), "P": round(best[1],3), "R": round(best[2],3), "shift_s": round(best[3],2)}))
