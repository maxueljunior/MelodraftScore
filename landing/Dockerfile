# The landing page, built and served from one image. Built on this computer and pushed to a registry that
# Coolify pulls from (docs/COOLIFY.md, "Landing"); landing/deploy-coolify.mjs does all of it.
#
#   docker build --build-arg SITE_URL=https://melodraft.com --build-arg PUBLIC_APP_URL=https://app.melodraft.com \
#     --build-arg PUBLIC_SOURCE_URL=https://github.com/<owner>/<repository> [--build-arg PUBLIC_GA_ID=G-…] -t melodraft-landing landing
#
# The build is `npm run build:release`: it stops when SITE_URL, PUBLIC_APP_URL or PUBLIC_SOURCE_URL is missing, not https, or a
# placeholder (.example, localhost), so no image ships links to a domain that does not exist.

FROM node:24.16.0-alpine AS build
WORKDIR /landing
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ARG SITE_URL
ARG PUBLIC_APP_URL
ARG PUBLIC_SOURCE_URL
# Without it the site has no cookie banner and no Analytics at all.
ARG PUBLIC_GA_ID=
ENV SITE_URL=$SITE_URL PUBLIC_APP_URL=$PUBLIC_APP_URL PUBLIC_SOURCE_URL=$PUBLIC_SOURCE_URL PUBLIC_GA_ID=$PUBLIC_GA_ID
RUN npm run build:release && node scripts/csp.mjs dist csp.caddy && node scripts/precompress.mjs dist

# 2.11 or later: 2.10.2 answers a precompressed file with "206 Partial Content" to a request with no Range.
FROM caddy:2.11.3-alpine
LABEL org.opencontainers.image.title="Melodraft landing" \
      org.opencontainers.image.licenses="GPL-3.0-only" \
      org.opencontainers.image.description="The Melodraft landing page: a static site served by Caddy, with Brotli and gzip copies"
COPY Caddyfile /etc/caddy/Caddyfile
# The Content-Security-Policy of these very pages, which the Caddyfile imports.
COPY --from=build /landing/csp.caddy /etc/caddy/csp.caddy
COPY --from=build /landing/dist /srv
# A mistake in either file stops the build here, not the site.
RUN caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
# Port 8080 needs no root; Caddy keeps nothing on disk (admin off, no HTTPS here).
USER nobody
ENV XDG_CONFIG_HOME=/tmp XDG_DATA_HOME=/tmp
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD wget -q --spider http://127.0.0.1:8080/ || exit 1
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
