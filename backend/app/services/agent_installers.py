from __future__ import annotations

import io
import tarfile
from pathlib import Path
from textwrap import dedent


UBUNTU_PACKAGE_FILES = [
    "device_agent.py",
    "requirements.txt",
    "device-monitor-agent.service",
    "install-agent.sh",
    "install-systemd.sh",
    "README.md",
]


def get_agent_payload_dir() -> Path:
    base_path = Path(__file__).resolve()
    candidate_paths = [
        base_path.parents[2] / "device-agent",
        base_path.parents[3] / "device-agent",
    ]

    for candidate in candidate_paths:
        if candidate.exists():
            return candidate

    raise FileNotFoundError("device-agent payload directory not found.")


def build_ubuntu_package_bytes() -> bytes:
    payload_dir = get_agent_payload_dir()
    archive_buffer = io.BytesIO()

    with tarfile.open(fileobj=archive_buffer, mode="w:gz") as archive:
        for file_name in UBUNTU_PACKAGE_FILES:
            file_path = payload_dir / file_name
            if not file_path.exists():
                raise FileNotFoundError(f"Missing device-agent payload file: {file_name}")

            file_bytes = file_path.read_bytes()
            info = tarfile.TarInfo(name=file_name)
            info.size = len(file_bytes)
            info.mtime = int(file_path.stat().st_mtime)
            archive.addfile(info, io.BytesIO(file_bytes))

    return archive_buffer.getvalue()


def build_ubuntu_install_script(default_server_url: str) -> str:
    normalized_server_url = default_server_url.rstrip("/")
    return dedent(
        f"""\
        #!/usr/bin/env bash
        set -euo pipefail

        DEFAULT_SERVER_URL="{normalized_server_url}"
        SERVER_URL="$DEFAULT_SERVER_URL"
        ENROLL_TOKEN=""
        DEVICE_NAME="$(hostname)"
        DEVICE_TYPE="ubuntu-server"
        SERVER_ROOM=""
        RACK_NUMBER=""
        RACK_POSITION=""
        REMARKS=""
        IPMI_HOST=""
        IPMI_PORT=""
        IPMI_USER=""
        IPMI_PASS=""

        while [[ $# -gt 0 ]]; do
          case "$1" in
            --server)
              SERVER_URL="$2"
              shift 2
              ;;
            --enroll-token)
              ENROLL_TOKEN="$2"
              shift 2
              ;;
            --device-name)
              DEVICE_NAME="$2"
              shift 2
              ;;
            --device-type)
              DEVICE_TYPE="$2"
              shift 2
              ;;
            --server-room)
              SERVER_ROOM="$2"
              shift 2
              ;;
            --rack-number)
              RACK_NUMBER="$2"
              shift 2
              ;;
            --rack-position)
              RACK_POSITION="$2"
              shift 2
              ;;
            --remarks)
              REMARKS="$2"
              shift 2
              ;;
            --ipmi-host)
              IPMI_HOST="$2"
              shift 2
              ;;
            --ipmi-port)
              IPMI_PORT="$2"
              shift 2
              ;;
            --ipmi-user)
              IPMI_USER="$2"
              shift 2
              ;;
            --ipmi-pass)
              IPMI_PASS="$2"
              shift 2
              ;;
            *)
              echo "Unknown option: $1" >&2
              exit 1
              ;;
          esac
        done

        if [[ "${{EUID:-$(id -u)}}" -ne 0 ]]; then
          echo "Run this installer with sudo." >&2
          echo "Example:" >&2
          echo "curl -fsSL $DEFAULT_SERVER_URL/agent/install/ubuntu.sh | sudo bash -s -- --enroll-token YOUR_TOKEN" >&2
          exit 1
        fi

        if [[ -z "$ENROLL_TOKEN" ]]; then
          echo "Missing required --enroll-token value." >&2
          exit 1
        fi

        if ! command -v curl >/dev/null 2>&1; then
          apt-get update
          apt-get install -y curl
        fi

        if ! command -v python3 >/dev/null 2>&1; then
          apt-get update
          apt-get install -y python3 python3-venv python3-pip
        fi

        WORK_DIR="$(mktemp -d)"
        cleanup() {{
          rm -rf "$WORK_DIR"
        }}
        trap cleanup EXIT

        IP_ADDRESS="$(hostname -I 2>/dev/null | awk '{{print $1}}')"

        if [[ -z "$IPMI_HOST" ]]; then
          TRY_IPMI_AUTO="n"
          if [[ -r /dev/tty ]]; then
            if read -r -p "[device-agent] Try IPMI auto-detect? [y/N]: " TRY_IPMI_AUTO </dev/tty; then
              TRY_IPMI_AUTO="${{TRY_IPMI_AUTO:-n}}"
            else
              TRY_IPMI_AUTO="n"
            fi
          fi

          if [[ "$TRY_IPMI_AUTO" =~ ^[Yy]$ ]]; then
            if ! command -v ipmitool >/dev/null 2>&1; then
              echo "[device-agent] ipmitool not found. Installing it for IPMI auto-detect..."
              if ! apt-get update >/dev/null 2>&1 || ! apt-get install -y ipmitool >/dev/null 2>&1; then
                echo "[device-agent] Could not install ipmitool. Continuing without IPMI host."
              fi
            fi

            if command -v ipmitool >/dev/null 2>&1; then
              for IPMI_CHANNEL in 1 2 3 4 8; do
                DETECTED_IPMI="$(ipmitool lan print "$IPMI_CHANNEL" 2>/dev/null | awk -F': +' '/^IP Address[^S]/ {{print $2; exit}}')"
                if [[ -n "$DETECTED_IPMI" && "$DETECTED_IPMI" != "0.0.0.0" ]]; then
                  IPMI_HOST="$DETECTED_IPMI"
                  echo "[device-agent] Auto-detected IPMI host on channel $IPMI_CHANNEL: $IPMI_HOST"
                  break
                fi
              done

              if [[ -z "$IPMI_HOST" ]]; then
                echo "[device-agent] No usable IPMI host was auto-detected. Enrollment will continue without IPMI host."
              fi
            fi
          else
            echo "[device-agent] Skipping IPMI auto-detect and continuing."
          fi
        fi

        OPERATING_SYSTEM="$(python3 - <<'PY'
        from pathlib import Path

        values = {{}}
        path = Path('/etc/os-release')
        if path.exists():
            for line in path.read_text(encoding='utf-8', errors='ignore').splitlines():
                if '=' not in line:
                    continue
                key, value = line.split('=', 1)
                values[key] = value.strip().strip('"').strip("'")

        print(values.get('PRETTY_NAME') or 'Linux')
        PY
        )"
        MODEL="$(uname -m)"

        python3 - "$SERVER_URL" "$ENROLL_TOKEN" "$DEVICE_NAME" "$DEVICE_TYPE" "$SERVER_ROOM" "$RACK_NUMBER" "$RACK_POSITION" "$REMARKS" "$IP_ADDRESS" "$OPERATING_SYSTEM" "$MODEL" "$IPMI_HOST" "$IPMI_PORT" "$IPMI_USER" "$IPMI_PASS" "$WORK_DIR/device-agent.env" <<'PY'
        import json
        import sys
        import urllib.error
        import urllib.request
        from pathlib import Path

        (
            server_url,
            enroll_token,
            device_name,
            device_type,
            server_room,
            rack_number,
            rack_position,
            remarks,
            ip_address,
            operating_system,
            model,
            ipmi_host,
            ipmi_port,
            ipmi_user,
            ipmi_pass,
            env_path,
        ) = sys.argv[1:]

        payload = {{
            "enrollment_token": enroll_token,
            "device_name": device_name,
            "device_type": device_type,
            "server_room": server_room or None,
            "rack_number": rack_number or None,
            "rack_position": rack_position or None,
            "remarks": remarks or None,
            "ip_address": ip_address or None,
            "operating_system": operating_system or None,
            "model": model or None,
            "ipmi_host": ipmi_host or None,
            "ipmi_port": ipmi_port or None,
            "ipmi_user": ipmi_user or None,
            "ipmi_pass": ipmi_pass or None,
        }}

        request = urllib.request.Request(
            f"{{server_url.rstrip('/')}}/agent/enroll",
            data=json.dumps(payload).encode("utf-8"),
            method="POST",
            headers={{"Content-Type": "application/json"}},
        )

        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                body = json.loads(response.read().decode("utf-8") or "{{}}")
        except urllib.error.HTTPError as error:
            detail = error.read().decode("utf-8", errors="ignore")
            raise SystemExit(f"Enrollment failed: {{error.code}} {{detail}}") from error
        except urllib.error.URLError as error:
            raise SystemExit(f"Enrollment failed: {{error.reason}}") from error

        env_lines = [
            f"DEVICE_AGENT_URL={{server_url.rstrip('/')}}",
            f"DEVICE_ID={{body['device_id']}}",
            f"DEVICE_TOKEN={{body['agent_token']}}",
            f"DEVICE_NAME={{body.get('device_name') or device_name}}",
            f"DEVICE_TYPE={{device_type or 'ubuntu-server'}}",
        ]

        optional_fields = {{
            "SERVER_ROOM": server_room,
            "RACK_NUMBER": rack_number,
            "RACK_POSITION": rack_position,
        }}
        for key, value in optional_fields.items():
            if value:
                env_lines.append(f"{{key}}={{value}}")

        env_lines.append("HEARTBEAT_INTERVAL=20")
        env_lines.append("COMMAND_POLL_INTERVAL=8")
        env_lines.append("PROCESS_SNAPSHOT_LIMIT=15")
        env_lines.append("USER_ACTIVITY_SNAPSHOT_LIMIT=30")
        env_lines.append("ENABLE_FULL_ACTIVITY_AUDIT=1")
        env_lines.append("AUDIT_LOG_PATH=/var/log/audit/audit.log")
        Path(env_path).write_text("\\n".join(env_lines) + "\\n", encoding="utf-8")
        print(f"Enrolled {{body['device_name']}} as device #{{body['device_id']}}")
        PY

        curl -fsSL "$SERVER_URL/agent/install/ubuntu-package.tar.gz" -o "$WORK_DIR/ubuntu-agent-package.tar.gz"
        tar -xzf "$WORK_DIR/ubuntu-agent-package.tar.gz" -C "$WORK_DIR"
        chmod +x "$WORK_DIR/install-agent.sh"
        (
          cd "$WORK_DIR"
          ./install-agent.sh
        )

        echo "Ubuntu device agent installation completed for $DEVICE_NAME."
        """
    )


def quote_env_value(value: str) -> str:
    escaped = value.replace("\\", "\\\\").replace('"', '\\"')
    return f'"{escaped}"'


def build_device_ubuntu_install_script(
    server_url: str,
    *,
    device_id: int,
    device_token: str,
    device_name: str,
    process_snapshot_limit: int = 15,
    device_type: str = "ubuntu-server",
) -> str:
    normalized_server_url = server_url.rstrip("/")
    snapshot_limit = max(0, min(25, process_snapshot_limit))

    env_lines = [
        f"DEVICE_AGENT_URL={quote_env_value(normalized_server_url)}",
        f'DEVICE_ID="{device_id}"',
        f"DEVICE_TOKEN={quote_env_value(device_token)}",
        f"DEVICE_NAME={quote_env_value(device_name)}",
        f"DEVICE_TYPE={quote_env_value(device_type)}",
        'HEARTBEAT_INTERVAL="20"',
        'COMMAND_POLL_INTERVAL="8"',
        f'PROCESS_SNAPSHOT_LIMIT="{snapshot_limit}"',
        'USER_ACTIVITY_SNAPSHOT_LIMIT="30"',
        'ENABLE_FULL_ACTIVITY_AUDIT="1"',
        'AUDIT_LOG_PATH="/var/log/audit/audit.log"',
    ]
    env_file_content = "\n".join(env_lines)

    return dedent(
        f"""\
        #!/usr/bin/env bash
        set -euo pipefail

        SERVER_URL="{normalized_server_url}"
        DEVICE_NAME={quote_env_value(device_name)}

        if [[ "${{EUID:-$(id -u)}}" -ne 0 ]]; then
          echo "Run this installer with sudo." >&2
          echo "Example:" >&2
          echo "curl -fsSL $SERVER_URL/agent/install/device-ubuntu.sh?... | sudo bash" >&2
          exit 1
        fi

        if ! command -v curl >/dev/null 2>&1; then
          apt-get update
          apt-get install -y curl
        fi

        if ! command -v python3 >/dev/null 2>&1; then
          apt-get update
          apt-get install -y python3 python3-venv python3-pip
        fi

        WORK_DIR="$(mktemp -d)"
        cleanup() {{
          rm -rf "$WORK_DIR"
        }}
        trap cleanup EXIT

        curl -fsSL "$SERVER_URL/agent/install/ubuntu-package.tar.gz" -o "$WORK_DIR/ubuntu-agent-package.tar.gz"
        tar -xzf "$WORK_DIR/ubuntu-agent-package.tar.gz" -C "$WORK_DIR"

        cat > "$WORK_DIR/device-agent.env" <<'EOF'
        {env_file_content}
        EOF

        chmod +x "$WORK_DIR/install-agent.sh"
        (
          cd "$WORK_DIR"
          ./install-agent.sh
        )

        echo "Ubuntu device agent installation completed for $DEVICE_NAME."
        """
    )
