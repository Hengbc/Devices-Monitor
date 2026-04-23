from __future__ import annotations

from app.models import Device, DeviceMetric, HeartbeatLog
from app.schemas import HeartbeatIn
from app.store import ScyllaStore


def process_heartbeat(
    db: ScyllaStore,
    payload: HeartbeatIn,
) -> tuple[Device, DeviceMetric, list, HeartbeatLog]:
    return db.process_heartbeat(payload)


def process_heartbeat_for_device(
    db: ScyllaStore,
    payload: HeartbeatIn,
    *,
    device: Device | None = None,
) -> tuple[Device, DeviceMetric, list, HeartbeatLog]:
    return db.process_heartbeat(payload, device=device)


def refresh_offline_devices(db: ScyllaStore) -> list[Device]:
    return db.refresh_offline_devices()
