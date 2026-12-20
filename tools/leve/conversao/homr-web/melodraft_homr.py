# Item L23a3: homr 1.0.0 (with homr_patch.py, as on the conversion service) in Pyodide, on images already in Pyodide's
# file system. What the service runs is `homr --no-title <images>` (run-engine.sh); this does the same as main() then,
# without its arguments: no title (no OCR), no download of the models (onnxruntime.py fetches them), no PDF (the page
# gives images). Returns the MusicXML text.
import os
import sys
import types


def _stub(name: str, **names: object) -> None:
    module = types.ModuleType(name)
    module.__dict__.update(names)
    sys.modules[name] = module


# Imported by homr's main module but used only for the title (rapidocr), a PDF (pypdfium2) or downloading the models
# (requests): none of them runs here.
_stub('rapidocr', RapidOCR=None)
_stub('rapidocr.utils')
_stub('rapidocr.utils.output', RapidOCROutput=None)
_stub('pypdfium2')
_stub('requests')


def convert(paths: list[str]) -> str:
    import homr.main as hm
    from homr.music_xml_generator import XmlGeneratorArguments

    config = hm.ProcessingConfig(
        enable_debug=False,
        enable_cache=False,
        write_staff_positions=False,
        read_staff_positions=False,
        selected_staff=-1,
        transformer_use_gpu=False,
        segnet_use_gpu=False,
        coreml_encoder=False,
        title_detection=False,
    )
    hm.run_homr(list(paths), config, XmlGeneratorArguments(False, None, None))
    out = os.path.splitext(paths[0])[0] + '.musicxml'
    with open(out, encoding='utf-8') as f:
        return f.read()
