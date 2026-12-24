# Item L23a: the score homr would write with what the browser read. Where a staff came out different in the browser
# (web-results.json, browser_symbols), homr's decoder is driven by the browser's tokens instead of its own choice (the
# attention it gives, which places the symbols, comes from the same steps); every other staff and the rest of the
# pipeline run as they are. Then evalxml.py against the app's MusicXML.
#   python homr_replay.py <file.pdf> <web-results.json> <test id> <ep> <reference.musicxml> <out dir>
import json
import os
import shutil
import subprocess
import sys

import numpy as np

import homr.main as hm
from homr.transformer import decoder_inference
from homr.transformer.vocabulary import EncodedSymbol

source, results_path, test_id, ep, reference, out_dir = sys.argv[1:7]
results = [r for r in json.load(open(results_path)) if r.get("test") == test_id and r.get("ep") == ep and "browser_symbols" in r]
if not results:
    sys.exit(f"no run of {test_id} on {ep} with browser_symbols in {results_path}")
forced = {int(k): v for k, v in results[-1]["browser_symbols"].items()}
counter = {"staff": 0}
orig_generate = decoder_inference.ScoreDecoder.generate


def generate(self, start_tokens, nonote_tokens, **kwargs):
    k = counter["staff"]
    counter["staff"] += 1
    if k not in forced:
        return orig_generate(self, start_tokens, nonote_tokens, **kwargs)
    ids = {name: {v: int(i) for i, v in getattr(self, f"inv_{name}_vocab").items()}
           for name in ("rhythm", "pitch", "lift", "articulation", "slur", "position")}
    cache, kv_in, kv_out = self.init_cache()
    context = kwargs["context"]
    reduced = context[:, :1]
    last = {"rhythm": 1, "pitch": 0, "lift": 0, "articulation": 0, "slur": 0}
    symbols = []
    for step, symbol in enumerate(forced[k]):
        rhythm, pitch, lift, articulation, slur, position = symbol
        binding = self.io_binding
        for name, value in (("rhythms", last["rhythm"]), ("pitchs", last["pitch"]), ("lifts", last["lift"]),
                            ("articulations", last["articulation"]), ("slurs", last["slur"])):
            binding.bind_cpu_input(name, np.array([[value]], dtype=np.int64))
        binding.bind_cpu_input("context", context if step == 0 else reduced)
        binding.bind_cpu_input("cache_len", np.array([step], dtype=np.int64))
        for name, value in zip(kv_in, cache, strict=True):
            binding.bind_ortvalue_input(name, value)
        for name in self.output_names + kv_out:
            binding.bind_output(name, self.device, self.device_id)
        self.net.run_with_iobinding(iobinding=binding)
        outputs = binding.get_outputs()
        cache = outputs[7:]
        symbols.append(EncodedSymbol(rhythm=rhythm, pitch=pitch, lift=lift, articulation=articulation, slur=slur,
                                     position=position, coordinates=outputs[6].numpy()))
        last = {"rhythm": ids["rhythm"][rhythm], "pitch": ids["pitch"][pitch], "lift": ids["lift"][lift],
                "articulation": ids["articulation"][articulation], "slur": ids["slur"][slur]}
    return symbols


decoder_inference.ScoreDecoder.generate = generate
os.makedirs(out_dir, exist_ok=True)
target = os.path.join(out_dir, os.path.basename(source))
shutil.copy(source, target)
sys.argv = ["homr", "--no-title", target]
hm.main()
xml = os.path.splitext(target)[0] + ".musicxml"
here = os.path.dirname(os.path.abspath(__file__))
note = subprocess.run([sys.executable, os.path.join(here, "evalxml.py"), reference, xml], capture_output=True, text=True,
                      check=True).stdout.strip()
print(json.dumps({"test": test_id, "ep": ep, "staffs_forced": sorted(forced), "evalxml": json.loads(note)}))
