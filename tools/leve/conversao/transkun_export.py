# Item L23a: Transkun (PyTorch) for the browser. Exports to ONNX the part of the model that is a network: from the
# frames of one segment of audio (16 s) to the interval scores of the semi-CRF and the context; and the small network
# that gives each found note its velocity and the fine onset and offset. The rest of TransKun.transcribe() (cutting the
# audio into segments, the Viterbi of the semi-CRF, joining the segments) is plain code, in web/transkun.mjs.
# Then runs Transkun as it is (transcribe) and keeps its notes and time, for the browser test to compare with.
#   python transkun_export.py <out dir> <audio.wav> ...
# Writes <out dir>/transkun.onnx, attributes.onnx, tests.json and data/ (the audio, the settings, Python's notes).
import json
import math
import os
import shutil
import sys
from time import perf_counter

import moduleconf
import numpy as np
import onnx
import onnxruntime as ort
import soundfile as sf
import torch
from transkun import ModelTransformer
from transkun.Util import makeFrame

ort.set_default_logger_severity(3)
out_dir = os.path.abspath(sys.argv[1])
data_dir = os.path.join(out_dir, "data")
os.makedirs(data_dir, exist_ok=True)
package = os.path.dirname(ModelTransformer.__file__)
conf = moduleconf.parseFromFile(os.path.join(package, "pretrained/2.0.conf"))["Model"].config
model = ModelTransformer.TransKun(conf=conf)
checkpoint = torch.load(os.path.join(package, "pretrained/2.0.pt"), map_location="cpu")
model.load_state_dict(checkpoint.get("best_state_dict", checkpoint.get("state_dict")), strict=False)
model.eval()
torch.set_grad_enabled(False)


class Scores(torch.nn.Module):
    """processFramesBatch() without the CRF object: frames [1, channels, nFrame, windowSize] -> S, S_skip, ctx.
    MelSpectrum is written out here with the same steps, only with the mel matrix as one 2-D product: exported as it
    is, the product became an Expand of the matrix to every frame (1.3 GB)."""

    def __init__(self, m):
        super().__init__()
        self.m = m
        spectrum = m.framewiseFeatureExtractor.spectrogramExtractor
        self.register_buffer("wins", torch.cat([spectrum.win.unsqueeze(0), spectrum.winGen.get().t()], dim=0))

    def forward(self, frames):
        m = self.m
        mel_spectrum = m.framewiseFeatureExtractor
        mean = torch.mean(frames, dim=[1, 2, 3], keepdim=True)
        std = torch.std(frames, dim=[1, 2, 3], keepdim=True)
        frames = (frames - mean) / (std + 1e-8)
        spectrogram = torch.fft.rfft(frames.unsqueeze(-2) * self.wins, norm="ortho")  # [1, ch, T, wins, F]
        power = spectrogram.abs().pow(2).mean(dim=1, keepdim=True)  # toMono
        n_frames, n_wins, n_freq = power.shape[2], power.shape[3], power.shape[4]
        mel = (power.reshape(-1, n_freq) @ mel_spectrum.freq2mels).reshape(1, 1, n_frames, n_wins, -1)
        mel = mel.transpose(-1, -2)  # [1, 1, T, mels, wins]
        eps = mel_spectrum.eps
        mel = ((mel + eps).log() - math.log(eps)) / (-math.log(eps))
        features = mel.reshape(1, *mel.shape[-3:])
        ctx = m.backbone(features, outputIndices=torch.tensor(m.targetMIDIPitch))
        S, S_skip = m.scorer(ctx)
        return S.flatten(-2, -1), S_skip.flatten(-2, -1), ctx


class Attributes(torch.nn.Module):
    """The end of transcribeFrames(): velocity (the mode), the fine onset and offset, and whether they are there."""

    def __init__(self, m):
        super().__init__()
        self.m = m

    def forward(self, ctx_a, ctx_b):
        x = torch.cat([ctx_a, ctx_b, ctx_a * ctx_b], dim=-1)
        velocity = torch.argmax(self.m.velocityPredictor(x), dim=-1)
        of_value, of_presence = self.m.refinedOFPredictor(x).chunk(2, dim=-1)
        mean = torch.distributions.ContinuousBernoulli(logits=of_value).mean
        of_value = torch.clamp((mean - 0.5) / 0.99, -0.5, 0.5)
        return velocity, of_value, of_presence > 0


def export(module, args, path, names_in, names_out, dynamic=None):
    torch.onnx.export(module, args, path, input_names=names_in, output_names=names_out, opset_version=18, dynamo=True,
                      dynamic_shapes=dynamic)
    # One file, with only the weights the graph uses (the exporter writes all of them to a .data file)
    graph = onnx.load(path)
    used = {name for node in graph.graph.node for name in node.input}
    keep = [init for init in graph.graph.initializer if init.name in used]
    del graph.graph.initializer[:]
    graph.graph.initializer.extend(keep)
    onnx.save(graph, path)
    if os.path.exists(path + ".data"):
        os.remove(path + ".data")


segment = math.ceil(model.segmentSizeInSecond * model.fs)
first_audio, fs = sf.read(sys.argv[2], dtype="float32", always_2d=True)
x = torch.from_numpy(first_audio).transpose(-1, -2)[:, :segment]
frames = makeFrame(x, model.hopSize, model.windowSize).unsqueeze(0)
scores = Scores(model).eval()
reference = model.processFramesBatch(frames)
S, S_skip, ctx = scores(frames)
onnx_path = os.path.join(out_dir, "transkun.onnx")
export(scores, (frames,), onnx_path, ["frames"], ["S", "S_skip", "ctx"])
dim = torch.export.Dim("n")
export(Attributes(model).eval(), (torch.randn(7, ctx.shape[-1]), torch.randn(7, ctx.shape[-1])),
       os.path.join(out_dir, "attributes.onnx"), ["ctx_a", "ctx_b"], ["velocity", "of_value", "of_presence"],
       {"ctx_a": {0: dim}, "ctx_b": {0: dim}})

session = ort.InferenceSession(onnx_path, providers=["CPUExecutionProvider"])
t = perf_counter()
S2, _, ctx2 = session.run(None, {"frames": frames.numpy()})
seconds_onnx_segment = perf_counter() - t
S_torch = reference[0].score.numpy()
check = {
    "S_shape": list(S2.shape), "ctx_shape": list(ctx2.shape),
    "wrapper_vs_transkun_max_abs_S": float(np.abs(S.numpy() - S_torch).max()),
    "onnx_vs_transkun_max_rel_S": float(np.abs(S2 - S_torch).max() / np.abs(S_torch).max()),
    "onnx_vs_transkun_max_abs_ctx": float(np.abs(ctx2 - reference[1].numpy()).max()),
    "seconds_onnx_one_segment": round(seconds_onnx_segment, 2),
}
print(json.dumps(check))

with open(os.path.join(data_dir, "settings.json"), "w") as f:
    json.dump({
        "fs": model.fs, "hopSize": model.hopSize, "windowSize": model.windowSize,
        "segmentSizeInSecond": model.segmentSizeInSecond, "segmentHopSizeInSecond": model.segmentHopSizeInSecond,
        "targetMIDIPitch": model.targetMIDIPitch,
    }, f)

tests = []
for audio_path in sys.argv[2:]:
    name = os.path.splitext(os.path.basename(audio_path))[0]
    audio, fs = sf.read(audio_path, dtype="float32", always_2d=True)
    assert fs == model.fs, f"{fs} Hz; Transkun wants {model.fs}"
    # Transkun as it is, with its time (as its transcribe.py, without writing the MIDI)
    t = perf_counter()
    notes = model.transcribe(torch.from_numpy(audio), discardSecondHalf=False)
    seconds = perf_counter() - t
    shutil.copy(audio_path, os.path.join(data_dir, name + ".wav"))
    with open(os.path.join(data_dir, name + ".json"), "w") as f:
        json.dump({"seconds_python": round(seconds, 2), "audio_seconds": round(len(audio) / fs, 2),
                   "notes": [[n.start, n.end, n.pitch, n.velocity] for n in notes]}, f)
    tests.append({"id": f"transkun-{name}", "kind": "transkun", "doc": name,
                  "label": f"Transkun: {name} ({round(len(audio) / fs)} s de áudio)"})
    print(json.dumps({"name": name, "seconds_python": round(seconds, 2), "audio_seconds": round(len(audio) / fs, 2),
                      "notes": len(notes)}))
with open(os.path.join(out_dir, "tests.json"), "w") as f:
    json.dump(tests, f, ensure_ascii=False)
