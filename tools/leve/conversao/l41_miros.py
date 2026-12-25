# Item L41: MIROS (University of Osnabrueck, the AMT Challenge of 2025's first) on the recordings of the manifest, as
# l41_mt3.py runs MT3 and l41_ymt3.py runs YourMT3+, whose decoding of the notes it uses (MIROS is YourMT3+'s code with another
# listener in front, MusicFM, and parts of 5.46 s).
#   python tools/leve/conversao/l41_miros.py <cache folder> <manifest.json> <out folder> [--threads=N] [--batch=4] [--device=cuda] [set ...]
#   MIROS_SRC (default /cache/leve/l41/src/miros/ai4m-miros-main), MIROS_WEIGHTS (/cache/leve/l41/weights/miros/last.ckpt),
#   MIROS_CONFORMER (/cache/leve/l41/src/miros/conf, with the config.json of facebook/wav2vec2-conformer-rope-large-960h-ft)
# The code is github.com/amt-os/ai4m-miros, commit 668a0aa, and the weights are those its main.py downloads: neither has a
# licence, so it was only measured here and cannot be in the service without its authors' permission. It is transcribe.py's
# transcribe(), with PyTorch's own attention instead of flash-attn (the same sums, which flash-attn only does on a GPU).
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, 'servico'), HERE]
import l41_ymt3  # noqa: E402

SRC = os.environ.get('MIROS_SRC', '/cache/leve/l41/src/miros/ai4m-miros-main')
WEIGHTS = os.environ.get('MIROS_WEIGHTS', '/cache/leve/l41/weights/miros/last.ckpt')
CONFORMER = os.environ.get('MIROS_CONFORMER', '/cache/leve/l41/src/miros/conf')
ARGS = ['x@last.ckpt', '-p', 'x', '-if', '87381', '-el', '1024', '-enc', 'musicfm', '-dpe', 'rope', '-sqr', '1', '-tk', 'mc13_full_plus_1024',
        '-dec', 'multi-dec', '-st', 'auto', '-wb', 'disabled', '-twe', 'False']


class Program(l41_ymt3.Program):
    def __init__(self, threads=2, device='cpu', batch=4, quick=True):
        import copy

        import torch
        import transformers.utils
        from transformers.models.wav2vec2_conformer.modeling_wav2vec2_conformer import Wav2Vec2ConformerConfig

        torch.set_num_threads(threads)
        l41_ymt3.stand_ins()
        sys.path.insert(0, SRC)
        transformers.utils.is_torch_flex_attn_available = lambda: False  # (their import for it, with PyTorch 2.5, does not work)
        import config.config as cfg
        import model.init_train as init_train
        import model.ymt3 as ymt3

        init_train.initialize_trainer = lambda args, stage: (None, None, {'lightning_dir': '/tmp', 'last_ckpt_path': WEIGHTS}, copy.deepcopy(cfg.shared_cfg))
        cfg.model_cfg['encoder']['musicfm']['is_flash'] = False
        # The listener's sizes come from a small file of Hugging Face, and its weights are in the checkpoint too (it was frozen)
        real = Wav2Vec2ConformerConfig.from_pretrained
        Wav2Vec2ConformerConfig.from_pretrained = classmethod(lambda cls, name: real(CONFORMER))
        listener = ymt3.MusicFM25Hz
        ymt3.MusicFM25Hz = lambda is_flash, stat_path, model_path: listener(is_flash=is_flash, stat_path=stat_path, model_path=None)
        import transcribe

        load = torch.load
        found = {}

        def light_load(path, **kwargs):
            state = load(path, map_location='cpu', mmap=True, weights_only=False)['state_dict']
            found.update(dict.fromkeys(state))
            return {'state_dict': state}

        torch.load = light_load
        cuda = torch.cuda.is_available
        torch.cuda.is_available = lambda: False  # (the model is filled in the memory of the computer and then moved)
        self.model = transcribe.load_model_checkpoint(ARGS)
        torch.load, torch.cuda.is_available = load, cuda
        missing = [k for k in self.model.state_dict() if k not in found]
        print('weights of the model that the checkpoint does not have:', missing[:8], len(missing), flush=True)
        self.model = self.model.to(device)
        self.torch, self.helper, self.device, self.batch, self.decode = torch, transcribe, device, batch, None

    def tokens(self, x):
        # (their half precision only on the GPU: this computer's processor has no instructions for it, and is slower with it)
        with self.torch.autocast(self.device, dtype=self.torch.bfloat16, enabled=self.device == 'cuda'):
            return self.model.inference(x, None)


if __name__ == '__main__':
    l41_ymt3.main(Program)
