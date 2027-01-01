# syntax=docker/dockerfile:1
# Item L23b: the image of the conversion service (server.mjs; docs/LEVE-REGISTRO.md, L23b): homr 1.0.0 and Audiveris
# 5.11.0 (AGPL-3.0), Transkun 2.0.1 (MIT), since L23h2 MT3 (Apache-2.0, by MR-MT3, MIT), since L23k2 Basic Pitch
# (Apache-2.0), since L41 YourMT3+ (Apache-2.0) and since L34 Beat This! (MIT), each in its own
# place, with the versions L23a, L23h, L23k2 and L41
# measured (homr.txt, transkun.txt, mt3.txt, basicpitch.txt, ymt3.txt). GitHub builds it (image.mjs, docs/CONVERSOR.md). It
# also builds here, with this folder as the context:
#   docker build -t melodraft-conversao tools/leve/conversao/servico
FROM node:24-bookworm-slim AS node

# Item L23h2: MT3 for audio that is not piano. MR-MT3's code (MIT) at a fixed commit, and the weights its
# pretrained/mt3.pth points to (Git LFS; MR-MT3's LFS does not hold them, kunato/mt3-pytorch's does: the official "mt3"
# checkpoint, Apache-2.0, converted to PyTorch), checked by their sha256.
FROM ubuntu:24.04 AS mt3src
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl git && rm -rf /var/lib/apt/lists/*
RUN git clone https://github.com/gudgud96/MR-MT3 /mr-mt3 && git -C /mr-mt3 checkout 826ea84a933f93cd707d11e91af711f1d19c8d79 \
    && rm -rf /mr-mt3/.git \
    && curl -fsSL -o /mr-mt3/pretrained/mt3.pth https://media.githubusercontent.com/media/kunato/mt3-pytorch/e203122fb40eefd3f9068dc6efd1870fe54ca57b/pretrained/mt3.pth \
    && echo "b8a3807ed265059abd25ad7f68142c06c35e8f6144dcaa45bd55946a3745398f  /mr-mt3/pretrained/mt3.pth" | sha256sum -c
# Item L41: YourMT3+'s code (Apache-2.0, as its README says) at a fixed commit, only what runs it; its large files stay as
# Git LFS's pointers, as there is no git-lfs here, and its weights are the service's to take (ymt3.mjs).
RUN git clone https://huggingface.co/spaces/mimbres/YourMT3 /ymt3 && git -C /ymt3 checkout 5e66c1ea173a8186e0d20432b841d3180cc015b5 \
    && mkdir -p /ymt3src/amt && cp -r /ymt3/amt/src /ymt3src/amt/ && cp /ymt3/model_helper.py /ymt3/README.md /ymt3src/
# Item L34: Beat This!'s code (MIT) at a fixed commit, only its package; its weights are the service's to take (beats.mjs).
RUN git clone https://github.com/CPJKU/beat_this /beats && git -C /beats checkout b95c8ab0c58c2d9fcfd40508ae8dffbc05ac4f5c \
    && mkdir /beatssrc && cp -r /beats/beat_this /beats/LICENSE /beatssrc/

FROM ubuntu:24.04
ENV DEBIAN_FRONTEND=noninteractive
# ffmpeg: the audio; time: the measures of each conversion; the X, GTK and sound libraries: Audiveris asks for them even
# in -batch; libgl1 and libglib2.0-0: OpenCV (homr).
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl time ffmpeg python3 python3-venv \
        libgl1 libglib2.0-0 fontconfig libfreetype6 libx11-6 libxext6 libxrender1 libxtst6 libxi6 libasound2t64 libgtk-3-0t64 \
    && rm -rf /var/lib/apt/lists/*
# Audiveris: its .deb is unpacked (its install script fails in Docker).
RUN curl -fsSL -o /tmp/a.deb https://github.com/Audiveris/audiveris/releases/download/5.11.0/Audiveris-5.11.0-ubuntu24.04-x86_64.deb \
    && dpkg-deb -x /tmp/a.deb / && rm -f /tmp/a.deb && test -x /opt/audiveris/bin/Audiveris
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY homr.txt transkun.txt homr_patch.py mt3.txt /tmp/
# homr and its models (downloaded here, once: --init). homr_patch.py (L23d): staffs hidden in some systems, told apart
# by their clefs; (L23d3) a thin bar line through a grand staff which the transformer didn't read; (L23m) the page of a
# photo straightened, and the title and composer, with RapidOCR's models downloaded here too.
RUN python3 -m venv /opt/homr && /opt/homr/bin/pip install --no-cache-dir -r /tmp/homr.txt \
    && /opt/homr/bin/python -I /tmp/homr_patch.py && /opt/homr/bin/homr --init
# Transkun does not run on PyTorch 2.6 or newer (torch.jit.script); 2.5.1 for the processor only.
RUN python3 -m venv /opt/transkun \
    && /opt/transkun/bin/pip install --no-cache-dir torch==2.5.1 torchaudio==2.5.1 --index-url https://download.pytorch.org/whl/cpu \
    && /opt/transkun/bin/pip install --no-cache-dir -r /tmp/transkun.txt
# Item L23h2: MT3 in its own Python 3.10 (uv's build, as L23h measured it: transformers 4.18 has no wheels for the
# system's 3.12), with the versions of mt3.txt and PyTorch 2.5.1 for the processor, without TensorFlow (mt3_logmel.py).
RUN python3 -m venv /opt/uv && /opt/uv/bin/pip install --no-cache-dir uv==0.14.0 \
    && UV_PYTHON_INSTALL_DIR=/opt/python /opt/uv/bin/uv python install 3.10 \
    && UV_PYTHON_INSTALL_DIR=/opt/python /opt/uv/bin/uv venv --seed --python 3.10 /opt/mt3 \
    && /opt/mt3/bin/pip install --no-cache-dir torch==2.5.1+cpu --index-url https://download.pytorch.org/whl/cpu \
    && /opt/mt3/bin/pip install --no-cache-dir -r /tmp/mt3.txt && rm -rf /opt/uv /root/.cache
COPY --from=mt3src /mr-mt3 /opt/mt3/src
# Item L41: YourMT3+ runs in the same environment, with a newer transformers and what goes with it before MT3's own (both_run.py).
COPY ymt3.txt /tmp/
RUN /opt/mt3/bin/pip install --no-cache-dir --no-deps --target /opt/ymt3/lib -r /tmp/ymt3.txt \
    && /opt/mt3/bin/pip install --no-cache-dir --no-deps --target /opt/ymt3/lib torchaudio==2.5.1+cpu --index-url https://download.pytorch.org/whl/cpu
COPY --from=mt3src /ymt3src /opt/ymt3/src
# Item L34: Beat This! in the same environment: it asks for one package more (beats.py says what stands in for torchaudio).
RUN /opt/mt3/bin/pip install --no-cache-dir --no-deps rotary-embedding-torch==0.9.2
COPY --from=mt3src /beatssrc /opt/beats/src
# /feedback: what went wrong, in words (L23g); a volume of Coolify there keeps it from one image to the next.
RUN useradd --create-home conv && mkdir /work /feedback && chown conv /work /feedback && chmod 700 /feedback
# Item L23k: librosa's code compiled by numba once, here, for MT3's runs (run-engine.sh gives them NUMBA_CACHE_DIR):
# without it each run compiled it again in its own home, which the service deletes (about 24 s of a 1.5-processor
# container: 14 s to read the audio, 9 s to find the beats; with it, about 4 s). numba keeps a cache only where it can write.
RUN mkdir /opt/numba-cache && NUMBA_CACHE_DIR=/opt/numba-cache /opt/mt3/bin/python -c "import numpy, librosa; \
    librosa.beat.beat_track(y=numpy.random.default_rng(0).standard_normal(16000 * 8).astype('float32'), sr=16000)" \
    && chown -R conv /opt/numba-cache
# Item L23k2: Basic Pitch 0.4.0 (Apache-2.0) for a solo voice, in MT3's environment, which has the librosa, numpy and
# pretty_midi it asks for: only what it needs more (basicpitch.txt, without their dependencies), and its ONNX model run
# by onnxruntime, without TensorFlow. One run here, on noise, so numba compiles what it uses once (as for MT3 above).
COPY basicpitch.txt /tmp/
RUN /opt/mt3/bin/pip install --no-cache-dir --no-deps -r /tmp/basicpitch.txt && rm -rf /root/.cache \
    && NUMBA_CACHE_DIR=/opt/numba-cache /opt/mt3/bin/python -c "import numpy, soundfile; \
    soundfile.write('/tmp/noise.wav', 0.1 * numpy.random.default_rng(0).standard_normal(22050 * 8).astype('float32'), 22050); \
    from basic_pitch.inference import predict; predict('/tmp/noise.wav')" \
    && rm -f /tmp/noise.wav && chown -R conv /opt/numba-cache
# Item L23t: the first process of a container inherits the programs left by one that was stopped (a cancelled conversion),
# and Node never clears them away: tini does.
RUN apt-get update && apt-get install -y --no-install-recommends tini && rm -rf /var/lib/apt/lists/*
# Item L40b: GAME, for a solo voice, runs in the same environment. Its weights are not free to pass on (CC BY-NC-SA 4.0): they
# are not here, and the service takes them from their authors into this folder, a volume (game.mjs).
RUN mkdir /game && chown conv /game
# Item L41: and YourMT3+'s, for the other instruments (ymt3.mjs says why)
RUN mkdir /ymt3 && chown conv /ymt3
# Item L34: and Beat This!'s, for the rhythm of the audio (beats.mjs)
RUN mkdir /beats && chown conv /beats
# (these last, L28: a change to the service is then a small download for the server)
COPY --chmod=755 run-engine.sh /app/
COPY server.mjs config.mjs address.mjs files.mjs queue.mjs feedback.mjs feedbackFiles.mjs totals.mjs refusals.mjs progress.mjs weights.mjs game.mjs ymt3.mjs beats.mjs instruments.mjs probe.py homr_run.py transkun_run.py mt3_run.py mt3_logmel.py both_run.py ymt3_run.py join_notes.py choose.py basicpitch_run.py game_run.py audio_in.py confidence.py beats.py rhythm.py meter.py meter.npz bars.py bars.npz /app/
USER conv
ENV NODE_ENV=production WORK_DIR=/work FEEDBACK_DIR=/feedback GAME_DIR=/game YMT3_DIR=/ymt3 BEATS_DIR=/beats PORT=8000 OMP_NUM_THREADS=2 MKL_NUM_THREADS=2
EXPOSE 8000
ENTRYPOINT ["tini", "--"]
CMD ["node", "/app/server.mjs"]
