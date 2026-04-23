from __future__ import annotations

from fastapi import Depends, Header, HTTPException, status

from app.database import get_store
from app.models import Device, User
from app.security import decode_access_token, oauth2_scheme, verify_password
from app.store import ScyllaStore


PERMISSION_NAMES = {
    "can_view_devices",
    "can_edit_devices",
    "can_remote_control",
    "can_batch_operation",
    "can_view_alerts",
    "can_view_logs",
    "can_manage_users",
}


def get_db() -> ScyllaStore:
    return get_store()


def get_current_user(
    db: ScyllaStore = Depends(get_db),
    token: str = Depends(oauth2_scheme),
) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials.",
        headers={"WWW-Authenticate": "Bearer"},
    )

    payload = decode_access_token(token)
    if not payload:
        raise credentials_exception

    username = payload.get("sub")
    if not username:
        raise credentials_exception

    user = db.get_user_by_username(str(username))
    if not user:
        raise credentials_exception

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is disabled.",
        )

    return user


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required.",
        )
    return current_user


def require_permission(permission_name: str):
    if permission_name not in PERMISSION_NAMES:
        raise ValueError(f"Unknown permission: {permission_name}")

    def permission_dependency(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role == "admin":
            return current_user

        permission = current_user.permissions
        if not permission or not getattr(permission, permission_name, False):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Missing required permission: {permission_name}",
            )
        return current_user

    return permission_dependency


def get_current_device(
    db: ScyllaStore = Depends(get_db),
    device_id: int | None = Header(default=None, alias="X-Device-Id"),
    device_token: str | None = Header(default=None, alias="X-Device-Token"),
) -> Device:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate device credentials.",
    )

    if device_id is None or not device_token:
        raise credentials_exception

    device = db.get_device_by_id(device_id)
    if not device or not device.agent_token_hash:
        raise credentials_exception

    if not verify_password(device_token, device.agent_token_hash):
        raise credentials_exception

    return device
