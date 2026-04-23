from __future__ import annotations

import json
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Iterable
from datetime import UTC, datetime, timedelta
from typing import Any

from cassandra.cluster import Session

from app.models import (
    Alert,
    Device,
    DeviceActivity,
    DeviceCommand,
    DeviceMetric,
    DeviceProcess,
    HeartbeatLog,
    OperationLog,
    Permission,
    User,
)
from app.security import generate_device_token, get_password_hash, verify_password
from app.schemas import HeartbeatIn, PermissionUpdate
from app.services.workspace_realtime import broadcast_workspace_refresh


ALERTS_BUCKET = "all"
LOGS_BUCKET = "all"
ALERT_SETTINGS_KEY = "alert_settings"
DEFAULT_CPU_THRESHOLD = 90.0
DEFAULT_MEMORY_THRESHOLD = 90.0
DEFAULT_DISK_THRESHOLD = 90.0
DEFAULT_HEARTBEAT_TIMEOUT_SECONDS = 120
CPU_THRESHOLD = DEFAULT_CPU_THRESHOLD
MEMORY_THRESHOLD = DEFAULT_MEMORY_THRESHOLD
DISK_THRESHOLD = DEFAULT_DISK_THRESHOLD
HEARTBEAT_TIMEOUT_SECONDS = DEFAULT_HEARTBEAT_TIMEOUT_SECONDS
TELEGRAM_SETTINGS_KEY = "telegram_settings"
AGENT_ENROLLMENT_SETTINGS_KEY = "agent_enrollment_settings"
DEFAULT_ALERT_SETTINGS = {
    "cpu_threshold": DEFAULT_CPU_THRESHOLD,
    "memory_threshold": DEFAULT_MEMORY_THRESHOLD,
    "disk_threshold": DEFAULT_DISK_THRESHOLD,
    "offline_timeout_seconds": DEFAULT_HEARTBEAT_TIMEOUT_SECONDS,
}
DEFAULT_TELEGRAM_SETTINGS = {
    "enabled": False,
    "bot_token": "",
    "chat_id": "",
    "send_resolved_alerts": True,
}
DEFAULT_AGENT_ENROLLMENT_SETTINGS = {
    "enabled": False,
    "token_hash": "",
    "token_value": "",
    "updated_at": "",
}


class IdGenerator:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._last_millis = 0
        self._sequence = 0

    def next(self) -> int:
        with self._lock:
            millis = int(time.time() * 1000)
            if millis == self._last_millis:
                self._sequence = (self._sequence + 1) % 1000
                if self._sequence == 0:
                    while millis <= self._last_millis:
                        time.sleep(0.001)
                        millis = int(time.time() * 1000)
            else:
                self._sequence = 0

            self._last_millis = millis
            return (millis * 1000) + self._sequence


def utc_now() -> datetime:
    return datetime.now(UTC)


def ensure_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def normalize_text(value: str | None) -> str | None:
    if value is None:
        return None
    normalized = value.strip()
    return normalized or None


def normalize_port(value: int | str | None, *, strict: bool = True) -> int | None:
    if value is None:
        return None

    if isinstance(value, str):
        normalized_value = value.strip()
        if not normalized_value:
            return None
        value = normalized_value

    try:
        port = int(value)
    except (TypeError, ValueError) as error:
        if strict:
            raise ValueError("IPMI port must be a whole number between 1 and 65535.") from error
        return None

    if not 1 <= port <= 65535:
        if strict:
            raise ValueError("IPMI port must be a whole number between 1 and 65535.")
        return None

    return port


def normalize_device_tags(values: Iterable[str] | None) -> list[str]:
    normalized_tags: list[str] = []
    seen: set[str] = set()

    iterable_values = values.split(",") if isinstance(values, str) else (values or [])

    for value in iterable_values:
        normalized_value = normalize_text(str(value) if value is not None else None)
        if not normalized_value:
            continue

        lowered_value = normalized_value.casefold()
        if lowered_value in seen:
            continue

        seen.add(lowered_value)
        normalized_tags.append(normalized_value)

    normalized_tags.sort(key=str.lower)
    return normalized_tags[:20]


class ScyllaStore:
    def __init__(
        self,
        *,
        session: Session,
        heartbeat_ttl_seconds: int,
        operation_log_ttl_seconds: int,
        device_activity_ttl_seconds: int,
    ) -> None:
        self.session = session
        self.heartbeat_ttl_seconds = heartbeat_ttl_seconds
        self.operation_log_ttl_seconds = operation_log_ttl_seconds
        self.device_activity_ttl_seconds = device_activity_ttl_seconds
        self.id_generator = IdGenerator()

    def init_schema(self) -> None:
        log_ttl = max(0, self.operation_log_ttl_seconds)
        heartbeat_ttl = max(0, self.heartbeat_ttl_seconds)
        activity_ttl = max(0, self.device_activity_ttl_seconds)

        statements = [
            """
            CREATE TABLE IF NOT EXISTS users_by_id (
                id bigint PRIMARY KEY,
                username text,
                full_name text,
                password_hash text,
                role text,
                is_active boolean,
                created_at timestamp,
                updated_at timestamp,
                permission_can_view_devices boolean,
                permission_can_edit_devices boolean,
                permission_can_remote_control boolean,
                permission_can_batch_operation boolean,
                permission_can_view_alerts boolean,
                permission_can_view_logs boolean,
                permission_can_manage_users boolean
            )
            """,
            """
            CREATE TABLE IF NOT EXISTS users_by_username (
                username text PRIMARY KEY,
                id bigint,
                full_name text,
                password_hash text,
                role text,
                is_active boolean,
                created_at timestamp,
                updated_at timestamp,
                permission_can_view_devices boolean,
                permission_can_edit_devices boolean,
                permission_can_remote_control boolean,
                permission_can_batch_operation boolean,
                permission_can_view_alerts boolean,
                permission_can_view_logs boolean,
                permission_can_manage_users boolean
            )
            """,
            """
            CREATE TABLE IF NOT EXISTS devices_by_id (
                id bigint PRIMARY KEY,
                device_name text,
                device_type text,
                model text,
                cpu_info text,
                memory_info text,
                disk_info text,
                storage_info text,
                ip_address text,
                mac_address text,
                operating_system text,
                server_room text,
                rack_number text,
                rack_position text,
                status text,
                remarks text,
                tags_json text,
                last_heartbeat timestamp,
                created_at timestamp,
                updated_at timestamp,
                agent_token_hash text,
                metric_cpu_usage double,
                metric_memory_usage double,
                metric_disk_usage double,
                metric_network_up double,
                metric_network_down double,
                metric_uptime int,
                metric_last_heartbeat timestamp,
                metric_is_online boolean,
                metric_updated_at timestamp,
                ipmi_host text,
                ipmi_port int,
                ipmi_user text,
                ipmi_pass text
            )
            """,
            """
            CREATE TABLE IF NOT EXISTS devices_by_name (
                device_name text PRIMARY KEY,
                device_id bigint
            )
            """,
            f"""
            CREATE TABLE IF NOT EXISTS heartbeats_by_device (
                device_id bigint,
                created_at timestamp,
                id bigint,
                ip_address text,
                cpu_usage double,
                memory_usage double,
                disk_usage double,
                network_up double,
                network_down double,
                uptime int,
                PRIMARY KEY (device_id, created_at, id)
            ) WITH CLUSTERING ORDER BY (created_at DESC, id DESC)
              AND default_time_to_live = {heartbeat_ttl}
            """,
            f"""
            CREATE TABLE IF NOT EXISTS latest_process_snapshot_by_device (
                device_id bigint PRIMARY KEY,
                captured_at timestamp,
                processes_json text
            ) WITH default_time_to_live = {heartbeat_ttl}
            """,
            f"""
            CREATE TABLE IF NOT EXISTS activity_by_device (
                device_id bigint,
                created_at timestamp,
                id bigint,
                activity_type text,
                username text,
                source_ip text,
                terminal text,
                message text,
                PRIMARY KEY (device_id, created_at, id)
            ) WITH CLUSTERING ORDER BY (created_at DESC, id DESC)
              AND default_time_to_live = {activity_ttl}
            """,
            """
            CREATE TABLE IF NOT EXISTS alerts_by_id (
                id bigint PRIMARY KEY,
                device_id bigint,
                alert_type text,
                message text,
                severity text,
                status text,
                created_at timestamp,
                resolved_at timestamp
            )
            """,
            """
            CREATE TABLE IF NOT EXISTS alerts_by_bucket (
                bucket text,
                created_at timestamp,
                id bigint,
                device_id bigint,
                alert_type text,
                message text,
                severity text,
                status text,
                resolved_at timestamp,
                PRIMARY KEY (bucket, created_at, id)
            ) WITH CLUSTERING ORDER BY (created_at DESC, id DESC)
            """,
            """
            CREATE TABLE IF NOT EXISTS open_alerts_by_device (
                device_id bigint,
                alert_type text,
                alert_id bigint,
                PRIMARY KEY (device_id, alert_type)
            )
            """,
            """
            CREATE TABLE IF NOT EXISTS commands_by_id (
                id bigint PRIMARY KEY,
                device_id bigint,
                command_type text,
                status text,
                command_payload text,
                requested_by_user_id bigint,
                requested_by_username text,
                result_message text,
                error_message text,
                created_at timestamp,
                started_at timestamp,
                completed_at timestamp
            )
            """,
            """
            CREATE TABLE IF NOT EXISTS commands_by_device (
                device_id bigint,
                created_at timestamp,
                id bigint,
                command_type text,
                status text,
                command_payload text,
                requested_by_user_id bigint,
                requested_by_username text,
                result_message text,
                error_message text,
                started_at timestamp,
                completed_at timestamp,
                PRIMARY KEY (device_id, created_at, id)
            ) WITH CLUSTERING ORDER BY (created_at DESC, id DESC)
            """,
            """
            CREATE TABLE IF NOT EXISTS pending_commands_by_device (
                device_id bigint,
                created_at timestamp,
                id bigint,
                command_type text,
                PRIMARY KEY (device_id, created_at, id)
            ) WITH CLUSTERING ORDER BY (created_at ASC, id ASC)
            """,
            """
            CREATE TABLE IF NOT EXISTS app_settings_by_key (
                key text PRIMARY KEY,
                value text
            )
            """,
            f"""
            CREATE TABLE IF NOT EXISTS logs_by_bucket (
                bucket text,
                created_at timestamp,
                id bigint,
                user_id bigint,
                username text,
                action text,
                target_type text,
                target_id bigint,
                target_name text,
                result text,
                message text,
                PRIMARY KEY (bucket, created_at, id)
            ) WITH CLUSTERING ORDER BY (created_at DESC, id DESC)
              AND default_time_to_live = {log_ttl}
            """,
        ]

        for statement in statements:
            self.session.execute(statement)

        for statement in (
            "ALTER TABLE commands_by_id ADD command_payload text",
            "ALTER TABLE commands_by_device ADD command_payload text",
            "ALTER TABLE devices_by_id ADD ipmi_host text",
            "ALTER TABLE devices_by_id ADD ipmi_port int",
            "ALTER TABLE devices_by_id ADD ipmi_user text",
            "ALTER TABLE devices_by_id ADD ipmi_pass text",
            "ALTER TABLE devices_by_id ADD storage_info text",
            "ALTER TABLE devices_by_id ADD tags_json text",
        ):
            try:
                self.session.execute(statement)
            except Exception:  # noqa: BLE001
                continue

    def _execute(self, statement: str, params: Iterable[Any] | None = None):
        if params is None:
            return self.session.execute(statement)
        return self.session.execute(statement, tuple(params))

    def get_app_setting(self, key: str) -> str | None:
        row = self._execute("SELECT value FROM app_settings_by_key WHERE key = %s", [key]).one()
        if not row:
            return None
        value = row.get("value")
        return str(value) if value is not None else None

    def set_app_setting(self, key: str, value: str) -> None:
        self._execute(
            "INSERT INTO app_settings_by_key (key, value) VALUES (%s, %s)",
            [key, value],
        )

    def get_alert_settings(self) -> dict[str, float | int]:
        raw_value = self.get_app_setting(ALERT_SETTINGS_KEY)
        if not raw_value:
            return DEFAULT_ALERT_SETTINGS.copy()

        try:
            payload = json.loads(raw_value)
        except json.JSONDecodeError:
            return DEFAULT_ALERT_SETTINGS.copy()

        if not isinstance(payload, dict):
            return DEFAULT_ALERT_SETTINGS.copy()

        def read_threshold(key: str, default: float) -> float:
            value = payload.get(key, default)
            try:
                parsed = float(value)
            except (TypeError, ValueError):
                return default
            return min(100.0, max(1.0, parsed))

        timeout_value = payload.get("offline_timeout_seconds", DEFAULT_HEARTBEAT_TIMEOUT_SECONDS)
        try:
            offline_timeout_seconds = int(timeout_value)
        except (TypeError, ValueError):
            offline_timeout_seconds = DEFAULT_HEARTBEAT_TIMEOUT_SECONDS

        return {
            "cpu_threshold": read_threshold("cpu_threshold", DEFAULT_CPU_THRESHOLD),
            "memory_threshold": read_threshold("memory_threshold", DEFAULT_MEMORY_THRESHOLD),
            "disk_threshold": read_threshold("disk_threshold", DEFAULT_DISK_THRESHOLD),
            "offline_timeout_seconds": min(3600, max(30, offline_timeout_seconds)),
        }

    def save_alert_settings(
        self,
        *,
        cpu_threshold: float,
        memory_threshold: float,
        disk_threshold: float,
        offline_timeout_seconds: int,
    ) -> dict[str, float | int]:
        settings = {
            "cpu_threshold": min(100.0, max(1.0, float(cpu_threshold))),
            "memory_threshold": min(100.0, max(1.0, float(memory_threshold))),
            "disk_threshold": min(100.0, max(1.0, float(disk_threshold))),
            "offline_timeout_seconds": min(3600, max(30, int(offline_timeout_seconds))),
        }
        self.set_app_setting(
            ALERT_SETTINGS_KEY,
            json.dumps(settings, separators=(",", ":"), sort_keys=True),
        )
        return settings

    def get_telegram_settings(self) -> dict[str, Any]:
        raw_value = self.get_app_setting(TELEGRAM_SETTINGS_KEY)
        if not raw_value:
            return DEFAULT_TELEGRAM_SETTINGS.copy()

        try:
            payload = json.loads(raw_value)
        except json.JSONDecodeError:
            return DEFAULT_TELEGRAM_SETTINGS.copy()

        if not isinstance(payload, dict):
            return DEFAULT_TELEGRAM_SETTINGS.copy()

        return {
            "enabled": bool(payload.get("enabled", DEFAULT_TELEGRAM_SETTINGS["enabled"])),
            "bot_token": str(payload.get("bot_token", "") or "").strip(),
            "chat_id": str(payload.get("chat_id", "") or "").strip(),
            "send_resolved_alerts": bool(
                payload.get(
                    "send_resolved_alerts",
                    DEFAULT_TELEGRAM_SETTINGS["send_resolved_alerts"],
                )
            ),
        }

    def save_telegram_settings(
        self,
        *,
        enabled: bool,
        bot_token: str,
        chat_id: str,
        send_resolved_alerts: bool,
    ) -> dict[str, Any]:
        settings = {
            "enabled": bool(enabled),
            "bot_token": bot_token.strip(),
            "chat_id": chat_id.strip(),
            "send_resolved_alerts": bool(send_resolved_alerts),
        }

        if settings["enabled"] and (not settings["bot_token"] or not settings["chat_id"]):
            raise ValueError("Bot token and chat ID are required when Telegram reporting is enabled.")

        self.set_app_setting(
            TELEGRAM_SETTINGS_KEY,
            json.dumps(settings, separators=(",", ":"), sort_keys=True),
        )
        return settings

    def _get_agent_enrollment_payload(self) -> dict[str, Any]:
        raw_value = self.get_app_setting(AGENT_ENROLLMENT_SETTINGS_KEY)
        if not raw_value:
            return DEFAULT_AGENT_ENROLLMENT_SETTINGS.copy()

        try:
            payload = json.loads(raw_value)
        except json.JSONDecodeError:
            return DEFAULT_AGENT_ENROLLMENT_SETTINGS.copy()

        if not isinstance(payload, dict):
            return DEFAULT_AGENT_ENROLLMENT_SETTINGS.copy()

        return {
            "enabled": bool(payload.get("enabled", False)),
            "token_hash": str(payload.get("token_hash", "") or "").strip(),
            "token_value": str(payload.get("token_value", "") or "").strip(),
            "updated_at": str(payload.get("updated_at", "") or "").strip(),
        }

    def get_agent_enrollment_settings(self) -> dict[str, Any]:
        payload = self._get_agent_enrollment_payload()

        updated_at: datetime | None = None
        if payload["updated_at"]:
            try:
                updated_at = ensure_utc(datetime.fromisoformat(payload["updated_at"]))
            except ValueError:
                updated_at = None

        return {
            "enabled": bool(payload["enabled"]),
            "has_token": bool(payload["token_hash"]),
            "updated_at": updated_at,
        }

    def save_agent_enrollment_settings(self, *, enabled: bool) -> dict[str, Any]:
        payload = self._get_agent_enrollment_payload()
        if enabled and not payload["token_hash"]:
            raise ValueError("Generate an enrollment token first.")

        payload["enabled"] = bool(enabled)
        self.set_app_setting(
            AGENT_ENROLLMENT_SETTINGS_KEY,
            json.dumps(payload, separators=(",", ":"), sort_keys=True),
        )
        broadcast_workspace_refresh("agent_enrollment")
        return self.get_agent_enrollment_settings()

    def rotate_agent_enrollment_token(self) -> tuple[dict[str, Any], str]:
        enrollment_token = generate_device_token()
        payload = self._get_agent_enrollment_payload()
        payload["enabled"] = True
        payload["token_hash"] = get_password_hash(enrollment_token)
        payload["token_value"] = enrollment_token
        payload["updated_at"] = utc_now().isoformat()
        self.set_app_setting(
            AGENT_ENROLLMENT_SETTINGS_KEY,
            json.dumps(payload, separators=(",", ":"), sort_keys=True),
        )
        broadcast_workspace_refresh("agent_enrollment")
        return self.get_agent_enrollment_settings(), enrollment_token

    def clear_agent_enrollment_token(self) -> dict[str, Any]:
        payload = self._get_agent_enrollment_payload()
        payload["token_hash"] = ""
        payload["token_value"] = ""
        payload["updated_at"] = ""
        self.set_app_setting(
            AGENT_ENROLLMENT_SETTINGS_KEY,
            json.dumps(payload, separators=(",", ":"), sort_keys=True),
        )
        broadcast_workspace_refresh("agent_enrollment")
        return self.get_agent_enrollment_settings()

    def get_agent_enrollment_install_token(self) -> str | None:
        payload = self._get_agent_enrollment_payload()
        if not payload["enabled"] or not payload["token_hash"]:
            return None

        token_value = str(payload.get("token_value", "") or "").strip()
        return token_value or None

    def verify_agent_enrollment_token(self, enrollment_token: str) -> bool:
        payload = self._get_agent_enrollment_payload()
        token_hash = payload["token_hash"]
        if not payload["enabled"] or not token_hash or not enrollment_token:
            return False

        try:
            return verify_password(enrollment_token, token_hash)
        except Exception:  # noqa: BLE001
            return False

    def enroll_agent_device(
        self,
        *,
        enrollment_token: str,
        device_name: str,
        device_type: str | None = None,
        model: str | None = None,
        cpu_info: str | None = None,
        memory_info: str | None = None,
        disk_info: str | None = None,
        storage_info: str | None = None,
        ip_address: str | None = None,
        mac_address: str | None = None,
        operating_system: str | None = None,
        server_room: str | None = None,
        rack_number: str | None = None,
        rack_position: str | None = None,
        remarks: str | None = None,
        ipmi_host: str | None = None,
        ipmi_port: int | str | None = None,
        ipmi_user: str | None = None,
        ipmi_pass: str | None = None,
    ) -> tuple[Device, str, bool]:
        if not self.verify_agent_enrollment_token(enrollment_token):
            raise PermissionError("Invalid enrollment token.")

        normalized_device_name = normalize_text(device_name)
        if not normalized_device_name:
            raise ValueError("device_name is required.")

        next_agent_token = generate_device_token()
        next_agent_token_hash = get_password_hash(next_agent_token)
        existing_device = self.get_device_by_name(normalized_device_name)

        payload = {
            "device_type": normalize_text(device_type),
            "model": normalize_text(model),
            "cpu_info": normalize_text(cpu_info),
            "memory_info": normalize_text(memory_info),
            "disk_info": normalize_text(disk_info),
            "storage_info": normalize_text(storage_info),
            "ip_address": normalize_text(ip_address),
            "mac_address": normalize_text(mac_address),
            "operating_system": normalize_text(operating_system),
            "server_room": normalize_text(server_room),
            "rack_number": normalize_text(rack_number),
            "rack_position": normalize_text(rack_position),
            "remarks": normalize_text(remarks),
            "ipmi_host": normalize_text(ipmi_host),
            "ipmi_port": normalize_port(ipmi_port),
            "ipmi_user": normalize_text(ipmi_user),
            "ipmi_pass": normalize_text(ipmi_pass),
        }

        if existing_device:
            for field, value in payload.items():
                if value is not None:
                    setattr(existing_device, field, value)
            existing_device.agent_token_hash = next_agent_token_hash
            device = self.update_device(existing_device)
            return device, next_agent_token, False

        device = self.create_device(
            device_name=normalized_device_name,
            status="offline",
            agent_token_hash=next_agent_token_hash,
            **{field: value for field, value in payload.items() if value is not None},
        )
        return device, next_agent_token, True

    def send_telegram_test_report(self, *, requested_by: str | None = None) -> None:
        settings = self.get_telegram_settings()
        if not settings["enabled"]:
            raise ValueError("Telegram reporting is disabled.")
        if not settings["bot_token"] or not settings["chat_id"]:
            raise ValueError("Bot token and chat ID must be configured first.")

        requested_by_label = requested_by or "system"
        message = (
            "Device Monitor test report\n"
            f"Requested by: {requested_by_label}\n"
            f"Sent at: {utc_now().strftime('%Y-%m-%d %H:%M:%S UTC')}\n"
            "Telegram reporting is configured correctly."
        )
        self._send_telegram_message(message, settings=settings)

    def _permission_flags_from_role(
        self,
        role: str,
        values: dict[str, bool] | None = None,
    ) -> dict[str, bool]:
        if role == "admin":
            return {
                "can_view_devices": True,
                "can_edit_devices": True,
                "can_remote_control": True,
                "can_batch_operation": True,
                "can_view_alerts": True,
                "can_view_logs": True,
                "can_manage_users": True,
            }

        defaults = PermissionUpdate().model_dump()
        if values:
            defaults.update(values)
        return defaults

    def _permission_from_row(self, user_id: int, row: dict[str, Any]) -> Permission:
        return Permission(
            id=user_id,
            user_id=user_id,
            can_view_devices=bool(row.get("can_view_devices", row.get("permission_can_view_devices"))),
            can_edit_devices=bool(row.get("can_edit_devices", row.get("permission_can_edit_devices"))),
            can_remote_control=bool(row.get("can_remote_control", row.get("permission_can_remote_control"))),
            can_batch_operation=bool(row.get("can_batch_operation", row.get("permission_can_batch_operation"))),
            can_view_alerts=bool(row.get("can_view_alerts", row.get("permission_can_view_alerts"))),
            can_view_logs=bool(row.get("can_view_logs", row.get("permission_can_view_logs"))),
            can_manage_users=bool(row.get("can_manage_users", row.get("permission_can_manage_users"))),
        )

    def _user_from_row(self, row: dict[str, Any] | None) -> User | None:
        if not row:
            return None
        user_id = int(row["id"])
        return User(
            id=user_id,
            username=row["username"],
            full_name=row.get("full_name"),
            password_hash=row["password_hash"],
            role=row["role"],
            is_active=bool(row["is_active"]),
            created_at=ensure_utc(row["created_at"]) or utc_now(),
            updated_at=ensure_utc(row["updated_at"]) or utc_now(),
            permissions=self._permission_from_row(user_id, row),
        )

    def _save_user(self, user: User, *, old_username: str | None = None) -> User:
        flags = self._permission_flags_from_role(
            user.role,
            {
                "can_view_devices": user.permissions.can_view_devices if user.permissions else False,
                "can_edit_devices": user.permissions.can_edit_devices if user.permissions else False,
                "can_remote_control": user.permissions.can_remote_control if user.permissions else False,
                "can_batch_operation": user.permissions.can_batch_operation if user.permissions else False,
                "can_view_alerts": user.permissions.can_view_alerts if user.permissions else False,
                "can_view_logs": user.permissions.can_view_logs if user.permissions else False,
                "can_manage_users": user.permissions.can_manage_users if user.permissions else False,
            },
        )
        permission = self._permission_from_row(user.id, flags)
        values = [
            user.id,
            user.username,
            user.full_name,
            user.password_hash,
            user.role,
            user.is_active,
            user.created_at,
            user.updated_at,
            permission.can_view_devices,
            permission.can_edit_devices,
            permission.can_remote_control,
            permission.can_batch_operation,
            permission.can_view_alerts,
            permission.can_view_logs,
            permission.can_manage_users,
        ]
        self._execute(
            """
            INSERT INTO users_by_id (
                id, username, full_name, password_hash, role, is_active, created_at, updated_at,
                permission_can_view_devices, permission_can_edit_devices, permission_can_remote_control,
                permission_can_batch_operation, permission_can_view_alerts, permission_can_view_logs,
                permission_can_manage_users
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            values,
        )
        self._execute(
            """
            INSERT INTO users_by_username (
                username, id, full_name, password_hash, role, is_active, created_at, updated_at,
                permission_can_view_devices, permission_can_edit_devices, permission_can_remote_control,
                permission_can_batch_operation, permission_can_view_alerts, permission_can_view_logs,
                permission_can_manage_users
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            [user.username, *values[0:1], *values[2:]],
        )
        if old_username and old_username != user.username:
            self._execute("DELETE FROM users_by_username WHERE username = %s", [old_username])
        user.permissions = permission
        broadcast_workspace_refresh("users")
        return user

    def list_users(self, *, skip: int = 0, limit: int = 100) -> list[User]:
        rows = self._execute("SELECT * FROM users_by_id")
        users = [user for row in rows if (user := self._user_from_row(row))]
        users.sort(key=lambda user: user.id)
        return users[skip : skip + limit]

    def get_user_by_id(self, user_id: int) -> User | None:
        row = self._execute("SELECT * FROM users_by_id WHERE id = %s", [user_id]).one()
        return self._user_from_row(row)

    def get_user_by_username(self, username: str) -> User | None:
        row = self._execute("SELECT * FROM users_by_username WHERE username = %s", [username]).one()
        return self._user_from_row(row)

    def create_user(
        self,
        *,
        username: str,
        full_name: str | None,
        password_hash: str,
        role: str,
        is_active: bool,
        permissions: dict[str, bool] | None = None,
    ) -> User:
        now = utc_now()
        user_id = self.id_generator.next()
        user = User(
            id=user_id,
            username=username,
            full_name=normalize_text(full_name),
            password_hash=password_hash,
            role=role,
            is_active=is_active,
            created_at=now,
            updated_at=now,
            permissions=self._permission_from_row(
                user_id,
                self._permission_flags_from_role(role, permissions),
            ),
        )
        return self._save_user(user)

    def update_user(self, user: User, *, old_username: str | None = None) -> User:
        user.updated_at = utc_now()
        return self._save_user(user, old_username=old_username)

    def _build_metric_from_row(self, device_id: int, row: dict[str, Any]) -> DeviceMetric | None:
        metric_last_heartbeat = ensure_utc(row.get("metric_last_heartbeat"))
        if metric_last_heartbeat is None:
            return None

        return DeviceMetric(
            id=device_id,
            device_id=device_id,
            cpu_usage=row.get("metric_cpu_usage"),
            memory_usage=row.get("metric_memory_usage"),
            disk_usage=row.get("metric_disk_usage"),
            network_up=row.get("metric_network_up"),
            network_down=row.get("metric_network_down"),
            uptime=row.get("metric_uptime"),
            last_heartbeat=metric_last_heartbeat,
            is_online=bool(row.get("metric_is_online")),
            updated_at=ensure_utc(row.get("metric_updated_at")) or metric_last_heartbeat,
        )

    def _serialize_device_tags(self, tags: Iterable[str] | None) -> str | None:
        normalized_tags = normalize_device_tags(tags)
        if not normalized_tags:
            return None
        return json.dumps(normalized_tags, separators=(",", ":"), ensure_ascii=True)

    def _deserialize_device_tags(self, value: Any) -> list[str]:
        if not value:
            return []

        if isinstance(value, (list, tuple, set)):
            return normalize_device_tags(value)

        if isinstance(value, str):
            try:
                parsed_value = json.loads(value)
            except json.JSONDecodeError:
                return normalize_device_tags(value.split(","))

            if isinstance(parsed_value, list):
                return normalize_device_tags(parsed_value)

        return []

    def _device_from_row(self, row: dict[str, Any] | None) -> Device | None:
        if not row:
            return None
        device_id = int(row["id"])
        return Device(
            id=device_id,
            device_name=row["device_name"],
            device_type=row.get("device_type"),
            model=row.get("model"),
            cpu_info=row.get("cpu_info"),
            memory_info=row.get("memory_info"),
            disk_info=row.get("disk_info"),
            storage_info=row.get("storage_info"),
            ip_address=row.get("ip_address"),
            mac_address=row.get("mac_address"),
            operating_system=row.get("operating_system"),
            server_room=row.get("server_room"),
            rack_number=row.get("rack_number"),
            rack_position=row.get("rack_position"),
            status=row.get("status") or "offline",
            remarks=row.get("remarks"),
            last_heartbeat=ensure_utc(row.get("last_heartbeat")),
            created_at=ensure_utc(row["created_at"]) or utc_now(),
            updated_at=ensure_utc(row["updated_at"]) or utc_now(),
            tags=self._deserialize_device_tags(row.get("tags_json")),
            agent_token_hash=row.get("agent_token_hash"),
            ipmi_host=row.get("ipmi_host"),
            ipmi_port=normalize_port(row.get("ipmi_port"), strict=False),
            ipmi_user=row.get("ipmi_user"),
            ipmi_pass=row.get("ipmi_pass"),
            metric=self._build_metric_from_row(device_id, row),
        )

    def _save_device(self, device: Device, *, old_name: str | None = None) -> Device:
        metric = device.metric
        self._execute(
            """
            INSERT INTO devices_by_id (
                id, device_name, device_type, model, cpu_info, memory_info, disk_info, storage_info, ip_address,
                mac_address, operating_system, server_room, rack_number, rack_position, status,
                remarks, tags_json, last_heartbeat, created_at, updated_at, agent_token_hash, ipmi_host,
                ipmi_port, ipmi_user, ipmi_pass,
                metric_cpu_usage, metric_memory_usage, metric_disk_usage, metric_network_up,
                metric_network_down, metric_uptime, metric_last_heartbeat, metric_is_online,
                metric_updated_at
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            [
                device.id,
                device.device_name,
                device.device_type,
                device.model,
                device.cpu_info,
                device.memory_info,
                device.disk_info,
                device.storage_info,
                device.ip_address,
                device.mac_address,
                device.operating_system,
                device.server_room,
                device.rack_number,
                device.rack_position,
                device.status,
                device.remarks,
                self._serialize_device_tags(device.tags),
                device.last_heartbeat,
                device.created_at,
                device.updated_at,
                device.agent_token_hash,
                device.ipmi_host,
                device.ipmi_port,
                device.ipmi_user,
                device.ipmi_pass,
                metric.cpu_usage if metric else None,
                metric.memory_usage if metric else None,
                metric.disk_usage if metric else None,
                metric.network_up if metric else None,
                metric.network_down if metric else None,
                metric.uptime if metric else None,
                metric.last_heartbeat if metric else None,
                metric.is_online if metric else None,
                metric.updated_at if metric else None,
            ],
        )
        self._execute(
            "INSERT INTO devices_by_name (device_name, device_id) VALUES (%s, %s)",
            [device.device_name, device.id],
        )
        if old_name and old_name != device.device_name:
            self._execute("DELETE FROM devices_by_name WHERE device_name = %s", [old_name])
        return device

    def list_devices(self, *, skip: int = 0, limit: int = 100, tag: str | None = None) -> list[Device]:
        rows = self._execute("SELECT * FROM devices_by_id")
        devices = [device for row in rows if (device := self._device_from_row(row))]
        normalized_tag = normalize_text(tag)
        if normalized_tag:
            normalized_tag_value = normalized_tag.casefold()
            devices = [
                device
                for device in devices
                if any(device_tag.casefold() == normalized_tag_value for device_tag in device.tags)
            ]
        devices.sort(key=lambda device: device.device_name.lower())
        return devices[skip : skip + limit]

    def get_device_by_id(self, device_id: int) -> Device | None:
        row = self._execute("SELECT * FROM devices_by_id WHERE id = %s", [device_id]).one()
        return self._device_from_row(row)

    def get_device_by_name(self, device_name: str) -> Device | None:
        mapping = self._execute(
            "SELECT device_id FROM devices_by_name WHERE device_name = %s",
            [device_name],
        ).one()
        if not mapping:
            return None
        return self.get_device_by_id(int(mapping["device_id"]))

    def create_device(self, **kwargs: Any) -> Device:
        now = utc_now()
        device = Device(
            id=self.id_generator.next(),
            device_name=kwargs["device_name"],
            device_type=normalize_text(kwargs.get("device_type")),
            model=normalize_text(kwargs.get("model")),
            cpu_info=normalize_text(kwargs.get("cpu_info")),
            memory_info=normalize_text(kwargs.get("memory_info")),
            disk_info=normalize_text(kwargs.get("disk_info")),
            storage_info=normalize_text(kwargs.get("storage_info")),
            ip_address=normalize_text(kwargs.get("ip_address")),
            mac_address=normalize_text(kwargs.get("mac_address")),
            operating_system=normalize_text(kwargs.get("operating_system")),
            server_room=normalize_text(kwargs.get("server_room")),
            rack_number=normalize_text(kwargs.get("rack_number")),
            rack_position=normalize_text(kwargs.get("rack_position")),
            status=normalize_text(kwargs.get("status")) or "offline",
            remarks=normalize_text(kwargs.get("remarks")),
            ipmi_host=normalize_text(kwargs.get("ipmi_host")),
            ipmi_port=normalize_port(kwargs.get("ipmi_port")),
            ipmi_user=normalize_text(kwargs.get("ipmi_user")),
            ipmi_pass=normalize_text(kwargs.get("ipmi_pass")),
            last_heartbeat=kwargs.get("last_heartbeat"),
            created_at=now,
            updated_at=now,
            tags=normalize_device_tags(kwargs.get("tags")),
            agent_token_hash=kwargs.get("agent_token_hash"),
        )
        return self._save_device(device)

    def update_device(self, device: Device, *, old_name: str | None = None) -> Device:
        device.tags = normalize_device_tags(device.tags)
        device.updated_at = utc_now()
        return self._save_device(device, old_name=old_name)

    def delete_device(self, device: Device) -> None:
        commands = self.list_recent_commands(device.id, limit=1000)
        for command in commands:
            self.delete_command(command)

        alerts = self.list_alerts(device_id=device.id, skip=0, limit=1000)
        for alert in alerts:
            self.delete_alert(alert)

        self._execute("DELETE FROM heartbeats_by_device WHERE device_id = %s", [device.id])
        self._execute("DELETE FROM activity_by_device WHERE device_id = %s", [device.id])
        self._execute("DELETE FROM latest_process_snapshot_by_device WHERE device_id = %s", [device.id])
        self._execute("DELETE FROM pending_commands_by_device WHERE device_id = %s", [device.id])
        self._execute("DELETE FROM commands_by_device WHERE device_id = %s", [device.id])
        self._execute("DELETE FROM devices_by_id WHERE id = %s", [device.id])
        self._execute("DELETE FROM devices_by_name WHERE device_name = %s", [device.device_name])

    def _process_from_payload(self, payload_process: Any) -> DeviceProcess:
        if hasattr(payload_process, "model_dump"):
            values = payload_process.model_dump()
        elif isinstance(payload_process, dict):
            values = payload_process
        else:
            values = {
                "pid": getattr(payload_process, "pid"),
                "process_name": getattr(payload_process, "process_name"),
                "cpu_usage": getattr(payload_process, "cpu_usage", None),
                "memory_usage": getattr(payload_process, "memory_usage", None),
                "memory_mb": getattr(payload_process, "memory_mb", None),
                "status": getattr(payload_process, "status", None),
                "username": getattr(payload_process, "username", None),
            }

        return DeviceProcess(
            pid=int(values["pid"]),
            process_name=str(values["process_name"]),
            cpu_usage=values.get("cpu_usage"),
            memory_usage=values.get("memory_usage"),
            memory_mb=values.get("memory_mb"),
            status=values.get("status"),
            username=values.get("username"),
        )

    def _process_from_row(self, row: dict[str, Any] | None) -> DeviceProcess | None:
        if not row:
            return None
        try:
            return DeviceProcess(
                pid=int(row["pid"]),
                process_name=str(row["process_name"]),
                cpu_usage=row.get("cpu_usage"),
                memory_usage=row.get("memory_usage"),
                memory_mb=row.get("memory_mb"),
                status=row.get("status"),
                username=row.get("username"),
            )
        except (KeyError, TypeError, ValueError):
            return None

    def _serialize_processes(self, processes: list[Any]) -> str:
        return json.dumps(
            [
                {
                    "pid": process.pid,
                    "process_name": process.process_name,
                    "cpu_usage": process.cpu_usage,
                    "memory_usage": process.memory_usage,
                    "memory_mb": process.memory_mb,
                    "status": process.status,
                    "username": process.username,
                }
                for process in (self._process_from_payload(item) for item in processes)
            ],
            separators=(",", ":"),
        )

    def _deserialize_processes(self, value: str | None) -> list[DeviceProcess]:
        if not value:
            return []

        try:
            items = json.loads(value)
        except json.JSONDecodeError:
            return []

        if not isinstance(items, list):
            return []

        return [process for item in items if (process := self._process_from_row(item))]

    def save_latest_process_snapshot(
        self,
        *,
        device_id: int,
        captured_at: datetime,
        processes: list[Any],
    ) -> tuple[datetime, list[DeviceProcess]]:
        process_entries = [self._process_from_payload(item) for item in processes]
        self._execute(
            """
            INSERT INTO latest_process_snapshot_by_device (
                device_id, captured_at, processes_json
            ) VALUES (%s, %s, %s)
            """,
            [
                device_id,
                captured_at,
                self._serialize_processes(process_entries),
            ],
        )
        return captured_at, process_entries

    def get_latest_process_snapshot(self, device_id: int) -> tuple[datetime | None, list[DeviceProcess]]:
        row = self._execute(
            """
            SELECT captured_at, processes_json
            FROM latest_process_snapshot_by_device
            WHERE device_id = %s
            """,
            [device_id],
        ).one()
        if not row:
            return None, []
        return ensure_utc(row.get("captured_at")), self._deserialize_processes(row.get("processes_json"))

    def _activity_from_row(self, row: dict[str, Any] | None) -> DeviceActivity | None:
        if not row:
            return None
        try:
            return DeviceActivity(
                id=int(row["id"]),
                device_id=int(row["device_id"]),
                activity_type=str(row["activity_type"]),
                message=str(row["message"]),
                created_at=ensure_utc(row.get("created_at")) or utc_now(),
                username=normalize_text(row.get("username")),
                source_ip=normalize_text(row.get("source_ip")),
                terminal=normalize_text(row.get("terminal")),
            )
        except (KeyError, TypeError, ValueError):
            return None

    def _activity_from_payload(self, payload_activity: Any) -> DeviceActivity:
        if hasattr(payload_activity, "model_dump"):
            values = payload_activity.model_dump()
        elif isinstance(payload_activity, dict):
            values = payload_activity
        else:
            values = {
                "activity_type": getattr(payload_activity, "activity_type"),
                "message": getattr(payload_activity, "message"),
                "username": getattr(payload_activity, "username", None),
                "source_ip": getattr(payload_activity, "source_ip", None),
                "terminal": getattr(payload_activity, "terminal", None),
                "timestamp": getattr(payload_activity, "timestamp", None),
            }

        return DeviceActivity(
            id=0,
            device_id=0,
            activity_type=normalize_text(values.get("activity_type")) or "activity",
            message=normalize_text(values.get("message")) or "Machine activity detected.",
            created_at=ensure_utc(values.get("timestamp")) or utc_now(),
            username=normalize_text(values.get("username")),
            source_ip=normalize_text(values.get("source_ip")),
            terminal=normalize_text(values.get("terminal")),
        )

    def save_device_activity(
        self,
        *,
        device_id: int,
        activities: list[Any],
    ) -> list[DeviceActivity]:
        saved_entries: list[DeviceActivity] = []

        for raw_activity in activities:
            activity = self._activity_from_payload(raw_activity)
            saved_entry = DeviceActivity(
                id=self.id_generator.next(),
                device_id=device_id,
                activity_type=activity.activity_type,
                message=activity.message,
                created_at=activity.created_at,
                username=activity.username,
                source_ip=activity.source_ip,
                terminal=activity.terminal,
            )
            self._execute(
                """
                INSERT INTO activity_by_device (
                    device_id, created_at, id, activity_type, username, source_ip, terminal, message
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                """,
                [
                    saved_entry.device_id,
                    saved_entry.created_at,
                    saved_entry.id,
                    saved_entry.activity_type,
                    saved_entry.username,
                    saved_entry.source_ip,
                    saved_entry.terminal,
                    saved_entry.message,
                ],
            )
            saved_entries.append(saved_entry)

        return saved_entries

    def list_recent_device_activity(self, device_id: int, *, limit: int = 20) -> list[DeviceActivity]:
        rows = self._execute(
            "SELECT * FROM activity_by_device WHERE device_id = %s LIMIT %s",
            [device_id, limit],
        )
        return [activity for row in rows if (activity := self._activity_from_row(row))]

    def _heartbeat_from_row(self, row: dict[str, Any] | None) -> HeartbeatLog | None:
        if not row:
            return None
        return HeartbeatLog(
            id=int(row["id"]),
            device_id=int(row["device_id"]),
            created_at=ensure_utc(row["created_at"]) or utc_now(),
            ip_address=row.get("ip_address"),
            cpu_usage=row.get("cpu_usage"),
            memory_usage=row.get("memory_usage"),
            disk_usage=row.get("disk_usage"),
            network_up=row.get("network_up"),
            network_down=row.get("network_down"),
            uptime=row.get("uptime"),
        )

    def list_recent_heartbeats(self, device_id: int, *, limit: int = 10) -> list[HeartbeatLog]:
        rows = self._execute(
            "SELECT * FROM heartbeats_by_device WHERE device_id = %s LIMIT %s",
            [device_id, limit],
        )
        return [heartbeat for row in rows if (heartbeat := self._heartbeat_from_row(row))]

    def _insert_heartbeat_log(self, heartbeat_log: HeartbeatLog) -> HeartbeatLog:
        self._execute(
            """
            INSERT INTO heartbeats_by_device (
                device_id, created_at, id, ip_address, cpu_usage, memory_usage,
                disk_usage, network_up, network_down, uptime
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            [
                heartbeat_log.device_id,
                heartbeat_log.created_at,
                heartbeat_log.id,
                heartbeat_log.ip_address,
                heartbeat_log.cpu_usage,
                heartbeat_log.memory_usage,
                heartbeat_log.disk_usage,
                heartbeat_log.network_up,
                heartbeat_log.network_down,
                heartbeat_log.uptime,
            ],
        )
        return heartbeat_log

    def _alert_from_row(self, row: dict[str, Any] | None) -> Alert | None:
        if not row:
            return None
        return Alert(
            id=int(row["id"]),
            device_id=int(row["device_id"]),
            alert_type=row["alert_type"],
            message=row["message"],
            severity=row["severity"],
            status=row["status"],
            created_at=ensure_utc(row["created_at"]) or utc_now(),
            resolved_at=ensure_utc(row.get("resolved_at")),
        )

    def get_alert_by_id(self, alert_id: int) -> Alert | None:
        row = self._execute("SELECT * FROM alerts_by_id WHERE id = %s", [alert_id]).one()
        return self._alert_from_row(row)

    def _save_alert(self, alert: Alert) -> Alert:
        self._execute(
            """
            INSERT INTO alerts_by_id (
                id, device_id, alert_type, message, severity, status, created_at, resolved_at
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
            """,
            [
                alert.id,
                alert.device_id,
                alert.alert_type,
                alert.message,
                alert.severity,
                alert.status,
                alert.created_at,
                alert.resolved_at,
            ],
        )
        self._execute(
            """
            INSERT INTO alerts_by_bucket (
                bucket, created_at, id, device_id, alert_type, message, severity, status, resolved_at
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            [
                ALERTS_BUCKET,
                alert.created_at,
                alert.id,
                alert.device_id,
                alert.alert_type,
                alert.message,
                alert.severity,
                alert.status,
                alert.resolved_at,
            ],
        )
        if alert.status == "open":
            self._execute(
                """
                INSERT INTO open_alerts_by_device (device_id, alert_type, alert_id)
                VALUES (%s, %s, %s)
                """,
                [alert.device_id, alert.alert_type, alert.id],
            )
        else:
            self._execute(
                "DELETE FROM open_alerts_by_device WHERE device_id = %s AND alert_type = %s",
                [alert.device_id, alert.alert_type],
            )
        broadcast_workspace_refresh("alerts")
        return alert

    def delete_alert(self, alert: Alert) -> None:
        self._execute("DELETE FROM alerts_by_id WHERE id = %s", [alert.id])
        self._execute(
            "DELETE FROM alerts_by_bucket WHERE bucket = %s AND created_at = %s AND id = %s",
            [ALERTS_BUCKET, alert.created_at, alert.id],
        )
        self._execute(
            "DELETE FROM open_alerts_by_device WHERE device_id = %s AND alert_type = %s",
            [alert.device_id, alert.alert_type],
        )

    def get_open_alert(self, *, device_id: int, alert_type: str) -> Alert | None:
        mapping = self._execute(
            """
            SELECT alert_id FROM open_alerts_by_device
            WHERE device_id = %s AND alert_type = %s
            """,
            [device_id, alert_type],
        ).one()
        if not mapping:
            return None
        alert = self.get_alert_by_id(int(mapping["alert_id"]))
        if not alert or alert.status != "open":
            self._execute(
                "DELETE FROM open_alerts_by_device WHERE device_id = %s AND alert_type = %s",
                [device_id, alert_type],
            )
            return None
        return alert

    def _send_telegram_message(
        self,
        message: str,
        *,
        settings: dict[str, Any] | None = None,
    ) -> None:
        telegram_settings = settings or self.get_telegram_settings()
        bot_token = str(telegram_settings.get("bot_token") or "").strip()
        chat_id = str(telegram_settings.get("chat_id") or "").strip()
        if not telegram_settings.get("enabled"):
            raise ValueError("Telegram reporting is disabled.")
        if not bot_token or not chat_id:
            raise ValueError("Telegram bot token and chat ID are required.")

        payload = urllib.parse.urlencode(
            {
                "chat_id": chat_id,
                "text": message,
            }
        ).encode("utf-8")
        request = urllib.request.Request(
            url=f"https://api.telegram.org/bot{bot_token}/sendMessage",
            data=payload,
            method="POST",
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )

        try:
            with urllib.request.urlopen(request, timeout=10) as response:
                raw_body = response.read().decode("utf-8")
        except urllib.error.HTTPError as error:
            detail = error.read().decode("utf-8", errors="ignore")
            raise RuntimeError(f"Telegram send failed: {error.code} {detail}") from error
        except urllib.error.URLError as error:
            raise RuntimeError(f"Telegram send failed: {error.reason}") from error

        try:
            body = json.loads(raw_body) if raw_body else {}
        except json.JSONDecodeError:
            body = {}

        if body and not body.get("ok", True):
            raise RuntimeError(f"Telegram send failed: {body.get('description', 'Unknown error.')}")

    def _notify_telegram_about_alert(self, alert: Alert) -> None:
        settings = self.get_telegram_settings()
        if not settings["enabled"]:
            return
        if alert.status == "resolved" and not settings["send_resolved_alerts"]:
            return

        device = self.get_device_by_id(alert.device_id)
        device_name = device.device_name if device else f"Device #{alert.device_id}"
        heading = "Alert resolved" if alert.status == "resolved" else "Alert opened"
        lines = [
            f"Device Monitor {heading}",
            f"Device: {device_name}",
            f"Type: {alert.alert_type}",
            f"Severity: {alert.severity}",
            f"Status: {alert.status}",
            f"Message: {alert.message}",
            f"Time: {alert.created_at.strftime('%Y-%m-%d %H:%M:%S UTC')}",
        ]
        if alert.resolved_at:
            lines.append(f"Resolved at: {alert.resolved_at.strftime('%Y-%m-%d %H:%M:%S UTC')}")

        try:
            self._send_telegram_message("\n".join(lines), settings=settings)
        except Exception as error:  # noqa: BLE001
            print(f"[Telegram] {error}", flush=True)

    def _build_telegram_device_lines(self, devices: Iterable[Device]) -> list[str]:
        device_names = [device.device_name for device in devices]
        if not device_names:
            return []

        if len(device_names) == 1:
            return [f"Device: {device_names[0]}"]

        preview_names = ", ".join(device_names[:10])
        if len(device_names) > 10:
            preview_names = f"{preview_names}, +{len(device_names) - 10} more"

        return [
            f"Devices: {len(device_names)}",
            f"Names: {preview_names}",
        ]

    def notify_telegram_about_admin_action(
        self,
        *,
        action: str,
        devices: Iterable[Device],
        requested_by: User | None = None,
        method: str | None = None,
        status: str | None = None,
        extra_lines: Iterable[str] | None = None,
    ) -> None:
        settings = self.get_telegram_settings()
        if not settings["enabled"]:
            return

        lines = [
            "Device Monitor admin action",
            f"Action: {action}",
            f"Requested by: {requested_by.username if requested_by else 'system'}",
        ]
        lines.extend(self._build_telegram_device_lines(devices))

        if method:
            lines.append(f"Method: {method}")
        if status:
            lines.append(f"Status: {status}")

        if extra_lines:
            lines.extend(line for line in extra_lines if line)

        lines.append(f"Time: {utc_now().strftime('%Y-%m-%d %H:%M:%S UTC')}")

        try:
            self._send_telegram_message("\n".join(lines), settings=settings)
        except Exception as error:  # noqa: BLE001
            print(f"[Telegram] {error}", flush=True)

    def create_alert_if_needed(
        self,
        *,
        device_id: int,
        alert_type: str,
        message: str,
        severity: str,
    ) -> Alert | None:
        existing = self.get_open_alert(device_id=device_id, alert_type=alert_type)
        if existing:
            return None

        alert = Alert(
            id=self.id_generator.next(),
            device_id=device_id,
            alert_type=alert_type,
            message=message,
            severity=severity,
            status="open",
            created_at=utc_now(),
        )
        saved_alert = self._save_alert(alert)
        self._notify_telegram_about_alert(saved_alert)
        return saved_alert

    def resolve_alert(self, alert: Alert) -> Alert:
        alert.status = "resolved"
        alert.resolved_at = utc_now()
        saved_alert = self._save_alert(alert)
        self._notify_telegram_about_alert(saved_alert)
        return saved_alert

    def list_alerts(
        self,
        *,
        status: str | None = None,
        severity: str | None = None,
        device_id: int | None = None,
        skip: int = 0,
        limit: int = 100,
    ) -> list[Alert]:
        rows = self._execute(
            "SELECT * FROM alerts_by_bucket WHERE bucket = %s LIMIT %s",
            [ALERTS_BUCKET, max(limit + skip + 250, 500)],
        )
        alerts = [alert for row in rows if (alert := self._alert_from_row(row))]
        if status:
            alerts = [alert for alert in alerts if alert.status == status]
        if severity:
            alerts = [alert for alert in alerts if alert.severity == severity]
        if device_id is not None:
            alerts = [alert for alert in alerts if alert.device_id == device_id]
        return alerts[skip : skip + limit]

    def _log_from_row(self, row: dict[str, Any] | None) -> OperationLog | None:
        if not row:
            return None
        return OperationLog(
            id=int(row["id"]),
            user_id=row.get("user_id"),
            username=row.get("username"),
            action=row["action"],
            target_type=row["target_type"],
            target_id=row.get("target_id"),
            target_name=row.get("target_name"),
            result=row["result"],
            message=row["message"],
            created_at=ensure_utc(row["created_at"]) or utc_now(),
        )

    def log_operation(
        self,
        *,
        action: str,
        target_type: str,
        result: str,
        message: str,
        user: User | None = None,
        username: str | None = None,
        target_id: int | None = None,
        target_name: str | None = None,
    ) -> OperationLog:
        log_entry = OperationLog(
            id=self.id_generator.next(),
            user_id=user.id if user else None,
            username=user.username if user else username,
            action=action,
            target_type=target_type,
            target_id=target_id,
            target_name=target_name,
            result=result,
            message=message,
            created_at=utc_now(),
        )
        self._execute(
            """
            INSERT INTO logs_by_bucket (
                bucket, created_at, id, user_id, username, action, target_type,
                target_id, target_name, result, message
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            [
                LOGS_BUCKET,
                log_entry.created_at,
                log_entry.id,
                log_entry.user_id,
                log_entry.username,
                log_entry.action,
                log_entry.target_type,
                log_entry.target_id,
                log_entry.target_name,
                log_entry.result,
                log_entry.message,
            ],
        )
        broadcast_workspace_refresh("logs")
        return log_entry

    def list_logs(
        self,
        *,
        username: str | None = None,
        action: str | None = None,
        skip: int = 0,
        limit: int = 100,
    ) -> list[OperationLog]:
        rows = self._execute(
            "SELECT * FROM logs_by_bucket WHERE bucket = %s LIMIT %s",
            [LOGS_BUCKET, max(limit + skip + 250, 500)],
        )
        logs = [log_entry for row in rows if (log_entry := self._log_from_row(row))]
        if username:
            logs = [log_entry for log_entry in logs if log_entry.username == username]
        if action:
            logs = [log_entry for log_entry in logs if log_entry.action == action]
        return logs[skip : skip + limit]

    def _command_from_row(self, row: dict[str, Any] | None) -> DeviceCommand | None:
        if not row:
            return None
        return DeviceCommand(
            id=int(row["id"]),
            device_id=int(row["device_id"]),
            command_type=row["command_type"],
            status=row["status"],
            command_payload=self._deserialize_command_payload(row.get("command_payload")),
            requested_by_user_id=row.get("requested_by_user_id"),
            requested_by_username=row.get("requested_by_username"),
            result_message=row.get("result_message"),
            error_message=row.get("error_message"),
            created_at=ensure_utc(row["created_at"]) or utc_now(),
            started_at=ensure_utc(row.get("started_at")),
            completed_at=ensure_utc(row.get("completed_at")),
        )

    def _save_command(self, command: DeviceCommand) -> DeviceCommand:
        self._execute(
            """
            INSERT INTO commands_by_id (
                id, device_id, command_type, status, command_payload, requested_by_user_id,
                requested_by_username, result_message, error_message, created_at, started_at,
                completed_at
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            [
                command.id,
                command.device_id,
                command.command_type,
                command.status,
                self._serialize_command_payload(command.command_payload),
                command.requested_by_user_id,
                command.requested_by_username,
                command.result_message,
                command.error_message,
                command.created_at,
                command.started_at,
                command.completed_at,
            ],
        )
        self._execute(
            """
            INSERT INTO commands_by_device (
                device_id, created_at, id, command_type, status, command_payload,
                requested_by_user_id, requested_by_username, result_message, error_message,
                started_at, completed_at
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            [
                command.device_id,
                command.created_at,
                command.id,
                command.command_type,
                command.status,
                self._serialize_command_payload(command.command_payload),
                command.requested_by_user_id,
                command.requested_by_username,
                command.result_message,
                command.error_message,
                command.started_at,
                command.completed_at,
            ],
        )
        if command.status == "pending":
            self._execute(
                """
                INSERT INTO pending_commands_by_device (device_id, created_at, id, command_type)
                VALUES (%s, %s, %s, %s)
                """,
                [command.device_id, command.created_at, command.id, command.command_type],
            )
        else:
            self._execute(
                """
                DELETE FROM pending_commands_by_device
                WHERE device_id = %s AND created_at = %s AND id = %s
                """,
                [command.device_id, command.created_at, command.id],
            )
        return command

    def get_command_by_id(self, command_id: int) -> DeviceCommand | None:
        row = self._execute("SELECT * FROM commands_by_id WHERE id = %s", [command_id]).one()
        return self._command_from_row(row)

    def list_recent_commands(self, device_id: int, *, limit: int = 10) -> list[DeviceCommand]:
        rows = self._execute(
            "SELECT * FROM commands_by_device WHERE device_id = %s LIMIT %s",
            [device_id, limit],
        )
        return [command for row in rows if (command := self._command_from_row(row))]

    def get_active_command(self, device_id: int, command_type: str) -> DeviceCommand | None:
        for command in self.list_recent_commands(device_id, limit=25):
            if command.command_type == command_type and command.status in {"pending", "running"}:
                return command
        return None

    def delete_command(self, command: DeviceCommand) -> None:
        self._execute("DELETE FROM commands_by_id WHERE id = %s", [command.id])
        self._execute(
            """
            DELETE FROM commands_by_device
            WHERE device_id = %s AND created_at = %s AND id = %s
            """,
            [command.device_id, command.created_at, command.id],
        )
        self._execute(
            """
            DELETE FROM pending_commands_by_device
            WHERE device_id = %s AND created_at = %s AND id = %s
            """,
            [command.device_id, command.created_at, command.id],
        )

    def queue_remote_action(
        self,
        device: Device,
        action: str,
        *,
        command_payload: dict[str, Any] | None = None,
        requested_by: User | None = None,
    ) -> DeviceCommand:
        command = DeviceCommand(
            id=self.id_generator.next(),
            device_id=device.id,
            command_type=action,
            status="pending",
            command_payload=command_payload,
            requested_by_user_id=requested_by.id if requested_by else None,
            requested_by_username=requested_by.username if requested_by else None,
            created_at=utc_now(),
        )
        return self._save_command(command)

    def queue_batch_remote_action(
        self,
        devices: list[Device],
        action: str,
        *,
        command_payload: dict[str, Any] | None = None,
        requested_by: User | None = None,
    ) -> list[DeviceCommand]:
        return [
            self.queue_remote_action(
                device,
                action,
                command_payload=command_payload,
                requested_by=requested_by,
            )
            for device in devices
        ]

    def claim_next_command(self, device: Device) -> DeviceCommand | None:
        row = self._execute(
            "SELECT * FROM pending_commands_by_device WHERE device_id = %s LIMIT %s",
            [device.id, 1],
        ).one()
        if not row:
            return None

        command = self.get_command_by_id(int(row["id"]))
        if not command:
            self._execute(
                """
                DELETE FROM pending_commands_by_device
                WHERE device_id = %s AND created_at = %s AND id = %s
                """,
                [device.id, row["created_at"], row["id"]],
            )
            return None

        if command.status != "pending":
            return command

        command.status = "running"
        command.started_at = utc_now()
        return self._save_command(command)

    def complete_command(
        self,
        command: DeviceCommand,
        *,
        success: bool,
        result_message: str | None = None,
        error_message: str | None = None,
    ) -> DeviceCommand:
        if command.started_at is None:
            command.started_at = utc_now()
        command.status = "success" if success else "failed"
        command.result_message = normalize_text(result_message)
        command.error_message = normalize_text(error_message)
        command.completed_at = utc_now()
        return self._save_command(command)

    def _serialize_command_payload(self, payload: dict[str, Any] | None) -> str | None:
        if payload is None:
            return None
        return json.dumps(payload, separators=(",", ":"), sort_keys=True)

    def _deserialize_command_payload(self, value: str | None) -> dict[str, Any] | None:
        if not value:
            return None

        try:
            payload = json.loads(value)
        except json.JSONDecodeError:
            return None

        return payload if isinstance(payload, dict) else None

    def refresh_offline_devices(self) -> list[Device]:
        alert_settings = self.get_alert_settings()
        offline_timeout_seconds = int(alert_settings["offline_timeout_seconds"])
        cutoff = utc_now() - timedelta(seconds=offline_timeout_seconds)
        changed_devices: list[Device] = []
        rows = self._execute("SELECT * FROM devices_by_id")
        for row in rows:
            device = self._device_from_row(row)
            if not device or not device.last_heartbeat:
                continue
            metric_online = device.metric.is_online if device.metric else False
            if device.last_heartbeat < cutoff and (device.status != "offline" or metric_online):
                device.status = "offline"
                if device.metric:
                    device.metric.is_online = False
                    device.metric.updated_at = utc_now()
                device.updated_at = utc_now()
                self._save_device(device)
                self.create_alert_if_needed(
                    device_id=device.id,
                    alert_type="offline",
                    message=(
                        f"Device {device.device_name} has not sent a heartbeat "
                        f"for over {offline_timeout_seconds} seconds."
                    ),
                    severity="critical",
                )
                changed_devices.append(device)
        return changed_devices

    def _resolve_open_alert_if_present(self, *, device_id: int, alert_type: str) -> None:
        existing = self.get_open_alert(device_id=device_id, alert_type=alert_type)
        if existing:
            self.resolve_alert(existing)

    def _evaluate_metric_alerts(
        self,
        *,
        device: Device,
        metric: DeviceMetric,
        settings: dict[str, float | int] | None = None,
    ) -> list[Alert]:
        created_alerts: list[Alert] = []
        alert_settings = settings or self.get_alert_settings()
        thresholds = [
            (
                "high_cpu",
                metric.cpu_usage,
                float(alert_settings["cpu_threshold"]),
                lambda value: f"CPU usage on {device.device_name} is {value:.1f}%.",
            ),
            (
                "high_memory",
                metric.memory_usage,
                float(alert_settings["memory_threshold"]),
                lambda value: f"Memory usage on {device.device_name} is {value:.1f}%.",
            ),
            (
                "high_disk",
                metric.disk_usage,
                float(alert_settings["disk_threshold"]),
                lambda value: f"Disk usage on {device.device_name} is {value:.1f}%.",
            ),
        ]

        for alert_type, value, threshold, formatter in thresholds:
            if value is not None and value > threshold:
                alert = self.create_alert_if_needed(
                    device_id=device.id,
                    alert_type=alert_type,
                    message=formatter(value),
                    severity="high",
                )
                if alert:
                    created_alerts.append(alert)
            else:
                self._resolve_open_alert_if_present(device_id=device.id, alert_type=alert_type)

        self._resolve_open_alert_if_present(device_id=device.id, alert_type="offline")
        return created_alerts

    def process_heartbeat(
        self,
        payload: HeartbeatIn,
        *,
        device: Device | None = None,
    ) -> tuple[Device, DeviceMetric, list[Alert], HeartbeatLog]:
        if device is None:
            if payload.device_id is not None:
                device = self.get_device_by_id(payload.device_id)
            elif payload.device_name:
                device = self.get_device_by_name(payload.device_name)
        else:
            if payload.device_id is not None and payload.device_id != device.id:
                raise ValueError("Heartbeat device_id does not match authenticated device.")
            if payload.device_name and payload.device_name != device.device_name:
                raise ValueError("Heartbeat device_name does not match authenticated device.")

        if not device:
            raise LookupError("Device not found for heartbeat.")

        had_previous_heartbeat = device.last_heartbeat is not None
        heartbeat_time = ensure_utc(payload.timestamp) or utc_now()
        device.device_type = normalize_text(payload.device_type) or device.device_type
        device.model = normalize_text(payload.model) or device.model
        device.cpu_info = normalize_text(payload.cpu_info) or device.cpu_info
        device.memory_info = normalize_text(payload.memory_info) or device.memory_info
        device.disk_info = normalize_text(payload.disk_info) or device.disk_info
        device.storage_info = normalize_text(payload.storage_info) or device.storage_info
        device.ip_address = normalize_text(payload.ip_address) or device.ip_address
        device.mac_address = normalize_text(payload.mac_address) or device.mac_address
        device.operating_system = normalize_text(payload.operating_system) or device.operating_system
        device.server_room = normalize_text(payload.server_room) or device.server_room
        device.rack_number = normalize_text(payload.rack_number) or device.rack_number
        device.rack_position = normalize_text(payload.rack_position) or device.rack_position
        device.last_heartbeat = heartbeat_time
        device.status = "online"
        device.updated_at = utc_now()

        metric = device.metric or DeviceMetric(
            id=device.id,
            device_id=device.id,
            cpu_usage=None,
            memory_usage=None,
            disk_usage=None,
            network_up=None,
            network_down=None,
            uptime=None,
            last_heartbeat=heartbeat_time,
            is_online=True,
            updated_at=utc_now(),
        )
        metric.cpu_usage = payload.cpu_usage
        metric.memory_usage = payload.memory_usage
        metric.disk_usage = payload.disk_usage
        metric.network_up = payload.network_up
        metric.network_down = payload.network_down
        metric.uptime = payload.uptime
        metric.last_heartbeat = heartbeat_time
        metric.is_online = True
        metric.updated_at = utc_now()
        device.metric = metric
        self._save_device(device)

        heartbeat_log = HeartbeatLog(
            id=self.id_generator.next(),
            device_id=device.id,
            ip_address=device.ip_address,
            cpu_usage=payload.cpu_usage,
            memory_usage=payload.memory_usage,
            disk_usage=payload.disk_usage,
            network_up=payload.network_up,
            network_down=payload.network_down,
            uptime=payload.uptime,
            created_at=heartbeat_time,
        )
        self._insert_heartbeat_log(heartbeat_log)
        self.save_latest_process_snapshot(
            device_id=device.id,
            captured_at=heartbeat_time,
            processes=payload.processes,
        )
        self.save_device_activity(
            device_id=device.id,
            activities=payload.activities,
        )
        created_alerts = self._evaluate_metric_alerts(
            device=device,
            metric=metric,
            settings=self.get_alert_settings(),
        )
        return device, metric, created_alerts, heartbeat_log
