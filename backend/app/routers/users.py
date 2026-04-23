from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.deps import get_db, require_admin
from app.models import User
from app.schemas import PermissionUpdate, UserCreate, UserRead, UserStatusUpdate, UserUpdate
from app.security import get_password_hash
from app.store import ScyllaStore


router = APIRouter(prefix="/users", tags=["Users"])


def get_permission_values_from_user(user: User) -> dict[str, bool]:
    if not user.permissions:
        return PermissionUpdate().model_dump()
    return {
        "can_view_devices": user.permissions.can_view_devices,
        "can_edit_devices": user.permissions.can_edit_devices,
        "can_remote_control": user.permissions.can_remote_control,
        "can_batch_operation": user.permissions.can_batch_operation,
        "can_view_alerts": user.permissions.can_view_alerts,
        "can_view_logs": user.permissions.can_view_logs,
        "can_manage_users": user.permissions.can_manage_users,
    }


def build_permission_values(role: str, permissions: PermissionUpdate | None) -> dict[str, bool]:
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
    return permissions.model_dump() if permissions else PermissionUpdate().model_dump()


@router.post("", response_model=UserRead, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: UserCreate,
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> User:
    if db.get_user_by_username(payload.username):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Username already exists.")

    user = db.create_user(
        username=payload.username,
        full_name=payload.full_name,
        password_hash=get_password_hash(payload.password),
        role=payload.role,
        is_active=payload.is_active,
        permissions=build_permission_values(payload.role, payload.permissions),
    )
    db.log_operation(
        action="create_user",
        target_type="user",
        target_id=user.id,
        target_name=user.username,
        result="success",
        message=f"Created user {user.username}.",
        user=current_user,
    )
    return user


@router.get("", response_model=list[UserRead])
def list_users(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    db: ScyllaStore = Depends(get_db),
    _: User = Depends(require_admin),
) -> list[User]:
    return db.list_users(skip=skip, limit=limit)


@router.get("/{user_id}", response_model=UserRead)
def get_user(
    user_id: int,
    db: ScyllaStore = Depends(get_db),
    _: User = Depends(require_admin),
) -> User:
    user = db.get_user_by_id(user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    return user


@router.put("/{user_id}", response_model=UserRead)
def update_user(
    user_id: int,
    payload: UserUpdate,
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> User:
    user = db.get_user_by_id(user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    old_username = user.username
    update_data = payload.model_dump(exclude_unset=True)
    permissions_payload = (
        payload.permissions if "permissions" in payload.model_fields_set else None
    )
    update_data.pop("permissions", None)

    if "username" in update_data and update_data["username"] != user.username:
        existing_user = db.get_user_by_username(update_data["username"])
        if existing_user:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Username already exists.")

    if (
        current_user.id == user_id
        and "role" in update_data
        and update_data["role"] != "admin"
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot remove admin access from your own account.",
        )

    if "password" in update_data:
        user.password_hash = get_password_hash(update_data.pop("password"))

    previous_role = user.role
    for field, value in update_data.items():
        setattr(user, field, value)

    if "role" in update_data or permissions_payload is not None:
        if user.role == "admin":
            permission_values = build_permission_values("admin", None)
        elif permissions_payload is not None:
            permission_values = permissions_payload.model_dump()
        elif previous_role == "admin" and user.role == "user":
            permission_values = PermissionUpdate().model_dump()
        else:
            permission_values = get_permission_values_from_user(user)
        user.permissions = db._permission_from_row(user.id, permission_values)

    user = db.update_user(user, old_username=old_username)
    db.log_operation(
        action="update_user",
        target_type="user",
        target_id=user.id,
        target_name=user.username,
        result="success",
        message=f"Updated user {user.username}.",
        user=current_user,
    )
    return user


@router.patch("/{user_id}/disable", response_model=UserRead)
def disable_user(
    user_id: int,
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> User:
    if current_user.id == user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot disable your own account.",
        )

    user = db.get_user_by_id(user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    user.is_active = False
    user = db.update_user(user)
    db.log_operation(
        action="disable_user",
        target_type="user",
        target_id=user.id,
        target_name=user.username,
        result="success",
        message=f"Disabled user {user.username}.",
        user=current_user,
    )
    return user


@router.patch("/{user_id}/status", response_model=UserRead)
def update_user_status(
    user_id: int,
    payload: UserStatusUpdate,
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> User:
    if current_user.id == user_id and not payload.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot disable your own account.",
        )

    user = db.get_user_by_id(user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    user.is_active = payload.is_active
    user = db.update_user(user)
    db.log_operation(
        action="update_user_status",
        target_type="user",
        target_id=user.id,
        target_name=user.username,
        result="success",
        message=f"Set user {user.username} active status to {user.is_active}.",
        user=current_user,
    )
    return user


@router.put("/{user_id}/permissions", response_model=UserRead)
def update_user_permissions(
    user_id: int,
    payload: PermissionUpdate,
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> User:
    user = db.get_user_by_id(user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    permission_values = build_permission_values(user.role, payload)
    user.permissions = db._permission_from_row(user.id, permission_values)
    user = db.update_user(user)
    db.log_operation(
        action="update_user_permissions",
        target_type="user",
        target_id=user.id,
        target_name=user.username,
        result="success",
        message=f"Updated permissions for user {user.username}.",
        user=current_user,
    )
    return user
