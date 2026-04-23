from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status

from app.deps import get_current_device, get_db
from app.models import Device
from app.schemas import (
    AgentEnrollRequest,
    AgentEnrollResponse,
    AgentCommandComplete,
    AgentCommandPollResponse,
    HeartbeatIn,
    HeartbeatResponse,
    MessageResponse,
)
from app.services.agent_installers import (
    build_device_ubuntu_install_script,
    build_ubuntu_install_script,
    build_ubuntu_package_bytes,
)
from app.services.workspace_realtime import broadcast_workspace_refresh
from app.store import ScyllaStore


router = APIRouter(prefix="/agent", tags=["Device Agent"])


@router.post("/enroll", response_model=AgentEnrollResponse)
def enroll_agent(
    payload: AgentEnrollRequest,
    db: ScyllaStore = Depends(get_db),
) -> AgentEnrollResponse:
    try:
        device, agent_token, created = db.enroll_agent_device(
            enrollment_token=payload.enrollment_token,
            device_name=payload.device_name or "",
            device_type=payload.device_type,
            model=payload.model,
            cpu_info=payload.cpu_info,
            memory_info=payload.memory_info,
            disk_info=payload.disk_info,
            storage_info=payload.storage_info,
            ip_address=payload.ip_address,
            mac_address=payload.mac_address,
            operating_system=payload.operating_system,
            server_room=payload.server_room,
            rack_number=payload.rack_number,
            rack_position=payload.rack_position,
            remarks=payload.remarks,
            ipmi_host=payload.ipmi_host,
            ipmi_port=payload.ipmi_port,
            ipmi_user=payload.ipmi_user,
            ipmi_pass=payload.ipmi_pass,
        )
    except PermissionError as error:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(error)) from error
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(error)) from error

    db.log_operation(
        action="agent_enroll",
        target_type="device",
        target_id=device.id,
        target_name=device.device_name,
        result="success",
        message=(
            f"Self-enrolled new device {device.device_name}."
            if created
            else f"Re-enrolled device {device.device_name}."
        ),
        username=device.device_name,
    )
    broadcast_workspace_refresh("devices")
    return AgentEnrollResponse(
        message="Agent enrollment completed.",
        device_id=device.id,
        device_name=device.device_name,
        agent_token=agent_token,
        created=created,
    )


@router.get("/install/ubuntu.sh")
def get_ubuntu_install_script(request: Request) -> Response:
    default_server_url = str(request.base_url).rstrip("/")
    return Response(
        content=build_ubuntu_install_script(default_server_url),
        media_type="text/x-shellscript; charset=utf-8",
        headers={"Cache-Control": "no-store"},
    )


@router.get("/install/ubuntu-package.tar.gz")
def get_ubuntu_install_package() -> Response:
    package_bytes = build_ubuntu_package_bytes()
    return Response(
        content=package_bytes,
        media_type="application/gzip",
        headers={
            "Content-Disposition": 'attachment; filename="ubuntu-agent-package.tar.gz"',
            "Cache-Control": "no-store",
        },
    )


@router.get("/install/device-ubuntu.sh")
def get_device_ubuntu_install_script(
    request: Request,
    device_id: int,
    device_token: str,
    device_name: str,
    process_snapshot_limit: int = 15,
    device_type: str = "ubuntu-server",
) -> Response:
    server_url = str(request.base_url).rstrip("/")
    return Response(
        content=build_device_ubuntu_install_script(
            server_url,
            device_id=device_id,
            device_token=device_token,
            device_name=device_name,
            process_snapshot_limit=process_snapshot_limit,
            device_type=device_type,
        ),
        media_type="text/x-shellscript; charset=utf-8",
        headers={"Cache-Control": "no-store"},
    )


@router.post("/heartbeat", response_model=HeartbeatResponse)
def ingest_agent_heartbeat(
    payload: HeartbeatIn,
    db: ScyllaStore = Depends(get_db),
    current_device: Device = Depends(get_current_device),
) -> HeartbeatResponse:
    try:
        device, metric, created_alerts, _ = db.process_heartbeat(payload, device=current_device)
    except LookupError as error:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(error)) from error
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(error)) from error

    return HeartbeatResponse(
        message="Heartbeat processed successfully.",
        device=device,
        metric=metric,
        alerts=created_alerts,
    )


@router.get("/commands/next", response_model=AgentCommandPollResponse)
def get_next_agent_command(
    db: ScyllaStore = Depends(get_db),
    current_device: Device = Depends(get_current_device),
) -> AgentCommandPollResponse:
    command = db.claim_next_command(current_device)
    return AgentCommandPollResponse(command=command)


@router.post("/commands/{command_id}/complete", response_model=MessageResponse)
def complete_agent_command(
    command_id: int,
    payload: AgentCommandComplete,
    db: ScyllaStore = Depends(get_db),
    current_device: Device = Depends(get_current_device),
) -> MessageResponse:
    command = db.get_command_by_id(command_id)
    if not command or command.device_id != current_device.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Command not found.")

    if command.status not in {"pending", "running"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Command has already been completed.",
        )

    db.complete_command(
        command,
        success=payload.success,
        result_message=payload.result_message,
        error_message=payload.error_message,
    )
    db.log_operation(
        action=f"device_command_{command.command_type}",
        target_type="device_command",
        target_id=command.id,
        target_name=current_device.device_name,
        result="success" if payload.success else "failure",
        message=payload.result_message
        or payload.error_message
        or f"Device {current_device.device_name} completed {command.command_type}.",
        username=current_device.device_name,
    )

    if command.command_type == "uninstall_agent" and payload.success:
        device_name = current_device.device_name
        device_id = current_device.id
        db.delete_device(current_device)
        broadcast_workspace_refresh("devices", "alerts")
        db.log_operation(
            action="delete_device",
            target_type="device",
            target_id=device_id,
            target_name=device_name,
            result="success",
            message=f"Removed agent and deleted device {device_name}.",
            username=device_name,
        )
        return MessageResponse(message="Command completion recorded. Device removed.")

    return MessageResponse(message="Command completion recorded.")
