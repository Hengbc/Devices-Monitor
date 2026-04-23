from __future__ import annotations

from dataclasses import dataclass

from app.database import get_store, init_db
from app.security import get_password_hash


@dataclass(frozen=True)
class SeedUser:
    username: str
    full_name: str
    password: str
    role: str
    permissions: dict[str, bool]


DEFAULT_USERS = [
    SeedUser(
        username="admin",
        full_name="System Administrator",
        password="admin123",
        role="admin",
        permissions={
            "can_view_devices": True,
            "can_edit_devices": True,
            "can_remote_control": True,
            "can_batch_operation": True,
            "can_view_alerts": True,
            "can_view_logs": True,
            "can_manage_users": True,
        },
    ),
    SeedUser(
        username="operator",
        full_name="Operations Viewer",
        password="operator123",
        role="user",
        permissions={
            "can_view_devices": True,
            "can_edit_devices": False,
            "can_remote_control": False,
            "can_batch_operation": False,
            "can_view_alerts": True,
            "can_view_logs": False,
            "can_manage_users": False,
        },
    ),
]


def seed_default_users() -> None:
    init_db()
    store = get_store()
    if store.list_users(skip=0, limit=1):
        return

    for seed_user in DEFAULT_USERS:
        store.create_user(
            username=seed_user.username,
            full_name=seed_user.full_name,
            password_hash=get_password_hash(seed_user.password),
            role=seed_user.role,
            is_active=True,
            permissions=seed_user.permissions,
        )

    print("Created default users: admin/admin123 and operator/operator123")


def seed_admin_user() -> None:
    init_db()
    store = get_store()
    if store.get_user_by_username("admin"):
        print("Admin user already exists. No changes made.")
        return

    admin = DEFAULT_USERS[0]
    store.create_user(
        username=admin.username,
        full_name=admin.full_name,
        password_hash=get_password_hash(admin.password),
        role=admin.role,
        is_active=True,
        permissions=admin.permissions,
    )
    print("Admin user created successfully: admin / admin123")


if __name__ == "__main__":
    seed_admin_user()
