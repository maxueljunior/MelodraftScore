#!/usr/bin/env bash
# Runs the site image (make-site-image.sh) here the way Coolify serves it (item 3e): the container on plain
# http, port 8080, behind Traefik v3 doing HTTPS with the "gzip" compress middleware that Coolify puts on
# every application's router. The certificate is the test one of make-test-cert.sh.
#   bash tools/engine-probe/keys/coolify-local.sh up [image]   container at http://<this computer>:8093,
#                                                               Traefik at https://<this computer>:8443
#   PROXY_GZIP=0 bash ... up                                    the same without the compress middleware
#   bash tools/engine-probe/keys/coolify-local.sh down          stops and removes both, and the network
# Then: node tools/engine-probe/keys/site-image-check.mjs and keys/https-check.mjs <out> <address> 8093 8443
set -eu
ROOT="$(cd "$(dirname "$0")/../../.." && pwd -W 2>/dev/null || pwd)"
CFG="$ROOT/.cache/coolify-local"
case "${1:-up}" in
down)
    docker rm -f parity-traefik parity-site > /dev/null 2>&1 || true
    docker network rm parity-site-net > /dev/null 2>&1 || true
    ;;
up)
    IMAGE="${2:-musescore-web:test}"
    [ -f "$ROOT/.cache/tls/cert.pem" ] || bash "$ROOT/tools/engine-probe/make-test-cert.sh"
    mkdir -p "$CFG"
    cp "$ROOT/.cache/tls/cert.pem" "$ROOT/.cache/tls/key.pem" "$CFG/"
    cat > "$CFG/dynamic.yml" <<'EOF'
http:
  middlewares:
    gzip:
      compress: {}
  routers:
    site:
      rule: PathPrefix(`/`)
      entryPoints: [https]
      middlewares: [gzip]
      service: site
      tls: {}
  services:
    site:
      loadBalancer:
        servers:
          - url: http://parity-site:8080
tls:
  certificates:
    - certFile: /cfg/cert.pem
      keyFile: /cfg/key.pem
EOF
    # PROXY_GZIP=0: as with "Enable gzip compression" unticked in Coolify (the recommended setting)
    [ "${PROXY_GZIP:-1}" = 0 ] && sed -i '/middlewares: \[gzip\]/d' "$CFG/dynamic.yml"
    docker network create parity-site-net > /dev/null 2>&1 || true
    MSYS_NO_PATHCONV=1 docker run -d --name parity-site --network parity-site-net -p 8093:8080 "$IMAGE" > /dev/null
    MSYS_NO_PATHCONV=1 docker run -d --name parity-traefik --network parity-site-net -p 8443:443 -v "$CFG:/cfg:ro" \
        traefik:v3.6 --entryPoints.https.address=:443 --providers.file.filename=/cfg/dynamic.yml --log.level=INFO > /dev/null
    docker ps --filter name=parity-site --filter name=parity-traefik --format '{{.Names}} {{.Status}} {{.Ports}}'
    ;;
esac
