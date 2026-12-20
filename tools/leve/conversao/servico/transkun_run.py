# Item L23b: Transkun 2.0.1 on one audio file, as L23a measured it outside the browser (transkun_export.py): the model of
# its 2.0 checkpoint, the audio as 32-bit float at Transkun's 44.1 kHz in its own channels, and
# model.transcribe(..., discardSecondHalf=False), as Transkun's transcribe.py; then its writeMidi.
# Transkun's own command reads the audio with pydub as 16-bit, whatever the file: ffmpeg decodes here instead (MP3, WAV
# or FLAC), so a 24-bit or float WAV is not scaled wrong.
#   transkun_run.py <audio> <out.mid>
import os
import subprocess
import sys
import tempfile

import moduleconf
import soundfile as sf
import torch
from transkun import ModelTransformer
from transkun.Data import writeMidi

source, target = sys.argv[1], sys.argv[2]
package = os.path.dirname(ModelTransformer.__file__)
conf = moduleconf.parseFromFile(os.path.join(package, "pretrained/2.0.conf"))["Model"].config
model = ModelTransformer.TransKun(conf=conf)
checkpoint = torch.load(os.path.join(package, "pretrained/2.0.pt"), map_location="cpu")
model.load_state_dict(checkpoint.get("best_state_dict", checkpoint.get("state_dict")), strict=False)
model.eval()
torch.set_grad_enabled(False)

with tempfile.TemporaryDirectory(dir=os.path.dirname(os.path.abspath(target))) as folder:
    wav = os.path.join(folder, "audio.wav")
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-i", source, "-vn", "-ar", str(model.fs), "-c:a", "pcm_f32le", wav],
                   check=True)
    audio, fs = sf.read(wav, dtype="float32", always_2d=True)

notes = model.transcribe(torch.from_numpy(audio), discardSecondHalf=False)
if not [n for n in notes if n.pitch >= 0]:
    sys.exit(2)  # no note (the pedals have negative pitches)
writeMidi(notes).write(target)
