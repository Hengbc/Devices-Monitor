#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="/opt/device-monitor-agent"
ENV_DIR="/etc/device-monitor-agent"
SERVICE_NAME="device-monitor-agent.service"
LOCAL_ENV_FILE="$SCRIPT_DIR/device-agent.env"
FALLBACK_ENV_FILE="$SCRIPT_DIR/device-agent.env.example"

log() {
  printf '[device-agent] %s\n' "$1"
}

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
  exec sudo bash "$SCRIPT_DIR/install-agent.sh" "$@"
fi

if ! command -v python3 >/dev/null 2>&1; then
  echo "python3 is required to install the device agent." >&2
  exit 1
fi

if [[ ! -f "$SCRIPT_DIR/device_agent.py" || ! -f "$SCRIPT_DIR/requirements.txt" || ! -f "$SCRIPT_DIR/device-monitor-agent.service" ]]; then
  echo "The installer folder is missing one or more required files." >&2
  exit 1
fi

mkdir -p "$APP_DIR" "$ENV_DIR"
cp "$SCRIPT_DIR/device_agent.py" "$APP_DIR/device_agent.py"
cp "$SCRIPT_DIR/requirements.txt" "$APP_DIR/requirements.txt"
cp "$SCRIPT_DIR/device-monitor-agent.service" "/etc/systemd/system/$SERVICE_NAME"

if [[ -f "$LOCAL_ENV_FILE" ]]; then
  cp "$LOCAL_ENV_FILE" "$ENV_DIR/device-agent.env"
elif [[ ! -f "$ENV_DIR/device-agent.env" && -f "$FALLBACK_ENV_FILE" ]]; then
  cp "$FALLBACK_ENV_FILE" "$ENV_DIR/device-agent.env"
fi

if [[ ! -f "$ENV_DIR/device-agent.env" ]]; then
  echo "Missing device-agent.env. Put it next to install-agent.sh or create /etc/device-monitor-agent/device-agent.env first." >&2
  exit 1
fi

log "Creating Python virtual environment"
python3 -m venv "$APP_DIR/.venv"
"$APP_DIR/.venv/bin/pip" install --upgrade pip
"$APP_DIR/.venv/bin/pip" install -r "$APP_DIR/requirements.txt"

log "Enabling and restarting $SERVICE_NAME"
systemctl daemon-reload
systemctl enable "$SERVICE_NAME"
systemctl restart "$SERVICE_NAME"

log "Installation complete"
systemctl --no-pager --full status "$SERVICE_NAME" || true
