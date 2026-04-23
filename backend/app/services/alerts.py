from __future__ import annotations

from app.models import Alert, Device, DeviceMetric
from app.store import ScyllaStore


def get_open_alert(db: ScyllaStore, *, device_id: int, alert_type: str) -> Alert | None:
    return db.get_open_alert(device_id=device_id, alert_type=alert_type)


def create_alert_if_needed(
    db: ScyllaStore,
    *,
    device: Device,
    alert_type: str,
    message: str,
    severity: str,
) -> Alert | None:
    return db.create_alert_if_needed(
        device_id=device.id,
        alert_type=alert_type,
        message=message,
        severity=severity,
    )


def evaluate_metric_alerts(
    db: ScyllaStore,
    *,
    device: Device,
    metric: DeviceMetric,
) -> list[Alert]:
    return db._evaluate_metric_alerts(device=device, metric=metric)


def mark_device_offline(db: ScyllaStore, device: Device) -> Alert | None:
    changed = db.refresh_offline_devices()
    if any(changed_device.id == device.id for changed_device in changed):
        return db.get_open_alert(device_id=device.id, alert_type="offline")
    return None


def resolve_alert(alert: Alert, db: ScyllaStore | None = None) -> Alert:
    if db is None:
        raise ValueError("Scylla store is required to resolve an alert.")
    return db.resolve_alert(alert)
