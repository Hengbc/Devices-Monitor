from __future__ import annotations

import argparse
import csv
import subprocess
import tempfile
from pathlib import Path


SOURCE_FILES = [
    "device_agent.py",
    "requirements.txt",
    "device-monitor-agent.service",
    "install-agent.sh",
]
SSH_OPTIONS = [
    "-o",
    "StrictHostKeyChecking=accept-new",
]


def build_env_text(row: dict[str, str], backend_url: str) -> str:
    lines = [
        f"DEVICE_AGENT_URL={backend_url}",
        f"DEVICE_ID={row['device_id'].strip()}",
        f"DEVICE_TOKEN={row['agent_token'].strip()}",
        f"DEVICE_NAME={row['device_name'].strip()}",
        f"DEVICE_TYPE={row.get('device_type', 'ubuntu-server').strip() or 'ubuntu-server'}",
        f"SERVER_ROOM={row.get('server_room', '').strip()}",
        f"RACK_NUMBER={row.get('rack_number', '').strip()}",
        f"RACK_POSITION={row.get('rack_position', '').strip()}",
        "HEARTBEAT_INTERVAL=20",
        "COMMAND_POLL_INTERVAL=8",
        "PROCESS_SNAPSHOT_LIMIT=15",
    ]
    return "\n".join(lines) + "\n"


def run_command(command: list[str], dry_run: bool) -> None:
    print(" ".join(command))
    if not dry_run:
        subprocess.run(command, check=True)


def deploy_row(row: dict[str, str], backend_url: str, source_dir: Path, dry_run: bool) -> None:
    host = row["host"].strip()
    ssh_user = row["ssh_user"].strip()
    remote = f"{ssh_user}@{host}"
    remote_tmp = "/tmp/device-monitor-agent-rollout"

    run_command(["ssh", *SSH_OPTIONS, remote, f"mkdir -p {remote_tmp}"], dry_run)

    for file_name in SOURCE_FILES:
        run_command(
            [
                "scp",
                *SSH_OPTIONS,
                str(source_dir / file_name),
                f"{remote}:{remote_tmp}/{file_name}",
            ],
            dry_run,
        )

    with tempfile.NamedTemporaryFile("w", suffix=".env", delete=False, encoding="utf-8") as handle:
        handle.write(build_env_text(row, backend_url))
        env_path = Path(handle.name)

    try:
        run_command(
            ["scp", *SSH_OPTIONS, str(env_path), f"{remote}:{remote_tmp}/device-agent.env"],
            dry_run,
        )
        remote_install_command = (
            f"chmod +x {remote_tmp}/install-agent.sh "
            f"&& cd {remote_tmp} "
            f"&& ./install-agent.sh"
        )
        run_command(["ssh", "-tt", *SSH_OPTIONS, remote, remote_install_command], dry_run)
    finally:
        env_path.unlink(missing_ok=True)


def main() -> int:
    parser = argparse.ArgumentParser(description="Deploy the Ubuntu agent to many hosts over SSH.")
    parser.add_argument("csv_path", type=Path, help="CSV with host,ssh_user,device_name,device_id,agent_token")
    parser.add_argument(
        "--backend-url",
        required=True,
        help="Backend URL, for example http://10.0.0.5:8000",
    )
    parser.add_argument(
        "--source-dir",
        type=Path,
        default=Path(__file__).resolve().parent,
        help="Folder containing the device-agent files.",
    )
    parser.add_argument("--dry-run", action="store_true", help="Print commands without executing them.")
    args = parser.parse_args()

    with args.csv_path.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        for row in reader:
            if not row.get("host") or not row.get("ssh_user"):
                continue
            deploy_row(row, args.backend_url, args.source_dir, args.dry_run)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
