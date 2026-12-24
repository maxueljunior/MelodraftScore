# Item L23a: runs homr (Python, onnxruntime) on PDFs or images and records, for the browser test (web/), what its models
# get and give: the page each segnet sees and the labels it gives back, each staff image the transformer reads and the
# symbols it writes, and the inputs and outputs of the small models (staff relations, staff pieces, numbers). Also the
# time of each model and of the rest of the pipeline.
#   python homr_record.py <out dir> <file.pdf|png> ...
# Each input gets <out dir>/<name>/ with <name>.musicxml (homr's result), manifest.json and the arrays as .bin files.
import json
import os
import shutil
import sys
from collections import defaultdict
from time import perf_counter

import numpy as np
import onnxruntime as ort

import homr.main as hm
from homr.segmentation import inference_segnet
from homr.transformer import staff2score

out_root = os.path.abspath(sys.argv[1])
times: dict = defaultdict(float)
calls: dict = defaultdict(int)
current: dict = {}


def save(name: str, array: np.ndarray) -> dict:
    array = np.ascontiguousarray(array)
    path = os.path.join(current["dir"], name + ".bin")
    array.tofile(path)
    return {"file": name + ".bin", "dtype": str(array.dtype), "shape": list(array.shape)}


def model_name(session: ort.InferenceSession) -> str:
    return os.path.basename(getattr(session, "_model_path", "?")).split("-")[0].split(".")[0]


orig_run = ort.InferenceSession.run
orig_iob = ort.InferenceSession.run_with_iobinding


def run(self, output_names, feed, *args, **kwargs):
    t = perf_counter()
    result = orig_run(self, output_names, feed, *args, **kwargs)
    name = model_name(self)
    times[name] += perf_counter() - t
    calls[name] += 1
    k = len(current["small"])
    current["small"].append({
        "model": name,
        "inputs": {key: save(f"small{k}_in_{key}", value) for key, value in feed.items()},
        "outputs": [save(f"small{k}_out{i}", np.asarray(value)) for i, value in enumerate(result)],
    })
    return result


def run_with_iobinding(self, *args, **kwargs):
    t = perf_counter()
    result = orig_iob(self, *args, **kwargs)
    name = model_name(self)
    times[name] += perf_counter() - t
    calls[name] += 1
    return result


ort.InferenceSession.run = run
ort.InferenceSession.run_with_iobinding = run_with_iobinding

orig_inference = inference_segnet.inference


def inference(image_org, *args, **kwargs):
    result = orig_inference(image_org, *args, **kwargs)
    staff, symbols, stems_rests, notehead, clefs_keys = result
    labels = stems_rests * 1 + notehead * 2 + clefs_keys * 3 + staff * 4 + symbols * 5
    k = len(current["segnet"])
    current["segnet"].append({
        "image": save(f"segnet{k}_image", image_org.astype(np.uint8)),
        "labels": save(f"segnet{k}_labels", labels.astype(np.uint8)),
        "step": kwargs.get("step_size", args[2] if len(args) > 2 else -1),
        "win": kwargs.get("win_size", args[3] if len(args) > 3 else 320),
    })
    return result


inference_segnet.inference = inference

orig_predict = staff2score.Staff2Score.predict


def predict(self, image):
    out = orig_predict(self, image)
    k = len(current["staffs"])
    current["staffs"].append({
        "image": save(f"staff{k}_image", np.asarray(image)),
        "symbols": [[s.rhythm, s.pitch, s.lift, s.articulation, s.slur, s.position] for s in out],
    })
    return out


staff2score.Staff2Score.predict = predict

os.makedirs(out_root, exist_ok=True)
config = staff2score.Config()
with open(os.path.join(out_root, "decoder.json"), "w") as f:
    json.dump({
        "heads": config.decoder_heads,
        "dim": config.decoder_dim,
        "depth": config.decoder_depth,
        "max_seq_len": config.max_seq_len,
        "eos_token": config.eos_token,
        "vocab": {name: {str(v): k for k, v in getattr(config, name + "_vocab").items()}
                  for name in ("rhythm", "pitch", "lift", "articulation", "slur", "position")},
    }, f)

for source in sys.argv[2:]:
    name = os.path.splitext(os.path.basename(source))[0]
    folder = os.path.join(out_root, name)
    shutil.rmtree(folder, ignore_errors=True)
    os.makedirs(folder)
    shutil.copy(source, folder)
    current.clear()
    current.update(dir=folder, segnet=[], staffs=[], small=[])
    times.clear()
    calls.clear()
    sys.argv = ["homr", "--no-title", os.path.join(folder, os.path.basename(source))]
    t = perf_counter()
    hm.main()
    total = perf_counter() - t
    models = sum(times.values())
    manifest = {
        "name": name,
        "seconds_total": round(total, 2),
        "seconds_models": {k: round(v, 2) for k, v in times.items()},
        "calls": dict(calls),
        "seconds_rest": round(total - models, 2),
        "segnet": current["segnet"],
        "staffs": current["staffs"],
        "small": current["small"],
    }
    with open(os.path.join(folder, "manifest.json"), "w") as f:
        json.dump(manifest, f)
    print(json.dumps({k: manifest[k] for k in ("name", "seconds_total", "seconds_models", "calls", "seconds_rest")}))
