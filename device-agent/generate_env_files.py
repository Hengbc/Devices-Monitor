from __future__ import annotations

import argparse
import csv
from pathlib import Path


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


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate per-device env files from a rollout CSV.")
    parser.add_argument("csv_path", type=Path, help="CSV with host,ssh_user,device_name,device_id,agent_token columns.")
    parser.add_argument(
        "--backend-url",
        required=True,
        help="Backend URL the agents should send to, for example http://10.0.0.5:8000",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=Path("generated-envs"),
        help="Directory to write the .env files into.",
    )
    args = parser.parse_args()

    args.output_dir.mkdir(parents=True, exist_ok=True)

    with args.csv_path.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        for row in reader:
            device_name = row.get("device_name", "").strip()
            device_id = row.get("device_id", "").strip()
            agent_token = row.get("agent_token", "").strip()
            if not device_name or not device_id or not agent_token:
                continue

            env_path = args.output_dir / f"{device_name}.env"
            env_path.write_text(build_env_text(row, args.backend_url), encoding="utf-8")
            print(f"wrote {env_path}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
