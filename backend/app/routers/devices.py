from __future__ import annotations

import csv
import io
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status

from app.deps import get_db, require_permission
from app.models import Device, User
from app.schemas import (
    BatchDeviceTagsUpdate,
    BatchDeviceTagsUpdateResponse,
    DeviceAgentTokenResponse,
    DeviceCreate,
    DeviceDetailRead,
    DeviceImportResponse,
    DeviceImportRowError,
    DeviceRead,
    DeviceUpdate,
    ImportedDeviceCredential,
    MessageResponse,
)
from app.security import generate_device_token, get_password_hash
from app.services.device_details import build_device_detail_read
from app.services.workspace_realtime import broadcast_workspace_refresh
from app.store import ScyllaStore, normalize_device_tags, normalize_text


router = APIRouter(prefix="/devices", tags=["Devices"])

DEVICE_IMPORT_FIELDS = [
    "device_name",
    "device_type",
    "model",
    "cpu_info",
    "memory_info",
    "disk_info",
    "storage_info",
    "ip_address",
    "mac_address",
    "operating_system",
    "server_room",
    "rack_number",
    "rack_position",
    "ipmi_host",
    "ipmi_port",
    "ipmi_user",
    "status",
    "remarks",
    "tags",
]

DEVICE_EXPORT_FIELDS = [
    *DEVICE_IMPORT_FIELDS,
    "last_heartbeat",
    "cpu_usage_percent",
    "memory_usage_percent",
    "disk_usage_percent",
    "network_up_kbps",
    "network_down_kbps",
    "uptime_seconds",
]


def normalize_device_import_value(value: str | None) -> str | None:
    return normalize_text(value)


def normalize_device_import_tags(value: str | None) -> list[str] | None:
    normalized_value = normalize_text(value)
    if not normalized_value:
        return None
    return normalize_device_tags(part.strip() for part in normalized_value.replace("\n", ",").split(","))


def normalize_device_import_port(value: str | None) -> int | None:
    normalized_value = normalize_device_import_value(value)
    if not normalized_value:
        return None
    if not normalized_value.isdigit():
        raise ValueError("ipmi_port must be a whole number between 1 and 65535.")
    port = int(normalized_value)
    if not 1 <= port <= 65535:
        raise ValueError("ipmi_port must be a whole number between 1 and 65535.")
    return port


def serialize_device_export_value(value: str | None) -> str:
    return value or ""


def serialize_device_export_tags(tags: list[str] | None) -> str:
    return ", ".join(tags or [])


def serialize_export_number(value: float | int | None) -> str:
    if value is None:
        return ""
    if isinstance(value, float):
        return f"{value:.2f}".rstrip("0").rstrip(".")
    return str(value)


def serialize_export_datetime(value: datetime | None) -> str:
    return value.isoformat() if value else ""


def get_device_or_404(db: ScyllaStore, device_id: int) -> Device:
    device = db.get_device_by_id(device_id)
    if not device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found.")
    return device


@router.post("", response_model=DeviceRead, status_code=status.HTTP_201_CREATED)
def create_device(
    payload: DeviceCreate,
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_permission("can_edit_devices")),
) -> Device:
    if db.get_device_by_name(payload.device_name):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Device name already exists.")

    device = db.create_device(**payload.model_dump())
    broadcast_workspace_refresh("devices")
    db.notify_telegram_about_admin_action(
        action="device created",
        devices=[device],
        requested_by=current_user,
        method="Dashboard",
        status="Completed",
        extra_lines=[
            f"Type: {device.device_type or 'N/A'}",
            f"IP: {device.ip_address or 'N/A'}",
        ],
    )
    db.log_operation(
        action="create_device",
        target_type="device",
        target_id=device.id,
        target_name=device.device_name,
        result="success",
        message=f"Created device {device.device_name}.",
        user=current_user,
    )
    return device


@router.post("/import", response_model=DeviceImportResponse)
def import_devices(
    file: UploadFile = File(...),
    update_existing: bool = Form(default=False),
    generate_agent_tokens: bool = Form(default=True),
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_permission("can_edit_devices")),
) -> DeviceImportResponse:
    try:
        content = file.file.read().decode("utf-8-sig")
    except UnicodeDecodeError as error:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The CSV file must be UTF-8 encoded.",
        ) from error

    reader = csv.DictReader(io.StringIO(content))
    if not reader.fieldnames:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="CSV file is empty.")

    normalized_headers = {header.strip() for header in reader.fieldnames if header}
    if "device_name" not in normalized_headers:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="CSV must include a device_name column.",
        )

    created_count = 0
    updated_count = 0
    skipped_count = 0
    credentials: list[ImportedDeviceCredential] = []
    errors: list[DeviceImportRowError] = []

    for row_number, row in enumerate(reader, start=2):
        normalized_row = {(key or "").strip(): value for key, value in row.items()}
        device_name = normalize_device_import_value(normalized_row.get("device_name"))
        if not device_name:
            skipped_count += 1
            errors.append(
                DeviceImportRowError(row_number=row_number, message="device_name is required."),
            )
            continue

        row_payload = {
            field: normalize_device_import_value(normalized_row.get(field))
            for field in DEVICE_IMPORT_FIELDS
            if field not in {"tags", "ipmi_port"}
        }
        row_payload["device_name"] = device_name
        row_payload["tags"] = normalize_device_import_tags(normalized_row.get("tags"))
        row_payload["ipmi_port"] = normalize_device_import_port(normalized_row.get("ipmi_port"))

        try:
            existing_device = db.get_device_by_name(device_name)
            if existing_device:
                if not update_existing:
                    skipped_count += 1
                    continue

                for field, value in row_payload.items():
                    if field != "device_name" and value is not None:
                        setattr(existing_device, field, value)
                device = db.update_device(existing_device)
                updated_count += 1
            else:
                device = db.create_device(
                    **{field: value for field, value in row_payload.items() if value is not None},
                )
                created_count += 1

            if generate_agent_tokens:
                agent_token = generate_device_token()
                device.agent_token_hash = get_password_hash(agent_token)
                db.update_device(device)
                credentials.append(
                    ImportedDeviceCredential(
                        device_id=device.id,
                        device_name=device.device_name,
                        agent_token=agent_token,
                    )
                )
        except Exception as error:  # noqa: BLE001
            errors.append(
                DeviceImportRowError(
                    row_number=row_number,
                    device_name=device_name,
                    message=str(error),
                )
            )

    db.log_operation(
        action="import_devices",
        target_type="device",
        result="success" if not errors else "partial",
        message=(
            f"Imported devices from {file.filename or 'upload'}: "
            f"{created_count} created, {updated_count} updated, "
            f"{skipped_count} skipped, {len(errors)} errors."
        ),
        user=current_user,
    )
    if created_count or updated_count:
        broadcast_workspace_refresh("devices")

    return DeviceImportResponse(
        message="Device import completed.",
        created_count=created_count,
        updated_count=updated_count,
        skipped_count=skipped_count,
        error_count=len(errors),
        credentials=credentials,
        errors=errors,
    )


@router.get("", response_model=list[DeviceRead])
def list_devices(
    search: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    device_type: str | None = Query(default=None),
    server_room: str | None = Query(default=None),
    tag: str | None = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
    db: ScyllaStore = Depends(get_db),
    _: User = Depends(require_permission("can_view_devices")),
) -> list[Device]:
    db.refresh_offline_devices()
    devices = db.list_devices(skip=0, limit=5000, tag=tag)

    if search:
        needle = search.lower()
        devices = [
            device
            for device in devices
            if any(
                needle in (value or "").lower()
                for value in [
                    device.device_name,
                    device.model,
                    device.ip_address,
                    device.mac_address,
                    device.remarks,
                    ", ".join(device.tags),
                ]
            )
        ]
    if status_filter:
        devices = [device for device in devices if device.status == status_filter]
    if device_type:
        devices = [device for device in devices if device.device_type == device_type]
    if server_room:
        devices = [device for device in devices if device.server_room == server_room]

    return devices[skip : skip + limit]


@router.get("/export")
def export_devices_csv(
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_permission("can_view_devices")),
) -> Response:
    db.refresh_offline_devices()
    devices = db.list_devices(skip=0, limit=5000)

    buffer = io.StringIO()
    writer = csv.DictWriter(buffer, fieldnames=DEVICE_EXPORT_FIELDS)
    writer.writeheader()

    for device in devices:
        writer.writerow(
            {
                "device_name": device.device_name,
                "device_type": serialize_device_export_value(device.device_type),
                "model": serialize_device_export_value(device.model),
                "cpu_info": serialize_device_export_value(device.cpu_info),
                "memory_info": serialize_device_export_value(device.memory_info),
                "disk_info": serialize_device_export_value(device.disk_info),
                "storage_info": serialize_device_export_value(device.storage_info),
                "ip_address": serialize_device_export_value(device.ip_address),
                "mac_address": serialize_device_export_value(device.mac_address),
                "operating_system": serialize_device_export_value(device.operating_system),
                "server_room": serialize_device_export_value(device.server_room),
                "rack_number": serialize_device_export_value(device.rack_number),
                "rack_position": serialize_device_export_value(device.rack_position),
                "ipmi_host": serialize_device_export_value(device.ipmi_host),
                "ipmi_port": serialize_export_number(device.ipmi_port),
                "ipmi_user": serialize_device_export_value(device.ipmi_user),
                "status": serialize_device_export_value(device.status),
                "remarks": serialize_device_export_value(device.remarks),
                "tags": serialize_device_export_tags(device.tags),
                "last_heartbeat": serialize_export_datetime(device.last_heartbeat),
                "cpu_usage_percent": serialize_export_number(device.metric.cpu_usage if device.metric else None),
                "memory_usage_percent": serialize_export_number(device.metric.memory_usage if device.metric else None),
                "disk_usage_percent": serialize_export_number(device.metric.disk_usage if device.metric else None),
                "network_up_kbps": serialize_export_number(device.metric.network_up if device.metric else None),
                "network_down_kbps": serialize_export_number(device.metric.network_down if device.metric else None),
                "uptime_seconds": serialize_export_number(device.metric.uptime if device.metric else None),
            }
        )

    filename = f"devices-export-{datetime.now(UTC).strftime('%Y%m%d-%H%M%S')}.csv"
    db.log_operation(
        action="export_devices_csv",
        target_type="device",
        result="success",
        message=f"Exported {len(devices)} devices as CSV.",
        user=current_user,
    )
    return Response(
        content=buffer.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.put("/batch/tags", response_model=BatchDeviceTagsUpdateResponse)
def update_device_tags_batch(
    payload: BatchDeviceTagsUpdate,
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_permission("can_edit_devices")),
) -> BatchDeviceTagsUpdateResponse:
    devices: list[Device] = []
    missing_ids: list[int] = []

    for device_id in payload.device_ids:
        device = db.get_device_by_id(device_id)
        if not device:
            missing_ids.append(device_id)
            continue
        devices.append(device)

    if missing_ids:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Devices not found: {sorted(missing_ids)}",
        )

    updated_ids: list[int] = []
    requested_tags = normalize_device_tags(payload.tags)
    requested_tag_keys = {tag.casefold() for tag in requested_tags}

    for device in devices:
        if payload.mode == "replace":
            next_tags = requested_tags
        elif payload.mode == "add":
            next_tags = normalize_device_tags([*device.tags, *requested_tags])
        else:
            next_tags = [
                tag
                for tag in device.tags
                if tag.casefold() not in requested_tag_keys
            ]

        if next_tags == device.tags:
            continue

        device.tags = next_tags
        db.update_device(device)
        updated_ids.append(device.id)

    db.log_operation(
        action="batch_update_device_tags",
        target_type="devices",
        target_name=", ".join(device.device_name for device in devices),
        result="success",
        message=(
            f"Updated tags in {payload.mode} mode for {len(updated_ids)} devices."
        ),
        user=current_user,
    )
    if updated_ids:
        broadcast_workspace_refresh("devices")

    return BatchDeviceTagsUpdateResponse(
        message=(
            f"Updated tags for {len(updated_ids)} of {len(devices)} selected devices."
        ),
        updated_count=len(updated_ids),
        mode=payload.mode,
        device_ids=updated_ids,
        tags=requested_tags,
    )


@router.get("/{device_id}", response_model=DeviceDetailRead)
def get_device(
    device_id: int,
    db: ScyllaStore = Depends(get_db),
    _: User = Depends(require_permission("can_view_devices")),
) -> DeviceDetailRead:
    db.refresh_offline_devices()
    device = get_device_or_404(db, device_id)
    return build_device_detail_read(db, device)


@router.put("/{device_id}", response_model=DeviceRead)
def update_device(
    device_id: int,
    payload: DeviceUpdate,
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_permission("can_edit_devices")),
) -> Device:
    device = get_device_or_404(db, device_id)
    old_name = device.device_name
    update_data = payload.model_dump(exclude_unset=True)
    changed_fields = sorted(update_data.keys())

    if "device_name" in update_data and update_data["device_name"] != device.device_name:
        existing_device = db.get_device_by_name(update_data["device_name"])
        if existing_device:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Device name already exists.")

    for field, value in update_data.items():
        setattr(device, field, value)

    device = db.update_device(device, old_name=old_name)
    broadcast_workspace_refresh("devices")
    db.notify_telegram_about_admin_action(
        action="device updated",
        devices=[device],
        requested_by=current_user,
        method="Dashboard",
        status="Completed",
        extra_lines=[
            f"Changed fields: {', '.join(changed_fields) or 'none'}",
            (
                f"Renamed from: {old_name}"
                if old_name != device.device_name
                else None
            ),
        ],
    )
    db.log_operation(
        action="update_device",
        target_type="device",
        target_id=device.id,
        target_name=device.device_name,
        result="success",
        message=f"Updated device {device.device_name}.",
        user=current_user,
    )
    return device


@router.post("/{device_id}/agent-token", response_model=DeviceAgentTokenResponse)
def rotate_device_agent_token(
    device_id: int,
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_permission("can_edit_devices")),
) -> DeviceAgentTokenResponse:
    device = get_device_or_404(db, device_id)
    agent_token = generate_device_token()
    device.agent_token_hash = get_password_hash(agent_token)
    db.update_device(device)
    db.log_operation(
        action="rotate_device_agent_token",
        target_type="device",
        target_id=device.id,
        target_name=device.device_name,
        result="success",
        message=f"Generated a new device agent token for {device.device_name}.",
        user=current_user,
    )
    return DeviceAgentTokenResponse(
        message=f"Generated a new device token for {device.device_name}.",
        device_id=device.id,
        device_name=device.device_name,
        agent_token=agent_token,
    )


@router.delete("/{device_id}", response_model=MessageResponse)
def delete_device(
    device_id: int,
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_permission("can_edit_devices")),
) -> MessageResponse:
    device = get_device_or_404(db, device_id)
    device_name = device.device_name
    db.notify_telegram_about_admin_action(
        action="device deleted",
        devices=[device],
        requested_by=current_user,
        method="Dashboard",
        status="Completed",
    )
    db.delete_device(device)
    broadcast_workspace_refresh("devices", "alerts")
    db.log_operation(
        action="delete_device",
        target_type="device",
        target_id=device.id,
        target_name=device_name,
        result="success",
        message=f"Deleted device {device_name}.",
        user=current_user,
    )
    return MessageResponse(message=f"Device {device_name} deleted successfully.")
