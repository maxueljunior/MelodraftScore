# Item L23b: Transkun 2.0.1 on one audio file, as L23a measured it outside the browser (transkun_export.py): the model of
# its 2.0 checkpoint, the audio as 32-bit float at Transkun's 44.1 kHz in its own channels, and
# model.transcribe(..., discardSecondHalf=False), as Transkun's transcribe.py; then its writeMidi.
# Transkun's own command reads the audio with pydub as 16-bit, whatever the file: ffmpeg decodes here instead (MP3, WAV
# or FLAC), so a 24-bit or float WAV is not scaled wrong.
#   transkun_run.py <audio> <out.mid>
import math
import os
import sys
import tempfile

import moduleconf
import soundfile as sf
import torch
import torch.nn.functional as F
from transkun import ModelTransformer
from transkun.Data import writeMidi

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import audio_in
import beats
import confidence


def start_marginals(score, noise):
    """Item L23o: Transkun's decoder is a semi-CRF over each key's notes (its NeuralSemiCRFInterval.py): the probability
    that a note of a key starts at a frame, over all the ways to fill the segment (forward and backward; the package's
    own forward_backward gives the same for each start and end, in four times the memory). score: [end, start, key],
    noise: [frame, key]. Returns [frame, key]."""
    frames = score.shape[0]
    alone = F.softplus(torch.diagonal(score, dim1=0, dim2=1)).T
    before, after = torch.zeros_like(alone), torch.zeros_like(alone)
    start = torch.full_like(alone, float("-inf"))
    before[0], after[-1] = alone[0], alone[-1]
    for i in range(1, frames):
        before[i] = alone[i] + torch.logaddexp(before[i - 1] + noise[i - 1], torch.logsumexp(before[:i] + score[i, :i], 0))
        k = frames - 1 - i
        start[k] = torch.logsumexp(after[k + 1:] + score[k + 1:, k], 0)
        after[k] = alone[k] + torch.logaddexp(after[k + 1] + noise[k], start[k])
    return torch.exp(before + start - before[-1])


def with_confidence(model):
    """Each note transcribe gives says how likely a note of its key was to start there, two frames (46 ms) more or less."""
    frames_of, notes_of, last = model.processFramesBatch, model.transcribeFrames, {}

    def process(batch):
        last["crf"], context = frames_of(batch)
        return last["crf"], context

    def transcribe(batch, **options):
        notes, ends = notes_of(batch, **options)
        chance = start_marginals(last["crf"].score, last["crf"].noiseScore).numpy()
        seconds = model.hopSize / model.fs
        for note in notes[0]:
            at = round(note.start / seconds)
            note.confidence = min(1.0, float(chance[max(0, at - 2):at + 3, model.targetMIDIPitch.index(note.pitch)].sum()))
        last.clear()
        return notes, ends

    model.processFramesBatch, model.transcribeFrames = process, transcribe


source, target = sys.argv[1], sys.argv[2]
package = os.path.dirname(ModelTransformer.__file__)
conf = moduleconf.parseFromFile(os.path.join(package, "pretrained/2.0.conf"))["Model"].config
model = ModelTransformer.TransKun(conf=conf)
checkpoint = torch.load(os.path.join(package, "pretrained/2.0.pt"), map_location="cpu")
model.load_state_dict(checkpoint.get("best_state_dict", checkpoint.get("state_dict")), strict=False)
model.eval()
with_confidence(model)


def with_progress(model, samples):
    """Item L27: transcribe goes through the audio in steps (its loop: the audio padded at both ends); each one is told."""
    frames_of, done = model.transcribeFrames, 0
    pad = model.segmentSizeInSecond - model.segmentHopSizeInSecond
    step = math.ceil(model.segmentHopSizeInSecond * model.fs / model.hopSize) * model.hopSize
    total = math.ceil((samples + 2 * math.ceil(pad * model.fs)) / step)
    audio_in.say(step='listen', done=0, total=total)

    def transcribe(*args, **options):
        nonlocal done
        out = frames_of(*args, **options)
        done += 1
        audio_in.say(step='listen', done=min(done, total), total=total)
        return out

    model.transcribeFrames = transcribe


torch.set_grad_enabled(False)

with tempfile.TemporaryDirectory(dir=os.path.dirname(os.path.abspath(target))) as folder:
    wav = os.path.join(folder, "audio.wav")
    audio_in.decode(source, wav, model.fs)
    audio, fs = sf.read(wav, dtype="float32", always_2d=True)

with_progress(model, audio.shape[0])
notes = model.transcribe(torch.from_numpy(audio), discardSecondHalf=False)
if not [n for n in notes if n.pitch >= 0]:
    sys.exit(2)  # no note (the pedals have negative pitches)
audio_in.say(step='write')
writeMidi(notes).write(target)
confidence.write(target, 't', [(n.start, n.pitch, n.confidence) for n in notes if n.pitch >= 0])
# Item L34, and on since L23k5: the piano too on the beats of the audio, when the service says so; otherwise the MIDI stays as it
# was played, and the app's importer finds the beats by itself.
del model, audio, notes
beats.place(source, target)
