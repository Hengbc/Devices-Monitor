from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status

from app.deps import get_current_user, get_db, require_permission
from app.models import Device, User
from app.schemas import BatchActionRequest, KillProcessRequest, LiveModeRequest, RemoteActionResponse
from app.store import ScyllaStore


router = APIRouter(prefix="/remote", tags=["Remote Control"])
LIVE_MODE_HEARTBEAT_INTERVAL_SECONDS = 3
REMOTE_UNINSTALL_OS_TOKENS = ("linux", "ubuntu", "debian", "centos", "fedora", "rhel", "rocky", "alma", "suse")


def get_devices_for_batch(db: ScyllaStore, device_ids: list[int]) -> list[Device]:
    devices: list[Device] = []
    missing_ids: list[int] = []

    for device_id in device_ids:
        device = db.get_device_by_id(device_id)
        if not device:
            missing_ids.append(device_id)
        else:
            devices.append(device)

    if missing_ids:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Devices not found: {sorted(missing_ids)}",
        )
    return devices


def ensure_devices_online_for_agent_action(devices: list[Device], *, action: str) -> None:
    offline_devices = [device.device_name for device in devices if device.status != "online"]
    if not offline_devices:
        return

    preview = ", ".join(offline_devices[:10])
    if len(offline_devices) > 10:
        preview = f"{preview}, +{len(offline_devices) - 10} more"

    if len(offline_devices) == 1:
        detail = (
            f"Device {offline_devices[0]} is offline and cannot receive agent {action} commands. "
            "Use IPMI power actions instead."
        )
    else:
        detail = (
            f"These devices are offline and cannot receive agent {action} commands: {preview}. "
            "Use IPMI power actions instead."
        )

    raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)


def can_remove_agent_remotely(device: Device) -> bool:
    operating_system = (device.operating_system or "").strip().lower()
    return bool(operating_system) and any(token in operating_system for token in REMOTE_UNINSTALL_OS_TOKENS)


@router.post(
    "/devices/batch/shutdown",
    response_model=RemoteActionResponse,
    dependencies=[
        Depends(require_permission("can_remote_control")),
        Depends(require_permission("can_batch_operation")),
    ],
)
def batch_shutdown(
    payload: BatchActionRequest,
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> RemoteActionResponse:
    db.refresh_offline_devices()
    devices = get_devices_for_batch(db, payload.device_ids)
    ensure_devices_online_for_agent_action(devices, action="shutdown")
    commands = db.queue_batch_remote_action(devices, "shutdown", requested_by=current_user)
    db.notify_telegram_about_admin_action(
        action="shutdown",
        devices=devices,
        requested_by=current_user,
        method="Device agent",
        status="Queued",
    )
    db.log_operation(
        action="batch_shutdown",
        target_type="devices",
        target_name=", ".join(device.device_name for device in devices),
        result="success",
        message=f"Queued shutdown for {len(devices)} devices.",
        user=current_user,
    )
    return RemoteActionResponse(
        success=True,
        action="shutdown",
        message=f"Queued shutdown for {len(devices)} devices.",
        device_ids=[device.id for device in devices],
        command_ids=[command.id for command in commands],
    )


@router.post(
    "/devices/batch/restart",
    response_model=RemoteActionResponse,
    dependencies=[
        Depends(require_permission("can_remote_control")),
        Depends(require_permission("can_batch_operation")),
    ],
)
def batch_restart(
    payload: BatchActionRequest,
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> RemoteActionResponse:
    db.refresh_offline_devices()
    devices = get_devices_for_batch(db, payload.device_ids)
    ensure_devices_online_for_agent_action(devices, action="restart")
    commands = db.queue_batch_remote_action(devices, "restart", requested_by=current_user)
    db.notify_telegram_about_admin_action(
        action="restart",
        devices=devices,
        requested_by=current_user,
        method="Device agent",
        status="Queued",
    )
    db.log_operation(
        action="batch_restart",
        target_type="devices",
        target_name=", ".join(device.device_name for device in devices),
        result="success",
        message=f"Queued restart for {len(devices)} devices.",
        user=current_user,
    )
    return RemoteActionResponse(
        success=True,
        action="restart",
        message=f"Queued restart for {len(devices)} devices.",
        device_ids=[device.id for device in devices],
        command_ids=[command.id for command in commands],
    )


@router.post("/devices/{device_id}/shutdown", response_model=RemoteActionResponse)
def shutdown_device(
    device_id: int,
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_permission("can_remote_control")),
) -> RemoteActionResponse:
    db.refresh_offline_devices()
    device = db.get_device_by_id(device_id)
    if not device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found.")
    ensure_devices_online_for_agent_action([device], action="shutdown")

    command = db.queue_remote_action(device, "shutdown", requested_by=current_user)
    db.notify_telegram_about_admin_action(
        action="shutdown",
        devices=[device],
        requested_by=current_user,
        method="Device agent",
        status="Queued",
    )
    db.log_operation(
        action="remote_shutdown",
        target_type="device",
        target_id=device.id,
        target_name=device.device_name,
        result="success",
        message=f"Queued shutdown for device {device.device_name}.",
        user=current_user,
    )
    return RemoteActionResponse(
        success=True,
        action="shutdown",
        message=f"Queued shutdown for device {device.device_name}.",
        device_ids=[device.id],
        command_ids=[command.id],
    )


@router.post("/devices/{device_id}/restart", response_model=RemoteActionResponse)
def restart_device(
    device_id: int,
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_permission("can_remote_control")),
) -> RemoteActionResponse:
    db.refresh_offline_devices()
    device = db.get_device_by_id(device_id)
    if not device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found.")
    ensure_devices_online_for_agent_action([device], action="restart")

    command = db.queue_remote_action(device, "restart", requested_by=current_user)
    db.notify_telegram_about_admin_action(
        action="restart",
        devices=[device],
        requested_by=current_user,
        method="Device agent",
        status="Queued",
    )
    db.log_operation(
        action="remote_restart",
        target_type="device",
        target_id=device.id,
        target_name=device.device_name,
        result="success",
        message=f"Queued restart for device {device.device_name}.",
        user=current_user,
    )
    return RemoteActionResponse(
        success=True,
        action="restart",
        message=f"Queued restart for device {device.device_name}.",
        device_ids=[device.id],
        command_ids=[command.id],
    )


@router.post("/devices/{device_id}/uninstall", response_model=RemoteActionResponse)
def uninstall_device_agent(
    device_id: int,
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_permission("can_remote_control")),
) -> RemoteActionResponse:
    db.refresh_offline_devices()
    device = db.get_device_by_id(device_id)
    if not device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found.")
    if device.status != "online":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The device must be online before the agent can be removed remotely.",
        )
    if not can_remove_agent_remotely(device):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Remote agent removal is only available for Linux/Ubuntu devices that reported their OS.",
        )
    existing_command = db.get_active_command(device.id, "uninstall_agent")
    if existing_command:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Agent removal is already in progress for this device.",
        )

    command = db.queue_remote_action(device, "uninstall_agent", requested_by=current_user)
    db.notify_telegram_about_admin_action(
        action="uninstall agent",
        devices=[device],
        requested_by=current_user,
        method="Device agent",
        status="Queued",
        extra_lines=[
            "The device will be deleted automatically after the uninstall completes.",
        ],
    )
    db.log_operation(
        action="remote_uninstall_agent",
        target_type="device",
        target_id=device.id,
        target_name=device.device_name,
        result="success",
        message=f"Queued agent removal for device {device.device_name}.",
        user=current_user,
    )
    return RemoteActionResponse(
        success=True,
        action="uninstall_agent",
        message=(
            f"Queued agent removal for device {device.device_name}. "
            "The device will be deleted after the uninstall finishes."
        ),
        device_ids=[device.id],
        command_ids=[command.id],
    )


@router.post("/devices/{device_id}/processes/{pid}/kill", response_model=RemoteActionResponse)
def kill_device_process(
    device_id: int,
    pid: int,
    payload: KillProcessRequest,
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_permission("can_remote_control")),
) -> RemoteActionResponse:
    if pid <= 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="PID must be greater than zero.")

    db.refresh_offline_devices()
    device = db.get_device_by_id(device_id)
    if not device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found.")
    if device.status != "online":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The device must be online before you can end a task.",
        )

    process_name = (payload.process_name or "").strip() or f"PID {pid}"
    command = db.queue_remote_action(
        device,
        "kill_process",
        command_payload={"pid": pid, "process_name": process_name},
        requested_by=current_user,
    )
    db.notify_telegram_about_admin_action(
        action="kill process",
        devices=[device],
        requested_by=current_user,
        method="Device agent",
        status="Queued",
        extra_lines=[f"Process: {process_name} (PID {pid})"],
    )
    db.log_operation(
        action="remote_kill_process",
        target_type="device_process",
        target_id=pid,
        target_name=process_name,
        result="success",
        message=f"Queued end task for {process_name} on device {device.device_name}.",
        user=current_user,
    )
    return RemoteActionResponse(
        success=True,
        action="kill_process",
        message=f"Queued end task for {process_name} on device {device.device_name}.",
        device_ids=[device.id],
        command_ids=[command.id],
    )


@router.post("/devices/{device_id}/live/start", response_model=RemoteActionResponse)
def start_device_live_mode(
    device_id: int,
    payload: LiveModeRequest | None = None,
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_permission("can_remote_control")),
) -> RemoteActionResponse:
    db.refresh_offline_devices()
    device = db.get_device_by_id(device_id)
    if not device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found.")
    if device.status != "online":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The device must be online before live mode can start.",
        )

    command = db.queue_remote_action(
        device,
        "set_live_mode",
        command_payload={
            "enabled": True,
            "heartbeat_interval": (
                payload.heartbeat_interval
                if payload
                else LIVE_MODE_HEARTBEAT_INTERVAL_SECONDS
            ),
        },
        requested_by=current_user,
    )
    db.log_operation(
        action="remote_start_live_mode",
        target_type="device",
        target_id=device.id,
        target_name=device.device_name,
        result="success",
        message=f"Queued live monitoring mode for device {device.device_name}.",
        user=current_user,
    )
    return RemoteActionResponse(
        success=True,
        action="set_live_mode",
        message=f"Queued live monitoring mode for device {device.device_name}.",
        device_ids=[device.id],
        command_ids=[command.id],
    )


@router.post("/devices/{device_id}/live/stop", response_model=RemoteActionResponse)
def stop_device_live_mode(
    device_id: int,
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_permission("can_remote_control")),
) -> RemoteActionResponse:
    device = db.get_device_by_id(device_id)
    if not device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found.")

    command = db.queue_remote_action(
        device,
        "set_live_mode",
        command_payload={"enabled": False},
        requested_by=current_user,
    )
    db.log_operation(
        action="remote_stop_live_mode",
        target_type="device",
        target_id=device.id,
        target_name=device.device_name,
        result="success",
        message=f"Queued standard monitoring mode for device {device.device_name}.",
        user=current_user,
    )
    return RemoteActionResponse(
        success=True,
        action="set_live_mode",
        message=f"Queued standard monitoring mode for device {device.device_name}.",
        device_ids=[device.id],
        command_ids=[command.id],
    )
