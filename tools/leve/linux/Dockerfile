# Item L21 of docs/LEVE.md: the machine of the app's tests in .github/workflows/publish.yml, on this computer
# (npm run test:linux, tools/leve/test-linux.mjs, which passes the two versions below from package-lock.json and publish.yml).
# - Ubuntu 24.04 with the browsers and their libraries of this Playwright version: what "npx playwright install --with-deps"
#   puts on GitHub's ubuntu-24.04.
# - Node of publish.yml's setup-node, and not the image's.
# - pulseaudio, the virtual sound card of publish.yml (without it Firefox never starts the sound), and git, which gives the
#   copy of the files the line ends GitHub's checkout has.
ARG PLAYWRIGHT
FROM mcr.microsoft.com/playwright:v${PLAYWRIGHT}-noble
ARG NODE
RUN apt-get update -qq \
 && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends pulseaudio pulseaudio-utils git xz-utils \
 && rm -rf /var/lib/apt/lists/* \
 && curl -fsSL "https://nodejs.org/dist/v${NODE}/node-v${NODE}-linux-x64.tar.xz" | tar -xJ -C /opt \
 && mv "/opt/node-v${NODE}-linux-x64" /opt/node \
 && mkdir -p /home/pwuser/.npm /home/pwuser/work \
 && chown -R pwuser:pwuser /home/pwuser
ENV PATH=/opt/node/bin:$PATH CI=true
COPY run.sh /usr/local/bin/melodraft-test-linux
RUN sed -i 's/\r$//' /usr/local/bin/melodraft-test-linux && chmod +x /usr/local/bin/melodraft-test-linux
USER pwuser
WORKDIR /home/pwuser/work
