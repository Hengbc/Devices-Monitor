from __future__ import annotations

from app.models import Device, DeviceCommand, User
from app.store import ScyllaStore


REMOTE_ACTIONS = {"restart", "shutdown", "kill_process", "set_live_mode", "uninstall_agent"}


def validate_remote_action(action: str) -> None:
    if action not in REMOTE_ACTIONS:
        raise ValueError(f"Unsupported remote action: {action}")


def queue_remote_action(
    db: ScyllaStore,
    device: Device,
    action: str,
    *,
    command_payload: dict | None = None,
    requested_by: User | None = None,
) -> DeviceCommand:
    validate_remote_action(action)
    return db.queue_remote_action(
        device,
        action,
        command_payload=command_payload,
        requested_by=requested_by,
    )


def queue_batch_remote_action(
    db: ScyllaStore,
    devices: list[Device],
    action: str,
    *,
    command_payload: dict | None = None,
    requested_by: User | None = None,
) -> list[DeviceCommand]:
    validate_remote_action(action)
    return db.queue_batch_remote_action(
        devices,
        action,
        command_payload=command_payload,
        requested_by=requested_by,
    )


def claim_next_command(db: ScyllaStore, device: Device) -> DeviceCommand | None:
    return db.claim_next_command(device)


def complete_command(
    db: ScyllaStore,
    command: DeviceCommand,
    *,
    success: bool,
    result_message: str | None = None,
    error_message: str | None = None,
) -> DeviceCommand:
    return db.complete_command(
        command,
        success=success,
        result_message=result_message,
        error_message=error_message,
    )
