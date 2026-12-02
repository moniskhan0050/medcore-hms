#!/bin/sh
# Self-signed certificate for local HTTPS. In production mount real certs (e.g. Let's Encrypt) at nginx/certs/.
set -eu
DIR="$(cd "$(dirname "$0")" && pwd)/certs"
mkdir -p "$DIR"
openssl req -x509 -nodes -newkey rsa:2048 -days 825 \
  -keyout "$DIR/privkey.pem" -out "$DIR/fullchain.pem" \
  -subj "/CN=localhost" -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
echo "Wrote $DIR/fullchain.pem and $DIR/privkey.pem"
