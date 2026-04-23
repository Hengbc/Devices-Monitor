from __future__ import annotations

import asyncio
from collections import defaultdict

from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect, status

from app.database import get_store
from app.models import User
from app.security import decode_access_token
from app.services.device_details import get_device_detail_read
from app.services.remote_control import queue_remote_action
from app.services.workspace_realtime import workspace_realtime_manager
from app.store import ScyllaStore


router = APIRouter(prefix="/realtime", tags=["Realtime"])

DEVICE_DETAIL_STREAM_INTERVAL_SECONDS = 1
LIVE_HEARTBEAT_INTERVAL_SECONDS = 3
WORKSPACE_KEEPALIVE_INTERVAL_SECONDS = 30


class LiveDeviceSessionManager:
    def __init__(self) -> None:
        self._counts: dict[int, int] = defaultdict(int)
        self._lock = asyncio.Lock()

    async def start(self, db: ScyllaStore, device_id: int, requested_by: User | None) -> None:
        async with self._lock:
            self._counts[device_id] += 1
            should_enable = self._counts[device_id] == 1

        if not should_enable:
            return

        device = db.get_device_by_id(device_id)
        if not device:
            return

        queue_remote_action(
            db,
            device,
            "set_live_mode",
            command_payload={
                "enabled": True,
                "heartbeat_interval": LIVE_HEARTBEAT_INTERVAL_SECONDS,
            },
            requested_by=requested_by,
        )

    async def stop(self, db: ScyllaStore, device_id: int, requested_by: User | None) -> None:
        async with self._lock:
            current = self._counts.get(device_id, 0)
            if current <= 1:
                self._counts.pop(device_id, None)
                should_disable = current == 1
            else:
                self._counts[device_id] = current - 1
                should_disable = False

        if not should_disable:
            return

        device = db.get_device_by_id(device_id)
        if not device:
            return

        queue_remote_action(
            db,
            device,
            "set_live_mode",
            command_payload={"enabled": False},
            requested_by=requested_by,
        )


live_device_sessions = LiveDeviceSessionManager()


def get_websocket_user(
    db: ScyllaStore,
    token: str | None,
    *,
    required_permission: str | None = None,
) -> User | None:
    if not token:
        return None

    payload = decode_access_token(token)
    if not payload:
        return None

    username = payload.get("sub")
    if not username:
        return None

    user = db.get_user_by_username(str(username))
    if not user or not user.is_active:
        return None

    if user.role == "admin":
        return user

    if required_permission is None:
        return user

    permission = user.permissions
    if not permission or not getattr(permission, required_permission, False):
        return None

    return user


@router.websocket("/devices/{device_id}")
async def stream_device_detail(
    websocket: WebSocket,
    device_id: int,
    token: str | None = Query(default=None),
) -> None:
    db = get_store()
    current_user = get_websocket_user(db, token, required_permission="can_view_devices")

    if current_user is None:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    await websocket.accept()
    last_snapshot: dict | None = None

    try:
        await live_device_sessions.start(db, device_id, current_user)

        while True:
            db.refresh_offline_devices()

            try:
                detail = get_device_detail_read(db, device_id)
            except LookupError:
                await websocket.send_json({"type": "error", "message": "Device not found."})
                await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
                return

            snapshot = detail.model_dump(mode="json")
            if snapshot != last_snapshot:
                await websocket.send_json({"type": "device_detail", "detail": snapshot})
                last_snapshot = snapshot

            await asyncio.sleep(DEVICE_DETAIL_STREAM_INTERVAL_SECONDS)
    except WebSocketDisconnect:
        return
    finally:
        await live_device_sessions.stop(db, device_id, current_user)


@router.websocket("/workspace")
async def stream_workspace(
    websocket: WebSocket,
    token: str | None = Query(default=None),
) -> None:
    db = get_store()
    current_user = get_websocket_user(db, token)

    if current_user is None:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    await websocket.accept()
    connection_id, queue = await workspace_realtime_manager.connect(current_user)

    try:
        await websocket.send_json({"type": "workspace_connected"})

        while True:
            try:
                message = await asyncio.wait_for(
                    queue.get(),
                    timeout=WORKSPACE_KEEPALIVE_INTERVAL_SECONDS,
                )
            except asyncio.TimeoutError:
                message = {"type": "ping"}

            await websocket.send_json(message)
    except WebSocketDisconnect:
        return
    finally:
        workspace_realtime_manager.disconnect(connection_id)
