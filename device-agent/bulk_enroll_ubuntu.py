from __future__ import annotations

import argparse
import subprocess
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass
from pathlib import Path
from textwrap import dedent


SSH_OPTIONS = [
    "-o",
    "BatchMode=yes",
    "-o",
    "StrictHostKeyChecking=accept-new",
    "-o",
    "ConnectTimeout=10",
]


@dataclass(frozen=True)
class HostTarget:
    host: str
    ssh_user: str

    @property
    def remote(self) -> str:
        return f"{self.ssh_user}@{self.host}"


@dataclass(frozen=True)
class EnrollmentResult:
    target: HostTarget
    success: bool
    return_code: int
    output: str


def parse_host_line(line: str, default_ssh_user: str | None) -> HostTarget | None:
    normalized = line.strip()
    if not normalized or normalized.startswith("#"):
        return None

    normalized = normalized.split("#", 1)[0].strip()
    if not normalized:
        return None

    host = ""
    ssh_user = ""

    if "," in normalized:
        host, ssh_user = [part.strip() for part in normalized.split(",", 1)]
    else:
        parts = normalized.split()
        if len(parts) == 1:
            host = parts[0]
            ssh_user = default_ssh_user or ""
        elif len(parts) >= 2:
            host = parts[0].strip()
            ssh_user = parts[1].strip()

    if not host:
        return None

    if not ssh_user:
        raise ValueError(
            f"Missing SSH user for host '{host}'. Pass --ssh-user or add it per line.",
        )

    return HostTarget(host=host, ssh_user=ssh_user)


def load_targets(hosts_path: Path, default_ssh_user: str | None) -> list[HostTarget]:
    targets: list[HostTarget] = []

    with hosts_path.open("r", encoding="utf-8") as handle:
        for line_number, line in enumerate(handle, start=1):
            try:
                target = parse_host_line(line, default_ssh_user)
            except ValueError as error:
                raise ValueError(f"{hosts_path}:{line_number}: {error}") from error
            if target is not None:
                targets.append(target)

    if not targets:
        raise ValueError("No hosts found. Add one host per line to the hosts file.")

    return targets


def build_remote_script(args: argparse.Namespace) -> str:
    install_args: list[str] = []
    option_pairs = [
        ("--enroll-token", args.enroll_token),
        ("--device-type", args.device_type),
        ("--server-room", args.server_room),
        ("--rack-number", args.rack_number),
        ("--rack-position", args.rack_position),
        ("--remarks", args.remarks),
    ]

    for flag, value in option_pairs:
        if value:
            install_args.append(f"INSTALL_ARGS+=({flag} {value!r})")

    joined_install_args = "\n".join(install_args)

    return dedent(
        f"""\
        set -euo pipefail

        SERVER_URL={args.server_url.rstrip('/')!r}
        INSTALLER_URL="$SERVER_URL/agent/install/ubuntu.sh"
        INSTALL_ARGS=()
        {joined_install_args}

        if command -v curl >/dev/null 2>&1; then
          curl -fsSL "$INSTALLER_URL" | sudo -n bash -s -- "${{INSTALL_ARGS[@]}}"
        elif command -v wget >/dev/null 2>&1; then
          wget -qO- "$INSTALLER_URL" | sudo -n bash -s -- "${{INSTALL_ARGS[@]}}"
        else
          sudo -n apt-get update >/dev/null
          sudo -n apt-get install -y curl >/dev/null
          curl -fsSL "$INSTALLER_URL" | sudo -n bash -s -- "${{INSTALL_ARGS[@]}}"
        fi
        """,
    )


def build_ssh_command(
    target: HostTarget,
    identity_file: Path | None,
    port: int,
) -> list[str]:
    command = ["ssh", "-tt", *SSH_OPTIONS]
    if identity_file is not None:
        command.extend(["-i", str(identity_file)])
    if port != 22:
        command.extend(["-p", str(port)])
    command.extend([target.remote, "bash", "-s"])
    return command


def run_target(
    target: HostTarget,
    remote_script: str,
    identity_file: Path | None,
    port: int,
    dry_run: bool,
) -> EnrollmentResult:
    command = build_ssh_command(target, identity_file, port)
    printable_command = f"{' '.join(command)} <<'EOF'\n{remote_script}\nEOF"

    if dry_run:
        return EnrollmentResult(
            target=target,
            success=True,
            return_code=0,
            output=printable_command,
        )

    completed = subprocess.run(
        command,
        input=remote_script,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    output = (completed.stdout or "") + (completed.stderr or "")
    return EnrollmentResult(
        target=target,
        success=completed.returncode == 0,
        return_code=completed.returncode,
        output=output.strip(),
    )


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Enroll many Ubuntu devices in parallel over SSH using one shared enrollment token.",
    )
    parser.add_argument(
        "hosts_path",
        type=Path,
        help="Text file with one host per line. Format: host or host,ssh_user or host ssh_user",
    )
    parser.add_argument(
        "--server-url",
        required=True,
        help="Backend URL, for example http://100.100.0.140:8000",
    )
    parser.add_argument(
        "--enroll-token",
        required=True,
        help="Shared enrollment token from Settings -> Ubuntu enrollment.",
    )
    parser.add_argument(
        "--ssh-user",
        help="Default SSH username for all hosts when the hosts file does not specify one.",
    )
    parser.add_argument(
        "--workers",
        type=int,
        default=10,
        help="How many hosts to process in parallel. Default: 10",
    )
    parser.add_argument(
        "--identity-file",
        type=Path,
        help="SSH private key to use, for example ~/.ssh/id_ed25519",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=22,
        help="SSH port. Default: 22",
    )
    parser.add_argument(
        "--device-type",
        default="ubuntu-server",
        help="Device type passed into self-enrollment. Default: ubuntu-server",
    )
    parser.add_argument("--server-room", help="Optional server room applied to all enrolled hosts.")
    parser.add_argument("--rack-number", help="Optional rack number applied to all enrolled hosts.")
    parser.add_argument(
        "--rack-position",
        help="Optional rack position applied to all enrolled hosts.",
    )
    parser.add_argument("--remarks", help="Optional remarks applied to all enrolled hosts.")
    parser.add_argument("--dry-run", action="store_true", help="Print the SSH commands without executing them.")
    args = parser.parse_args()

    if args.workers < 1:
        raise SystemExit("--workers must be at least 1.")

    targets = load_targets(args.hosts_path, args.ssh_user)
    remote_script = build_remote_script(args)

    if args.dry_run:
        for target in targets:
            result = run_target(
                target=target,
                remote_script=remote_script,
                identity_file=args.identity_file,
                port=args.port,
                dry_run=True,
            )
            print(result.output)
        return 0

    successes = 0
    failures: list[EnrollmentResult] = []
    total = len(targets)

    print(f"Starting parallel Ubuntu enrollment for {total} hosts with {args.workers} workers.")
    print("This mode expects SSH keys and passwordless sudo on the target devices.")

    with ThreadPoolExecutor(max_workers=min(args.workers, total)) as executor:
        future_map = {
            executor.submit(
                run_target,
                target=target,
                remote_script=remote_script,
                identity_file=args.identity_file,
                port=args.port,
                dry_run=False,
            ): target
            for target in targets
        }

        for future in as_completed(future_map):
            result = future.result()
            if result.success:
                successes += 1
                print(f"[ok] {result.target.remote}")
                continue

            failures.append(result)
            print(f"[fail] {result.target.remote} (exit {result.return_code})")

    print()
    print(f"Finished: {successes} succeeded, {len(failures)} failed, {total} total.")

    if failures:
        print()
        print("Failed hosts:")
        for result in failures:
            print(f"- {result.target.remote}")
            if result.output:
                last_lines = "\n".join(result.output.splitlines()[-6:])
                print(last_lines)
                print()
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
