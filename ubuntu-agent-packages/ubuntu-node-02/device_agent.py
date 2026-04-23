from __future__ import annotations

import json
import os
import platform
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


def normalize_whitespace(value: str) -> str:
    return " ".join(value.split())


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
                    'systemctl disable --now "$SERVICE_NAME" >/dev/null 2>&1 || true',
                    'rm -f "/etc/systemd/system/$SERVICE_NAME"',
                    'systemctl daemon-reload >/dev/null 2>&1 || true',
                    'systemctl reset-failed "$SERVICE_NAME" >/dev/null 2>&1 || true',
                    'if [ "$SCRIPT_DIR" != "$APP_DIR" ]; then',
                    '  rm -f "$SCRIPT_DIR/device-agent.env" "$SCRIPT_DIR/.env" >/dev/null 2>&1 || true',
                    "fi",
                    'rm -rf "$APP_DIR" "$ENV_DIR"',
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
