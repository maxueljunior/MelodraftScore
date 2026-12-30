# Item L23a3: homr 1.0.0 (with homr_patch.py, as on the conversion service) in Pyodide, on images already in Pyodide's
# file system. What the service runs is `homr <images>` (run-engine.sh); this does the same as main() then, without its
# arguments: the title and the composer read by melodraft_ocr.py (item L23m2), no download of the models (onnxruntime.py
# fetches them), and a PDF as the pages PDFium drew in the browser (convert_pdf, item L23a4). Returns the MusicXML text.
import importlib.util
import os
import sys
import types


def _stub(name: str, **names: object) -> None:
    module = types.ModuleType(name)
    module.__dict__.update(names)
    sys.modules[name] = module


# Imported by homr's main module but used only for a PDF (pypdfium2) or downloading the models (requests): neither runs
# here. The page of L23a3's measure (homr-web-prepare.mjs) comes without RapidOCR, and then homr gives no title.
TITLES = importlib.util.find_spec('rapidocr') is not None
_stub('pypdfium2')
_stub('requests')
if TITLES:
    import melodraft_ocr

    melodraft_ocr.stand_ins()
else:
    _stub('rapidocr', RapidOCR=None)
    _stub('rapidocr.utils')
    _stub('rapidocr.utils.output', RapidOCROutput=None)


def convert(paths: list[str], times: str = '', score: str = '') -> str:
    # (item L43c: a conversion that goes on from another, of the same PDF, starts in its meter and has no title)
    os.environ['HOMR_TIMES'] = times
    os.environ['HOMR_SCORE'] = score  # (item L59: the parts of the instruments after the score of a PDF are left out)
    import homr.main as hm
    from homr import number_recognition
    from homr.autocrop import on_white
    from homr.music_xml_generator import XmlGeneratorArguments

    # (item L23o6: homr reads the numbers of the time signatures and of the rests of many measures only when their model
    # is a file on the disk; here an empty one, and onnxruntime.py fetches the model by its name)
    os.makedirs(os.path.dirname(number_recognition.model_path), exist_ok=True)
    open(number_recognition.model_path, 'ab').close()
    if TITLES:
        melodraft_ocr.read_titles('/work')
    for path in paths:  # (item L38b: a see-through PNG over white, as on the service)
        on_white(path)
    config = hm.ProcessingConfig(
        enable_debug=False,
        enable_cache=False,
        write_staff_positions=False,
        read_staff_positions=False,
        selected_staff=-1,
        transformer_use_gpu=False,
        segnet_use_gpu=False,
        coreml_encoder=False,
        title_detection=TITLES and not times,
    )
    hm.run_homr(list(paths), config, XmlGeneratorArguments(False, None, None))
    out = os.path.splitext(paths[0])[0] + '.musicxml'
    with open(out, encoding='utf-8') as f:
        return f.read()


def convert_pdf(pdf_path: str, pages: list[tuple[str, int, int]], times: str = '', score: str = '') -> str:
    """A PDF whose pages PDFium drew in the browser (item L23a4, homr.worker.ts): each one a file of raw BGR pixels,
    packed, as pypdfium2's page.render(scale=300 / 72) gives them. Then what homr's render_pdf_to_image (pdf_utils.py)
    does with each bitmap: autocrop, a PNG next to the PDF (<name>.png, <name>_1.png...), and homr on those."""
    import cv2
    import numpy as np
    from homr.autocrop import autocrop_with_offset
    from homr.pdf_utils import PAGE_CROPS

    prefix = os.path.splitext(pdf_path)[0]
    paths = []
    for i, (raw, width, height) in enumerate(pages):
        with open(raw, 'rb') as f:
            bgr = np.frombuffer(f.read(), dtype=np.uint8).reshape(height, width, 3).copy()
        os.remove(raw)
        out = f'{prefix}.png' if i == 0 else f'{prefix}_{i}.png'
        # (item L23n: where the page was cropped, as homr_patch.py keeps it in render_pdf_to_image)
        crop, (x, y) = autocrop_with_offset(bgr)
        PAGE_CROPS[out] = (x, y, width, height)
        cv2.imwrite(out, crop)
        paths.append(out)
    return convert(paths, times, score)
