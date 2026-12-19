import sys, json, numpy as np, pretty_midi, mir_eval
def notes(path):
    m = pretty_midi.PrettyMIDI(path)
    iv, p = [], []
    for inst in m.instruments:
        if inst.is_drum: continue
        for n in inst.notes:
            if n.end - n.start < 0.02: continue
            iv.append([n.start, n.end]); p.append(pretty_midi.note_number_to_hz(n.pitch))
    return np.array(iv).reshape(-1,2), np.array(p)
ri, rp = notes(sys.argv[1]); ei, ep = notes(sys.argv[2])
P,R,F,_ = mir_eval.transcription.precision_recall_f1_overlap(ri, rp, ei, ep, onset_tolerance=0.05, offset_ratio=None)
P2,R2,F2,_ = mir_eval.transcription.precision_recall_f1_overlap(ri, rp, ei, ep, onset_tolerance=0.05, offset_ratio=0.2)
# pitch-class-insensitive-to-octave check: chroma onset F1
rc = 440*2**((np.round(12*np.log2(rp/440))%12)/12); ec = 440*2**((np.round(12*np.log2(ep/440))%12)/12) if len(ep) else ep
P3,R3,F3,_ = mir_eval.transcription.precision_recall_f1_overlap(ri, rc, ei, ec, onset_tolerance=0.05, offset_ratio=None)
print(json.dumps({"ref_notes": len(rp), "est_notes": len(ep), "onset_P": round(P,3), "onset_R": round(R,3), "onset_F1": round(F,3), "onset_offset_F1": round(F2,3), "chroma_onset_F1": round(F3,3)}))
