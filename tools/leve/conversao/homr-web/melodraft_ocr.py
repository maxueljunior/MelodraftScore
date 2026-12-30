# Items L23m2 and L35b: the title, the composer and the texts of the staffs in the browser. homr reads them with RapidOCR 3.10.1 (title_detection.py, with
# the rules of homr_patch.py, the same as on the service); here RapidOCR's own Python code runs in Pyodide, with its
# default models in 8 bits (homr_int8.py) in onnxruntime-web (onnxruntime.py). What it imports and Pyodide does not have,
# or is large for the little it is used for, is stood in for below: omegaconf (its settings, read from its config.yaml),
# shapely (the area and the length of a box), colorlog and tqdm. pyclipper is Pyodide's.
import json
import logging
import re
import sys
import types
from collections.abc import Callable
from concurrent.futures import Future

import numpy as np

MODELS = {
    'Det': 'PP-OCRv6_det_small.onnx',
    'Rec': 'PP-OCRv6_rec_small.onnx',
    'Cls': 'ch_ppocr_mobile_v2.0_cls_mobile.onnx',
}


class DictConfig(dict):
    def __getattr__(self, name: str) -> object:
        try:
            return self[name]
        except KeyError:
            raise AttributeError(name) from None

    def __setattr__(self, name: str, value: object) -> None:
        self[name] = value


def _value(text: str) -> object:
    try:
        return json.loads(text)
    except ValueError:
        return text


def read_settings(text: str) -> DictConfig:
    """The YAML of RapidOCR's config.yaml: sections by indent, and one value a line."""
    root = DictConfig()
    open_sections = [(-1, root)]
    for line in text.splitlines():
        line = re.sub(r'(^|\s)#.*$', '', line).rstrip()
        if not line.strip():
            continue
        indent = len(line) - len(line.lstrip())
        key, _, value = line.strip().partition(':')
        while open_sections[-1][0] >= indent:
            open_sections.pop()
        if value.strip():
            open_sections[-1][1][key] = _value(value.strip())
        else:
            section = DictConfig()
            open_sections[-1][1][key] = section
            open_sections.append((indent, section))
    return root


class OmegaConf:
    @staticmethod
    def load(path: object) -> DictConfig:
        # (the others are lists of addresses to download models and fonts from: nothing is downloaded here)
        if not str(path).endswith('config.yaml'):
            return DictConfig()
        with open(str(path), encoding='utf-8') as f:
            return read_settings(f.read())

    @staticmethod
    def to_container(config: DictConfig) -> dict:
        return dict(config)

    @staticmethod
    def update(config: DictConfig, key: str, value: object) -> None:
        *sections, name = key.split('.')
        for section in sections:
            config = config[section]
        config[name] = value


class Polygon:
    def __init__(self, points: np.ndarray) -> None:
        p = np.asarray(points, dtype=float)
        after = np.roll(p, -1, axis=0)
        self.area = abs(float((p[:, 0] * after[:, 1] - after[:, 0] * p[:, 1]).sum())) / 2
        self.length = float(np.hypot(*(after - p).T).sum())


def _stand_in(name: str, **names: object) -> None:
    module = types.ModuleType(name)
    module.__dict__.update(names)
    sys.modules[name] = module


def stand_ins() -> None:
    """Before homr is imported: its title_detection.py imports RapidOCR."""
    _stand_in('omegaconf', DictConfig=DictConfig, OmegaConf=OmegaConf)
    _stand_in('shapely')
    _stand_in('shapely.geometry', Polygon=Polygon)
    _stand_in('colorlog', ColoredFormatter=lambda *args, **kwargs: logging.Formatter())
    _stand_in('tqdm', tqdm=None)
    # (only named in the types of a download, which never runs here)
    sys.modules['requests'].__dict__.setdefault('Response', object)


def _reader(models: str) -> object:
    from homr.title_detection import OCR_PARAMS
    from rapidocr import RapidOCR

    params = {'Global.log_level': 'error', **OCR_PARAMS}
    for part, file in MODELS.items():
        # RapidOCR looks for the file; the model itself is fetched by its name (onnxruntime.py)
        path = f'{models}/{file}'
        open(path, 'ab').close()
        params[f'{part}.model_path'] = path
    return RapidOCR(params=params)


def _with_reader(models: str, what: str, read: Callable[[], object], nothing: object) -> Future:
    """What is read with RapidOCR's models, at once (Pyodide has no threads); nothing when it cannot be. The models are
    let go before the notes are read, which takes far more memory."""
    import homr.main as hm
    import homr.title_detection as td

    found = nothing
    try:
        td._reader = _reader(models)
        found = read()
    except Exception as error:  # noqa: BLE001
        hm.eprint(what, 'could not be read:', repr(error))
    finally:
        reader, td._reader = td._reader, None
        for part in ('text_det', 'text_cls', 'text_rec'):
            model = getattr(reader, part, None)
            if model is not None:
                model.session.session.release()
    future: Future = Future()
    future.set_result(found)
    return future


def read_titles(models: str) -> None:
    """homr's detect_title from here on: only on the first page with music, whose title, and names of the parts (item
    L23x), are those the score of all the pages gets. And the texts of the staffs (item L35b), on every page."""
    import cv2
    import homr.main as hm
    import homr.printed_texts as pt
    import homr.title_detection as td

    read = False

    def detect_title(debug: object, top_staff: object, systems: object) -> Future:
        nonlocal read
        if read:
            future: Future = Future()
            future.set_result('')
            return future
        read = True
        return _with_reader(models, 'The title', lambda: td._detect_title_and_names(debug, top_staff, systems), '')

    def read_in_background(image: np.ndarray, staffs: list, names: bool = False, top: bool = False) -> Future:
        color = cv2.cvtColor(image, cv2.COLOR_GRAY2BGR) if image.ndim == 2 else image
        return _with_reader(models, 'The texts of the staffs', lambda: pt.read_page(color, td._reader, staffs, names, top), [])

    read_tempo = td.read_tempo

    def read_tempo_later(image: np.ndarray, staff: object) -> dict | None:
        """The tempo of another movement, with its number (item L50): looked for after the notes, the models let go."""
        if td._reader is not None:
            return read_tempo(image, staff)
        return _with_reader(models, 'The tempo', lambda: read_tempo(image, staff), None).result()

    td.read_tempo = read_tempo_later
    hm.detect_title = detect_title
    hm.read_in_background = read_in_background
