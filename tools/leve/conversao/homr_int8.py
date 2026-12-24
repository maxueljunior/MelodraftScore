# Item L23a3: homr's models smaller to download (docs/LEVE-REGISTRO.md, L23a3). Each weight of a Conv, Gemm or MatMul
# with 1024 values or more goes from 32-bit floats to 8-bit integers, one scale per output channel (symmetric), and a
# DequantizeLinear in front gives the floats back; the computation stays in floats, as in the original model. The
# decoder is already in 8 bits (homr's own MatMulInteger): it is copied as it is. The models keep their names, so homr
# (in Python or in the browser) runs them in place of the original ones. The text reader's models (RapidOCR, item L23m2)
# are older than DequantizeLinear by channel (opset 13): there a Cast and a Mul do the same.
#   python -I homr_int8.py <folder with homr's .onnx> <out folder>     (needs onnx and numpy: .cache/conversao/pyt)
import os
import sys

import numpy as np
import onnx
from onnx import helper, numpy_helper

WEIGHT_OF = {'Conv': 1, 'Gemm': 1, 'MatMul': 1, 'ConvTranspose': 1}


def channel_axis(node: onnx.NodeProto, dims: int) -> int:
    if node.op_type == 'Gemm':
        trans_b = next((a.i for a in node.attribute if a.name == 'transB'), 0)
        return 0 if trans_b else 1
    if node.op_type == 'MatMul':
        return dims - 1
    if node.op_type == 'ConvTranspose':
        return 1
    return 0


def quantize(model: onnx.ModelProto) -> tuple[int, int]:
    graph = model.graph
    initializers = {i.name: i for i in graph.initializer}
    users: dict[str, list[onnx.NodeProto]] = {}
    for node in graph.node:
        for name in node.input:
            users.setdefault(name, []).append(node)
    by_channel = next(o.version for o in model.opset_import if o.domain in ('', 'ai.onnx')) >= 13
    done = 0
    kept = 0
    new_nodes = []
    for name, init in list(initializers.items()):
        nodes = users.get(name, [])
        if init.data_type != onnx.TensorProto.FLOAT or not nodes:
            continue
        if not all(n.op_type in WEIGHT_OF and list(n.input).index(name) == WEIGHT_OF[n.op_type] for n in nodes):
            continue
        w = numpy_helper.to_array(init)
        if w.size < 1024 or w.ndim < 2:
            kept += w.size
            continue
        axes = {channel_axis(n, w.ndim) for n in nodes}
        if len(axes) != 1:
            kept += w.size
            continue
        axis = axes.pop()
        other = tuple(i for i in range(w.ndim) if i != axis)
        scale = np.abs(w).max(axis=other) / 127.0
        scale[scale == 0] = 1.0
        shape = [1] * w.ndim
        shape[axis] = -1
        q = np.clip(np.round(w / scale.reshape(shape)), -127, 127).astype(np.int8)
        graph.initializer.remove(init)
        done += w.size
        if not by_channel:
            graph.initializer.extend([
                numpy_helper.from_array(q, f'{name}_q8'),
                numpy_helper.from_array(scale.astype(np.float32).reshape(shape), f'{name}_q8_scale'),
            ])
            new_nodes += [
                helper.make_node('Cast', [f'{name}_q8'], [f'{name}_q8_float'], to=onnx.TensorProto.FLOAT, name=f'{name}_cast'),
                helper.make_node('Mul', [f'{name}_q8_float', f'{name}_q8_scale'], [name], name=f'{name}_scale'),
            ]
            continue
        graph.initializer.extend([
            numpy_helper.from_array(q, f'{name}_q8'),
            numpy_helper.from_array(scale.astype(np.float32), f'{name}_q8_scale'),
            numpy_helper.from_array(np.zeros(scale.shape, np.int8), f'{name}_q8_zero'),
        ])
        new_nodes.append(helper.make_node(
            'DequantizeLinear', [f'{name}_q8', f'{name}_q8_scale', f'{name}_q8_zero'], [name], axis=axis,
            name=f'{name}_dequantize'))
    # in front of everything (the order of a graph is topological)
    for node in reversed(new_nodes):
        graph.node.insert(0, node)
    return done, kept


def main() -> None:
    source, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    for file in sorted(os.listdir(source)):
        if not file.endswith('.onnx') or file.endswith('_fp16.onnx'):
            continue
        model = onnx.load(os.path.join(source, file))
        if any(n.op_type == 'MatMulInteger' for n in model.graph.node):
            onnx.save(model, os.path.join(out, file))
            print(file, 'already in 8 bits: copied')
            continue
        done, kept = quantize(model)
        onnx.checker.check_model(model)
        onnx.save(model, os.path.join(out, file))
        # the letters RapidOCR's reader knows, which onnxruntime-web does not give from the model (homr-web/onnxruntime.py)
        for entry in model.metadata_props:
            if entry.key == 'character':
                with open(os.path.join(out, f'{file}.character.txt'), 'w', encoding='utf-8', newline='') as f:
                    f.write(entry.value)
        before = os.path.getsize(os.path.join(source, file))
        after = os.path.getsize(os.path.join(out, file))
        print(f'{file}: {done} weights in 8 bits, {kept} left; {before / 1e6:.1f} MB -> {after / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
