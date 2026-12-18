#!/usr/bin/env bash
# Start Mappa on the laptop: FastAPI on 127.0.0.1:8000 and Vite (HTTPS) on 0.0.0.0:5173.
#
#   ./scripts/dev.sh           join the Wi-Fi first; Ctrl+C stops both servers
#   ./scripts/dev.sh --check   do the IP and certificate steps and print the URLs, start nothing
#
# Overrides (used by the tests): LAN_IP_COMMAND, MAKE_CERT_COMMAND, CERT_DIR, MAPPA_LOG_DIR.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CERT_DIR="${CERT_DIR:-$REPO_ROOT/certs}"
LOG_DIR="${MAPPA_LOG_DIR:-/tmp}"
API_LOG="$LOG_DIR/mappa-api.log"
WEB_LOG="$LOG_DIR/mappa-web.log"
LAN_IP_COMMAND="${LAN_IP_COMMAND:-ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null}"
MAKE_CERT_COMMAND="${MAKE_CERT_COMMAND:-$REPO_ROOT/scripts/make_cert.sh}"
WEB_PORT=5173
API_PORT=8000
READY_WAIT_SECONDS=60

CHECK_ONLY=false
[ "${1:-}" = "--check" ] && CHECK_ONLY=true

detect_lan_ip() {
  bash -c "$LAN_IP_COMMAND" 2>/dev/null | head -n 1 || true
}

certificate_covers_ip() {
  local ip="$1" cert="$CERT_DIR/cert.pem"
  [ -f "$cert" ] && [ -f "$CERT_DIR/key.pem" ] || return 1
  openssl x509 -noout -text -in "$cert" 2>/dev/null | grep -q "IP Address:$ip\b"
}

ensure_certificate() {
  local ip="$1"
  if certificate_covers_ip "$ip"; then
    echo "Certificate covers $ip."
    return
  fi
  echo "Regenerating the certificate for $ip (the Wi-Fi network changed or there is no certificate)."
  LAN_IP="$ip" CERT_DIR="$CERT_DIR" "$MAKE_CERT_COMMAND"
}

print_banner() {
  local ip="$1"
  local base="https://$ip:$WEB_PORT"
  echo
  echo "  =========================================================="
  echo "    PHONE:    $base/pair"
  echo "    LAPTOP:   https://localhost:$WEB_PORT/command"
  echo "    CHECKS:   https://localhost:$WEB_PORT/demo"
  echo "  =========================================================="
  echo "  PUBLIC_APP_URL=$base"
  echo
}

stop_servers() {
  [ -n "${API_PID:-}" ] && kill "$API_PID" 2>/dev/null || true
  [ -n "${WEB_PID:-}" ] && kill "$WEB_PID" 2>/dev/null || true
}

wait_until_ready() {
  local waited=0
  until curl -ks "https://localhost:$WEB_PORT/api/health" >/dev/null 2>&1; do
    kill -0 "$API_PID" 2>/dev/null || { echo "The API stopped. Last log lines:"; tail -n 20 "$API_LOG"; return 1; }
    kill -0 "$WEB_PID" 2>/dev/null || { echo "Vite stopped. Last log lines:"; tail -n 20 "$WEB_LOG"; return 1; }
    waited=$((waited + 1))
    [ "$waited" -ge "$READY_WAIT_SECONDS" ] && { echo "Not ready after ${READY_WAIT_SECONDS}s. See $API_LOG and $WEB_LOG."; return 1; }
    sleep 1
  done
}

start_servers() {
  local base="$1"
  trap stop_servers EXIT INT TERM
  (cd "$REPO_ROOT/server" && PUBLIC_APP_URL="$base" CERT_DIR="$CERT_DIR" HF_HUB_OFFLINE=1 \
    exec uv run uvicorn app.main:app --host 127.0.0.1 --port "$API_PORT") >"$API_LOG" 2>&1 &
  API_PID=$!
  (cd "$REPO_ROOT" && exec npx vite) >"$WEB_LOG" 2>&1 &
  WEB_PID=$!
  echo "Starting the API and Vite. Logs: $API_LOG and $WEB_LOG"
  wait_until_ready || exit 1
  echo "Ready. Press Ctrl+C to stop."
  while kill -0 "$API_PID" 2>/dev/null && kill -0 "$WEB_PID" 2>/dev/null; do sleep 1; done
  echo "A server stopped. See $API_LOG and $WEB_LOG."
}

LAN_IP="$(detect_lan_ip)"
if [ -z "$LAN_IP" ]; then
  echo "No LAN IP found. Join the hotspot first, then run this again." >&2
  exit 1
fi
echo "LAN IP: $LAN_IP"

ensure_certificate "$LAN_IP"
export PUBLIC_APP_URL="https://$LAN_IP:$WEB_PORT"
print_banner "$LAN_IP"

if [ "$CHECK_ONLY" = true ]; then
  echo "Check only: servers not started."
  exit 0
fi
start_servers "$PUBLIC_APP_URL"
