from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, status

from app.deps import get_current_user, get_db, require_admin
from app.models import User
from app.schemas import (
    AgentEnrollmentInstallerRead,
    AgentEnrollmentSettingsRead,
    AgentEnrollmentSettingsUpdate,
    AgentEnrollmentTokenResponse,
    AlertSettingsRead,
    AlertSettingsUpdate,
    MessageResponse,
    TelegramSettingsRead,
    TelegramSettingsUpdate,
)
from app.store import ScyllaStore


router = APIRouter(prefix="/settings", tags=["Settings"])


@router.get("/alerts", response_model=AlertSettingsRead)
def get_alert_settings(
    db: ScyllaStore = Depends(get_db),
    _: User = Depends(require_admin),
) -> AlertSettingsRead:
    return AlertSettingsRead(**db.get_alert_settings())


@router.put("/alerts", response_model=AlertSettingsRead)
def update_alert_settings(
    payload: AlertSettingsUpdate,
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> AlertSettingsRead:
    settings = db.save_alert_settings(
        cpu_threshold=payload.cpu_threshold,
        memory_threshold=payload.memory_threshold,
        disk_threshold=payload.disk_threshold,
        offline_timeout_seconds=payload.offline_timeout_seconds,
    )

    db.log_operation(
        action="update_alert_settings",
        target_type="settings",
        target_name="alerts",
        result="success",
        message="Updated alert threshold settings.",
        user=current_user,
    )
    return AlertSettingsRead(**settings)


@router.get("/telegram", response_model=TelegramSettingsRead)
def get_telegram_settings(
    db: ScyllaStore = Depends(get_db),
    _: User = Depends(require_admin),
) -> TelegramSettingsRead:
    return TelegramSettingsRead(**db.get_telegram_settings())


@router.get("/agent-enrollment", response_model=AgentEnrollmentSettingsRead)
def get_agent_enrollment_settings(
    db: ScyllaStore = Depends(get_db),
    _: User = Depends(require_admin),
) -> AgentEnrollmentSettingsRead:
    return AgentEnrollmentSettingsRead(**db.get_agent_enrollment_settings())


@router.get("/agent-enrollment/installer", response_model=AgentEnrollmentInstallerRead)
def get_agent_enrollment_installer(
    request: Request,
    db: ScyllaStore = Depends(get_db),
    _: User = Depends(get_current_user),
) -> AgentEnrollmentInstallerRead:
    settings = db.get_agent_enrollment_settings()
    installer_url = f"{str(request.base_url).rstrip('/')}/agent/install/ubuntu.sh"
    install_token = db.get_agent_enrollment_install_token()
    install_command = (
        f"curl -fsSL {installer_url} | sudo bash -s -- --enroll-token {install_token}"
        if install_token
        else None
    )

    return AgentEnrollmentInstallerRead(
        enabled=settings["enabled"],
        available=bool(install_command),
        installer_url=installer_url,
        install_command=install_command,
        updated_at=settings["updated_at"],
    )


@router.put("/agent-enrollment", response_model=AgentEnrollmentSettingsRead)
def update_agent_enrollment_settings(
    payload: AgentEnrollmentSettingsUpdate,
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> AgentEnrollmentSettingsRead:
    try:
        settings = db.save_agent_enrollment_settings(enabled=payload.enabled)
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(error)) from error

    db.log_operation(
        action="update_agent_enrollment_settings",
        target_type="settings",
        target_name="agent-enrollment",
        result="success",
        message=f"{'Enabled' if payload.enabled else 'Disabled'} Ubuntu agent self-enrollment.",
        user=current_user,
    )
    return AgentEnrollmentSettingsRead(**settings)


@router.post("/agent-enrollment/rotate", response_model=AgentEnrollmentTokenResponse)
def rotate_agent_enrollment_token(
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> AgentEnrollmentTokenResponse:
    settings, enrollment_token = db.rotate_agent_enrollment_token()
    db.log_operation(
        action="rotate_agent_enrollment_token",
        target_type="settings",
        target_name="agent-enrollment",
        result="success",
        message="Generated a new Ubuntu agent enrollment token.",
        user=current_user,
    )
    return AgentEnrollmentTokenResponse(
        message="Generated a new Ubuntu enrollment token.",
        settings=AgentEnrollmentSettingsRead(**settings),
        enrollment_token=enrollment_token,
    )


@router.delete("/agent-enrollment/token", response_model=MessageResponse)
def clear_agent_enrollment_token(
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> MessageResponse:
    db.clear_agent_enrollment_token()
    db.log_operation(
        action="clear_agent_enrollment_token",
        target_type="settings",
        target_name="agent-enrollment",
        result="success",
        message="Cleared the Ubuntu agent enrollment token.",
        user=current_user,
    )
    return MessageResponse(message="Ubuntu enrollment token cleared.")


@router.put("/telegram", response_model=TelegramSettingsRead)
def update_telegram_settings(
    payload: TelegramSettingsUpdate,
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> TelegramSettingsRead:
    try:
        settings = db.save_telegram_settings(
            enabled=payload.enabled,
            bot_token=payload.bot_token,
            chat_id=payload.chat_id,
            send_resolved_alerts=payload.send_resolved_alerts,
        )
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(error)) from error

    db.log_operation(
        action="update_telegram_settings",
        target_type="settings",
        target_name="telegram",
        result="success",
        message="Updated Telegram reporting settings.",
        user=current_user,
    )
    return TelegramSettingsRead(**settings)


@router.post("/telegram/test", response_model=MessageResponse)
def send_telegram_test_report(
    db: ScyllaStore = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> MessageResponse:
    try:
        db.send_telegram_test_report(requested_by=current_user.username)
    except ValueError as error:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(error)) from error
    except RuntimeError as error:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(error)) from error

    db.log_operation(
        action="send_telegram_test_report",
        target_type="settings",
        target_name="telegram",
        result="success",
        message="Sent a Telegram test report.",
        user=current_user,
    )
    return MessageResponse(message="Telegram test report sent.")
