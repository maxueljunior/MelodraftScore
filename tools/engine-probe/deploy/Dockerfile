# The published site (item 3e): the WebAssembly build, its page, the source code offer and the Qt sources,
# served by serve.mjs on port 8080 over plain http. HTTPS is the job of the proxy in front of it (Coolify's
# Traefik, with its Let's Encrypt certificate): Chrome then accepts the Brotli copies, which serve.mjs sends
# with "Content-Encoding: br", and the proxy passes them on without compressing them again.
#
# The build output is not in Git (the .wasm alone is 82 MB), so this image is built on the computer that
# has it, with two contexts, and the image goes to a registry that Coolify pulls from:
#   bash tools/engine-probe/make-site-image.sh [tag]
# which runs
#   docker build -f tools/engine-probe/deploy/Dockerfile --build-context app=tools/engine-probe \
#     -t <tag> .cache/phase0/out/web
FROM node:24-alpine

LABEL org.opencontainers.image.title="Notavia" \
      org.opencontainers.image.licenses="GPL-3.0-only" \
      org.opencontainers.image.description="Notavia: MuseScore Studio 4.7.6 built to WebAssembly for the browser, with its source code offer"

# The page and the server, from tools/engine-probe; serve.mjs serves ./site before the build folder.
COPY --from=app serve.mjs /app/serve.mjs
# Item 2i3: the Learn page's playlists, which serve.mjs fetches from Muse Group's bucket for the page
COPY --from=app learnproxy.mjs /app/learnproxy.mjs
# Item 7f3: the files of "Check for language updates", which serve.mjs fetches from Muse Group's server for the page
COPY --from=app languagesproxy.mjs /app/languagesproxy.mjs
COPY --from=app site /app/site
# The build, with the .gz, .br and .zst copies of precompress.mjs, THIRD-PARTY-NOTICES.txt and source/
COPY . /srv/web

ENV HOST=0.0.0.0 NODE_ENV=production
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -q --spider http://127.0.0.1:8080/ || exit 1
CMD ["node", "/app/serve.mjs", "/srv/web", "8080"]
