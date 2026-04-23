from __future__ import annotations

from app.models import OperationLog, User
from app.store import ScyllaStore


def log_operation(
    db: ScyllaStore,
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
    return db.log_operation(
        action=action,
        target_type=target_type,
        result=result,
        message=message,
        user=user,
        username=username,
        target_id=target_id,
        target_name=target_name,
    )
