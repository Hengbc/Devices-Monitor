#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="/opt/device-monitor-agent"
ENV_DIR="/etc/device-monitor-agent"
STATE_DIR="/var/lib/device-monitor-agent"
SERVICE_NAME="device-monitor-agent.service"
LOCAL_ENV_FILE="$SCRIPT_DIR/device-agent.env"
FALLBACK_ENV_FILE="$SCRIPT_DIR/device-agent.env.example"
AUDIT_RULES_FILE="/etc/audit/rules.d/device-monitor.rules"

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

mkdir -p "$APP_DIR" "$ENV_DIR" "$STATE_DIR"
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

set -a
# shellcheck disable=SC1090
source "$ENV_DIR/device-agent.env"
set +a

setup_full_activity_audit() {
  if [[ "${ENABLE_FULL_ACTIVITY_AUDIT:-1}" != "1" ]]; then
    log "Full activity audit is disabled in device-agent.env"
    return
  fi

  if ! command -v auditctl >/dev/null 2>&1; then
    log "Installing auditd for full activity monitoring"
    if ! apt-get update >/dev/null 2>&1 || ! apt-get install -y auditd >/dev/null 2>&1; then
      log "Could not install auditd. The agent will continue with standard activity monitoring only."
      return
    fi
  fi

  mkdir -p "$(dirname "$AUDIT_RULES_FILE")"
  cat > "$AUDIT_RULES_FILE" <<'EOF'
-a always,exit -F arch=b64 -S execve -F auid>=1000 -F auid!=4294967295 -k device-monitor-exec
-a always,exit -F arch=b32 -S execve -F auid>=1000 -F auid!=4294967295 -k device-monitor-exec
-w /etc -p wa -k device-monitor-file-etc
-w /home -p wa -k device-monitor-file-home
-w /opt -p wa -k device-monitor-file-opt
EOF

  if command -v augenrules >/dev/null 2>&1; then
    augenrules --load >/dev/null 2>&1 || true
  fi

  systemctl enable auditd >/dev/null 2>&1 || true
  systemctl restart auditd >/dev/null 2>&1 || service auditd restart >/dev/null 2>&1 || true
  log "Configured auditd rules for command and file activity monitoring"
}

log "Creating Python virtual environment"
python3 -m venv "$APP_DIR/.venv"
"$APP_DIR/.venv/bin/pip" install --upgrade pip
"$APP_DIR/.venv/bin/pip" install -r "$APP_DIR/requirements.txt"

setup_full_activity_audit

log "Enabling and restarting $SERVICE_NAME"
systemctl daemon-reload
systemctl enable "$SERVICE_NAME"
systemctl restart "$SERVICE_NAME"

log "Installation complete"
systemctl --no-pager --full status "$SERVICE_NAME" || true
