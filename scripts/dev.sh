#!/usr/bin/env bash
# Start Mappa on the laptop: FastAPI on 127.0.0.1:8000 and Vite (HTTPS) on 0.0.0.0:5173.
#
#   ./scripts/dev.sh           join the Wi-Fi first; Ctrl+C stops both servers
#   ./scripts/dev.sh --check   do the IP and certificate steps and print the URLs, start nothing
#
# The API is supervised on its own: if it dies it is restarted and Vite keeps running.
# If Vite dies, everything stops.
#
# Vite runs with hot reload OFF (MAPPA_HOT_RELOAD=off): after a restart, Vite's page client would
# reload the open page and wipe the laptop's live session. Edit code, then reload by hand.
# Set MAPPA_HOT_RELOAD=on before running this script to get hot reload back.
#
# Overrides (used by the tests): LAN_IP_COMMAND, MAKE_CERT_COMMAND, CERT_DIR, MAPPA_LOG_DIR,
# API_COMMAND, WEB_COMMAND, READY_CHECK_COMMAND, RESTART_DELAY_SECONDS, POLL_SECONDS,
# MAX_API_RESTARTS, RESTART_WINDOW_SECONDS.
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
POLL_SECONDS="${POLL_SECONDS:-1}"
RESTART_DELAY_SECONDS="${RESTART_DELAY_SECONDS:-2}"
MAX_API_RESTARTS="${MAX_API_RESTARTS:-5}"
RESTART_WINDOW_SECONDS="${RESTART_WINDOW_SECONDS:-60}"
API_COMMAND="${API_COMMAND:-cd \"$REPO_ROOT/server\" && exec uv run uvicorn app.main:app --host 127.0.0.1 --port $API_PORT}"
WEB_COMMAND="${WEB_COMMAND:-cd \"$REPO_ROOT\" && exec npx vite}"
READY_CHECK_COMMAND="${READY_CHECK_COMMAND:-curl -ks https://localhost:$WEB_PORT/api/health >/dev/null 2>&1}"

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
  until bash -c "$READY_CHECK_COMMAND"; do
    kill -0 "$API_PID" 2>/dev/null || { echo "The API stopped. Last log lines:"; tail -n 20 "$API_LOG"; return 1; }
    kill -0 "$WEB_PID" 2>/dev/null || { echo "Vite stopped. Last log lines:"; tail -n 20 "$WEB_LOG"; return 1; }
    waited=$((waited + 1))
    [ "$waited" -ge "$READY_WAIT_SECONDS" ] && { echo "Not ready after ${READY_WAIT_SECONDS}s. See $API_LOG and $WEB_LOG."; return 1; }
    sleep "$POLL_SECONDS"
  done
}

start_api() {
  (PUBLIC_APP_URL="$PUBLIC_APP_URL" CERT_DIR="$CERT_DIR" HF_HUB_OFFLINE=1 exec bash -c "$API_COMMAND") >>"$API_LOG" 2>&1 &
  API_PID=$!
}

# Restart times (epoch seconds) inside the current window. Read by allow_api_restart.
API_RESTART_TIMES=()

allow_api_restart() {
  local now recent=() t
  now="$(date +%s)"
  for t in ${API_RESTART_TIMES[@]+"${API_RESTART_TIMES[@]}"}; do
    [ $((now - t)) -lt "$RESTART_WINDOW_SECONDS" ] && recent+=("$t")
  done
  API_RESTART_TIMES=(${recent[@]+"${recent[@]}"})
  [ "${#API_RESTART_TIMES[@]}" -ge "$MAX_API_RESTARTS" ] && return 1
  API_RESTART_TIMES+=("$now")
}

# Called when the API process has exited. Restarts it, or gives up after too many crashes.
# API_GAVE_UP stays true once it has given up, so the message prints once.
API_GAVE_UP=false
restart_api_if_allowed() {
  if allow_api_restart; then
    echo "API stopped; restarting in $RESTART_DELAY_SECONDS s (see $API_LOG)."
    sleep "$RESTART_DELAY_SECONDS"
    start_api
  else
    echo "API stopped $MAX_API_RESTARTS times within ${RESTART_WINDOW_SECONDS}s; giving up on restarting it."
    echo "Vite is still running, so the page and video stay up. Fix the cause (see $API_LOG), then run this script again."
    API_GAVE_UP=true
  fi
}

supervise_servers() {
  while kill -0 "$WEB_PID" 2>/dev/null; do
    if [ "$API_GAVE_UP" = false ] && ! kill -0 "$API_PID" 2>/dev/null; then
      restart_api_if_allowed
    fi
    sleep "$POLL_SECONDS"
  done
  echo "Vite stopped. See $WEB_LOG. Stopping everything."
}

start_servers() {
  local base="$1"
  trap stop_servers EXIT INT TERM
  : >"$API_LOG"
  start_api
  (MAPPA_HOT_RELOAD="${MAPPA_HOT_RELOAD:-off}" exec bash -c "$WEB_COMMAND") >"$WEB_LOG" 2>&1 &
  WEB_PID=$!
  echo "Starting the API and Vite. Logs: $API_LOG and $WEB_LOG"
  wait_until_ready || exit 1
  echo "Ready. Press Ctrl+C to stop."
  supervise_servers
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
