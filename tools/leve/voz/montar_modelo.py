"""Item L26b: puts the files of onnx-community/whisper-* together again so that a browser can run them in the time a person waits. The weights
stay the same; what changes is the work done for nothing:
- Whisper always hears 30 s, and after a phrase of 4 s the rest is silence, all of it the same. The encoder's time grows with the square of the
  length, so here one piece of silence stands for many: it is told which frames to take, at which place each one is, and how many it stands
  for. Hearing the phrase with no such silence costs one note in seven;
- the encoder also gives the keys and values that every layer of the decoder reads of the sound, the same for the whole phrase;
- the decoder has one part, for the first step and the others; gives the likelihoods after the pieces asked for alone; and keeps the table of
  the pieces as whole numbers (the original turned 160 MB into fractions at each step: 85% of its time);
- the hypotheses are the branches of one tree: every piece ever tried is written once, one after the other, and `mask` says which ones came
  before it. The original keeps a copy of the whole past for each hypothesis, and copies them all at each step;
- of the table, only the pieces of Portuguese and English stay (vocabulary.json, by pedacos.py): a quarter of the pieces, 28 MB less.
  python montar_modelo.py <folder with encoder_model_int8, decoder_model_int8 and decoder_with_past_model_int8> <out folder, with vocabulary.json>"""
import json
import sys
import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper

source, out = sys.argv[1:3]


def constant(graph, name, values):
    graph.initializer.append(helper.make_tensor(name, TensorProto.INT64, [len(values)], values))
    return name


def tidy(graph):
    """Leaves out what no output needs, and puts each node after what it reads."""
    makes = {o: n for n in graph.node for o in n.output}
    order, seen, todo = [], set(), [(o.name, False) for o in reversed(graph.output)]
    while todo:
        name, ready = todo.pop()
        node = makes.get(name)
        if node is None or id(node) in seen and not ready:
            continue
        if ready:
            if id(node) not in seen:
                seen.add(id(node))
                order.append(node)
        else:
            todo.append((name, True))
            todo.extend((i, False) for i in node.input if i)
    used = {i for n in order for i in n.input}
    kept = [i for i in graph.initializer if i.name in used]
    for field, values in ((graph.node, order), (graph.initializer, kept)):
        copies = [type(v).FromString(v.SerializeToString()) for v in values]
        del field[:]
        field.extend(copies)
    del graph.value_info[:]


def weigh(graph, where):
    """A piece of the sound that stands for many equal ones (silence) is attended to as if they were all there: `weights` is the logarithm
    of how many."""
    for n in list(graph.node):
        if n.op_type == 'Softmax' and where in n.name:
            graph.node.append(helper.make_node('Add', [n.input[0], 'weights'], [f'{n.name}weighed']))
            n.input[0] = f'{n.name}weighed'
    graph.input.append(output('weights', ['sound']))


def output(name, shape):
    return helper.make_tensor_value_info(name, TensorProto.FLOAT, shape)


# ---- the encoder
model = onnx.load(f'{source}/encoder_model_int8.onnx')
graph = model.graph
tables = {i.name: i for i in graph.initializer}
node, table = next((n, i) for n in graph.node if n.op_type == 'Add' for i in n.input if i in tables and list(tables[i].dims)[0] == 1500)
sound = next(i for i in node.input if i != table)
width = tables[table].dims[1]
graph.node.extend([
    helper.make_node('Gather', [sound, 'frames'], ['picked_sound'], axis=1),
    helper.make_node('Gather', [table, 'places'], ['picked_table'], axis=0),
])
node.input[:] = ['picked_table' if i == table else 'picked_sound' for i in node.input]
graph.input.extend([helper.make_tensor_value_info(name, TensorProto.INT64, ['sound']) for name in ('frames', 'places')])
weigh(graph, '/self_attn/')

# The two first layers in fractions again: the browser's runtime has no fast way for this sum in whole numbers (190 ms of 1300)
readers = {i: n for n in graph.node for i in n.input}
for node in [n for n in graph.node if n.op_type == 'ConvInteger']:
    whole, weight, _, zero = node.input
    quantized = next(n for n in graph.node if whole in n.output)
    cast = readers[node.output[0]]
    scaled = readers[cast.output[0]]
    both = next(n for n in graph.node if n.output[0] in scaled.input and n.op_type == 'Mul')
    scale = next(i for i in both.input if i in tables)
    values = (numpy_helper.to_array(tables[weight]).astype(np.float32) - numpy_helper.to_array(tables[zero]).astype(np.float32)) * numpy_helper.to_array(tables[scale])
    graph.initializer.append(numpy_helper.from_array(values.astype(np.float32), f'{weight}_plain'))
    plain = helper.make_node('Conv', [quantized.input[0], f'{weight}_plain'], [scaled.output[0]])
    plain.attribute.extend(node.attribute)
    for gone in (node, cast, scaled):
        graph.node.remove(gone)
    graph.node.append(plain)

first = onnx.load(f'{source}/decoder_model_int8.onnx').graph
hidden = graph.output[0].name
crossed = [o.name for o in first.output if '.encoder.' in o.name]
heads = next(o for o in first.output if o.name == crossed[0]).type.tensor_type.shape.dim[1].dim_value
wanted, stack = set(), list(crossed)
makes = {o: n for n in first.node for o in n.output}
# (their shape, which the original takes from the pieces written, is always that of one sound)
constant(first, 'one_sound', [1, -1, heads, width // heads])
for name in crossed:
    turned = makes[name]
    while turned.op_type != 'Reshape':
        turned = makes[turned.input[0]]
    turned.input[1] = 'one_sound'
while stack:
    name = stack.pop()
    if name in wanted or name == 'encoder_hidden_states':
        continue
    wanted.add(name)
    if name in makes:
        stack.extend(makes[name].input)
rename = lambda name: hidden if name == 'encoder_hidden_states' else name if not name or name in crossed else f'cross/{name}'
for n in first.node:
    if set(n.output) & wanted:
        copy = onnx.NodeProto.FromString(n.SerializeToString())
        copy.name = f'cross/{n.name}'
        copy.input[:], copy.output[:] = [rename(i) for i in n.input], [rename(o) for o in n.output]
        graph.node.append(copy)
for i in first.initializer:
    if i.name in wanted:
        i.name = rename(i.name)
        graph.initializer.append(i)
del graph.output[:]
graph.output.extend(output(name.replace('present.', ''), [1, heads, 'sound', width // heads]) for name in crossed)
for n in graph.node:
    n.output[:] = [o.replace('present.', '') if o in crossed else o for o in n.output]
tidy(graph)
onnx.save(model, f'{out}/encoder.onnx')

# ---- the decoder
model = onnx.load(f'{source}/decoder_with_past_model_int8.onnx')
graph = model.graph
makes = {o: n for n in graph.node for o in n.output}
new = []
# One row alone: the shapes that the original works out at each step are always these
sizes = {n.output[0]: numpy_helper.to_array(n.attribute[0].t).reshape(-1).tolist() for n in graph.node if n.op_type == 'Constant'}
for n in list(graph.node):
    if n.op_type == 'Reshape' and '_attn/' in n.name:
        shape = [sizes.get(i, [None])[0] for i in makes[n.input[1]].input]
        free = [i for i, v in enumerate(shape) if v is None]
        shape[free[0]] = heads if len(shape) == 3 and shape[2] != width else 1
        for i in free[1:]:
            shape[i] = -1
        n.input[1] = constant(graph, f'{n.name}_shape', shape)
# The place of each piece in its phrase, which the original counts from the past
numbered = next(n for n in graph.node if n.op_type == 'Slice' and 'embed_positions' in n.name)
new.append(helper.make_node('Gather', [numbered.input[0], 'places'], [numbered.output[0]], axis=0))
graph.node.remove(numbered)
graph.input.append(helper.make_tensor_value_info('places', TensorProto.INT64, ['pieces']))
# The table of the pieces, lying down: a word is a column of it, and the likelihoods are one product of whole numbers
last = makes['logits']
state = next(i for i in last.input if 'embed_tokens' not in i)
embed = next(i for i in graph.initializer if i.name.endswith('embed_tokens.weight_quantized'))
name = embed.name
kept_pieces = json.load(open(f'{out}/vocabulary.json'))['ids']
lying = numpy_helper.from_array(numpy_helper.to_array(embed)[kept_pieces].T.copy(), f'{name}_lying')
graph.initializer.append(lying)
gather = next(n for n in graph.node if n.op_type == 'Gather' and n.input[0] == name)
ids, embedded = gather.input[1], gather.output[0]
scale, zero = (name.replace('_quantized', f'_{what}') for what in ('scale', 'zero_point'))
graph.node.remove(gather)
graph.node.remove(last)
new += [
    helper.make_node('Gather', [lying.name, ids], ['column'], axis=1),
    helper.make_node('Transpose', ['column'], [embedded], perm=[1, 2, 0]),
    helper.make_node('Slice', [state, 'asked', constant(graph, 'last_to', [2**31]), constant(graph, 'last_axis', [1])], ['last_state']),
    helper.make_node('DynamicQuantizeLinear', ['last_state'], ['last_whole', 'last_scale', 'last_zero']),
    helper.make_node('MatMulInteger', ['last_whole', lying.name, 'last_zero', zero], ['likely_whole']),
    helper.make_node('Cast', ['likely_whole'], ['likely_cast'], to=TensorProto.FLOAT),
    helper.make_node('Mul', ['last_scale', scale], ['likely_scale']),
    helper.make_node('Mul', ['likely_cast', 'likely_scale'], ['logits']),
]
graph.node.extend(new)
# (how many of the last pieces the likelihoods are asked for after, below zero)
graph.input.append(helper.make_tensor_value_info('asked', TensorProto.INT64, [1]))
# Each step gives only what it adds to the keys and values, not all of them again
made = []
for o in [o.name for o in graph.output if o.name.startswith('present.')]:
    joined = makes[o]
    assert joined.op_type == 'Concat'
    plain = o.replace('present.', 'new.')
    graph.node.append(helper.make_node('Identity', [joined.input[1]], [plain]))
    made.append(output(plain, [1, heads, 'pieces', width // heads]))
del graph.output[:]
graph.output.extend([output('logits', [1, 'asked', lying.dims[1]]), *made])
# What each piece may look at (0, or minus infinity): pieces by all so far
for n in graph.node:
    if n.op_type == 'Softmax' and '/self_attn/' in n.name:
        graph.node.append(helper.make_node('Add', [n.input[0], 'mask'], [f'{n.name}masked']))
        n.input[0] = f'{n.name}masked'
graph.input.append(output('mask', ['pieces', 'all']))
weigh(graph, '/encoder_attn/')
for i in graph.input:
    if i.name == 'input_ids':
        i.type.tensor_type.shape.dim[1].dim_param = 'pieces'
    if i.name == 'input_ids' or 'past' in i.name:
        i.type.tensor_type.shape.dim[0].dim_value = 1
tidy(graph)
onnx.save(model, f'{out}/decoder.onnx')
