from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status

from app.deps import get_current_user, get_db
from app.models import User
from app.schemas import LoginRequest, TokenResponse, UserRead
from app.security import ACCESS_TOKEN_EXPIRE_HOURS, create_access_token, verify_password
from app.store import ScyllaStore


router = APIRouter(prefix="/auth", tags=["Auth"])


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: ScyllaStore = Depends(get_db)) -> TokenResponse:
    user = db.get_user_by_username(payload.username)

    if not user or not verify_password(payload.password, user.password_hash):
        db.log_operation(
            action="login_failure",
            target_type="auth",
            target_name=payload.username,
            result="failure",
            message="Invalid username or password.",
            username=payload.username,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user.is_active:
        db.log_operation(
            action="login_failure",
            target_type="auth",
            target_id=user.id,
            target_name=user.username,
            result="failure",
            message="User account is disabled.",
            user=user,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is disabled.",
        )

    access_token = create_access_token(subject=user.username)
    db.log_operation(
        action="login_success",
        target_type="auth",
        target_id=user.id,
        target_name=user.username,
        result="success",
        message="User logged in successfully.",
        user=user,
    )

    return TokenResponse(
        access_token=access_token,
        expires_in=ACCESS_TOKEN_EXPIRE_HOURS * 3600,
        user=user,
    )


@router.get("/me", response_model=UserRead)
def get_authenticated_user(current_user: User = Depends(get_current_user)) -> User:
    return current_user
