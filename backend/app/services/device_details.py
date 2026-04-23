from __future__ import annotations

from app.models import Device
from app.schemas import DeviceDetailRead, DeviceRead
from app.store import ScyllaStore


def build_device_detail_read(db: ScyllaStore, device: Device) -> DeviceDetailRead:
    latest_process_captured_at, latest_processes = db.get_latest_process_snapshot(device.id)
    return DeviceDetailRead.model_validate(
        {
            **DeviceRead.model_validate(device).model_dump(),
            "metric": device.metric,
            "has_agent_token": bool(device.agent_token_hash),
            "recent_commands": db.list_recent_commands(device.id, limit=10),
            "recent_heartbeats": db.list_recent_heartbeats(device.id, limit=10),
            "latest_process_captured_at": latest_process_captured_at,
            "latest_processes": latest_processes,
            "recent_activity": db.list_recent_device_activity(device.id, limit=20),
        }
    )


def get_device_detail_read(db: ScyllaStore, device_id: int) -> DeviceDetailRead:
    device = db.get_device_by_id(device_id)
    if not device:
        raise LookupError("Device not found.")
    return build_device_detail_read(db, device)
