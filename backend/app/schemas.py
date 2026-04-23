from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import AliasChoices, BaseModel, ConfigDict, Field, field_validator, model_validator


def normalize_device_tags_input(value: Any) -> list[str] | None:
    if value is None:
        return None

    if isinstance(value, str):
        raw_tags = value.split(",")
    elif isinstance(value, (list, tuple, set)):
        raw_tags = list(value)
    else:
        raise TypeError("Tags must be a list of strings.")

    normalized_tags: list[str] = []
    seen: set[str] = set()

    for raw_tag in raw_tags:
        if raw_tag is None:
            continue

        tag = str(raw_tag).strip()
        if not tag:
            continue

        lowered_tag = tag.casefold()
        if lowered_tag in seen:
            continue

        seen.add(lowered_tag)
        normalized_tags.append(tag)

    normalized_tags.sort(key=str.lower)
    return normalized_tags


class PermissionFlags(BaseModel):
    model_config = ConfigDict(extra="forbid")

    can_view_devices: bool = False
    can_edit_devices: bool = False
    can_remote_control: bool = False
    can_batch_operation: bool = False
    can_view_alerts: bool = False
    can_view_logs: bool = False
    can_manage_users: bool = False


class PermissionUpdate(PermissionFlags):
    pass


class PermissionRead(PermissionFlags):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int


class UserCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: str = Field(min_length=3, max_length=50)
    full_name: str | None = Field(default=None, max_length=100)
    password: str = Field(min_length=6, max_length=128)
    role: Literal["admin", "user"] = "user"
    is_active: bool = True
    permissions: PermissionUpdate | None = None


class UserUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: str | None = Field(default=None, min_length=3, max_length=50)
    full_name: str | None = Field(default=None, max_length=100)
    password: str | None = Field(default=None, min_length=6, max_length=128)
    role: Literal["admin", "user"] | None = None
    permissions: PermissionUpdate | None = None


class UserStatusUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    is_active: bool


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    full_name: str | None
    role: str
    is_active: bool
    created_at: datetime
    updated_at: datetime
    permissions: PermissionRead | None = Field(
        default=None,
        validation_alias=AliasChoices("permissions", "permission"),
    )


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserRead


class DeviceCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    device_name: str = Field(min_length=1, max_length=100)
    device_type: str | None = Field(default=None, max_length=100)
    model: str | None = Field(default=None, max_length=100)
    cpu_info: str | None = None
    memory_info: str | None = None
    disk_info: str | None = None
    storage_info: str | None = None
    ip_address: str | None = Field(default=None, max_length=50)
    mac_address: str | None = Field(default=None, max_length=50)
    operating_system: str | None = Field(default=None, max_length=100)
    server_room: str | None = Field(default=None, max_length=100)
    rack_number: str | None = Field(default=None, max_length=50)
    rack_position: str | None = Field(default=None, max_length=50)
    status: str = Field(default="offline", max_length=50)
    remarks: str | None = None
    tags: list[str] = Field(default_factory=list, max_length=20)
    ipmi_host: str | None = Field(default=None, max_length=100)
    ipmi_port: int | None = Field(default=None, ge=1, le=65535)
    ipmi_user: str | None = Field(default=None, max_length=100)
    ipmi_pass: str | None = Field(default=None, max_length=100)

    @field_validator("tags", mode="before")
    @classmethod
    def normalize_tags(cls, value: Any) -> list[str]:
        return normalize_device_tags_input(value) or []


class DeviceUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    device_name: str | None = Field(default=None, min_length=1, max_length=100)
    device_type: str | None = Field(default=None, max_length=100)
    model: str | None = Field(default=None, max_length=100)
    cpu_info: str | None = None
    memory_info: str | None = None
    disk_info: str | None = None
    storage_info: str | None = None
    ip_address: str | None = Field(default=None, max_length=50)
    mac_address: str | None = Field(default=None, max_length=50)
    operating_system: str | None = Field(default=None, max_length=100)
    server_room: str | None = Field(default=None, max_length=100)
    rack_number: str | None = Field(default=None, max_length=50)
    rack_position: str | None = Field(default=None, max_length=50)
    status: str | None = Field(default=None, max_length=50)
    remarks: str | None = None
    tags: list[str] | None = Field(default=None, max_length=20)
    ipmi_host: str | None = Field(default=None, max_length=100)
    ipmi_port: int | None = Field(default=None, ge=1, le=65535)
    ipmi_user: str | None = Field(default=None, max_length=100)
    ipmi_pass: str | None = Field(default=None, max_length=100)

    @field_validator("tags", mode="before")
    @classmethod
    def normalize_tags(cls, value: Any) -> list[str] | None:
        return normalize_device_tags_input(value)


class DeviceRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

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
    tags: list[str] = Field(default_factory=list)
    ipmi_host: str | None = None
    ipmi_port: int | None = None
    ipmi_user: str | None = None
    last_heartbeat: datetime | None
    created_at: datetime
    updated_at: datetime


class DeviceMetricRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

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


class DeviceProcessIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    pid: int = Field(ge=0)
    process_name: str = Field(min_length=1, max_length=200)
    cpu_usage: float | None = Field(default=None, ge=0)
    memory_usage: float | None = Field(default=None, ge=0)
    memory_mb: float | None = Field(default=None, ge=0)
    status: str | None = Field(default=None, max_length=50)
    username: str | None = Field(default=None, max_length=100)


class DeviceProcessRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    pid: int
    process_name: str
    cpu_usage: float | None
    memory_usage: float | None
    memory_mb: float | None
    status: str | None
    username: str | None


class DeviceActivityIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    activity_type: str = Field(min_length=1, max_length=50)
    message: str = Field(min_length=1, max_length=500)
    username: str | None = Field(default=None, max_length=100)
    source_ip: str | None = Field(default=None, max_length=100)
    terminal: str | None = Field(default=None, max_length=100)
    timestamp: datetime = Field(default_factory=datetime.utcnow)


class DeviceActivityRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    device_id: int
    activity_type: str
    message: str
    username: str | None
    source_ip: str | None
    terminal: str | None
    created_at: datetime


class HeartbeatIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    device_id: int | None = None
    device_name: str | None = None
    device_type: str | None = Field(default=None, max_length=100)
    model: str | None = Field(default=None, max_length=100)
    cpu_info: str | None = None
    memory_info: str | None = None
    disk_info: str | None = None
    storage_info: str | None = None
    ip_address: str = Field(max_length=50)
    mac_address: str | None = Field(default=None, max_length=50)
    operating_system: str | None = Field(default=None, max_length=100)
    server_room: str | None = Field(default=None, max_length=100)
    rack_number: str | None = Field(default=None, max_length=50)
    rack_position: str | None = Field(default=None, max_length=50)
    cpu_usage: float = Field(ge=0, le=100)
    memory_usage: float = Field(ge=0, le=100)
    disk_usage: float = Field(ge=0, le=100)
    network_up: float = Field(ge=0)
    network_down: float = Field(ge=0)
    uptime: int = Field(ge=0)
    processes: list[DeviceProcessIn] = Field(default_factory=list, max_length=25)
    activities: list[DeviceActivityIn] = Field(default_factory=list, max_length=50)
    timestamp: datetime = Field(default_factory=datetime.utcnow)

    @model_validator(mode="after")
    def validate_identity(self) -> "HeartbeatIn":
        if self.device_id is None and not self.device_name:
            raise ValueError("Either device_id or device_name must be provided.")
        return self


class DeviceMonitoringRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    device_name: str
    ip_address: str | None
    operating_system: str | None
    status: str
    tags: list[str] = Field(default_factory=list)
    last_heartbeat: datetime | None
    metric: DeviceMetricRead | None = Field(
        default=None,
        validation_alias=AliasChoices("metric", "latest_metric"),
    )


class AlertRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    device_id: int
    alert_type: str
    message: str
    severity: str
    status: str
    created_at: datetime
    resolved_at: datetime | None


class HeartbeatResponse(BaseModel):
    message: str
    device: DeviceRead
    metric: DeviceMetricRead
    alerts: list[AlertRead]


class HeartbeatLogRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    device_id: int
    ip_address: str | None
    cpu_usage: float | None
    memory_usage: float | None
    disk_usage: float | None
    network_up: float | None
    network_down: float | None
    uptime: int | None
    created_at: datetime


class DeviceCommandRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    device_id: int
    command_type: str
    status: str
    command_payload: dict[str, Any] | None = None
    requested_by_user_id: int | None
    requested_by_username: str | None
    result_message: str | None
    error_message: str | None
    created_at: datetime
    started_at: datetime | None
    completed_at: datetime | None


class DeviceDetailRead(DeviceRead):
    model_config = ConfigDict(from_attributes=True)

    metric: DeviceMetricRead | None = Field(default=None)
    has_agent_token: bool = False
    recent_commands: list[DeviceCommandRead] = Field(default_factory=list)
    recent_heartbeats: list[HeartbeatLogRead] = Field(default_factory=list)
    latest_process_captured_at: datetime | None = None
    latest_processes: list[DeviceProcessRead] = Field(default_factory=list)
    recent_activity: list[DeviceActivityRead] = Field(default_factory=list)


class OperationLogRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int | None
    username: str | None
    action: str
    target_type: str
    target_id: int | None
    target_name: str | None
    result: str
    message: str
    created_at: datetime


class BatchActionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    device_ids: list[int] = Field(min_length=1)


class BatchDeviceTagsUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    device_ids: list[int] = Field(min_length=1)
    mode: Literal["replace", "add", "remove"] = "add"
    tags: list[str] = Field(default_factory=list, max_length=20)

    @field_validator("tags", mode="before")
    @classmethod
    def normalize_tags(cls, value: Any) -> list[str]:
        return normalize_device_tags_input(value) or []


class BatchDeviceTagsUpdateResponse(BaseModel):
    message: str
    updated_count: int
    mode: Literal["replace", "add", "remove"]
    device_ids: list[int]
    tags: list[str] = Field(default_factory=list)


class LiveModeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    heartbeat_interval: int = Field(default=3, ge=1, le=30)


class KillProcessRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    process_name: str | None = Field(default=None, max_length=200)


class TelegramSettingsRead(BaseModel):
    enabled: bool = False
    bot_token: str = ""
    chat_id: str = ""
    send_resolved_alerts: bool = True


class TelegramSettingsUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    enabled: bool = False
    bot_token: str = Field(default="", max_length=300)
    chat_id: str = Field(default="", max_length=120)
    send_resolved_alerts: bool = True


class AgentEnrollmentSettingsRead(BaseModel):
    enabled: bool = False
    has_token: bool = False
    updated_at: datetime | None = None


class AgentEnrollmentSettingsUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    enabled: bool = False


class AgentEnrollmentTokenResponse(BaseModel):
    message: str
    settings: AgentEnrollmentSettingsRead
    enrollment_token: str


class AgentEnrollmentInstallerRead(BaseModel):
    enabled: bool = False
    available: bool = False
    installer_url: str
    install_command: str | None = None
    updated_at: datetime | None = None


class AlertSettingsRead(BaseModel):
    cpu_threshold: float = Field(default=90, ge=1, le=100)
    memory_threshold: float = Field(default=90, ge=1, le=100)
    disk_threshold: float = Field(default=90, ge=1, le=100)
    offline_timeout_seconds: int = Field(default=120, ge=30, le=3600)


class AlertSettingsUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    cpu_threshold: float = Field(default=90, ge=1, le=100)
    memory_threshold: float = Field(default=90, ge=1, le=100)
    disk_threshold: float = Field(default=90, ge=1, le=100)
    offline_timeout_seconds: int = Field(default=120, ge=30, le=3600)


class RemoteActionResponse(BaseModel):
    success: bool
    action: str
    message: str
    device_ids: list[int]
    command_ids: list[int] = Field(default_factory=list)


class DeviceAgentTokenResponse(BaseModel):
    message: str
    device_id: int
    device_name: str
    agent_token: str


class ImportedDeviceCredential(BaseModel):
    device_id: int
    device_name: str
    agent_token: str


class DeviceImportRowError(BaseModel):
    row_number: int
    device_name: str | None = None
    message: str


class DeviceImportResponse(BaseModel):
    message: str
    created_count: int
    updated_count: int
    skipped_count: int
    error_count: int
    credentials: list[ImportedDeviceCredential] = Field(default_factory=list)
    errors: list[DeviceImportRowError] = Field(default_factory=list)


class AgentCommandPollResponse(BaseModel):
    command: DeviceCommandRead | None = None


class AgentEnrollRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    enrollment_token: str = Field(min_length=1, max_length=300)
    device_name: str | None = Field(default=None, min_length=1, max_length=100)
    device_type: str | None = Field(default=None, max_length=100)
    model: str | None = Field(default=None, max_length=100)
    cpu_info: str | None = None
    memory_info: str | None = None
    disk_info: str | None = None
    storage_info: str | None = None
    ip_address: str | None = Field(default=None, max_length=50)
    mac_address: str | None = Field(default=None, max_length=50)
    operating_system: str | None = Field(default=None, max_length=100)
    server_room: str | None = Field(default=None, max_length=100)
    rack_number: str | None = Field(default=None, max_length=50)
    rack_position: str | None = Field(default=None, max_length=50)
    remarks: str | None = None
    ipmi_host: str | None = Field(default=None, max_length=100)
    ipmi_port: int | None = Field(default=None, ge=1, le=65535)
    ipmi_user: str | None = Field(default=None, max_length=100)
    ipmi_pass: str | None = Field(default=None, max_length=100)


class AgentEnrollResponse(BaseModel):
    message: str
    device_id: int
    device_name: str
    agent_token: str
    created: bool = False


class AgentCommandComplete(BaseModel):
    model_config = ConfigDict(extra="forbid")

    success: bool
    result_message: str | None = None
    error_message: str | None = None


class MessageResponse(BaseModel):
    message: str
