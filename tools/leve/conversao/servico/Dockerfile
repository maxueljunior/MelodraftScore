# syntax=docker/dockerfile:1
# Item L23b: the image of the conversion service (server.mjs; docs/LEVE-REGISTRO.md, L23b): homr 1.0.0 and Audiveris
# 5.11.0 (AGPL-3.0), Transkun 2.0.1 (MIT), each in its own place, with the versions L23a measured (homr.txt,
# transkun.txt). Coolify builds it on the VPS from deploy.mjs, which writes the files of the COPY lines into this text
# (Coolify's "Dockerfile without Git" has no other files). It also builds here, with this folder as the context:
#   docker build -t melodraft-conversao tools/leve/conversao/servico
FROM node:24-bookworm-slim AS node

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
COPY homr.txt transkun.txt homr_patch.py /tmp/
# homr and its models (downloaded here, once: --init). homr_patch.py (L23d): staffs hidden in some systems, told apart
# by their clefs; (L23d3) a thin bar line through a grand staff which the transformer didn't read.
RUN python3 -m venv /opt/homr && /opt/homr/bin/pip install --no-cache-dir -r /tmp/homr.txt \
    && /opt/homr/bin/python -I /tmp/homr_patch.py && /opt/homr/bin/homr --init --no-title
# Transkun does not run on PyTorch 2.6 or newer (torch.jit.script); 2.5.1 for the processor only.
RUN python3 -m venv /opt/transkun \
    && /opt/transkun/bin/pip install --no-cache-dir torch==2.5.1 torchaudio==2.5.1 --index-url https://download.pytorch.org/whl/cpu \
    && /opt/transkun/bin/pip install --no-cache-dir -r /tmp/transkun.txt
COPY --from=node /usr/local/bin/node /usr/local/bin/node
# /feedback: what went wrong, in words (L23g); a volume of Coolify there keeps it from one image to the next.
RUN useradd --create-home conv && mkdir /work /feedback && chown conv /work /feedback && chmod 700 /feedback
COPY --chmod=755 run-engine.sh /app/
COPY server.mjs config.mjs address.mjs files.mjs queue.mjs feedback.mjs probe.py transkun_run.py /app/
USER conv
ENV NODE_ENV=production WORK_DIR=/work FEEDBACK_DIR=/feedback PORT=8000 OMP_NUM_THREADS=2 MKL_NUM_THREADS=2
EXPOSE 8000
CMD ["node", "/app/server.mjs"]
