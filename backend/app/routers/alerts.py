from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.deps import get_db, require_permission
from app.models import Alert, User
from app.schemas import AlertRead
from app.store import ScyllaStore


router = APIRouter(prefix="/alerts", tags=["Alerts"])


@router.get("", response_model=list[AlertRead])
def list_alerts(
    status_filter: str | None = Query(default=None, alias="status"),
    severity: str | None = Query(default=None),
    device_id: int | None = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    db: ScyllaStore = Depends(get_db),
    _: User = Depends(require_permission("can_view_alerts")),
) -> list[Alert]:
    db.refresh_offline_devices()
    return db.list_alerts(
        status=status_filter,
        severity=severity,
        device_id=device_id,
        skip=skip,
        limit=limit,
    )


@router.get("/{alert_id}", response_model=AlertRead)
def get_alert(
    alert_id: int,
    db: ScyllaStore = Depends(get_db),
    _: User = Depends(require_permission("can_view_alerts")),
) -> Alert:
    db.refresh_offline_devices()
    alert = db.get_alert_by_id(alert_id)
    if not alert:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found.")
    return alert


@router.patch("/{alert_id}/resolve", response_model=AlertRead)
def resolve_alert_endpoint(
    alert_id: int,
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_permission("can_view_alerts")),
) -> Alert:
    alert = db.get_alert_by_id(alert_id)
    if not alert:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found.")

    if alert.status != "resolved":
        alert = db.resolve_alert(alert)
        db.log_operation(
            action="resolve_alert",
            target_type="alert",
            target_id=alert.id,
            target_name=alert.alert_type,
            result="success",
            message=f"Resolved alert {alert.id}.",
            user=current_user,
        )

    return alert
