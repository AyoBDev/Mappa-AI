#!/usr/bin/env bash
# Generate a mkcert certificate for localhost and the current LAN IP into certs/.
# Re-run whenever the laptop joins a different network (the LAN IP changes).
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CERT_DIR="${CERT_DIR:-$REPO_ROOT/certs}"

# scripts/dev.sh passes the IP it already found in LAN_IP; run alone, detect it here.
LAN_IP="${LAN_IP:-$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)}"
if [ -z "$LAN_IP" ]; then
  echo "No LAN IP found on en0 or en1. Join the hotspot first." >&2
  exit 1
fi

mkdir -p "$CERT_DIR"
mkcert -cert-file "$CERT_DIR/cert.pem" -key-file "$CERT_DIR/key.pem" \
  localhost 127.0.0.1 ::1 "$LAN_IP"
echo "LAN_IP=$LAN_IP"
echo "Certificate written to $CERT_DIR (covers localhost, 127.0.0.1, ::1, $LAN_IP)"
