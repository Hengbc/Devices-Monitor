from __future__ import annotations

import os
import subprocess
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel

from app.deps import get_db, require_permission
from app.models import User
from app.store import ScyllaStore

router = APIRouter(prefix="/ipmi", tags=["IPMI"])

IPMI_USER = os.getenv("IPMI_USER", "albert")
IPMI_PASS = os.getenv("IPMI_PASS", "Test1234")


def _normalize_ipmi_port(value: int | str | None) -> int | None:
    if value is None:
        return None

    try:
        port = int(str(value).strip())
    except (TypeError, ValueError):
        return None

    return port if 1 <= port <= 65535 else None


IPMI_PORT = _normalize_ipmi_port(os.getenv("IPMI_PORT", "623")) or 623
IPMI_AUTH_FAILURE_HINTS = (
    "unable to establish ipmi v2 / rmcp+ session",
    "unauthorized name",
    "password invalid",
    "k_g invalid",
    "rakp 2 hmac is invalid",
    "rakp 4 hmac is invalid",
    "activate session command failed",
)

AllowedAction = Literal["status", "on", "off", "cycle", "reset"]


class IpmiPowerRequest(BaseModel):
    action: AllowedAction


class IpmiResponse(BaseModel):
    ok: bool
    action: str
    output: str


class IpmiBatchPowerRequest(BaseModel):
    device_ids: list[int]
    action: Literal["on", "off", "cycle", "reset"]


class IpmiBatchResult(BaseModel):
    device_id: int
    device_name: str
    ok: bool
    output: str


class IpmiBatchResponse(BaseModel):
    action: str
    results: list[IpmiBatchResult]


def _run_ipmi_command(
    host: str,
    action: str,
    *,
    user: str,
    password: str,
    port: int,
) -> subprocess.CompletedProcess[str]:
    cmd = [
        "ipmitool",
        "-I", "lanplus",
        "-H", host,
        "-p", str(port),
        "-U", user,
        "-P", password,
        "power",
        action,
    ]

    try:
        return subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
        )
    except subprocess.TimeoutExpired:
        raise HTTPException(status_code=504, detail="IPMI timeout")
    except FileNotFoundError as error:
        raise HTTPException(
            status_code=500,
            detail=(
                "ipmitool is not installed in the backend environment. "
                "Start the Docker backend or install ipmitool on the backend host."
            ),
        ) from error
    except Exception as error:
        raise HTTPException(status_code=500, detail=str(error)) from error


def _read_ipmi_result_detail(result: subprocess.CompletedProcess[str]) -> str:
    return result.stderr.strip() or result.stdout.strip() or "ipmitool failed"


def _looks_like_ipmi_auth_failure(detail: str) -> bool:
    normalized_detail = detail.lower()
    return any(hint in normalized_detail for hint in IPMI_AUTH_FAILURE_HINTS)


def run_ipmi(
    host: str,
    action: str,
    *,
    user: str | None = None,
    password: str | None = None,
    port: int | str | None = None,
) -> str:
    primary_user = user or IPMI_USER
    primary_password = password or IPMI_PASS
    primary_port = _normalize_ipmi_port(port) or IPMI_PORT
    result = _run_ipmi_command(
        host,
        action,
        user=primary_user,
        password=primary_password,
        port=primary_port,
    )

    if result.returncode == 0:
        return result.stdout.strip()

    detail = _read_ipmi_result_detail(result)
    has_device_specific_override = bool(
        (user and user != IPMI_USER) or (password and password != IPMI_PASS)
    )

    if has_device_specific_override and _looks_like_ipmi_auth_failure(detail):
        fallback_result = _run_ipmi_command(
            host,
            action,
            user=IPMI_USER,
            password=IPMI_PASS,
            port=primary_port,
        )
        if fallback_result.returncode == 0:
            fallback_output = fallback_result.stdout.strip()
            note = (
                "Used the global IPMI credentials because the saved device-specific "
                "credentials failed. Update the device password if this override is stale."
            )
            return f"{fallback_output}\n\n{note}" if fallback_output else note

    raise HTTPException(status_code=500, detail=detail)


def get_ipmi_device(db: ScyllaStore, device_id: int):
    device = db.get_device_by_id(device_id)
    if not device:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found.")
    if not device.ipmi_host:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This device has no IPMI host configured.",
        )
    return device


@router.get("/devices/{device_id}/status", response_model=IpmiResponse)
def ipmi_device_status(
    device_id: int,
    db: ScyllaStore = Depends(get_db),
    _: User = Depends(require_permission("can_remote_control")),
) -> IpmiResponse:
    device = get_ipmi_device(db, device_id)
    output = run_ipmi(
        device.ipmi_host,
        "status",
        user=device.ipmi_user,
        password=device.ipmi_pass,
        port=device.ipmi_port,
    )
    return IpmiResponse(ok=True, action="status", output=output)


@router.post("/devices/{device_id}/power", response_model=IpmiResponse)
def ipmi_device_power(
    device_id: int,
    body: IpmiPowerRequest,
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_permission("can_remote_control")),
) -> IpmiResponse:
    device = get_ipmi_device(db, device_id)
    output = run_ipmi(
        device.ipmi_host,
        body.action,
        user=device.ipmi_user,
        password=device.ipmi_pass,
        port=device.ipmi_port,
    )
    db.notify_telegram_about_admin_action(
        action=f"power {body.action}",
        devices=[device],
        requested_by=current_user,
        method="IPMI",
        status="Completed",
        extra_lines=[f"Output: {output.splitlines()[0] if output else 'Success'}"],
    )
    return IpmiResponse(ok=True, action=body.action, output=output)


@router.post("/batch-power", response_model=IpmiBatchResponse)
def ipmi_batch_power(
    body: IpmiBatchPowerRequest,
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_permission("can_remote_control")),
) -> IpmiBatchResponse:
    if not body.device_ids:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No device IDs provided.")

    devices = [db.get_device_by_id(did) for did in body.device_ids]
    devices = [d for d in devices if d and d.ipmi_host]

    if not devices:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="None of the selected devices have an IPMI host configured.",
        )

    def run_one(device):
        try:
            output = run_ipmi(
                device.ipmi_host,
                body.action,
                user=device.ipmi_user,
                password=device.ipmi_pass,
                port=device.ipmi_port,
            )
            return IpmiBatchResult(device_id=device.id, device_name=device.device_name, ok=True, output=output)
        except HTTPException as exc:
            return IpmiBatchResult(device_id=device.id, device_name=device.device_name, ok=False, output=exc.detail)
        except Exception as exc:
            return IpmiBatchResult(device_id=device.id, device_name=device.device_name, ok=False, output=str(exc))

    results: list[IpmiBatchResult] = []
    with ThreadPoolExecutor(max_workers=10) as pool:
        futures = {pool.submit(run_one, d): d for d in devices}
        for future in as_completed(futures):
            results.append(future.result())

    results.sort(key=lambda r: r.device_id)
    success_count = sum(1 for result in results if result.ok)
    failed_devices = [result.device_name for result in results if not result.ok]
    db.notify_telegram_about_admin_action(
        action=f"power {body.action}",
        devices=devices,
        requested_by=current_user,
        method="IPMI",
        status="Completed",
        extra_lines=[
            f"Successful devices: {success_count}/{len(results)}",
            (
                "Failed devices: " + ", ".join(failed_devices[:10]) +
                (f", +{len(failed_devices) - 10} more" if len(failed_devices) > 10 else "")
            )
            if failed_devices
            else "Failed devices: none",
        ],
    )
    return IpmiBatchResponse(action=body.action, results=results)
