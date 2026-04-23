from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.deps import get_db, require_permission
from app.models import Device, User
from app.schemas import DeviceMonitoringRead, HeartbeatIn, HeartbeatResponse
from app.store import ScyllaStore


router = APIRouter(prefix="/monitoring", tags=["Monitoring"])


def process_heartbeat_or_404(
    db: ScyllaStore,
    payload: HeartbeatIn,
) -> tuple[Device, object, list, object]:
    try:
        return db.process_heartbeat(payload)
    except LookupError as error:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(error)) from error
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(error)) from error


@router.post("/heartbeat", response_model=HeartbeatResponse)
def ingest_heartbeat(
    payload: HeartbeatIn,
    db: ScyllaStore = Depends(get_db),
    _: User = Depends(require_permission("can_edit_devices")),
) -> HeartbeatResponse:
    device, metric, created_alerts, _ = process_heartbeat_or_404(db, payload)
    return HeartbeatResponse(
        message="Heartbeat processed successfully.",
        device=device,
        metric=metric,
        alerts=created_alerts,
    )


@router.get("/devices", response_model=list[DeviceMonitoringRead])
def list_monitored_devices(
    tag: str | None = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    db: ScyllaStore = Depends(get_db),
    _: User = Depends(require_permission("can_view_devices")),
) -> list[Device]:
    db.refresh_offline_devices()
    return db.list_devices(skip=skip, limit=limit, tag=tag)


@router.get("/devices/{device_id}", response_model=DeviceMonitoringRead)
def get_device_monitoring(
    device_id: int,
    db: ScyllaStore = Depends(get_db),
    _: User = Depends(require_permission("can_view_devices")),
) -> Device:
    db.refresh_offline_devices()
    device = db.get_device_by_id(device_id)
    if not device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found.")
    return device
