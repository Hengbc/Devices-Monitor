from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any


@dataclass(slots=True)
class Permission:
    id: int
    user_id: int
    can_view_devices: bool = False
    can_edit_devices: bool = False
    can_remote_control: bool = False
    can_batch_operation: bool = False
    can_view_alerts: bool = False
    can_view_logs: bool = False
    can_manage_users: bool = False


@dataclass(slots=True)
class User:
    id: int
    username: str
    full_name: str | None
    password_hash: str
    role: str
    is_active: bool
    created_at: datetime
    updated_at: datetime
    permissions: Permission | None = None

    @property
    def permission(self) -> Permission | None:
        return self.permissions


@dataclass(slots=True)
class DeviceMetric:
    id: int
    device_id: int
    cpu_usage: float | None
    memory_usage: float | None
    disk_usage: float | None
    network_up: float | None
    network_down: float | None
    uptime: int | None
    last_heartbeat: datetime
    is_online: bool
    updated_at: datetime


@dataclass(slots=True)
class Device:
    id: int
    device_name: str
    device_type: str | None
    model: str | None
    cpu_info: str | None
    memory_info: str | None
    disk_info: str | None
    storage_info: str | None
    ip_address: str | None
    mac_address: str | None
    operating_system: str | None
    server_room: str | None
    rack_number: str | None
    rack_position: str | None
    status: str
    remarks: str | None
    last_heartbeat: datetime | None
    created_at: datetime
    updated_at: datetime
    tags: list[str] = field(default_factory=list)
    agent_token_hash: str | None = None
    ipmi_host: str | None = None
    ipmi_port: int | None = None
    ipmi_user: str | None = None
    ipmi_pass: str | None = None
    metric: DeviceMetric | None = None

    @property
    def latest_metric(self) -> DeviceMetric | None:
        return self.metric


@dataclass(slots=True)
class Alert:
    id: int
    device_id: int
    alert_type: str
    message: str
    severity: str
    status: str
    created_at: datetime
    resolved_at: datetime | None = None


@dataclass(slots=True)
class OperationLog:
    id: int
    user_id: int | None
    username: str | None
    action: str
    target_type: str
    result: str
    message: str
    created_at: datetime
    target_id: int | None = None
    target_name: str | None = None


@dataclass(slots=True)
class DeviceCommand:
    id: int
    device_id: int
    command_type: str
    status: str
    created_at: datetime
    command_payload: dict[str, Any] | None = None
    requested_by_user_id: int | None = None
    requested_by_username: str | None = None
    result_message: str | None = None
    error_message: str | None = None
    started_at: datetime | None = None
    completed_at: datetime | None = None


@dataclass(slots=True)
class HeartbeatLog:
    id: int
    device_id: int
    created_at: datetime
    ip_address: str | None = None
    cpu_usage: float | None = None
    memory_usage: float | None = None
    disk_usage: float | None = None
    network_up: float | None = None
    network_down: float | None = None
    uptime: int | None = None


@dataclass(slots=True)
class DeviceProcess:
    pid: int
    process_name: str
    cpu_usage: float | None = None
    memory_usage: float | None = None
    memory_mb: float | None = None
    status: str | None = None
    username: str | None = None


@dataclass(slots=True)
class DeviceActivity:
    id: int
    device_id: int
    activity_type: str
    message: str
    created_at: datetime
    username: str | None = None
    source_ip: str | None = None
    terminal: str | None = None


@dataclass(slots=True)
class DeviceDetail:
    device: Device
    has_agent_token: bool
    recent_commands: list[DeviceCommand] = field(default_factory=list)
    recent_heartbeats: list[HeartbeatLog] = field(default_factory=list)
    latest_process_captured_at: datetime | None = None
    latest_processes: list[DeviceProcess] = field(default_factory=list)
    recent_activity: list[DeviceActivity] = field(default_factory=list)
