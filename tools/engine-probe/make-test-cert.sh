#!/usr/bin/env bash
# A self-signed certificate for trying serve.mjs over HTTPS on this computer (TLS_CERT, TLS_KEY).
# Browsers warn about it; Chrome started with --ignore-certificate-errors (as keys/https-check.mjs does)
# or a device that trusts it goes on. Not for a published site: that needs a real certificate.
# Usage (Git Bash): bash tools/engine-probe/make-test-cert.sh [extra IP address]
set -eu
ROOT="$(cd "$(dirname "$0")/../.." && pwd -W)"
mkdir -p "$ROOT/.cache/tls"
SAN="DNS:localhost,IP:127.0.0.1${1:+,IP:$1}"
MSYS_NO_PATHCONV=1 docker run --rm -v "$ROOT/.cache/tls:/out" parity-wasm:1 \
    openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=localhost" -addext "subjectAltName=$SAN" \
    -keyout /out/key.pem -out /out/cert.pem < /dev/null
echo "TLS_CERT=.cache/tls/cert.pem TLS_KEY=.cache/tls/key.pem ($SAN)"
