# Item L23a3: the part of onnxruntime's Python API that homr 1.0.0 uses, for homr in Pyodide (docs/LEVE-REGISTRO.md,
# L23a3). Each model runs in onnxruntime-web, in the same worker (homr.worker.mjs, the module melodraft_ort); Python
# waits for it with run_sync (JavaScript Promise Integration), so homr's own code runs as it is. The worker puts this
# file in Pyodide as the module onnxruntime. The tensors of the decoder's key-value cache stay in JavaScript between
# the steps (OrtValue), as on the processor outside the browser.
import os
from typing import Any

import numpy as np
from pyodide.ffi import run_sync, to_js

import melodraft_ort as _js


def get_available_providers() -> list[str]:
    return ['CPUExecutionProvider']


def get_device() -> str:
    return 'CPU'


def set_default_logger_severity(level: int) -> None:
    pass


def preload_dlls(*args: Any, **kwargs: Any) -> None:
    pass


class GraphOptimizationLevel:
    ORT_DISABLE_ALL = 0
    ORT_ENABLE_BASIC = 1
    ORT_ENABLE_EXTENDED = 2
    ORT_ENABLE_ALL = 99


class SessionOptions:
    pass


class _ModelMeta:
    """What the model's file says of itself, which onnxruntime-web does not give: the letters that RapidOCR's reader
    knows, kept by homr_int8.py next to the code as <model>.character.txt (item L23m2)."""

    def __init__(self, model: str) -> None:
        self.custom_metadata_map: dict[str, str] = {}
        letters = os.path.join(os.path.dirname(__file__), f'{model}.character.txt')
        if os.path.exists(letters):
            with open(letters, encoding='utf-8', newline='') as f:
                self.custom_metadata_map['character'] = f.read()


class _NodeArg:
    def __init__(self, name: str) -> None:
        self.name = name


class OrtValue:
    """A tensor: a numpy array going in, or a tensor of onnxruntime-web coming out (copied to numpy only if asked)."""

    def __init__(self, array: Any = None, tensor: Any = None) -> None:
        self._array = array
        self._tensor = tensor

    @staticmethod
    def ortvalue_from_numpy(array: Any, device: str = 'cpu', device_id: int = 0) -> 'OrtValue':
        return OrtValue(array=array)

    def numpy(self) -> Any:
        if self._array is None:
            dtype, shape, data = _js.read(self._tensor)
            self._array = np.frombuffer(data.to_bytes(), dtype=np.dtype(dtype)).reshape(tuple(shape.to_py()))
        return self._array


def _feed(feeds: Any, name: str, value: Any) -> None:
    if isinstance(value, OrtValue) and value._tensor is not None:
        _js.put_tensor(feeds, name, value._tensor)
        return
    array = value.numpy() if isinstance(value, OrtValue) else value
    array = np.ascontiguousarray(array)
    _js.put(feeds, name, str(array.dtype), to_js(list(array.shape)), to_js(memoryview(array.tobytes())))


class IOBinding:
    def __init__(self, session: 'InferenceSession') -> None:
        self._session = session
        self._inputs: dict[str, Any] = {}
        self._outputs: list[str] = []
        self._results: list[OrtValue] = []

    def bind_cpu_input(self, name: str, array: Any) -> None:
        self._inputs[name] = array

    def bind_ortvalue_input(self, name: str, value: OrtValue) -> None:
        self._inputs[name] = value

    def bind_output(self, name: str, *args: Any, **kwargs: Any) -> None:
        if name not in self._outputs:
            self._outputs.append(name)

    def get_outputs(self) -> list[OrtValue]:
        return self._results

    def clear_binding_inputs(self) -> None:
        self._inputs = {}

    def clear_binding_outputs(self) -> None:
        self._outputs = []


class InferenceSession:
    def __init__(self, path: str, sess_options: Any = None, providers: Any = None, **kwargs: Any) -> None:
        self._file = str(path).replace('\\', '/').split('/')[-1]
        self._id, inputs, outputs = run_sync(_js.create(self._file)).to_py()
        self._inputs = [_NodeArg(n) for n in inputs]
        self._outputs = [_NodeArg(n) for n in outputs]

    def get_modelmeta(self) -> _ModelMeta:
        return _ModelMeta(self._file)

    def release(self) -> None:
        """Not in Python's onnxruntime, which lets a model go by itself: gives its memory back (item L23m2)."""
        run_sync(_js.release(self._id))

    def get_providers(self) -> list[str]:
        return ['CPUExecutionProvider']

    def get_inputs(self) -> list[_NodeArg]:
        return self._inputs

    def get_outputs(self) -> list[_NodeArg]:
        return self._outputs

    def io_binding(self) -> IOBinding:
        return IOBinding(self)

    def _run(self, names: list[str] | None, inputs: dict[str, Any]) -> list[OrtValue]:
        feeds = _js.feeds()
        for name, value in inputs.items():
            _feed(feeds, name, value)
        wanted = names if names else [o.name for o in self._outputs]
        tensors = run_sync(_js.run(self._id, feeds, to_js(wanted)))
        return [OrtValue(tensor=t) for t in tensors]

    def run(self, output_names: list[str] | None, input_feed: dict[str, Any], run_options: Any = None) -> list[Any]:
        return [v.numpy() for v in self._run(output_names, input_feed)]

    def run_with_iobinding(self, iobinding: IOBinding, run_options: Any = None) -> None:
        iobinding._results = self._run(iobinding._outputs, iobinding._inputs)
