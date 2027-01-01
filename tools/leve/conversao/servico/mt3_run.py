# Item L23h2: MT3 (Google Magenta's "mt3" multi-instrument checkpoint, Apache-2.0) on one audio file, for the service's
# "another instrument or voice": the code of MR-MT3 (github.com/gudgud96/MR-MT3, MIT, commit 826ea84, in /opt/mt3/src;
# its weights file pretrained/mt3.pth is the official checkpoint converted to PyTorch, the one L23h measured), run as
# L23h ran its base, kunato/mt3-pytorch: the audio at 16 kHz in segments of 256 frames, five segments at a time, greedy
# decoding (Hugging Face's generate, with its cache), the tokens to notes with ties. Three changes:
#   - the spectrogram is mt3_logmel.py (numpy), not ddsp's in TensorFlow: the same values (L23h2), no TensorFlow;
#   - MR-MT3's own generate (a loop that decodes the whole sequence again at each token, for training experiments) and
#     its forward, which gives only the logits, are put back as its base has them, so the cache works;
#   - the programs with few notes are given to an instrument that stays (merge_programs), one staff per instrument.
# And, since L23k, the notes are put on the beats of the audio (find_beats, on_beats), so they fall in the measure.
#   mt3_run.py <audio> <out.mid> [--threads=N]
# Since L34 by rhythm.py, on the beats of beats.py, when the service says so (BEATS_FOR), and otherwise by the two here.
# Since L41 the service runs both_run.py, which hears the audio with this and with YourMT3+ beside it.
# Writes the MIDI (one track per instrument), and exits 2 when no note was found. The audio is decoded by ffmpeg (MP3,
# WAV or FLAC) into float WAV in its own rate and channels, and librosa.load makes it mono and 16 kHz, as L23h's run did.
import os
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
# Item L23k (c): the notes go to the beats of the audio on a grid of eighths (on_beats). On the four demos, the notes in
# the right measure went from 26.1% to 40.7% (sixteenths: 36.8%; eighths at 120 BPM, without the beats: 33.0%).
BEAT_GRID = 2
# Item L23k3: at this tempo or faster, the beat tracker (librosa's prior is centred on 120 BPM) has most likely found
# the eighths: every other beat becomes the quarter, and the grid doubles, so the notes keep the same places in
# seconds. On the four demos, the notes in the right measure went from 40.7% to 51.6% (the strings: 59 measures to 30,
# against 29); on 52 pieces of music21's corpus, synthesized, from 43.0% to 43.9% (docs/LEVE-REGISTRO.md, L23k3).
HALF_BPM = 160
# Item L23k4: the meter (bar_beats, subdivision). Three beats in a measure when every third beat is at least BAR_MIN
# times as accented as the mean beat and more than every fourth beat by BAR_MARGIN; the beat in three (a dotted quarter,
# 12/8 or 9/8) when at least TERNARY_MIN of the note starts fall on its thirds and TERNARY_RATIO times as many as on its
# quarters. Otherwise 4/4, as before. On 52 pieces of music21's corpus, synthesized, the notes in the right measure went
# from 43.9% to 47.2%, and from 44.0% to 50.4% on 49 others; the four demos did not change (docs/LEVE-REGISTRO.md, L23k4).
BAR_MIN = 1.1
BAR_MARGIN = 0.05
TERNARY_MIN = 0.3
TERNARY_RATIO = 2.5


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

    def transcribe(self, audio, say=None):
        """audio: mono float32 at 16 kHz. Returns MT3's NoteSequence. say: who is told how far it is (audio_in.say)."""
        np, torch = self.np, self.torch
        frames, times = self.frames(audio)
        segments, segment_times, paddings = self.segments(frames, times)
        inputs = torch.from_numpy(self.spectrograms(segments, paddings))
        results = []
        import audio_in

        with torch.no_grad():
            for start in range(0, inputs.shape[0], BATCH):
                (say or audio_in.say)(step='listen', done=start, total=inputs.shape[0])  # (L27)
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

    import audio_in

    with tempfile.TemporaryDirectory() as folder:
        wav = os.path.join(folder, 'audio.wav')
        audio_in.decode(source, wav)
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


def write_midi(ns, target, merge=True, chosen=False):
    """chosen: the programs are a person's choice (L41b), and stay however few notes they have."""
    import note_seq

    if merge:
        if not chosen:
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


def find_beats(audio, sr=16000):
    """The beats of the audio, in seconds (librosa's beat tracker, its defaults)."""
    import librosa
    import numpy as np

    _, beats = librosa.beat.beat_track(y=audio, sr=sr, units='time')
    return np.asarray(beats, dtype=float)


def beat_level(events, beats, grid, half_bpm=HALF_BPM):
    """Item L23k3: the beats of the score's quarter notes. When the beats are at half_bpm or faster (the tracker found
    the eighths: the strings demo, at 84 BPM, came out at 170), every other beat is kept, the one where more notes
    start, weighted by how long they last (the stronger beats), and the grid is doubled. Returns (beats, grid).
    events: (seconds, track, message) as on_beats reads them."""
    import numpy as np

    if len(beats) < 4 or 60 / float(np.median(np.diff(beats))) < half_bpm:
        return beats, grid
    d = float(np.median(np.diff(beats)))
    weight = np.zeros(len(beats))
    opened = {}
    for sec, ti, msg in sorted(events, key=lambda e: e[0]):
        key = (ti, getattr(msg, 'channel', 0), getattr(msg, 'note', -1))
        if msg.type == 'note_on' and msg.velocity > 0:
            opened[key] = sec
        elif msg.type in ('note_on', 'note_off') and key in opened:
            begin = opened.pop(key)
            j = int(np.argmin(np.abs(beats - begin)))
            if abs(beats[j] - begin) <= d / 4:
                weight[j] += 1.0 + min(sec - begin, 4 * d) / d
    keep = int(weight[1::2].sum() > weight[0::2].sum())
    return beats[keep::2], grid * 2


def note_spans(events):
    """(start, end) in seconds of each note of events, (seconds, track, message) as on_beats reads them."""
    spans, opened = [], {}
    for sec, ti, msg in sorted(events, key=lambda e: e[0]):
        key = (ti, getattr(msg, 'channel', 0), getattr(msg, 'note', -1))
        if msg.type == 'note_on' and msg.velocity > 0:
            opened[key] = sec
        elif msg.type in ('note_on', 'note_off') and key in opened:
            spans.append((opened.pop(key), sec))
    return spans


def beat_position(beats, sec):
    """sec in beats: the index of the beat before it plus the part of the way to the next one; before the first beat
    and after the last, the nearest beat's length goes on (as on_beats' tick)."""
    import numpy as np

    if sec <= beats[0]:
        return (sec - beats[0]) / (beats[1] - beats[0])
    if sec >= beats[-1]:
        return (len(beats) - 1) + (sec - beats[-1]) / (beats[-1] - beats[-2])
    i = int(np.searchsorted(beats, sec, side='right') - 1)
    return i + (sec - beats[i]) / (beats[i + 1] - beats[i])


def bar_beats(spans, beats, strength_min=BAR_MIN, margin=BAR_MARGIN):
    """Item L23k4: the beats of a measure, 3 or 4. Each note start near a beat (a quarter of a beat or less) adds to
    that beat 1 plus its length in beats (at most 4): the accents. For 3 and 4, the strength is the mean accent of the
    best of every third (fourth) beat over the mean of all beats. 3 only when its strength is at least strength_min and
    passes the strength of 4 by margin. Returns the beats in a measure. Where the measure begins stays as on_beats puts
    it: the strong beat by the same accents put fewer notes in the right measure (L23k3 and L23k4)."""
    import numpy as np

    if len(beats) < 8:
        return 4
    d = float(np.median(np.diff(beats)))
    accent = np.zeros(len(beats))
    for begin, end in spans:
        j = int(np.argmin(np.abs(beats - begin)))
        if abs(beats[j] - begin) <= d / 4:
            accent[j] += 1.0 + min(end - begin, 4 * d) / d
    mean = accent.mean() + 1e-9
    strength = {count: max(accent[k::count].mean() for k in range(count)) / mean for count in (3, 4)}
    return 3 if strength[3] >= strength_min and strength[3] - strength[4] >= margin else 4


def subdivision(spans, beats, near=0.05):
    """Item L23k4: how the notes divide the beat. The phase (a fraction of a beat, in hundredths) that puts the most
    note starts, weighted as bar_beats weights them, within `near` of a beat; then the share of the note starts within
    `near` of a third of the beat (1/3, 2/3) and of a quarter (1/4, 1/2, 3/4). Returns (thirds, quarters, phase); the
    phase from -0.5 to 0.5 (the beats of librosa come a little after the notes, L23k3)."""
    import numpy as np

    if len(beats) < 8 or not spans:
        return 0.0, 1.0, 0.0
    d = float(np.median(np.diff(beats)))
    x = np.array([beat_position(beats, b) for b, _ in spans])
    w = np.array([1.0 + min(e - b, 4 * d) / d for b, e in spans])

    def close(f, c):
        return np.minimum(np.abs(f - c), 1 - np.abs(f - c)) < near

    phase = max(np.arange(0, 1, 0.01), key=lambda p: float(np.sum(w * close((x - p) % 1, 0.0))))
    f = (x - phase) % 1
    thirds = float(np.mean(close(f, 1 / 3) | close(f, 2 / 3)))
    quarters = float(np.mean(close(f, 0.25) | close(f, 0.5) | close(f, 0.75)))
    return thirds, quarters, float(phase if phase < 0.5 else phase - 1)


def beats_written(events, beats, grid=BEAT_GRID, meter=True):
    """The beats on_beats writes the notes on, from the ones heard: (those beats, the parts of each one, whether it is in three,
    how many a measure has). events: (seconds, track, message) as on_beats reads them."""
    import numpy as np

    beats, grid = beat_level(events, np.asarray(beats, dtype=float), grid)
    count, compound = 4, False
    if meter:
        spans = note_spans(events)
        count = bar_beats(spans, beats)
        if grid == BEAT_GRID:  # (not when beat_level took every other beat: the beat is then a quarter)
            thirds, quarters, phase = subdivision(spans, beats)
            if thirds >= TERNARY_MIN and thirds >= TERNARY_RATIO * quarters:
                # the beats onto the notes: a third of a beat leaves less room than an eighth (47.0 -> 47.2, 50.0 -> 50.4)
                compound, grid = True, 3
                beats = beats + phase * float(np.median(np.diff(beats)))
    return beats, grid, compound, count


def heard_lines(events, beats, compound, count):
    """Item L23k5: what the network of meter.py says of the meter on these beats, which stay (rhythm.lines_on): (the beats of a
    measure, one which begins a measure). None when that is what is written anyway, or when it cannot say.
    events: (seconds, track, message) as on_beats reads them."""
    import numpy as np

    notes, opened = [], {}
    for sec, ti, msg in sorted(events, key=lambda e: e[0]):
        key = (ti, getattr(msg, 'channel', 0), getattr(msg, 'note', -1))
        if msg.type == 'note_on' and msg.velocity > 0:
            opened[key] = sec, msg.velocity
        elif msg.type in ('note_on', 'note_off') and key in opened:
            begin, level = opened.pop(key)
            notes.append((begin, sec, float(msg.note), float(level), msg.channel == 9))
    if not notes:
        return None
    last = beats[-1] - beats[-2]
    after = max(0, int(np.ceil((max(n[1] for n in notes) - beats[-1]) / last))) + 1
    try:
        import rhythm

        return rhythm.lines_on(notes, np.append(beats, beats[-1] + last * np.arange(1, after + 1)), compound, count)
    except Exception as e:  # (whatever it is, there is the meter of before)
        print(f'the meter as before: {type(e).__name__}', file=sys.stderr)
        return None


def on_beats(source, target, beats, grid=BEAT_GRID, ppq=480, meter=True, lines=True):
    """Item L23k (c): the MIDI source with the notes on the beats of the audio. MT3 writes its MIDI at 120 BPM, so the
    bar lines and the beats of the score fell anywhere, and the importer took it for a human performance and found
    other beats by itself, from the notes (importmidi_quant.cpp, isHumanPerformance; importmidi_beat.cpp). Here each
    beat found in the audio becomes a quarter note, every note start and end goes to the nearest step of the grid (a
    quarter in `grid` parts; a note keeps at least one step), and the file has one tempo, the median beat: the importer
    reads the file as written, and writes one tempo marking (one tempo change per beat would be one marking per beat).
    Before the first beat and after the last, the nearest beat's length goes on. Fewer than two beats: unchanged.
    Since L23k4 (meter=True), the measure has 3 beats (3/4) or the beat is a dotted quarter in three eighths (12/8,
    9/8) when the notes say so with confidence (bar_beats, subdivision); otherwise 4/4. Since L23k5 (lines=True), the network
    of meter.py may say another number of beats, and which beat is the first of a measure; the beats and the figures stay."""
    import mido
    import numpy as np

    src = mido.MidiFile(source)
    if len(beats) < 2:
        if source != target:
            src.save(target)
        return
    events = []  # (seconds, track, message); MT3's MIDI (note_seq) has one tempo, at its start
    tempo = 500000
    for ti, track in enumerate(src.tracks):
        t = 0.0
        for msg in track:
            t += mido.tick2second(msg.time, src.ticks_per_beat, tempo) if msg.time else 0.0
            if msg.is_meta and msg.type == 'set_tempo':
                tempo = msg.tempo
                continue
            # (the meter is on_beats' own since L23k4: note_seq and pretty_midi write a 4/4 that would come first)
            if not (msg.is_meta and msg.type in ('end_of_track', 'time_signature')):
                events.append((t, ti, msg))
    beats, grid, compound, count = beats_written(events, beats, grid, meter)
    unit = ppq * 3 // 2 if compound else ppq  # ticks of a beat
    first, d0, d1 = beats[0], beats[1] - beats[0], beats[-1] - beats[-2]
    start = min([first] + [t for t, _, _ in events])
    before = int(np.ceil((first - start) / d0 - 1e-9)) if start < first else 0  # whole beats, so tick 0 is a beat
    grid_times = np.concatenate([first - d0 * np.arange(before, 0, -1), beats])

    def tick(sec):
        if sec <= grid_times[0]:
            return (sec - grid_times[0]) / d0 * unit
        if sec >= grid_times[-1]:
            return ((len(grid_times) - 1) + (sec - grid_times[-1]) / d1) * unit
        i = int(np.searchsorted(grid_times, sec, side='right') - 1)
        return (i + (sec - grid_times[i]) / (grid_times[i + 1] - grid_times[i])) * unit

    step = unit // grid
    whole = lambda sec: int(round(tick(sec) / step)) * step  # noqa: E731
    left_out, meters = 0, [(0, 3 * count, 8)] if unit != ppq else [(0, count, 4)] if count != 4 else []
    heard = heard_lines(events, grid_times, unit != ppq, count) if meter and lines else None
    if heard:
        import rhythm

        early = max(0, min(whole(sec) for sec, _, msg in events if msg.type == 'note_on' and msg.velocity > 0))
        begin = early // unit
        left_out, meters = rhythm.signatures((heard[1] - begin) % heard[0], heard[0], unit != ppq, early - begin * unit, unit)
        left_out += begin * unit
    absolute = [[] for _ in src.tracks]
    quarter = float(np.median(np.diff(grid_times))) * ppq / unit
    absolute[0].append((0, mido.MetaMessage('set_tempo', tempo=int(round(quarter * 1e6)))))
    for at, upper, lower in meters:
        absolute[0].append((at, mido.MetaMessage('time_signature', numerator=upper, denominator=lower)))
    opened = {}
    for sec, ti, msg in events:
        at = max(0, whole(sec) - left_out)
        key = (ti, getattr(msg, 'channel', 0), getattr(msg, 'note', -1))
        if msg.type == 'note_on' and msg.velocity > 0:
            opened[key] = at
        elif msg.type in ('note_on', 'note_off') and key in opened:
            at = max(at, opened.pop(key) + step)
        absolute[ti].append((at, msg))
    out = mido.MidiFile(ticks_per_beat=ppq, type=src.type)
    for events_of_track in absolute:
        track, now = mido.MidiTrack(), 0
        for at, msg in sorted(events_of_track, key=lambda e: e[0]):
            track.append(msg.copy(time=at - now))
            now = at
        track.append(mido.MetaMessage('end_of_track', time=0))
        out.tracks.append(track)
    out.save(target)


def as_before(target, audio, lines=True):
    """The rhythm of before L34, for a file whose steps are told (L27). lines: on_beats'."""
    import audio_in

    beats = find_beats(audio)
    audio_in.say(step='write')
    on_beats(target, target, beats, lines=lines)


def main(argv):
    args = [a for a in argv if not a.startswith('--')]
    threads = int(next((a.split('=')[1] for a in argv if a.startswith('--threads=')), 0)) or None
    source, target = args[0], args[1]
    audio = load_audio(source)
    ns = Transcriber(threads).transcribe(audio)
    if not ns.notes:
        return 2  # no note
    write_midi(ns, target)
    import beats

    beats.place(source, target, lambda: as_before(target, audio), others=lambda: find_beats(audio))  # (L34, L23k6)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
