from __future__ import annotations

import asyncio
import threading
from dataclasses import dataclass
from datetime import UTC, datetime

from app.models import User


WORKSPACE_RESOURCES = {
    "agent_enrollment",
    "alerts",
    "devices",
    "logs",
    "users",
}


@dataclass(slots=True)
class WorkspaceConnection:
    id: int
    user: User
    queue: asyncio.Queue[dict[str, object]]


def _resource_allowed(user: User, resource: str) -> bool:
    if user.role == "admin":
        return True

    if resource == "agent_enrollment":
        return True

    permission = user.permissions
    if not permission:
        return False

    if resource == "devices":
        return permission.can_view_devices
    if resource == "alerts":
        return permission.can_view_alerts
    if resource == "logs":
        return permission.can_view_logs
    if resource == "users":
        return permission.can_manage_users

    return False


class WorkspaceRealtimeManager:
    def __init__(self) -> None:
        self._connections: dict[int, WorkspaceConnection] = {}
        self._lock = threading.Lock()
        self._loop: asyncio.AbstractEventLoop | None = None
        self._next_connection_id = 1

    async def connect(self, user: User) -> tuple[int, asyncio.Queue[dict[str, object]]]:
        queue: asyncio.Queue[dict[str, object]] = asyncio.Queue()

        with self._lock:
            self._loop = asyncio.get_running_loop()
            connection_id = self._next_connection_id
            self._next_connection_id += 1
            self._connections[connection_id] = WorkspaceConnection(
                id=connection_id,
                user=user,
                queue=queue,
            )

        return connection_id, queue

    def disconnect(self, connection_id: int) -> None:
        with self._lock:
            self._connections.pop(connection_id, None)

    def publish(self, *resources: str) -> None:
        normalized_resources = [
            resource
            for resource in dict.fromkeys(resources)
            if resource in WORKSPACE_RESOURCES
        ]
        if not normalized_resources:
            return

        with self._lock:
            loop = self._loop
            targets = [
                connection.queue
                for connection in self._connections.values()
                if any(
                    _resource_allowed(connection.user, resource)
                    for resource in normalized_resources
                )
            ]

        if loop is None or not targets:
            return

        message = {
            "type": "workspace_refresh",
            "resources": normalized_resources,
            "sent_at": datetime.now(UTC).isoformat(),
        }

        for queue in targets:
            loop.call_soon_threadsafe(queue.put_nowait, message.copy())


workspace_realtime_manager = WorkspaceRealtimeManager()


def broadcast_workspace_refresh(*resources: str) -> None:
    workspace_realtime_manager.publish(*resources)
