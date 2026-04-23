from __future__ import annotations

import json
import os
import platform
import re
import shlex
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

import psutil
import shutil

try:
    import pwd
except ImportError:  # pragma: no cover - not available on Windows
    pwd = None


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def bytes_to_human(value: int | float) -> str:
    size = max(float(value), 0.0)
    units = ("B", "KB", "MB", "GB", "TB", "PB")
    for unit in units:
        if size < 1024 or unit == units[-1]:
            precision = 0 if unit == "B" else 1
            return f"{size:.{precision}f} {unit}"
        size /= 1024
    return f"{size:.1f} PB"


def resolve_local_ip() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.connect(("8.8.8.8", 80))
            return sock.getsockname()[0]
    except OSError:
        return "127.0.0.1"


def resolve_mac_address() -> str:
    mac = f"{uuid_getnode():012x}"
    return ":".join(mac[index : index + 2] for index in range(0, 12, 2))


def uuid_getnode() -> int:
    import uuid

    return uuid.getnode()


def log(message: str) -> None:
    print(f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] {message}", flush=True)


def parse_os_release(path: Path) -> dict[str, str]:
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except OSError:
        return {}

    values: dict[str, str] = {}
    for raw_line in lines:
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue

        key, value = line.split("=", 1)
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in {'"', "'"}:
            value = value[1:-1]
        values[key.strip()] = value

    return values


def truncate_text(value: str, max_length: int) -> str:
    return value[:max_length].strip()


def normalize_path_for_compare(value: str | Path | None) -> str | None:
    normalized = normalize_journal_value(value)
    if not normalized:
        return None

    normalized = normalized.replace("\\", "/")
    if len(normalized) > 1:
        normalized = normalized.rstrip("/")
    return normalized or "/"


def normalize_whitespace(value: str) -> str:
    return " ".join(value.split())


def env_flag(name: str, default: bool) -> bool:
    raw_value = os.getenv(name)
    if raw_value is None:
        return default
    return raw_value.strip().lower() in {"1", "true", "yes", "y", "on"}


SSH_ACCEPT_PATTERN = re.compile(
    r"Accepted (?P<method>\S+) for (?P<username>\S+) from (?P<source_ip>\S+)",
    re.IGNORECASE,
)
SSH_FAILURE_PATTERN = re.compile(
    r"Failed \S+ for (?:invalid user )?(?P<username>\S+) from (?P<source_ip>\S+)",
    re.IGNORECASE,
)
SUDO_COMMAND_PATTERN = re.compile(
    r"^(?P<username>[^:]+)\s*:\s*TTY=(?P<terminal>[^;]+)\s*;.*?COMMAND=(?P<command>.+)$",
    re.IGNORECASE,
)
SU_SESSION_PATTERN = re.compile(
    r"session opened for user (?P<username>\S+) by (?P<actor>.+)$",
    re.IGNORECASE,
)
SESSION_OPEN_PATTERN = re.compile(r"session opened for user (?P<username>\S+)", re.IGNORECASE)
SESSION_CLOSE_PATTERN = re.compile(r"session closed for user (?P<username>\S+)", re.IGNORECASE)
LOGIND_SESSION_PATTERN = re.compile(r"New session \S+ of user (?P<username>\S+)", re.IGNORECASE)
AUDIT_LOG_LINE_PATTERN = re.compile(
    r"^type=(?P<record_type>\w+)\s+msg=audit\((?P<timestamp>[^:]+):(?P<event_id>\d+)\):\s*(?P<data>.*)$"
)


def normalize_journal_value(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, list) and value:
        value = value[0]
    text = str(value).strip()
    return text or None


def journal_timestamp_to_iso(value: Any) -> str:
    try:
        microseconds = int(str(value).strip())
    except (TypeError, ValueError, AttributeError):
        return utc_now_iso()

    return datetime.fromtimestamp(microseconds / 1_000_000, tz=timezone.utc).isoformat()


def parse_journal_activity(entry: dict[str, Any]) -> dict[str, Any] | None:
    identifier = (
        normalize_journal_value(entry.get("SYSLOG_IDENTIFIER"))
        or normalize_journal_value(entry.get("_COMM"))
        or ""
    ).lower()
    message = normalize_whitespace(normalize_journal_value(entry.get("MESSAGE")) or "")
    if not message:
        return None

    timestamp = journal_timestamp_to_iso(entry.get("__REALTIME_TIMESTAMP"))

    sudo_match = SUDO_COMMAND_PATTERN.match(message)
    if identifier == "sudo" and sudo_match:
        command = truncate_text(normalize_whitespace(sudo_match.group("command")), 320)
        username = normalize_whitespace(sudo_match.group("username"))
        return {
            "activity_type": "sudo",
            "message": truncate_text(f"Sudo command executed: {command}", 500),
            "username": username,
            "terminal": normalize_whitespace(sudo_match.group("terminal")),
            "timestamp": timestamp,
        }

    ssh_accept_match = SSH_ACCEPT_PATTERN.search(message)
    if identifier == "sshd" and ssh_accept_match:
        username = ssh_accept_match.group("username")
        source_ip = ssh_accept_match.group("source_ip")
        return {
            "activity_type": "login",
            "message": truncate_text(message, 500),
            "username": username,
            "source_ip": source_ip,
            "timestamp": timestamp,
        }

    ssh_failure_match = SSH_FAILURE_PATTERN.search(message)
    if identifier == "sshd" and ssh_failure_match:
        username = ssh_failure_match.group("username")
        source_ip = ssh_failure_match.group("source_ip")
        return {
            "activity_type": "auth_failure",
            "message": truncate_text(message, 500),
            "username": username,
            "source_ip": source_ip,
            "timestamp": timestamp,
        }

    if identifier == "su":
        su_match = SU_SESSION_PATTERN.search(message)
        if su_match:
            return {
                "activity_type": "user_switch",
                "message": truncate_text(message, 500),
                "username": su_match.group("username"),
                "timestamp": timestamp,
            }

    if identifier in {"login", "systemd-logind"}:
        logind_match = LOGIND_SESSION_PATTERN.search(message)
        if logind_match:
            return {
                "activity_type": "login",
                "message": truncate_text(message, 500),
                "username": logind_match.group("username"),
                "timestamp": timestamp,
            }

    if identifier in {"login", "systemd-logind", "sshd"}:
        session_open_match = SESSION_OPEN_PATTERN.search(message)
        if session_open_match:
            return {
                "activity_type": "session_open",
                "message": truncate_text(message, 500),
                "username": session_open_match.group("username"),
                "timestamp": timestamp,
            }

        session_close_match = SESSION_CLOSE_PATTERN.search(message)
        if session_close_match:
            return {
                "activity_type": "session_close",
                "message": truncate_text(message, 500),
                "username": session_close_match.group("username"),
                "timestamp": timestamp,
            }

        if "removed session" in message.lower():
            return {
                "activity_type": "logout",
                "message": truncate_text(message, 500),
                "timestamp": timestamp,
            }

    return None


def parse_audit_fields(value: str) -> dict[str, str]:
    fields: dict[str, str] = {}

    try:
        tokens = shlex.split(value, posix=True)
    except ValueError:
        tokens = value.split()

    for token in tokens:
        if "=" not in token:
            continue
        key, field_value = token.split("=", 1)
        fields[key] = field_value

    return fields


def resolve_audit_username(value: str | None) -> str | None:
    normalized = normalize_journal_value(value)
    if not normalized or normalized in {"unset", "4294967295", "-1"}:
        return None

    try:
        user_id = int(normalized)
    except ValueError:
        return normalized

    if user_id < 0:
        return None

    if pwd is None:
        return str(user_id)

    try:
        return pwd.getpwuid(user_id).pw_name
    except KeyError:
        return str(user_id)


def parse_audit_timestamp(value: str) -> str:
    try:
        seconds = float(value)
    except (TypeError, ValueError):
        return utc_now_iso()

    return datetime.fromtimestamp(seconds, tz=timezone.utc).isoformat()


def parse_audit_line(line: str) -> tuple[str, str, str, dict[str, str]] | None:
    match = AUDIT_LOG_LINE_PATTERN.match(line.strip())
    if not match:
        return None

    record_type = match.group("record_type")
    event_id = match.group("event_id")
    timestamp = match.group("timestamp")
    fields = parse_audit_fields(match.group("data"))
    return event_id, record_type, timestamp, fields


def build_audit_command(execve_record: dict[str, str] | None, syscall_record: dict[str, str] | None) -> str | None:
    if execve_record:
        command_parts: list[str] = []
        for key in sorted(
            (field_key for field_key in execve_record if field_key.startswith("a") and field_key[1:].isdigit()),
            key=lambda item: int(item[1:]),
        ):
            value = normalize_journal_value(execve_record.get(key))
            if value:
                command_parts.append(value)

        if command_parts:
            return truncate_text(" ".join(command_parts), 320)

    fallback = normalize_journal_value((syscall_record or {}).get("exe")) or normalize_journal_value(
        (syscall_record or {}).get("comm")
    )
    if not fallback:
        return None
    return truncate_text(fallback, 320)


def build_audit_file_paths(path_records: list[dict[str, str]]) -> list[str]:
    file_paths: list[str] = []

    for record in path_records:
        file_path = normalize_journal_value(record.get("name"))
        nametype = (normalize_journal_value(record.get("nametype")) or "").upper()
        if not file_path or file_path in {"?", "(null)"}:
            continue
        if nametype == "PARENT":
            continue
        if file_path not in file_paths:
            file_paths.append(file_path)

    return file_paths


def build_file_activity_type(path_records: list[dict[str, str]]) -> str:
    file_paths = build_audit_file_paths(path_records)
    nametypes = {
        (normalize_journal_value(record.get("nametype")) or "").upper()
        for record in path_records
        if (normalize_journal_value(record.get("nametype")) or "").upper() != "PARENT"
    }

    if "CREATE" in nametypes and {"DELETE", "DELETE_SELF"} & nametypes and len(file_paths) > 1:
        return "file_rename"
    if {"DELETE", "DELETE_SELF"} & nametypes:
        return "file_delete"
    if "CREATE" in nametypes:
        return "file_write"
    if len(file_paths) > 1:
        return "file_rename"
    return "file_write"


def format_file_activity_message(file_paths: list[str], activity_type: str) -> str:
    if not file_paths:
        return "File activity detected."

    if activity_type == "file_delete":
        action = "File deleted"
    elif activity_type == "file_rename":
        action = "File renamed"
    else:
        action = "File updated"

    if len(file_paths) == 1:
        return truncate_text(f"{action}: {file_paths[0]}", 500)

    preview = ", ".join(file_paths[:2])
    if len(file_paths) > 2:
        preview = f"{preview}, +{len(file_paths) - 2} more"
    return truncate_text(f"{action}: {preview}", 500)


def parse_audit_activity(
    *,
    timestamp: str,
    records: dict[str, list[dict[str, str]]],
) -> dict[str, Any] | None:
    syscall_record = records.get("SYSCALL", [None])[0] or {}
    execve_record = records.get("EXECVE", [None])[0] or {}
    path_records = records.get("PATH", [])
    key = normalize_journal_value(syscall_record.get("key")) or ""
    activity_timestamp = parse_audit_timestamp(timestamp)

    username = resolve_audit_username(syscall_record.get("auid")) or resolve_audit_username(
        syscall_record.get("uid")
    )
    terminal = normalize_journal_value(syscall_record.get("tty"))
    if terminal in {"(none)", "?", "unknown"}:
        terminal = None

    if "device-monitor-exec" in key or execve_record:
        command = build_audit_command(execve_record, syscall_record)
        if not command:
            return None
        return {
            "activity_type": "command_exec",
            "message": truncate_text(f"Command executed: {command}", 500),
            "username": username,
            "terminal": terminal,
            "timestamp": activity_timestamp,
        }

    if key.startswith("device-monitor-file"):
        file_paths = build_audit_file_paths(path_records)
        if not file_paths:
            return None
        activity_type = build_file_activity_type(path_records)
        return {
            "activity_type": activity_type,
            "message": format_file_activity_message(file_paths, activity_type),
            "username": username,
            "terminal": terminal,
            "timestamp": activity_timestamp,
        }

    return None


def resolve_operating_system_name() -> str:
    if sys.platform.startswith("linux"):
        for candidate in (Path("/etc/os-release"), Path("/usr/lib/os-release")):
            os_release = parse_os_release(candidate)
            pretty_name = os_release.get("PRETTY_NAME")
            if pretty_name:
                return pretty_name

            name = os_release.get("NAME")
            version = os_release.get("VERSION_ID") or os_release.get("VERSION")
            if name and version:
                return f"{name} {version}"
            if name:
                return name

    if sys.platform == "darwin":
        version = platform.mac_ver()[0]
        return f"macOS {version}".strip()

    system = platform.system().strip()
    release = platform.release().strip()
    return " ".join(part for part in (system, release) if part) or platform.platform()


def resolve_activity_state_path(script_path: Path) -> Path:
    if sys.platform.startswith("linux"):
        return Path("/var/lib/device-monitor-agent/activity-state.json")
    return script_path.with_name(".device-activity-state.json")


def resolve_legacy_activity_state_paths(script_path: Path) -> list[Path]:
    legacy_path = script_path.with_name(".device-activity-state.json")
    current_path = resolve_activity_state_path(script_path)
    if legacy_path == current_path:
        return []
    return [legacy_path]


def run_command(command: list[str], *, timeout: int = 5) -> str | None:
    try:
        result = subprocess.run(
            command,
            capture_output=True,
            text=True,
            check=False,
            timeout=timeout,
        )
    except (OSError, subprocess.SubprocessError):
        return None

    output = (result.stdout or "").strip()
    if output:
        return output

    if result.returncode != 0:
        return None

    error_output = (result.stderr or "").strip()
    return error_output or None


def first_nonempty_line(value: str | None) -> str | None:
    if not value:
        return None
    for line in value.splitlines():
        normalized = normalize_whitespace(line.strip())
        if normalized:
            return normalized
    return None


def resolve_cpu_name() -> str:
    if sys.platform.startswith("linux"):
        try:
            for raw_line in Path("/proc/cpuinfo").read_text(encoding="utf-8").splitlines():
                line = raw_line.strip()
                if line.lower().startswith("model name") and ":" in line:
                    return normalize_whitespace(line.split(":", 1)[1])
        except OSError:
            pass

        lscpu_output = run_command(["lscpu"])
        if lscpu_output:
            for line in lscpu_output.splitlines():
                if line.lower().startswith("model name:"):
                    return normalize_whitespace(line.split(":", 1)[1])

    if os.name == "nt":
        cpu_name = first_nonempty_line(
            run_command(
                [
                    "powershell",
                    "-NoProfile",
                    "-Command",
                    "(Get-CimInstance Win32_Processor | Select-Object -First 1 -ExpandProperty Name)",
                ]
            )
        )
        if cpu_name:
            return cpu_name

        processor_identifier = normalize_whitespace(os.getenv("PROCESSOR_IDENTIFIER", ""))
        if processor_identifier:
            return processor_identifier

    if sys.platform == "darwin":
        cpu_name = first_nonempty_line(run_command(["sysctl", "-n", "machdep.cpu.brand_string"]))
        if cpu_name:
            return cpu_name

    return normalize_whitespace(platform.processor() or platform.machine() or "Unknown CPU")


def resolve_cpu_info() -> str:
    cpu_name = resolve_cpu_name()
    physical_cores = psutil.cpu_count(logical=False)
    logical_cores = psutil.cpu_count(logical=True)

    details: list[str] = []
    if physical_cores and logical_cores and physical_cores != logical_cores:
        details.append(f"{physical_cores} cores / {logical_cores} threads")
    elif logical_cores:
        details.append(f"{logical_cores} threads")

    return f"{cpu_name} ({', '.join(details)})" if details else cpu_name


def resolve_memory_info(memory: Any) -> str:
    used_bytes = max(int(memory.total) - int(memory.available), 0)
    return (
        f"{bytes_to_human(memory.total)} total / "
        f"{bytes_to_human(used_bytes)} used / "
        f"{bytes_to_human(memory.available)} available"
    )


def resolve_disk_summary(disk: Any) -> str:
    return (
        f"{bytes_to_human(disk.total)} total / "
        f"{bytes_to_human(disk.used)} used / "
        f"{bytes_to_human(disk.free)} free"
    )


def classify_linux_storage(block_device: dict[str, Any]) -> str:
    name = str(block_device.get("name") or "").lower()
    transport = str(block_device.get("tran") or "").lower()
    rotational = str(block_device.get("rota") or "").strip().lower()

    if transport == "nvme" or name.startswith("nvme"):
        return "M.2 / NVMe SSD"
    if transport == "usb":
        return "USB drive"
    if rotational in {"1", "true"}:
        return "HDD"
    if transport == "sata":
        return "SATA SSD"
    if rotational in {"0", "false"}:
        return "SSD"
    if transport:
        return f"{transport.upper()} drive"
    return "Disk"


def iter_block_devices(block_devices: list[dict[str, Any]]) -> list[dict[str, Any]]:
    flattened: list[dict[str, Any]] = []
    stack = list(reversed(block_devices))

    while stack:
        block_device = stack.pop()
        if not isinstance(block_device, dict):
            continue

        flattened.append(block_device)
        children = block_device.get("children")
        if isinstance(children, list):
            stack.extend(reversed(children))

    return flattened


def collect_linux_mount_points(block_device: dict[str, Any]) -> list[str]:
    mount_points: list[str] = []
    seen_mount_points: set[str] = set()

    for current_device in iter_block_devices([block_device]):
        mount_point = normalize_whitespace(str(current_device.get("mountpoint") or ""))
        if not mount_point or mount_point in seen_mount_points:
            continue

        seen_mount_points.add(mount_point)
        mount_points.append(mount_point)

    return mount_points


def format_storage_line(
    index: int,
    model: str,
    label: str,
    size: str,
    *,
    details: str | None = None,
) -> str:
    line = f"Drive {index}: {model} | {label} | {size}"
    if details:
        return f"{line} | {details}"
    return line


def resolve_linux_storage_info() -> str | None:
    lsblk_output = run_command(
        ["lsblk", "-J", "-b", "-o", "NAME,TYPE,SIZE,MODEL,ROTA,TRAN,MOUNTPOINT"],
        timeout=8,
    )
    if not lsblk_output:
        return None

    try:
        payload = json.loads(lsblk_output)
    except json.JSONDecodeError:
        return None

    block_devices = payload.get("blockdevices")
    if not isinstance(block_devices, list):
        return None

    lines: list[str] = []
    seen_device_names: set[str] = set()

    for block_device in iter_block_devices(block_devices):
        if str(block_device.get("type")) != "disk":
            continue

        device_name = normalize_whitespace(str(block_device.get("name") or ""))
        if not device_name or device_name in seen_device_names:
            continue
        if device_name.startswith(("loop", "ram", "zram")):
            continue

        seen_device_names.add(device_name)
        label = classify_linux_storage(block_device)
        model = normalize_whitespace(str(block_device.get("model") or "")) or "Unnamed drive"
        device_path = f"/dev/{device_name}"
        display_name = model if model != "Unnamed drive" else device_path
        if display_name != device_path:
            display_name = f"{display_name} ({device_path})"

        try:
            size = bytes_to_human(int(block_device.get("size") or 0))
        except (TypeError, ValueError):
            size = "Unknown size"

        mount_points = collect_linux_mount_points(block_device)
        details = f"mounts: {', '.join(mount_points)}" if mount_points else None
        lines.append(
            format_storage_line(
                len(lines) + 1,
                display_name,
                label,
                size,
                details=details,
            )
        )

    return "\n".join(lines) if lines else None


def classify_windows_storage(bus_type: str, media_type: str) -> str:
    bus = bus_type.lower()
    media = media_type.lower()

    if "nvme" in bus:
        return "M.2 / NVMe SSD"
    if "ssd" in media or "solid" in media:
        return "SSD"
    if "hdd" in media or "hard" in media:
        return "HDD"
    if "usb" in bus:
        return "USB drive"
    if bus:
        return f"{bus_type} drive"
    return "Disk"


def resolve_windows_storage_info() -> str | None:
    powershell_output = run_command(
        [
            "powershell",
            "-NoProfile",
            "-Command",
            "Get-PhysicalDisk | Select-Object FriendlyName, MediaType, BusType, Size | ConvertTo-Json -Compress",
        ],
        timeout=8,
    )
    if not powershell_output:
        return None

    try:
        payload = json.loads(powershell_output)
    except json.JSONDecodeError:
        return None

    disks = payload if isinstance(payload, list) else [payload]
    lines: list[str] = []
    for disk in disks:
        if not isinstance(disk, dict):
            continue

        label = classify_windows_storage(
            str(disk.get("BusType") or ""),
            str(disk.get("MediaType") or ""),
        )
        model = normalize_whitespace(str(disk.get("FriendlyName") or "")) or "Unnamed drive"
        try:
            size = bytes_to_human(int(disk.get("Size") or 0))
        except (TypeError, ValueError):
            size = "Unknown size"
        lines.append(format_storage_line(len(lines) + 1, model, label, size))

    return "\n".join(lines) if lines else None


def resolve_partition_storage_info() -> str | None:
    lines: list[str] = []
    seen_mount_points: set[str] = set()

    for partition in psutil.disk_partitions(all=False):
        mount_point = partition.mountpoint
        if not mount_point or mount_point in seen_mount_points:
            continue
        seen_mount_points.add(mount_point)

        try:
            usage = psutil.disk_usage(mount_point)
        except OSError:
            continue

        device_name = partition.device or mount_point
        file_system = (partition.fstype or "filesystem").upper()
        lines.append(
            format_storage_line(
                len(lines) + 1,
                device_name,
                f"{file_system} volume",
                bytes_to_human(usage.total),
                details=f"mounted at {mount_point}",
            )
        )

    return "\n".join(lines) if lines else None


def resolve_storage_info() -> str:
    if sys.platform.startswith("linux"):
        storage_info = resolve_linux_storage_info()
        if storage_info:
            return storage_info

    if os.name == "nt":
        storage_info = resolve_windows_storage_info()
        if storage_info:
            return storage_info

    return resolve_partition_storage_info() or "Storage details unavailable"


def load_env_file() -> None:
    script_dir = Path(__file__).resolve().parent
    for filename in ("device-agent.env", ".env"):
        env_path = script_dir / filename
        if not env_path.exists():
            continue

        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue

            key, value = line.split("=", 1)
            key = key.strip()
            value = value.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = value
        return


@dataclass
class Config:
    base_url: str
    device_id: int
    device_name: str
    device_token: str
    heartbeat_interval: int
    live_heartbeat_interval: int
    command_poll_interval: int
    process_snapshot_limit: int
    activity_snapshot_limit: int
    full_activity_audit: bool
    audit_log_path: str
    device_type: str
    server_room: str | None
    rack_number: str | None
    rack_position: str | None
    restart_command: list[str]
    shutdown_command: list[str]

    @classmethod
    def from_env(cls) -> "Config":
        base_url = os.getenv("DEVICE_AGENT_URL", "http://127.0.0.1:8000").rstrip("/")
        if os.name == "nt" and "127.0.0.1" in base_url:
            # Some Windows + Docker Desktop setups respond on localhost but hang on 127.0.0.1.
            base_url = base_url.replace("127.0.0.1", "localhost")
        device_token = os.getenv("DEVICE_TOKEN", "").strip()
        device_id = os.getenv("DEVICE_ID", "").strip()
        device_name = os.getenv("DEVICE_NAME", socket.gethostname()).strip() or socket.gethostname()

        if not device_token:
            raise ValueError("DEVICE_TOKEN is required.")
        if not device_id.isdigit():
            raise ValueError("DEVICE_ID must be a numeric value.")

        restart_default = ["shutdown", "/r", "/t", "0"] if os.name == "nt" else ["systemctl", "reboot"]
        shutdown_default = ["shutdown", "/s", "/t", "0"] if os.name == "nt" else ["systemctl", "poweroff"]

        restart_command = shlex.split(os.getenv("DEVICE_RESTART_COMMAND", " ".join(restart_default)))
        shutdown_command = shlex.split(os.getenv("DEVICE_SHUTDOWN_COMMAND", " ".join(shutdown_default)))

        return cls(
            base_url=base_url,
            device_id=int(device_id),
            device_name=device_name,
            device_token=device_token,
            heartbeat_interval=max(5, int(os.getenv("HEARTBEAT_INTERVAL", "15"))),
            live_heartbeat_interval=max(2, int(os.getenv("LIVE_HEARTBEAT_INTERVAL", "3"))),
            command_poll_interval=max(1, int(os.getenv("COMMAND_POLL_INTERVAL", "2"))),
            process_snapshot_limit=min(25, max(0, int(os.getenv("PROCESS_SNAPSHOT_LIMIT", "15")))),
            activity_snapshot_limit=min(50, max(0, int(os.getenv("USER_ACTIVITY_SNAPSHOT_LIMIT", "20")))),
            full_activity_audit=env_flag("ENABLE_FULL_ACTIVITY_AUDIT", True),
            audit_log_path=os.getenv("AUDIT_LOG_PATH", "/var/log/audit/audit.log").strip()
            or "/var/log/audit/audit.log",
            device_type=os.getenv("DEVICE_TYPE", "server"),
            server_room=os.getenv("SERVER_ROOM"),
            rack_number=os.getenv("RACK_NUMBER"),
            rack_position=os.getenv("RACK_POSITION"),
            restart_command=restart_command,
            shutdown_command=shutdown_command,
        )


class DeviceAgent:
    def __init__(self, config: Config) -> None:
        self.config = config
        self.logical_cpu_count = max(psutil.cpu_count(logical=True) or 1, 1)
        self.last_network_sample = psutil.net_io_counters()
        self.last_network_time = time.monotonic()
        self.live_heartbeat_interval_override: int | None = None
        self.next_heartbeat_due_at = 0.0
        self.next_command_poll_due_at = 0.0
        self.stop_requested = False
        script_path = Path(__file__).resolve()
        self.activity_state_path = resolve_activity_state_path(script_path)
        self.legacy_activity_state_paths = resolve_legacy_activity_state_paths(script_path)
        self.ignored_activity_paths = self.build_ignored_activity_paths()
        self.activity_journal_cursor: str | None = None
        self.activity_audit_inode: int | None = None
        self.activity_audit_offset = 0
        self.load_activity_state()
        psutil.cpu_percent(interval=None)

    def request_json(
        self,
        method: str,
        path: str,
        *,
        body: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        url = f"{self.config.base_url}{path}"
        payload = json.dumps(body).encode("utf-8") if body is not None else None
        request = urllib.request.Request(
            url,
            data=payload,
            method=method,
            headers={
                "Content-Type": "application/json",
                "X-Device-Id": str(self.config.device_id),
                "X-Device-Token": self.config.device_token,
            },
        )

        try:
            with urllib.request.urlopen(request, timeout=20) as response:
                content = response.read().decode("utf-8")
                return json.loads(content) if content else {}
        except urllib.error.HTTPError as error:
            detail = error.read().decode("utf-8", errors="ignore")
            raise RuntimeError(f"{method} {path} failed: {error.code} {detail}") from error
        except urllib.error.URLError as error:
            raise RuntimeError(f"{method} {path} failed: {error.reason}") from error

    def build_ignored_activity_paths(self) -> set[str]:
        ignored_paths: set[str] = set()
        candidate_paths = [
            self.activity_state_path,
            self.activity_state_path.parent,
            *self.legacy_activity_state_paths,
            *(path.parent for path in self.legacy_activity_state_paths),
        ]

        for candidate in candidate_paths:
            normalized = normalize_path_for_compare(candidate)
            if normalized:
                ignored_paths.add(normalized)

        return ignored_paths

    def load_activity_state(self) -> None:
        raw_state: str | None = None
        for candidate_path in [self.activity_state_path, *self.legacy_activity_state_paths]:
            try:
                raw_state = candidate_path.read_text(encoding="utf-8")
                break
            except OSError:
                continue

        if raw_state is None:
            return

        try:
            payload = json.loads(raw_state)
        except json.JSONDecodeError:
            return

        if not isinstance(payload, dict):
            return

        journal_cursor = payload.get("journal_cursor")
        self.activity_journal_cursor = normalize_journal_value(journal_cursor)
        audit_inode = payload.get("audit_inode")
        audit_offset = payload.get("audit_offset")
        try:
            self.activity_audit_inode = int(audit_inode) if audit_inode is not None else None
        except (TypeError, ValueError):
            self.activity_audit_inode = None
        try:
            self.activity_audit_offset = max(0, int(audit_offset))
        except (TypeError, ValueError):
            self.activity_audit_offset = 0

    def save_activity_state(self) -> None:
        payload = {
            "journal_cursor": self.activity_journal_cursor,
            "audit_inode": self.activity_audit_inode,
            "audit_offset": self.activity_audit_offset,
        }
        try:
            self.activity_state_path.parent.mkdir(parents=True, exist_ok=True)
            self.activity_state_path.write_text(json.dumps(payload), encoding="utf-8")
        except OSError:
            return

    def should_ignore_audit_file_activity(self, file_paths: list[str]) -> bool:
        normalized_paths = {
            normalized
            for normalized in (normalize_path_for_compare(path) for path in file_paths)
            if normalized
        }
        return bool(normalized_paths) and normalized_paths.issubset(self.ignored_activity_paths)

    def collect_journal_activity(self) -> list[dict[str, Any]]:
        if not sys.platform.startswith("linux"):
            return []

        journalctl_path = shutil.which("journalctl")
        if not journalctl_path or self.config.activity_snapshot_limit <= 0:
            return []

        command = [
            journalctl_path,
            "--no-pager",
            "--output=json",
            "--utc",
            "-t",
            "sshd",
            "-t",
            "sudo",
            "-t",
            "su",
            "-t",
            "systemd-logind",
            "-t",
            "login",
        ]
        if self.activity_journal_cursor:
            command.extend(["--after-cursor", self.activity_journal_cursor])
        else:
            command.extend(["-n", str(self.config.activity_snapshot_limit)])

        try:
            result = subprocess.run(
                command,
                capture_output=True,
                text=True,
                check=False,
                timeout=10,
            )
        except (OSError, subprocess.SubprocessError):
            return []

        if result.returncode not in {0, 1}:
            return []

        events: list[dict[str, Any]] = []
        latest_cursor = self.activity_journal_cursor
        seen_signatures: set[tuple[str | None, ...]] = set()

        for raw_line in (result.stdout or "").splitlines():
            line = raw_line.strip()
            if not line.startswith("{"):
                continue

            try:
                entry = json.loads(line)
            except json.JSONDecodeError:
                continue

            cursor = normalize_journal_value(entry.get("__CURSOR"))
            if cursor:
                latest_cursor = cursor

            activity = parse_journal_activity(entry)
            if not activity:
                continue

            signature = (
                str(activity.get("activity_type")),
                str(activity.get("message")),
                str(activity.get("username")),
                str(activity.get("source_ip")),
                str(activity.get("terminal")),
                str(activity.get("timestamp")),
            )
            if signature in seen_signatures:
                continue

            seen_signatures.add(signature)
            events.append(activity)

        if latest_cursor and latest_cursor != self.activity_journal_cursor:
            self.activity_journal_cursor = latest_cursor
            self.save_activity_state()

        return events[-self.config.activity_snapshot_limit :]

    def collect_audit_log_activity(self) -> list[dict[str, Any]]:
        if not sys.platform.startswith("linux") or not self.config.full_activity_audit:
            return []

        audit_log_path = Path(self.config.audit_log_path)
        try:
            stat_result = audit_log_path.stat()
        except OSError:
            return []

        current_inode = int(stat_result.st_ino)
        current_size = int(stat_result.st_size)

        if self.activity_audit_inode is None:
            self.activity_audit_inode = current_inode
            self.activity_audit_offset = current_size
            self.save_activity_state()
            return []

        if current_inode != self.activity_audit_inode or current_size < self.activity_audit_offset:
            self.activity_audit_inode = current_inode
            self.activity_audit_offset = 0

        try:
            with audit_log_path.open("r", encoding="utf-8", errors="ignore") as audit_file:
                audit_file.seek(self.activity_audit_offset)
                lines = audit_file.readlines()
                next_offset = audit_file.tell()
        except OSError:
            return []

        if not lines:
            self.activity_audit_inode = current_inode
            self.activity_audit_offset = next_offset
            self.save_activity_state()
            return []

        events: list[dict[str, Any]] = []
        current_event_id: str | None = None
        current_event_timestamp: str | None = None
        current_records: dict[str, list[dict[str, str]]] = {}
        seen_signatures: set[tuple[str | None, ...]] = set()

        def finalize_event() -> None:
            if current_event_timestamp is None or not current_records:
                return

            file_paths = build_audit_file_paths(current_records.get("PATH", []))
            if self.should_ignore_audit_file_activity(file_paths):
                return

            activity = parse_audit_activity(
                timestamp=current_event_timestamp,
                records=current_records,
            )
            if not activity:
                return

            signature = (
                str(activity.get("activity_type")),
                str(activity.get("message")),
                str(activity.get("username")),
                str(activity.get("source_ip")),
                str(activity.get("terminal")),
                str(activity.get("timestamp")),
            )
            if signature in seen_signatures:
                return

            seen_signatures.add(signature)
            events.append(activity)

        for line in lines:
            parsed_line = parse_audit_line(line)
            if not parsed_line:
                continue

            event_id, record_type, timestamp, fields = parsed_line

            if current_event_id and event_id != current_event_id:
                finalize_event()
                current_records = {}

            current_event_id = event_id
            current_event_timestamp = timestamp
            current_records.setdefault(record_type, []).append(fields)

        finalize_event()

        self.activity_audit_inode = current_inode
        self.activity_audit_offset = next_offset
        self.save_activity_state()

        return events[-self.config.activity_snapshot_limit :]

    def collect_machine_activity(self) -> list[dict[str, Any]]:
        events = [
            *self.collect_journal_activity(),
            *self.collect_audit_log_activity(),
        ]

        if not events:
            return []

        deduped: list[dict[str, Any]] = []
        seen_signatures: set[tuple[str | None, ...]] = set()
        for activity in sorted(events, key=lambda item: str(item.get("timestamp") or "")):
            signature = (
                str(activity.get("activity_type")),
                str(activity.get("message")),
                str(activity.get("username")),
                str(activity.get("source_ip")),
                str(activity.get("terminal")),
                str(activity.get("timestamp")),
            )
            if signature in seen_signatures:
                continue
            seen_signatures.add(signature)
            deduped.append(activity)

        return deduped[-self.config.activity_snapshot_limit :]

    def collect_top_processes(self) -> list[dict[str, Any]]:
        if self.config.process_snapshot_limit <= 0:
            return []

        processes: list[dict[str, Any]] = []
        for process in psutil.process_iter(
            ["pid", "name", "memory_percent", "memory_info", "status", "username"],
        ):
            try:
                info = process.info
                memory_info = info.get("memory_info")
                memory_mb = (
                    round(float(memory_info.rss) / (1024**2), 1)
                    if memory_info is not None and hasattr(memory_info, "rss")
                    else 0.0
                )
                processes.append(
                    {
                        "pid": int(info["pid"]),
                        "process_name": str(info.get("name") or f"PID {info['pid']}"),
                        # psutil reports per-process CPU against a single core, so values can
                        # exceed 100 on multi-core systems. Normalize to total system CPU to
                        # match the Windows Task Manager style process column.
                        "cpu_usage": round(
                            min(
                                max(process.cpu_percent(interval=None) / self.logical_cpu_count, 0.0),
                                100.0,
                            ),
                            1,
                        ),
                        "memory_usage": round(max(float(info.get("memory_percent") or 0.0), 0.0), 1),
                        "memory_mb": memory_mb,
                        "status": str(info.get("status") or "unknown"),
                        "username": str(info.get("username") or "").strip() or None,
                    }
                )
            except (psutil.AccessDenied, psutil.NoSuchProcess, psutil.ZombieProcess, OSError):
                continue

        processes.sort(
            key=lambda item: (
                -(item["cpu_usage"] or 0.0),
                -(item["memory_mb"] or 0.0),
                -(item["memory_usage"] or 0.0),
                item["process_name"].lower(),
            ),
        )
        return processes[: self.config.process_snapshot_limit]

    def collect_metrics(self) -> dict[str, Any]:
        memory = psutil.virtual_memory()
        disk = psutil.disk_usage("/")
        network = psutil.net_io_counters()
        now = time.monotonic()
        elapsed = max(now - self.last_network_time, 1)
        cpu_info = resolve_cpu_info()
        memory_info = resolve_memory_info(memory)
        disk_info = resolve_disk_summary(disk)
        storage_info = resolve_storage_info()

        network_up = (network.bytes_sent - self.last_network_sample.bytes_sent) / elapsed / 1024
        network_down = (network.bytes_recv - self.last_network_sample.bytes_recv) / elapsed / 1024

        self.last_network_sample = network
        self.last_network_time = now

        return {
            "device_id": self.config.device_id,
            "device_name": self.config.device_name,
            "device_type": self.config.device_type,
            "model": platform.machine(),
            "cpu_info": truncate_text(cpu_info, 300),
            "memory_info": truncate_text(memory_info, 300),
            "disk_info": truncate_text(disk_info, 300),
            "storage_info": truncate_text(storage_info, 8000),
            "ip_address": resolve_local_ip(),
            "mac_address": resolve_mac_address(),
            "operating_system": truncate_text(resolve_operating_system_name(), 100),
            "server_room": self.config.server_room,
            "rack_number": self.config.rack_number,
            "rack_position": self.config.rack_position,
            "cpu_usage": psutil.cpu_percent(interval=None),
            "memory_usage": memory.percent,
            "disk_usage": disk.percent,
            "network_up": round(network_up, 2),
            "network_down": round(network_down, 2),
            "uptime": int(time.time() - psutil.boot_time()),
            "processes": self.collect_top_processes(),
            "activities": self.collect_machine_activity(),
            "timestamp": utc_now_iso(),
        }

    def send_heartbeat(self) -> None:
        payload = self.collect_metrics()
        response = self.request_json("POST", "/agent/heartbeat", body=payload)
        log(f"Heartbeat sent for {response.get('device', {}).get('device_name', self.config.device_name)}")

    def current_heartbeat_interval(self) -> int:
        return self.live_heartbeat_interval_override or self.config.heartbeat_interval

    def poll_next_command(self) -> None:
        response = self.request_json("GET", "/agent/commands/next")
        command = response.get("command")
        if not command:
            return

        command_id = command["id"]
        command_type = command["command_type"]
        command_payload = command.get("command_payload")
        log(f"Received command #{command_id}: {command_type}")

        try:
            post_complete_action: Callable[[], None] | None = None
            if command_type == "uninstall_agent":
                result_message, post_complete_action = self.prepare_self_uninstall()
            else:
                result_message = self.execute_command(command_type, command_payload)
            self.request_json(
                "POST",
                f"/agent/commands/{command_id}/complete",
                body={"success": True, "result_message": result_message},
            )
            if post_complete_action is not None:
                post_complete_action()
            log(f"Completed command #{command_id}: {result_message}")
        except Exception as error:  # noqa: BLE001
            message = str(error)
            self.request_json(
                "POST",
                f"/agent/commands/{command_id}/complete",
                body={"success": False, "error_message": message},
            )
            log(f"Command #{command_id} failed: {message}")

    def execute_command(self, command_type: str, command_payload: dict[str, Any] | None = None) -> str:
        if command_type == "restart":
            command = self.config.restart_command
        elif command_type == "shutdown":
            command = self.config.shutdown_command
        elif command_type == "kill_process":
            return self.kill_process(command_payload)
        elif command_type == "set_live_mode":
            return self.set_live_mode(command_payload)
        else:
            raise RuntimeError(f"Unsupported command: {command_type}")

        subprocess.run(command, check=True)
        return f"{command_type} command executed: {' '.join(command)}"

    def kill_process(self, command_payload: dict[str, Any] | None) -> str:
        if not isinstance(command_payload, dict):
            raise RuntimeError("Kill process command is missing its payload.")

        try:
            pid = int(command_payload["pid"])
        except (KeyError, TypeError, ValueError) as error:
            raise RuntimeError("Kill process command is missing a valid PID.") from error

        if pid <= 0:
            raise RuntimeError("Kill process command requires a positive PID.")
        if pid == os.getpid():
            raise RuntimeError("Refusing to terminate the running device agent process.")

        try:
            process = psutil.Process(pid)
        except psutil.NoSuchProcess:
            return f"Process PID {pid} is no longer running."

        try:
            process_name = process.name()
        except psutil.NoSuchProcess:
            return f"Process PID {pid} is no longer running."

        try:
            process.terminate()
            process.wait(timeout=3)
        except psutil.NoSuchProcess:
            return f"Process {process_name} (PID {pid}) exited before it could be ended."
        except psutil.TimeoutExpired:
            process.kill()
            try:
                process.wait(timeout=3)
            except psutil.NoSuchProcess:
                return f"Process {process_name} (PID {pid}) exited before the forced kill."

        return f"Ended task {process_name} (PID {pid})."

    def set_live_mode(self, command_payload: dict[str, Any] | None) -> str:
        payload = command_payload if isinstance(command_payload, dict) else {}
        enabled = bool(payload.get("enabled"))
        heartbeat_interval = max(
            2,
            int(payload.get("heartbeat_interval") or self.config.live_heartbeat_interval),
        )

        if enabled:
            self.live_heartbeat_interval_override = heartbeat_interval
            self.next_heartbeat_due_at = 0.0
            return f"Live monitoring enabled with a {heartbeat_interval}s heartbeat interval."

        self.live_heartbeat_interval_override = None
        self.next_heartbeat_due_at = 0.0
        return "Live monitoring disabled. Restored the standard heartbeat interval."

    def prepare_self_uninstall(self) -> tuple[str, Callable[[], None]]:
        if os.name == "nt":
            raise RuntimeError(
                "Remote agent removal is not supported for Windows installs yet."
            )

        script_path = self.write_uninstall_script()
        return (
            "Agent uninstall confirmed. Removing the service and monitoring files now.",
            lambda: self.launch_prepared_uninstall(script_path),
        )

    def launch_prepared_uninstall(self, script_path: Path) -> None:
        systemd_run = shutil.which("systemd-run")
        if systemd_run and Path("/run/systemd/system").exists():
            unit_name = f"device-monitor-agent-uninstall-{self.config.device_id}-{int(time.time())}"
            try:
                subprocess.run(
                    [
                        systemd_run,
                        "--quiet",
                        f"--unit={unit_name}",
                        "--property=Type=oneshot",
                        "--collect",
                        "/bin/bash",
                        str(script_path),
                    ],
                    check=True,
                )
            except subprocess.CalledProcessError:
                self.launch_uninstall_script(script_path)
        else:
            self.launch_uninstall_script(script_path)

        self.stop_requested = True

    def launch_uninstall_script(self, script_path: Path) -> None:
        subprocess.Popen(
            ["/bin/bash", str(script_path)],
            start_new_session=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )

    def write_uninstall_script(self) -> Path:
        script_dir = Path(__file__).resolve().parent
        script_path = Path(tempfile.gettempdir()) / f"device-monitor-agent-uninstall-{self.config.device_id}.sh"
        script_path.write_text(
            "\n".join(
                [
                    "#!/usr/bin/env bash",
                    "set -eu",
                    "sleep 1",
                    'SERVICE_NAME="device-monitor-agent.service"',
                    f'SCRIPT_DIR={shlex.quote(str(script_dir))}',
                    'APP_DIR="/opt/device-monitor-agent"',
                    'ENV_DIR="/etc/device-monitor-agent"',
                    'STATE_DIR="/var/lib/device-monitor-agent"',
                    'systemctl disable --now "$SERVICE_NAME" >/dev/null 2>&1 || true',
                    'rm -f "/etc/systemd/system/$SERVICE_NAME"',
                    'systemctl daemon-reload >/dev/null 2>&1 || true',
                    'systemctl reset-failed "$SERVICE_NAME" >/dev/null 2>&1 || true',
                    'if [ "$SCRIPT_DIR" != "$APP_DIR" ]; then',
                    '  rm -f "$SCRIPT_DIR/device-agent.env" "$SCRIPT_DIR/.env" >/dev/null 2>&1 || true',
                    "fi",
                    'rm -rf "$APP_DIR" "$ENV_DIR" "$STATE_DIR"',
                    f"rm -f {shlex.quote(str(script_path))}",
                    "",
                ]
            ),
            encoding="utf-8",
        )
        script_path.chmod(0o700)
        return script_path

    def run(self) -> None:
        while True:
            now = time.monotonic()

            if now >= self.next_heartbeat_due_at:
                try:
                    self.send_heartbeat()
                except Exception as error:  # noqa: BLE001
                    log(f"Heartbeat failed: {error}")
                self.next_heartbeat_due_at = now + self.current_heartbeat_interval()

            if now >= self.next_command_poll_due_at:
                try:
                    self.poll_next_command()
                except Exception as error:  # noqa: BLE001
                    log(f"Command poll failed: {error}")
                self.next_command_poll_due_at = now + self.config.command_poll_interval

            if self.stop_requested:
                log("Agent shutdown requested. Exiting main loop.")
                break

            time.sleep(1)


def main() -> int:
    try:
        load_env_file()
        config = Config.from_env()
    except Exception as error:  # noqa: BLE001
        log(f"Invalid configuration: {error}")
        return 1

    log(f"Starting device agent for device {config.device_id} against {config.base_url}")
    agent = DeviceAgent(config)
    agent.run()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
