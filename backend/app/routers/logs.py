from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from app.deps import get_db, require_permission
from app.models import OperationLog, User
from app.schemas import OperationLogRead
from app.store import ScyllaStore


router = APIRouter(prefix="/logs", tags=["Logs"])


@router.get("", response_model=list[OperationLogRead])
def list_logs(
    username: str | None = Query(default=None),
    action: str | None = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    db: ScyllaStore = Depends(get_db),
    _: User = Depends(require_permission("can_view_logs")),
) -> list[OperationLog]:
    return db.list_logs(username=username, action=action, skip=skip, limit=limit)
