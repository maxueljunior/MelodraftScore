# Item L41: YourMT3+ (Chang and others, 2024; "YPTF.MoE+Multi (noPS)", the one its authors' demo takes by itself) on the
# recordings of the manifest, as l41_mt3.py runs MT3: the same audio at 16 kHz, the same MIDI writer and the same step that
# gives the programs with few notes to one that stays (servico/mt3_run.py).
#   python tools/leve/conversao/l41_ymt3.py <cache folder> <manifest.json> <out folder> [--threads=N] [--batch=8] [--device=cuda] [--quick=0] [set ...]
#   YMT3_SRC (default /cache/leve/l41/src/ymt3), YMT3_WEIGHTS (/cache/leve/l41/weights/ymt3/last.ckpt)
# The code and the weights are those of huggingface.co/spaces/mimbres/YourMT3, commit 5e66c1e (the files say Apache-2.0; the
# weights' sha256 is ae38e415...). It is model_helper.py's transcribe(), without what only training needs (Lightning, W&B and
# torchmetrics have stand-ins here) and with two differences: the audio is read as the service reads it, and the programs are
# the model's own (violin, viola, cello...), not its demo's 13 families. A sung voice (programs 100 and 101) becomes 52, the
# program of every voice of the service.
import os
import sys
import types

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, 'servico'), HERE]  # (mt3_run is the service's, not L23h's)
SRC = os.environ.get('YMT3_SRC', '/cache/leve/l41/src/ymt3')
WEIGHTS = os.environ.get('YMT3_WEIGHTS', '/cache/leve/l41/weights/ymt3/last.ckpt')
VOICE = 52
ARGS = ['x@last.ckpt', '-p', '2024', '-tk', 'mc13_full_plus_256', '-dec', 'multi-t5', '-nl', '26', '-enc', 'perceiver-tf', '-sqr', '1',
        '-ff', 'moe', '-wf', '4', '-nmoe', '8', '-kmoe', '2', '-act', 'silu', '-epe', 'rope', '-rp', '1', '-ac', 'spec', '-hop', '300',
        '-atc', '1', '-pr', '32']


def stand_ins():
    """What the model's files import and only training uses."""
    import torch

    class Anything:
        def __init__(self, *args, **kwargs):
            pass

        def __call__(self, *args, **kwargs):
            return args[0] if args and callable(args[0]) else Anything()

        def __getattr__(self, name):
            if name.startswith('__'):
                raise AttributeError(name)
            return Anything()

    class Module(torch.nn.Module):
        global_rank, hparams = 1, None

        def save_hyperparameters(self, *args, **kwargs):
            pass

    def module(name, **values):
        made = types.ModuleType(name)
        made.__path__ = []
        made.__getattr__ = lambda key: (_ for _ in ()).throw(AttributeError(key)) if key.startswith('__') else type(key, (Anything,), {})
        for key, value in values.items():
            setattr(made, key, value)
        sys.modules[name] = made
        return made

    trainer = module('pytorch_lightning.trainer.trainer', Trainer=Anything)
    module('pytorch_lightning.trainer', trainer=trainer)
    lightning = module('pytorch_lightning', LightningModule=Module, trainer=sys.modules['pytorch_lightning.trainer'])
    for name in ('loggers', 'callbacks', 'utilities'):
        setattr(lightning, name, module('pytorch_lightning.' + name))
    module('wandb', Table=Anything)
    module('torchmetrics', MeanMetric=Module, SumMetric=Module)
    if 'requests' not in sys.modules:
        try:
            import requests  # noqa: F401
        except ImportError:
            module('requests')


def quick_experts(self, hidden_states):
    """MixtralSparseMoeBlock.forward with the same sums, its rows taken by tensors and not by Python lists."""
    import torch

    shape = hidden_states.shape
    x = hidden_states.reshape(-1, shape[-1])
    logits = self.gate(x)
    weights, chosen = torch.topk(torch.softmax(logits, dim=1), self.top_k, dim=-1)
    weights = weights / weights.sum(dim=-1, keepdim=True)
    out = torch.zeros_like(x)
    for i, expert in enumerate(self.experts):
        rows, place = torch.where(chosen == i)
        if len(rows):
            out.index_add_(0, rows, expert(x[rows]) * weights[rows, place, None])
    return out.reshape(shape), logits


def quick_attention(self, hidden_states, attention_mask=None, head_mask=None, inputs=None, inputs_mask=None, output_attentions=False):
    """PerceiverAlibiSelfAttention.forward, as this model uses it (no masks, positions by rotation of the queries only), with
    PyTorch's own attention."""
    from torch.nn.functional import scaled_dot_product_attention

    x = self.layernorm1(hidden_states)
    from_ = x if inputs is None else self.layernorm2(inputs)
    q = self.transpose_for_scores(self.query(x), self.qk_channels_per_head)
    k = self.transpose_for_scores(self.key(from_), self.qk_channels_per_head)
    v = self.transpose_for_scores(self.value(from_), self.v_channels_per_head)
    q = self.rotary_emb.apply_rotary_custom(q)
    return (scaled_dot_product_attention(q, k, v).transpose(1, 2).flatten(2),)


class QuickFront:
    """The model's convolutions (conv_block.py's PreEncoderBlockRes3B), each joined with its normalization, the channels last
    in memory, and one part of the song at a time."""

    def __init__(self, front):
        import torch
        from torch.nn.utils.fusion import fuse_conv_bn_eval

        self.blocks = [[fuse_conv_bn_eval(b.conv1, b.bn1), fuse_conv_bn_eval(b.conv2, b.bn2), b.shortcut if b.is_shortcut else None]
                       for b in front[0].blocks]
        for block in self.blocks:
            for conv in block:
                if conv is not None:
                    conv.to(memory_format=torch.channels_last)

    def __call__(self, x):
        import torch
        from torch.nn.functional import avg_pool2d, relu_

        x = x[:, None].to(memory_format=torch.channels_last)
        for first, second, shortcut in self.blocks:
            y = second(relu_(first(x)))
            y += x if shortcut is None else shortcut(x)
            x = avg_pool2d(relu_(y), (1, 2))
        return x.permute(0, 2, 3, 1)


class QuickDecoder:
    """The model's own decoder (T5's, with the sinusoidal positions), one token at a time, greedy, as
    model/t5mod_helper.py's task_cond_dec_generate; but a part of the song on which a family of instruments has ended (most of
    the 13 have nothing to say) leaves the batch, instead of being decoded until the longest one ends."""

    def __init__(self, model):
        self.model = model
        self.stack = model.decoder.decoder
        self.longest = model.max_total_token_length

    def heads(self, x):  # (T5's attention is not divided by the root of its size: scale=1)
        return x.view(x.shape[0], x.shape[1], -1, 64).transpose(1, 2)

    def __call__(self, encoded):
        import torch
        from torch.nn.functional import scaled_dot_product_attention as attend

        stack, model = self.stack, self.model
        b, k, t, d = encoded.shape
        encoded = encoded.reshape(b * k, t, d)
        cross = [[self.heads(f(encoded)) for f in (block.layer[1].EncDecAttention.k, block.layer[1].EncDecAttention.v)] for block in stack.block]
        past = [[None, None] for _ in stack.block]
        tokens = torch.zeros((b * k, self.longest), dtype=torch.long, device=encoded.device)  # (0: the padding, and the start)
        rows = torch.arange(b * k, device=encoded.device)
        last = tokens[:, :1]
        for step in range(self.longest):
            x = model.embed_tokens(last)
            x = x + stack.additive_pe(1, step)
            for i, block in enumerate(stack.block):
                own, other, dense = block.layer
                att = own.SelfAttention
                y = own.layer_norm(x)
                for j, f in enumerate((att.k, att.v)):
                    new = self.heads(f(y))
                    if past[i][j] is None or step == past[i][j].shape[2]:
                        room = new.new_empty(new.shape[0], new.shape[1], max(16, step), new.shape[3])
                        past[i][j] = room if past[i][j] is None else torch.cat([past[i][j], room], dim=2)
                    past[i][j][:, :, step:step + 1] = new
                y = attend(self.heads(att.q(y)), past[i][0][:, :, :step + 1], past[i][1][:, :, :step + 1], scale=1.0)
                x = x + att.o(y.transpose(1, 2).flatten(2))
                att = other.EncDecAttention
                y = attend(self.heads(att.q(other.layer_norm(x))), *cross[i], scale=1.0)
                x = x + att.o(y.transpose(1, 2).flatten(2))
                x = dense(x)
            last = model.lm_head(stack.final_layer_norm(x)).argmax(-1)
            tokens[rows, step] = last[:, 0]
            going = last[:, 0] != 1  # (1: the end)
            left = int(going.sum())
            if not left:
                break
            if left < len(rows):
                rows, last = rows[going], last[going]
                cross = [[c[going] for c in pair] for pair in cross]
                past = [[p[going] for p in pair] for pair in past]
        return tokens[:, :step + 1].reshape(b, k, step + 1)


class Program:
    def __init__(self, threads=2, device='cpu', batch=8, quick=True):
        import torch

        torch.set_num_threads(threads)
        stand_ins()
        sys.path[:0] = [os.path.join(SRC, 'amt', 'src'), SRC]
        import model.init_train as init_train
        import model_helper

        # (the folder of the weights, which initialize_trainer looks for by its own name)
        init_train.initialize_trainer = lambda args, stage: (None, None, {'lightning_dir': '/tmp', 'last_ckpt_path': WEIGHTS},
                                                             __import__('copy').deepcopy(init_train.default_shared_cfg))
        model_helper.initialize_trainer = init_train.initialize_trainer
        self.torch, self.helper, self.device, self.batch = torch, model_helper, device, batch
        load = torch.load
        torch.load = lambda path, **kwargs: load(path, **{**kwargs, 'mmap': True})  # (only the weights are read, not what training kept)
        self.model = model_helper.load_model_checkpoint(args=ARGS, device='cpu').to(device)
        torch.load = load
        self.decode = None
        if quick:
            from model.ff_layer import MixtralSparseMoeBlock
            from model.perceiver_mod import PerceiverAlibiSelfAttention

            MixtralSparseMoeBlock.forward = quick_experts
            PerceiverAlibiSelfAttention.forward = quick_attention
            self.front = QuickFront(self.model.pre_encoder)
            self.decode = QuickDecoder(self.model)

    def tokens(self, x):
        """The model's inference(), or the same done the quick way."""
        model = self.model
        if self.decode is None:
            return model.inference(x, None)
        x = model.spectrogram(x)
        encoded = [model.pre_decoder(model.encoder(inputs_embeds=self.front(part[None]))['last_hidden_state']) for part in x]
        return self.decode(self.torch.cat(encoded))

    def notes(self, audio):
        """audio: mono, 16 kHz. The rest is model_helper.transcribe()."""
        import audio_in

        torch, helper, model = self.torch, self.helper, self.model
        size = model.audio_cfg['input_frames']
        parts = helper.slice_padded_array(audio[None, :], size, size)
        parts = torch.from_numpy(parts.astype('float32')).to(self.device).unsqueeze(1)
        tokens = []
        with torch.inference_mode():
            for i in range(0, len(parts), self.batch):
                audio_in.say(step='listen', done=i, total=len(parts))
                tokens.append(self.tokens(parts[i:i + self.batch]).cpu().numpy())
        starts = [size * i / model.audio_cfg['sample_rate'] for i in range(len(parts))]
        by_channel = []
        for ch in range(model.task_manager.num_decoding_channels):
            events, _, _ = model.task_manager.detokenize_list_batches([t[:, ch, :] for t in tokens], starts, return_events=True)
            by_channel.append(helper.merge_zipped_note_events_and_ties_to_notes(events)[0])
        return helper.mix_notes(by_channel)


def sequence(notes):
    """The notes (is_drum, program, onset, offset, pitch) as the NoteSequence which mt3_run.write_midi takes."""
    from note_seq.protobuf import music_pb2

    ns = music_pb2.NoteSequence(ticks_per_quarter=220)
    ns.tempos.add(qpm=120)
    tracks = {}  # (note_seq writes one program for each instrument number, and 9 is the drums')
    for n in notes:
        end = max(n.offset, n.onset + 0.01)
        program = 0 if n.is_drum else VOICE if n.program in (100, 101) else int(n.program)
        track = 9 if n.is_drum else tracks.setdefault(program, len(tracks) + (len(tracks) > 8))
        ns.notes.add(program=program, is_drum=bool(n.is_drum), pitch=int(n.pitch), start_time=float(n.onset), end_time=float(end),
                     velocity=100, instrument=track)
        ns.total_time = max(ns.total_time, float(end))
    return ns


def main(make):
    import l41_mt3
    import mt3_run

    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    opts = dict(a[2:].split('=', 1) for a in sys.argv[1:] if a.startswith('--'))
    program = make(int(opts.get('threads', 2)), opts.get('device', 'cpu'), int(opts.get('batch', 8)), opts.get('quick') != '0')

    def transcribe(path):
        notes = program.notes(mt3_run.load_audio(path))
        return sequence(notes) if notes else None

    l41_mt3.run(args[0], args[1], args[2], args[3:], transcribe)


if __name__ == '__main__':
    main(Program)
