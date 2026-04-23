from __future__ import annotations

import argparse
import csv
import re
import shutil
from pathlib import Path


PACKAGE_FILES = [
    "device_agent.py",
    "requirements.txt",
    "device-monitor-agent.service",
    "install-agent.sh",
    "install-systemd.sh",
    "README.md",
]


def sanitize_name(value: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "-", value.strip())
    return cleaned.strip("-") or "device"


def build_env_text(row: dict[str, str], backend_url: str) -> str:
    lines = [
        f"DEVICE_AGENT_URL={backend_url}",
        f"DEVICE_ID={row['device_id'].strip()}",
        f"DEVICE_TOKEN={row['agent_token'].strip()}",
        f"DEVICE_NAME={row['device_name'].strip()}",
        f"DEVICE_TYPE={row.get('device_type', 'ubuntu-server').strip() or 'ubuntu-server'}",
    ]

    optional_fields = {
        "SERVER_ROOM": row.get("server_room", "").strip(),
        "RACK_NUMBER": row.get("rack_number", "").strip(),
        "RACK_POSITION": row.get("rack_position", "").strip(),
    }
    for key, value in optional_fields.items():
        if value:
            lines.append(f"{key}={value}")

    lines.append("HEARTBEAT_INTERVAL=20")
    lines.append("COMMAND_POLL_INTERVAL=8")
    lines.append("PROCESS_SNAPSHOT_LIMIT=15")
    return "\n".join(lines) + "\n"


def copy_package_files(source_dir: Path, target_dir: Path) -> None:
    for file_name in PACKAGE_FILES:
        shutil.copy2(source_dir / file_name, target_dir / file_name)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Generate one-folder Ubuntu agent packages from a rollout CSV.",
    )
    parser.add_argument(
        "csv_path",
        type=Path,
        help="CSV with device_name,device_id,agent_token and optional host/device_type/rack fields.",
    )
    parser.add_argument(
        "--backend-url",
        required=True,
        help="Backend URL the agents should send to, for example http://100.100.0.140:8000",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=Path("ubuntu-agent-packages"),
        help="Directory to write the per-device package folders into.",
    )
    args = parser.parse_args()

    source_dir = Path(__file__).resolve().parent
    args.output_dir.mkdir(parents=True, exist_ok=True)

    with args.csv_path.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        for row in reader:
            device_name = row.get("device_name", "").strip()
            device_id = row.get("device_id", "").strip()
            agent_token = row.get("agent_token", "").strip()
            if not device_name or not device_id or not agent_token:
                continue

            package_dir = args.output_dir / sanitize_name(device_name)
            package_dir.mkdir(parents=True, exist_ok=True)
            copy_package_files(source_dir, package_dir)
            (package_dir / "device-agent.env").write_text(
                build_env_text(row, args.backend_url),
                encoding="utf-8",
            )
            print(f"wrote {package_dir}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
