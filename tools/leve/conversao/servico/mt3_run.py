# Item L23h2: MT3 (Google Magenta's "mt3" multi-instrument checkpoint, Apache-2.0) on one audio file, for the service's
# "another instrument or voice": the code of MR-MT3 (github.com/gudgud96/MR-MT3, MIT, commit 826ea84, in /opt/mt3/src;
# its weights file pretrained/mt3.pth is the official checkpoint converted to PyTorch, the one L23h measured), run as
# L23h ran its base, kunato/mt3-pytorch: the audio at 16 kHz in segments of 256 frames, five segments at a time, greedy
# decoding (Hugging Face's generate, with its cache), the tokens to notes with ties. Three changes:
#   - the spectrogram is mt3_logmel.py (numpy), not ddsp's in TensorFlow: the same values (L23h2), no TensorFlow;
#   - MR-MT3's own generate (a loop that decodes the whole sequence again at each token, for training experiments) and
#     its forward, which gives only the logits, are put back as its base has them, so the cache works;
#   - the programs with few notes are given to an instrument that stays (merge_programs), one staff per instrument.
#   mt3_run.py <audio> <out.mid> [--threads=N]
# Writes the MIDI (one track per instrument), and exits 2 when no note was found. The audio is decoded by ffmpeg (MP3,
# WAV or FLAC) into float WAV in its own rate and channels, and librosa.load makes it mono and 16 kHz, as L23h's run did.
import os
import subprocess
import sys
import tempfile
import types

SRC = os.environ.get('MT3_SRC', '/opt/mt3/src')
WEIGHTS = os.environ.get('MT3_WEIGHTS', os.path.join(SRC, 'pretrained', 'mt3.pth'))
HOP = 128  # samples of a frame (MT3's SpectrogramConfig.hop_width)
SEGMENT = 256  # frames of the model's input
BATCH = 5

# A program keeps its own staff when it has at least this share of the notes of the program with the most notes; the
# others go to one that stays (L23h2: on the demos, 0.2 left the fewest instruments MT3 made up and the most notes in
# the right family; docs/LEVE-REGISTRO.md, L23h2).
KEEP_SHARE = 0.2
# Families of General MIDI (program // 8) whose programs are one instrument played or heard another way (acoustic and
# electric piano, the organs, the guitars, the basses, synth leads and pads): what stays of them becomes one staff, the
# program with the most notes. Strings, brass, reeds, pipes and ensembles are different instruments and keep theirs.
ONE_INSTRUMENT = {0, 2, 3, 4, 10, 11}


def merge_programs(notes, keep_share=KEEP_SHARE):
    """notes: (program, is_drum, pitch) of each note. Returns {program: program it goes to} for the pitched programs.
    A program with fewer than keep_share of the notes of the biggest one goes to a program that stays: one of its own
    family of General MIDI if there is one, otherwise the one whose notes are nearest in pitch (median); and in the
    families of ONE_INSTRUMENT, every program goes to the one of the family with the most notes."""
    counts, pitches = {}, {}
    for program, is_drum, pitch in notes:
        if is_drum:
            continue
        counts[program] = counts.get(program, 0) + 1
        pitches.setdefault(program, []).append(pitch)
    if not counts:
        return {}
    biggest = max(counts.values())
    # (more notes first, then the lower program: always the same answer)
    rank = lambda p: (-counts[p], p)  # noqa: E731
    kept = sorted((p for p, n in counts.items() if n >= keep_share * biggest), key=rank)
    kept = [p for p in kept if p // 8 not in ONE_INSTRUMENT or p == min((q for q in kept if q // 8 == p // 8), key=rank)]
    median = {p: sorted(v)[len(v) // 2] for p, v in pitches.items()}
    target = {}
    for program in counts:
        if program in kept:
            target[program] = program
            continue
        same = [p for p in kept if p // 8 == program // 8]
        target[program] = same[0] if same else min(kept, key=lambda p: (abs(median[p] - median[program]), rank(p)))
    return target


def _stubs():
    """MR-MT3's vocabularies.py imports seqio and t5.data for its TensorFlow side; inference needs only a base class and
    t5's DEFAULT_EXTRA_IDS (100), so neither (nor TensorFlow) is installed."""
    seqio = types.ModuleType('seqio')

    class Vocabulary:
        def __init__(self, extra_ids=0):
            self._extra_ids = extra_ids

        @property
        def extra_ids(self):
            return self._extra_ids

    seqio.Vocabulary = Vocabulary
    t5 = types.ModuleType('t5')
    data = types.ModuleType('t5.data')
    data.DEFAULT_EXTRA_IDS = 100
    t5.data = data
    sys.modules.setdefault('seqio', seqio)
    sys.modules.setdefault('t5', t5)
    sys.modules.setdefault('t5.data', data)


class Transcriber:
    def __init__(self, threads=None, logmel=None):
        _stubs()
        if SRC not in sys.path:
            sys.path.insert(0, SRC)
        import json

        import numpy as np
        import torch
        from transformers import T5Config
        from transformers.modeling_outputs import Seq2SeqLMOutput
        from transformers.modeling_utils import PreTrainedModel

        from contrib import metrics_utils, note_sequences, vocabularies
        from models.t5 import T5ForConditionalGeneration

        if logmel is None:
            sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
            from mt3_logmel import logmel
        self.np, self.torch, self.logmel = np, torch, logmel
        self.metrics_utils, self.note_sequences, self.vocabularies = metrics_utils, note_sequences, vocabularies
        if threads:
            torch.set_num_threads(threads)

        class T5(T5ForConditionalGeneration):
            # MR-MT3's forward gives only the logits and its generate decodes without a cache: Hugging Face's generate
            # (the base's, with the cache) needs the outputs as Seq2SeqLMOutput, as kunato/mt3-pytorch's forward gives them.
            generate = PreTrainedModel.generate

            def forward(self, inputs=None, attention_mask=None, decoder_input_ids=None, decoder_attention_mask=None,
                        head_mask=None, decoder_head_mask=None, cross_attn_head_mask=None, encoder_outputs=None,
                        past_key_values=None, inputs_embeds=None, decoder_inputs_embeds=None, labels=None, use_cache=None,
                        output_attentions=None, output_hidden_states=None, return_dict=None):
                use_cache = use_cache if use_cache is not None else self.config.use_cache
                logits, encoded, decoded = self.get_model_outputs(
                    inputs=inputs, attention_mask=attention_mask, decoder_input_ids=decoder_input_ids,
                    decoder_attention_mask=decoder_attention_mask, head_mask=head_mask, decoder_head_mask=decoder_head_mask,
                    cross_attn_head_mask=cross_attn_head_mask, encoder_outputs=encoder_outputs, past_key_values=past_key_values,
                    inputs_embeds=inputs_embeds, decoder_inputs_embeds=decoder_inputs_embeds, labels=labels, use_cache=use_cache,
                    output_attentions=output_attentions, output_hidden_states=output_hidden_states, return_dict=True)
                return Seq2SeqLMOutput(
                    logits=logits, past_key_values=decoded.past_key_values, decoder_hidden_states=decoded.hidden_states,
                    decoder_attentions=decoded.attentions, cross_attentions=decoded.cross_attentions,
                    encoder_last_hidden_state=encoded.last_hidden_state, encoder_hidden_states=encoded.hidden_states,
                    encoder_attentions=encoded.attentions)

        with open(os.path.join(SRC, 'pretrained', 'config.json')) as f:
            config = T5Config.from_dict(json.load(f))
        model = T5(config)
        model.load_state_dict(torch.load(WEIGHTS, map_location='cpu', weights_only=True), strict=True)
        model.eval()
        self.model = model
        self.codec = vocabularies.build_codec(vocab_config=vocabularies.VocabularyConfig(num_velocity_bins=1))
        self.vocab = vocabularies.vocabulary_from_codec(self.codec)

    # --- MR-MT3's InferenceHandler (inference.py), with mel_norm off as for the official weights
    def frames(self, audio):
        np = self.np
        audio = np.pad(audio, [0, HOP - len(audio) % HOP], mode='constant')
        frames = audio.reshape(-1, HOP)  # spectrograms.split_audio: frames of one hop, the audio already a multiple of it
        times = np.arange(len(frames)) / (16000 / HOP)
        return frames, times

    def segments(self, frames, times):
        np = self.np
        count = -(-frames.shape[0] // SEGMENT)
        batches, batch_times, paddings = [], [], []
        for i in range(count):
            batch = np.zeros((SEGMENT, *frames.shape[1:]))
            batch_time = np.zeros(SEGMENT)
            start = i * SEGMENT
            end = SEGMENT if start + SEGMENT < frames.shape[0] else frames.shape[0] - start
            batch[0:end] = frames[start:start + end]
            batch_time[0:end] = times[start:start + end]
            batches.append(batch)
            batch_times.append(batch_time)
            paddings.append(end)
        return np.stack(batches), np.stack(batch_times), paddings

    def spectrograms(self, segments, paddings):
        np = self.np
        inputs = np.stack([self.logmel(s.reshape(-1)) for s in segments])
        for i, p in enumerate(paddings):
            inputs[i, p:] = 0
        return inputs

    def transcribe(self, audio):
        """audio: mono float32 at 16 kHz. Returns MT3's NoteSequence."""
        np, torch = self.np, self.torch
        frames, times = self.frames(audio)
        segments, segment_times, paddings = self.segments(frames, times)
        inputs = torch.from_numpy(self.spectrograms(segments, paddings))
        results = []
        with torch.no_grad():
            for start in range(0, inputs.shape[0], BATCH):
                batch = inputs[start:start + BATCH]
                out = self.model.generate(inputs=batch, max_length=1024, num_beams=1, do_sample=False, length_penalty=0.4,
                                          eos_token_id=self.model.config.eos_token_id, early_stopping=False, bad_words_ids=None)
                after_eos = torch.cumsum((out == self.model.config.eos_token_id).float(), dim=-1)
                out = out - self.vocab.num_special_tokens()
                out = torch.where(after_eos.bool(), -1, out)[:, 1:]
                results.append((out.cpu().numpy(), segment_times[start:start + BATCH]))
        predictions = []
        for tokens_batch, times_batch in results:
            for tokens, t in zip(tokens_batch, times_batch):
                tokens = tokens[:np.argmax(tokens == self.vocabularies.DECODED_EOS_ID)]
                start_time = t[0] - t[0] % (1 / self.codec.steps_per_second)
                predictions.append({'est_tokens': tokens, 'start_time': start_time, 'raw_inputs': []})
        result = self.metrics_utils.event_predictions_to_ns(
            predictions, codec=self.codec, encoding_spec=self.note_sequences.NoteEncodingWithTiesSpec)
        return result['est_ns']


def load_audio(source):
    """ffmpeg decodes it (its own rate and channels, float), librosa makes it mono at 16 kHz (soxr), as L23h."""
    import librosa

    with tempfile.TemporaryDirectory() as folder:
        wav = os.path.join(folder, 'audio.wav')
        subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-i', source, '-vn', '-c:a', 'pcm_f32le', wav], check=True)
        audio, _ = librosa.load(wav, sr=16000)
    return audio


def one_track_each(notes):
    """notes: objects with program, is_drum, pitch, start_time, end_time, instrument, as MT3 gives them, the programs
    already merged. Gives each instrument (program, or the drums) one track: note_seq makes a track for each
    (instrument, program), and MT3's instrument numbers are not the instruments, so one program came out in several
    tracks (L23h2: 13 tracks for 5 programs in the mix). Two notes of the same pitch that now overlap in one track are
    cut where the second begins (or the first dropped, when nothing is left of it). Returns the notes to keep."""
    kinds = sorted({(n.is_drum, n.program) for n in notes})
    track = {kind: i for i, kind in enumerate(kinds)}
    keep, last = [], {}
    for n in sorted(notes, key=lambda n: (n.start_time, n.end_time)):
        n.instrument = track[(n.is_drum, n.program)]
        key = (n.is_drum, n.program, n.pitch)
        before = last.get(key)
        if before is not None and n.start_time < before.end_time:
            if n.start_time - before.start_time < 0.01:
                # (the same note twice: the longer one stays)
                before.end_time = max(before.end_time, n.end_time)
                continue
            before.end_time = n.start_time
        last[key] = n
        keep.append(n)
    return keep


def write_midi(ns, target, merge=True):
    import note_seq

    if merge:
        target_of = merge_programs([(n.program, n.is_drum, n.pitch) for n in ns.notes])
        for n in ns.notes:
            if not n.is_drum:
                n.program = target_of[n.program]
        keep = [(n.program, n.is_drum, n.pitch, n.start_time, n.end_time, n.velocity) for n in one_track_each(list(ns.notes))]
        instruments = {(d, p): i for i, (d, p) in enumerate(sorted({(d, p) for p, d, *_ in keep}))}
        del ns.notes[:]
        for program, is_drum, pitch, start, end, velocity in keep:
            ns.notes.add(program=program, is_drum=is_drum, pitch=pitch, start_time=start, end_time=end, velocity=velocity,
                         instrument=instruments[(is_drum, program)])
    note_seq.sequence_proto_to_midi_file(ns, target)
    if merge:
        drop_track_names(target)


def drop_track_names(target):
    """note_seq names some tracks by their General MIDI program ("Viola", "String Ensemble 1") and not others; the
    importer then calls a staff "Viola, Viola". Without the names, each staff has its instrument's own name."""
    import mido

    midi = mido.MidiFile(target)
    for track in midi.tracks:
        kept, carry = [], 0
        for message in track:
            if message.is_meta and message.type == 'track_name':
                carry += message.time
                continue
            kept.append(message.copy(time=message.time + carry))
            carry = 0
        track[:] = kept
    midi.save(target)


def main(argv):
    args = [a for a in argv if not a.startswith('--')]
    threads = int(next((a.split('=')[1] for a in argv if a.startswith('--threads=')), 0)) or None
    source, target = args[0], args[1]
    ns = Transcriber(threads).transcribe(load_audio(source))
    if not ns.notes:
        return 2  # no note
    write_midi(ns, target)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
